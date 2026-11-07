/**
 * Chefes da campanha: vez do chefe, vitoria, cada comportamento, dano
 * especial do robo, a mesa de jantar (queda) e o album de figurinhas.
 */
import { describe, expect, it } from 'vitest';

import { WORLD_H, WORLD_W } from '../../src/data/constants';
import { BOSSES, BOSS_HITS, BOSS_ORDER, type BossId } from '../../src/data/bosses';
import { MAPS, TABLE } from '../../src/data/maps';
import { DIRT, STEEL } from '../../src/data/materials';
import { createWorld, makeBoss } from '../../src/core/levels';
import { checkWin, endTurn, startTurn } from '../../src/core/turns';
import { step } from '../../src/core/world';
import { bossHurt, explode, fireBullet } from '../../src/core/combat';
import { nozzle, restY, sheltered, stepBossIdle, stepBossTurn } from '../../src/core/boss';
import { bossBox, bossCenter, bossDist, inBoss, liveBoss } from '../../src/core/bossBody';
import { evalBoom, ghostPositions } from '../../src/core/ai';
import { muzzle, raycast } from '../../src/core/physics';
import { Rng } from '../../src/core/rng';
import {
  addStickers,
  albumProgress,
  allStickers,
  bossKey,
  packSize,
  parseKey,
  rollPack,
  rollVariant,
  stickerKey,
  stickerName,
  VARIANTS,
} from '../../src/core/album';
import { emptyInput, type MatchConfig, type Unit, type World } from '../../src/core/types';

const GROUND = 150;

function flat(w: World): void {
  w.terrain.fill(0);
  for (let y = GROUND; y < WORLD_H; y++) for (let x = 0; x < WORLD_W; x++) w.terrain[y * WORLD_W + x] = DIRT;
  w.ponds = [];
  w.water = WORLD_H + 10;
  w.props = [];
  w.structs = [];
  w.tanks = [];
  w.crates = [];
  w.hide = null;
  for (const u of w.units) {
    u.y = GROUND - 1;
    u.vy = 0;
    u.grounded = true;
  }
  if (w.boss) w.boss.y = GROUND - 1;
}

function bossWorld(id: BossId, over: Partial<MatchConfig> = {}, keepMap = false): World {
  const d = BOSSES[id];
  const w = createWorld({
    map: d.map,
    mode: 'mata',
    weather: 'sol',
    kind: 'campanha',
    difficulty: 1,
    squads: [['rifle', 'grenade', 'bazooka', 'radio'], d.escort],
    seed: 42,
    boss: id,
    ...over,
  });
  if (!keepMap) flat(w);
  w.cosmetic = true;
  return w;
}

function boss(w: World): NonNullable<World['boss']> {
  if (!w.boss) throw new Error('sem chefe');
  return w.boss;
}

function green(w: World): Unit[] {
  return w.units.filter((u) => u.team === 0);
}

function run(w: World, n: number, until?: () => boolean): number {
  for (let i = 0; i < n; i++) {
    step(w, emptyInput());
    if (until?.()) return i;
  }
  return n;
}

/** Comeca a vez do chefe e roda ate ela acabar; devolve os quadros. */
function bossTurn(w: World, max = 3000): number {
  w.cur = 1;
  const b = boss(w);
  b.acted = false;
  endTurn(w);
  expect(w.phase).toBe('boss');
  return run(w, max, () => w.phase !== 'boss');
}

/* ------------------------------------------------------------ estrutura */

