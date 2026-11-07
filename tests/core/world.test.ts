/**
 * Caminhos do laco do jogo que a varredura nao alcanca por acaso: pilotar o
 * tanque, consertos do engenheiro, submarino sem misseis, tempo esgotado,
 * preparo da tropa e as decisoes especiais da CPU.
 */
import { describe, expect, it } from 'vitest';

import { createWorld, makeUnit } from '../../src/core/levels';
import { activeUnit, startTurn } from '../../src/core/turns';
import { beginMatch, skipSetup, step } from '../../src/core/world';
import { emptyInput, type AiPlan, type AiState, type FrameInput, type MatchConfig, type Tank, type World } from '../../src/core/types';
import { OVERWATCH_SHOTS_TRENCH, WORLD_H, WORLD_W } from '../../src/data/constants';
import { STRUCTURES } from '../../src/data/maps';
import { WOOD } from '../../src/data/materials';

const GROUND = 150;

function flatWorld(over: Partial<MatchConfig> = {}): World {
  const cfg: MatchConfig = {
    map: 'quintal',
    mode: 'mata',
    weather: 'sol',
    kind: 'hot',
    difficulty: 1,
    squads: [
      ['rifle', 'radio', 'engineer', 'bazooka'],
      ['rifle', 'radio', 'engineer', 'bazooka'],
    ],
    seed: 3,
    ...over,
  };
  const w = createWorld(cfg);
  w.terrain.fill(0);
  for (let y = GROUND; y < WORLD_H; y++) for (let x = 0; x < WORLD_W; x++) w.terrain[y * WORLD_W + x] = 1;
  w.ponds = [];
  w.water = WORLD_H + 10;
  w.structs = [];
  w.tanks = [];
  w.props = [];
  w.hide = null;
  w.crates = [];
  w.teams[0].lastDocs = [];
  w.teams[1].lastDocs = [];
  w.units.forEach((u, i) => {
    u.x = u.team === 0 ? 20 + i * 8 : WORLD_W - 20 - (i - 4) * 8;
    u.y = GROUND - 1;
    u.grounded = true;
  });
  startTurn(w);
  w.events.length = 0;
  w.phase = 'aim';
  return w;
}

function tank(x: number, over: Partial<Tank> = {}): Tank {
  return {
    x,
    y: GROUND - 1,
    vx: 0,
    vy: 0,
    hp: STRUCTURES.tank.hp,
    max: STRUCTURES.tank.hp,
    facing: 1,
    aim: 15,
    driver: -1,
    alive: true,
    grounded: true,
    state: 'ok',
    kind: 'tank',
    ammo: -1,
    owner: -1,
    fix: 0,
    moving: false,
    tread: 0,
    ant: 0,
    recoil: 0,
    ...over,
  };
}

function run(w: World, frames: number, inp: Partial<FrameInput> = {}): void {
  for (let i = 0; i < frames; i++) step(w, { ...emptyInput(), ...inp });
}

function banners(w: World): string[] {
  return w.events.flatMap((e) => (e.kind === 'banner' ? [e.text] : []));
}

/** Poe a unidade de funcao `role` do time 0 como ativa. */
function activate(w: World, role: string): World['units'][number] {
  const u = w.units.find((v) => v.team === 0 && v.role === role);
  if (!u) throw new Error('sem ' + role);
  w.active[0] = u.id;
  return u;
}

