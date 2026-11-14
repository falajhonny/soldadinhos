/**
 * Figurinhas do album: o soldadinho da foto (ui/toySoldier) com o acabamento
 * pintado por cima, e os chefes na arte de pixel (render/bossArt).
 */

import { BOSSES } from '../data/bosses';
import { ROLES, type RoleId } from '../data/roles';
import { parseKey, stickerName, type Variant } from '../core/album';
import { drawBoss } from '../render/bossArt';
import { drawToySoldier, type ToyPose } from './toySoldier';

/** Pose da foto para cada funcao. */
export const ROLE_POSE: Record<RoleId, ToyPose> = {
  rifle: 'rifle',
  grenade: 'grenade',
  bazooka: 'bazooka',
  radio: 'radio',
  medic: 'kneel',
  engineer: 'compass',
  sniper: 'aim',
  flamer: 'mg',
  tank: 'charge',
  launcher: 'point',
  sub: 'binoculars',
  mortar: 'kneel',
  mg: 'crawl',
  moto: 'point',
  cannon: 'kneel',
} as Record<RoleId, ToyPose>;

const GREEN = { body: '#3f8f37', light: '#7fd36b', dark: '#1d4a1a' };

/** Fundo do cartao por acabamento. */
const BACK: Record<Variant, [string, string]> = {
  normal: ['#e8f4d8', '#c8e0b0'],
  dourado: ['#fff2b8', '#e8b840'],
  transparente: ['#e4f6ff', '#a8d8f0'],
  derretido: ['#ffe0c8', '#f09060'],
};

/** Nome da figurinha. */
export function nameOf(k: string): string {
  return stickerName(
    k,
    (r) => ROLES[r].nome,
    (b) => BOSSES[b].nome,
  );
}

/** Pinta o acabamento nos pixels do soldadinho. */
function finish(g: CanvasRenderingContext2D, w: number, h: number, v: Variant, seed: number): void {
  if (v === 'normal') return;
  const id = g.getImageData(0, 0, w, h);
  const d = id.data;
  const src = v === 'derretido' ? new Uint8ClampedArray(d) : d;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (v === 'derretido') {
        // escorre: cada coluna desce um pouco, mais embaixo do que em cima
        const k = y / h;
        const drop = Math.round(Math.max(0, Math.sin(x * 0.45 + seed) * 4 + Math.sin(x * 0.13) * 3) * k * k);
        const sy = Math.max(0, y - drop);
        const j = (sy * w + x) * 4;
        d[i] = src[j] ?? 0;
        d[i + 1] = src[j + 1] ?? 0;
        d[i + 2] = src[j + 2] ?? 0;
        d[i + 3] = src[j + 3] ?? 0;
        if ((d[i + 3] ?? 0) > 0) {
          // queimado nas pontas
          const burn = ((x * 7 + y * 13 + seed) % 23) / 23 < 0.08 * k ? 0.4 : 1;
          d[i] = Math.min(255, (d[i] ?? 0) * 0.9 * burn + 30);
          d[i + 1] = (d[i + 1] ?? 0) * 0.85 * burn;
          d[i + 2] = (d[i + 2] ?? 0) * 0.6 * burn;
        }
        continue;
      }
      if ((d[i + 3] ?? 0) === 0) continue;
      const lum = (d[i + 1] ?? 0) / 255;
      if (v === 'dourado') {
        d[i] = Math.min(255, 90 + lum * 200);
        d[i + 1] = Math.min(255, 60 + lum * 170);
        d[i + 2] = Math.min(255, 10 + lum * 60);
      } else {
        d[i] = Math.min(255, 30 + lum * 130);
        d[i + 1] = Math.min(255, 100 + lum * 130);
        d[i + 2] = Math.min(255, 180 + lum * 75);
        d[i + 3] = Math.round((d[i + 3] ?? 0) * (0.72 + lum * 0.28));
      }
    }
  }
  g.putImageData(id, 0, 0);
  if (v === 'dourado') {
    // brilhos
    g.fillStyle = '#fffbe0';
    for (let s = 0; s < 4; s++) {
      const x = ((seed * 17 + s * 29) % (w - 8)) + 4;
      const y = ((seed * 31 + s * 41) % (h - 16)) + 6;
      g.fillRect(x - 2, y, 5, 1);
      g.fillRect(x, y - 2, 1, 5);
    }
  }
}

/**
 * Cartao da figurinha. Sem ela, a silhueta cinza com "?".
 * Tamanho fixo em pixels de canvas; o CSS escala.
 */
export function stickerCanvas(k: string, owned: boolean): HTMLCanvasElement {
  const W = 72;
  const H = 88;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  const p = parseKey(k);
  if (!g || !p) return c;
  const v: Variant = 'boss' in p ? 'dourado' : p.variant;
  const [a, b] = 'boss' in p ? ['#ffe0e0', '#e05050'] : BACK[v];
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, owned ? a : '#d8d8d8');
  grad.addColorStop(1, owned ? b : '#a8a8a8');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  // figura num canvas separado, para pintar o acabamento so nela
  const fig = document.createElement('canvas');
  fig.width = W;
  fig.height = H;
  const fg = fig.getContext('2d', { willReadFrequently: true });
  if (fg) {
    fg.imageSmoothingEnabled = 'boss' in p ? false : true;
    if ('boss' in p) {
      fg.save();
      fg.scale(1.4, 1.4);
      drawBoss(
        fg,
        { id: p.boss, facing: 1, state: 'idle', flash: 0, anim: 0, armor: 60, open: 0, alive: true },
        W / 2 / 1.4 - (p.boss === 'aspirador' ? 8 : 0),
        (H - 10) / 1.4,
        0,
      );
      fg.restore();
    } else {
      drawToySoldier(fg, W / 2, H - 8, 0.62, GREEN, 1, ROLE_POSE[p.role]);
      if (owned) finish(fg, W, H, v, k.length * 7 + k.charCodeAt(0));
    }
    if (!owned) {
      // silhueta
      fg.globalCompositeOperation = 'source-in';
      fg.fillStyle = '#6a6a6a';
      fg.fillRect(0, 0, W, H);
    }
    g.drawImage(fig, 0, 0);
  }
  if (!owned) {
    g.fillStyle = '#fff';
    g.font = 'bold 20px monospace';
    g.textAlign = 'center';
    g.fillText('?', W / 2, H / 2 + 6);
  }
  // borda
  g.strokeStyle = owned ? (v === 'dourado' ? '#b88a10' : '#384850') : '#808080';
  g.lineWidth = 3;
  g.strokeRect(1.5, 1.5, W - 3, H - 3);
  return c;
}
