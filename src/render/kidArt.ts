/**
 * Rosto da crianca e maos desenhados a mao (folhas crianca-rosto, crianca-expressoes
 * e maos, em art/sheets).
 *
 * Rosto: o rosto base vem sem olhos nem boca; cada humor monta o par de olhos e
 * a boca por cima, num canvas guardado por combinacao. A cor puxa para o ceu
 * (como o desenho antigo), porque a crianca esta longe, atras da cerca.
 *
 * Maos: a manga do desenho termina na borda do quadro, curta demais para a mao
 * descer do alto da tela. Cada mao ganha uma manga listrada feita por codigo:
 * parte do punho na direcao do braco do desenho e, depois de um antebraco curto,
 * dobra o cotovelo e sobe reta ate fora da tela. A manga do desenho alem do
 * punho e apagada, entao nao ha emenda entre as duas.
 *
 * Tudo em pixels do atlas (2x o jogo). Sem o atlas, as funcoes devolvem false e
 * o MvpView usa o desenho antigo.
 */
import { SCALE, blitFrame, spriteSize, spritesReady } from './sprites';

/* ------------------------------------------------------------------ rosto */

export type KidMood = 'idle' | 'happy' | 'wow' | 'tense' | 'sad';

export interface KidLook {
  mood: KidMood;
  blink: boolean;
  /** Para onde os olhos seguem o tiro (-4 a 4). */
  lx: number;
  /** Gargalhada (fim de partida). */
  laugh: boolean;
  /** Lingua de fora (provocando). */
  tongue: boolean;
  /** Assobiando (marcha da arrumacao). */
  blow: boolean;
}

/** Centro das orbitas e da boca no quadro kid-face (200 x 146). */
const EYE_L = { x: 58, y: 87 };
const EYE_R = { x: 142, y: 87 };
const MOUTH = { x: 100, y: 132 };
/** Centro do olho dentro de cada metade da celula (56 x 61). */
const EYE_IN_L = { x: 24, y: 33 };
const EYE_IN_R = { x: 31, y: 33 };
/** Altura da linha da boca dentro da celula (81 x 44). */
const MOUTH_IN_Y = 19;
/** Linhas da sobrancelha no olho aberto (para o piscar nao perder a sobrancelha). */
const BROW_ROWS = 17;
/** Queixo: a ultima linha do rosto se estende ate a cerca. */
const CHIN = 24;
/** A crianca esta longe, atras da cerca: puxa para o azul do ceu (como na referencia). */
const SKY_TINT = 'rgba(168,212,244,0.42)';

/**
 * Olhar de lado. Na folha, as celulas "olhando para o lado" tem os olhos
 * divergentes: a metade esquerda olha para a esquerda e a direita para a
 * direita, nas duas celulas (a crianca ficava vesga). Entao cada olho vem da
 * metade com a pupila do lado certo: [celula, metade] para o olho esquerdo e
 * para o direito. Espelhar nao serve: espelhar inverte o olhar.
 */
type Half = 'l' | 'r';
const GAZE: Readonly<Record<string, Readonly<Record<Half, readonly [string, Half]>>>> = {
  left: { l: ['left', 'l'], r: ['right', 'l'] },
  right: { l: ['left', 'r'], r: ['right', 'r'] },
};

const faceCache = new Map<string, HTMLCanvasElement>();

function eyesFor(k: KidLook): string {
  if (k.blink) return 'closed';
  switch (k.mood) {
    case 'happy':
      return k.laugh ? 'squeeze' : 'happy';
    case 'wow':
      return 'wide';
    case 'tense':
      return 'angry';
    case 'sad':
      return 'closed';
    default:
      return k.lx < -1.5 ? 'left' : k.lx > 1.5 ? 'right' : 'look';
  }
}

function mouthFor(k: KidLook): string {
  switch (k.mood) {
    case 'happy':
      return k.laugh ? 'laugh' : 'grin';
    case 'wow':
      return 'o';
    case 'tense':
      return 'teeth';
    case 'sad':
      return 'frown';
    default:
      return k.blow ? 'blow' : k.tongue ? 'tongue' : 'smile';
  }
}