describe('tanque pilotado', () => {
  it('entra andando, anda, mira, atira granada de tanque e sai em terra', () => {
    const w = flatWorld();
    const u = activeUnit(w);
    if (!u) throw new Error('sem soldado');
    const t = tank(u.x + 12);
    w.tanks = [t];
    run(w, 30, { right: true });
    expect(u.inTank).toBe(0);
    expect(banners(w)).toContain('PILOTANDO O TANQUE! (R sai)');

    const x0 = t.x;
    run(w, 20, { right: true });
    expect(t.x).toBeGreaterThan(x0);
    run(w, 10, { up: true });
    expect(t.aim).toBe(25);
    run(w, 5, { down: true });
    expect(t.aim).toBe(20);
    expect(u.aim).toBe(20);

    // sair no chao: aparece atras do tanque
    run(w, 1, { special: true });
    expect(u.inTank).toBe(-1);
    expect(t.driver).toBe(-1);
    expect(u.x).toBeLessThan(t.x);

    // volta e atira
    u.x = t.x;
    u.inTank = 0;
    t.driver = u.id;
    step(w, { ...emptyInput(), fire: true, firePressed: true });
    run(w, 10, { fire: true });
    run(w, 1);
    expect(w.projs.some((p) => p.type === 'tshell')).toBe(true);
    expect(t.recoil).toBeGreaterThan(0);
  });

  it('tanque em queda nao anda; e afunda levando o piloto', () => {
    const w = flatWorld();
    const u = activeUnit(w);
    if (!u) throw new Error('sem soldado');
    const t = tank(200, { grounded: false, vy: 4, y: 60 });
    w.tanks = [t];
    u.inTank = 0;
    t.driver = u.id;
    step(w, { ...emptyInput(), right: true });
    expect(t.x).toBe(200);
    // cai com forca no chao: treme a camera
    run(w, 60);
    expect(t.grounded).toBe(true);
    expect(w.events.some((e) => e.kind === 'shake')).toBe(true);

    // agua sobe acima do tanque: afunda e o piloto se afoga
    w.water = GROUND - 30;
    run(w, 2);
    expect(t.alive).toBe(false);
    expect(u.inTank).toBe(-1);
    expect(u.alive).toBe(false);
  });

  it('um tanque enterrado ou quebrado avisa quem passa por cima', () => {
    const w = flatWorld();
    const u = activeUnit(w);
    if (!u) throw new Error('sem soldado');
    // o enterrado precisa de terra por cima (descoberto, ele sobe sozinho):
    // uma laje alta, acima da cabeca de quem passa
    const tx = Math.round(u.x + 6);
    for (let y = GROUND - 27; y < GROUND - 24; y++) for (let x = tx - 12; x <= tx + 12; x++) w.terrain[y * WORLD_W + x] = 1;
    w.tanks = [tank(tx, { state: 'buried' }), tank(tx, { state: 'broken' })];
    w.frame = 89;
    run(w, 1, { right: true });
    const b = banners(w);
    expect(b).toContain('O TANQUE ESTÁ ENTERRADO: CAVE OU EXPLODA A TERRA');
    expect(b).toContain('TANQUE QUEBRADO: TRAGA O ENGENHEIRO (R)');
    expect(u.inTank).toBe(-1);
  });

  it('o submarino inimigo avisa e nao deixa entrar', () => {
    const w = flatWorld();
    const u = activeUnit(w);
    if (!u) throw new Error('sem soldado');
    w.tanks = [tank(u.x + 6, { kind: 'sub', owner: 1, ammo: 3 })];
    w.frame = 89;
    run(w, 1, { right: true });
    expect(banners(w)).toContain('ESSE SUBMARINO É DO INIMIGO');
    expect(u.inTank).toBe(-1);
  });
});

describe('submarino em terra', () => {
  it('vira, mira e, sem misseis, avisa em vez de atirar', () => {
    const w = flatWorld();
    const u = activeUnit(w);
    if (!u) throw new Error('sem soldado');
    const s = tank(200, { kind: 'sub', owner: 0, ammo: 0, aim: 45 });
    w.tanks = [s];
    u.inTank = 0;
    s.driver = u.id;
    run(w, 1, { left: true });
    expect(s.facing).toBe(-1);
    expect(s.x).toBe(200);
    run(w, 5, { up: true });
    expect(s.aim).toBe(50);
    run(w, 3, { down: true });
    expect(s.aim).toBe(47);
    run(w, 1, { fire: true, firePressed: true });
    expect(banners(w)).toContain('SUBMARINO SEM MÍSSEIS: R PARA SAIR');
    expect(w.fired).toBe(false);
  });

  it('sai pelo outro lado quando atras tem parede', () => {
    const w = flatWorld();
    const u = activeUnit(w);
    if (!u) throw new Error('sem soldado');
    const t = tank(200);
    w.tanks = [t];
    u.inTank = 0;
    t.driver = u.id;
    // parede logo atras do tanque
    for (let y = GROUND - 30; y < GROUND; y++) for (let x = 178; x < 190; x++) w.terrain[y * WORLD_W + x] = 1;
    run(w, 1, { special: true });
    expect(u.inTank).toBe(-1);
    expect(u.x).toBe(216);
  });
});

