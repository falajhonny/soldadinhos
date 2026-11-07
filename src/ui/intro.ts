/**
 * Abertura da tela de titulo: uma caixa de brinquedo cai no chao do quarto,
 * a tampa abre e os soldadinhos de plastico (recortados da folha
 * public/intro/soldados.jpg) pulam para fora e se perfilam.
 * Toque, clique ou tecla pulam a abertura.
 */

import { drawToySoldier, loadToySoldiers, type ToyPose } from './toySoldier';

/** Espaco de desenho logico; e escalado para caber na janela. */
const DW = 400;
const DH = 300;
const FLOOR = 212;
const DURATION = 8.8;

/** Aviao da abertura: entra, cruza o quarto e solta o paraquedista. */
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
  /** Posicao dentro da vitrine. */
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
    // dentro da caixa: duas fileiras de cinco atras do celofane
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

function drawRoom(g: CanvasRenderingContext2D, t: number): void {
  const wall = g.createLinearGradient(0, 0, 0, FLOOR);
  wall.addColorStop(0, '#9fc6e8');
  wall.addColorStop(1, '#d9ecf7');
  g.fillStyle = wall;
  g.fillRect(-1600, -2000, DW + 3200, FLOOR + 2000);
  // papel de parede com estrelinhas
  g.fillStyle = 'rgba(255,255,255,.35)';
  for (let yy = FLOOR - 28 - 34 * 30; yy < FLOOR - 10; yy += 34) {
    for (let xx = -380 + (Math.round(yy / 34) % 2) * 22; xx < DW + 400; xx += 44) {
      star(g, xx, yy, 3.2);
    }
  }
  // faixa da parede
  g.fillStyle = '#f4f0e6';
  g.fillRect(-400, FLOOR - 16, DW + 800, 16);
  g.fillStyle = '#d9cdb2';
  g.fillRect(-400, FLOOR - 3, DW + 800, 3);
  // piso de madeira
  const fl = g.createLinearGradient(0, FLOOR, 0, DH + 200);
  fl.addColorStop(0, '#c98d54');
  fl.addColorStop(1, '#8e5a2e');
  g.fillStyle = fl;
  g.fillRect(-1600, FLOOR, DW + 3200, DH + 2000);
  g.strokeStyle = 'rgba(70,40,15,.35)';
  g.lineWidth = 1;
  for (let i = 0; i < 9; i++) {
    const yy = FLOOR + 6 + i * i * 2.4;
    g.beginPath();
    g.moveTo(-400, yy);
    g.lineTo(DW + 400, yy);
    g.stroke();
  }
  // luz da janela no chao
  g.save();
  g.globalAlpha = 0.18 + Math.sin(t * 0.8) * 0.03;
  g.fillStyle = '#fff7d0';
  g.beginPath();
  g.moveTo(250, FLOOR);
  g.lineTo(330, FLOOR);
  g.lineTo(410, DH + 40);
  g.lineTo(240, DH + 40);
  g.closePath();
  g.fill();
  g.restore();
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

function drawBox(g: CanvasRenderingContext2D, b: Box, t: number, toys: Toy[]): void {
  const { y: dy, wob, squash } = boxDrop(b, t);
  const bottom = FLOOR + 30 + dy;
  const top = bottom - b.h;
  const left = b.x - b.w / 2;
  const depth = 16;

  // sombra no chao
  g.save();
  g.globalAlpha = 0.28 * clamp01(1 + dy / 200);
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

  // lateral (3D)
  g.fillStyle = '#b5853f';
  g.beginPath();
  g.moveTo(left + b.w, top);
  g.lineTo(left + b.w + depth, top - depth * 0.6);
  g.lineTo(left + b.w + depth, bottom - depth * 0.6);
  g.lineTo(left + b.w, bottom);
  g.closePath();
  g.fill();

  // tampa: abre girando para tras
  const op = easeOut(clamp01((t - 2.05) / 0.45));
  g.fillStyle = '#d9a95c';
  g.strokeStyle = '#8a5f26';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(left, top);
  g.lineTo(left + depth, top - depth * 0.6);
  g.lineTo(left + b.w + depth, top - depth * 0.6);
  g.lineTo(left + b.w, top);
  g.closePath();
  g.fill();
  g.stroke();
  if (op > 0) {
    // interior escuro aparece quando a tampa sobe
    g.fillStyle = '#4a2f12';
    g.beginPath();
    g.moveTo(left + 3, top - 1);
    g.lineTo(left + depth + 2, top - depth * 0.6 + 1);
    g.lineTo(left + b.w + depth - 3, top - depth * 0.6 + 1);
    g.lineTo(left + b.w - 2, top - 1);
    g.closePath();
    g.fill();
    // aba de tras subindo
    g.fillStyle = '#e8bd75';
    g.beginPath();
    g.moveTo(left + depth, top - depth * 0.6);
    g.lineTo(left + b.w + depth, top - depth * 0.6);
    g.lineTo(left + b.w + depth - 4, top - depth * 0.6 - 22 * op);
    g.lineTo(left + depth - 4, top - depth * 0.6 - 22 * op);
    g.closePath();
    g.fill();
    g.stroke();
  }

  // frente de papelao
  const fg = g.createLinearGradient(left, top, left + b.w, bottom);
  fg.addColorStop(0, '#f0c983');
  fg.addColorStop(1, '#d29e52');
  g.fillStyle = fg;
  g.fillRect(left, top, b.w, b.h);
  g.strokeStyle = '#8a5f26';
  g.strokeRect(left + 0.5, top + 0.5, b.w - 1, b.h - 1);

  // faixa impressa com o nome
  g.fillStyle = '#d23a2c';
  g.fillRect(left, top + 6, b.w, 20);
  g.fillStyle = '#ffd84a';
  star(g, left + 11, top + 16, 6);
  star(g, left + b.w - 11, top + 16, 6);
  g.fillStyle = '#ffffff';
  g.font = '900 10px "Trebuchet MS", "Arial Black", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('PLASTIC SOLDIERS', b.x, top + 16.5);
  g.fillStyle = b.team.print;
  g.font = '800 8px "Trebuchet MS", sans-serif';
  g.fillText('ARMY SET · 10 PIECES', b.x, bottom - 9);

  // vitrine de celofane com os soldadinhos que ainda estao dentro
  const wx = left + 9;
  const wy = top + 32;
  const ww = b.w - 18;
  const wh = b.h - 52;
  g.fillStyle = '#fbf3df';
  rr(g, wx, wy, ww, wh, 6);
  g.fill();
  g.save();
  rr(g, wx, wy, ww, wh, 6);
  g.clip();
  // bandeja de plastico
  g.fillStyle = 'rgba(0,0,0,.08)';
  g.fillRect(wx, wy + wh - 14, ww, 14);
  for (const toy of toys) {
    if (toy.box !== b) continue;
    const p = clamp01((t - toy.t0) / 0.75);
    if (p > 0.2) continue;
    const yy = toy.sy + dy - p * 120;
    drawToySoldier(g, toy.sx, yy, 0.36, b.team, 1, toy.pose);
  }
  // reflexo do celofane
  const cel = g.createLinearGradient(wx, wy, wx + ww, wy + wh);
  cel.addColorStop(0, 'rgba(190,225,255,.35)');
  cel.addColorStop(0.5, 'rgba(255,255,255,.05)');
  cel.addColorStop(1, 'rgba(190,225,255,.3)');
  g.fillStyle = cel;
  g.fillRect(wx, wy, ww, wh);
  g.fillStyle = 'rgba(255,255,255,.45)';
  g.beginPath();
  g.moveTo(wx + 10, wy);
  g.lineTo(wx + 22, wy);
  g.lineTo(wx + 2, wy + wh);
  g.lineTo(wx - 10, wy + wh);
  g.closePath();
  g.fill();
  g.restore();
  g.strokeStyle = '#8a5f26';
  g.lineWidth = 1.5;
  rr(g, wx, wy, ww, wh, 6);
  g.stroke();
  g.restore();
}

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
}

