/**
 * Colete salva-vidas da morte subita: aviao larga, quem pega e aguenta 3
 * rodadas vence; se morrer, o colete cai; quem veste boia em vez de afogar.
 */
import { describe, expect, it } from 'vitest';

import { createWorld } from '../../src/core/levels';
import { checkWin, endTurn, startTurn } from '../../src/core/turns';
import { step } from '../../src/core/world';
import { drown, hurt } from '../../src/core/combat';
import { settled } from '../../src/core/physics';
import { crateBonus, evalBoom } from '../../src/core/ai';
import { Rng } from '../../src/core/rng';
import { VEST_TURNS, spawnVest, stepVest, vestDropX, vestHolder, vestRoundsLeft, vestTick, vestWinner } from '../../src/core/vest';
import { emptyInput, type MatchConfig, type Unit, type World } from '../../src/core/types';
import { SUDDEN_DEATH_TURN, WORLD_H, WORLD_W } from '../../src/data/constants';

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
    vest: true,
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

function unit(w: World, id: number): Unit {
  const u = w.units[id];
  if (!u) throw new Error('sem unidade ' + id);
  return u;
}

function banners(w: World): string[] {
  return w.events.flatMap((e) => (e.kind === 'banner' ? [e.text] : []));
}

/** Coloca o colete no chao em x. */
function vestOnGround(w: World, x: number): void {
  spawnVest(w, x, GROUND - 1);
  if (w.vest) w.vest.para = false;
}