describe('chefes: estrutura', () => {
  it('cada chefe tem mapa, ato e escolta', () => {
    BOSS_ORDER.forEach((id, i) => {
      const d = BOSSES[id];
      expect(d.ato).toBe(i + 1);
      expect(MAPS[d.map]).toBeTruthy();
      expect(d.escort.length).toBeGreaterThan(0);
      expect(d.dica.length).toBeGreaterThan(10);
    });
  });

  it('o mundo nasce com o chefe no chao; sem chefe, null', () => {
    const w = bossWorld('gato', {}, true);
    const b = boss(w);
    expect(b.hp).toBe(BOSSES.gato.hp);
    expect(b.alive).toBe(true);
    expect(b.armor).toBe(0);
    expect(makeBoss('robo', w.terrain).armor).toBe(BOSS_HITS.armor);
    const plain = createWorld({
      map: 'quintal',
      mode: 'mata',
      weather: 'sol',
      kind: 'cpu',
      difficulty: 1,
      squads: [['rifle'], ['rifle']],
      seed: 1,
    });
    expect(plain.boss).toBeNull();
    expect(liveBoss(plain)).toBeNull();
    expect(inBoss(plain, 0, 0)).toBe(false);
  });

  it('caixa, distancia e centro', () => {
    const w = bossWorld('robo');
    const b = boss(w);
    const r = bossBox(b);
    expect(r.x1 - r.x0).toBe(BOSSES.robo.w);
    expect(r.y1 - r.y0).toBe(BOSSES.robo.h);
    const c = bossCenter(b);
    expect(bossDist(b, c.x, c.y)).toBe(0);
    expect(bossDist(b, r.x1 + 10, c.y)).toBeCloseTo(10);
    expect(bossDist(b, c.x, r.y0 - 5)).toBeCloseTo(5);
    expect(inBoss(w, c.x, c.y)).toBe(true);
    b.alive = false;
    expect(inBoss(w, c.x, c.y)).toBe(false);
  });
});

/* -------------------------------------------------------------- turnos */

describe('chefes: turnos e vitoria', () => {
  it('derrotar o chefe vence mesmo com escolta viva; perder a tropa perde', () => {
    const w = bossWorld('gato');
    expect(checkWin(w)).toBeNull();
    for (const u of w.units) if (u.team === 1) u.alive = false;
    expect(checkWin(w)).toBeNull();
    for (const u of w.units) if (u.team === 1) u.alive = true;
    boss(w).alive = false;
    expect(checkWin(w)).toBe('win');
    for (const u of green(w)) u.alive = false;
    expect(checkWin(w)).toBe('draw');
    boss(w).alive = true;
    expect(checkWin(w)).toBe('lose');
  });

  it('depois da escorta vem o chefe, depois o verde', () => {
    const w = bossWorld('gato');
    startTurn(w);
    w.cur = 1;
    startTurn(w);
    expect(boss(w).acted).toBe(false);
    endTurn(w);
    expect(w.phase).toBe('boss');
    expect(w.cur).toBe(1);
    run(w, 3000, () => w.phase !== 'boss');
    expect(w.cur).toBe(0);
    expect(boss(w).state).toBe('idle');
  });

  it('sem escorta viva, o chefe joga direto', () => {
    const w = bossWorld('gato');
    for (const u of w.units) if (u.team === 1) u.alive = false;
    w.cur = 1;
    startTurn(w);
    expect(w.phase).toBe('boss');
  });

  it('sem verdes vivos, o chefe nao joga e a partida acaba', () => {
    const w = bossWorld('gato');
    for (const u of green(w)) u.alive = false;
    w.cur = 1;
    boss(w).acted = false;
    endTurn(w);
    expect(w.phase).toBe('over');
    expect(w.result).toBe('lose');
  });

  it('chefe morto nao faz nada na vez e sai de cena', () => {
    const w = bossWorld('carrinho');
    const b = boss(w);
    b.alive = false;
    expect(stepBossTurn(w)).toBe(true);
    const x = b.x;
    for (let i = 0; i < 5; i++) stepBossIdle(w);
    expect(b.x).not.toBe(x);
    const h = bossWorld('irmao');
    boss(h).alive = false;
    const y = boss(h).y;
    stepBossIdle(h);
    expect(boss(h).y).toBeLessThan(y);
    const r = bossWorld('robo');
    boss(r).alive = false;
    const rx = boss(r).x;
    stepBossIdle(r);
    expect(boss(r).x).toBe(rx);
  });

  it('o chefe assenta quando o chao some embaixo', () => {
    const w = bossWorld('robo');
    const b = boss(w);
    b.y = GROUND - 20;
    w.phase = 'aim';
    stepBossIdle(w);
    expect(b.y).toBe(GROUND - 17);
    for (let i = 0; i < 10; i++) stepBossIdle(w);
    expect(b.y).toBe(restY(w, b.x));
    b.y = GROUND + 5;
    stepBossIdle(w);
    expect(b.y).toBe(GROUND - 1);
    stepBossIdle(bossWorld('gato', {}, true));
    const none = bossWorld('gato');
    none.boss = null;
    stepBossIdle(none);
    expect(stepBossTurn(none)).toBe(true);
  });
});

