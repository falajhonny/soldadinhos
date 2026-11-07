/**
 * Mapas, de forma declarativa. Especificacao secao 5.
 * O core (core/levels.ts) interpreta estes descritores; aqui ficam somente numeros.
 */

import { DIRT, SAND, STEEL, BRICK, TILE, type Material, type Theme } from './materials';
import { CARRIER } from './carrier';
import { WORLD_W } from './constants';

/** Gaussiana subtraida da altura base: morro, ninho ou morrinho. */
export interface Bump {
  /** Centro em x. */
  readonly x: number;
  /** Altura subtraida no centro. */
  readonly h: number;
  /** Largura caracteristica. */
  readonly w: number;
}

/** Bloco retangular de material, aplicado depois de preencher as alturas. */
export interface Block {
  readonly x0: number;
  readonly x1: number;
  /** Deslocamento em y relativo a ancora. */
  readonly y0: number;
  readonly y1: number;
  readonly mat: Material;
  /**
   * Ancora de y: 'abs' usa y0/y1 direto; 'ground' usa groundAt(anchorX);
   * 'surface' usa surfaceAt(anchorX). 'fill' preenche de y0 absoluto ate o chao.
   */
  readonly anchor?: 'abs' | 'ground' | 'surface' | 'fill';
  /** x usado pela ancora; ausente usa x0. */
  readonly anchorX?: number;
  /** Escreve so onde ha ar. */
  readonly onlyAir?: boolean;
}

/** Buraco de trincheira: eleva um barranco e cava a frente. */
export interface Foxhole {
  readonly x: number;
  /** 1 olha para a direita, -1 para a esquerda. */
  readonly dir: 1 | -1;
}

/** Zona achatada da altura, usada para o chao dos bunkers. */
export interface FlatZone {
  readonly x0: number;
  readonly x1: number;
  /** x de onde a altura e copiada. */
  readonly from: number;
  /** Pixels de transicao em cada borda. */
  readonly blend: number;
}

/** Cavidade onde um tanque fica enterrado. */
export interface Cavity {
  readonly x0: number;
  readonly x1: number;
  /** Profundidade a partir da superficie. */
  readonly top: number;
  readonly bottom: number;
  /** x de referencia da superficie. */
  readonly at: number;
}

export interface TankSpawn {
  readonly x: number;
  readonly buried?: boolean;
  readonly broken?: boolean;
}

export type PropType = 'bucket' | 'barrel' | 'block';

export interface PropSpawn {
  readonly type: PropType;
  readonly x: number;
}

export interface MapDef {
  readonly nome: string;
  readonly theme: Theme;
  /** Altura base: este valor somado as senoides. */
  readonly base: number;
  readonly sines: readonly { amp: number; freq: number; phase: number }[];
  /** Degraus de altura (cozinha); sobrepoe a base quando presente. */
  readonly steps?: readonly (readonly [number, number])[];
  /** Largura do degrau de transicao. */
  readonly stepBlend?: number;
  readonly bumps: readonly Bump[];
  readonly flats: readonly FlatZone[];
  readonly foxholes: readonly Foxhole[];
  /** Lagoas: [x0, x1]. */
  readonly ponds: readonly (readonly [number, number])[];
  readonly blocks: readonly Block[];
  readonly cavities: readonly Cavity[];
  /** Penhasco nos N pixels de cada borda. */
  readonly cliff: number;
  /** Inclinacao do penhasco por pixel. */
  readonly cliffSlope: number;
  /** Posicoes x dos soldados de cada time. */
  readonly slots: readonly [readonly number[], readonly number[]];
  /** Antiaerea de cada time; null = sem antiaerea. */
  readonly aa: readonly (number | null)[];
  readonly tanks: readonly TankSpawn[];
  /** Posicao da lata (esconderijo); null = sem lata. */
  readonly hide: number | null;
  readonly props: readonly PropSpawn[];
  /** Bandeiras: x de cada time. */
  readonly flags: readonly number[];
  /** Posicao do boss; ausente = mapa sem boss. */
  readonly boss?: number;
  /** Porta-avioes: pecas do caca e corda entre os navios. */
  readonly carrier?: boolean;
  /** Mapa sem chao embaixo: quem passar desta altura caiu e esta fora. */
  readonly fall?: number;
}