describe('engenheiro conserta (R)', () => {
  it('tanque quebrado leva dois consertos', () => {
    const w = flatWorld();
    const u = activate(w, 'engineer');
    const t = tank(u.x + 10, { state: 'broken', hp: 10 });
    w.tanks = [t];
    run(w, 1, { special: true });
    expect(t.fix).toBe(1);
    expect(t.state).toBe('broken');
    w.fired = false;
    w.phase = 'aim';
    t.fix = STRUCTURES.tank.repairTurns - 1;
    run(w, 1, { special: true });
    expect(t.state).toBe('ok');
    expect(t.hp).toBe(t.max);
    expect(banners(w)).toContain('TANQUE CONSERTADO! PRONTO P/ USO');
  });

  it('antiaerea, veiculo e tanque arranhado, nessa ordem', () => {
    const w = flatWorld();
    const u = activate(w, 'engineer');
    w.structs = [{ team: 0, x: u.x + 8, y: GROUND - 1, hp: 10, alive: true, ang: 0, recoil: 0, alt: false }];
    run(w, 1, { special: true });
    expect(w.structs[0]?.hp).toBe(Math.min(STRUCTURES.aa.hp, 10 + STRUCTURES.aa.repair));
    expect(banners(w)).toContain('ANTIAÉREA CONSERTADA!');

    const w2 = flatWorld();
    const e2 = activate(w2, 'engineer');
    const launcher = makeUnit(w2.units.length, 0, 'launcher', e2.x + 10, GROUND - 1);
    launcher.hp = 20;
    w2.units.push(launcher);
    run(w2, 1, { special: true });
    expect(launcher.hp).toBe(50);
    expect(banners(w2)).toContain('VEÍCULO CONSERTADO!');

    const w3 = flatWorld();
    const e3 = activate(w3, 'engineer');
    const t = tank(e3.x + 10, { hp: 30 });
    w3.tanks = [t];
    run(w3, 1, { special: true });
    expect(t.hp).toBe(70);
    expect(banners(w3)).toContain('TANQUE CONSERTADO!');
  });
});

describe('vez do jogador', () => {
  it('o tempo esgota e passa a vez', () => {
    const w = flatWorld();
    w.timer = 1;
    run(w, 1);
    expect(banners(w)).toContain('TEMPO ESGOTADO');
    expect(w.phase).toBe('fire');
  });

  it('radio sem misseis nao gasta a vez', () => {
    const w = flatWorld();
    const u = activate(w, 'radio');
    u.ammo = 0;
    run(w, 1, { fire: true, firePressed: true });
    expect(banners(w)).toContain('SEM MÍSSEIS');
    expect(w.fired).toBe(false);
  });

  it('fogo do lanca-chamas queima a madeira', () => {
    const w = flatWorld({ squads: [['flamer'], ['rifle']] });
    const u = activeUnit(w);
    if (!u) throw new Error('sem soldado');
    // tabua de madeira bem na frente do lanca-chamas
    for (let y = GROUND - 20; y < GROUND; y++) for (let x = u.x + 6; x < u.x + 30; x++) w.terrain[y * WORLD_W + x] = WOOD;
    let wood0 = 0;
    for (const m of w.terrain) if (m === WOOD) wood0++;
    u.aim = 0;
    step(w, { ...emptyInput(), fire: true, firePressed: true });
    run(w, 10, { fire: true });
    // soltar o A dispara o jato
    run(w, 900);
    let wood1 = 0;
    for (const m of w.terrain) if (m === WOOD) wood1++;
    expect(wood1).toBeLessThan(wood0);
  });
});

