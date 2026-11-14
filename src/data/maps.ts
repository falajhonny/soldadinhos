/**
 * Mapas, de forma declarativa. Especificacao secao 5.
 * O core (core/levels.ts) interpreta estes descritores; aqui ficam somente numeros.
 */

import { DIRT, SAND, STEEL, BRICK, TILE, type Material, type Theme } from './materials';
import { CARRIER } from './carrier';
import { WORLD_W } from './constants';
import type { GadgetKind, Weather } from '../core/types';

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

export type PropType = 'bucket' | 'barrel' | 'block' | 'cone' | 'castle';

export interface PropSpawn {
  readonly type: PropType;
  readonly x: number;
}

/** Onde nasce cada objeto vivo do cenario. */
export interface GadgetSpawn {
  readonly kind: GadgetKind;
  readonly x: number;
  /** Ausente: em cima do chao. */
  readonly y?: number;
  readonly dir?: 1 | -1;
  /** Comeca ligado (vela acesa, ima ligado). */
  readonly on?: boolean;
}

export interface MapDef {
  readonly nome: string;
  /** Uma linha sobre o mapa, na tela de escolha. */
  readonly desc?: string;
  /** Clima fixo do mapa (o jardim tem chuva, o sotao e escuro). */
  readonly weather?: Weather;
  /** Objetos vivos do cenario. */
  readonly gadgets?: readonly GadgetSpawn[];
  /** Presentes da festa: caixas de mochila a jato ja no chao. */
  readonly gifts?: readonly number[];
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
  desc: 'Morro no meio, bunkers de aço e trincheiras. O mapa clássico.',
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
    { type: 'cone', x: 120 },
    { type: 'cone', x: 392 },
  ],
  flags: [14, 498],
};

/** Caixa de Areia. */
const caixaDeAreia: MapDef = {
  nome: 'Caixa de Areia',
  desc: 'Castelo de areia do cáqui e tanque enterrado no meio.',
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
    { type: 'castle', x: 404 },
    { type: 'castle', x: 90 },
  ],
  flags: [22, 494],
};

/** Cozinha: degraus de caixas de papelao e piso de azulejo. */
const cozinha: MapDef = {
  nome: 'Cozinha',
  desc: 'Degraus de caixa de papelão e piso de azulejo que não quebra.',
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
  desc: 'Carpete e torres de bloco de montar.',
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
  desc: 'Dois porta-aviões na piscina: monte o caça com as peças.',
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
  desc: 'Pratos, copos e saleiros. Quem cai da mesa está fora.',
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

/** Banheira: agua que sobe e desce, patos que boiam e sabonete que escorrega. */
export const BATHTUB = {
  /** Borda de fora da banheira. */
  x0: 112,
  x1: 400,
  /** Topo da borda e fundo por dentro. */
  rim: 112,
  bottom: 182,
  wall: 10,
  /** Topo dos armarios dos dois lados. */
  shelf: 114,
  /** Pedestal da saboneteira no meio: [x0, x1, topo]. */
  stand: [244, 268, 118] as const,
  /** Chao do banheiro. */
  floor: 206,
} as const;

const banheira: MapDef = {
  nome: 'Banheira',
  desc: 'O ralo e a torneira mexem na água a cada vez; patos de borracha boiam e o sabonete escorrega.',
  theme: 'bath',
  base: BATHTUB.shelf,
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
    [16, 40, 64, 90],
    [496, 472, 448, 422],
  ],
  aa: [8, 504],
  tanks: [],
  hide: null,
  props: [],
  flags: [100, 412],
  gadgets: [
    { kind: 'drain', x: 230, y: BATHTUB.bottom - 1 },
    { kind: 'duck', x: 176, y: 150 },
    { kind: 'duck', x: 336, y: 150 },
  ],
};