function buildFace(eyes: string, mouth: string): HTMLCanvasElement | null {
  const face = spriteSize('kid-face');
  const w = Math.round(face.w * SCALE);
  const h = Math.round(face.h * SCALE);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h + CHIN;
  const g = c.getContext('2d');
  if (!g) return null;
  if (!blitFrame(g, 'kid-face', 0, 0)) return null;
  // queixo e gola ate a cerca: estica a ultima linha
  g.drawImage(c, 0, h - 1, w, 1, 0, h, w, CHIN);
  for (const [side, at, inn] of [
    ['l', EYE_L, EYE_IN_L],
    ['r', EYE_R, EYE_IN_R],
  ] as const) {
    const x = at.x - inn.x;
    const y = at.y - inn.y;
    // olho fechado nao tem sobrancelha: pega a do olho aberto
    if (eyes === 'closed') blitFrame(g, `kid-eye-look-${side}`, x, y, { sh: BROW_ROWS });
    const gaze = GAZE[eyes];
    if (!gaze) {
      blitFrame(g, `kid-eye-${eyes}-${side}`, x, y);
      continue;
    }
    // olhar de lado: cada olho vem da metade da folha com a pupila do lado certo
    const [cell, half] = gaze[side];
    const inn2 = half === 'l' ? EYE_IN_L : EYE_IN_R;
    blitFrame(g, `kid-eye-${cell}-${half}`, at.x - inn2.x, at.y - inn2.y);
  }
  const m = spriteSize(`kid-mouth-${mouth}`);
  // o biquinho do assobio esta mais alto na celula que as outras bocas
  const drop = mouth === 'blow' ? 7 : 0;
  blitFrame(g, `kid-mouth-${mouth}`, Math.round(MOUTH.x - (m.w * SCALE) / 2), MOUTH.y - MOUTH_IN_Y + drop);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = SKY_TINT;
  g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'source-over';
  return c;
}

/**
 * Desenha o rosto com o meio dos olhos em (x, eyeY), em pixels do jogo.
 * Devolve false sem o atlas.
 */
export function drawKidFaceArt(ctx: CanvasRenderingContext2D, x: number, eyeY: number, look: KidLook): boolean {
  if (!spritesReady()) return false;
  const key = `${eyesFor(look)}|${mouthFor(look)}`;
  let c = faceCache.get(key);
  if (!c) {
    const [eyes = 'look', mouth = 'smile'] = key.split('|');
    const built = buildFace(eyes, mouth);
    if (!built) return false;
    c = built;
    faceCache.set(key, c);
  }
  const ox = Math.round(x - (EYE_L.x + EYE_R.x) / 2 / SCALE);
  const oy = Math.round(eyeY - EYE_L.y / SCALE);
  ctx.drawImage(c, ox, oy, c.width / SCALE, c.height / SCALE);
  return true;
}

/* ------------------------------------------------------------------- maos */

export type HandKind = 'grab' | 'open' | 'hose' | 'thumb';

interface HandGeo {
  /** Ponto que cai em (x, y) do jogo: pinca, palma, bico do esguicho, punho fechado. */
  anchor: { x: number; y: number };
  /** Meio do punho (onde a pele entra na manga). */
  cuff: { x: number; y: number };
  /** Direcao do braco, do punho para o ombro. */
  axis: { x: number; y: number };
  /** Meia largura da manga. */
  hw: number;
  /** Antebraco antes do cotovelo; depois a manga sobe reta. */
  fore: number;
}

/** Medidas em pixels do atlas, nos quadros 112 x 112 de art/sheets/maos.jpg. */
const HANDS: Readonly<Record<HandKind, HandGeo>> = {
  grab: { anchor: { x: 50, y: 57 }, cuff: { x: 81.5, y: 14.5 }, axis: { x: 0.6, y: -0.8 }, hw: 24, fore: 56 },
  open: { anchor: { x: 50, y: 62 }, cuff: { x: 78, y: 16 }, axis: { x: 0.54, y: -0.84 }, hw: 25, fore: 56 },
  hose: { anchor: { x: 38, y: 95 }, cuff: { x: 81, y: 14 }, axis: { x: 0.61, y: -0.79 }, hw: 24, fore: 56 },
  thumb: { anchor: { x: 63, y: 70 }, cuff: { x: 24, y: 43 }, axis: { x: -0.15, y: -0.99 }, hw: 24, fore: 0 },
};

/** Ponta de baixo da mangueira no quadro hand-hose (x de/ate, y). */
const HOSE_END = { x0: 84, x1: 97, y: 100 };
/** Quanto a manga sobe depois do cotovelo (passa do alto da tela em qualquer posicao). */
const UPPER = 1000;

const SLEEVE = {
  red: [210, 52, 46],
  redS: [160, 34, 32],
  white: [244, 239, 230],
  whiteS: [206, 198, 188],
  line: [59, 26, 18],
} as const;

interface HandCanvas {
  c: HTMLCanvasElement;
  /** Onde fica o canto do quadro dentro do canvas. */
  ox: number;
  oy: number;
}

const handCache = new Map<HandKind, HandCanvas>();