describe('preparo da tropa', () => {
  function setupWorld(): World {
    const w = createWorld({
      map: 'quintal',
      mode: 'mata',
      weather: 'sol',
      kind: 'hot',
      difficulty: 1,
      squads: [['rifle', 'grenade'], ['rifle', 'grenade']],
      seed: 5,
    });
    beginMatch(w);
    return w;
  }

  it('A pula o preparo e coloca todo mundo no lugar', () => {
    const w = setupWorld();
    expect(w.phase).toBe('setup');
    run(w, 1, { firePressed: true });
    expect(w.units.every((u) => u.placed)).toBe(true);
    expect(w.phase).toBe('brief');
    // fora do preparo, pular nao faz nada
    skipSetup(w);
    expect(w.phase).toBe('brief');
  });

  it('fila acabada encerra o preparo', () => {
    const w = setupWorld();
    if (!w.setup) throw new Error('sem preparo');
    w.setup.i = w.setup.q.length;
    run(w, 1);
    expect(w.setup).toBeNull();
    expect(w.units.every((u) => u.placed)).toBe(true);
  });
});

describe('CPU executando o plano', () => {
  /** Mundo plano com a CPU (time 1) na vez, executando o plano dado. */
  function cpuWorld(role: string, plan: Partial<AiPlan>, stage: AiState['stage'] = 'walk'): {
    w: World;
    u: World['units'][number];
  } {
    const w = flatWorld({
      kind: 'cpu',
      squads: [
        ['rifle', 'radio', 'engineer', 'bazooka'],
        ['rifle', 'radio', 'engineer', 'bazooka'],
      ],
    });
    const u = w.units.find((v) => v.team === 1 && v.role === role);
    if (!u) throw new Error('sem ' + role);
    w.cur = 1;
    w.active[1] = u.id;
    w.ai = {
      stage,
      t: 0,
      walked: 0,
      stuck: 0,
      plan: { uid: u.id, kind: 'shot', dir: 0, dist: 0, facing: -1, aim: u.aim, power: 0.5, score: 10, ...plan },
    };
    return { w, u };
  }

  it('esconde na lata quando chega nela', () => {
    const { w, u } = cpuWorld('rifle', { kind: 'hide', dir: -1, dist: 30 });
    w.hide = { x: u.x - 4, y: u.y, hp: 30, alive: true, occ: -1, turns: 0, lock: 0 };
    run(w, 1);
    expect(u.hidden).toBe(true);
    expect(banners(w)).toContain('ESCONDIDO NA LATA!');
  });

  it('busca caixa: anda e encerra a vez', () => {
    const { w } = cpuWorld('rifle', { kind: 'crate', dir: -1, dist: 2 });
    run(w, 30);
    expect(banners(w)).toContain('CPU FOI BUSCAR SUPRIMENTOS');
    expect(w.phase).toBe('fire');
  });

  it('esconder ou entrar sem alvo no fim do caminho so encerra', () => {
    for (const kind of ['hide', 'enter'] as const) {
      const { w } = cpuWorld('rifle', { kind, dir: -1, dist: 2 });
      run(w, 30);
      expect(w.phase).toBe('fire');
    }
  });

  it('engenheiro chega no tanque quebrado e conserta', () => {
    const { w, u } = cpuWorld('engineer', { kind: 'repair', dir: -1, dist: 1 });
    const t = tank(u.x - 10, { state: 'broken', hp: 10 });
    w.tanks = [t];
    run(w, 30);
    expect(t.fix).toBe(1);
    // nada para consertar: encerra mesmo assim
    const c = cpuWorld('engineer', { kind: 'repair', dir: -1, dist: 1 });
    run(c.w, 30);
    expect(banners(c.w)).toContain('NADA P/ CONSERTAR AQUI');
    expect(c.w.phase).toBe('fire');
  });

  it('degrau alto no caminho do veiculo: recua, pega impulso e pula', () => {
    const { w, u } = cpuWorld('rifle', { kind: 'enter', dir: -1, dist: 200 });
    // paredao logo a esquerda
    const wx = Math.round(u.x) - 8;
    for (let y = GROUND - 40; y < GROUND; y++) for (let x = wx - 10; x <= wx; x++) w.terrain[y * WORLD_W + x] = 1;
    let jumped = false;
    let backed = false;
    for (let i = 0; i < 120 && !jumped; i++) {
      const x0 = u.x;
      run(w, 1);
      if (u.x > x0 + 0.1 && u.grounded) backed = true;
      if (!u.grounded && u.vy < 0) jumped = true;
    }
    expect(backed).toBe(true);
    expect(jumped).toBe(true);
    expect(w.ai?.jumps).toBe(1);
  });

  it('recuo travado por parede: pula na hora', () => {
    const { w, u } = cpuWorld('rifle', { kind: 'enter', dir: 1, dist: 200 });
    if (!w.ai) throw new Error('sem ia');
    w.ai.back = 16;
    // parede atras (a direita do time 1 e o fim do mapa; poe uma parede a esquerda)
    const wx = Math.floor(u.x - u.hw) - 1;
    for (let y = GROUND - 40; y < GROUND; y++) for (let x = wx - 10; x <= wx; x++) w.terrain[y * WORLD_W + x] = 1;
    run(w, 1);
    expect(w.ai.back).toBe(0);
    expect(u.grounded).toBe(false);
    expect(u.facing).toBe(1);
  });

  it('fica de vigia', () => {
    const { w, u } = cpuWorld('rifle', { kind: 'guard', facing: -1 }, 'turn');
    run(w, 45);
    expect(u.guard).not.toBeNull();
    expect(banners(w)).toContain('CPU FICOU DE VIGIA!');
  });

  it('construcao que falha avisa', () => {
    const { w, u } = cpuWorld('engineer', { kind: 'build', bp: 1, facing: -1 }, 'turn');
    w.teams[1].inv.parts = 0;
    run(w, 45);
    expect(banners(w)).toContain('CPU NÃO CONSEGUIU CONSTRUIR');
    expect(u.alive).toBe(true);
  });

  it('pilotando, vira o veiculo junto', () => {
    const { w, u } = cpuWorld('rifle', { kind: 'shot', facing: -1, aim: 30 }, 'turn');
    const t = tank(u.x, { facing: 1, aim: 10 });
    w.tanks = [t];
    u.inTank = 0;
    t.driver = u.id;
    run(w, 30);
    expect(t.facing).toBe(-1);
    expect(t.aim).toBe(u.aim);
  });

  it('sem plano ou sem soldado vivo: encerra a vez', () => {
    const a = cpuWorld('rifle', {}, 'turn');
    if (!a.w.ai) throw new Error('sem ia');
    a.w.ai.plan = null;
    run(a.w, 1);
    expect(a.w.phase).toBe('fire');

    const b = cpuWorld('rifle', { dir: -1, dist: 50 });
    b.u.alive = false;
    run(b.w, 1);
    expect(b.w.phase).toBe('fire');
  });

  it('piloto de submarino sem misseis sai antes de pensar', () => {
    const { w, u } = cpuWorld('rifle', {}, 'think');
    const s = tank(u.x, { kind: 'sub', owner: 1, ammo: 0 });
    w.tanks = [s];
    u.inTank = 0;
    s.driver = u.id;
    run(w, 1);
    expect(u.inTank).toBe(-1);
  });
});

