/**
 * Arte em pixel dos chefes, desenhada direto no canvas. Usada no jogo (MvpView)
 * e nas figurinhas do album. (X, Y) e o centro da base do chefe na tela.
 */

import type { BossId } from '../data/bosses';

/** O que a arte precisa saber do chefe. */
export interface BossLook {
  id: BossId;
  facing: 1 | -1;
  state: string;
  flash: number;
  anim: number;
  /** Robo: blindagem restante e se esta aberto. */
  armor: number;
  open: number;
  alive: boolean;
}

type Ctx = CanvasRenderingContext2D;

function rect(g: Ctx, x: number, y: number, w: number, h: number, c: string): void {
  g.fillStyle = c;
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function oval(g: Ctx, cx: number, cy: number, rx: number, ry: number, c: string): void {
  g.fillStyle = c;
  for (let dy = -ry; dy <= ry; dy++) {
    const wd = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / (ry * ry))));
    g.fillRect(Math.round(cx - wd), Math.round(cy + dy), 2 * wd + 1, 1);
  }
}

/** Desenha o chefe. `f` e o quadro, para as animacoes. */
export function drawBoss(g: Ctx, b: BossLook, X: number, Y: number, f: number): void {
  const hit = b.flash > 0 && b.flash % 4 < 2;
  g.save();
  g.translate(Math.round(X), Math.round(Y));
  g.scale(b.facing, 1);
  // sombra
  g.globalAlpha = 0.25;
  oval(g, 0, 0, 16, 2, '#000');
  g.globalAlpha = 1;
  switch (b.id) {
    case 'gato':
      cat(g, b, f, hit);
      break;
    case 'aspirador':
      vacuum(g, b, f, hit);
      break;
    case 'robo':
      robot(g, b, f, hit);
      break;
    case 'carrinho':
      car(g, b, f, hit);
      break;
    case 'irmao':
      hand(g, hit);
      break;
  }
  g.restore();
}

/* ------------------------------------------------------------------ gato */

function cat(g: Ctx, b: BossLook, f: number, hit: boolean): void {
  const OR = hit ? '#fff' : '#e8892c';
  const DK = hit ? '#ffe' : '#b8601a';
  const LT = hit ? '#fff' : '#f8c27a';
  const OL = '#4a2a10';
  const run = b.state === 'run' || !b.alive;
  const sit = b.state === 'sit' || b.state === 'idle';
  const leg = run ? Math.round(Math.sin(f * 0.6) * 3) : 0;
  // rabo
  const tw = Math.round(Math.sin(f * 0.08) * 3);
  for (let i = 0; i < 12; i++) rect(g, -17 - i * 0.6, -12 - i + (i > 6 ? tw : 0), 3, 2, i % 4 < 2 ? OR : DK);
  // patas
  for (const [x, d] of [[-11, leg], [-6, -leg], [6, leg], [11, -leg]] as const) {
    rect(g, x - 1, sit ? -5 : -7 + Math.min(0, d), 4, sit ? 5 : 7, OL);
    rect(g, x, sit ? -5 : -7 + Math.min(0, d), 2, sit ? 4 : 6, OR);
    rect(g, x - 1 + d * 0.3, -1, 4, 1, LT);
  }
  // corpo
  oval(g, -1, -11 + (sit ? 2 : 0), 15, 6, OL);
  oval(g, -1, -11 + (sit ? 2 : 0), 14, 5, OR);
  for (let x = -10; x < 8; x += 5) rect(g, x, -16 + (sit ? 2 : 0), 2, 4, DK);
  oval(g, 0, -8 + (sit ? 2 : 0), 9, 2, LT);
  // cabeca
  const hy = sit ? -16 : -15;
  oval(g, 13, hy, 7, 6, OL);
  oval(g, 13, hy, 6, 5, OR);
  // orelhas
  for (const ex of [9, 16]) {
    rect(g, ex, hy - 9, 3, 4, OL);
    rect(g, ex + 1, hy - 8, 1, 3, '#f0a0a0');
    rect(g, ex - 1, hy - 6, 5, 2, OR);
  }
  // olhos (fechados quando sentado de boa)
  if (sit && f % 200 < 100) {
    rect(g, 11, hy - 1, 3, 1, OL);
    rect(g, 16, hy - 1, 3, 1, OL);
  } else {
    rect(g, 11, hy - 2, 3, 3, '#e8f040');
    rect(g, 16, hy - 2, 3, 3, '#e8f040');
    rect(g, 12, hy - 2, 1, 3, '#111');
    rect(g, 17, hy - 2, 1, 3, '#111');
  }
  rect(g, 14, hy + 1, 2, 1, '#e06080');
  // bigodes
  g.fillStyle = '#fff';
  g.fillRect(19, hy + 1, 4, 1);
  g.fillRect(19, hy + 3, 4, 1);
  g.fillRect(6, hy + 2, 3, 1);
}

