/**
 * Comportamentos do MVP que o port tinha diferentes (PARIDADE.md, secao 1).
 * Cada teste monta um campo plano para isolar a regra do relevo do mapa.
 */
import { describe, expect, it } from 'vitest';

import { createWorld } from '../../src/core/levels';
import { startTurn } from '../../src/core/turns';
import { step } from '../../src/core/world';
import { explode } from '../../src/core/combat';
import { emptyInput, type FrameInput, type MatchConfig, type Unit, type World } from '../../src/core/types';
import { WORLD_H, WORLD_W } from '../../src/data/constants';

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
  w.teams[0].lastDocs = [];
  w.teams[1].lastDocs = [];
  // todo mundo longe, de pe no chao plano
  w.units.forEach((u, i) => {
    u.x = 20 + i * 8;
    u.y = GROUND - 1;
    u.grounded = true;
  });
  startTurn(w);
  w.events.length = 0;
  w.phase = 'aim';
  return w;
}

function input(over: Partial<FrameInput> = {}): FrameInput {
  return { ...emptyInput(), ...over };
}

function run(w: World, frames: number, inp: Partial<FrameInput> = {}): void {
  for (let i = 0; i < frames; i++) step(w, input(inp));
}

function unit(w: World, id: number): Unit {
  const u = w.units[id];
  if (!u) throw new Error(`sem unidade ${id}`);
  return u;
}

describe('paridade com o MVP', () => {
  it('a vigia atira em quem anda na frente dela', () => {
    const w = flatWorld();
    const walker = unit(w, 0);
    const guard = unit(w, 4);
    walker.x = 250;
    guard.x = 330;
    guard.facing = -1;
    guard.guard = { aim: 0, facing: -1, shots: 2 };
    w.active[0] = walker.id;
    const before = walker.hp;
    run(w, 60, { right: true });
    expect(guard.guard).toBeNull();
    expect(walker.hp).toBeLessThan(before);
  });

  it('o jogador entra na lata andando e sai com o direcional', () => {
    const w = flatWorld();
    w.hide = { x: 200, y: GROUND - 1, hp: 80, alive: true, occ: -1, turns: 0, lock: 0 };
    const u = unit(w, 0);
    u.x = 190;
    w.active[0] = u.id;
    run(w, 40, { right: true });
    expect(u.hidden).toBe(true);
    expect(w.hide.occ).toBe(u.id);
    // segurar o mesmo direcional da entrada nao tira da lata
    run(w, 5, { right: true });
    expect(u.hidden).toBe(true);
    run(w, 1);
    run(w, 1, { left: true });
    expect(u.hidden).toBe(false);
    expect(w.hide.occ).toBe(-1);
  });

  it('qualquer soldado entra no tanque andando por cima, inclusive o fuzileiro', () => {
    const w = flatWorld();
    w.tanks = [
      {
        x: 200, y: GROUND - 1, vx: 0, vy: 0, hp: 150, max: 150, facing: 1, aim: 15,
        driver: -1, alive: true, grounded: true, state: 'ok', kind: 'tank', ammo: -1, owner: -1, fix: 0, moving: false, tread: 0, ant: 0, recoil: 0,
      },
    ];
    const u = unit(w, 0);
    expect(u.role).toBe('rifle');
    u.x = 180;
    w.active[0] = u.id;
    run(w, 60, { right: true });
    expect(u.inTank).toBe(0);
  });

  it('radio: segurar A e mover o alvo nao atira; um toque em A atira', () => {
    const w = flatWorld();
    const r = unit(w, 1);
    expect(r.role).toBe('radio');
    w.active[0] = r.id;
    const tx = w.targetX[0];
    run(w, 1, { fire: true, firePressed: true });
    run(w, 20, { fire: true, right: true });
    expect(w.targetX[0]).toBeGreaterThan(tx);
    run(w, 1, { fireReleased: true });
    expect(w.fired).toBe(false);
    expect(r.x).toBe(20 + 1 * 8);
    run(w, 1, { fire: true, firePressed: true });
    run(w, 1, { fireReleased: true });
    expect(w.fired).toBe(true);
  });

  it('a antiaerea abate o missil no ar em vez de apagar ele ao nascer', () => {
    const w = flatWorld();
    w.structs = [{ team: 1, x: 300, y: GROUND - 1, hp: 45, alive: true, ang: -1.5, recoil: 0, alt: false }];
    const r = unit(w, 1);
    w.active[0] = r.id;
    w.targetX[0] = 300;
    run(w, 1, { fire: true, firePressed: true });
    run(w, 1, { fireReleased: true });
    expect(w.projs.length).toBe(1);
    // ainda chegando: o bombardeiro leva 1 s ate o alvo
    run(w, 10);
    expect(w.projs[0]?.delay).toBeGreaterThan(0);
    run(w, 60);
    expect(w.projs[0]?.lock).toBe(0);
    run(w, 30);
    expect(w.projs.length).toBe(0);
    expect(unit(w, 4).hp).toBe(100);
  });

  it('a bandeira e capturada na hora', () => {
    const w = flatWorld({ mode: 'bandeira' });
    const u = unit(w, 0);
    const flag = w.flags.find((f) => f.team === 1);
    if (!flag) throw new Error('sem bandeira');
    u.x = flag.x - 10;
    w.active[0] = u.id;
    run(w, 40, { right: true });
    expect(w.phase).toBe('over');
    expect(w.result).toBe('win');
  });
});

