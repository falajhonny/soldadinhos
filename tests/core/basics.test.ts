/**
 * Pecas pequenas do nucleo: sorteio semeado, efeitos cosmeticos, ferramentas de
 * terreno e a paleta de cores dos materiais.
 */
import { describe, expect, it } from 'vitest';

import { WORLD_H, WORLD_W } from '../../src/data/constants';
import { CARRIER } from '../../src/data/carrier';
import { AIR, BRICK, DIRT, GRASS, HULL, ROPE, SAND, SCORCH, STEEL, TILE, WOOD, type Theme } from '../../src/data/materials';
import { colorFor } from '../../src/core/colors';
import { boomFx, focus, hexRgb, part, pickFx, pop, punch, rand, shake, smokeFx, tracerFx } from '../../src/core/fx';
import { createWorld } from '../../src/core/levels';
import { clamp, hash2, Rng } from '../../src/core/rng';
import { groundAt, markDirty, rect, stepCrumbs, surfaceAt } from '../../src/core/terrain';
import type { World } from '../../src/core/types';

function world(): World {
  return createWorld({
    map: 'quintal',
    mode: 'mata',
    weather: 'sol',
    kind: 'cpu',
    difficulty: 1,
    squads: [['rifle'], ['rifle']],
    seed: 9,
  });
}

