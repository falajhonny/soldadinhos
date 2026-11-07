/**
 * Regras de vitoria e de troca de soldado, reforco e bordas da fisica.
 */
import { describe, expect, it } from 'vitest';

import { WORLD_H, WORLD_W } from '../../src/data/constants';
import { createWorld, makeUnit } from '../../src/core/levels';
import { checkWin, dropReinforcement, nextUnit, startTurn } from '../../src/core/turns';
import { makeProj, stepUnit, subCanGo, walkStep } from '../../src/core/physics';
import type { MatchConfig, World } from '../../src/core/types';

const GROUND = 150;

function world(over: Partial<MatchConfig> = {}): World {
  const w = createWorld({
    map: 'quintal',
    mode: 'mata',
    weather: 'sol',
    kind: 'hot',
    difficulty: 1,
    squads: [
      ['rifle', 'grenade'],
      ['rifle', 'grenade'],
    ],
    seed: 21,
    ...over,
  });
  w.terrain.fill(0);
  for (let y = GROUND; y < WORLD_H; y++) for (let x = 0; x < WORLD_W; x++) w.terrain[y * WORLD_W + x] = 1;
  w.ponds = [];
  w.water = WORLD_H + 10;
  return w;
}

describe('vitoria', () => {
  it('Rei da Lata: o caqui com 4 pontos vence', () => {
    const w = world({ mode: 'rei' });
    w.teams[1].score = 4;
    expect(checkWin(w)).toBe('lose');
    w.teams[1].score = 0;
    w.teams[0].score = 4;
    expect(checkWin(w)).toBe('win');
  });

  it('VIP: cair o VIP inimigo vence; os dois caidos empatam', () => {
    const w = world({ mode: 'vip' });
    const v0 = w.units.find((u) => u.vip && u.team === 0);
    const v1 = w.units.find((u) => u.vip && u.team === 1);
    if (!v0 || !v1) throw new Error('sem vip');
    v1.alive = false;
    expect(checkWin(w)).toBe('win');
    v0.alive = false;
    expect(checkWin(w)).toBe('draw');
    v1.alive = true;
    expect(checkWin(w)).toBe('lose');
  });

  it('todos caidos empatam', () => {
    const w = world();
    for (const u of w.units) u.alive = false;
    expect(checkWin(w)).toBe('draw');
  });
});

describe('troca de soldado', () => {
  it('depois do tiro nao troca; time vazio nao troca', () => {
    const w = world();
    startTurn(w);
    const a = w.active[w.cur];
    w.fired = true;
    nextUnit(w);
    expect(w.active[w.cur]).toBe(a);
    w.fired = false;
    w.units = w.units.filter((u) => u.team !== w.cur);
    nextUnit(w);
    expect(w.active[w.cur]).toBe(a);
  });

  it('no comeco, ativo caido passa para o primeiro vivo', () => {
    const w = world();
    const first = w.units.find((u) => u.team === 0);
    if (!first) throw new Error('sem soldado');
    w.active[0] = first.id;
    first.alive = false;
    w.cur = 0;
    w.turnN = 1;
    startTurn(w);
    const now = w.units[w.active[0]];
    expect(now?.alive).toBe(true);
    expect(now?.team).toBe(0);
  });
});

describe('reforco da mochila', () => {
  it('sem paraquedista ou sem soldado nao chama o aviao', () => {
    const w = world();
    w.teams[0].inv.para = 0;
    expect(dropReinforcement(w, 0, 'medic')).toBe(false);
    w.teams[0].inv.para = 2;
    // ativo invalido: usa o primeiro vivo do time
    w.active[0] = 999;
    expect(dropReinforcement(w, 0, 'medic')).toBe(true);
    expect(w.planes).toHaveLength(1);
    w.units = w.units.filter((u) => u.team !== 0);
    expect(dropReinforcement(w, 0, 'medic')).toBe(false);
    expect(w.teams[0].inv.para).toBe(1);
  });
});

describe('bordas da fisica', () => {
  it('passo de caminhada com velocidade e degrau padrao', () => {
    const w = world();
    const body = { x: 100, y: GROUND - 1, hw: 2, hh: 10 };
    expect(walkStep(w, body, 1)).toBe(true);
    expect(body.x).toBeCloseTo(100.6, 6);
    // degrau de 3 px sobe; de 5 px nao
    for (let y = GROUND - 3; y < GROUND; y++) w.terrain[y * WORLD_W + 103] = 1;
    body.x = 102;
    expect(walkStep(w, body, 1)).toBe(true);
    for (let y = GROUND - 30; y < GROUND; y++) w.terrain[y * WORLD_W + 110] = 1;
    body.x = 107.5;
    body.y = GROUND - 1;
    expect(walkStep(w, body, 1)).toBe(false);
  });

  it('projetil de funcao sem velocidade propria usa a padrao', () => {
    const w = world({ squads: [['engineer'], ['rifle']] });
    const u = w.units.find((v) => v.role === 'engineer');
    if (!u) throw new Error('sem engenheiro');
    const p = makeProj(w, u, 'grenade', 1, 0, 1);
    expect(Math.hypot(p.vx, p.vy)).toBeCloseTo(6, 4);
  });

  it('quem cai abaixo do mundo fica preso no limite', () => {
    const w = world();
    const u = w.units[0];
    if (!u) throw new Error('sem soldado');
    w.terrain.fill(0);
    // sem agua, para nao afogar antes
    w.water = 9999;
    u.y = WORLD_H + 60;
    u.grounded = false;
    stepUnit(w, u, () => undefined, () => undefined, () => undefined);
    expect(u.y).toBeLessThanOrEqual(WORLD_H + 20);
  });

  it('submarino deriva na agua e para na margem; nao passa para outra lagoa', () => {
    const w = world();
    // lagoa x 100..200, agua em GROUND+10, fundo em GROUND+40
    for (let y = GROUND; y < GROUND + 40; y++) for (let x = 100; x < 200; x++) w.terrain[y * WORLD_W + x] = 0;
    w.ponds = [
      { x0: 100, x1: 199, level: GROUND + 10 },
      { x0: 300, x1: 340, level: GROUND + 20 },
    ];
    const s = makeUnit(w.units.length, 0, 'sub', 150, GROUND + 13);
    w.units.push(s);
    s.vx = 1;
    stepUnit(w, s, () => undefined, () => undefined, () => undefined);
    expect(s.x).toBeGreaterThan(150);
    // encostado na margem: a deriva para
    s.x = 199 - s.hw;
    s.vx = 2;
    stepUnit(w, s, () => undefined, () => undefined, () => undefined);
    expect(s.vx).toBe(0);
    // outra lagoa com outro nivel
    expect(subCanGo(w, s, 320)).toBe(false);
  });
});
