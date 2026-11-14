/**
 * Sprites desenhados a mao (art/sheets -> scripts/sprites.mjs -> atlas).
 *
 * O atlas tem o dobro da resolucao do jogo: o palco e desenhado em 2x
 * (SCALE), entao cada pixel do atlas cai num pixel da tela e o desenho
 * aparece com todo o detalhe. Enquanto a imagem nao carrega (ou nos testes),
 * `spritesReady()` e falso e o jogo usa o desenho antigo, feito por codigo.
 *
 * O plastico verde troca de cor por time: o atlas vem verde (time 0); o time
 * 1 e cáqui e o "sem dono" e oliva, pintados na hora em que a imagem carrega.
 */
import { FRAMES } from './spriteAtlas';

/** Pixels da tela por pixel do jogo. */
export const SCALE = 2;

/** 0 como no desenho, 1 caqui, 2 oliva (sem dono), 3 verde (pinta o que veio oliva, como o tanque). */
export type Tint = 0 | 1 | 2 | 3;

/** Rampas de cor (escuro -> claro) de cada time, iguais as do desenho antigo. */
const RAMPS: readonly (readonly string[])[] = [
  ['#10281a', '#1d4a1d', '#2a6427', '#3f8f37', '#66bd55', '#b2ec98'],
  ['#42321a', '#6a5030', '#85663a', '#b38f57', '#d9bd88', '#f6e6c0'],
  ['#26281e', '#3a3e2c', '#4f5640', '#6e765a', '#959d7c', '#c4caa8'],
];

let sheets: HTMLCanvasElement[] | null = null;

export function spritesReady(): boolean {
  return sheets !== null;
}

