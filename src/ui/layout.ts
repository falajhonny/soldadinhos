/**
 * Decide entre o layout de celular e o de desktop.
 *
 * Celular: carcaca de Game Boy Advance, visao em retrato, controles por toque
 * embaixo da tela.
 * Desktop: a tela do jogo ocupa a janela inteira, visao 16:9, HUD por cima do
 * canvas e teclado como controle principal. Os graficos sao os mesmos nos dois.
 */

import {
  VIEW_H_DESKTOP,
  VIEW_H_LANDSCAPE,
  VIEW_H_PORTRAIT,
  VIEW_W,
  VIEW_W_DESKTOP,
} from '../data/constants';

export type LayoutMode = 'gba' | 'desktop';

export interface Layout {
  mode: LayoutMode;
  /** Resolucao interna da cena. */
  width: number;
  height: number;
}

/** Chave do localStorage onde a escolha manual do jogador fica. */
const KEY = 'soldadinhos-layout';

/**
 * Desktop quando o apontador e preciso (mouse) e a janela e larga.
 * `pointer: fine` separa mouse de dedo melhor que largura sozinha: um tablet
 * largo no toque continua merecendo os botoes na tela.
 */
function detect(): LayoutMode {
  try {
    const stored = localStorage.getItem(KEY);
    if (stored === 'gba' || stored === 'desktop') return stored;
  } catch {
    // sem localStorage: segue para a deteccao
  }
  const finePointer =
    typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches === true;
  const wide = window.innerWidth >= 820 && window.innerWidth > window.innerHeight;
  return finePointer && wide ? 'desktop' : 'gba';
}

/** Guarda a escolha do jogador, para ela sobreviver ao recarregar. */
export function setPreferred(mode: LayoutMode | null): void {
  try {
    if (mode === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, mode);
  } catch {
    // modo privado: a escolha vale so nesta sessao
  }
}

/** Layout atual, com a resolucao interna que ele pede. */
export function currentLayout(): Layout {
  const mode = detect();
  if (mode === 'desktop') {
    return { mode, width: VIEW_W_DESKTOP, height: VIEW_H_DESKTOP };
  }
  const portrait = window.innerHeight > window.innerWidth * 1.3;
  return { mode, width: VIEW_W, height: portrait ? VIEW_H_PORTRAIT : VIEW_H_LANDSCAPE };
}

/**
 * Marca o documento com o modo. O CSS do index.html faz o resto: a carcaca do
 * console some no desktop e a tela cresce para a janela inteira.
 */
export function applyLayout(root: HTMLElement, layout: Layout): void {
  root.dataset.layout = layout.mode;
  document.documentElement.dataset.layout = layout.mode;
}