function buildHand(kind: HandKind): HandCanvas | null {
  const geo = HANDS[kind];
  const name = `hand-${kind}`;
  const sz = spriteSize(name);
  const fw = Math.round(sz.w * SCALE);
  const fh = Math.round(sz.h * SCALE);
  const p0 = geo.cuff;
  const p1 = { x: p0.x + geo.axis.x * geo.fore, y: p0.y + geo.axis.y * geo.fore };
  const p2 = { x: p1.x, y: p1.y - UPPER };
  const pad = geo.hw + 3;
  const minX = Math.floor(Math.min(0, p0.x, p1.x) - pad);
  const maxX = Math.ceil(Math.max(fw, p0.x, p1.x) + pad);
  const minY = Math.floor(Math.min(0, p2.y) - 2);
  const c = document.createElement('canvas');
  c.width = maxX - minX;
  c.height = fh - minY;
  const g = c.getContext('2d');
  if (!g) return null;
  const ox = -minX;
  const oy = -minY;
  if (!blitFrame(g, name, ox, oy)) return null;

  const img = g.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  const segs = [
    [p0, p1],
    [p1, p2],
  ] as const;
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      const px = x - ox + 0.5;
      const py = y - oy + 0.5;
      const o = (y * c.width + x) * 4;
      // apaga a manga do desenho alem do punho (a de codigo cobre)
      const u0 = (px - p0.x) * geo.axis.x + (py - p0.y) * geo.axis.y;
      const v0 = -(px - p0.x) * geo.axis.y + (py - p0.y) * geo.axis.x;
      if (u0 > 1 && Math.abs(v0) <= geo.hw + 8) d[o + 3] = 0;
      // distancia ate o caminho da manga (antebraco + braco), com o comprimento percorrido
      let best = Infinity;
      let s = 0;
      let side = 0;
      let start = 0;
      let first = true;
      for (const [a, b] of segs) {
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy);
        if (len < 0.01) continue;
        let t = ((px - a.x) * dx + (py - a.y) * dy) / (len * len);
        const raw = t;
        t = Math.max(0, Math.min(1, t));
        const qx = a.x + dx * t;
        const qy = a.y + dy * t;
        const dist = Math.hypot(px - qx, py - qy);
        // antes do punho nao ha manga
        const before = first && raw < -1 / len;
        first = false;
        if (before) {
          start += len;
          continue;
        }
        if (dist < best) {
          best = dist;
          s = start + t * len;
          side = (px - qx) * (-dy / len) + (py - qy) * (dx / len);
        }
        start += len;
      }
      if (best > geo.hw) continue;
      let col: readonly number[];
      if (best > geo.hw - 1.6 || s < 1.6) col = SLEEVE.line;
      else {
        const k = (s - 1.6) % 9;
        const shade = side > geo.hw * 0.45;
        col = k < 6 ? (shade ? SLEEVE.redS : SLEEVE.red) : shade ? SLEEVE.whiteS : SLEEVE.white;
      }
      d[o] = col[0] ?? 0;
      d[o + 1] = col[1] ?? 0;
      d[o + 2] = col[2] ?? 0;
      d[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return { c, ox, oy };
}

export interface HandOpts {
  /** Espelha (braco vindo da esquerda). */
  flip?: boolean;
  /** Esguicho: a mangueira desce ate este y do jogo. */
  hoseTo?: number;
}

/** Desenha a mao com o ponto de encaixe em (x, y) do jogo. False sem o atlas. */
export function drawHandArt(ctx: CanvasRenderingContext2D, kind: HandKind, x: number, y: number, o: HandOpts = {}): boolean {
  if (!spritesReady()) return false;
  let h = handCache.get(kind);
  if (!h) {
    const built = buildHand(kind);
    if (!built) return false;
    h = built;
    handCache.set(kind, h);
  }
  const geo = HANDS[kind];
  const ax = (h.ox + geo.anchor.x) / SCALE;
  const ay = (h.oy + geo.anchor.y) / SCALE;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  if (o.flip) ctx.scale(-1, 1);
  if (kind === 'hose' && o.hoseTo !== undefined) {
    // a mangueira continua ate o chao
    const hx = (HOSE_END.x0 - geo.anchor.x) / SCALE;
    const hw = (HOSE_END.x1 - HOSE_END.x0) / SCALE;
    const top = (HOSE_END.y - 2 - geo.anchor.y) / SCALE;
    const len = Math.max(0, o.hoseTo - Math.round(y) - top);
    ctx.fillStyle = '#123018';
    ctx.fillRect(hx - 0.5, top, hw + 1, len);
    ctx.fillStyle = '#2f7a34';
    ctx.fillRect(hx, top, hw, len);
    ctx.fillStyle = '#5fae55';
    ctx.fillRect(hx + 1, top, 1, len);
  }
  ctx.drawImage(h.c, -ax, -ay, h.c.width / SCALE, h.c.height / SCALE);
  ctx.restore();
  return true;
}
