/**
 * Chefes da campanha "Operacao Casa": um por ato, cada um num comodo.
 * Todo numero de chefe mora aqui; o comportamento fica em core/boss.ts.
 */

import type { MapId } from './maps';
import type { RoleId } from './roles';

export type BossId = 'gato' | 'aspirador' | 'robo' | 'carrinho' | 'irmao';

export interface BossDef {
  readonly nome: string;
  /** Ato da campanha (1 a 5). */
  readonly ato: number;
  readonly map: MapId;
  readonly hp: number;
  /** Caixa de acerto: largura e altura, com a base no chao. */
  readonly w: number;
  readonly h: number;
  /** Onde ele comeca (x). */
  readonly x: number;
  /** Escolta caqui que joga junto com ele. */
  readonly escort: readonly RoleId[];
  /** Fala do anuncio quando a vez dele chega. */
  readonly grito: readonly string[];
  /** Frase da vitoria. */
  readonly derrota: string;
  /** Dica mostrada no briefing. */
  readonly dica: string;
}

export const BOSSES: Readonly<Record<BossId, BossDef>> = {
  gato: {
    nome: 'O Gato',
    ato: 1,
    map: 'quintal',
    hp: 260,
    w: 34,
    h: 22,
    x: 482,
    escort: ['rifle', 'grenade'],
    grito: ['MIAAAU!', 'O GATO VAI ATRAVESSAR!', 'FSSSS!'],
    derrota: 'O GATO FUGIU!',
    dica: 'O gato atravessa o quintal derrubando quem estiver no caminho. Esconda-se na lata e acerte-o até ele fugir.',
  },
  aspirador: {
    nome: 'O Aspirador de Pó',
    ato: 2,
    map: 'quarto',
    hp: 320,
    w: 40,
    h: 34,
    x: 456,
    escort: ['rifle', 'bazooka'],
    grito: ['VRUUUUUUM!', 'O ASPIRADOR LIGOU!'],
    derrota: 'O ASPIRADOR QUEIMOU!',
    dica: 'O aspirador puxa tudo para o bocal. Fique atrás de algo sólido e ele não te alcança.',
  },
  robo: {
    nome: 'O Robô de Pilha',
    ato: 3,
    map: 'cozinha',
    hp: 300,
    w: 26,
    h: 40,
    x: 440,
    escort: ['rifle', 'grenade'],
    grito: ['BIP BOP! ALVO LOCALIZADO', 'PILHA CARREGADA!'],
    derrota: 'A PILHA DO ROBÔ ACABOU!',
    dica: 'A blindagem do robô só abre com granada. Com ela aberta, a bazuca acerta em cheio.',
  },
  carrinho: {
    nome: 'O Carrinho de Controle Remoto',
    ato: 4,
    map: 'areia',
    hp: 220,
    w: 26,
    h: 14,
    x: 430,
    escort: ['sniper', 'grenade'],
    grito: ['VRUM VRUM!', 'TURBO LIGADO!'],
    derrota: 'O CARRINHO CAPOTOU!',
    dica: 'O carrinho não para quieto. Mire onde ele VAI estar, não onde ele está.',
  },
  irmao: {
    nome: 'O Irmão Mais Velho',
    ato: 5,
    map: 'mesa',
    hp: 380,
    w: 38,
    h: 22,
    x: 430,
    escort: ['rifle', 'bazooka'],
    grito: ['AGORA É MINHA VEZ!', 'DEIXA EU BRINCAR!', 'PEGUEI!'],
    derrota: 'O IRMÃO DESISTIU E FOI JANTAR!',
    dica: 'A mão pega um soldado e joga longe. Quem cair da mesa está fora. Fique longe da borda!',
  },
};

/** Ordem da campanha. */
export const BOSS_ORDER: readonly BossId[] = ['gato', 'aspirador', 'robo', 'carrinho', 'irmao'];

/** O time do chefe (e da escolta). */
export const BOSS_TEAM = 1 as const;

/** Numeros dos golpes. */
export const BOSS_HITS = {
  /** Gato: dano e empurrao de quem ele atropela. */
  catHit: 18,
  catSpeed: 2.6,
  /** Aspirador: forca de puxar (quadro), alcance e dano no bocal. */
  suck: 0.16,
  suckRange: 460,
  suckFrames: 150,
  nozzleHit: 25,
  /** Robo: blindagem, rodadas aberta e multiplicadores. */
  armor: 60,
  armorOpenTurns: 2,
  laserDmg: 14,
  laserShots: 3,
  /** Carrinho: velocidade de patrulha e de arrancada, dano do atropelo. */
  patrol: 0.55,
  dash: 4.2,
  dashFrames: 110,
  ramHit: 16,
  /** Irmao: dano do tapa na mesa quando nao ha quem pegar. */
  slam: 30,
} as const;
