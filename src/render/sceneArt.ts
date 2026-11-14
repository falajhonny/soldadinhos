/**
 * Arte das telas novas, desenhada direto no canvas do MvpView: fundos de cada
 * tema, objetos vivos (ralo, pato, mangueira, trem, velas, baloes, grampeador,
 * caixa-surpresa, lanterna, ninho, ima, cela), bandeirinhas da Conquista, a
 * setinha do Resgate e o escuro do sotao. So desenho: nada volta para o jogo.
 */

import { BALLOON, CANDLE, LAMP, TRAIN } from '../data/gadgets';
import { TRACK } from '../data/maps';
import type { Theme } from '../data/materials';
import type { Gadget, World } from '../core/types';
import { drawHoseSprite } from './spriteFx';

type Ctx = CanvasRenderingContext2D;
/** Fonte de pixel do MvpView (3x5), para rotulos curtos. */
export type WordFn = (str: string, x: number, y: number, col: string) => void;

/** Temas que tem fundo desenhado aqui. */
export const NEW_THEMES: ReadonlySet<Theme> = new Set<Theme>(['bath', 'garden', 'train', 'party', 'desk', 'attic', 'tree', 'garage']);

function rect(g: Ctx, x: number, y: number, w: number, h: number, c: string): void {
  g.fillStyle = c;
  g.fillRect(Math.round(x), Math.round(y), w, h);
}

function disk(g: Ctx, cx: number, cy: number, r: number, c: string): void {
  g.fillStyle = c;
  const x0 = Math.round(cx);
  const y0 = Math.round(cy);
  for (let dy = -r; dy <= r; dy++) {
    const wd = Math.floor(Math.sqrt(r * r - dy * dy));
    g.fillRect(x0 - wd, y0 + dy, 2 * wd + 1, 1);
  }
}

/* ------------------------------------------------------------------ fundos */

