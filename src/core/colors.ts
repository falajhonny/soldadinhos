/**
 * Cor de cada pixel do terreno, traduzida do MVP (colorFor). Mora no nucleo
 * porque os detritos das explosoes e dos tiros usam a cor do chao atingido.
 */

import { BRICK, CAKE, CLOTH, DIRT, GLASS, GLUE, GRASS, HULL, MUD, OIL, PLATE, ROPE, RUBBER, SAND, SCORCH, SOAP, STEEL, TILE, WEB, WOOD, type Theme } from '../data/materials';
import { CARRIER } from '../data/carrier';
import { hash } from './terrain';

export type Rgb3 = [number, number, number];

const BRICK_PAL: readonly Rgb3[] = [
  [220, 50, 50],
  [50, 110, 220],
  [245, 200, 40],
  [60, 170, 80],
];

export function colorFor(th: Theme, m: number, x: number, y: number): Rgb3 {
  const n = hash(x, y);
  const nu = newColor(th, m, x, y, n);
  if (nu) return nu;
  if (th === 'sand' && (m === DIRT || m === GRASS)) {
    const v = (n * 20) | 0;
    const d = Math.min(26, (y - 120) * 0.12);
    if (m === GRASS) return [240 - d + v * 0.3, 214 - d + v * 0.3, 150];
    if (n > 0.97) return [180, 150, 110];
    return [226 + v * 0.4 - d, 194 + v * 0.4 - d, 132 + v * 0.2 - d];
  }
  if (th === 'kitchen' && (m === DIRT || m === GRASS)) {
    const v = (n * 10) | 0;
    if (m === GRASS) return [(x >> 4) % 2 ? 212 : 196, (x >> 4) % 2 ? 60 : 170, (x >> 4) % 2 ? 50 : 110];
    if (x % 4 === 0) return [150, 104, 62];
    if (y % 24 === 0) return [120, 80, 46];
    return [182 + v, 132 + v, 82 + v];
  }
  if (th === 'bedroom' && (m === DIRT || m === GRASS)) {
    const v = (n * 16) | 0;
    if (m === GRASS) return [150 + v, 128 + v, 220];
    if ((x + y) % 5 === 0) return [70, 60, 130];
    return [96 + v, 84 + v, 160 + v];
  }
  if (m === DIRT) {
    if (n > 0.975) return [176, 146, 104];
    const v = (n * 22) | 0;
    const d = Math.min(30, (y - 120) * 0.15);
    return [140 + v - d, 92 + v * 0.6 - d, 52 + v * 0.3 - d * 0.5];
  }
  if (m === GRASS) {
    const v = (n * 20) | 0;
    return [112 + v, 170 + v, 58 + (v >> 1)];
  }
  if (m === STEEL) {
    if (x % 6 === 1 && y % 5 === 1) return [226, 232, 238];
    if ((x + y) % 9 === 0) return [156, 166, 176];
    const v = (n * 12) | 0;
    return [112 + v, 124 + v, 136 + v];
  }
  if (m === SCORCH) {
    const v = (n * 18) | 0;
    return [66 + v, 44 + v * 0.6, 30 + v * 0.4];
  }
  if (m === WOOD) {
    const v = (n * 14) | 0;
    if (y % 3 === 0) return [110, 70, 36];
    if ((x * 7) % 11 === 0) return [150, 100, 56];
    return [178 + v, 124 + v, 70 + v];
  }
  if (m === TILE) {
    const c = ((x >> 3) + (y >> 3)) % 2;
    const v = (n * 8) | 0;
    if (x % 8 === 0 || y % 8 === 0) return [150, 160, 170];
    return c ? [236 + v > 255 ? 255 : 236 + v, 238, 240] : [110 + v, 170 + v, 220];
  }
  if (m === BRICK) {
    const cx = Math.floor(x / 10);
    const cy = Math.floor(y / 6);
    const c = BRICK_PAL[Math.floor(hash(cx, cy * 7) * 4)] ?? BRICK_PAL[0] ?? [0, 0, 0];
    const lx = x % 10;
    const ly = y % 6;
    if (ly === 0 || lx === 0) return [c[0] * 0.6, c[1] * 0.6, c[2] * 0.6];
    if (ly === 1 && (lx === 2 || lx === 3 || lx === 6 || lx === 7)) {
      return [Math.min(255, c[0] + 60), Math.min(255, c[1] + 60), Math.min(255, c[2] + 60)];
    }
    return [c[0], c[1], c[2]];
  }
  if (m === SAND) {
    const row = Math.floor(y / 4);
    const off = (row % 2) * 3;
    if (y % 4 === 0 || (x + off) % 6 === 0) return [104, 84, 46];
    const v = (n * 16) | 0;
    return [196 + v, 172 + v, 112 + v];
  }
  if (m === HULL) {
    // convoo: faixa tracejada branca e amarela; costado cinza com rebites
    const v = (n * 10) | 0;
    if (y === CARRIER.deck + 1 && x % 10 < 5) return [236, 236, 228];
    if (y === CARRIER.deck + 3 && x % 14 < 2) return [240, 200, 60];
    if (y < CARRIER.deck + 5) return [92 + v, 98 + v, 108 + v];
    if (y === CARRIER.sea - 1 || y === CARRIER.sea) return [190, 60, 50];
    if (y > CARRIER.sea) return [160 + v, 60, 52];
    if (x % 9 === 0 && y % 6 === 2) return [70, 76, 84];
    return [136 + v, 144 + v, 154 + v];
  }
  if (m === ROPE) return (x + y) % 3 === 0 ? [150, 118, 70] : [222, 196, 140];
  if (m === PLATE) {
    // porcelana branca com friso azul a cada 3 linhas e brilho de esmalte
    if (y % 3 === 0) return [70, 110, 200];
    const v = (n * 8) | 0;
    return n > 0.93 ? [255, 255, 255] : [236 + v, 238 + v, 242];
  }
  if (m === GLASS) {
    // vidro: azul bem claro, com um reflexo vertical
    if (x % 9 === 2) return [250, 254, 255];
    const v = (n * 10) | 0;
    return [176 + v, 220 + v, 236];
  }
  return [0, 0, 0];
}