/* -------------------------------------------------------------- dano */

describe('chefes: dano', () => {
  it('bala e explosao machucam; a escorta nao machuca o chefe', () => {
    const w = bossWorld('gato');
    const b = boss(w);
    const u = green(w)[0];
    expect(bossHurt(w, 20, { team: 0, role: 'rifle', kind: 'bullet', uid: u.id })).toBe(20);
    expect(b.hp).toBe(BOSSES.gato.hp - 20);
    expect(b.flash).toBeGreaterThan(0);
    expect(u.dealt).toBeGreaterThanOrEqual(20);
    expect(bossHurt(w, 50, { team: 1, role: 'bazooka', kind: 'boom' })).toBe(0);
    expect(bossHurt(w, 0, { team: 0 })).toBe(0);
    const c = bossCenter(b);
    const before = b.hp;
    explode(w, c.x, c.y, 'rocket', { team: 0, role: 'bazooka' });
    expect(b.hp).toBeLessThan(before);
  });

  it('derrotado: foge, anuncia e a partida e vencida', () => {
    const w = bossWorld('gato');
    const b = boss(w);
    bossHurt(w, 9999, { team: 0, role: 'bazooka', kind: 'boom' });
    expect(b.alive).toBe(false);
    expect(b.state).toBe('flee');
    expect(w.events.some((e) => e.kind === 'banner' && e.text === BOSSES.gato.derrota)).toBe(true);
    expect(checkWin(w)).toBe('win');
    expect(bossHurt(w, 10, { team: 0 })).toBe(0);
  });

  it('robo: granada abre a blindagem; aberta, a bazuca pega forte e a bala fraca', () => {
    const w = bossWorld('robo');
    const b = boss(w);
    const hp = b.hp;
    // fechado: bala quase nao faz nada
    const tiny = bossHurt(w, 20, { team: 0, role: 'rifle', kind: 'bullet' });
    expect(tiny).toBe(2);
    const bz = bossHurt(w, 40, { team: 0, role: 'bazooka', kind: 'boom' });
    expect(bz).toBe(6);
    expect(b.armor).toBe(BOSS_HITS.armor);
    // granada desgasta ate abrir
    bossHurt(w, 40, { team: 0, role: 'grenade', kind: 'boom' });
    expect(b.armor).toBe(BOSS_HITS.armor - 40);
    bossHurt(w, 40, { team: 0, role: 'grenade', kind: 'boom' });
    expect(b.armor).toBe(0);
    expect(b.open).toBe(BOSS_HITS.armorOpenTurns);
    expect(w.events.some((e) => e.kind === 'banner' && /BLINDAGEM ABERTA/.test(e.text))).toBe(true);
    const open = bossHurt(w, 40, { team: 0, role: 'bazooka', kind: 'boom' });
    expect(open).toBe(88);
    expect(bossHurt(w, 20, { team: 0, role: 'rifle', kind: 'bullet' })).toBe(5);
    expect(bossHurt(w, 20, { team: 0, role: 'grenade', kind: 'boom' })).toBe(14);
    expect(b.hp).toBeLessThan(hp);
  });

  it('o tiro de fuzil acerta o chefe no caminho', () => {
    const w = bossWorld('gato');
    const b = boss(w);
    const u = green(w)[0];
    u.x = b.x - 60;
    u.facing = 1;
    for (const v of w.units) if (v !== u) v.alive = false;
    const c = bossCenter(b);
    const h = raycast(w, u.x, c.y, 1, 0, 200, u.id);
    expect(h.boss).toBe(true);
    expect(raycast(w, u.x, c.y, 1, 0, 200, u.id, true).boss).toBeUndefined();
    const hp = b.hp;
    fireBullet(w, u, 0, 300, 10, false, { team: 0, role: 'rifle', uid: u.id }, raycast, muzzle, false);
    expect(b.hp).toBeLessThan(hp);
  });

  it('lanca-chamas queima o chefe', () => {
    const w = bossWorld('aspirador');
    const b = boss(w);
    const c = bossCenter(b);
    w.flames.push({ x: c.x - 1, y: c.y, vx: 0.5, vy: 0, life: 30, team: 0, uid: -1, gold: false });
    const hp = b.hp;
    w.phase = 'fire';
    run(w, 3);
    expect(b.hp).toBeLessThan(hp);
  });
});