/* ------------------------------------------------------------- aspirador */

function vacuum(g: Ctx, b: BossLook, f: number, hit: boolean): void {
  const RD = hit ? '#fff' : '#d23a3a';
  const DK = hit ? '#eee' : '#8e2020';
  const OL = '#2a1010';
  const on = b.state === 'suck';
  const sh = on ? (f % 2) * 1 : 0;
  // rodas
  for (const x of [-14, 12]) {
    oval(g, x, -4, 4, 4, '#202020');
    oval(g, x, -4, 2, 2, '#808890');
  }
  // corpo
  rect(g, -20 + sh, -30, 36, 26, OL);
  rect(g, -19 + sh, -29, 34, 24, RD);
  rect(g, -19 + sh, -10, 34, 5, DK);
  rect(g, -17 + sh, -27, 4, 14, '#f07070');
  // janela do po
  rect(g, -6 + sh, -24, 14, 9, '#4a4040');
  rect(g, -5 + sh, -23, 12, 7, on ? '#a89a88' : '#7a7068');
  for (let i = 0; i < 4; i++) rect(g, -4 + ((i * 5 + f) % 11) + sh, -20 + (i % 3), 1, 1, '#d8ccb8');
  // luz
  rect(g, 10 + sh, -27, 3, 3, on && f % 20 < 10 ? '#ffec40' : '#5a5020');
  // alca
  rect(g, -12, -35, 20, 2, OL);
  rect(g, -12, -35, 2, 6, OL);
  rect(g, 6, -35, 2, 6, OL);
  // mangueira ate o bocal (x + w/2 + 16, base - 4)
  g.fillStyle = '#5a6070';
  for (let x = 16; x < 34; x++) {
    const y = -16 + Math.round(((x - 16) / 18) * 10 + Math.sin(x * 0.5) * 1.2);
    g.fillRect(x, y, 2, 3);
  }
  rect(g, 33, -8, 6, 6, '#3a3e48');
  rect(g, 37, -9, 3, 8, '#22252c');
  if (on) {
    g.globalAlpha = 0.5;
    for (let i = 0; i < 3; i++) rect(g, 42 + ((f * 3 + i * 9) % 26), -10 + i * 3, 4, 1, '#e8f0ff');
    g.globalAlpha = 1;
  }
}

/* ----------------------------------------------------------------- robo */

function robot(g: Ctx, b: BossLook, f: number, hit: boolean): void {
  const ST = hit ? '#fff' : '#9aa4b0';
  const DK = hit ? '#eee' : '#5c6470';
  const OL = '#1a1e24';
  const walk = b.state === 'walk';
  const lg = walk ? Math.round(Math.sin(f * 0.3) * 2) : 0;
  // pernas
  rect(g, -8, -12 + lg, 6, 12 - lg, OL);
  rect(g, -7, -12 + lg, 4, 11 - lg, DK);
  rect(g, 2, -12 - lg, 6, 12 + lg, OL);
  rect(g, 3, -12 - lg, 4, 11 + lg, DK);
  rect(g, -10, -2, 9, 2, OL);
  rect(g, 1, -2, 9, 2, OL);
  // tronco
  rect(g, -12, -30, 24, 19, OL);
  rect(g, -11, -29, 22, 17, ST);
  // peito: blindagem ou pilha exposta
  if (b.open > 0) {
    rect(g, -6, -27, 12, 13, '#1a1a1a');
    rect(g, -4, -26, 8, 11, '#e8c020');
    rect(g, -4, -26, 8, 3, '#c8c8c8');
    rect(g, -1, -28, 2, 2, '#c8c8c8');
    g.globalAlpha = f % 16 < 8 ? 0.9 : 0.5;
    rect(g, -3, -22, 6, 1, '#fff6a0');
    g.globalAlpha = 1;
    rect(g, -2, -19, 4, 1, '#2a2a2a');
    rect(g, -1, -20, 2, 3, '#2a2a2a');
  } else {
    const plate = b.armor > 30 ? '#5a8ad0' : '#8aa8d0';
    rect(g, -8, -27, 16, 13, OL);
    rect(g, -7, -26, 14, 11, plate);
    rect(g, -7, -26, 14, 2, '#b8d0f0');
    for (const [x, y] of [[-6, -25], [5, -25], [-6, -17], [5, -17]]) rect(g, x, y, 1, 1, OL);
  }
  // bracos (canhoes)
  rect(g, -16, -28, 4, 14, OL);
  rect(g, -15, -27, 2, 12, DK);
  rect(g, 12, -27, 9, 4, OL);
  rect(g, 13, -26, 8, 2, DK);
  rect(g, 20, -26, 2, 2, b.state === 'fire' && f % 6 < 3 ? '#ff3040' : '#601018');
  // cabeca
  rect(g, -8, -40, 16, 10, OL);
  rect(g, -7, -39, 14, 8, ST);
  rect(g, -5, -37, 12, 3, '#20242a');
  const eye = b.state === 'fire' || f % 60 < 50 ? '#ff3040' : '#601018';
  rect(g, -3, -36, 3, 1, eye);
  rect(g, 3, -36, 3, 1, eye);
  // antena
  rect(g, 0, -45, 1, 5, OL);
  rect(g, -1, -47, 3, 2, f % 30 < 15 ? '#ff3040' : '#ffd040');
}