describe('vigia', () => {
  /** Fuzileiro do time 0 de vigia virado para a direita; caqui na vez. */
  function guardWorld(squad: MatchConfig['squads'][0]): { w: World; g: World['units'][number]; e: World['units'][number] } {
    const w = flatWorld({ squads: [squad, ['rifle', 'grenade']] });
    const g = w.units.find((u) => u.team === 0 && u.role === 'rifle');
    const e = w.units.find((u) => u.team === 1);
    if (!g || !e) throw new Error('sem soldados');
    g.x = 200;
    g.guard = { aim: 0, facing: 1, shots: 2 };
    e.x = 260;
    w.cur = 1;
    w.active[1] = e.id;
    return { w, g, e };
  }

  it('com Trincheira atira uma vez a mais em quem anda no cone', () => {
    const { w, e } = guardWorld(['rifle', 'engineer']);
    run(w, 1, { left: true });
    expect(e.moving).toBe(true);
    expect(w.react).not.toBeNull();
    // primeiro quadro da reacao: ganha o tiro extra e ja dispara um
    run(w, 1);
    expect(w.react?.left).toBe(OVERWATCH_SHOTS_TRENCH - 1);
  });

  it('pega tambem o tanque andando', () => {
    const { w, e } = guardWorld(['rifle', 'grenade']);
    const t = tank(e.x);
    w.tanks = [t];
    e.inTank = 0;
    t.driver = e.id;
    run(w, 1, { left: true });
    expect(w.react).not.toBeNull();
  });

  it('vigia que cai no meio da reacao para de atirar', () => {
    const { w, g } = guardWorld(['rifle', 'grenade']);
    run(w, 1, { left: true });
    expect(w.react).not.toBeNull();
    g.alive = false;
    run(w, 1);
    expect(w.react).toBeNull();
  });
});