/** Parede/ceu de fundo das telas novas (antes do rosto da crianca). */
export function drawSceneBack(g: Ctx, th: Theme, cx: number, cy: number, VW: number, VH: number, frame: number): void {
  const px = -cx * 0.3;
  const py = -cy * 0.3;
  const wrap = (x: number, period: number): number => ((Math.round(x) % period) + period) % period;
  switch (th) {
    case 'bath': {
      rect(g, 0, 0, VW, VH, '#dff0f6');
      g.fillStyle = '#bcd8e4';
      for (let x = wrap(px, 14) - 14; x < VW; x += 14) g.fillRect(x, 0, 1, VH);
      for (let y = wrap(py, 14) - 14; y < VH; y += 14) g.fillRect(0, y, VW, 1);
      // espelho e cortina
      const mx = Math.round(170 + px);
      const my = Math.round(20 + py);
      rect(g, mx - 3, my - 3, 56, 46, '#8aa0aa');
      rect(g, mx, my, 50, 40, '#c8e8f4');
      rect(g, mx + 6, my + 4, 3, 30, '#ffffff');
      const kx = Math.round(30 + px);
      for (let i = 0; i < 8; i++) rect(g, kx + i * 7, Math.round(10 + py), 6, 80, i % 2 ? '#f0a8c8' : '#f8d0e0');
      break;
    }
    case 'garden': {
      // casa ao longe, varal e cerca viva
      const hx = Math.round(300 + px);
      const hy = Math.round(30 + py);
      rect(g, hx, hy, 90, 60, '#d8b090');
      rect(g, hx + 14, hy + 16, 18, 18, '#8ab0d0');
      rect(g, hx + 56, hy + 16, 18, 18, '#8ab0d0');
      g.fillStyle = '#a05040';
      for (let i = 0; i < 12; i++) g.fillRect(hx - 6 + i * 4, hy - 12 + Math.abs(i - 6) * 2, 6, 12 - Math.abs(i - 6) * 2);
      rect(g, Math.round(40 + px), Math.round(40 + py), 140, 1, '#606060');
      const cols = ['#e05050', '#5080e0', '#f0d040'];
      for (let i = 0; i < 3; i++) rect(g, Math.round(60 + i * 40 + px), Math.round(41 + py), 14, 16, cols[i] ?? '#fff');
      g.fillStyle = '#3f7f3a';
      for (let x = wrap(px * 1.4, 18) - 18; x < VW; x += 18) disk(g, x + 9, Math.round(84 - cy * 0.45), 10, '#3f7f3a');
      break;
    }
    case 'train': {
      rect(g, 0, 0, VW, VH, '#f4e8c8');
      g.fillStyle = '#f0d890';
      for (let i = 0; i < 26; i++) {
        const x = wrap(i * 47 + px, VW + 20) - 10;
        const y = Math.round((i * 31) % 90 + py);
        g.fillRect(x, y - 2, 1, 5);
        g.fillRect(x - 2, y, 5, 1);
      }
      // estante com brinquedos
      const sx = Math.round(60 + px);
      const sy = Math.round(36 + py);
      rect(g, sx, sy + 24, 120, 4, '#8a5a30');
      rect(g, sx + 8, sy + 8, 12, 16, '#e04848');
      rect(g, sx + 26, sy + 12, 10, 12, '#4878e0');
      disk(g, sx + 54, sy + 16, 7, '#f0c040');
      rect(g, sx + 76, sy + 4, 8, 20, '#48a060');
      break;
    }
    case 'party': {
      rect(g, 0, 0, VW, VH, '#fff0f6');
      // varal de bandeirinhas
      const cols = ['#e04848', '#f0c040', '#4878e0', '#48b060', '#c060d0'];
      for (let row = 0; row < 2; row++) {
        const y0 = Math.round(14 + row * 26 + py);
        for (let i = 0; i < 30; i++) {
          const x = wrap(i * 12 + px * (1 + row * 0.2), 360) - 60;
          g.fillStyle = cols[(i + row) % cols.length] ?? '#fff';
          for (let k = 0; k < 8; k++) g.fillRect(x + k / 2, y0 + k, 9 - k, 1);
        }
        rect(g, 0, y0 - 1, VW, 1, '#a08080');
      }
      for (let i = 0; i < 5; i++) {
        const bx = wrap(i * 90 + 30 + px * 0.6, VW + 40) - 20;
        const by = Math.round(70 + Math.sin(frame * 0.02 + i) * 3 + py);
        disk(g, bx, by, 8, cols[i] ?? '#fff');
        rect(g, bx, by + 8, 1, 18, '#909090');
      }
      break;
    }
    case 'desk': {
      rect(g, 0, 0, VW, VH, '#e8dcc8');
      // quadro de cortica com papeis e a luminaria
      const bx = Math.round(120 + px);
      const by = Math.round(16 + py);
      rect(g, bx - 3, by - 3, 96, 66, '#8a5a30');
      rect(g, bx, by, 90, 60, '#c89860');
      const notes = ['#fff8a0', '#a0e0ff', '#ffb0c8', '#ffffff'];
      for (let i = 0; i < 4; i++) {
        rect(g, bx + 6 + i * 21, by + 8 + (i % 2) * 14, 16, 18, notes[i] ?? '#fff');
        rect(g, bx + 13 + i * 21, by + 8 + (i % 2) * 14, 2, 2, '#d03030');
      }
      const lx = Math.round(40 + px);
      rect(g, lx, Math.round(10 + py), 3, 70, '#505860');
      rect(g, lx - 12, Math.round(10 + py), 26, 8, '#3a8060');
      break;
    }
    case 'attic': {
      rect(g, 0, 0, VW, VH, '#2a2018');
      // telhado inclinado e caibros
      g.fillStyle = '#3a2c20';
      for (let x = wrap(px * 1.2, 26) - 26; x < VW + 26; x += 26) {
        for (let k = 0; k < 90; k++) g.fillRect(x + k * 0.5, k + Math.round(py), 5, 1);
      }
      rect(g, Math.round(180 + px), Math.round(30 + py), 30, 22, '#4a6890');
      rect(g, Math.round(194 + px), Math.round(30 + py), 2, 22, '#2a2018');
      break;
    }
    case 'tree': {
      // copa da arvore atras e uma casa la longe
      const cols = ['#4f9a40', '#3f8a36', '#5aaa48'];
      for (let i = 0; i < 14; i++) {
        const x = wrap(i * 37 + px * 0.8, VW + 60) - 30;
        const y = Math.round(20 + ((i * 23) % 50) + py);
        disk(g, x, y, 16 + (i % 3) * 4, cols[i % 3] ?? '#4f9a40');
      }
      break;
    }
    case 'garage': {
      rect(g, 0, 0, VW, VH, '#c8ccd0');
      // painel de ferramentas furado e a porta de enrolar
      const bx = Math.round(40 + px);
      const by = Math.round(20 + py);
      rect(g, bx, by, 110, 60, '#d8b888');
      g.fillStyle = '#a88858';
      for (let x = 4; x < 110; x += 8) for (let y = 4; y < 60; y += 8) g.fillRect(bx + x, by + y, 1, 1);
      rect(g, bx + 10, by + 10, 4, 30, '#606870');
      rect(g, bx + 6, by + 8, 12, 5, '#c03030');
      rect(g, bx + 30, by + 12, 24, 4, '#606870');
      rect(g, bx + 70, by + 10, 3, 34, '#e0a020');
      const dx = Math.round(200 + px);
      for (let y = 0; y < 90; y += 6) rect(g, dx, Math.round(10 + y + py), 120, 5, y % 12 ? '#b0b4b8' : '#a0a4a8');
      break;
    }
    default:
      break;
  }
}