/** Mesa de jantar: tampo com toalha xadrez, pratos, copos e saleiros. */
export const TABLE = {
  /** Bordas do tampo. */
  x0: 26,
  x1: 486,
  /** Topo da toalha (primeira linha solida). */
  top: 120,
  /** Fundo do tampo. */
  under: 134,
  /** Pernas: [x0, x1]. */
  legs: [
    [44, 54],
    [458, 468],
  ] as const,
  /** Pratos: [centro, raio]. */
  plates: [
    [112, 20],
    [256, 24],
    [400, 20],
  ] as const,
  /** Copos: x do centro (12 de largura, 20 de altura). */
  cups: [178, 334] as const,
  /** Saleiro e pimenteiro de aco: x do centro. */
  shakers: [214, 298] as const,
  /** Abaixo disto o soldado caiu da mesa. */
  fall: 150,
} as const;

/** Quintal: mapa de referencia de equilibrio da batalha rapida. */
const quintal: MapDef = {
  nome: 'Quintal',
  theme: 'yard',
  base: 150,
  sines: [
    { amp: 5, freq: 0.03, phase: 0 },
    { amp: 3, freq: 0.08, phase: 1.3 },
  ],
  bumps: [
    { x: 256, h: 52, w: 40 },
    { x: 30, h: 24, w: 18 },
    { x: 482, h: 24, w: 18 },
    { x: 62, h: 13, w: 13 },
    { x: 450, h: 13, w: 13 },
  ],
  flats: [
    { x0: 114, x1: 166, from: 140, blend: 6 },
    { x0: 346, x1: 398, from: 372, blend: 6 },
  ],
  foxholes: [
    { x: 96, dir: 1 },
    { x: 186, dir: 1 },
    { x: 418, dir: -1 },
    { x: 326, dir: -1 },
  ],
  ponds: [
    [210, 230],
    [282, 302],
  ],
  blocks: [
    { x0: 157, x1: 161, y0: -25, y1: 3, mat: STEEL, anchor: 'ground', anchorX: 140 },
    { x0: 118, x1: 161, y0: -25, y1: -21, mat: STEEL, anchor: 'ground', anchorX: 140 },
    { x0: 351, x1: 355, y0: -25, y1: 3, mat: STEEL, anchor: 'ground', anchorX: 372 },
    { x0: 351, x1: 394, y0: -25, y1: -21, mat: STEEL, anchor: 'ground', anchorX: 372 },
    { x0: 198, x1: 201, y0: -19, y1: 3, mat: STEEL, anchor: 'ground', anchorX: 200 },
    { x0: 311, x1: 314, y0: -19, y1: 3, mat: STEEL, anchor: 'ground', anchorX: 312 },
  ],
  cavities: [{ x0: 244, x1: 268, top: 9, bottom: 24, at: 256 }],
  cliff: 10,
  cliffSlope: 9,
  slots: [
    [30, 96, 140, 186],
    [482, 418, 372, 326],
  ],
  aa: [62, 450],
  tanks: [{ x: 256, buried: true }],
  hide: 256,
  props: [
    { type: 'barrel', x: 44 },
    { type: 'barrel', x: 468 },
    { type: 'bucket', x: 240 },
    { type: 'block', x: 272 },
  ],
  flags: [14, 498],
};

/** Caixa de Areia. */
const caixaDeAreia: MapDef = {
  nome: 'Caixa de Areia',
  theme: 'sand',
  base: 152,
  sines: [
    { amp: 8, freq: 0.022, phase: 0 },
    { amp: 4, freq: 0.07, phase: 2 },
  ],
  bumps: [
    { x: 256, h: 44, w: 56 },
    { x: 38, h: 18, w: 22 },
    { x: 458, h: 20, w: 24 },
  ],
  flats: [{ x0: 330, x1: 402, from: 368, blend: 9 }],
  foxholes: [],
  ponds: [[306, 330]],
  blocks: [
    { x0: 173, x1: 178, y0: -20, y1: 2, mat: SAND, anchor: 'surface', anchorX: 176 },
    { x0: 338, x1: 344, y0: -33, y1: 2, mat: SAND, anchor: 'ground', anchorX: 368 },
    { x0: 338, x1: 394, y0: -31, y1: -27, mat: SAND, anchor: 'ground', anchorX: 368 },
  ],
  cavities: [{ x0: 194, x1: 218, top: 9, bottom: 24, at: 206 }],
  cliff: 10,
  cliffSlope: 9,
  slots: [
    [72, 100, 128, 152],
    [356, 380, 428, 488],
  ],
  aa: [38, 458],
  tanks: [{ x: 206, buried: true }],
  hide: 256,
  props: [
    { type: 'bucket', x: 232 },
    { type: 'bucket', x: 300 },
    { type: 'barrel', x: 116 },
  ],
  flags: [22, 494],
};

