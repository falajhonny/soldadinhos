/**
 * Guerra de trincheira: o engenheiro monta morteiro e metralhadora fixos
 * (1 peca cada) e crava o ourico de aco (gratis). A metralhadora vigia
 * sozinha no turno do inimigo.
 */
import { describe, expect, it } from 'vitest';

import { createWorld } from '../../src/core/levels';
import { startTurn } from '../../src/core/turns';
import { BLUEPRINTS, HEDGE_H, HEDGE_W, build, fire, hedgeMask, step } from '../../src/core/world';
import { aiPlan } from '../../src/core/ai';
import { emptyInput, type FrameInput, type Unit, type World } from '../../src/core/types';
import { WORLD_H, WORLD_W } from '../../src/data/constants';
import { STEEL } from '../../src/data/materials';
import { BULLETS, ROLES, aimLimits } from '../../src/data/roles';

const GROUND = 150;

function flatWorld(): World {
  const w = createWorld({
    map: 'quintal',
    mode: 'mata',
    weather: 'sol',
    kind: 'hot',
    difficulty: 1,
    squads: [
      ['engineer', 'rifle'],
      ['engineer', 'rifle'],
    ],
    seed: 5,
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
  w.wind = 0;
  w.cosmetic = true;
  w.teams[0].lastDocs = [];
  w.teams[1].lastDocs = [];
  const xs = [60, 20, 420, 450];
  w.units.forEach((u, i) => {
    u.x = xs[i] ?? 200;
    u.y = GROUND - 1;
    u.grounded = true;
    u.facing = u.team === 0 ? 1 : -1;
  });
  startTurn(w);
  w.events.length = 0;
  w.phase = 'aim';
  return w;
}

function run(w: World, frames: number, inp: Partial<FrameInput> = {}): void {
  for (let i = 0; i < frames; i++) step(w, { ...emptyInput(), ...inp });
}

function engineer(w: World, team: 0 | 1): Unit {
  const u = w.units.find((o) => o.team === team && o.role === 'engineer');
  if (!u) throw new Error('sem engenheiro');
  return u;
}

/** Monta o projeto `what` com o engenheiro do time 0. */
function make(w: World, what: (typeof BLUEPRINTS)[number]): Unit | undefined {
  const e = engineer(w, 0);
  e.bp = BLUEPRINTS.indexOf(what);
  w.teams[0].inv.parts = 2;
  expect(build(w, e)).toBe(true);
  return w.units.find((o) => o.team === 0 && o.role === what);
}

describe('morteiro e metralhadora fixos', () => {
  it('o engenheiro monta um de cada, gastando 1 peca; o segundo e recusado', () => {
    const w = flatWorld();
    const m = make(w, 'mortar');
    expect(m?.alive).toBe(true);
    expect(w.teams[0].inv.parts).toBe(1);
    expect(build(w, engineer(w, 0))).toBe(false);
    expect(w.units.filter((o) => o.role === 'mortar')).toHaveLength(1);
    const g = make(w, 'mg');
    expect(g?.alive).toBe(true);
    expect(ROLES.mortar.vehicle && ROLES.mortar.fixed && ROLES.mg.fixed).toBe(true);
  });

  it('presos no chao: as setas so viram, nao andam nem pulam', () => {
    const w = flatWorld();
    const m = make(w, 'mortar');
    if (!m) throw new Error('sem morteiro');
    w.active[0] = m.id;
    const x = m.x;
    run(w, 40, { left: true });
    run(w, 10, { jump: true });
    run(w, 30);
    expect(m.x).toBe(x);
    expect(m.facing).toBe(-1);
  });

  it('o morteiro so mira para o alto e a granada cai do ceu', () => {
    const w = flatWorld();
    const m = make(w, 'mortar');
    if (!m) throw new Error('sem morteiro');
    w.active[0] = m.id;
    m.aim = 10;
    run(w, 1, { down: true });
    expect(m.aim).toBeGreaterThanOrEqual(aimLimits('mortar')[0]);
    m.aim = 70;
    w.power = 0.6;
    fire(w);
    const p = w.projs.find((q) => q.type === 'mshell');
    expect(p).toBeTruthy();
    let top = p?.y ?? 0;
    w.fx.booms.length = 0;
    let boomed = false;
    for (let i = 0; i < 400 && !boomed; i++) {
      step(w, emptyInput());
      const q = w.projs.find((o) => o.type === 'mshell');
      if (q) top = Math.min(top, q.y);
      boomed = w.fx.booms.length > 0;
    }
    expect(boomed).toBe(true);
    // arco alto: sobe bem acima do ponto de saida
    expect(top).toBeLessThan(GROUND - 60);
  });

  it('a metralhadora solta a rajada longa dela', () => {
    const w = flatWorld();
    const g = make(w, 'mg');
    if (!g) throw new Error('sem metralhadora');
    w.active[0] = g.id;
    g.aim = 0;
    const foe = w.units.find((o) => o.team === 1 && o.role === 'rifle');
    if (!foe) throw new Error('sem alvo');
    foe.x = g.x + 80;
    const hp = foe.hp;
    fire(w);
    const seen = new Set<object>();
    for (let i = 0; i < 60; i++) {
      step(w, emptyInput());
      for (const t of w.fx.tracers) seen.add(t);
    }
    expect(seen.size).toBe(BULLETS.mg.shots);
    expect(foe.hp).toBeLessThan(hp);
  });

  it('no turno do inimigo a metralhadora vigia sozinha', () => {
    const w = flatWorld();
    const g = make(w, 'mg');
    if (!g) throw new Error('sem metralhadora');
    expect(g.guard).toBeNull();
    // turno do time 1: a metralhadora do time 0 fica de vigia sozinha
    w.cur = 1;
    startTurn(w);
    expect(g.guard?.shots).toBeGreaterThan(0);
    expect(g.guard?.aim).toBe(g.aim);
    // de volta ao turno dela: a vigia acaba e ela atira normalmente
    w.cur = 0;
    startTurn(w);
    expect(g.guard).toBeNull();
  });

  it('a CPU nao tenta andar com morteiro e planeja o tiro em arco', () => {
    const w = flatWorld();
    const e = engineer(w, 1);
    e.bp = BLUEPRINTS.indexOf('mortar');
    w.teams[1].inv.parts = 1;
    w.matchKind = 'cpu';
    expect(build(w, e)).toBe(true);
    const m = w.units.find((o) => o.team === 1 && o.role === 'mortar');
    if (!m) throw new Error('sem morteiro');
    w.cur = 1;
    w.active[1] = m.id;
    const plan = aiPlan(w, 1);
    if (plan && plan.uid === m.id) {
      expect(plan.dist).toBe(0);
      const [lo, hi] = aimLimits('mortar');
      expect(plan.aim).toBeGreaterThanOrEqual(lo);
      expect(plan.aim).toBeLessThanOrEqual(hi);
    }
  });
});

describe('ourico de aco', () => {
  it('e gratis e crava aco no formato do desenho na frente do engenheiro', () => {
    const w = flatWorld();
    const e = engineer(w, 0);
    e.bp = BLUEPRINTS.indexOf('hedgehog');
    w.teams[0].inv.parts = 0;
    expect(build(w, e)).toBe(true);
    expect(w.hedges).toHaveLength(1);
    const h = w.hedges?.[0];
    if (!h) throw new Error('sem ourico');
    expect(h.x).toBeGreaterThan(e.x);
    let steel = 0;
    let want = 0;
    for (let r = 0; r < HEDGE_H; r++) {
      for (let c = 0; c < HEDGE_W; c++) {
        if (!hedgeMask(c, r)) continue;
        want++;
        if (w.terrain[(h.y + r) * WORLD_W + h.x + c] === STEEL) steel++;
      }
    }
    expect(steel).toBe(want);
    // pisa no chao
    expect(h.y + HEDGE_H).toBe(GROUND);
  });

  it('o soldado nao atravessa o ourico', () => {
    const w = flatWorld();
    const e = engineer(w, 0);
    e.bp = BLUEPRINTS.indexOf('hedgehog');
    expect(build(w, e)).toBe(true);
    const h = w.hedges?.[0];
    if (!h) throw new Error('sem ourico');
    w.fuel = 9999;
    run(w, 200, { right: true });
    expect(e.x).toBeLessThan(h.x + HEDGE_W);
  });
});

describe('escada, ponte, moto, canhao e obstaculos', () => {
  it('a escada encostada na parede deixa o soldado subir', () => {
    const w = flatWorld();
    const e = engineer(w, 0);
    // parede de 24 px na frente do engenheiro
    for (let y = GROUND - 24; y < GROUND; y++) for (let x = 70; x < 200; x++) w.terrain[y * WORLD_W + x] = 1;
    e.bp = BLUEPRINTS.indexOf('ladder');
    expect(build(w, e)).toBe(true);
    expect(w.ladders).toHaveLength(1);
    w.active[0] = e.id;
    w.fuel = 9999;
    run(w, 200, { right: true });
    expect(e.y).toBeLessThan(GROUND - 20);
    expect(e.x).toBeGreaterThan(70);
  });

  it('sem parede na frente nao monta a escada', () => {
    const w = flatWorld();
    const e = engineer(w, 0);
    e.bp = BLUEPRINTS.indexOf('ladder');
    expect(build(w, e)).toBe(false);
  });

  it('a ponte de tabua cruza o buraco e o soldado passa por cima', () => {
    const w = flatWorld();
    const e = engineer(w, 0);
    // buraco de 30 px e 40 de fundo na frente
    for (let y = GROUND; y < GROUND + 40; y++) for (let x = 66; x < 96; x++) w.terrain[y * WORLD_W + x] = 0;
    e.bp = BLUEPRINTS.indexOf('bridge');
    expect(build(w, e)).toBe(true);
    const p = w.planks?.[0];
    expect(p && p.x1 - p.x0 + 1).toBe(30);
    w.active[0] = e.id;
    w.fuel = 9999;
    run(w, 150, { right: true });
    expect(e.x).toBeGreaterThan(100);
    expect(e.y).toBe(GROUND - 1);
  });

  it('a moto vai bem mais longe que o soldado com o mesmo combustivel', () => {
    const w = flatWorld();
    const m = make(w, 'moto');
    if (!m) throw new Error('sem moto');
    w.active[0] = m.id;
    const x0 = m.x;
    run(w, 600, { right: true });
    const moto = m.x - x0;
    const w2 = flatWorld();
    const s = engineer(w2, 0);
    w2.active[0] = s.id;
    const x1 = s.x;
    run(w2, 600, { right: true });
    expect(moto).toBeGreaterThan((s.x - x1) * 2);
  });

  it('o canhao e fixo e atira bala reta que explode', () => {
    const w = flatWorld();
    const c = make(w, 'cannon');
    if (!c) throw new Error('sem canhao');
    w.active[0] = c.id;
    const x = c.x;
    run(w, 30, { right: true });
    expect(c.x).toBe(x);
    c.aim = 10;
    w.power = 0.8;
    fire(w);
    expect(w.projs.some((p) => p.src.role === 'cannon')).toBe(true);
    w.fx.booms.length = 0;
    for (let i = 0; i < 300 && w.fx.booms.length === 0; i++) step(w, emptyInput());
    expect(w.fx.booms.length).toBeGreaterThan(0);
  });

  it('cone cai com pouco e castelo de areia aguenta mais', async () => {
    const { PROPS } = await import('../../src/data/maps');
    expect(PROPS.cone.hp).toBeLessThan(PROPS.castle.hp);
    const w = createWorld({ map: 'areia', mode: 'mata', weather: 'sol', kind: 'hot', difficulty: 1, squads: [['rifle'], ['rifle']], seed: 2 });
    expect(w.props.filter((q) => q.type === 'castle').length).toBeGreaterThan(0);
  });
});
