/**
 * A crianca na tela de resultado: pula e comemora com o soldadinho erguido na
 * vitoria, chora na derrota, da de ombros no empate. Desenho vetorial animado.
 */

import { drawToySoldier, loadToySoldiers } from './toySoldier';

export type KidMood = 'win' | 'lose' | 'draw';

const W = 260;
const H = 180;
const SKIN = '#f6c9a0';
const SKIN_D = '#d99a6c';
const HAIR = '#6b3d1f';
const HAIR_L = '#8d5a2e';
const INK = '#3a2418';
const GREEN = { body: '#3f8f37', light: '#7fd36b', dark: '#1d4a1a' };

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  c: string;
}

function limb(g: CanvasRenderingContext2D, pts: [number, number][], w: number, fill: string, edge: string): void {
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.strokeStyle = edge;
  g.lineWidth = w + 3;
  g.stroke();
  g.strokeStyle = fill;
  g.lineWidth = w;
  g.stroke();
}

function drawKid(g: CanvasRenderingContext2D, mood: KidMood, t: number): void {
  const jump = mood === 'win' ? Math.abs(Math.sin(t * 5)) * 14 : 0;
  const sob = mood === 'lose' ? Math.sin(t * 9) * 1.2 : 0;
  const cx = W / 2;
  const base = H - 6 - jump;
  const shirt = mood === 'lose' ? '#5d7f9e' : '#d23a2c';
  const shirtD = mood === 'lose' ? '#3e5a74' : '#8f2219';

  // sombra no chao
  g.fillStyle = 'rgba(0,0,0,.18)';
  g.beginPath();
  g.ellipse(cx, H - 4, 46 - jump, 6, 0, 0, Math.PI * 2);
  g.fill();

  // tronco (camiseta)
  g.fillStyle = shirt;
  g.strokeStyle = shirtD;
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(cx - 36, base);
  g.quadraticCurveTo(cx - 40, base - 48, cx - 22, base - 58);
  g.lineTo(cx + 22, base - 58);
  g.quadraticCurveTo(cx + 40, base - 48, cx + 36, base);
  g.closePath();
  g.fill();
  g.stroke();
  // estrela na camiseta
  g.fillStyle = '#ffd84a';
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const r = i % 2 ? 4 : 9;
    g.lineTo(cx + Math.cos(a) * r, base - 30 + Math.sin(a) * r);
  }
  g.fill();

  // bracos
  const shL: [number, number] = [cx - 26, base - 52];
  const shR: [number, number] = [cx + 26, base - 52];
  let handR: [number, number];
  if (mood === 'win') {
    const wav = Math.sin(t * 10) * 6;
    limb(g, [shL, [cx - 46, base - 78], [cx - 50 + wav, base - 104]], 10, SKIN, SKIN_D);
    handR = [cx + 52, base - 106];
    limb(g, [shR, [cx + 46, base - 80], handR], 10, SKIN, SKIN_D);
  } else if (mood === 'lose') {
    limb(g, [shL, [cx - 40, base - 30], [cx - 30, base - 12]], 10, SKIN, SKIN_D);
    handR = [cx + 30, base - 12];
    limb(g, [shR, [cx + 40, base - 30], handR], 10, SKIN, SKIN_D);
  } else {
    const sh = Math.sin(t * 3) * 3;
    limb(g, [shL, [cx - 50, base - 40], [cx - 58, base - 58 + sh]], 10, SKIN, SKIN_D);
    handR = [cx + 58, base - 58 + sh];
    limb(g, [shR, [cx + 50, base - 40], handR], 10, SKIN, SKIN_D);
  }

  // cabeca
  const hx = cx + (mood === 'lose' ? 4 : 0);
  const hy = base - 92 + sob + (mood === 'lose' ? 6 : 0);
  g.save();
  g.translate(hx, hy);
  if (mood === 'lose') g.rotate(0.12);
  // orelhas
  g.fillStyle = SKIN;
  g.strokeStyle = SKIN_D;
  g.lineWidth = 2;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.ellipse(s * 33, 4, 7, 9, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }
  g.beginPath();
  g.ellipse(0, 0, 33, 34, 0, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  // cabelo bagunçado
  g.fillStyle = HAIR;
  g.beginPath();
  g.moveTo(-34, -2);
  g.quadraticCurveTo(-38, -38, -6, -40);
  g.lineTo(-2, -48);
  g.lineTo(6, -40);
  g.lineTo(14, -47);
  g.lineTo(18, -38);
  g.quadraticCurveTo(38, -34, 34, -2);
  g.quadraticCurveTo(26, -20, 10, -18);
  g.quadraticCurveTo(-2, -26, -10, -16);
  g.quadraticCurveTo(-24, -22, -34, -2);
  g.closePath();
  g.fill();
  g.strokeStyle = HAIR_L;
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(-20, -30);
  g.quadraticCurveTo(-8, -36, 4, -32);
  g.stroke();

  // bochechas
  g.fillStyle = 'rgba(240,110,110,.35)';
  g.beginPath();
  g.ellipse(-20, 12, 7, 4.5, 0, 0, Math.PI * 2);
  g.ellipse(20, 12, 7, 4.5, 0, 0, Math.PI * 2);
  g.fill();

  // olhos e boca
  g.strokeStyle = INK;
  g.fillStyle = INK;
  g.lineWidth = 3;
  if (mood === 'win') {
    for (const s of [-1, 1]) {
      g.beginPath();
      g.arc(s * 12, 2, 6, Math.PI * 1.1, Math.PI * 1.9);
      g.stroke();
    }
    g.beginPath();
    g.moveTo(-14, 12);
    g.quadraticCurveTo(0, 34, 14, 12);
    g.closePath();
    g.fillStyle = '#7a2020';
    g.fill();
    g.fillStyle = '#ee7a7a';
    g.beginPath();
    g.ellipse(0, 22, 6, 3.5, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(-14, 12);
    g.quadraticCurveTo(0, 34, 14, 12);
    g.closePath();
    g.stroke();
  } else if (mood === 'lose') {
    for (const s of [-1, 1]) {
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.ellipse(s * 12, 2, 6, 7, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = INK;
      g.beginPath();
      g.arc(s * 12, 4, 3.4, 0, Math.PI * 2);
      g.fill();
      // sobrancelha triste
      g.lineWidth = 2.4;
      g.beginPath();
      g.moveTo(s * 5, -8);
      g.lineTo(s * 18, -12);
      g.stroke();
      // lagrima escorrendo
      const ty = ((t * 40 + (s > 0 ? 12 : 0)) % 30) + 8;
      g.fillStyle = '#6ab0ff';
      g.beginPath();
      g.ellipse(s * 15, ty, 2.6, 3.6, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.lineWidth = 2.6;
    g.beginPath();
    g.moveTo(-10, 22);
    g.quadraticCurveTo(-5, 15 + sob, 0, 19);
    g.quadraticCurveTo(5, 15 - sob, 10, 22);
    g.stroke();
  } else {
    for (const s of [-1, 1]) {
      g.beginPath();
      g.arc(s * 12, 2, 3.4, 0, Math.PI * 2);
      g.fill();
    }
    g.lineWidth = 2.6;
    g.beginPath();
    g.moveTo(-9, 19);
    g.lineTo(9, 17);
    g.stroke();
  }
  g.restore();

  // soldadinho na mao: erguido na vitoria, caido na derrota
  if (mood === 'win') {
    drawToySoldier(g, handR[0], handR[1] + 8, 0.42, GREEN, 1, 'rifle');
  } else if (mood === 'lose') {
    g.save();
    g.translate(handR[0] + 22, base + 2);
    g.rotate(-Math.PI / 2);
    drawToySoldier(g, 0, 0, 0.32, GREEN, 1, 'rifle');
    g.restore();
  }
}

/** Monta a cena num elemento; devolve a funcao que desmonta. */
export function mountKid(host: HTMLElement, mood: KidMood): () => void {
  const cv = document.createElement('canvas');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = W * dpr;
  cv.height = H * dpr;
  cv.style.cssText = `width:${W}px;max-width:100%;height:auto;display:block;margin:0 auto 6px`;
  host.appendChild(cv);
  void loadToySoldiers(`${import.meta.env.BASE_URL}intro/soldados.jpg`);
  const g = cv.getContext('2d');
  if (!g) return () => cv.remove();
  const bits: Bit[] = [];
  const cols = ['#ffd84a', '#d23a2c', '#4fae42', '#6ab0ff', '#ffffff'];
  const start = performance.now();
  let raf = 0;
  const frame = (now: number): void => {
    const t = (now - start) / 1000;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    if (mood === 'win' && bits.length < 70 && Math.random() < 0.5) {
      bits.push({
        x: Math.random() * W,
        y: -6,
        vx: (Math.random() - 0.5) * 0.8,
        vy: Math.random() * 1.2 + 0.6,
        r: Math.random() * 6,
        c: cols[bits.length % cols.length] ?? '#fff',
      });
    }
    for (const b of bits) {
      b.x += b.vx;
      b.y += b.vy;
      b.r += 0.1;
      if (b.y > H) b.y = -6;
      g.save();
      g.translate(b.x, b.y);
      g.rotate(b.r);
      g.fillStyle = b.c;
      g.fillRect(-3, -1.5, 6, 3);
      g.restore();
    }
    drawKid(g, mood, t);
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return () => {
    cancelAnimationFrame(raf);
    cv.remove();
  };
}