/** Cozinha: degraus de caixas de papelao e piso de azulejo. */
const cozinha: MapDef = {
  nome: 'Cozinha',
  theme: 'kitchen',
  base: 150,
  sines: [],
  steps: [
    [0, 150],
    [64, 140],
    [118, 152],
    [206, 128],
    [236, 104],
    [278, 128],
    [306, 150],
    [336, 150],
    [404, 134],
    [470, 150],
  ],
  stepBlend: 8,
  bumps: [],
  flats: [{ x0: 330, x1: 402, from: 368, blend: 9 }],
  foxholes: [],
  ponds: [[180, 204]],
  blocks: [
    { x0: 0, x1: WORLD_W - 1, y0: 198, y1: 223, mat: TILE, anchor: 'abs' },
    { x0: 338, x1: 342, y0: -25, y1: 3, mat: STEEL, anchor: 'ground', anchorX: 368 },
    { x0: 338, x1: 394, y0: -25, y1: -21, mat: STEEL, anchor: 'ground', anchorX: 368 },
    { x0: 174, x1: 177, y0: -21, y1: 3, mat: STEEL, anchor: 'surface', anchorX: 176 },
  ],
  cavities: [],
  cliff: 10,
  cliffSlope: 9,
  slots: [
    [30, 80, 100, 140],
    [356, 380, 430, 488],
  ],
  aa: [48, 450],
  tanks: [{ x: 160, broken: true }],
  hide: 256,
  props: [
    { type: 'barrel', x: 96 },
    { type: 'barrel', x: 412 },
    { type: 'barrel', x: 250 },
    { type: 'block', x: 262 },
  ],
  flags: [22, 494],
};

/** Quarto: carpete roxo e torres de bloco de montar. */
const quarto: MapDef = {
  nome: 'Quarto',
  theme: 'bedroom',
  base: 150,
  sines: [
    { amp: 5, freq: 0.04, phase: 0 },
    { amp: 3, freq: 0.11, phase: 1 },
  ],
  bumps: [
    { x: 256, h: 50, w: 48 },
    { x: 38, h: 16, w: 20 },
    { x: 458, h: 22, w: 22 },
  ],
  flats: [{ x0: 330, x1: 402, from: 368, blend: 9 }],
  foxholes: [],
  ponds: [[182, 206]],
  blocks: [
    { x0: 172, x1: 178, y0: -22, y1: 2, mat: BRICK, anchor: 'surface', anchorX: 176 },
    { x0: 338, x1: 347, y0: -35, y1: 2, mat: BRICK, anchor: 'ground', anchorX: 368 },
    { x0: 338, x1: 394, y0: -35, y1: -30, mat: BRICK, anchor: 'ground', anchorX: 368 },
    { x0: 222, x1: 231, y0: -28, y1: 2, mat: BRICK, anchor: 'surface', anchorX: 226 },
    { x0: 281, x1: 290, y0: -28, y1: 2, mat: BRICK, anchor: 'surface', anchorX: 285 },
  ],
  cavities: [],
  cliff: 10,
  cliffSlope: 9,
  slots: [
    [72, 100, 128, 152],
    [356, 380, 428, 488],
  ],
  aa: [38, 458],
  tanks: [{ x: 306, broken: true }],
  hide: 256,
  props: [
    { type: 'block', x: 120 },
    { type: 'block', x: 400 },
    { type: 'block', x: 300 },
    { type: 'bucket', x: 212 },
  ],
  flags: [22, 494],
};