/** Faixa da frente (a beirada onde a crianca apoia as maos) nas telas novas. */
export function drawSceneFront(g: Ctx, th: Theme, cx: number, cy: number, VW: number, VH: number): void {
  const fy = Math.round(92 - cy * 0.5);
  const fx = -cx * 0.55;
  const band: Record<string, [string, string, string]> = {
    bath: ['#ffffff', '#cfe6f0', '#a8c8d8'],
    garden: ['#6a4a2a', '#8a6a42', '#5a8a3a'],
    train: ['#c05040', '#e06a50', '#5a7ad0'],
    party: ['#f8f0f4', '#f0a0c0', '#ffd0e0'],
    desk: ['#7a4a24', '#a0703e', '#c49060'],
    attic: ['#1a120c', '#3a2a1c', '#2a1e14'],
    tree: ['#5a3a1c', '#7a5230', '#4f8a3a'],
    garage: ['#707478', '#9aa0a6', '#585c60'],
  };
  const [top, mid, low] = band[th] ?? ['#888', '#aaa', '#666'];
  rect(g, 0, fy - 2, VW, 6, top);
  rect(g, 0, fy + 4, VW, VH, low);
  g.fillStyle = mid;
  for (let x = Math.floor(fx % 20) - 20; x < VW; x += 20) g.fillRect(x, fy + 4, 10, VH);
}

/* ---------------------------------------------------------------- objetos */

/** Trilho do trenzinho (antes do terreno, so os dormentes aparecem). */
export function drawRails(g: Ctx, w: World, cx: number, cy: number, VW: number): void {
  if (!w.gadgets.some((k) => k.kind === 'train')) return;
  const y = TRACK.y - cy;
  for (let x = Math.floor(-cx % 8) - 8; x < VW; x += 8) rect(g, x, y - 2, 5, 2, '#6a4a2a');
  rect(g, 0, y - 3, VW, 1, '#9aa4ae');
}