/** Jardim na chuva: lama, pocas e mangueiras. */
const jardim: MapDef = {
  nome: 'Jardim na chuva',
  desc: 'Sempre chove. A lama deixa o soldado lento e segura a granada; a mangueira atingida empurra.',
  theme: 'garden',
  weather: 'chuva',
  base: 150,
  sines: [
    { amp: 6, freq: 0.025, phase: 0 },
    { amp: 3, freq: 0.09, phase: 1 },
  ],
  bumps: [
    { x: 256, h: 40, w: 40 },
    { x: 40, h: 18, w: 20 },
    { x: 472, h: 18, w: 20 },
  ],
  flats: [],
  foxholes: [],
  ponds: [
    [196, 214],
    [298, 316],
  ],
  blocks: [],
  cavities: [{ x0: 244, x1: 268, top: 9, bottom: 24, at: 256 }],
  cliff: 10,
  cliffSlope: 9,
  slots: [
    [30, 70, 104, 186],
    [482, 442, 408, 326],
  ],
  aa: [52, 460],
  tanks: [{ x: 256, buried: true }],
  hide: 256,
  props: [
    { type: 'bucket', x: 226 },
    { type: 'bucket', x: 286 },
  ],
  flags: [14, 498],
  gadgets: [
    { kind: 'hose', x: 150, dir: 1 },
    { kind: 'hose', x: 362, dir: -1 },
  ],
};

/** Trenzinho eletrico: o trilho atravessa o tapete do quarto. */
export const TRACK = { y: 170, x0: 76, x1: 436, tunnel: [214, 298] as const } as const;

const trem: MapDef = {
  nome: 'Trenzinho elétrico',
  desc: 'A cada vez um trem atravessa o tapete e atropela quem está no trilho. O túnel protege; a chave desvia o trem.',
  theme: 'train',
  base: TRACK.y,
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
    [16, 40, 64, 110],
    [496, 472, 448, 402],
  ],
  aa: [28, 484],
  tanks: [{ x: 160, broken: true }],
  hide: 256,
  props: [
    { type: 'block', x: 136 },
    { type: 'block', x: 376 },
  ],
  flags: [8, 504],
  gadgets: [
    { kind: 'train', x: -60, y: TRACK.y - 1, dir: -1 },
    { kind: 'switch', x: 330 },
  ],
};

/** Festa de aniversario: bolo, velas, baloes e presentes. */
export const CAKE_AT = { x0: 186, x1: 326, top: 128, tier: [216, 296, 100] as const, floor: 170 } as const;

const festa: MapDef = {
  nome: 'Festa de aniversário',
  desc: 'O bolo é macio (cratera maior), as velas queimam, o balão leva o soldado para o alto e os presentes têm mochila a jato.',
  theme: 'party',
  base: CAKE_AT.floor,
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
    [20, 46, 72, 104],
    [492, 466, 440, 408],
  ],
  aa: [32, 480],
  tanks: [],
  hide: null,
  props: [],
  flags: [8, 504],
  gadgets: [
    { kind: 'candle', x: 226, on: true },
    { kind: 'candle', x: 240, on: true },
    { kind: 'candle', x: 272, on: true },
    { kind: 'candle', x: 286, on: true },
    { kind: 'balloon', x: 150 },
    { kind: 'balloon', x: 362 },
  ],
  gifts: [126, 386],
};

/** Escrivaninha: livros, lapis e regua de ponte, cola e grampeador. */
export const DESK = { floor: 172, books: 118, cup: [236, 276] as const } as const;

const escrivaninha: MapDef = {
  nome: 'Escrivaninha',
  desc: 'Lápis e régua viram pontes entre os livros. A cola gruda quem pisa; o grampeador atingido dispara.',
  theme: 'desk',
  base: DESK.floor,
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
    [20, 50, 80, 120],
    [492, 462, 432, 392],
  ],
  aa: [36, 476],
  tanks: [],
  hide: 256,
  props: [],
  flags: [10, 502],
  gadgets: [
    { kind: 'stapler', x: 204, y: DESK.floor - 1, dir: 1 },
    { kind: 'stapler', x: 308, y: DESK.floor - 1, dir: -1 },
  ],
};

/** Sotao escuro: so se ve perto dos soldados e das lanternas. */
const sotao: MapDef = {
  nome: 'Sótão escuro',
  desc: 'Escuro: só se vê perto dos seus soldados e das lanternas. A teia segura; a caixa-surpresa pula.',
  theme: 'attic',
  weather: 'noite',
  base: 166,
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
    [20, 44, 70, 118],
    [492, 468, 442, 394],
  ],
  aa: [34, 478],
  tanks: [],
  hide: 256,
  props: [
    { type: 'block', x: 88 },
    { type: 'block', x: 424 },
  ],
  flags: [8, 504],
  gadgets: [
    { kind: 'jack', x: 204 },
    { kind: 'jack', x: 308 },
    { kind: 'lamp', x: 58 },
    { kind: 'lamp', x: 454 },
  ],
};

