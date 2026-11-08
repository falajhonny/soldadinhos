/**
 * Terreno destrutivel: bitmap de materiais de 512 x 224, um byte por pixel.
 * Especificacao secao 5.
 *
 * Nada aqui desenha. O terreno marca a regiao alterada em `world.dirty` e a
 * camada de render repinta apenas essa regiao na textura.
 */

import { G, WORLD_H, WORLD_W } from '../data/constants';
import { AIR, BRICK, DIRT, GRASS, MATERIALS, SCORCH, STEEL, TILE, WEB, type Material } from '../data/materials';
import { clamp, type Rng } from './rng';
import type { World } from './types';

/** Material em (x, y); fora do mundo e ar. */
export function matAt(t: Uint8Array, x: number, y: number): Material {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  if (ix < 0 || ix >= WORLD_W || iy < 0 || iy >= WORLD_H) return AIR;
  return t[iy * WORLD_W + ix] as Material;
}

/**
 * (x, y) bloqueia movimento.
 * Acima do mundo e vazio; abaixo do fundo e solido, para que nada caia fora.
 */
export function solid(t: Uint8Array, x: number, y: number): boolean {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  if (ix < 0 || ix >= WORLD_W || iy < 0) return false;
  if (iy >= WORLD_H) return true;
  const m = t[iy * WORLD_W + ix];
  // a teia do sotao se desenha e gruda, mas nao segura o corpo
  return m !== AIR && m !== WEB;
}

/** Marca uma regiao como alterada, para o render repintar. */
export function markDirty(w: World, x0: number, y0: number, x1: number, y1: number): void {
  const a = clamp(Math.floor(x0), 0, WORLD_W - 1);
  const b = clamp(Math.floor(y0), 0, WORLD_H - 1);
  const c = clamp(Math.ceil(x1), 0, WORLD_W - 1);
  const d = clamp(Math.ceil(y1), 0, WORLD_H - 1);
  if (w.dirty === null) {
    w.dirty = { x0: a, y0: b, x1: c, y1: d };
    return;
  }
  const r = w.dirty;
  if (a < r.x0) r.x0 = a;
  if (b < r.y0) r.y0 = b;
  if (c > r.x1) r.x1 = c;
  if (d > r.y1) r.y1 = d;
}

/**
 * Nivel da agua em x: o menor entre a agua global e as lagoas que cobrem o ponto.
 * Menor y = agua mais alta.
 */
export function waterY(w: World, x: number): number {
  let level = w.water;
  for (const p of w.ponds) {
    if (x >= p.x0 && x <= p.x1 && p.level < level) level = p.level;
  }
  return level;
}

