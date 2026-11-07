/**
 * Abertura da tela de titulo, desenhada em codigo no estilo da arte do jogo:
 * quintal com capim alto, folhas, mangueira e cubo ABC; cacas da 2a Guerra
 * brigando no ceu com fumaca e balas tracantes; uma caixa de papelao
 * (SERIAL NO. PS-200) cai no deck de madeira, abre e os soldadinhos de
 * plastico (recortados da folha public/intro/soldados.jpg) pulam para fora e
 * se perfilam. Toque, clique ou tecla pulam a abertura.
 */

import { drawToySoldier, loadToySoldiers, type ToyPose } from './toySoldier';

/** Espaco de desenho logico; e escalado para caber na janela. */
const DW = 400;
const DH = 300;
/** Fundo do quintal / comeco do deck de madeira. */
const FLOOR = 212;
const DURATION = 8.8;

/** Aviao da abertura: entra, cruza o quintal e solta o paraquedista. */
const PLANE = { t0: 4.5, t1: 7.0, y: 84, dropX: 200 };
/** Paraquedista: onde pousa e quanto tempo desce. */
const CHUTE = { x: 200, ey: FLOOR + 66, fall: 2.1 };

interface Team {
  body: string;
  light: string;
  dark: string;
  label: string;
  print: string;
}

const GREEN: Team = { body: '#3f8f37', light: '#7fd36b', dark: '#1d4a1a', label: 'VERDE', print: '#2f6f2a' };

interface Box {
  team: Team;
  x: number;
  w: number;
  h: number;
  /** Atraso da queda (s). */
  delay: number;
}

interface Toy {
  box: Box;
  /** Posicao dentro da janela da caixa. */
  sx: number;
  sy: number;
  /** Posicao final no chao. */
  ex: number;
  ey: number;
  /** Inicio do pulo (s). */
  t0: number;
  face: 1 | -1;
  pose: ToyPose;
}

const BOX: Box = { team: GREEN, x: 200, w: 132, h: 128, delay: 0 };

/** Soldadinhos que ficam na vitrine da caixa (pose, x, y, lado). */
const SHOWCASE: readonly (readonly [ToyPose, number, number, 1 | -1])[] = [
  ['kneel', 40, 34, 1],
  ['rifle', 92, 36, -1],
  ['crawl', 64, 66, 1],
  ['aim', 100, 68, -1],
];
const BOXES: Box[] = [BOX];

/** Pose, lugar no chao e lado para onde olha (fileira de tras primeiro). */
const LINEUP: readonly (readonly [ToyPose, number, number, 1 | -1])[] = [
  ['rifle', 32, 40, 1],
  ['binoculars', 72, 38, 1],
  ['grenade', 112, 42, 1],
  ['point', 288, 42, -1],
  ['aim', 328, 38, -1],
  ['radio', 368, 40, -1],
  ['bazooka', 62, 76, 1],
  ['kneel', 150, 74, 1],
  ['pistol', 250, 74, -1],
  ['mg', 338, 76, -1],
];

function makeToys(): Toy[] {
  return LINEUP.map(([pose, ex, ey, face], i) => ({
    box: BOX,
    // dentro da caixa: duas fileiras de cinco atras da janela
    sx: BOX.x - 44 + (i % 5) * 22,
    sy: i < 5 ? FLOOR - 30 : FLOOR + 4,
    ex,
    ey: FLOOR + ey,
    t0: 2.35 + i * 0.16,
    face,
    pose,
  }));
}

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const easeOut = (t: number): number => 1 - (1 - t) ** 3;
function bounce(t: number): number {
  const n = 7.5625;
  const d = 2.75;
  if (t < 1 / d) return n * t * t;
  if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
  return n * (t -= 2.625 / d) * t + 0.984375;
}
function backOut(t: number): number {
  const c = 1.9;
  return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2;
}

function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function star(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const rad = i % 2 ? r * 0.45 : r;
    g.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
  }
  g.closePath();
  g.fill();
}

/* ------------------------------------------------------------ quintal      */

/** Sorteio fixo (mesmo desenho em todo quadro). */
function seeded(seed: number): () => number {
  let s = seed;
  return () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
}

interface Blade {
  x: number;
  h: number;
  w: number;
  bend: number;
  c: string;
  ph: number;
}

interface Leaf {
  x: number;
  y: number;
  len: number;
  ang: number;
  wid: number;
  c: string;
}

const GRASS_C = ['#2f6b2a', '#3d8434', '#4f9a3c', '#26582a', '#5aa846'];

/** Capim alto: fileira do fundo (mais escura) e da frente. */
const BLADES: { back: Blade[]; front: Blade[] } = (() => {
  const r = seeded(7);
  const make = (n: number, hMin: number, hMax: number, dark: boolean): Blade[] =>
    Array.from({ length: n }, () => ({
      x: -60 + r() * (DW + 120),
      h: hMin + r() * (hMax - hMin),
      w: 3 + r() * 5,
      bend: (r() - 0.5) * 60,
      c: dark ? (GRASS_C[3] ?? '#26582a') : (GRASS_C[Math.floor(r() * 5)] ?? '#3d8434'),
      ph: r() * 6,
    }));
  return { back: [...make(40, 70, 170, true), ...make(14, 200, 330, true)], front: make(40, 22, 70, false) };
})();

/** Folhas grandes (tipo orelha-de-elefante) atras da caixa. */
const LEAVES: Leaf[] = [
  { x: 20, y: FLOOR - 40, len: 70, ang: -2.3, wid: 26, c: '#3e7d34' },
  { x: 70, y: FLOOR - 30, len: 60, ang: -1.2, wid: 22, c: '#4f9a3c' },
  { x: 120, y: FLOOR - 20, len: 46, ang: -2.6, wid: 18, c: '#356f2e' },
  { x: 300, y: FLOOR - 26, len: 74, ang: -0.6, wid: 28, c: '#4a9139' },
  { x: 350, y: FLOOR - 50, len: 66, ang: -1.9, wid: 24, c: '#3a7a31' },
  { x: 386, y: FLOOR - 18, len: 58, ang: -0.3, wid: 22, c: '#5aa846' },
];

