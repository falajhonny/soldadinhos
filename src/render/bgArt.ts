/**
 * Camadas de fundo da partida feitas de ilustracao (public/bg, geradas por
 * scripts/make-backgrounds.mjs). Cada tema pode ter:
 * - back:  atras do rosto do menino (muro, parede), anda a 30% da camera;
 * - front: a borda que passa na frente dele (tabua, cerca), anda a 55%.
 * As duas repetem na horizontal. Sem a imagem carregada as funcoes devolvem
 * false e o jogo desenha o fundo antigo por codigo.
 */

import { BG_LAYERS, BG_VERSION } from './bgList';

type Ctx = CanvasRenderingContext2D;

/** As imagens estao em 2x a resolucao do jogo, como o atlas. */
const K = 2;

/** Cores de baixo da borda, por tema: sombra logo abaixo e o preenchimento ate o fim da tela. */
const BELOW: Record<string, { shade: string; fill: string; edge: string }> = {
  sand: { shade: '#6e4a37', edge: '#b78d59', fill: '#e6bd70' },
};

const imgs = new Map<string, HTMLImageElement>();

/** Carrega as camadas dos temas que tem arte. Falha em silencio (fica o desenho antigo). */
export async function loadBackgrounds(base: string): Promise<void> {
  await Promise.all(
    BG_LAYERS.map(async (n) => {
      try {
        const im = new Image();
        im.src = base + 'bg/' + n + '.jpg?v=' + BG_VERSION;
        await im.decode();
        imgs.set(n, im);
      } catch {
        /* sem a camada, o tema usa o desenho antigo */
      }
    }),
  );
}

/** Desenha a imagem repetida na horizontal a partir de x0 (pixels do jogo). */
function tile(g: Ctx, im: HTMLImageElement, x0: number, y: number, VW: number): void {
  const w = im.width / K;
  const h = im.height / K;
  let x = Math.floor(x0 % w);
  if (x > 0) x -= w;
  for (; x < VW; x += w) g.drawImage(im, x, y, w, h);
}

/**
 * Camada de tras. A base dela fica escondida atras da borda da frente
 * (fy = altura da borda na tela); acima do muro aparece o ceu do jogo.
 */
export function drawBgBack(g: Ctx, theme: string, cx: number, fy: number, VW: number): boolean {
  const im = imgs.get(`${theme}-back`);
  if (!im) return false;
  tile(g, im, -cx * 0.3, Math.round(fy + 6 - im.height / K), VW);
  return true;
}

/** Borda da frente em fy e, abaixo dela, a sombra e o chao ate o fim da tela. */
export function drawBgFront(
  g: Ctx,
  theme: string,
  cx: number,
  fy: number,
  VW: number,
  VH: number,
): boolean {
  const im = imgs.get(`${theme}-front`);
  if (!im) return false;
  const h = Math.round(im.height / K);
  const b = BELOW[theme];
  if (b) {
    g.fillStyle = b.fill;
    g.fillRect(0, fy + h, VW, VH);
    g.fillStyle = b.shade;
    g.fillRect(0, fy + h - 1, VW, 4);
    g.fillStyle = b.edge;
    g.fillRect(0, fy + h + 3, VW, 2);
  }
  tile(g, im, -cx * 0.55, fy, VW);
  return true;
}
