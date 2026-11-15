/**
 * Caca F-35 de brinquedo e os efeitos dele (art/sheets/f35.jpg e
 * f35-efeitos.jpg). Usado no ataque aereo do radio e no porta-avioes.
 *
 * So desenho: as posicoes vem do nucleo (ou do relogio do render) e nada aqui
 * muda o jogo. Sem o atlas, cada funcao devolve false e o MvpView desenha o
 * aviao antigo.
 */

import { drawSprite, spritesReady } from './sprites';
import { FRAMES } from './spriteAtlas';

/** Poses do caca, todas de nariz para a direita. */
export type JetPose = 'level' | 'dive' | 'bay' | 'drop' | 'climb' | 'ascend' | 'hit';

/**
 * Ponta do nariz de cada pose, em pixels do atlas (medida no recorte). O caca
 * e desenhado com o centro JET_HALF pixels atras do nariz, para nao pular ao
 * trocar de pose (as poses tem largura diferente por causa da chama e do missil).
 */
const NOSE: Readonly<Record<string, readonly [number, number]>> = {
  'f35-level': [79, 17.5],
  'f35-level2': [85, 17],
  'f35-dive20': [84, 22],
  'f35-bay': [84, 22.5],
  'f35-drop': [84, 16.5],
  'f35-climb': [83, 13],
  'f35-ascend': [86, 4.5],
  'f35-hit': [82, 11.5],
};
/** Do nariz ao centro do caca, em pixels do atlas (o caca tem ~80). */
const JET_HALF = 40;
/** Do centro a saida do motor, em pixels do jogo. */
const TAIL = 15;

const FRAME_OF: Readonly<Record<JetPose, string>> = {
  level: 'f35-level',
  dive: 'f35-dive20',
  bay: 'f35-bay',
  drop: 'f35-drop',
  climb: 'f35-climb',
  ascend: 'f35-ascend',
  hit: 'f35-hit',
};

export interface JetOpts {
  /** Transparencia (caca incompleto no convoo). */
  alpha?: number;
  /** Pos-combustao separada atras do motor (0 = sem). */
  burner?: number;
}

/** Caca com o centro em (X, Y), virado para `dir`. */
export function drawF35(g: CanvasRenderingContext2D, pose: JetPose, X: number, Y: number, dir: number, frameN: number, o: JetOpts = {}): boolean {
  if (!spritesReady()) return false;
  // em voo nivelado o bocal pisca entre os dois quadros
  const name = pose === 'level' && frameN % 8 < 4 ? 'f35-level2' : FRAME_OF[pose];
  const n = NOSE[name];
  if (!n || !FRAMES[name]) return false;
  if (o.burner && pose !== 'ascend') drawBurner(g, X - dir * TAIL, Y + 1, dir, frameN, o.burner, o.alpha);
  return drawSprite(g, name, X, Y, { ax: n[0] - JET_HALF, ay: n[1], flip: dir < 0, alpha: o.alpha });
}

/** Pos-combustao: a chama separada, encostada no bocal, crescendo com `k` (0..1). */
function drawBurner(g: CanvasRenderingContext2D, X: number, Y: number, dir: number, frameN: number, k: number, alpha = 1): void {
  const name = ['fx-ab1', 'fx-ab2', 'fx-ab3'][Math.floor(frameN / 3) % 3] ?? 'fx-ab1';
  const f = FRAMES[name];
  if (!f) return;
  drawSprite(g, name, X, Y, { ax: f[2] ?? 0, ay: (f[3] ?? 0) / 2, flip: dir < 0, scale: 0.5 + 0.5 * Math.min(1, k), alpha });
}

/** Rastro de condensacao atras do caca, esticado ate `len` px do jogo. */
export function drawContrail(g: CanvasRenderingContext2D, X: number, Y: number, dir: number, len: number, alpha: number): boolean {
  const f = FRAMES['fx-contrail'];
  if (!f || !spritesReady() || len <= 0) return false;
  const w = (f[2] ?? 1) / 2;
  g.save();
  g.translate(X - dir * TAIL, Y);
  g.scale((-dir * len) / w, 1);
  drawSprite(g, 'fx-contrail', 0, 0, { ax: 0, ay: (f[3] ?? 0) / 2, alpha });
  g.restore();
  return true;
}