function drawBlade(g: CanvasRenderingContext2D, b: Blade, base: number, t: number): void {
  const sway = Math.sin(t * 1.3 + b.ph) * 4;
  const tipX = b.x + b.bend + sway;
  const tipY = base - b.h;
  g.fillStyle = b.c;
  g.beginPath();
  g.moveTo(b.x - b.w / 2, base);
  g.quadraticCurveTo(b.x - b.w / 3 + b.bend * 0.2, base - b.h * 0.6, tipX, tipY);
  g.quadraticCurveTo(b.x + b.w / 3 + b.bend * 0.2, base - b.h * 0.6, b.x + b.w / 2, base);
  g.closePath();
  g.fill();
}

function drawLeaf(g: CanvasRenderingContext2D, l: Leaf, t: number): void {
  g.save();
  g.translate(l.x, l.y);
  g.rotate(l.ang + Math.sin(t * 0.9 + l.x) * 0.04);
  g.fillStyle = l.c;
  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(l.len * 0.3, -l.wid, l.len * 0.8, -l.wid * 0.8, l.len, 0);
  g.bezierCurveTo(l.len * 0.8, l.wid * 0.8, l.len * 0.3, l.wid, 0, 0);
  g.fill();
  // nervuras
  g.strokeStyle = 'rgba(20,50,20,.45)';
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(l.len * 0.95, 0);
  for (let k = 1; k <= 4; k++) {
    const px = (l.len * k) / 5;
    g.moveTo(px, 0);
    g.lineTo(px + l.len * 0.12, -l.wid * 0.5);
    g.moveTo(px, 0);
    g.lineTo(px + l.len * 0.12, l.wid * 0.5);
  }
  g.stroke();
  // brilho
  g.strokeStyle = 'rgba(255,255,255,.18)';
  g.beginPath();
  g.moveTo(l.len * 0.2, -l.wid * 0.45);
  g.quadraticCurveTo(l.len * 0.5, -l.wid * 0.75, l.len * 0.8, -l.wid * 0.4);
  g.stroke();
  g.restore();
}

/** Mangueira de jardim enrolada (direita) e passando no chao (esquerda). */
function drawHose(g: CanvasRenderingContext2D): void {
  g.save();
  g.lineCap = 'round';
  // rolo
  for (const [w, c] of [
    [9, '#1d3d26'],
    [6, '#2f6a3c'],
    [2, 'rgba(160,220,170,.35)'],
  ] as const) {
    g.strokeStyle = c;
    g.lineWidth = w;
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.ellipse(332 + i * 3, FLOOR - 16 - i * 2, 54 - i * 4, 16 - i, -0.08, 0, Math.PI * 2);
      g.stroke();
    }
    // trecho no chao ate o cubo
    g.beginPath();
    g.moveTo(-40, FLOOR - 4);
    g.bezierCurveTo(20, FLOOR - 16, 70, FLOOR + 4, 140, FLOOR - 6);
    g.stroke();
  }
  // engate de metal
  g.fillStyle = '#7b6a3c';
  rr(g, 48, FLOOR - 15, 16, 11, 3);
  g.fill();
  g.fillStyle = '#b9a466';
  g.fillRect(50, FLOOR - 14, 12, 3);
  g.restore();
}

/** Cubo de letras de madeira (ABC). */
function drawAbcBlock(g: CanvasRenderingContext2D): void {
  const x = 24;
  const y = FLOOR - 40;
  const s = 38;
  const d = 12;
  // topo
  g.fillStyle = '#f1dfb0';
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x + d, y - d * 0.7);
  g.lineTo(x + s + d, y - d * 0.7);
  g.lineTo(x + s, y);
  g.closePath();
  g.fill();
  // lateral
  g.fillStyle = '#c9a466';
  g.beginPath();
  g.moveTo(x + s, y);
  g.lineTo(x + s + d, y - d * 0.7);
  g.lineTo(x + s + d, y + s - d * 0.7);
  g.lineTo(x + s, y + s);
  g.closePath();
  g.fill();
  // frente
  g.fillStyle = '#e8cf95';
  g.fillRect(x, y, s, s);
  g.strokeStyle = '#2f6fb8';
  g.lineWidth = 3;
  g.strokeRect(x + 3, y + 3, s - 6, s - 6);
  g.fillStyle = '#d23a2c';
  g.font = '900 24px "Trebuchet MS", "Arial Black", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('A', x + s / 2, y + s / 2 + 1);
  // letra da lateral, em perspectiva
  g.save();
  g.transform(1, -0.7, 0, 1, x + s + 2, y + 6);
  g.fillStyle = '#3a8a3a';
  g.font = '900 14px "Trebuchet MS", sans-serif';
  g.fillText('C', 4, 14);
  g.restore();
  g.strokeStyle = 'rgba(80,50,20,.6)';
  g.lineWidth = 1;
  g.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);
}

