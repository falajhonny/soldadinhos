/**
 * Soldadinhos da abertura recortados da folha de referencia
 * `public/intro/soldados.jpg` (13 poses sobre fundo magenta, 1333x800).
 * O fundo magenta vira transparente e o time caqui e pintado a partir do verde.
 */

export interface ToyColors {
  body: string;
  light: string;
  dark: string;
  label?: string;
}

/** Poses na ordem da folha. */
export type ToyPose =
  | 'rifle'
  | 'binoculars'
  | 'bazooka'
  | 'crawl'
  | 'pistol'
  | 'kneel'
  | 'aim'
  | 'mg'
  | 'charge'
  | 'grenade'
  | 'point'
  | 'radio'
  | 'compass';

/** Caixas aproximadas de cada pose na folha de 1333x800 (x, y, w, h). */
const BOXES: Record<ToyPose, readonly [number, number, number, number]> = {
  rifle: [30, 15, 200, 325],
  binoculars: [260, 15, 175, 325],
  bazooka: [460, 50, 385, 125],
  crawl: [480, 195, 330, 145],
  pistol: [858, 35, 232, 240],
  kneel: [1095, 35, 230, 240],
  aim: [835, 285, 205, 255],
  mg: [1030, 320, 300, 210],
  charge: [18, 485, 320, 300],
  grenade: [305, 480, 215, 310],
  point: [560, 480, 250, 310],
  radio: [870, 540, 180, 255],
  compass: [1110, 555, 190, 240],
};

/** Altura em pixels da folha de um soldado em pe, que vira 64 unidades. */
const STAND_PX = 300;

interface Sprite {
  green: HTMLCanvasElement;
  tan: HTMLCanvasElement;
}

let sprites: Map<ToyPose, Sprite> | null = null;
let unit = 64 / STAND_PX;

/** Recorta uma pose, apaga o magenta, apara as bordas e gera a versao caqui. */
function cut(img: HTMLImageElement, sx: number, box: readonly [number, number, number, number]): Sprite | null {
  const [bx, by, bw, bh] = box.map((v) => Math.round(v * sx)) as [number, number, number, number];
  const c = document.createElement('canvas');
  c.width = bw;
  c.height = bh;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  g.drawImage(img, bx, by, bw, bh, 0, 0, bw, bh);
  const id = g.getImageData(0, 0, bw, bh);
  const d = id.data;
  let x0 = bw;
  let y0 = bh;
  let x1 = -1;
  let y1 = -1;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] ?? 0;
    const gg = d[i + 1] ?? 0;
    const b = d[i + 2] ?? 0;
    // verde forte = soldado; magenta = fundo; borda mistura vira semitransparente
    const a = Math.max(0, Math.min(1, (gg - (r + b) / 2 + 40) / 80));
    d[i + 3] = Math.round(a * 255);
    if (a > 0) {
      // tira o reflexo roxo da borda
      d[i] = Math.min(r, gg);
      d[i + 2] = Math.min(b, gg);
    }
    if (a > 0.5) {
      const p = i / 4;
      const x = p % bw;
      const y = (p - x) / bw;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return null;
  g.putImageData(id, 0, 0);
  const tw = x1 - x0 + 1;
  const th = y1 - y0 + 1;
  const green = document.createElement('canvas');
  green.width = tw;
  green.height = th;
  green.getContext('2d')?.drawImage(c, x0, y0, tw, th, 0, 0, tw, th);

  // caqui: mesma luz e sombra, outra tinta
  const tan = document.createElement('canvas');
  tan.width = tw;
  tan.height = th;
  const tg = tan.getContext('2d');
  const gg2 = green.getContext('2d');
  if (tg && gg2) {
    const td = gg2.getImageData(0, 0, tw, th);
    const q = td.data;
    for (let i = 0; i < q.length; i += 4) {
      const v = (q[i + 1] ?? 0) / 255;
      q[i] = Math.min(255, 40 + v * 235);
      q[i + 1] = Math.min(255, 28 + v * 190);
      q[i + 2] = Math.min(255, 12 + v * 110);
    }
    tg.putImageData(td, 0, 0);
  }
  return { green, tan };
}

/** Carrega a folha; resolve false se o arquivo nao existir. */
export function loadToySoldiers(url: string): Promise<boolean> {
  if (sprites) return Promise.resolve(true);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const sx = img.naturalWidth / 1333;
      const map = new Map<ToyPose, Sprite>();
      for (const [pose, box] of Object.entries(BOXES) as [ToyPose, (typeof BOXES)[ToyPose]][]) {
        const s = cut(img, sx, box);
        if (s) map.set(pose, s);
      }
      unit = 64 / (STAND_PX * sx);
      sprites = map;
      resolve(map.size > 0);
    };
    img.onerror = () => resolve(false);
    img.src = url;
  });
}

/** Desenha o soldadinho com a base em (x, y), olhando para +x quando face = 1. */
export function drawToySoldier(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  c: ToyColors,
  face: 1 | -1,
  pose: ToyPose,
): void {
  const sp = sprites?.get(pose);
  if (!sp) return;
  const src = c.label === 'CÁQUI' ? sp.tan : sp.green;
  const w = src.width * unit * s;
  const h = src.height * unit * s;
  g.save();
  g.translate(x, y);
  g.scale(face, 1);
  g.drawImage(src, -w / 2, -h, w, h);
  g.restore();
}

