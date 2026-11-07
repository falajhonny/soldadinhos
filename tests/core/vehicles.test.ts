/**
 * Submarino enterrado (um por time), reforco escolhido no menu L e a CPU
 * usando os veiculos na estrategia.
 */
import { describe, expect, it } from 'vitest';

import { createWorld, makeUnit } from '../../src/core/levels';
import { activeUnit, roundOf, startTurn } from '../../src/core/turns';
import { step } from '../../src/core/world';
import { explode } from '../../src/core/combat';
import { aiPlan, evalBoom } from '../../src/core/ai';
import { emptyInput, type FrameInput, type MatchConfig, type World } from '../../src/core/types';
import { WORLD_H, WORLD_W } from '../../src/data/constants';
import { STRUCTURES } from '../../src/data/maps';

const GROUND = 150;

function flatWorld(over: Partial<MatchConfig> = {}): World {
  const cfg: MatchConfig = {
    map: 'quintal',
    mode: 'mata',
    weather: 'sol',
    kind: 'hot',
    difficulty: 1,
    squads: [
      ['rifle', 'radio', 'grenade', 'bazooka'],
      ['rifle', 'radio', 'grenade', 'bazooka'],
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

function sub(x: number, y: number, owner: number, state: 'buried' | 'ok'): World['tanks'][number] {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    hp: STRUCTURES.sub.hp,
    max: STRUCTURES.sub.hp,
    facing: 1,
    aim: 45,
    driver: -1,
    alive: true,
    grounded: true,
    state,
    kind: 'sub',
    ammo: STRUCTURES.sub.ammo,
    owner,
    fix: 0,
    moving: false,
    tread: 0,
    ant: 0,
    recoil: 0,
  };
}

function run(w: World, frames: number, inp: Partial<FrameInput> = {}): void {
  for (let i = 0; i < frames; i++) step(w, { ...emptyInput(), ...inp });
}

describe('submarino enterrado', () => {
  it('cada time tem o seu, enterrado do proprio lado', () => {
    const w = createWorld({
      map: 'quintal',
      mode: 'mata',
      weather: 'sol',
      kind: 'hot',
      difficulty: 1,
      squads: [['rifle'], ['rifle']],
      seed: 7,
    });
    const subs = w.tanks.filter((t) => t.kind === 'sub');
    expect(subs).toHaveLength(2);
    const [a, b] = [subs.find((t) => t.owner === 0), subs.find((t) => t.owner === 1)];
    expect(a?.state).toBe('buried');
    expect(b?.state).toBe('buried');
    expect(a && a.x < WORLD_W / 2).toBe(true);
    expect(b && b.x > WORLD_W / 2).toBe(true);
  });

  it('aparece quando as explosoes tiram a terra de cima', () => {
    const w = flatWorld();
    const s = sub(200, GROUND + 30, 0, 'buried');
    w.tanks = [s];
    run(w, 20);
    expect(s.state).toBe('buried');
    // cava um buraco ate o casco
    for (let y = GROUND; y < GROUND + 29; y++) for (let x = 180; x < 220; x++) w.terrain[y * WORLD_W + x] = 0;
    run(w, 20);
    expect(s.state).toBe('ok');
  });

  it('so o dono entra; dentro, dispara missil que gasta municao', () => {
    const w = flatWorld();
    const u = activeUnit(w);
    if (!u) throw new Error('sem soldado');
    const s = sub(u.x + 12, GROUND - 1, 1, 'ok');
    w.tanks = [s];
    run(w, 30, { right: true });
    expect(u.inTank).toBe(-1);

    const w2 = flatWorld();
    const u2 = activeUnit(w2);
    if (!u2) throw new Error('sem soldado');
    const s2 = sub(u2.x + 12, GROUND - 1, 0, 'ok');
    w2.tanks = [s2];
    run(w2, 30, { right: true });
    expect(u2.inTank).toBe(0);

    step(w2, { ...emptyInput(), firePressed: true, fire: true });
    run(w2, 20, { fire: true });
    run(w2, 1, { fireReleased: true });
    expect(w2.projs.some((p) => p.type === 'smissile')).toBe(true);
    expect(s2.ammo).toBe(STRUCTURES.sub.ammo - 1);
  });
});

describe('submarino na agua', () => {
  it('boia em vez de afundar, navega e so deixa sair na margem', () => {
    const w = flatWorld();
    // lago de x 150 a 260, fundo em GROUND+40, agua em GROUND+10
    for (let y = GROUND; y < GROUND + 40; y++) for (let x = 150; x < 260; x++) w.terrain[y * WORLD_W + x] = 0;
    w.water = GROUND + 10;
    const u = activeUnit(w);
    if (!u) throw new Error('sem soldado');
    const s = sub(190, GROUND - 1, u.team, 'ok');
    w.tanks = [s];
    s.grounded = false;
    s.driver = u.id;
    u.inTank = 0;
    run(w, 60);
    expect(s.alive).toBe(true);
    expect(s.afloat).toBe(true);
    expect(Math.round(s.y)).toBe(GROUND + 10 + 3);
    expect(u.drowned).toBe(false);

    // no meio do lago nao sai
    run(w, 1, { special: true });
    expect(u.inTank).toBe(0);

    // navega para a direita ate a margem e nao sobe na terra
    run(w, 200, { right: true });
    expect(s.x).toBeGreaterThan(200);
    expect(s.x).toBeLessThan(260 - 12);
    expect(s.alive).toBe(true);

    // na margem sai em terra seca
    run(w, 1, { special: true });
    expect(u.inTank).toBe(-1);
    run(w, 30);
    expect(u.drowned).toBe(false);
    expect(u.x).toBeGreaterThan(258);
  });
});

describe('submarino na enchente da morte subita', () => {
  function flood(): World {
    const w = flatWorld();
    // morrinho no meio, que a agua cobre depois
    for (let y = GROUND - 20; y < GROUND; y++) for (let x = 300; x < 340; x++) w.terrain[y * WORLD_W + x] = 1;
    return w;
  }
  const drive = (w: World, n: number, inp: Partial<FrameInput> = {}): void => {
    for (let i = 0; i < n; i++) {
      w.timer = 999;
      w.fuel = 999;
      step(w, { ...emptyInput(), ...inp });
    }
  };

  it('o submarino em terra boia quando a agua chega, sobe junto e navega ate por cima do morro', () => {
    const w = flood();
    const u = activeUnit(w);
    if (!u) throw new Error('sem soldado');
    const s = sub(200, GROUND - 1, u.team, 'ok');
    w.tanks = [s];
    s.driver = u.id;
    u.inTank = 0;
    drive(w, 10, { right: true });
    expect(s.afloat).toBeFalsy();
    expect(s.x).toBe(200);

    // enchente rasa: 2 px de agua sobre o chao ja da para navegar
    w.water = GROUND - 2;
    drive(w, 20);
    expect(s.afloat).toBe(true);
    let x0 = s.x;
    drive(w, 60, { right: true });
    expect(s.x).toBeGreaterThan(x0 + 30);
    // o morro ainda e terra seca: para na encosta
    drive(w, 200, { right: true });
    expect(s.x).toBeLessThan(300);

    // a agua sobe mais: o submarino sobe junto e passa por cima do morro
    w.water = GROUND - 40;
    drive(w, 20);
    expect(Math.round(s.y)).toBe(GROUND - 40 + 3);
    x0 = s.x;
    drive(w, 300, { right: true });
    expect(s.x).toBeGreaterThan(340);
    expect(s.alive).toBe(true);
    expect(u.drowned).toBe(false);
  });

  it('o submarino do engenheiro tambem boia e navega na enchente', () => {
    const w = flood();
    const v = makeUnit(w.units.length, 0, 'sub', 200, GROUND - 1);
    w.units.push(v);
    w.cur = 0;
    w.active[0] = v.id;
    drive(w, 10, { right: true });
    expect(v.x).toBe(200);
    w.water = GROUND - 2;
    drive(w, 20);
    const x0 = v.x;
    drive(w, 60, { right: true });
    expect(v.x).toBeGreaterThan(x0 + 30);
    expect(v.y).toBeLessThan(GROUND + 3);
    w.water = GROUND - 40;
    drive(w, 300, { right: true });
    expect(v.x).toBeGreaterThan(340);
    expect(v.alive).toBe(true);
  });
});

describe('reforco escolhido (L)', () => {
  it('gasta o reforco da mochila e chama o aviao com o soldado escolhido', () => {
    const w = flatWorld();
    run(w, 1, { call: 2 });
    expect(w.planes).toHaveLength(0);
    w.teams[0].inv.para = 1;
    run(w, 1, { call: 2 });
    expect(w.teams[0].inv.para).toBe(0);
    expect(w.planes).toHaveLength(1);
    const drop = w.planes[0]?.drops[0];
    expect(drop && drop.kind === 'trooper' ? drop.role : null).toBe('bazooka');
  });

  it('a rodada conta uma vez de cada time', () => {
    const w = flatWorld();
    w.turnN = 7;
    expect(roundOf(w)).toBe(4);
  });
});

describe('CPU e veiculos', () => {
  it('explodir em cima do proprio submarino enterrado vale pontos (cavar)', () => {
    const w = flatWorld({ kind: 'cpu' });
    const base = evalBoom(w, 1, 380, GROUND, 'grenade');
    w.tanks = [sub(380, GROUND + 30, 1, 'buried')];
    expect(evalBoom(w, 1, 380, GROUND, 'grenade')).toBeGreaterThan(base);
    // o do inimigo nao interessa
    w.tanks = [sub(380, GROUND + 30, 0, 'buried')];
    expect(evalBoom(w, 1, 380, GROUND, 'grenade')).toBe(base);
  });

  it('pilotando o submarino, a CPU planeja um tiro com ele', () => {
    const w = flatWorld({ kind: 'cpu' });
    w.cur = 1;
    const u = w.units.find((v) => v.team === 1 && v.role === 'rifle');
    if (!u) throw new Error('sem soldado');
    const s = sub(u.x, GROUND - 1, 1, 'ok');
    s.facing = -1;
    w.tanks = [s];
    u.inTank = 0;
    s.driver = u.id;
    // so o piloto pode jogar: os outros da CPU ficam fora
    for (const v of w.units) if (v.team === 1 && v !== u) v.alive = false;
    const plan = aiPlan(w, 1);
    expect(plan?.uid).toBe(u.id);
    expect(plan?.kind).toBe('shot');
  });

  it('com o submarino desenterrado no fundo da cratera, a CPU vai entrar nele', () => {
    const w = createWorld({
      map: 'quintal',
      mode: 'mata',
      weather: 'sol',
      kind: 'cpu',
      difficulty: 1,
      squads: [
        ['rifle', 'grenade', 'bazooka'],
        ['rifle', 'grenade', 'bazooka'],
      ],
      seed: 5,
    });
    startTurn(w);
    const s = w.tanks.find((t) => t.kind === 'sub' && t.owner === 1);
    if (!s) throw new Error('sem submarino');
    for (let k = 0; k < 12 && s.state === 'buried'; k++) {
      explode(w, s.x + ((k % 3) - 1) * 8, s.y - 30 + k * 3, 'rocket', { team: 0, role: 'bazooka', gold: false, uid: -1 });
      run(w, 20);
    }
    expect(s.state).toBe('ok');
    run(w, 200);
    w.cur = 1;
    w.phase = 'aim';
    w.fired = false;
    expect(aiPlan(w, 1)?.kind).toBe('enter');
  });

  it('na vantagem, o engenheiro da CPU vai consertar o tanque quebrado', () => {
    const w = flatWorld({ kind: 'cpu', squads: [['rifle', 'rifle'], ['engineer', 'rifle']] });
    w.cur = 1;
    const eng = w.units.find((v) => v.team === 1 && v.role === 'engineer');
    if (!eng) throw new Error('sem engenheiro');
    // jogador ferido e longe: nenhum tiro bom, a CPU esta na frente
    for (const v of w.units) if (v.team === 0) v.hp = 40;
    w.tanks = [{ ...sub(eng.x - 30, GROUND - 1, -1, 'ok'), kind: 'tank', state: 'broken', ammo: -1, hp: 40, max: 150 }];
    const plan = aiPlan(w, 1);
    expect(plan?.kind).toBe('repair');
    expect(plan?.uid).toBe(eng.id);
  });

  it('cavar ate o tanque enterrado vale mais quando a CPU esta na frente', () => {
    const w = flatWorld({ kind: 'cpu' });
    w.tanks = [{ ...sub(380, GROUND + 24, -1, 'buried'), kind: 'tank', ammo: -1, hp: 150, max: 150 }];
    const even = evalBoom(w, 1, 380, GROUND + 4, 'rocket');
    for (const v of w.units) if (v.team === 0) v.hp = 30;
    const ahead = evalBoom(w, 1, 380, GROUND + 4, 'rocket');
    expect(even).toBeGreaterThan(0);
    expect(ahead).toBeGreaterThan(even);
  });
});

describe('troca de vez sem atraso', () => {
  it('tanque encaixado numa cratera estreita fica parado (nao sobe e desce para sempre)', () => {
    const w = flatWorld();
    // cratera estreita: cabem as rodas (±9 px), mas o casco (±11 px) encosta
    // nas paredes antes das rodas tocarem o fundo
    for (let y = GROUND - 2; y < GROUND + 30; y++) for (let x = 190; x <= 210; x++) w.terrain[y * WORLD_W + x] = 0;
    w.tanks = [{ ...sub(200, GROUND - 20, -1, 'ok'), kind: 'tank', ammo: -1, hp: 150, max: 150 }];
    const t = w.tanks[0];
    if (!t) throw new Error('sem tanque');
    t.grounded = false;
    run(w, 120);
    let moving = 0;
    for (let i = 0; i < 60; i++) {
      run(w, 1);
      if (!t.grounded) moving++;
    }
    expect(moving).toBe(0);
  });

  it('parado depois do tiro, o tempo de fuga acaba em menos de 1 s', () => {
    const w = flatWorld();
    w.phase = 'aim';
    run(w, 1, { firePressed: true, fire: true });
    run(w, 30, { fire: true });
    run(w, 1, { fireReleased: true });
    expect(w.retreat).toBeGreaterThan(0);
    run(w, 50);
    expect(w.retreat).toBe(0);
  });

  it('andando no tempo de fuga, a fuga continua', () => {
    const w = flatWorld();
    run(w, 1, { firePressed: true, fire: true });
    run(w, 30, { fire: true });
    run(w, 1, { fireReleased: true });
    run(w, 50, { right: true });
    expect(w.retreat).toBeGreaterThan(0);
  });
});
