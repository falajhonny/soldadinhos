/**
 * Itens que o aviao de suprimentos larga numa caixa: a mochila a jato e a pa.
 * Os numeros moram aqui; a regra fica em core/world.ts (stepFlight, stepDig).
 */

import { BOOMS } from './booms';

/** Mochila a jato: voa ate a metade do mapa por 7 s, mirando e atirando do alto. */
export const JETPACK = {
  /** Quadros de voo (7 s a 60 Hz). */
  fuel: 7 * 60,
  /** Empuxo por quadro segurando B (a gravidade e 0,12). */
  thrust: 0.24,
  /** Subida maxima (px/quadro). */
  maxUp: -1.5,
  /** Aceleracao lateral por quadro com ◀▶. */
  accel: 0.07,
  /** Velocidade lateral maxima (px/quadro). */
  maxVx: 1.3,
  /** Quanto o vento empurra por quadro (vento vai de -2 a 2). */
  wind: 0.015,
  /** Teto do voo (y minimo da cabeca), abaixo da barra do topo da tela. */
  ceiling: 30,
  /** Folga ate a metade do mapa: ninguem voa para o lado inimigo. */
  midGap: 6,
  /** Voando por cima de um tanque livre ate essa altura, pousa nele. */
  enterDy: 50,
} as const;

/** Pa: cada caixa da 3 cavadas; cada cavada abre um buraco do tamanho da granada. */
export const SHOVEL = {
  /** Cavadas por caixa. */
  charges: 3,
  /** Raio do buraco: o mesmo da cratera da granada. */
  r: BOOMS.grenade.r,
  /** Quadros cavando antes do buraco abrir. */
  frames: 36,
  /** Distancia do centro do buraco a frente do soldado. */
  ahead: 10,
} as const;

/** Codigos do menu da mochila no FrameInput.call (o caca e 99). */
export const JETPACK_CALL = 97;
export const SHOVEL_CALL = 98;
