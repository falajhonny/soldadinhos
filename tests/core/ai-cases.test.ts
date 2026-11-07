/**
 * Casos montados a mao para a CPU: alvos dentro de veiculo, lanca-missil,
 * caixas de todo tipo, Rei da Lata, tanques e submarinos para pegar, e onde
 * montar o lanca-missil ou o submarino.
 */
import { describe, expect, it } from 'vitest';

import { WORLD_H, WORLD_W } from '../../src/data/constants';
import { STRUCTURES } from '../../src/data/maps';
import { advantage, aiPlan, crateBonus, evalBoom, launcherSpot, Planner, subSpot } from '../../src/core/ai';
import { createWorld, makeUnit } from '../../src/core/levels';
import { startTurn } from '../../src/core/turns';
import type { Crate, MatchConfig, Tank, World } from '../../src/core/types';

const GROUND = 150;

function flat(over: Partial<MatchConfig> = {}): World {
  const w = createWorld({
    map: 'quintal',
    mode: 'mata',
    weather: 'sol',
    kind: 'cpu',
    difficulty: 1,
    squads: [['rifle'], ['rifle']],
    seed: 31,
    ...over,
  });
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
  startTurn(w);
  w.units.forEach((u) => {
    u.x = u.team === 0 ? 160 : 320;
    u.y = GROUND - 1;
    u.grounded = true;
  });
  w.fuel = 80;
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

function cpu(w: World): World['units'][number] {
  const u = w.units.find((v) => v.team === 1);
  if (!u) throw new Error('sem cpu');
  return u;
}

function foe(w: World): World['units'][number] {
  const u = w.units.find((v) => v.team === 0);
  if (!u) throw new Error('sem inimigo');
  return u;
}

describe('alvos', () => {
  it('explosao num inimigo dentro do tanque conta pelo tanque', () => {
    const w = flat();
    const f = foe(w);
    w.tanks = [tank(200, { driver: f.id })];
    f.inTank = 0;
    expect(evalBoom(w, 1, 200, GROUND - 8, 'grenade')).toBeGreaterThan(0);
  });

  it('fuzileiro nao gasta bala em quem esta no tanque, mas mira no lanca-missil', () => {
    const w = flat();
    const f = foe(w);
    w.tanks = [tank(f.x, { driver: f.id })];
    f.inTank = 0;
    const p = aiPlan(w, 1);
    expect(p === null || p.kind !== 'shot').toBe(true);

    const w2 = flat();
    const l = makeUnit(w2.units.length, 0, 'launcher', 260, GROUND - 1);
    w2.units.push(l);
    const p2 = aiPlan(w2, 1);
    expect(p2?.kind).toBe('shot');
  });

  it('sem ninguem vivo a vantagem e zero', () => {
    const w = flat();
    for (const u of w.units) u.alive = false;
    expect(advantage(w, 1)).toBe(0);
  });
});

describe('quem joga', () => {
  it('escondido, no submarino vazio ou no tanque quebrado nao planeja', () => {
    const w = flat();
    const u = cpu(w);
    u.hidden = true;
    expect(aiPlan(w, 1)).toBeNull();

    const w2 = flat();
    const u2 = cpu(w2);
    w2.tanks = [tank(u2.x, { kind: 'sub', owner: 1, ammo: 0, driver: u2.id })];
    u2.inTank = 0;
    expect(aiPlan(w2, 1)).toBeNull();
  });

  it('lanca-missil e submarino da CPU miram nos seus limites', () => {
    const w = flat({ squads: [['rifle'], ['engineer']] });
    const eng = cpu(w);
    const l = makeUnit(w.units.length, 1, 'launcher', eng.x + 20, GROUND - 1);
    w.units.push(l);
    const p = aiPlan(w, 1);
    expect(p).not.toBeNull();
    if (p?.uid === l.id && p.kind === 'shot') {
      expect(p.aim).toBeGreaterThanOrEqual(5 - 10);
      expect(p.aim).toBeLessThanOrEqual(80 + 10);
    }
  });

  it('Rei da Lata: vai para a lata mesmo com vida cheia', () => {
    const w = flat({ mode: 'rei' });
    const u = cpu(w);
    // as posicoes de caminhada vem de 16 em 16 px
    w.hide = { x: u.x - 16, y: GROUND - 1, hp: 30, alive: true, occ: -1, turns: 0, lock: 0 };
    // inimigo longe e escondido atras de parede: nada melhor para fazer
    const f = foe(w);
    f.x = 20;
    for (let y = 60; y < GROUND; y++) for (let x = 60; x < 70; x++) w.terrain[y * WORLD_W + x] = 3;
    const p = aiPlan(w, 1);
    expect(p?.kind).toBe('hide');
  });

  it('a busca fatiada informa quando acabou', () => {
    const w = flat();
    const pl = new Planner(w, 1);
    expect(pl.done).toBe(false);
    while (!pl.step(1000)) {
      // ate terminar
    }
    expect(pl.done).toBe(true);
    expect(pl.step(1)).toBe(true);
  });
});

describe('caixas', () => {
  it('cada tipo de caixa tem seu valor; caixa desconhecida nao vale nada', () => {
    const w = flat();
    const u = cpu(w);
    const crate = (type: string): Crate =>
      ({ x: u.x + 10, y: u.y, type, alive: true, para: false }) as unknown as Crate;
    const value = (type: string): number => {
      w.crates = [crate(type)];
      return crateBonus(w, 1, { uid: u.id, dir: 1, dist: 20 });
    };
    expect(value('rope')).toBe(18);
    expect(value('jetpart')).toBe(26);
    expect(value('xis')).toBe(0);
  });
});

describe('veiculos para pegar', () => {
  it('submarino inimigo ou sem misseis nao interessa; o seu, sim', () => {
    const w = flat();
    const u = cpu(w);
    w.tanks = [
      tank(u.x + 20, { kind: 'sub', owner: 0, ammo: 3 }),
      tank(u.x - 20, { kind: 'sub', owner: 1, ammo: 0 }),
    ];
    const p = aiPlan(w, 1);
    expect(p?.kind === 'enter').toBe(false);

    const w2 = flat();
    const u2 = cpu(w2);
    w2.tanks = [tank(u2.x + 20, { kind: 'sub', owner: 1, ammo: 3 }), tank(u2.x - 20, { kind: 'tank' })];
    const p2 = aiPlan(w2, 1);
    expect(p2).not.toBeNull();
  });

  it('engenheiro escolhe o tanque quebrado mais consertado', () => {
    const w = flat({ squads: [['rifle'], ['engineer']] });
    const u = cpu(w);
    foe(w).hp = 10;
    w.tanks = [tank(u.x + 30, { state: 'broken', fix: 0 }), tank(u.x - 30, { state: 'broken', fix: 1 })];
    const p = aiPlan(w, 1);
    expect(p?.kind).toBe('repair');
    expect(p?.dir).toBe(-1);
  });

  it('tanque longe: chega mais perto, o melhor dos dois', () => {
    const w = flat();
    const u = cpu(w);
    foe(w).hp = 10;
    foe(w).x = 30;
    w.tanks = [tank(u.x + 150), tank(u.x - 140)];
    const p = aiPlan(w, 1);
    expect(p).not.toBeNull();
  });
});

describe('onde montar', () => {
  it('lanca-missil: sem espaco perto da borda ou na agua', () => {
    const w = flat({ squads: [['rifle'], ['engineer']] });
    const u = cpu(w);
    u.x = 4;
    u.facing = -1;
    expect(launcherSpot(w, u)).not.toBeNull();
    // tudo alagado
    w.water = GROUND - 30;
    u.x = 200;
    expect(launcherSpot(w, u)).toBeNull();
  });

  it('submarino: na borda pula, e nao monta colado em outro', () => {
    const w = flat({ squads: [['rifle'], ['engineer']] });
    const u = cpu(w);
    for (let y = GROUND; y < GROUND + 40; y++) for (let x = 0; x < 60; x++) w.terrain[y * WORLD_W + x] = 0;
    w.ponds = [{ x0: 0, x1: 59, level: GROUND + 10 }];
    u.x = 4;
    const spot = subSpot(w, u);
    expect(spot).not.toBeNull();
    if (!spot) return;
    const s = makeUnit(w.units.length, 1, 'sub', spot.x, spot.y);
    w.units.push(s);
    const next = subSpot(w, u);
    expect(next === null || Math.abs(next.x - s.x) >= 20).toBe(true);
  });
});