const BOOKS: readonly Rgb3[] = [
  [190, 50, 50],
  [50, 90, 170],
  [60, 140, 80],
  [220, 170, 40],
];

/** Chao das telas novas e os materiais novos; null = usa as cores de sempre. */
function newColor(th: Theme, m: number, x: number, y: number, n: number): Rgb3 | null {
  const v = (n * 14) | 0;
  if (m === DIRT || m === GRASS) {
    switch (th) {
      case 'garden':
        if (m === GRASS) return [70 + v, 140 + v, 50];
        return n > 0.97 ? [150, 120, 90] : [104 + v - Math.min(24, (y - 120) * 0.12), 66 + v * 0.6, 38 + v * 0.3];
      case 'train':
        // tapete de estradinhas
        if (m === GRASS) return [210, 70, 60];
        if (y % 16 === 8 && x % 10 < 6) return [240, 230, 120];
        return ((x >> 4) + (y >> 4)) % 2 ? [70 + v, 140 + v, 150 + v] : [60 + v, 120 + v, 140 + v];
      case 'party':
        // toalha listrada
        if (m === GRASS) return y % 2 ? [255, 255, 255] : [250, 200, 220];
        return (x >> 3) % 2 ? [250, 180 + v, 200] : [252, 240, 244];
      case 'desk':
        if (m === GRASS) return [204, 150, 96];
        return y % 5 === 0 ? [140, 92, 52] : [176 + v, 122 + v, 72 + v];
      case 'attic':
        if (m === GRASS) return [150, 108, 66];
        if (x % 24 === 0 || y % 7 === 0) return [70, 46, 26];
        return [118 + v, 82 + v, 48 + v];
      case 'tree':
        // assoalho das casinhas e galhos no alto; terra la embaixo
        if (y < 190) return m === GRASS || y % 5 === 0 ? [110, 72, 40] : [156 + v, 104 + v, 58 + v];
        if (m === GRASS) return [96 + v, 160 + v, 56];
        return [132 + v, 88 + v, 50 + v];
      case 'garage':
        if (m === GRASS) return [176, 176, 170];
        if (n > 0.96) return [96, 96, 92];
        return [140 + v, 140 + v, 136 + v];
      case 'bath':
        return [210 + v, 220 + v, 226];
      default:
        return null;
    }
  }
  switch (m) {
    case MUD:
      return n > 0.92 ? [140, 108, 74] : [86 + v, 58 + v, 34 + v * 0.5];
    case SOAP:
      return y % 3 === 0 ? [255, 236, 244] : [244, 170 + v, 200];
    case CAKE:
      if (n > 0.965) return BOOKS[(n * 400) % 4 | 0] ?? [255, 255, 255];
      return y % 10 < 2 ? [252, 238, 214] : [214 + v, 120 + v, 140 + v];
    case GLUE:
      return n > 0.8 ? [255, 255, 255] : [228, 234, 226];
    case WEB:
      return [214, 214, 226];
    case OIL:
      return n > 0.86 ? [90 + v * 2, 60, 130] : [28 + v, 28 + v, 36 + v];
    case CLOTH: {
      if (th === 'desk') {
        // lombadas de livro: uma cor por livro, pagina clara na borda
        const c = BOOKS[Math.floor(y / 9) % 4] ?? [0, 0, 0];
        if (y % 9 === 0) return [240, 234, 214];
        return [c[0] + v, c[1] + v, c[2] + v];
      }
      if (th === 'attic') return y % 2 ? [176 + v, 136 + v, 86] : [196, 156, 100];
      if (th === 'bath') return (x >> 2) % 2 ? [120, 190, 230] : [240, 248, 255];
      // travesseiro do forte e tampas de caixa
      if ((x + y) % 11 === 0) return [180, 190, 220];
      return [236 + (v >> 1), 238 + (v >> 1), 252];
    }
    case RUBBER:
      if (th === 'garage') return y % 4 === 0 ? [70, 70, 74] : [32 + v, 32 + v, 36 + v];
      return n > 0.9 ? [255, 240, 140] : [250, 206 + v, 40];
    default:
      return null;
  }
}