describe('sorteio semeado', () => {
  it('salvar e restaurar repete a mesma sequencia', () => {
    const r = new Rng(42);
    r.next();
    const saved = r.save();
    const a = [r.next(), r.int(1, 6), r.range(2, 3)];
    r.load(saved);
    expect([r.next(), r.int(1, 6), r.range(2, 3)]).toEqual(a);
  });

  it('int fica dentro dos limites, inclusive', () => {
    const r = new Rng(1);
    const seen = new Set<number>();
    for (let i = 0; i < 500; i++) seen.add(r.int(3, 5));
    expect([...seen].sort()).toEqual([3, 4, 5]);
  });

  it('pick de array vazio lanca; de um item devolve o item', () => {
    const r = new Rng();
    expect(() => r.pick([])).toThrow();
    expect(r.pick(['a'])).toBe('a');
  });

  it('shuffle devolve uma copia com os mesmos itens', () => {
    const src = [1, 2, 3, 4, 5, 6, 7, 8];
    const out = new Rng(5).shuffle(src);
    expect(out).not.toBe(src);
    expect([...out].sort((a, b) => a - b)).toEqual(src);
    expect(src).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('chance respeita os extremos', () => {
    const r = new Rng(3);
    expect(r.chance(0)).toBe(false);
    expect(r.chance(1)).toBe(true);
  });

  it('hash2 e clamp', () => {
    expect(hash2(3, 4)).toBe(hash2(3, 4));
    expect(hash2(3, 4)).toBeGreaterThanOrEqual(0);
    expect(hash2(3, 4)).toBeLessThanOrEqual(1);
    expect(clamp(-1, 0, 2)).toBe(0);
    expect(clamp(5, 0, 2)).toBe(2);
    expect(clamp(1, 0, 2)).toBe(1);
  });
});

describe('efeitos cosmeticos', () => {
  it('desligados nao enchem nada', () => {
    const w = world();
    w.cosmetic = false;
    part(w, 1, 1, 0, 0, [1, 2, 3], 10);
    pop(w, 1, 1, 'x');
    boomFx(w, 1, 1, 5);
    tracerFx(w, 0, 0, 1, 1, 3, null);
    smokeFx(w, 1, 1, 9);
    expect(w.fx.parts.length + w.fx.pops.length + w.fx.booms.length + w.fx.tracers.length + w.fx.smokes.length).toBe(0);
  });

  it('ligados enchem, e as particulas tem teto', () => {
    const w = world();
    w.cosmetic = true;
    for (let i = 0; i < 900; i++) part(w, i, 1, 0, 0, [1, 2, 3], 10);
    expect(w.fx.parts.length).toBe(801);
    expect(w.fx.parts[0]?.x).toBe(99);
    pop(w, 1, 1, '-5');
    boomFx(w, 1, 1, 5);
    tracerFx(w, 0, 0, 1, 1, 3, '#fff');
    smokeFx(w, 1, 1, 9);
    expect(w.fx.pops[0]?.col).toBe('#fff');
    expect(w.fx.booms).toHaveLength(1);
    expect(w.fx.tracers).toHaveLength(1);
    expect(w.fx.smokes).toHaveLength(1);
  });

  it('eventos de camera e conversao de cor', () => {
    const w = world();
    w.events.length = 0;
    shake(w, 3);
    punch(w, 1, 2, 1.1);
    focus(w, 1, 2, 30);
    expect(w.events.map((e) => e.kind)).toEqual(['shake', 'zoom', 'focus']);
    expect(hexRgb('#ff8000')).toEqual([255, 128, 0]);
    const v = rand(2, 3);
    expect(v).toBeGreaterThanOrEqual(2);
    expect(v).toBeLessThan(3);
    expect(pickFx(['so'])).toBe('so');
  });
});

describe('ferramentas de terreno', () => {
  it('markDirty cresce a regiao suja nos quatro lados', () => {
    const w = world();
    w.dirty = null;
    markDirty(w, 100, 100, 110, 110);
    markDirty(w, 90, 95, 120, 130);
    expect(w.dirty).toEqual({ x0: 90, y0: 95, x1: 120, y1: 130 });
    markDirty(w, 100, 100, 101, 101);
    expect(w.dirty).toEqual({ x0: 90, y0: 95, x1: 120, y1: 130 });
  });

  it('coluna vazia: sem chao nem superficie', () => {
    const t = new Uint8Array(WORLD_W * WORLD_H);
    expect(groundAt(t, 10)).toBe(WORLD_H);
    expect(surfaceAt(t, 10)).toBe(WORLD_H);
    t[50 * WORLD_W + 10] = STEEL;
    expect(groundAt(t, 10)).toBe(WORLD_H);
    expect(surfaceAt(t, 10)).toBe(50);
    t[60 * WORLD_W + 10] = HULL;
    expect(groundAt(t, 10)).toBe(60);
  });

  it('rect ignora o que sai do mundo e respeita so-ar', () => {
    const t = new Uint8Array(WORLD_W * WORLD_H);
    t[1 * WORLD_W + 1] = STEEL;
    rect(t, -3, 2, -3, 2, DIRT, true);
    expect(t[0]).toBe(DIRT);
    expect(t[1 * WORLD_W + 1]).toBe(STEEL);
    rect(t, WORLD_W - 1, WORLD_W + 3, WORLD_H - 1, WORLD_H + 3, SAND);
    expect(t[WORLD_H * WORLD_W - 1]).toBe(SAND);
    rect(t, 1, 1, 1, 1, WOOD);
    expect(t[1 * WORLD_W + 1]).toBe(WOOD);
  });

  it('migalhas assentam (capim vira terra), somem por tempo ou na agua', () => {
    const w = world();
    const t = w.terrain;
    t.fill(AIR);
    rect(t, 0, WORLD_W - 1, 150, 150, STEEL);
    w.water = 200;
    w.crumbs.length = 0;
    w.crumbs.push(
      { x: 40, y: 149, vx: 0, vy: 0, m: GRASS, life: 99 },
      { x: 80, y: 20, vx: 0, vy: 0, m: DIRT, life: 1 },
      { x: 120, y: 205, vx: 0, vy: 0, m: DIRT, life: 99 },
      // assenta no fundo do mundo ou em cima de pixel ja cheio: some sem pintar
      { x: 200, y: WORLD_H - 0.6, vx: 0, vy: 0, m: DIRT, life: 99 },
      { x: 300, y: 149.6, vx: 0, vy: 0, m: DIRT, life: 99 },
    );
    stepCrumbs(w);
    expect(t[149 * WORLD_W + 40]).toBe(DIRT);
    expect(t[150 * WORLD_W + 300]).toBe(STEEL);
    expect(w.crumbs).toHaveLength(0);
  });
});

describe('cores dos materiais', () => {
  const THEMES: Theme[] = ['yard', 'sand', 'kitchen', 'bedroom'];
  const MATS = [DIRT, GRASS, STEEL, SCORCH, WOOD, TILE, BRICK, SAND, HULL, ROPE];

  it('toda combinacao de tema, material e posicao da uma cor valida', () => {
    const seen = new Set<string>();
    let bad = 0;
    for (const th of THEMES) {
      for (const m of MATS) {
        for (let y = CARRIER.deck; y < CARRIER.keel + 4; y++) {
          for (let x = 0; x < 30; x++) {
            const c = colorFor(th, m, x, y);
            if (c.length !== 3 || !c.every(Number.isFinite)) bad++;
            seen.add(c.join(','));
          }
        }
      }
    }
    expect(bad).toBe(0);
    expect(seen.size).toBeGreaterThan(100);
  });

  it('material desconhecido sai preto', () => {
    expect(colorFor('yard', 99, 1, 1)).toEqual([0, 0, 0]);
  });
});
