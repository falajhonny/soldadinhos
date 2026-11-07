/**
 * Mapa Porta-avioes: dois porta-avioes de brinquedo boiando na piscina, um
 * para cada time, separados pela agua.
 */

export const CARRIER = {
  /** Linha d'agua da piscina. */
  sea: 166,
  /** Topo do convoo (primeira linha solida). */
  deck: 138,
  /** Fundo do casco. */
  keel: 176,
  /** Fundo da piscina. */
  floor: 212,
  /** Casco de cada time: [popa, proa]. A proa aponta para o inimigo. */
  hulls: [
    [6, 200],
    [311, 505],
  ] as const,
  /** Torre de comando (ilha), na popa de cada porta-avioes: [x0, x1, altura]. */
  islands: [
    [18, 34, 26],
    [477, 493, 26],
  ] as const,
  /** Onde o caca fica estacionado no convoo de cada time. */
  jetX: [70, 441] as const,
  /** Quanto a corda esticada entre as proas cede no meio (px). */
  ropeSag: 7,
  /** Pecas para montar o caca. */
  jetParts: 5,
} as const;
