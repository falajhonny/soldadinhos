/**
 * Paletas e cores. Especificacao secao 11 (Direcao de arte).
 * K contorno, S sombra de detalhe, D escuro, M medio, L claro, H brilho do plastico.
 */

export interface Palette {
  readonly K: string;
  readonly S: string;
  readonly D: string;
  readonly M: string;
  readonly L: string;
  readonly H: string;
}

/** 0 = Verde, 1 = Caqui, 2 = Neutro (tanque sem piloto). */
export const PALETTES: readonly Palette[] = [
  { K: '#10281a', S: '#1d4a1d', D: '#2a6427', M: '#3f8f37', L: '#66bd55', H: '#b2ec98' },
  { K: '#42321a', S: '#6a5030', D: '#85663a', M: '#b38f57', L: '#d9bd88', H: '#f6e6c0' },
  { K: '#26281e', S: '#3a3e2c', D: '#4f5640', M: '#6e765a', L: '#959d7c', H: '#c4caa8' },
];

/** Cores do cenario do quintal. */
export const SCENERY = {
  sky: ['#6aaeea', '#a8d6f6', '#e2f4ff'],
  skyRain: ['#6a7a8e', '#a8b4c4'],
  skyNight: ['#0a1030', '#2a3c70'],
  star: '#ffffff',
  moon: '#f4f0d8',
  sun: '#fff8d8',
  sunHalo: ['#fff4b0', '#fff8c8'],
  cloud: '#ffffff',
  cloudBase: '#e4f2ff',
  blocksBack: ['#a8c8e8', '#b8d0ea'],
  fence: { plank: '#d9b88a', shade: '#c4a274', nail: '#8a7050' },
  water: 'rgba(52,110,200,.85)',
  wave: '#a8d8ff',
  tuftBase: '#5a9a34',
  tuftTip: ['#b4e06a', '#9ccc58'],
  vignette: 'rgba(10,10,40,.28)',
} as const;

/** Cores da interface GBA / FireRed. */
export const UI_COLORS = {
  shellTop: '#4a42a0',
  shellBottom: '#2f2a75',
  bezel: '#2b2b3a',
  boxBg: '#f8f8f8',
  boxBorder: '#384850',
  boxInner: '#6890a8',
  arrow: '#d03030',
  cardGreen: '#f8f8e0',
  cardTan: '#f8f0e0',
  cardSelected: '#fff8a8',
  hpHigh: '#58d080',
  hpMid: '#f8c030',
  hpLow: '#f05040',
  banner: '#ffe14a',
  bannerShadow: '#8a2a00',
  dmgGreen: '#a8ff8a',
  dmgTan: '#ffd27a',
  dmgHeal: '#80ff90',
  minimapDirt: '#a07850',
  minimapSteel: '#c0c8d0',
} as const;

/** Converte '#rrggbb' para [r, g, b]. */
export function hexToRgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