/* -------------------------------------------------------------- carrinho */

function car(g: Ctx, b: BossLook, f: number, hit: boolean): void {
  const RD = hit ? '#fff' : '#e83030';
  const DK = hit ? '#eee' : '#a01818';
  const OL = '#200808';
  const fast = b.state === 'dash';
  const sp = fast ? f * 0.8 : f * 0.15;
  // rodas grandes
  for (const x of [-9, 9]) {
    oval(g, x, -5, 5, 5, '#141414');
    oval(g, x, -5, 2, 2, '#c0c0c0');
    const a = sp + x;
    rect(g, x + Math.round(Math.cos(a) * 3), -5 + Math.round(Math.sin(a) * 3), 1, 1, '#606060');
  }
  // carroceria
  rect(g, -14, -12, 28, 6, OL);
  rect(g, -13, -11, 26, 4, RD);
  rect(g, -6, -15, 12, 4, OL);
  rect(g, -5, -14, 10, 3, '#80c8f0');
  rect(g, -13, -8, 26, 1, DK);
  // numero e faixa
  rect(g, -2, -11, 4, 3, '#fff');
  rect(g, -1, -11, 1, 3, OL);
  // aerofolio
  rect(g, -16, -17, 6, 2, OL);
  rect(g, -14, -15, 1, 3, OL);
  // farol
  rect(g, 13, -10, 2, 2, '#fff8a0');
  // antena balancando
  const sw = Math.round(Math.sin(f * 0.2) * (fast ? 4 : 2));
  for (let i = 0; i < 10; i++) rect(g, -8 - (i * sw) / 10, -16 - i, 1, 1, '#202020');
  rect(g, -9 - sw, -27, 2, 2, '#ff3030');
  if (fast) {
    g.globalAlpha = 0.5;
    for (let i = 0; i < 3; i++) rect(g, -24 - ((f * 2 + i * 5) % 10), -10 + i * 3, 6, 1, '#fff');
    g.globalAlpha = 1;
  }
}

/* ---------------------------------------------------------------- irmao */

/** Mao pequena para a figurinha (no jogo, a arte da mao do setup). */
function hand(g: Ctx, hit: boolean): void {
  const SK = hit ? '#fff' : '#f6c9a2';
  const SH = '#dea17a';
  const OL = '#6a3e26';
  rect(g, -12, -22, 26, 16, OL);
  rect(g, -11, -21, 24, 14, SK);
  rect(g, 8, -21, 5, 14, SH);
  for (let i = 0; i < 4; i++) {
    rect(g, -11 + i * 6, -7, 5, 7, OL);
    rect(g, -10 + i * 6, -7, 3, 6, SK);
    rect(g, -10 + i * 6, -2, 3, 1, '#fde6d6');
  }
  rect(g, 13, -18, 6, 4, OL);
  rect(g, 13, -17, 5, 2, SK);
  // manga listrada
  for (let y = -40; y < -22; y++) rect(g, -10, y, 24, 1, Math.floor(y / 4) % 2 ? '#e04848' : '#f8f0e0');
}