describe('quem atira cai no meio', () => {
  it('rajada e jato param', () => {
    const w = flatWorld({ squads: [['rifle', 'flamer'], ['rifle']] });
    const r = activate(w, 'rifle');
    step(w, { ...emptyInput(), fire: true, firePressed: true });
    run(w, 1);
    expect(w.burst).not.toBeNull();
    r.alive = false;
    run(w, 1);
    expect(w.burst).toBeNull();

    const w2 = flatWorld({ squads: [['flamer'], ['rifle']] });
    const f = activeUnit(w2);
    if (!f) throw new Error('sem lanca-chamas');
    step(w2, { ...emptyInput(), fire: true, firePressed: true });
    run(w2, 1);
    expect(w2.flame).not.toBeNull();
    f.alive = false;
    run(w2, 1);
    expect(w2.flame).toBeNull();
  });
});

describe('ceu e bola', () => {
  it('a bola quica no tanque', () => {
    const w = flatWorld();
    w.tanks = [tank(200)];
    w.balls = [{ x: 192, y: GROUND - 3, vx: 2.2, rot: 0, hit: [], hitTanks: [], life: 600 }];
    run(w, 3);
    expect(w.balls[0]?.hitTanks).toEqual([0]);
    expect(w.balls[0]?.vx).toBeLessThan(0);
  });

  it('o aviao entrega pecas para a mochila', () => {
    const w = flatWorld();
    const before = w.teams[0].inv.parts;
    w.planes = [{ x: 90, y: 20, dir: 1, drops: [{ kind: 'parts', x: 100, team: 0, amount: 2, done: false }] }];
    run(w, 30);
    expect(w.teams[0].inv.parts).toBe(before + 2);
  });

  it('vendaval nao passa do limite de rajadas visiveis', () => {
    const w = flatWorld({ weather: 'vendaval' });
    w.weather = 'vendaval';
    let jolts = 0;
    for (let i = 0; i < 2000 && jolts === 0; i++) {
      while (w.gusts.length < 40) w.gusts.push({ x: 0, y: 0, len: 10, life: 9999, max: 9999, sp: 0 });
      w.timer = 999;
      run(w, 1);
      jolts = banners(w).filter((b) => b === 'RAJADA DE VENTO!').length;
    }
    expect(jolts).toBe(1);
    expect(w.gusts.length).toBeLessThanOrEqual(40);
  });
});