/* ------------------------------------------------------- comportamentos */

describe('chefes: comportamentos', () => {
  it('gato atravessa e atropela quem esta exposto; quem esta na lata escapa', () => {
    const w = bossWorld('gato');
    const [a, hid] = green(w) as [Unit, Unit];
    for (const u of w.units) if (u !== a && u !== hid) u.alive = false;
    a.x = 200;
    hid.x = 300;
    hid.hidden = true;
    const n = bossTurn(w);
    expect(n).toBeLessThan(3000);
    expect(a.hp).toBeLessThan(a.max);
    expect(hid.hp).toBe(hid.max);
    expect(boss(w).x).toBeLessThan(60);
    // na vez seguinte volta para o outro lado
    a.hp = a.max;
    a.x = 300;
    a.y = GROUND - 1;
    bossTurn(w);
    expect(boss(w).x).toBeGreaterThan(WORLD_W - 60);
  });

  it('gato derruba tanque tambem', () => {
    const w = bossWorld('gato');
    for (const u of w.units) if (u.team === 0) u.x = 30;
    w.tanks.push({
      x: 250,
      y: GROUND - 1,
      vx: 0,
      vy: 0,
      hp: 100,
      max: 100,
      alive: true,
      facing: 1,
      aim: 0,
      grounded: true,
      driver: -1,
      owner: -1,
      kind: 'tank',
      state: 'ok',
      ammo: 5,
      recoil: 0,
      ant: 0,
      moving: false,
    } as unknown as World['tanks'][number]);
    bossTurn(w);
    expect(w.tanks[0]?.hp).toBeLessThan(100);
  });

  it('aspirador puxa quem esta exposto e machuca no bocal', () => {
    const w = bossWorld('aspirador');
    const [a] = green(w) as [Unit];
    for (const u of w.units) if (u !== a) u.alive = false;
    a.x = 300;
    w.crates.push({ x: 320, y: GROUND - 1, vy: 0, para: false, alive: true, type: 'hp' } as unknown as World['crates'][number]);
    bossTurn(w);
    expect(a.hp).toBeLessThan(a.max);
    expect(w.crates.some((c) => c.alive && c.x > 300)).toBe(false);
  });

  it('aspirador: atras de uma parede ninguem e puxado', () => {
    const w = bossWorld('aspirador');
    const [a] = green(w) as [Unit];
    for (const u of w.units) if (u !== a) u.alive = false;
    a.x = 200;
    // parede de aco entre o soldado e o aspirador
    for (let y = GROUND - 30; y < GROUND; y++) for (let x = 206; x < 214; x++) w.terrain[y * WORLD_W + x] = STEEL;
    const N = nozzle(boss(w));
    expect(sheltered(w, a.x, a.y - 8, N.x, N.y)).toBe(true);
    const x0 = a.x;
    bossTurn(w);
    expect(a.hp).toBe(a.max);
    expect(Math.abs(a.x - x0)).toBeLessThan(8);
  });

  it('robo anda e atira laser em quem esta a vista', () => {
    const w = bossWorld('robo');
    const [a] = green(w) as [Unit];
    for (const u of w.units) if (u !== a) u.alive = false;
    a.x = 300;
    const x0 = boss(w).x;
    bossTurn(w);
    expect(boss(w).x).toBeLessThan(x0);
    expect(a.hp).toBeLessThan(a.max);
  });

  it('robo: ninguem a vista, lanca a pilha-bomba por cima', () => {
    const w = bossWorld('robo');
    const [a] = green(w) as [Unit];
    for (const u of w.units) if (u !== a) u.alive = false;
    a.x = 200;
    for (let y = GROUND - 80; y < GROUND; y++) for (let x = 300; x < 330; x++) w.terrain[y * WORLD_W + x] = STEEL;
    w.cur = 1;
    boss(w).acted = false;
    endTurn(w);
    let lobbed = false;
    for (let i = 0; i < 3000 && w.phase === 'boss'; i++) {
      step(w, emptyInput());
      if (w.events.some((e) => e.kind === 'banner' && e.text === 'PILHA-BOMBA!')) lobbed = true;
    }
    expect(lobbed).toBe(true);
  });

  it('robo: a blindagem fecha depois das rodadas abertas', () => {
    const w = bossWorld('robo');
    const b = boss(w);
    b.armor = 0;
    b.open = 1;
    bossTurn(w);
    expect(b.open).toBe(0);
    expect(b.armor).toBe(BOSS_HITS.armor);
    b.open = 2;
    bossTurn(w);
    expect(b.open).toBe(1);
  });

  it('carrinho patrulha na vez do verde e arranca na dele atropelando', () => {
    const w = bossWorld('carrinho');
    const b = boss(w);
    w.phase = 'aim';
    const x0 = b.x;
    for (let i = 0; i < 30; i++) stepBossIdle(w);
    expect(b.x).not.toBe(x0);
    // vai e volta perto do ponto de estacionar
    for (let i = 0; i < 600; i++) stepBossIdle(w);
    expect(Math.abs(b.x - b.tx)).toBeLessThanOrEqual(47);
    const [a] = green(w) as [Unit];
    for (const u of w.units) if (u !== a) u.alive = false;
    a.x = b.x - 120;
    bossTurn(w);
    expect(a.hp).toBeLessThan(a.max);
    expect(b.tx).toBe(b.x);
  });

  it('carrinho salta rampa, vira na parede e na borda', () => {
    const w = bossWorld('carrinho');
    const b = boss(w);
    const [a] = green(w) as [Unit];
    for (const u of w.units) if (u !== a) u.alive = false;
    a.x = 60;
    // rampa baixa e uma parede alta mais adiante
    for (let y = GROUND - 4; y < GROUND; y++) for (let x = 340; x < 380; x++) w.terrain[y * WORLD_W + x] = DIRT;
    for (let y = GROUND - 40; y < GROUND; y++) for (let x = 100; x < 108; x++) w.terrain[y * WORLD_W + x] = STEEL;
    let jumped = false;
    w.cur = 1;
    b.acted = false;
    endTurn(w);
    for (let i = 0; i < 3000 && w.phase === 'boss'; i++) {
      step(w, emptyInput());
      if (b.vy < 0) jumped = true;
    }
    expect(jumped).toBe(true);
    expect(b.x).toBeGreaterThan(14);
    // patrulha batendo na parede vira
    b.x = 116;
    b.tx = 116;
    b.facing = -1;
    w.phase = 'aim';
    for (let i = 0; i < 40; i++) stepBossIdle(w);
    expect(b.facing).toBe(1);
    // borda do mundo
    b.state = 'dash';
    b.x = 15;
    b.vx = -4;
    b.facing = -1;
    w.phase = 'boss';
    stepBossTurn(w);
    expect(b.facing).toBe(1);
  });

  it('irmao pega o mais forte, carrega e solta em outro lugar da mesa', () => {
    const w = bossWorld('irmao', {}, true);
    const units = green(w);
    for (const u of w.units) if (u.team === 1) u.alive = false;
    const strong = units[2];
    strong.hp = strong.max + 10;
    const x0 = strong.x;
    let grabbed = false;
    w.cur = 1;
    boss(w).acted = false;
    endTurn(w);
    for (let i = 0; i < 4000 && w.phase === 'boss'; i++) {
      step(w, emptyInput());
      if (boss(w).held === strong.id) grabbed = true;
    }
    expect(grabbed).toBe(true);
    expect(strong.x).not.toBe(x0);
    expect(boss(w).held).toBe(-1);
  });

  it('irmao sem ninguem exposto da um tapa na mesa', () => {
    const w = bossWorld('irmao');
    for (const u of w.units) if (u.team === 0) u.hidden = true;
    for (const u of w.units) if (u.team === 1) u.alive = false;
    const n = bossTurn(w, 4000);
    expect(n).toBeLessThan(4000);
    expect(boss(w).state).toBe('idle');
  });

  it('lados: gato foge para a esquerda, aspirador e robo olham para a direita', () => {
    const g = bossWorld('gato');
    boss(g).x = 100;
    boss(g).alive = false;
    stepBossIdle(g);
    expect(boss(g).x).toBeLessThan(100);
    for (const id of ['aspirador', 'robo'] as const) {
      const w = bossWorld(id);
      const [a] = green(w) as [Unit];
      for (const u of w.units) if (u !== a) u.alive = false;
      boss(w).x = 60;
      a.x = 400;
      w.crumbs.push({ x: 300, y: GROUND - 20, vx: 0, vy: 0, m: DIRT, life: 99 });
      bossTurn(w);
      expect(boss(w).facing, id).toBe(1);
    }
  });

  it('robo: o laser para no tanque no caminho', () => {
    const w = bossWorld('robo');
    const [a] = green(w) as [Unit];
    for (const u of w.units) if (u !== a) u.alive = false;
    a.x = 200;
    w.tanks.push({ x: 330, y: GROUND - 1, vx: 0, vy: 0, hp: 100, max: 100, alive: true, facing: 1, grounded: true, state: 'ok', kind: 'tank', driver: -1, owner: -1 } as unknown as World['tanks'][number]);
    // o tanque so e visto pelo raio: o soldado fica escondido atras dele (mesma linha)
    a.y = GROUND - 1;
    w.cur = 1;
    boss(w).acted = false;
    endTurn(w);
    run(w, 3000, () => w.phase !== 'boss');
    expect((w.tanks.at(-1)?.hp ?? 100) < 100 || a.hp < a.max).toBe(true);
  });

  it('carrinho sem ninguem a vista arranca para o outro lado', () => {
    const w = bossWorld('carrinho');
    for (const u of w.units) u.hidden = u.team === 0;
    for (const u of w.units) if (u.team === 1) u.alive = false;
    const n = bossTurn(w);
    expect(n).toBeLessThan(3000);
  });

  it('irmao na mesa: tapa quando ninguem esta exposto; joga em varios lugares', () => {
    const w = bossWorld('irmao', {}, true);
    for (const u of w.units) if (u.team === 0) u.hidden = true;
    for (const u of w.units) if (u.team === 1) u.alive = false;
    expect(bossTurn(w, 4000)).toBeLessThan(4000);
    for (let seed = 1; seed < 14; seed++) {
      const t = bossWorld('irmao', { seed }, true);
      for (const u of t.units) if (u.team === 1) u.alive = false;
      expect(bossTurn(t, 4000)).toBeLessThan(4000);
    }
    // chao reto abaixo da linha de queda: sem colunas seguras, vai para o meio
    const f = bossWorld('irmao');
    for (const u of f.units) if (u.team === 1) u.alive = false;
    expect(bossTurn(f, 4000)).toBeLessThan(4000);
  });

  it('robo aberto: dano sem funcao conhecida; bala dourada', () => {
    const w = bossWorld('robo');
    const b = boss(w);
    b.open = 1;
    b.armor = 0;
    expect(bossHurt(w, 10, { team: 0, kind: 'boom' })).toBe(7);
    const u = green(w)[0];
    for (const v of w.units) if (v !== u) v.alive = false;
    u.x = b.x - 60;
    u.facing = 1;
    const hp = b.hp;
    fireBullet(w, u, 0, 300, 10, false, { team: 0, role: 'rifle', uid: u.id, gold: true }, raycast, muzzle, false);
    expect(b.hp).toBeLessThan(hp);
  });

  it('a vez de cada chefe termina sozinha no mapa dele', () => {
    for (const id of BOSS_ORDER) {
      const w = bossWorld(id, {}, true);
      const n = bossTurn(w, 5000);
      expect(n, id).toBeLessThan(5000);
    }
  });
});