/** Casa na arvore: plataformas no alto, vento forte e o passaro do ninho. */
export const TREE = { ground: 204, trunk: [240, 272] as const, top: 70, deck: 112, branch: 130, high: 88 } as const;

const arvore: MapDef = {
  nome: 'Casa na árvore',
  desc: 'Casinhas no alto e queda longa. Sempre venta; o pássaro do ninho leva quem chega perto.',
  theme: 'tree',
  weather: 'vendaval',
  base: TREE.ground,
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
    [30, 56, 82, 108],
    [482, 456, 430, 404],
  ],
  aa: [20, 492],
  tanks: [],
  hide: null,
  props: [],
  flags: [24, 488],
  gadgets: [{ kind: 'nest', x: 256, y: TREE.top - 1 }],
};

/** Garagem do pai: oleo, ima gigante e latas de tinta. */
const garagem: MapDef = {
  nome: 'Garagem do pai',
  desc: 'O óleo escorrega, o ímã gigante puxa tanque e capacetes, e a lata de tinta explode colorida.',
  theme: 'garage',
  base: 176,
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
    [18, 44, 72, 96],
    [494, 468, 444, 396],
  ],
  aa: [30, 482],
  tanks: [{ x: 210, broken: true }],
  hide: 256,
  props: [
    { type: 'barrel', x: 196 },
    { type: 'barrel', x: 316 },
  ],
  flags: [8, 504],
  gadgets: [{ kind: 'magnet', x: 256, y: 40, on: true }],
};

export type MapId =
  | 'quintal'
  | 'areia'
  | 'cozinha'
  | 'quarto'
  | 'boss1'
  | 'porta'
  | 'mesa'
  | 'banheira'
  | 'jardim'
  | 'trem'
  | 'festa'
  | 'escrivaninha'
  | 'sotao'
  | 'arvore'
  | 'garagem';

export const MAPS: Readonly<Record<MapId, MapDef>> = {
  quintal,
  areia: caixaDeAreia,
  cozinha,
  quarto,
  boss1,
  porta,
  mesa,
  banheira,
  jardim,
  trem,
  festa,
  escrivaninha,
  sotao,
  arvore,
  garagem,
};

/** Mapas disponiveis na batalha rapida. */
export const SKIRMISH_MAPS: readonly MapId[] = [
  'quintal',
  'areia',
  'cozinha',
  'quarto',
  'porta',
  'mesa',
  'banheira',
  'jardim',
  'trem',
  'festa',
  'escrivaninha',
  'sotao',
  'arvore',
  'garagem',
];

/** Objetos de cenario. Especificacao secao 7. */
export const PROPS: Readonly<
  Record<PropType, { readonly w: number; readonly h: number; readonly hp: number; readonly crush: number }>
> = {
  bucket: { w: 14, h: 12, hp: 999, crush: 40 },
  barrel: { w: 8, h: 10, hp: 15, crush: 20 },
  block: { w: 10, h: 9, hp: 30, crush: 22 },
  /** Cone de transito: cai com qualquer tiro. */
  cone: { w: 8, h: 12, hp: 10, crush: 6 },
  /** Castelo de areia: escudo grande que desmancha. */
  castle: { w: 18, h: 17, hp: 70, crush: 30 },
};

/** Estruturas. Especificacao secao 7. */
export const STRUCTURES = {
  aa: { hp: 45, range: 230, repair: 25, shots: 7, shotFrames: 20 },
  hide: { hp: 80, healPerTurn: 10, tipTurns: 3, lockTurns: 4 },
  tank: { hp: 150, brokenHp: 40, buriedDamageMul: 0.3, minHp: 5, repairTurns: 2, enterRange: 12 },
  /** Submarino enterrado, um em cada lado do campo. */
  sub: { hp: 90, ammo: 3, depth: 30, speed: 7, enterRange: 14 },
} as const;