const hex = (h: string): [number, number, number] => {
  const n = parseInt(h.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};

/** Pinta o plastico (verde ou oliva) com a rampa de outro time, pela luz. */
export function recolor(px: Uint8ClampedArray, ramp: readonly string[]): void {
  const stops = ramp.map(hex);
  const last = stops.length - 1;
  for (let o = 0; o < px.length; o += 4) {
    const r = px[o] ?? 0;
    const g = px[o + 1] ?? 0;
    const b = px[o + 2] ?? 0;
    if (!px[o + 3] || g < r + 4 || g < b + 8) continue;
    // luz do verde: 0 (sombra) ate 1 (brilho)
    const l = Math.min(1, Math.max(0, (g - 20) / 215));
    const t = l * last;
    const i = Math.min(last - 1, Math.floor(t));
    const k = t - i;
    const a = stops[i] ?? [0, 0, 0];
    const c = stops[i + 1] ?? a;
    px[o] = a[0] + (c[0] - a[0]) * k;
    px[o + 1] = a[1] + (c[1] - a[1]) * k;
    px[o + 2] = a[2] + (c[2] - a[2]) * k;
  }
}

/** Carrega o atlas e prepara as cores dos times. Falha em silencio (fica o desenho antigo). */
export async function loadSprites(url: string): Promise<boolean> {
  try {
    const im = new Image();
    im.src = url;
    await im.decode();
    const base = document.createElement('canvas');
    base.width = im.width;
    base.height = im.height;
    const g = base.getContext('2d');
    if (!g) return false;
    g.drawImage(im, 0, 0);
    const out = [base];
    for (const ramp of [RAMPS[1], RAMPS[2], RAMPS[0]]) {
      const c = document.createElement('canvas');
      c.width = im.width;
      c.height = im.height;
      const cg = c.getContext('2d');
      if (!cg || !ramp) return false;
      const id = g.getImageData(0, 0, im.width, im.height);
      recolor(id.data, ramp);
      cg.putImageData(id, 0, 0);
      out.push(c);
    }
    sheets = out;
    return true;
  } catch {
    return false;
  }
}

/** Tamanho em pixels do jogo. */
export function spriteSize(name: string): { w: number; h: number } {
  const f = FRAMES[name];
  return f ? { w: (f[2] ?? 0) / SCALE, h: (f[3] ?? 0) / SCALE } : { w: 0, h: 0 };
}

/** Ponto de encaixe do quadro (pixels do atlas). */
export function spriteMeta(name: string): readonly number[] {
  return (FRAMES[name] ?? []).slice(4);
}

export interface DrawOpts {
  tint?: Tint;
  /** Espelha (virado para a esquerda). */
  flip?: boolean;
  /** Ponto do quadro (pixels do atlas) que cai em (x, y). Padrao: meio da base. */
  ax?: number;
  ay?: number;
  /** Giro em radianos em volta de (ax, ay). */
  rot?: number;
  /** Aumenta ou diminui o desenho em volta de (ax, ay). */
  scale?: number;
  alpha?: number;
}

/**
 * Desenha o quadro com o ponto (ax, ay) em (x, y) do jogo. `g` desenha em
 * pixels do jogo (o palco ja esta escalado em SCALE).
 */
export function drawSprite(g: CanvasRenderingContext2D, name: string, x: number, y: number, o: DrawOpts = {}): boolean {
  const f = FRAMES[name];
  const sh = sheets?.[o.tint ?? 0];
  if (!f || !sh) return false;
  const [sx = 0, sy = 0, w = 0, h = 0] = f;
  const ax = o.ax ?? w / 2;
  const ay = o.ay ?? h;
  g.save();
  g.translate(x, y);
  if (o.flip) g.scale(-1, 1);
  if (o.rot) g.rotate(o.rot);
  if (o.scale) g.scale(o.scale, o.scale);
  if (o.alpha !== undefined) g.globalAlpha *= o.alpha;
  g.drawImage(sh, sx, sy, w, h, -ax / SCALE, -ay / SCALE, w / SCALE, h / SCALE);
  g.restore();
  return true;
}

/**
 * Copia o quadro em pixels do atlas (sem a escala do palco) para outro canvas,
 * com o canto de cima em (dx, dy). Para compor desenhos maiores (rosto, braco).
 */
export function blitFrame(g: CanvasRenderingContext2D, name: string, dx: number, dy: number, o: { sx?: number; sy?: number; sw?: number; sh?: number } = {}): boolean {
  const f = FRAMES[name];
  const sh = sheets?.[0];
  if (!f || !sh) return false;
  const [x = 0, y = 0, w = 0, h = 0] = f;
  const sx = o.sx ?? 0;
  const sy = o.sy ?? 0;
  const sw = Math.min(o.sw ?? w, w - sx);
  const shh = Math.min(o.sh ?? h, h - sy);
  if (sw <= 0 || shh <= 0) return false;
  g.drawImage(sh, x + sx, y + sy, sw, shh, dx + sx, dy + sy, sw, shh);
  return true;
}

/**
 * Moldura esticada em nove partes: os cantos (b pixels do atlas) ficam do
 * tamanho do desenho e as bordas esticam ate (w x h) do jogo. Sem o miolo.
 */
export function drawNineSlice(g: CanvasRenderingContext2D, name: string, x: number, y: number, w: number, h: number, b: number): boolean {
  const f = FRAMES[name];
  const sh = sheets?.[0];
  if (!f || !sh) return false;
  const [fx = 0, fy = 0, fw = 0, fh = 0] = f;
  const e = b / SCALE;
  const cols: [number, number, number, number][] = [
    [0, b, x, e],
    [b, fw - 2 * b, x + e, w - 2 * e],
    [fw - b, b, x + w - e, e],
  ];
  const rows: [number, number, number, number][] = [
    [0, b, y, e],
    [b, fh - 2 * b, y + e, h - 2 * e],
    [fh - b, b, y + h - e, e],
  ];
  rows.forEach(([sy, shh, dy, dh], r) => {
    cols.forEach(([sx, sw, dx, dw], c) => {
      if (r === 1 && c === 1) return;
      if (sw > 0 && shh > 0 && dw > 0 && dh > 0) g.drawImage(sh, fx + sx, fy + sy, sw, shh, dx, dy, dw, dh);
    });
  });
  return true;
}

const pixCache = new Map<string, { w: number; h: number; d: Uint8ClampedArray }>();

/** Pixels crus de um quadro (texturas do chao). null se o atlas nao carregou. */
export function spritePixels(name: string): { w: number; h: number; d: Uint8ClampedArray } | null {
  const hit = pixCache.get(name);
  if (hit) return hit;
  const f = FRAMES[name];
  const sh = sheets?.[0];
  const g = sh?.getContext('2d');
  if (!f || !g) return null;
  const [x = 0, y = 0, w = 0, h = 0] = f;
  const out = { w, h, d: g.getImageData(x, y, w, h).data };
  pixCache.set(name, out);
  return out;
}
