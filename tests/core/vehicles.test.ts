/**
 * Submarino enterrado (um por time), reforco escolhido no menu L e a CPU
 * usando os veiculos na estrategia.
 */
import { describe, expect, it } from 'vitest';

import { createWorld } from '../../src/core/levels';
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
});