/** Objetos no chao, desenhados antes dos soldados. */
export function drawGadgets(g: Ctx, w: World, cx: number, cy: number, frame: number): void {
  for (const k of w.gadgets) {
    const X = Math.round(k.x - cx);
    const Y = Math.round(k.y - cy);
    switch (k.kind) {
      case 'drain':
        // tampa presa por uma correntinha; aberta, a agua gira
        rect(g, X - 4, Y - 1, 9, 2, k.on ? '#303840' : '#a0a8b0');
        for (let i = 0; i < 10; i++) rect(g, X + 4 + i, Y - 2 - i * 3, 1, 2, '#c0c8d0');
        if (k.on && frame % 8 < 4) disk(g, X, Y - 4, 2, '#a8d8ff');
        break;
      case 'duck': {
        // olho, bico e cabeca em cima do corpo de borracha
        const top = Math.round(k.y - 4 - cy);
        disk(g, X + 5, top - 4, 4, '#f8cc28');
        rect(g, X + 6, top - 6, 1, 1, '#202020');
        rect(g, X + 9, top - 4, 3, 2, '#f07020');
        break;
      }
      case 'hose':
        if (drawHoseSprite(g, X, Y, k.dir)) {
          if (k.on) rect(g, X + k.dir * 9, Y - 3, 2, 2, '#c8ecff');
          break;
        }
        disk(g, X, Y - 4, 5, '#2f8a3a');
        disk(g, X, Y - 4, 2, '#1f5a26');
        rect(g, X + k.dir * 5, Y - 3, 4, 2, '#d0a020');
        if (k.on) rect(g, X + k.dir * 9, Y - 3, 2, 2, '#c8ecff');
        break;
      case 'switch':
        rect(g, X - 3, Y - 2, 7, 3, '#505860');
        rect(g, X + (k.on ? 1 : -2), Y - 9, 1, 7, '#909aa4');
        disk(g, X + (k.on ? 2 : -3), Y - 10, 2, k.on ? '#40c040' : '#e04040');
        break;
      case 'candle': {
        const h = CANDLE.h;
        rect(g, X - 1, Y - h, 3, h, frame % 2 ? '#80c0ff' : '#90c8ff');
        rect(g, X - 1, Y - h, 1, h, '#ffffff');
        if (k.on) {
          const f = frame % 6 < 3 ? 0 : 1;
          rect(g, X - 1, Y - h - 4 - f, 3, 3 + f, '#ff8a20');
          rect(g, X, Y - h - 3, 1, 2, '#fff2a0');
        } else if (frame % 20 < 10) rect(g, X, Y - h - 3, 1, 2, '#909090');
        break;
      }
      case 'balloon':
        if (k.used || k.on) break;
        rect(g, X, Y - BALLOON.height + 8, 1, BALLOON.height - 8, '#c0c0c0');
        drawBalloon(g, X, Math.round(Y - BALLOON.height + Math.sin(frame * 0.05 + k.x) * 1.5), k.x);
        break;
      case 'stapler':
        rect(g, X - 8, Y - 3, 17, 4, '#404850');
        rect(g, X - 8, Y - 7, 15, 4, '#d03030');
        rect(g, X - 8 + (k.dir === 1 ? 14 : 0), Y - 6, 2, 2, '#c0c8d0');
        break;
      case 'jack':
        if (!k.used) {
          rect(g, X - 6, Y - 11, 13, 12, '#c03030');
          rect(g, X - 6, Y - 11, 13, 2, '#f0c040');
          rect(g, X + 7, Y - 7, 3, 1, '#a0a0a0');
          rect(g, X + 9, Y - 8, 1, 3, '#a0a0a0');
        } else {
          rect(g, X - 6, Y - 9, 13, 10, '#c03030');
          const up = k.t > 0 ? 14 + Math.round(Math.sin(k.t * 0.6) * 3) : 12;
          for (let i = 0; i < up; i += 2) rect(g, X - 2 + (i % 4 ? 2 : 0), Y - 10 - i, 2, 1, '#c0c0c0');
          disk(g, X, Y - 13 - up, 4, '#ffffff');
          rect(g, X - 1, Y - 13 - up, 2, 2, '#e02020');
        }
        break;
      case 'lamp':
        rect(g, X - 1, Y - 12, 3, 12, '#505860');
        rect(g, X - 4, Y - 16, 9, 5, k.used ? '#404040' : '#f0d040');
        if (!k.used) rect(g, X - 3, Y - 15, 7, 1, '#fff8c0');
        break;
      case 'nest':
        rect(g, X - 9, Y - 3, 19, 4, '#7a5a30');
        for (let i = -9; i <= 9; i += 3) rect(g, X + i, Y - 4, 2, 1, '#a07a40');
        if (!k.used && !k.on) drawBird(g, X, Y - 6, frame, false);
        break;
      case 'magnet': {
        // corrente ate o teto e o ima em ferradura
        for (let y = -cy; y < Y - 10; y += 4) rect(g, X, y, 1, 3, '#808890');
        rect(g, X - 9, Y - 10, 19, 6, k.on ? '#d03030' : '#703030');
        rect(g, X - 9, Y - 4, 5, 8, k.on ? '#d03030' : '#703030');
        rect(g, X + 5, Y - 4, 5, 8, k.on ? '#d03030' : '#703030');
        rect(g, X - 9, Y + 3, 5, 2, '#d0d8e0');
        rect(g, X + 5, Y + 3, 5, 2, '#d0d8e0');
        if (k.on && frame % 12 < 6) {
          rect(g, X - 12, Y + 6, 2, 1, '#a0d0ff');
          rect(g, X + 11, Y + 6, 2, 1, '#a0d0ff');
        }
        break;
      }
      case 'cell':
        drawCell(g, X, Y, k, frame);
        break;
      default:
        break;
    }
  }
}

