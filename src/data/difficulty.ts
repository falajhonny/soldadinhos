/**
 * Dificuldade da CPU: erro aplicado depois de escolher o melhor plano.
 * Especificacao secao 9, tabela "Dificuldade / Erro de angulo / forca / alvo".
 */

export type DifficultyId = 0 | 1 | 2;

export interface DifficultyDef {
  readonly nome: string;
  /** Erro de angulo em graus, para cada lado. */
  readonly aim: number;
  /** Erro de forca em fracao, para cada lado. */
  readonly power: number;
  /** Erro do alvo do missil em pixels. */
  readonly target: number;
}

export const DIFFICULTIES: readonly DifficultyDef[] = [
  { nome: 'Recruta', aim: 5.5, power: 0.09, target: 16 },
  { nome: 'Sargento', aim: 2, power: 0.035, target: 6 },
  { nome: 'General', aim: 0.7, power: 0.012, target: 2 },
];

/** Dificuldade padrao: Sargento. */
export const DIFFICULTY_DEFAULT: DifficultyId = 1;

/** Pesos do planejador da CPU. Especificacao secao 9. */
export const AI_WEIGHTS = {
  /** Custo de pontuacao por pixel andado. */
  movePerPx: 0.02,
  /** Abaixo disto a CPU passa a vez. */
  passThreshold: -5,
  /** Bonus por matar com explosao. */
  killBonus: 35,
  /** Bonus por matar com bala. */
  killBonusBullet: 40,
  /** Peso do dano em aliados. */
  friendlyFire: 1.7,
  /** Penalidade extra por matar um aliado. */
  friendlyKill: 80,
  /** Alvo dentro de tanque vale menos. */
  inTank: 0.6,
  /** Lanca-missil inimigo vale o dobro. */
  launcherMul: 2,
  /** Bonus fixo do lanca-missil inimigo. */
  launcherBonus: 15,
  /** General inimigo vale mais. */
  vipMul: 1.6,
  /** Antiaerea quando o time tem missil. */
  aaWithRadio: 1.1,
  /** Antiaerea quando o time nao tem missil. */
  aaWithoutRadio: 0.3,
  /** Penalidade por acertar o proprio boss. */
  bossSelf: 25,
  /** Quadros pensando antes de agir. */
  thinkFrames: 45,
  /** Giro da mira por quadro em graus. */
  aimPerFrame: 1.5,
  /** Passo entre posicoes alcancaveis. */
  ghostStep: 16,
  /** Desiste de uma posicao se cair mais que isto. */
  ghostMaxDrop: 10,
  /** Quadros simulados por plano de projetil. */
  simFrames: 700,
} as const;