/** Boss do Ato 1: quintal plano com pilar central em degraus. */
const boss1: MapDef = {
  nome: 'Quintal plano',
  theme: 'yard',
  base: 152,
  sines: [
    { amp: 3, freq: 0.05, phase: 0 },
    { amp: 2, freq: 0.13, phase: 2 },
  ],
  bumps: [{ x: 75, h: 12, w: 55 }],
  flats: [{ x0: 362, x1: 458, from: 410, blend: 0 }],
  foxholes: [],
  ponds: [[288, 316]],
  blocks: [
    { x0: 240, x1: 262, y0: 108, y1: 0, mat: DIRT, anchor: 'fill', anchorX: 251 },
    { x0: 226, x1: 239, y0: 130, y1: 0, mat: DIRT, anchor: 'fill', anchorX: 251 },
    { x0: 263, x1: 276, y0: 130, y1: 0, mat: DIRT, anchor: 'fill', anchorX: 251 },
    { x0: 324, x1: 327, y0: -14, y1: -1, mat: SAND, anchor: 'ground', anchorX: 326, onlyAir: true },
  ],
  cavities: [],
  cliff: 10,
  cliffSlope: 9,
  slots: [
    [40, 64, 88, 112],
    [338, 470],
  ],
  aa: [null, 492],
  tanks: [{ x: 150, broken: true }],
  hide: 251,
  props: [
    { type: 'barrel', x: 182 },
    { type: 'bucket', x: 356 },
  ],
  flags: [22, 494],
  boss: 410,
};

/** Porta-avioes: dois porta-avioes de brinquedo na piscina do quintal. */
const porta: MapDef = {
  nome: 'Porta-aviões',
  theme: 'yard',
  base: CARRIER.deck,
  sines: [],
  bumps: [],
  flats: [],
  foxholes: [],
  ponds: [],
  blocks: [],
  cavities: [],
  cliff: 0,
  cliffSlope: 0,
  slots: [
    [46, 100, 136, 172],
    [465, 411, 375, 339],
  ],
  aa: [26, 485],
  tanks: [],
  hide: null,
  props: [
    { type: 'barrel', x: 118 },
    { type: 'barrel', x: 393 },
  ],
  flags: [12, 499],
  carrier: true,
};

/** Mesa de jantar: ninguem pode cair da borda. */
const mesa: MapDef = {
  nome: 'Mesa de Jantar',
  theme: 'kitchen',
  base: TABLE.top,
  sines: [],
  bumps: [],
  flats: [],
  foxholes: [],
  ponds: [],
  blocks: [],
  cavities: [],
  cliff: 0,
  cliffSlope: 0,
  slots: [
    [62, 86, 140, 160],
    [450, 426, 372, 352],
  ],
  aa: [36, 476],
  tanks: [],
  hide: 256,
  props: [
    { type: 'block', x: 230 },
    { type: 'block', x: 282 },
  ],
  flags: [32, 480],
  fall: TABLE.fall,
};

export type MapId = 'quintal' | 'areia' | 'cozinha' | 'quarto' | 'boss1' | 'porta' | 'mesa';

export const MAPS: Readonly<Record<MapId, MapDef>> = {
  quintal,
  areia: caixaDeAreia,
  cozinha,
  quarto,
  boss1,
  porta,
  mesa,
};

/** Mapas disponiveis na batalha rapida. */
export const SKIRMISH_MAPS: readonly MapId[] = ['quintal', 'areia', 'cozinha', 'quarto', 'porta', 'mesa'];

/** Objetos de cenario. Especificacao secao 7. */
export const PROPS: Readonly<
  Record<PropType, { readonly w: number; readonly h: number; readonly hp: number; readonly crush: number }>
> = {
  bucket: { w: 14, h: 12, hp: 999, crush: 40 },
  barrel: { w: 8, h: 10, hp: 15, crush: 20 },
  block: { w: 10, h: 9, hp: 30, crush: 22 },
};

/** Estruturas. Especificacao secao 7. */
export const STRUCTURES = {
  aa: { hp: 45, range: 230, repair: 25, shots: 7, shotFrames: 20 },
  hide: { hp: 80, healPerTurn: 10, tipTurns: 3, lockTurns: 4 },
  tank: { hp: 150, brokenHp: 40, buriedDamageMul: 0.3, minHp: 5, repairTurns: 2, enterRange: 12 },
  /** Submarino enterrado, um em cada lado do campo. */
  sub: { hp: 90, ammo: 3, depth: 30, speed: 7, enterRange: 14 },
} as const;