/** Cone de vapor (barreira do som) em volta do caca; `k` de 1 a 0 some. */
export function drawVaporCone(g: CanvasRenderingContext2D, X: number, Y: number, dir: number, k: number): boolean {
  const f = FRAMES['fx-vapor'];
  if (!f || !spritesReady() || k <= 0) return false;
  // a ponta do cone fica no nariz e o leque abre para tras, envolvendo o caca
  return drawSprite(g, 'fx-vapor', X + dir * 20, Y, { ax: f[2] ?? 0, ay: (f[3] ?? 0) / 2, flip: dir < 0, alpha: Math.min(1, k) * 0.7, scale: 1.7 + (1 - k) * 0.5 });
}

/** Flares soltos pela barriga, caindo para tras do caca. */
export function drawFlares(g: CanvasRenderingContext2D, X: number, Y: number, dir: number, frameN: number): boolean {
  if (!spritesReady()) return false;
  const name = frameN % 10 < 5 ? 'fx-flares1' : 'fx-flares2';
  // na folha os rastros saem do canto de cima e caem para a direita: espelha
  // para cair atras do caca
  return drawSprite(g, name, X - dir * 4, Y + 3, { ax: 0, ay: 0, flip: dir > 0 });
}

/** Sombra do caca no chao: a silhueta vista de cima, achatada. */
export function drawJetShadow(g: CanvasRenderingContext2D, X: number, groundY: number, dir: number, alpha: number): boolean {
  const f = FRAMES['fx-jet-shadow'];
  if (!f || !spritesReady() || alpha <= 0) return false;
  g.save();
  g.translate(X, groundY);
  g.scale(1, 0.2);
  g.rotate((dir > 0 ? 1 : -1) * (Math.PI / 2));
  drawSprite(g, 'fx-jet-shadow', 0, 0, { ax: (f[2] ?? 0) / 2, ay: (f[3] ?? 0) / 2, alpha, scale: 0.8 });
  g.restore();
  return true;
}

/**
 * Missil do caca, com a ponta em (X, Y) apontando na velocidade: os primeiros
 * quadros cai apagado, depois acende e voa com a chama piscando.
 */
export function drawJetMissile(g: CanvasRenderingContext2D, X: number, Y: number, vx: number, vy: number, age: number, frameN: number): boolean {
  if (!spritesReady()) return false;
  const name = age < 8 ? 'fx-msl-fall' : age < 16 ? 'fx-msl-ignite' : frameN % 6 < 3 ? 'fx-msl-fly1' : 'fx-msl-fly2';
  const f = FRAMES[name];
  if (!f) return false;
  return drawSprite(g, name, X, Y, { ax: f[2] ?? 0, ay: (f[3] ?? 0) / 2, rot: Math.atan2(vy, vx) });
}

/** Mira laser sobre o alvo, pulsando. Centro em (X, Y). */
export function drawLaserMark(g: CanvasRenderingContext2D, X: number, Y: number, frameN: number, alpha = 1): boolean {
  const f = FRAMES['fx-laser'];
  if (!f || !spritesReady()) return false;
  return drawSprite(g, 'fx-laser', X, Y, { ax: (f[2] ?? 0) / 2, ay: (f[3] ?? 0) / 2, scale: 0.9 + Math.sin(frameN * 0.2) * 0.06, alpha });
}

/** Placa de aviso de ataque, piscando. Base em (X, Y). */
export function drawStrikeWarning(g: CanvasRenderingContext2D, X: number, Y: number, frameN: number): boolean {
  if (!spritesReady()) return false;
  if (frameN % 20 >= 14) return true;
  return drawSprite(g, 'fx-warn', X, Y, { scale: 0.9 });
}

/** Destroco do caca explodido no convoo. Base em (X, Y). */
export function drawJetWreck(g: CanvasRenderingContext2D, X: number, Y: number, dir: number, alpha: number): boolean {
  if (!spritesReady()) return false;
  return drawSprite(g, 'fx-jet-wreck', X, Y + 2, { flip: dir < 0, alpha, scale: 0.6 });
}
