/**
 * Corpo do chefe: caixa de acerto e distancia ate ela. Sem dependencias do
 * resto do nucleo, para a fisica (raios, projeteis) e o combate usarem.
 */

import { BOSSES } from '../data/bosses';
import type { Boss, World } from './types';

export interface Box {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** Caixa de acerto: base em (x, y), largura e altura da tabela. */
export function bossBox(b: Boss): Box {
  const d = BOSSES[b.id];
  return { x0: b.x - d.w / 2, x1: b.x + d.w / 2, y0: b.y - d.h, y1: b.y };
}

/** O chefe vivo, se houver. */
export function liveBoss(w: World): Boss | null {
  const b = w.boss;
  return b && b.alive ? b : null;
}

/** (x, y) esta dentro do chefe vivo (com folga `pad`). */
export function inBoss(w: World, x: number, y: number, pad = 0): boolean {
  const b = liveBoss(w);
  if (!b) return false;
  const r = bossBox(b);
  return x >= r.x0 - pad && x <= r.x1 + pad && y >= r.y0 - pad && y <= r.y1 + pad;
}

/** Distancia de um ponto ate a caixa (0 dentro dela). */
export function bossDist(b: Boss, x: number, y: number): number {
  const r = bossBox(b);
  const dx = x < r.x0 ? r.x0 - x : x > r.x1 ? x - r.x1 : 0;
  const dy = y < r.y0 ? r.y0 - y : y > r.y1 ? y - r.y1 : 0;
  return Math.hypot(dx, dy);
}

/** Centro da caixa. */
export function bossCenter(b: Boss): { x: number; y: number } {
  const r = bossBox(b);
  return { x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 };
}