function drawBalloon(g: Ctx, X: number, Y: number, seed: number): void {
  const c = ['#e04848', '#4878e0', '#f0c040', '#48b060'][Math.abs(Math.round(seed)) % 4] ?? '#e04848';
  disk(g, X, Y, 6, c);
  rect(g, X - 2, Y - 4, 2, 2, '#ffffff');
  rect(g, X - 1, Y + 6, 3, 2, c);
}

function drawBird(g: Ctx, X: number, Y: number, frame: number, flying: boolean): void {
  rect(g, X - 4, Y - 3, 9, 5, '#405060');
  rect(g, X + 4, Y - 2, 3, 1, '#f0a020');
  rect(g, X + 2, Y - 3, 1, 1, '#ffffff');
  const flap = flying ? (frame % 10 < 5 ? -4 : 2) : 0;
  rect(g, X - 2, Y - 3 + flap, 5, 2, '#2a3a48');
}

/** Cela do resgate: grade, cadeado e o prisioneiro balancando o braco. */
function drawCell(g: Ctx, X: number, Y: number, k: Gadget, frame: number): void {
  if (k.used) {
    // grade aberta, tombada
    rect(g, X - 10, Y - 1, 20, 2, '#707880');
    for (let i = 0; i < 5; i++) rect(g, X - 9 + i * 4, Y - 3, 1, 2, '#a0a8b0');
    return;
  }
  // prisioneiro (soldadinho cinza) com o braco acenando
  rect(g, X - 2, Y - 13, 5, 9, '#7a8a6a');
  rect(g, X - 2, Y - 4, 2, 4, '#5a6a4a');
  rect(g, X + 1, Y - 4, 2, 4, '#5a6a4a');
  disk(g, X, Y - 15, 2, '#8a9a7a');
  rect(g, X - 3, Y - 18, 7, 2, '#5a6a4a');
  rect(g, X + 3, Y - 12 - (frame % 30 < 15 ? 4 : 0), 2, 5, '#8a9a7a');
  // grade
  rect(g, X - 10, Y - 22, 21, 2, '#505860');
  rect(g, X - 10, Y, 21, 1, '#505860');
  for (let i = 0; i < 6; i++) rect(g, X - 10 + i * 4, Y - 21, 1, 21, '#b0b8c0');
  rect(g, X + 9, Y - 12, 4, 4, '#e0b020');
}

/** Coisas que passam por cima dos soldados: trem, balao carregando, passaro voando. */
export function drawGadgetsTop(g: Ctx, w: World, cx: number, cy: number, frame: number): void {
  for (const k of w.gadgets) {
    if (k.kind === 'train' && k.on) drawTrain(g, Math.round(k.x - cx), Math.round(k.ty - cy), k.dir, frame);
    else if (k.kind === 'balloon' && k.on) {
      const X = Math.round(k.px - cx);
      const Y = Math.round(k.py - cy);
      rect(g, X, Y - 2, 1, 10, '#c0c0c0');
      drawBalloon(g, X, Y - 8, k.x);
    } else if (k.kind === 'nest' && k.on) drawBird(g, Math.round(k.px - cx), Math.round(k.py - cy), frame, true);
  }
}

function drawTrain(g: Ctx, X: number, Y: number, dir: 1 | -1, frame: number): void {
  const half = TRAIN.half;
  // dois vagoes e a locomotiva na frente
  for (let i = 0; i < 2; i++) {
    const vx = X - dir * (half - 6 + i * 16);
    rect(g, vx - 7, Y - 12, 14, 9, i ? '#3a70c0' : '#e0a020');
    rect(g, vx - 7, Y - 12, 14, 2, '#ffffff');
  }
  const lx = X + dir * 8;
  rect(g, lx - 10, Y - 16, 20, 13, '#d03030');
  rect(g, lx - dir * 9 - 2, Y - 22, 7, 8, '#303030');
  rect(g, lx + dir * 5 - 2, Y - 21, 4, 6, '#303030');
  rect(g, lx + dir * 10 - 1, Y - 8, 3, 3, frame % 10 < 5 ? '#fff6a0' : '#ffd040');
  for (let i = -2; i <= 2; i++) disk(g, X + i * 10, Y - 2, 2, '#202020');
}

/* ------------------------------------------------------------ modos */