/* ------------------------------------------------------------- mesa */

describe('mesa de jantar', () => {
  function mesa(): World {
    const w = createWorld({
      map: 'mesa',
      mode: 'mata',
      weather: 'sol',
      kind: 'hot',
      difficulty: 1,
      squads: [['rifle', 'grenade'], ['rifle', 'grenade']],
      seed: 9,
      vest: true,
    });
    w.cosmetic = true;
    return w;
  }

  it('tampo, pratos, copos e saleiros; sem submarino enterrado', () => {
    const w = mesa();
    expect(w.fallY).toBe(TABLE.fall);
    expect(w.tanks.some((t) => t.kind === 'sub')).toBe(false);
    const mid = Math.round((TABLE.x0 + TABLE.x1) / 2);
    expect(w.terrain[(TABLE.top + 4) * WORLD_W + mid]).toBe(DIRT);
    // fora da mesa, so o chao da cozinha la embaixo
    expect(w.terrain[(TABLE.top + 4) * WORLD_W + 4]).toBe(0);
    for (const u of w.units) expect(u.y).toBeLessThan(TABLE.fall);
  });

  it('quem cai da mesa esta fora; tanque e caixa tambem; o colete volta de paraquedas', () => {
    const w = mesa();
    const u = w.units[0];
    u.x = 8;
    u.y = TABLE.fall + 5;
    w.tanks.push({ x: 8, y: TABLE.fall + 5, alive: true, hp: 50, state: 'ok', kind: 'tank' } as unknown as World['tanks'][number]);
    w.crates.push({ x: 8, y: TABLE.fall + 5, alive: true, para: false, vy: 0 } as unknown as World['crates'][number]);
    w.vest = { x: 505, y: TABLE.fall + 5, vy: 1, para: false, holder: -1, left: 3 };
    w.phase = 'aim';
    w.cur = 1;
    step(w, emptyInput());
    expect(u.alive).toBe(false);
    expect(w.tanks.at(-1)?.alive).toBe(false);
    expect(w.crates.some((c) => c.alive && c.y > TABLE.fall)).toBe(false);
    expect(w.vest?.para).toBe(true);
    expect(w.events.some((e) => e.kind === 'banner' && e.text === 'CAIU DA MESA!')).toBe(true);
  });

  it('quem esta dentro do tanque cai junto', () => {
    const w = mesa();
    const u = w.units[0];
    w.tanks.push({ x: 8, y: TABLE.fall + 5, alive: true, hp: 50, state: 'ok', kind: 'tank' } as unknown as World['tanks'][number]);
    u.inTank = w.tanks.length - 1;
    w.phase = 'aim';
    w.cur = 1;
    step(w, emptyInput());
    expect(u.alive).toBe(false);
  });

  it('a CPU nao anda para fora da mesa', () => {
    const w = mesa();
    const u = w.units[0];
    u.x = TABLE.x0 + 12;
    const gs = ghostPositions(w, u, 400, true);
    for (const g of gs) expect(g.y).toBeLessThan(TABLE.fall);
  });
});