describe('caixas, bola e lanca-chamas (MVP)', () => {
  function crate(w: World, type: import('../../src/core/types').CrateType, x: number, para = false): void {
    w.crates.push({ x, y: para ? 40 : GROUND - 1, vx: 0, vy: 0.2, type, para, alive: true });
  }

  it('o aviao larga a caixa, ela desce de paraquedas e pousa', () => {
    const w = flatWorld();
    w.planes.push({ x: -30, y: 20, dir: 1, drops: [{ kind: 'crate', x: 300, type: 'parts', done: false }] });
    run(w, 200);
    expect(w.crates.length).toBe(1);
    run(w, 400);
    const c = w.crates[0];
    expect(c?.para).toBe(false);
    expect(c?.y).toBeGreaterThan(GROUND - 3);
  });

  it('curativo cura (15 sem medico), dourada da gold, municao da missil ao radio', () => {
    const w = flatWorld();
    const u = unit(w, 0);
    u.hp = 50;
    crate(w, 'med', u.x);
    run(w, 1);
    // esquadrao sem medico: doutrina semcura, o curativo da 15
    expect(u.hp).toBe(65);
    crate(w, 'gold', u.x);
    run(w, 1);
    expect(u.gold).toBe(true);
    const radio = unit(w, 1);
    const ammo = radio.ammo;
    crate(w, 'ammo', u.x);
    run(w, 1);
    expect(radio.ammo).toBe(ammo + 1);
    expect(w.crates.length).toBe(0);
  });

  it('armadilha explode ao abrir; explosao destroi caixas', () => {
    const w = flatWorld();
    const u = unit(w, 0);
    crate(w, 'trap', u.x);
    run(w, 1);
    expect(u.hp).toBeLessThan(100);
    crate(w, 'parts', 400);
    crate(w, 'trap', 420);
    explodeAt(w, 410, GROUND - 4);
    expect(w.crates.every((c) => !c.alive)).toBe(true);
    expect(w.delayed.length).toBe(1);
  });

  it('a bola empurra e fere 10, uma vez por soldado', () => {
    const w = flatWorld();
    const u = unit(w, 0);
    u.x = 100;
    w.balls.push({ x: 60, y: GROUND - 6, vx: 2.2, rot: 0, hit: [], hitTanks: [], life: 600 });
    run(w, 40);
    expect(u.hp).toBe(90);
    expect(w.balls[0]?.hit).toContain(u.id);
  });

  it('lanca-chamas solta chamas fisicas que ferem e estouram barril', () => {
    const w = flatWorld();
    const f = unit(w, 0);
    f.role = 'flamer';
    f.x = 200;
    f.facing = 1;
    f.aim = 0;
    const foe = unit(w, 4);
    foe.x = 225;
    w.props = [{ type: 'barrel', x: 250, y: GROUND - 1, w: 8, h: 10, hp: 15, vx: 0, vy: 0, alive: true }];
    w.flame = { uid: f.id, t: 48, gold: false };
    run(w, 3);
    expect(w.flames.length).toBeGreaterThan(0);
    run(w, 60);
    expect(foe.hp).toBeLessThan(100);
  });

  it('o fogo fere 2 a cada 18 quadros quem esta em cima', () => {
    const w = flatWorld();
    const u = unit(w, 0);
    w.fires.push({ x: u.x, y: u.y, life: 300, team: 1 });
    run(w, 36);
    expect(100 - u.hp).toBeGreaterThanOrEqual(2);
    expect(100 - u.hp).toBeLessThanOrEqual(4);
  });
});

function explodeAt(w: World, x: number, y: number): void {
  explode(w, x, y, 'rocket', {});
}