describe('colete salva-vidas', () => {
  it('desligado (padrao), a morte subita nao traz colete', () => {
    const w = flatWorld({ vest: undefined });
    expect(w.vestOn).toBe(false);
    w.turnN = SUDDEN_DEATH_TURN;
    startTurn(w);
    expect(w.suddenDeath).toBe(true);
    expect(w.planes.some((p) => p.drops.some((d) => d.kind === 'vest'))).toBe(false);
  });

  it('ligado, um aviao larga o colete no inicio da morte subita e ele desce de paraquedas', () => {
    const w = flatWorld();
    w.turnN = SUDDEN_DEATH_TURN;
    startTurn(w);
    const pl = w.planes.find((p) => p.drops.some((d) => d.kind === 'vest'));
    expect(pl).toBeDefined();
    // so na primeira vez da morte subita
    w.turnN++;
    startTurn(w);
    expect(w.planes.filter((p) => p.drops.some((d) => d.kind === 'vest')).length).toBe(1);

    // ninguem em campo para pegar
    w.units.forEach((u) => (u.placed = false));
    for (let i = 0; i < 900 && !w.vest; i++) step(w, emptyInput());
    expect(w.vest?.para).toBe(true);
    expect(banners(w).some((b) => b.includes('COLETE SALVA-VIDAS'))).toBe(true);
    for (let i = 0; i < 1200 && w.vest?.para; i++) step(w, emptyInput());
    expect(w.vest?.para).toBe(false);
    expect(Math.round(w.vest?.y ?? 0)).toBe(GROUND - 1);
  });

  it('o vento empurra o colete descendo', () => {
    const w = flatWorld();
    spawnVest(w, 100, 30);
    w.windVis = 1;
    stepVest(w);
    expect(w.vest?.x).toBeGreaterThan(100);
  });

  it('soldado que encosta veste o colete', () => {
    const w = flatWorld();
    const u = unit(w, 0);
    vestOnGround(w, u.x + 3);
    w.events.length = 0;
    stepVest(w);
    expect(w.vest?.holder).toBe(u.id);
    expect(u.vest).toBe(true);
    expect(vestHolder(w)).toBe(u);
    expect(banners(w).some((b) => b.includes('VESTIU O COLETE'))).toBe(true);
    // segue quem veste
    u.x += 10;
    stepVest(w);
    expect(w.vest?.x).toBe(u.x);
  });

  it('veiculo, escondido, paraquedista ou morto nao pegam o colete', () => {
    const w = flatWorld();
    const u = unit(w, 0);
    vestOnGround(w, u.x);
    w.units.forEach((v) => (v.alive = v.id === u.id));
    for (const set of [
      (): void => void (u.para = true),
      (): void => void (u.hidden = true),
      (): void => void (u.inTank = 0),
      (): void => void (u.alive = false),
    ]) {
      u.para = false;
      u.hidden = false;
      u.inTank = -1;
      u.alive = true;
      set();
      stepVest(w);
      expect(w.vest?.holder).toBe(-1);
    }
  });

  it('aguentando 3 rodadas vestido, o time vence', () => {
    const w = flatWorld();
    const u = unit(w, 0);
    vestOnGround(w, u.x);
    stepVest(w);
    for (let k = 0; k < VEST_TURNS - 1; k++) {
      vestTick(w);
      expect(checkWin(w)).toBeNull();
    }
    expect(vestRoundsLeft(w)).toBe(1);
    vestTick(w);
    expect(vestWinner(w)).toBe(0);
    expect(checkWin(w)).toBe('win');
  });

  it('pelo fim das vezes, o caqui com o colete vence a partida', () => {
    const w = flatWorld();
    const u = unit(w, 5);
    vestOnGround(w, u.x);
    stepVest(w);
    expect(u.team).toBe(1);
    for (let k = 0; k < VEST_TURNS && w.phase !== 'over'; k++) endTurn(w);
    expect(w.phase).toBe('over');
    expect(w.result).toBe('lose');
    expect(banners(w).some((b) => b.includes('RODADA'))).toBe(true);
  });

  it('se quem veste morre, o colete cai e a contagem recomeca para quem pegar', () => {
    const w = flatWorld();
    const a = unit(w, 0);
    const b = unit(w, 4);
    vestOnGround(w, a.x);
    stepVest(w);
    vestTick(w);
    vestTick(w);
    hurt(w, a, 999, { kind: 'bullet', role: 'rifle' });
    w.events.length = 0;
    stepVest(w);
    expect(a.vest).toBe(false);
    expect(w.vest?.holder).toBe(-1);
    expect(w.vest?.left).toBe(VEST_TURNS);
    expect(banners(w).some((t) => t.includes('O COLETE CAIU'))).toBe(true);
    expect(vestHolder(w)).toBeUndefined();
    expect(vestWinner(w)).toBeNull();
    // cai no chao e o inimigo pega
    for (let i = 0; i < 120; i++) stepVest(w);
    b.x = w.vest?.x ?? 0;
    b.y = GROUND - 1;
    stepVest(w);
    expect(w.vest?.holder).toBe(b.id);
    expect(vestRoundsLeft(w)).toBe(3);
  });

  it('sem ninguem vestindo, a contagem nao anda', () => {
    const w = flatWorld();
    expect(vestRoundsLeft(w)).toBe(3);
    vestTick(w);
    vestOnGround(w, 300);
    w.units.forEach((u) => (u.alive = false));
    vestTick(w);
    expect(w.vest?.left).toBe(VEST_TURNS);
    stepVest(w);
    expect(w.vest?.holder).toBe(-1);
  });

  it('o colete boia na agua', () => {
    const w = flatWorld();
    w.water = GROUND - 20;
    spawnVest(w, 300, 40);
    for (let i = 0; i < 600; i++) stepVest(w);
    expect(w.vest?.para).toBe(false);
    expect(w.vest?.y).toBe(GROUND - 20);
  });

  it('colete jogado para cima cai de volta no chao', () => {
    const w = flatWorld();
    spawnVest(w, 300, GROUND - 30);
    if (w.vest) {
      w.vest.para = false;
      w.vest.vy = -1;
    }
    for (let i = 0; i < 200; i++) stepVest(w);
    expect(Math.round(w.vest?.y ?? 0)).toBe(GROUND - 1);
  });

  it('quem veste nao se afoga: boia e a vez pode passar', () => {
    const w = flatWorld();
    const u = unit(w, 0);
    vestOnGround(w, u.x);
    stepVest(w);
    w.units.forEach((v) => {
      if (v.id !== u.id) v.alive = false;
    });
    w.water = GROUND - 20;
    u.y = GROUND - 1;
    for (let i = 0; i < 30; i++) step(w, emptyInput());
    expect(u.alive).toBe(true);
    expect(u.drowned).toBe(false);
    expect(u.y).toBe(GROUND - 20 + 2);
    expect(settled(w)).toBe(true);
    // rema para o lado
    u.vx = 1;
    step(w, emptyInput());
    expect(u.x).toBeGreaterThan(20);
    // drown direto tambem nao afoga
    drown(w, u);
    expect(u.alive).toBe(true);
  });

  it('sem colete, o mesmo soldado afoga', () => {
    const w = flatWorld();
    const u = unit(w, 0);
    w.water = GROUND - 20;
    for (let i = 0; i < 30; i++) step(w, emptyInput());
    expect(u.drowned).toBe(true);
  });

  it('colete no chao vira alvo da CPU e quem veste vale mais no tiro', () => {
    const w = flatWorld();
    const u = unit(w, 4);
    const before = crateBonus(w, 1, { uid: u.id, dir: -1, dist: 40 });
    vestOnGround(w, u.x - 20);
    w.units.forEach((v) => (v.alive = v.id === u.id || v.team === 0));
    expect(crateBonus(w, 1, { uid: u.id, dir: -1, dist: 40 })).toBeGreaterThan(before + 50);

    const foe = unit(w, 0);
    const plain = evalBoom(w, 1, foe.x, foe.y - 4, 'grenade');
    foe.vest = true;
    expect(evalBoom(w, 1, foe.x, foe.y - 4, 'grenade')).toBeGreaterThan(plain);
  });

  it('o colete cai sobre terra firme', () => {
    const w = flatWorld();
    w.water = GROUND - 20;
    // so um morrinho fora da agua
    for (let y = GROUND - 40; y < GROUND; y++) for (let x = 200; x < 230; x++) w.terrain[y * WORLD_W + x] = 1;
    const x = vestDropX(w, new Rng(5));
    expect(x).toBeGreaterThanOrEqual(200);
    expect(x).toBeLessThan(230);
    // tudo alagado: ainda devolve um x valido
    w.water = 0;
    const y = vestDropX(w, new Rng(5));
    expect(y).toBeGreaterThanOrEqual(40);
    expect(y).toBeLessThanOrEqual(WORLD_W - 40);
  });
});