/* ------------------------------------------------------------- IA */

describe('IA com chefe', () => {
  it('a escorta evita acertar o chefe; o verde gosta', () => {
    const w = bossWorld('gato');
    const c = bossCenter(boss(w));
    for (const u of w.units) u.x = 30;
    expect(evalBoom(w, 1, c.x, c.y, 'rocket')).toBeLessThan(0);
    expect(evalBoom(w, 0, c.x, c.y, 'rocket')).toBeGreaterThan(0);
  });
});

/* ------------------------------------------------------------- album */

describe('album de figurinhas', () => {
  it('tem 4 acabamentos por funcao e um por chefe', () => {
    const all = allStickers();
    expect(all.length).toBe(8 * VARIANTS.length + BOSS_ORDER.length);
    expect(new Set(all).size).toBe(all.length);
    expect(VARIANTS.reduce((a, v) => a + v.chance, 0)).toBeCloseTo(1);
    for (const k of all) expect(parseKey(k)).not.toBeNull();
    expect(parseKey('xx:normal')).toBeNull();
    expect(parseKey('rifle:azul')).toBeNull();
    expect(parseKey('boss:dragao')).toBeNull();
    expect(parseKey(bossKey('gato'))).toEqual({ boss: 'gato' });
    expect(parseKey('boss')).toBeNull();
    expect(parseKey('rifle')).toBeNull();
  });

  it('sorteio respeita as chances (mais ou menos)', () => {
    const rng = new Rng(7);
    const n: Record<string, number> = {};
    for (let i = 0; i < 5000; i++) {
      const v = rollVariant(rng);
      n[v] = (n[v] ?? 0) + 1;
    }
    expect((n.normal ?? 0) / 5000).toBeGreaterThan(0.64);
    expect((n.derretido ?? 0) / 5000).toBeLessThan(0.1);
    expect(n.dourado).toBeGreaterThan(0);
    expect(n.transparente).toBeGreaterThan(0);
    const fake = { next: () => 0.99999 } as unknown as Rng;
    expect(rollVariant(fake)).toBe('derretido');
    const over = { next: () => 1.5 } as unknown as Rng;
    expect(rollVariant(over)).toBe('normal');
  });

  it('pacotes, colar e progresso', () => {
    expect(packSize('cpu', 'win')).toBe(3);
    expect(packSize('campanha', 'lose')).toBe(1);
    expect(packSize('hot', 'win')).toBe(2);
    expect(packSize('online', 'draw')).toBe(2);
    const pack = rollPack(new Rng(3), 3);
    expect(pack.length).toBe(3);
    const album: Record<string, number> = {};
    const fresh = addStickers(album, [stickerKey('rifle', 'dourado'), stickerKey('rifle', 'dourado'), 'lixo', bossKey('robo')]);
    expect(fresh).toEqual([stickerKey('rifle', 'dourado'), bossKey('robo')]);
    expect(album['rifle:dourado']).toBe(2);
    expect(album.lixo).toBeUndefined();
    expect(addStickers(album, [stickerKey('rifle', 'dourado')])).toEqual([]);
    expect(albumProgress(album)).toEqual({ have: 2, total: allStickers().length });
  });

  it('nomes', () => {
    const role = (r: string): string => r.toUpperCase();
    const bn = (b: string): string => `chefe ${b}`;
    expect(stickerName('rifle:normal', role, bn)).toBe('RIFLE');
    expect(stickerName('rifle:dourado', role, bn)).toBe('RIFLE Dourado');
    expect(stickerName('boss:gato', role, bn)).toBe('chefe gato');
    expect(stickerName('???', role, bn)).toBe('???');
  });
});