/** Bandeirinhas da Conquista e a setinha do Resgate. */
export function drawModeMarks(g: Ctx, w: World, cx: number, cy: number, frame: number, VW: number, VH: number, word: WordFn): void {
  for (const z of w.zones) {
    const X = Math.round(z.x - cx);
    let top = 0;
    for (let y = 0; y < 224; y++) {
      if (w.terrain[y * 512 + Math.round(z.x)]) {
        top = y;
        break;
      }
    }
    const Y = top - cy;
    const col = z.owner === 0 ? '#3fae3f' : z.owner === 1 ? '#c8a040' : '#e8e8e8';
    rect(g, X, Y - 20, 1, 20, '#5a4a3a');
    const wave = frame % 30 < 15 ? 0 : 1;
    rect(g, X + 1, Y - 20 + wave, 8, 5, col);
    rect(g, X - 26, Y + 1, 53, 1, 'rgba(255,255,255,0.35)');
  }
  const h = w.hint;
  if (!h || h.t <= 0) return;
  const blink = h.t > 60 || frame % 10 < 6;
  if (!blink) return;
  const X = Math.round(h.x - cx);
  const Y = Math.round(h.y - cy - 6 + Math.sin(frame * 0.2) * 3);
  if (X >= 4 && X <= VW - 4 && Y >= 4 && Y <= VH - 4) {
    // setinha quicando em cima da cela
    g.fillStyle = '#ffe040';
    for (let i = 0; i < 6; i++) g.fillRect(X - 5 + i, Y - 6 + i, 11 - i * 2, 1);
    rect(g, X - 2, Y - 14, 5, 8, '#ffe040');
    word('RESGATE', X - 13, Y - 22, '#ffe040');
  } else {
    // fora da tela: seta na borda apontando para a cela
    const ex = Math.max(8, Math.min(VW - 8, X));
    const ey = Math.max(14, Math.min(VH - 10, Y));
    const left = X < 4;
    const right = X > VW - 4;
    g.fillStyle = '#ffe040';
    for (let i = 0; i < 6; i++) {
      if (left) g.fillRect(ex - 5 + i, ey - i, 1, 2 * i + 1);
      else if (right) g.fillRect(ex + 5 - i, ey - i, 1, 2 * i + 1);
      else g.fillRect(ex - i, ey + (Y > VH ? 5 - i : -5 + i), 2 * i + 1, 1);
    }
    word('CELA', Math.max(2, Math.min(VW - 20, ex - 8)), ey + 8, '#ffe040');
  }
}

/* ------------------------------------------------------------ escuro do sotao */

let fog: HTMLCanvasElement | null = null;

/**
 * Sotao escuro: tudo preto menos a luz em volta dos soldados do time que esta
 * vendo (o seu contra a CPU; o da vez em dois jogadores), das lanternas e das
 * explosoes.
 */
export function drawDark(g: Ctx, w: World, cx: number, cy: number, VW: number, VH: number, viewer: number): void {
  if (w.theme !== 'attic') return;
  fog ??= document.createElement('canvas');
  if (fog.width !== VW || fog.height !== VH) {
    fog.width = VW;
    fog.height = VH;
  }
  const f = fog.getContext('2d');
  if (!f) return;
  f.globalCompositeOperation = 'source-over';
  f.clearRect(0, 0, VW, VH);
  f.fillStyle = 'rgba(6,4,14,0.93)';
  f.fillRect(0, 0, VW, VH);
  f.globalCompositeOperation = 'destination-out';
  const hole = (x: number, y: number, r: number): void => {
    const gr = f.createRadialGradient(x - cx, y - cy, r * 0.35, x - cx, y - cy, r);
    gr.addColorStop(0, 'rgba(0,0,0,1)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    f.fillStyle = gr;
    f.fillRect(x - cx - r, y - cy - r, r * 2, r * 2);
  };
  for (const u of w.units) if (u.alive && u.team === viewer) hole(u.x, u.y - 8, 44);
  for (const k of w.gadgets) if (k.kind === 'lamp' && !k.used) hole(k.x, k.y - 14, LAMP.r);
  for (const b of w.fx.booms) hole(b.x, b.y, b.r * 3);
  for (const p of w.projs) hole(p.x, p.y, 14);
  for (const fl of w.fires) hole(fl.x, fl.y, 20);
  g.drawImage(fog, 0, 0);
}