/** x do aviao no tempo t (cruza da esquerda para a direita). */
function planeX(t: number): number {
  return lerp(-70, DW + 70, (t - PLANE.t0) / (PLANE.t1 - PLANE.t0));
}

/** Instante em que o aviao passa sobre o ponto de soltura. */
const DROP_T = PLANE.t0 + ((PLANE.dropX + 70) / (DW + 140)) * (PLANE.t1 - PLANE.t0);

/** Aviaozinho de brinquedo verde-oliva, com helice girando. */
function drawPlane(g: CanvasRenderingContext2D, t: number): void {
  if (t < PLANE.t0 || t > PLANE.t1) return;
  const x = planeX(t);
  const y = PLANE.y + Math.sin(t * 3) * 2;
  g.save();
  g.translate(x, y);
  g.scale(1.25, 1.25);
  g.rotate(Math.sin(t * 2.2) * 0.04);
  // fumacinha atras
  g.fillStyle = 'rgba(255,255,255,.55)';
  for (let i = 1; i <= 4; i++) {
    g.beginPath();
    g.arc(-30 - i * 9, Math.sin(t * 6 + i) * 1.5, 2.5 + i * 0.8, 0, Math.PI * 2);
    g.fill();
  }
  // asa de tras
  g.fillStyle = '#41562c';
  rr(g, -8, -9, 14, 5, 2);
  g.fill();
  // fuselagem
  g.fillStyle = '#5f7a3a';
  g.beginPath();
  g.moveTo(-30, -6);
  g.quadraticCurveTo(-4, -12, 20, -6);
  g.quadraticCurveTo(26, 0, 20, 5);
  g.quadraticCurveTo(-4, 9, -30, 2);
  g.closePath();
  g.fill();
  g.fillStyle = 'rgba(255,255,255,.25)';
  g.fillRect(-24, -7, 40, 2);
  // cauda
  g.fillStyle = '#4c6430';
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
  // asa da frente e estrela
  g.fillStyle = '#6f8c44';
  rr(g, -10, 0, 20, 5, 2);
  g.fill();
  g.fillStyle = '#ffffff';
  star(g, -1, 2.5, 2.6);
  // helice
  g.fillStyle = '#2c2c2c';
  g.fillRect(24, -2, 3, 3);
  g.fillStyle = 'rgba(220,220,220,.8)';
  const ph = Math.abs(Math.sin(t * 40)) * 9 + 2;
  g.fillRect(26, -ph / 2, 2, ph);
  g.restore();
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
  for (const [word, y] of [['PLASTIC', -20], ['SOLDIERS', 16]] as const) {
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

/**
 * Toca a abertura sobre a pagina. Resolve quando termina ou quando o jogador
 * toca/clica/aperta uma tecla. Pulada em testes automatizados e com
 * movimento reduzido.
 */
export async function playIntro(): Promise<void> {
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
    let raf = 0;
    let done = false;

    const finish = (): void => {
      if (done) return;
      done = true;
      cv.style.opacity = '0';
      window.removeEventListener('keydown', finish);
      setTimeout(() => {
        cancelAnimationFrame(raf);
        cv.remove();
        resolve();
      }, 450);
    };
    cv.addEventListener('pointerdown', finish);
    window.addEventListener('keydown', finish);

    const frame = (now: number): void => {
      const t = (now - start) / 1000;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const W = Math.round(window.innerWidth * dpr);
      const H = Math.round(window.innerHeight * dpr);
      if (cv.width !== W || cv.height !== H) {
        cv.width = W;
        cv.height = H;
      }
      // encaixa o palco logico no centro, cobrindo a janela com o quarto
      const portraitK = H > W * 1.15;
      // no celular corta um pouco as laterais do quarto para os brinquedos crescerem
      const k = portraitK ? W / 372 : Math.min(W / DW, H / 340);
      // retrato (celular): chao mais baixo e titulo no ceu
      const portrait = H > W * 1.15;
      const oy = portrait ? H * 0.7 - FLOOR * k : H - (DH + 6 - FLOOR) * k - FLOOR * k;
      g.setTransform(k, 0, 0, k, (W - DW * k) / 2, oy);
      drawRoom(g, t);
      // no celular sobra ceu: o aviao passa mais alto, longe da caixa
      PLANE.y = portrait ? 36 : 84;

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
      if (t > DURATION) finish();
      if (!done || cv.isConnected) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  });
}
