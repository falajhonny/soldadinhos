/**
 * Efeitos cosmeticos do MVP (part, pop, booms, tracers, smokes).
 *
 * So enchem `w.fx` quando `w.cosmetic` esta ligado (a partida de verdade). Os
 * testes e a CPU deixam desligado. Usam Math.random de proposito: nada aqui
 * volta para o estado do jogo, entao nao precisa do RNG semeado.
 */

import { G } from '../data/constants';
import type { World } from './types';

export type Rgb = readonly [number, number, number];

/** Sorteio cosmetico (o `rand` do MVP). */
export function rand(a: number, b: number): number {
  return a + Math.random() * (b - a);
}

/** Escolha cosmetica (o `pick` do MVP). */
export function pickFx<T>(a: readonly T[]): T {
  return a[Math.floor(Math.random() * a.length)];
}

/** MVP part(x,y,vx,vy,col,life,grav,size,kind). */
export function part(
  w: World,
  x: number,
  y: number,
  vx: number,
  vy: number,
  col: Rgb,
  life: number,
  grav: number = G,
  size = 1,
  kind = 0,
): void {
  if (!w.cosmetic) return;
  const p = w.fx.parts;
  if (p.length > 800) p.shift();
  p.push({ x, y, vx, vy, col, life, max: life, grav, size, kind });
}

/** Numero flutuante de dano/cura (MVP pop). */
export function pop(w: World, x: number, y: number, txt: string, col = '#fff'): void {
  if (!w.cosmetic) return;
  w.fx.pops.push({ x, y, txt, col, t: 70 });
}

/** Anel/clarao de explosao (MVP booms.push). */
export function boomFx(w: World, x: number, y: number, r: number): void {
  if (!w.cosmetic) return;
  w.fx.booms.push({ x, y, r, t: 0 });
}

/** Risco de bala (MVP tracers.push). */
export function tracerFx(
  w: World,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  t: number,
  col: string | null,
): void {
  if (!w.cosmetic) return;
  w.fx.tracers.push({ x1, y1, x2, y2, t, col });
}

/** Coluna de fumaca que fica saindo depois de uma explosao grande. */
export function smokeFx(w: World, x: number, y: number, life: number): void {
  if (!w.cosmetic) return;
  w.fx.smokes.push({ x, y, life });
}

/** Tremor de camera (MVP shake). */
export function shake(w: World, n: number): void {
  w.events.push({ kind: 'shake', amount: n });
}

/** Zoom de impacto (MVP punch). */
export function punch(w: World, x: number, y: number, z: number): void {
  w.events.push({ kind: 'zoom', x, y, z });
}

/** Camera se demora num ponto (MVP cam.focus). */
export function focus(w: World, x: number, y: number, t: number): void {
  w.events.push({ kind: 'focus', x, y, t });
}

/** Cor de uma paleta hex em rgb, para particulas. */
export function hexRgb(h: string): Rgb {
  const n = parseInt(h.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}