/** Deck de madeira em perspectiva (tabuas fugindo para o fundo). */
function drawDeck(g: CanvasRenderingContext2D): void {
  const bottom = DH + 400;
  const vx = DW / 2;
  const spread = 3.4;
  const r = seeded(11);
  for (let i = -14; i < 14; i++) {
    const x0 = vx + i * 30;
    const x1 = vx + (i + 1) * 30;
    const shade = 0.85 + r() * 0.25;
    g.fillStyle = `rgb(${Math.round(176 * shade)},${Math.round(116 * shade)},${Math.round(62 * shade)})`;
    g.beginPath();
    g.moveTo(x0, FLOOR);
    g.lineTo(x1, FLOOR);
    g.lineTo(vx + (x1 - vx) * spread, bottom);
    g.lineTo(vx + (x0 - vx) * spread, bottom);
    g.closePath();
    g.fill();
    // veios
    g.strokeStyle = 'rgba(90,50,20,.25)';
    g.lineWidth = 0.8;
    for (let k = 1; k < 3; k++) {
      const a = x0 + (k * (x1 - x0)) / 3;
      g.beginPath();
      g.moveTo(a, FLOOR);
      g.lineTo(vx + (a - vx) * spread, bottom);
      g.stroke();
    }
    // no da madeira
    if (r() < 0.35) {
      const q = 0.2 + r() * 0.5;
      const mx = lerp((x0 + x1) / 2, vx + ((x0 + x1) / 2 - vx) * spread, q);
      g.fillStyle = 'rgba(80,45,18,.45)';
      g.beginPath();
      g.ellipse(mx, lerp(FLOOR, bottom, q), 3 + q * 6, 1.5 + q * 2, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  // frestas entre as tabuas
  g.strokeStyle = 'rgba(50,25,8,.7)';
  g.lineWidth = 1.2;
  for (let i = -14; i <= 14; i++) {
    const x0 = vx + i * 30;
    g.beginPath();
    g.moveTo(x0, FLOOR);
    g.lineTo(vx + (x0 - vx) * spread, bottom);
    g.stroke();
  }
  // emendas das tabuas
  g.strokeStyle = 'rgba(50,25,8,.45)';
  for (let row = 0; row < 6; row++) {
    const yy = FLOOR + 18 + row * row * 9 + row * 14;
    for (let i = -14 + (row % 2); i < 14; i += 3) {
      const q = (yy - FLOOR) / (bottom - FLOOR);
      const xa = lerp(vx + i * 30, vx + i * 30 * spread, q);
      const xb = lerp(vx + (i + 1) * 30, vx + (i + 1) * 30 * spread, q);
      g.beginPath();
      g.moveTo(xa, yy);
      g.lineTo(xb, yy);
      g.stroke();
    }
  }
  // borda escura onde o deck encontra o capim
  const sh = g.createLinearGradient(0, FLOOR, 0, FLOOR + 14);
  sh.addColorStop(0, 'rgba(30,20,8,.55)');
  sh.addColorStop(1, 'rgba(30,20,8,0)');
  g.fillStyle = sh;
  g.fillRect(-1600, FLOOR, DW + 3200, 14);
}

/** Ceu, cerca do fundo, plantas, mangueira, cubo e deck. */
function drawYard(g: CanvasRenderingContext2D, t: number): void {
  const sky = g.createLinearGradient(0, -200, 0, FLOOR);
  sky.addColorStop(0, '#8fb9e0');
  sky.addColorStop(1, '#cfe3ee');
  g.fillStyle = sky;
  g.fillRect(-1600, -2000, DW + 3200, FLOOR + 2000);
  // estrelinhas brancas no ceu
  g.fillStyle = 'rgba(255,255,255,.55)';
  for (let yy = FLOOR - 60 - 34 * 30; yy < FLOOR - 60; yy += 34) {
    for (let xx = -380 + (Math.round(yy / 34) % 2) * 22; xx < DW + 400; xx += 44) star(g, xx, yy, 2.6);
  }
  // cerca cinza ao longe
  g.fillStyle = '#9aa7b2';
  for (let x = -400; x < DW + 400; x += 26) {
    g.fillRect(x, FLOOR - 128, 22, 76);
    g.beginPath();
    g.moveTo(x, FLOOR - 128);
    g.lineTo(x + 11, FLOOR - 136);
    g.lineTo(x + 22, FLOOR - 128);
    g.fill();
  }
  g.fillStyle = '#86939e';
  g.fillRect(-400, FLOOR - 112, DW + 800, 6);
  g.fillRect(-400, FLOOR - 76, DW + 800, 6);
  // canteiro de terra
  g.fillStyle = '#5a4128';
  g.fillRect(-1600, FLOOR - 40, DW + 3200, 40);
  for (const b of BLADES.back) drawBlade(g, b, FLOOR - 4, t);
  for (const l of LEAVES) drawLeaf(g, l, t);
  drawHose(g);
  drawAbcBlock(g);
  for (const b of BLADES.front) drawBlade(g, b, FLOOR + 2, t);
  drawDeck(g);
}

/* ----------------------------------------------------------- caixa        */

/** Altura da caixa sobre o chao durante a queda. */
function boxDrop(b: Box, t: number): { y: number; wob: number; squash: number } {
  const p = clamp01((t - b.delay) / 1.0);
  const y = lerp(-b.h - 80, 0, bounce(p));
  // sacode antes de abrir
  const sh = t > 1.5 && t < 2.1 ? Math.sin((t - 1.5) * 50) * (1 - (t - 1.5) / 0.6) * 0.06 : 0;
  const land = t - b.delay - 0.36;
  const squash = land > 0 && land < 0.25 ? Math.sin((land / 0.25) * Math.PI) * 0.08 : 0;
  return { y: y, wob: sh, squash };
}

/** Codigo de barras. */
function barcode(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  g.fillStyle = '#f7f2e4';
  g.fillRect(x, y, w, h);
  g.fillStyle = '#1c1c1c';
  const r = seeded(5);
  for (let xx = x + 3; xx < x + w - 3; ) {
    const bw = r() < 0.5 ? 1 : 2;
    g.fillRect(xx, y + 2, bw, h - 7);
    xx += bw + (r() < 0.5 ? 1 : 2);
  }
  g.font = '700 4px monospace';
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.fillText('7 891234 562006', x + w / 2, y + h - 1);
}

function drawBox(g: CanvasRenderingContext2D, b: Box, t: number, toys: Toy[]): void {
  const { y: dy, wob, squash } = boxDrop(b, t);
  const bottom = FLOOR + 30 + dy;
  const top = bottom - b.h;
  const left = b.x - b.w / 2;
  const depth = 16;

  // sombra no chao
  g.save();
  g.globalAlpha = 0.3 * clamp01(1 + dy / 200);
  g.fillStyle = '#2a1608';
  g.beginPath();
  g.ellipse(b.x + 6, FLOOR + 32, b.w * 0.62, 7, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();

  g.save();
  g.translate(b.x, bottom);
  g.rotate(wob);
  g.scale(1 + squash, 1 - squash);
  g.translate(-b.x, -bottom);

  const op = easeOut(clamp01((t - 2.05) / 0.45));
  const tl = { x: left + depth, y: top - depth * 0.6 };
  const tr = { x: left + b.w + depth, y: top - depth * 0.6 };

  // aba de tras (abre para cima)
  if (op > 0) {
    g.fillStyle = '#c99a58';
    g.strokeStyle = '#7a5222';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(tl.x, tl.y);
    g.lineTo(tr.x, tr.y);
    g.lineTo(tr.x + 4, tr.y - 30 * op);
    g.lineTo(tl.x + 4, tl.y - 30 * op);
    g.closePath();
    g.fill();
    g.stroke();
  }

  // lateral (3D) com etiqueta PS-200
  g.fillStyle = '#b8884a';
  g.beginPath();
  g.moveTo(left + b.w, top);
  g.lineTo(tr.x, tr.y);
  g.lineTo(tr.x, bottom - depth * 0.6);
  g.lineTo(left + b.w, bottom);
  g.closePath();
  g.fill();
  g.save();
  g.transform(1, -0.6, 0, 1, left + b.w + 3, top + 60);
  g.fillStyle = '#f2ead6';
  g.fillRect(0, 0, 10, 26);
  g.save();
  g.translate(6, 13);
  g.rotate(-Math.PI / 2);
  g.fillStyle = '#2a2a2a';
  g.font = '800 6px "Trebuchet MS", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('PS-200', 0, 0);
  g.restore();
  g.restore();

  // topo: fechado; ao abrir, mostra o fundo escuro
  g.fillStyle = op > 0 ? '#3e2810' : '#d8ad68';
  g.strokeStyle = '#7a5222';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(left, top);
  g.lineTo(tl.x, tl.y);
  g.lineTo(tr.x, tr.y);
  g.lineTo(left + b.w, top);
  g.closePath();
  g.fill();
  g.stroke();

  // frente de papelao com ondulado
  const fg = g.createLinearGradient(left, top, left + b.w, bottom);
  fg.addColorStop(0, '#e2bd80');
  fg.addColorStop(1, '#c99b5a');
  g.fillStyle = fg;
  g.fillRect(left, top, b.w, b.h);
  g.strokeStyle = 'rgba(120,80,30,.12)';
  for (let x = left + 3; x < left + b.w; x += 4) {
    g.beginPath();
    g.moveTo(x, top);
    g.lineTo(x, bottom);
    g.stroke();
  }
  g.strokeStyle = '#7a5222';
  g.strokeRect(left + 0.5, top + 0.5, b.w - 1, b.h - 1);

  // etiqueta SERIAL NO. e codigo de barras
  g.fillStyle = '#f2ead6';
  g.fillRect(left + 7, top + 7, 46, 22);
  g.strokeStyle = '#2a2a2a';
  g.strokeRect(left + 7.5, top + 7.5, 45, 21);
  g.fillStyle = '#2a2a2a';
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  g.font = '700 5px "Trebuchet MS", sans-serif';
  g.fillText('SERIAL NO.', left + 10, top + 14);
  g.font = '900 10px "Trebuchet MS", "Arial Black", sans-serif';
  g.fillText('PS-200', left + 10, top + 26);
  barcode(g, left + b.w - 52, top + 8, 45, 17);

  // janela escura com os soldadinhos que ainda estao dentro
  const wx = left + 10;
  const wy = top + 34;
  const ww = b.w - 20;
  const wh = b.h - 52;
  g.fillStyle = '#26292a';
  rr(g, wx, wy, ww, wh, 8);
  g.fill();
  g.save();
  rr(g, wx, wy, ww, wh, 8);
  g.clip();
  // bandeja de plastico
  g.fillStyle = 'rgba(255,255,255,.05)';
  g.fillRect(wx, wy + wh - 16, ww, 16);
  // pecas que ficam na caixa, de vitrine
  for (const [pose, px, py, f] of SHOWCASE) drawToySoldier(g, left + px, wy + py, 0.3, b.team, f, pose);
  for (const toy of toys) {
    if (toy.box !== b) continue;
    const p = clamp01((t - toy.t0) / 0.75);
    if (p > 0.2) continue;
    const yy = toy.sy + dy - p * 120;
    drawToySoldier(g, toy.sx, yy, 0.36, b.team, 1, toy.pose);
  }
  // reflexo do plastico da janela
  g.fillStyle = 'rgba(255,255,255,.1)';
  g.beginPath();
  g.moveTo(wx + 12, wy);
  g.lineTo(wx + 26, wy);
  g.lineTo(wx + 4, wy + wh);
  g.lineTo(wx - 10, wy + wh);
  g.closePath();
  g.fill();
  g.restore();
  g.strokeStyle = '#5a3c16';
  g.lineWidth = 2;
  rr(g, wx, wy, ww, wh, 8);
  g.stroke();
  // letrinhas impressas em baixo
  g.fillStyle = 'rgba(60,40,15,.6)';
  for (let i = 0; i < 3; i++) g.fillRect(left + 8, bottom - 13 + i * 3, 22 - i * 5, 1);

  // abas laterais abrindo para fora
  if (op > 0) {
    g.fillStyle = '#d5a865';
    g.strokeStyle = '#7a5222';
    g.beginPath();
    g.moveTo(left, top);
    g.lineTo(tl.x, tl.y);
    g.lineTo(tl.x - 30 * op, tl.y - 16 * op);
    g.lineTo(left - 30 * op, top - 6 * op);
    g.closePath();
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(left + b.w, top);
    g.lineTo(tr.x, tr.y);
    g.lineTo(tr.x + 26 * op, tr.y - 14 * op);
    g.lineTo(left + b.w + 26 * op, top - 4 * op);
    g.closePath();
    g.fill();
    g.stroke();
  }
  g.restore();

  // escadinha encostada na janela, depois que a caixa abre
  const lad = easeOut(clamp01((t - 2.3) / 0.4));
  if (lad > 0) {
    const x0 = b.x - 6;
    const y0 = top + 34 + (b.h - 52) + dy;
    const x1 = b.x - 18;
    const y1 = lerp(y0, FLOOR + 66, lad);
    g.save();
    g.strokeStyle = '#8a5a2a';
    g.lineWidth = 3;
    g.lineCap = 'round';
    for (const off of [-8, 8]) {
      g.beginPath();
      g.moveTo(x0 + off, y0);
      g.lineTo(x1 + off * 1.3, y1);
      g.stroke();
    }
    g.lineWidth = 1.8;
    const n = 6;
    for (let i = 1; i < n; i++) {
      const q = i / n;
      if (lerp(y0, y1, q) > y1) continue;
      g.beginPath();
      g.moveTo(lerp(x0 - 8, x1 - 10.4, q), lerp(y0, y1, q));
      g.lineTo(lerp(x0 + 8, x1 + 10.4, q), lerp(y0, y1, q));
      g.stroke();
    }
    g.restore();
  }
}

/* -------------------------------------------------------- soldadinhos     */

/** Soldadinho em voo (ja fora da caixa) ou perfilado no chao. */
function drawToyOut(g: CanvasRenderingContext2D, toy: Toy, t: number): void {
  const p = clamp01((t - toy.t0) / 0.75);
  if (p <= 0.2) return;
  const q = (p - 0.2) / 0.8;
  const top = FLOOR + 30 - toy.box.h;
  const x = lerp(toy.sx, toy.ex, easeOut(q));
  const y0 = top - 6;
  const peak = top - 60;
  const yy = (1 - q) ** 2 * y0 + 2 * (1 - q) * q * peak + q * q * toy.ey;
  const s = lerp(0.36, 0.9, q);
  // sombra cresce ao chegar no chao
  g.save();
  g.globalAlpha = 0.25 * q;
  g.fillStyle = '#2a1608';
  g.beginPath();
  g.ellipse(x, toy.ey + 1, 12 * s, 3 * s, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();
  const spin = q < 1 ? Math.sin(q * Math.PI) * 0.6 * toy.face : 0;
  // pulinho de quem esta parado
  const idle = q >= 1 ? Math.abs(Math.sin((t - toy.t0) * 4 + toy.sx)) * -2 : 0;
  g.save();
  g.translate(x, yy + idle);
  g.rotate(spin);
  drawToySoldier(g, 0, 0, s, toy.box.team, toy.face, toy.pose);
  g.restore();
  // disparo de quem esta perfilado (como na arte: traçantes saindo das armas)
  if (q >= 1 && (toy.pose === 'mg' || toy.pose === 'aim' || toy.pose === 'pistol')) {
    const k = (t * 3 + toy.sx * 0.1) % 2;
    if (k < 0.25) {
      const mx = x + toy.face * 22 * s;
      const my = yy - 22 * s;
      g.fillStyle = '#ffd84a';
      star(g, mx, my, 3.5);
      g.strokeStyle = 'rgba(255,200,80,.9)';
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(mx + toy.face * 4, my);
      g.lineTo(mx + toy.face * (14 + k * 80), my - k * 4);
      g.stroke();
    }
  }
}

/* --------------------------------------------------------------- avioes   */

/** Caca da 2a Guerra de brinquedo (verde com estrela, ou caqui inimigo). */
function fighter(g: CanvasRenderingContext2D, x: number, y: number, s: number, dir: 1 | -1, tilt: number, t: number, khaki: boolean): void {
  g.save();
  g.translate(x, y);
  g.scale(s * dir, s);
  g.rotate(tilt);
  const body = khaki ? '#a08850' : '#5f7a3a';
  const dark = khaki ? '#7a6638' : '#41562c';
  // asa de tras
  g.fillStyle = dark;
  rr(g, -8, -9, 14, 5, 2);
  g.fill();
  // fuselagem
  g.fillStyle = body;
  g.beginPath();
  g.moveTo(-30, -6);
  g.quadraticCurveTo(-4, -12, 20, -6);
  g.quadraticCurveTo(26, 0, 20, 5);
  g.quadraticCurveTo(-4, 9, -30, 2);
  g.closePath();
  g.fill();
  g.fillStyle = 'rgba(255,255,255,.25)';
  g.fillRect(-24, -7, 40, 2);
  // bico vermelho
  g.fillStyle = '#c8402c';
  g.beginPath();
  g.moveTo(18, -6);
  g.quadraticCurveTo(26, 0, 18, 5);
  g.closePath();
  g.fill();
  // cauda
  g.fillStyle = dark;
  g.beginPath();
  g.moveTo(-30, -5);
  g.lineTo(-36, -16);
  g.lineTo(-25, -6);
  g.closePath();
  g.fill();
  // cabine
  g.fillStyle = '#9fd8ff';
  rr(g, 2, -11, 10, 5, 2);
  g.fill();
  // asa da frente e insignia
  g.fillStyle = khaki ? '#b49a5e' : '#6f8c44';
  rr(g, -10, 0, 20, 5, 2);
  g.fill();
  if (khaki) {
    g.fillStyle = '#d23a2c';
    g.beginPath();
    g.arc(-1, 2.5, 2.4, 0, Math.PI * 2);
    g.fill();
  } else {
    g.fillStyle = '#20406a';
    g.beginPath();
    g.arc(-1, 2.5, 3, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#ffffff';
    star(g, -1, 2.5, 2.6);
  }
  // helice
  g.fillStyle = '#2c2c2c';
  g.fillRect(24, -2, 3, 3);
  g.fillStyle = 'rgba(220,220,220,.8)';
  const ph = Math.abs(Math.sin(t * 40)) * 9 + 2;
  g.fillRect(26, -ph / 2, 2, ph);
  g.restore();
}

/** Nuvenzinha de fumaca. */
function puff(g: CanvasRenderingContext2D, x: number, y: number, r: number, a: number): void {
  g.fillStyle = `rgba(255,255,255,${a})`;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.arc(x + r * 0.7, y - r * 0.3, r * 0.75, 0, Math.PI * 2);
  g.arc(x - r * 0.6, y - r * 0.2, r * 0.6, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = `rgba(150,170,190,${a * 0.6})`;
  g.lineWidth = 0.8;
  g.beginPath();
  g.arc(x, y, r, 0.2, Math.PI - 0.2);
  g.stroke();
}

/** Rajada de balas tracantes saindo de (x, y). */
function tracers(g: CanvasRenderingContext2D, x: number, y: number, ang: number, t: number, len: number): void {
  g.save();
  g.strokeStyle = '#ffd25a';
  g.lineWidth = 1.6;
  g.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const d = ((t * 260 + i * 30) % len) + 6;
    g.beginPath();
    g.moveTo(x + Math.cos(ang) * d, y + Math.sin(ang) * d);
    g.lineTo(x + Math.cos(ang) * (d + 10), y + Math.sin(ang) * (d + 10));
    g.stroke();
  }
  // clarao na boca da arma
  g.fillStyle = 'rgba(255,220,120,.9)';
  star(g, x, y, 3 + Math.abs(Math.sin(t * 30)) * 2);
  g.restore();
}

/** Estouro de antiaerea no ceu. */
function flak(g: CanvasRenderingContext2D, x: number, y: number, age: number): void {
  if (age < 0 || age > 1.4) return;
  if (age < 0.25) {
    g.fillStyle = '#ffcf4a';
    star(g, x, y, 4 + age * 18);
    g.fillStyle = '#fff3c0';
    star(g, x, y, 2 + age * 8);
  }
  puff(g, x, y, 4 + age * 6, 0.85 * (1 - age / 1.4));
}

interface Path {
  /** Posicao no tempo t. */
  at(t: number): { x: number; y: number };
  t0: number;
  t1: number;
}

/** Caca verde perseguindo o caqui no alto do ceu (sai da direita). */
const CHASE: Path = {
  t0: 0.2,
  t1: 6.4,
  at: (t) => {
    const q = (t - 0.2) / 6.2;
    return { x: lerp(DW + 80, -120, q), y: 4 + Math.sin(q * 6) * 14 };
  },
};
/** Caca rasante a esquerda, metralhando (como na arte). */
const LOW: Path = {
  t0: 1.0,
  t1: 4.2,
  at: (t) => {
    const q = (t - 1.0) / 3.2;
    return { x: lerp(-80, DW + 80, q), y: FLOOR - 92 - Math.sin(q * 3) * 10 };
  },
};

function pathAng(p: Path, t: number): number {
  const a = p.at(t);
  const b = p.at(t + 0.02);
  return Math.atan2(b.y - a.y, b.x - a.x);
}

/** Rastro de fumaca: puffs onde o aviao passou. */
function smokeTrail(g: CanvasRenderingContext2D, p: Path, t: number, dense: boolean): void {
  const from = Math.max(p.t0, t - 1.8);
  for (let s = from; s < t; s += dense ? 0.05 : 0.09) {
    const age = t - s;
    const q = p.at(s);
    puff(g, q.x + Math.sin(s * 9) * 1.5, q.y + age * 4, 2 + age * 4, 0.75 * (1 - age / 1.8));
  }
}

/** Briga de cacas: rastros, tracantes e estouros de antiaerea. */
function drawDogfight(g: CanvasRenderingContext2D, t: number): void {
  // estouros espalhados
  for (const [x, y, t0] of [
    [300, 30, 1.6],
    [120, 60, 2.6],
    [350, 80, 3.4],
    [60, 20, 4.4],
    [240, 10, 5.2],
  ] as const) {
    flak(g, x, y, t - t0);
  }
  // caqui fugindo (atingido, soltando fumaca) e verde atras atirando
  if (t > CHASE.t0 && t < CHASE.t1 + 0.6) {
    const lead = Math.min(CHASE.t1, t + 0.55);
    smokeTrail(g, CHASE, lead, true);
    const e = CHASE.at(lead);
    fighter(g, e.x, e.y, 0.75, -1, Math.sin(t * 3) * 0.12, t, true);
  }
  if (t > CHASE.t0 && t < CHASE.t1) {
    smokeTrail(g, CHASE, t, false);
    const h = CHASE.at(t);
    const ang = pathAng(CHASE, t);
    fighter(g, h.x, h.y, 0.95, -1, -ang - Math.PI, t, false);
    if (Math.floor(t * 2.5) % 2 === 0) tracers(g, h.x - 26, h.y, ang, t, 60);
  }
  if (t > LOW.t0 && t < LOW.t1) {
    smokeTrail(g, LOW, t, false);
    const l = LOW.at(t);
    const ang = pathAng(LOW, t);
    fighter(g, l.x, l.y, 1.05, 1, ang, t, false);
    tracers(g, l.x + 30, l.y + 1, ang, t, 90);
  }
}

/** x do aviao no tempo t (cruza da esquerda para a direita). */
function planeX(t: number): number {
  return lerp(-70, DW + 70, (t - PLANE.t0) / (PLANE.t1 - PLANE.t0));
}

/** Instante em que o aviao passa sobre o ponto de soltura. */
const DROP_T = PLANE.t0 + ((PLANE.dropX + 70) / (DW + 140)) * (PLANE.t1 - PLANE.t0);

/** Caminho do aviao do paraquedista. */
const PARA_PATH: Path = { t0: PLANE.t0, t1: PLANE.t1, at: (s) => ({ x: planeX(s), y: PLANE.y + Math.sin(s * 3) * 2 }) };

/** Fumaca do aviao do paraquedista (desenhada atras da caixa). */
function drawPlaneSmoke(g: CanvasRenderingContext2D, t: number): void {
  if (t > PLANE.t0 && t < PLANE.t1 + 1.8) smokeTrail(g, PARA_PATH, Math.min(t, PLANE.t1), false);
}

/** Aviao do paraquedista. */
function drawPlane(g: CanvasRenderingContext2D, t: number): void {
  if (t < PLANE.t0 || t > PLANE.t1) return;
  const p = PARA_PATH.at(t);
  fighter(g, p.x, p.y, 1.25, 1, Math.sin(t * 2.2) * 0.04, t, false);
}

/** Paraquedista que sai do aviao, desce balancando e fica perfilado. */
function drawParatrooper(g: CanvasRenderingContext2D, t: number): void {
  if (t < DROP_T) return;
  const q = clamp01((t - DROP_T) / CHUTE.fall);
  const y0 = PLANE.y + 8;
  const y = lerp(y0, CHUTE.ey, q);
  // um pouco de deriva com o vento ate pousar
  const x = lerp(PLANE.dropX + 8, CHUTE.x, easeOut(q)) + (q < 1 ? Math.sin(t * 2.4) * 6 * (1 - q) : 0);
  const swing = q < 1 ? Math.sin(t * 2.4) * 0.18 : 0;
  // o paraquedas abre logo depois do salto e murcha no chao
  const open = clamp01((t - DROP_T) / 0.35);
  const land = clamp01((t - DROP_T - CHUTE.fall) / 0.6);
  const s = 0.9;

  // sombra no chao
  g.save();
  g.globalAlpha = 0.25 * q;
  g.fillStyle = '#2a1608';
  g.beginPath();
  g.ellipse(x, CHUTE.ey + 1, 12 * s, 3 * s, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();

  g.save();
  g.translate(x, y);
  g.rotate(swing);
  if (land < 1) {
    g.globalAlpha = 1 - land;
    const cw = 30 * open;
    const ch = 18 * open * (1 - land * 0.7);
    const top = -58 + land * 30;
    // cordinhas
    g.strokeStyle = 'rgba(60,60,60,.8)';
    g.lineWidth = 0.6;
    g.beginPath();
    for (const k of [-1, -0.4, 0.4, 1]) {
      g.moveTo(k * cw, top + ch);
      g.lineTo(0, -26);
    }
    g.stroke();
    // cupula listrada vermelha e branca
    if (cw > 1) {
      const n = 6;
      for (let i = 0; i < n; i++) {
        g.fillStyle = i % 2 ? '#ffffff' : '#d23a2c';
        g.beginPath();
        g.moveTo(0, top + ch);
        g.ellipse(0, top + ch, cw, ch + 4, 0, Math.PI + (i / n) * Math.PI, Math.PI + ((i + 1) / n) * Math.PI);
        g.closePath();
        g.fill();
      }
      g.strokeStyle = '#7a1c14';
      g.lineWidth = 0.8;
      g.beginPath();
      g.ellipse(0, top + ch, cw, ch + 4, 0, Math.PI, Math.PI * 2);
      g.stroke();
    }
    g.globalAlpha = 1;
  }
  const idle = q >= 1 && land >= 1 ? Math.abs(Math.sin(t * 4)) * -2 : 0;
  drawToySoldier(g, 0, idle, s, GREEN, -1, q < 1 ? 'radio' : 'point');
  g.restore();
}

function drawTitle(g: CanvasRenderingContext2D, t: number, ty: number, hintY: number): void {
  const p = clamp01((t - 4.0) / 0.7);
  if (p <= 0) return;
  const s = backOut(p);
  g.save();
  g.translate(DW / 2, ty);
  g.scale(s, s);
  g.rotate(Math.sin(t * 1.6) * 0.015);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '900 38px "Trebuchet MS", "Arial Black", sans-serif';
  g.lineJoin = 'round';
  g.lineWidth = 9;
  g.strokeStyle = '#183818';
  for (const [word, y] of [
    ['PLASTIC', -20],
    ['SOLDIERS', 16],
  ] as const) {
    g.strokeText(word, 0, y);
    const tg = g.createLinearGradient(0, y - 18, 0, y + 18);
    tg.addColorStop(0, '#b6f08c');
    tg.addColorStop(0.5, '#4fae42');
    tg.addColorStop(1, '#2b6e25');
    g.fillStyle = tg;
    g.fillText(word, 0, y);
  }
  g.font = '900 14px "Trebuchet MS", sans-serif';
  g.lineWidth = 5;
  g.strokeStyle = '#5a3a14';
  g.strokeText('BACKYARD WAR', 0, 44);
  g.fillStyle = '#ffd84a';
  g.fillText('BACKYARD WAR', 0, 44);
  g.restore();

  if (t > 4.8 && Math.floor(t * 2.2) % 2 === 0) {
    g.save();
    g.textAlign = 'center';
    g.font = '800 11px "Trebuchet MS", sans-serif';
    g.fillStyle = '#ffffff';
    g.strokeStyle = 'rgba(0,0,0,.55)';
    g.lineWidth = 3;
    g.strokeText('TOQUE PARA COMEÇAR', DW / 2, hintY);
    g.fillText('TOQUE PARA COMEÇAR', DW / 2, hintY);
    g.restore();
  }
}

interface Confetti {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  c: string;
  a: number;
}

/** Aviso piscando no rodape: tocar liga o som. */
function drawSoundHint(g: CanvasRenderingContext2D, W: number, H: number, dpr: number, t: number): void {
  g.setTransform(1, 0, 0, 1, 0, 0);
  const fs = Math.round(15 * dpr);
  g.font = `bold ${fs}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const text = '🔊 TOQUE PARA LIGAR O SOM';
  const tw = g.measureText(text).width + fs * 1.6;
  const y = H - fs * 2.2;
  g.globalAlpha = 0.88 + 0.12 * Math.sin(t * 5);
  g.fillStyle = 'rgba(0,0,0,0.72)';
  g.beginPath();
  g.roundRect((W - tw) / 2, y - fs, tw, fs * 2, fs);
  g.fill();
  g.fillStyle = '#ffd84a';
  g.fillText(text, W / 2, y + 1);
  g.globalAlpha = 1;
}

/**
 * Toca a abertura sobre a pagina. Resolve quando termina ou quando o jogador
 * toca/clica/aperta uma tecla. Pulada em testes automatizados e com
 * movimento reduzido (forcar com ?intro).
 *
 * `soundLocked`: o navegador ainda nao deixou tocar som. Nesse caso o
 * primeiro toque so liga o som (a musica da abertura comeca) e a abertura
 * continua; o toque seguinte pula.
 */
export async function playIntro(opts: { soundLocked?: () => boolean } = {}): Promise<void> {
  const force = new URLSearchParams(location.search).has('intro');
  if (!force && (navigator.webdriver || window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
    return;
  }
  // folha de soldadinhos em public/intro/soldados.jpg (sem ela, a caixa abre vazia)
  await Promise.race([
    loadToySoldiers(`${import.meta.env.BASE_URL}intro/soldados.jpg`),
    new Promise((r) => setTimeout(r, 2500)),
  ]);
  return new Promise((resolve) => {
    const cv = document.createElement('canvas');
    cv.id = 'intro';
    cv.style.cssText =
      'position:fixed;inset:0;width:100vw;height:100dvh;z-index:100;cursor:pointer;touch-action:none;transition:opacity .45s';
    document.body.appendChild(cv);
    const g = cv.getContext('2d');
    if (!g) {
      cv.remove();
      resolve();
      return;
    }
    const toys = makeToys();
    const confetti: Confetti[] = [];
    let popped = false;
    const start = performance.now();
    // ?intro=5 congela a abertura em 5 s (capturas e testes de navegador)
    const freeze = Number(new URLSearchParams(location.search).get('intro'));
    let raf = 0;
    let done = false;

    // o primeiro toque com o som bloqueado so liga o som
    let askSound = opts.soundLocked?.() ?? false;
    const tap = (): void => {
      if (askSound) {
        askSound = false;
        return;
      }
      finish();
    };
    const finish = (): void => {
      if (done) return;
      done = true;
      cv.style.opacity = '0';
      window.removeEventListener('keydown', tap);
      setTimeout(() => {
        cancelAnimationFrame(raf);
        cv.remove();
        resolve();
      }, 450);
    };
    // pointerup: no iPhone o som so destrava no fim do toque (touchend/click),
    // que vem depois; com pointerdown o toque que liga o som ja fecharia tudo
    cv.addEventListener('pointerup', tap);
    window.addEventListener('keydown', tap);

    const frame = (now: number): void => {
      const t = freeze > 0 ? freeze : (now - start) / 1000;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const W = Math.round(window.innerWidth * dpr);
      const H = Math.round(window.innerHeight * dpr);
      if (cv.width !== W || cv.height !== H) {
        cv.width = W;
        cv.height = H;
      }
      // retrato (celular): corta um pouco as laterais para os brinquedos
      // crescerem; chao mais baixo e titulo no ceu
      const portrait = H > W * 1.15;
      const k = portrait ? W / 372 : Math.min(W / DW, H / 340);
      const oy = portrait ? H * 0.7 - FLOOR * k : H - (DH + 6 - FLOOR) * k - FLOOR * k;
      g.setTransform(k, 0, 0, k, (W - DW * k) / 2, oy);
      drawYard(g, t);
      // no celular sobra ceu: o aviao passa mais alto, longe da caixa
      PLANE.y = portrait ? 36 : 84;
      drawDogfight(g, t);
      drawPlaneSmoke(g, t);

      if (!popped && t > 2.1) {
        popped = true;
        const cols = ['#ffd84a', '#d23a2c', '#4fae42', '#ffffff', '#6ab0ff'];
        for (const b of BOXES) {
          for (let i = 0; i < 26; i++) {
            confetti.push({
              x: b.x + (Math.random() - 0.5) * b.w,
              y: FLOOR + 30 - b.h - 10,
              vx: (Math.random() - 0.5) * 2.6,
              vy: -Math.random() * 3.2 - 1,
              r: Math.random() * Math.PI,
              c: cols[i % cols.length] ?? '#fff',
              a: 1,
            });
          }
        }
      }

      for (const b of BOXES) drawBox(g, b, t, toys);
      // os que estao no fundo da fila desenham antes
      const out = toys.filter((y) => t - y.t0 > 0.15).sort((a, b) => a.ey - b.ey);
      for (const toy of out) drawToyOut(g, toy, t);
      drawParatrooper(g, t);
      drawPlane(g, t);

      for (const c of confetti) {
        c.vy += 0.06;
        c.vx *= 0.99;
        c.x += c.vx;
        c.y += c.vy;
        c.r += 0.15;
        if (c.y > FLOOR + 60) c.a -= 0.04;
        if (c.a <= 0) continue;
        g.save();
        g.globalAlpha = Math.max(0, c.a);
        g.translate(c.x, c.y);
        g.rotate(c.r);
        g.fillStyle = c.c;
        g.fillRect(-2, -1, 4, 2);
        g.restore();
      }

      drawTitle(g, t, portrait ? (H * 0.24 - oy) / k : -oy / k + 46, portrait ? (H * 0.93 - oy) / k : DH + 2);
      if (askSound) drawSoundHint(g, W, H, dpr, t);
      if (freeze <= 0 && t > DURATION) finish();
      if (!done || cv.isConnected) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  });
}
