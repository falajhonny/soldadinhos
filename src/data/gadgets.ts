/**
 * Numeros dos objetos vivos das telas novas e dos modos novos.
 * A regra mora em core/gadgets.ts e core/modes.ts.
 */

/** Banheira: o ralo e a torneira mexem na agua a cada vez. */
export const BATH = {
  /** Agua mais alta (y menor) e mais baixa da banheira. */
  high: 124,
  low: 176,
  /** Comeco da partida. */
  start: 150,
  /** Torneira aberta (ralo fechado): quanto a agua sobe por vez. */
  fill: 5,
  /** Ralo aberto: quanto a agua desce por vez. */
  drain: 9,
  /** Pato de borracha: largura e altura. */
  duckW: 18,
  duckH: 6,
  /** Quanto o vento leva o pato por vez (vento vai de -2 a 2). */
  duckDrift: 7,
} as const;

/** Mangueira do jardim: atingida, espirra e empurra. */
export const HOSE = { frames: 150, reach: 110, push: 0.22, cone: 22 } as const;

/** Trenzinho eletrico: passa a cada vez pelo trilho. */
export const TRAIN = {
  /** px por quadro. */
  speed: 2.4,
  /** Meio comprimento do trem. */
  half: 22,
  dmg: 18,
  knockX: 2,
  knockY: -2.6,
  /** Folga em y entre o pe do soldado e o trilho. */
  reachY: 8,
} as const;

/** Vela do bolo: chama no alto, queima quem encosta. */
export const CANDLE = { h: 14, burn: 2 } as const;

/** Balao: quem encosta no barbante sobe flutuando ate estourar. */
export const BALLOON = { lift: -0.55, frames: 170, height: 46, grab: 6 } as const;

/** Grampeador: atingido, dispara grampos para a frente. */
export const STAPLER = { shots: 3, reach: 150, dmg: 12, band: 9 } as const;

/** Caixa-surpresa: quem chega perto ou acerta, ela pula e empurra todo mundo. */
export const JACK = { trigger: 12, r: 30, dmg: 10, push: 2.4 } as const;

/** Lanterna do sotao: raio da luz. */
export const LAMP = { r: 58 } as const;

/** Ninho: o passaro leva quem chegar perto, uma vez por vez. */
export const NEST = { reach: 46, frames: 130, flyY: 46, scareR: 26 } as const;

/** Ima da garagem: puxa granadas no ar e tanques no comeco da vez. */
export const MAGNET = { reach: 150, pull: 0.035, tankPull: 14, unitPull: 6, unitReach: 70 } as const;

/** Cela do resgate: quem encostar primeiro solta o prisioneiro. */
export const CELL = { reach: 11, hintFrames: 9 * 60 } as const;

/** Lama: anda na metade da velocidade e gasta mais combustivel por passo. */
export const MUD_WALK = { spd: 0.5, fuel: 1.5 } as const;
/** Sabonete e oleo: ao andar, desliza mais esses px. */
export const SLIDE_PX = 14;
/** Bolo: a explosao abre o bolo com raio maior. */
export const CAKE_BOOM = 1.6;

/** Modo Conquista: pontos para vencer e raio de cada territorio. */
export const TERRITORY = { win: 12, r: 26 } as const;
/** Modo Missao secreta: metas de cada missao. */
export const MISSION = { estrago: 160, centro: 3, baixas: 2, centroR: 40 } as const;
/** Modo Forte: parede de travesseiro na frente de cada time. */
export const FORT = { gap: 18, w: 7, h: 30 } as const;