/** Ruido determinístico do MVP (`hash`), usado no chamuscado e nas cores do terreno. */
export function hash(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

/**
 * Abre um circulo no terreno (MVP carve).
 * @returns quantos pixels de aco ou azulejo cairam (mais de 8 anuncia barricada rompida).
 */
export function carve(
  w: World,
  cx: number,
  cy: number,
  r: number,
  breakSteel: boolean,
  scorch: boolean,
): number {
  const t = w.terrain;
  let broken = 0;
  const r2 = r * r;
  const R = r + 3;
  const R2 = R * R;
  for (let y = Math.floor(cy - R); y <= cy + R; y++) {
    for (let x = Math.floor(cx - R); x <= cx + R; x++) {
      if (x < 0 || x >= WORLD_W || y < 0 || y >= WORLD_H) continue;
      const dx = x - cx;
      const dy = y - cy;
      const dd = dx * dx + dy * dy;
      const i = y * WORLD_W + x;
      const m = t[i] as Material;
      if (!m) continue;
      if (dd <= r2) {
        if (m === STEEL || m === TILE) {
          if (!breakSteel) continue;
          broken++;
        }
        t[i] = AIR;
      } else if (scorch && dd <= R2 && (m === DIRT || m === GRASS) && hash(x, y + 7) < 0.7) {
        t[i] = SCORCH;
      }
    }
  }
  markDirty(w, cx - R - 1, cy - R - 1, cx + R + 1, cy + R + 1);
  return broken;
}

/**
 * Pedacos finos soltos depois de uma explosao viram migalhas que caem e voltam
 * a ser terreno onde pousam (MVP crumble + particula kind 5).
 */
export function crumble(w: World, cx: number, cy: number, r: number, rng: Rng): void {
  const t = w.terrain;
  let n = 0;
  for (let x = Math.floor(cx - r - 4); x <= cx + r + 4; x++) {
    for (let y = Math.floor(cy - r - 10); y < cy + r; y++) {
      if (n > 70) break;
      const m = matAt(t, x, y);
      if (!m || m === STEEL || m === TILE || m === BRICK) continue;
      if (
        !solid(t, x, y + 1) &&
        !solid(t, x, y + 2) &&
        !solid(t, x, y - 2) &&
        (!solid(t, x - 1, y) || !solid(t, x + 1, y))
      ) {
        t[y * WORLD_W + x] = AIR;
        w.crumbs.push({ x, y, vx: rng.range(-0.15, 0.15), vy: 0, m, life: 400 });
        n++;
      }
    }
  }
  if (n) markDirty(w, cx - r - 5, cy - r - 11, cx + r + 5, cy + r + 1);
}

/** Migalhas caindo; ao tocar o chao viram terreno (capim vira terra). */
export function stepCrumbs(w: World): void {
  const t = w.terrain;
  for (let i = w.crumbs.length - 1; i >= 0; i--) {
    const p = w.crumbs[i];
    if (!p) continue;
    p.x += p.vx;
    p.y += p.vy;
    p.vy += G;
    if (solid(t, p.x, p.y + 1)) {
      const xx = Math.round(p.x);
      const yy = Math.round(p.y);
      if (xx >= 0 && xx < WORLD_W && yy >= 0 && yy < WORLD_H && !t[yy * WORLD_W + xx]) {
        t[yy * WORLD_W + xx] = p.m === GRASS ? DIRT : p.m;
        markDirty(w, xx, yy, xx, yy);
      }
      w.crumbs.splice(i, 1);
      continue;
    }
    if (--p.life <= 0 || p.y > w.water + 2) w.crumbs.splice(i, 1);
  }
}

/** Primeiro pixel de chao (terra, capim ou azulejo) de cima para baixo. */
export function groundAt(t: Uint8Array, x: number): number {
  const ix = clamp(Math.round(x), 0, WORLD_W - 1);
  for (let y = 0; y < WORLD_H; y++) {
    const m = t[y * WORLD_W + ix] as Material;
    if (m !== AIR && MATERIALS[m].isFloor) return y;
  }
  return WORLD_H;
}

/** Primeiro pixel solido de qualquer material (a teia nao conta). */
export function surfaceAt(t: Uint8Array, x: number): number {
  const ix = clamp(Math.round(x), 0, WORLD_W - 1);
  for (let y = 0; y < WORLD_H; y++) {
    const m = t[y * WORLD_W + ix];
    if (m !== AIR && m !== WEB) return y;
  }
  return WORLD_H;
}

/** Tira so um material num circulo (o bolo, que cede mais que o resto). */
export function carveMat(w: World, cx: number, cy: number, r: number, mat: Material): number {
  const t = w.terrain;
  let n = 0;
  for (let y = Math.floor(cy - r); y <= cy + r; y++) {
    for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      if (x < 0 || x >= WORLD_W || y < 0 || y >= WORLD_H) continue;
      if ((x - cx) ** 2 + (y - cy) ** 2 > r * r || t[y * WORLD_W + x] !== mat) continue;
      t[y * WORLD_W + x] = AIR;
      n++;
    }
  }
  if (n > 0) markDirty(w, cx - r - 1, cy - r - 1, cx + r + 1, cy + r + 1);
  return n;
}

/** Escreve um retangulo de material. */
export function rect(
  t: Uint8Array,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  mat: Material,
  onlyAir = false,
): void {
  for (let x = x0; x <= x1; x++) {
    for (let y = y0; y <= y1; y++) {
      if (x < 0 || x >= WORLD_W || y < 0 || y >= WORLD_H) continue;
      const i = y * WORLD_W + x;
      if (onlyAir && t[i] !== AIR) continue;
      t[i] = mat;
    }
  }
}

/**
 * Normal da superficie em (x, y): soma dos vetores para os pixels solidos de um
 * quadrado 7x7. Usada para a granada quicar.
 */
export function normalAt(t: Uint8Array, x: number, y: number): { x: number; y: number } {
  let nx = 0;
  let ny = 0;
  for (let dy = -3; dy <= 3; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      if (solid(t, x + dx, y + dy)) {
        nx -= dx;
        ny -= dy;
      }
    }
  }
  const l = Math.hypot(nx, ny);
  return l > 0 ? { x: nx / l, y: ny / l } : { x: 0, y: -1 };
}

/** O aco foi rompido o suficiente para anunciar barricada rompida. */
export const STEEL_BREACH_PIXELS = 8;

export { STEEL };
