import { describe, expect, it } from 'vitest';

import { WORLD_H, WORLD_W } from '../../src/data/constants';
import { AIR, DIRT, GRASS, SAND, STEEL } from '../../src/data/materials';
import {
  carve,
  crumble,
  groundAt,
  matAt,
  normalAt,
  rect,
  solid,
  surfaceAt,
  waterY,
} from '../../src/core/terrain';
import { createWorld } from '../../src/core/levels';
import { Rng } from '../../src/core/rng';
import type { World } from '../../src/core/types';

function world(): World {
  return createWorld({
    map: 'quintal',
    mode: 'mata',
    weather: 'sol',
    kind: 'cpu',
    difficulty: 1,
    squads: [
      ['rifle', 'grenade', 'bazooka', 'sniper'],
      ['rifle', 'grenade', 'bazooka', 'sniper'],
    ],
    seed: 1234,
  });
}

/** Zera a regiao suja por funcao, para o compilador nao estreitar o campo. */
function clearDirty(w: World): void {
  w.dirty = null;
}

describe('terreno', () => {
  it('tem o tamanho do mundo da especificacao', () => {
    const w = world();
    expect(w.terrain.length).toBe(WORLD_W * WORLD_H);
  });

  it('o ceu e ar e o fundo e solido', () => {
    const w = world();
    expect(solid(w.terrain, 256, 0)).toBe(false);
    expect(solid(w.terrain, 256, WORLD_H)).toBe(true);
  });

  it('groundAt ignora teto de aco e surfaceAt nao', () => {
    const w = world();
    // o bunker verde tem teto de aco entre x 118 e 161
    const x = 140;
    const roof = surfaceAt(w.terrain, x);
    const floor = groundAt(w.terrain, x);
    expect(matAt(w.terrain, x, roof)).toBe(STEEL);
    expect(floor).toBeGreaterThan(roof);
    expect([DIRT, GRASS]).toContain(matAt(w.terrain, x, floor));
  });

  it('o soldado cabe de pe dentro do bunker de aco', () => {
    const w = world();
    // chao do bunker verde e a face de baixo do teto, na mesma coluna
    const x = 140;
    const floor = groundAt(w.terrain, x);
    let roofBottom = floor;
    while (roofBottom > 0 && matAt(w.terrain, x, roofBottom - 1) === AIR) roofBottom--;
    const clearance = floor - roofBottom;

    // a hitbox e 16 (UNIT_HH); o vao do bunker precisa passar dela
    expect(clearance).toBeGreaterThanOrEqual(20);
    // e o teto tem de existir mesmo, senao o teste nao prova nada
    expect(matAt(w.terrain, x, roofBottom - 1)).toBe(STEEL);
  });

  it('a explosao de granada rompe o aco do bunker', () => {
    const w = world();
    const x = 159;
    const y = groundAt(w.terrain, 140) - 12;
    rect(w.terrain, x - 1, x + 1, y - 1, y + 1, STEEL);
    const broken = carve(w, x, y, 15, true, true);
    expect(broken).toBeGreaterThan(0);
    expect(matAt(w.terrain, x, y)).toBe(AIR);
  });

  it('a explosao de bazuca nao rompe o aco', () => {
    const w = world();
    const x = 300;
    const y = 60;
    rect(w.terrain, x - 3, x + 3, y - 3, y + 3, STEEL);
    const broken = carve(w, x, y, 17, false, true);
    expect(broken).toBe(0);
    expect(matAt(w.terrain, x, y)).toBe(STEEL);
  });

  it('carve marca a regiao suja para o render repintar', () => {
    const w = world();
    clearDirty(w);
    carve(w, 256, 150, 10, false, false);
    expect(w.dirty).not.toBeNull();
    expect(w.dirty?.x0).toBeLessThanOrEqual(246);
    expect(w.dirty?.x1).toBeGreaterThanOrEqual(266);
  });

  it('crumble solta no maximo 70 pedacos por explosao', () => {
    const w = world();
    // pedrinhas soltas no ar: todas viram migalha, ate o limite
    for (let x = 100; x <= 400; x += 2) w.terrain[40 * WORLD_W + x] = SAND;
    crumble(w, 256, 42, 200, new Rng(1));
    expect(w.crumbs.length).toBeLessThanOrEqual(71);
    expect(w.crumbs.length).toBeGreaterThan(0);
  });

  it('waterY devolve o nivel da lagoa onde ela cobre o ponto', () => {
    const w = world();
    const pond = w.ponds[0];
    expect(pond).toBeDefined();
    if (!pond) return;
    const inside = waterY(w, (pond.x0 + pond.x1) / 2);
    expect(inside).toBe(pond.level);
    expect(inside).toBeLessThan(w.water);
  });

  it('normalAt aponta para cima num chao plano', () => {
    const w = world();
    rect(w.terrain, 100, 140, 80, 100, DIRT);
    for (let y = 70; y < 80; y++) rect(w.terrain, 100, 140, y, y, AIR);
    const n = normalAt(w.terrain, 120, 80);
    expect(n.y).toBeLessThan(0);
    expect(Math.abs(n.x)).toBeLessThan(0.3);
  });
});
