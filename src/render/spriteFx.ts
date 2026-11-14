/**
 * Efeitos, interface, estruturas, objetos e texturas do chao desenhados a mao
 * (folhas explosoes, fumaca-detritos, fogo-agua, interface, estruturas,
 * objetos e texturas). Tudo aqui so desenha; o nucleo nao sabe que existe.
 * Cada funcao devolve false se o atlas nao carregou, e o MvpView cai no
 * desenho antigo, feito por codigo.
 */
import { BRICK, DIRT, GRASS, MUD, SCORCH, STEEL, TILE, WOOD } from '../data/materials';
import { SCALE, drawSprite, spritePixels, spritesReady, type Tint } from './sprites';
import { FRAMES } from './spriteAtlas';

const teamTint = (team: number): Tint => (team === 1 ? 1 : 0);
const wOf = (n: string): number => (FRAMES[n]?.[2] ?? 0) / SCALE;
const hOf = (n: string): number => (FRAMES[n]?.[3] ?? 0) / SCALE;

/** Desenha centrado em (X, Y). */
function mid(g: CanvasRenderingContext2D, n: string, X: number, Y: number, scale = 1, alpha = 1, rot = 0, flip = false): boolean {
  const f = FRAMES[n];
  return drawSprite(g, n, X, Y, { ax: (f?.[2] ?? 0) / 2, ay: (f?.[3] ?? 0) / 2, scale, alpha, rot, flip });
}

// ===================================================================== efeitos soltos

/** Desenho solto que vive alguns quadros: detrito, faisca, respingo, brilho... */
export interface Sfx {
  /** Quadros tocados em sequencia ao longo da vida. */
  seq: readonly string[];
  x: number;
  y: number;
  vx: number;
  vy: number;
  grav: number;
  rot: number;
  vr: number;
  life: number;
  max: number;
  scale: number;
  /** Some aos poucos no fim. */
  fade: boolean;
  /** Para no chao (detritos). */
  land: boolean;
  /** 'c' centro, 'b' meio da base. */
  anchor: 'c' | 'b';
  tint: Tint;
  flip: boolean;
  /** Quadros escondido antes de comecar. */
  wait: number;
}

export function addSfx(list: Sfx[], o: Partial<Sfx> & { seq: readonly string[]; x: number; y: number; life: number }): void {
  if (list.length > 300) list.shift();
  list.push({ vx: 0, vy: 0, grav: 0, rot: 0, vr: 0, max: o.life, scale: 1, fade: true, land: false, anchor: 'c', tint: 0, flip: false, wait: 0, ...o });
}

/** Um passo de todos os efeitos soltos. */
export function stepSfx(list: Sfx[], solid: (x: number, y: number) => boolean): void {
  for (let i = list.length - 1; i >= 0; i--) {
    const s = list[i];
    if (!s) continue;
    if (s.wait > 0) {
      s.wait--;
      continue;
    }
    s.x += s.vx;
    s.y += s.vy;
    s.vy += s.grav;
    s.rot += s.vr;
    if (s.land && s.grav && solid(s.x, s.y + 1)) {
      s.vx = 0;
      s.vy = 0;
      s.vr = 0;
      s.grav = 0;
    }
    if (--s.life <= 0) list.splice(i, 1);
  }
}

export function drawSfxList(g: CanvasRenderingContext2D, list: readonly Sfx[], cx: number, cy: number): boolean {
  if (!spritesReady()) return false;
  for (const s of list) {
    if (s.wait > 0) continue;
    const k = 1 - s.life / s.max;
    const n = s.seq[Math.min(s.seq.length - 1, Math.floor(k * s.seq.length))];
    if (!n) continue;
    const f = FRAMES[n];
    const alpha = s.fade ? Math.min(1, (s.life / s.max) * 2.5) : 1;
    drawSprite(g, n, s.x - cx, s.y - cy, { ax: (f?.[2] ?? 0) / 2, ay: s.anchor === 'b' ? (f?.[3] ?? 0) : (f?.[3] ?? 0) / 2, rot: s.rot, scale: s.scale, alpha, tint: s.tint, flip: s.flip });
  }
  return true;
}

/** Pedacos que voam do chao atingido, pelo material. */
export function debrisFor(m: number): string {
  if (m === STEEL || m === TILE || m === 11 || m === 12) return 'd-shards';
  if (m === WOOD) return 'd-splinters';
  return 'd-clods';
}

// ===================================================================== explosoes

/**
 * Explosao em (X, Y) de raio r no quadro t (0..18): pequena (morte de
 * soldado), media (granada, foguete) ou cogumelo (missil, bomba).
 */
export function drawBoomSprite(g: CanvasRenderingContext2D, X: number, Y: number, r: number, t: number): boolean {
  if (!spritesReady()) return false;
  const k = t / 18;
  // anel de choque
  if (r >= 10 && t > 1) {
    const rn = r < 16 ? 'ring-s' : 'ring-b';
    mid(g, rn, X, Y, (r * 2 * (0.9 + k * 1.6)) / wOf(rn), (1 - k) * 0.85);
  }
  if (r <= 12) {
    const n = `ex-s${1 + Math.min(5, Math.floor(t / 3))}`;
    mid(g, n, X, Y, (r * 2.4) / wOf('ex-s3'));
    return true;
  }
  if (r < 20) {
    const s = (r * 2.3) / wOf('ex-b2');
    if (t < 2) {
      mid(g, 'ex-b1', X, Y, s * 1.4);
      mid(g, 'star-boom', X, Y, s * 0.9, 0.9);
    } else if (t < 5) mid(g, 'ex-b2', X, Y, s);
    else if (t < 8) mid(g, 'ex-b3', X, Y, s);
    else {
      const n = t < 12 ? 'ex-b4' : t < 15 ? 'ex-b5' : 'ex-b6';
      drawSprite(g, n, X, Y + r * 0.5, { scale: s * 0.75, alpha: t < 15 ? 1 : 1 - (t - 15) / 4 });
    }
    return true;
  }
  const s = (r * 2.2) / wOf('ex-b2');
  if (t < 2) {
    mid(g, 'ex-b1', X, Y, s * 1.5);
    mid(g, 'star-boom', X, Y, s, 0.9);
  } else if (t < 6) mid(g, 'ex-b2', X, Y, s);
  else drawSprite(g, t < 12 ? 'ex-mush' : 'ex-mush-dark', X, Y + r * 0.55, { scale: s * 0.8 });
  return true;
}

/** Fumaca (particula tipo 3): bolinha pequena, media ou grande. */
export function drawSmokeSprite(g: CanvasRenderingContext2D, X: number, Y: number, size: number, a: number, ember: boolean): boolean {
  if (!spritesReady()) return false;
  const n = ember ? 'smoke-ember' : size <= 1 ? 'smoke-s' : size === 2 ? 'smoke-m' : 'smoke-l';
  const d = size * 2 * (1.6 - a) + 2;
  return mid(g, n, X, Y, d / wOf(n), a * 0.75);
}

/** Mancha no chao: queimado ou cratera. Base em (X, Y). */
export function drawDecal(g: CanvasRenderingContext2D, n: string, X: number, Y: number, r: number, alpha: number): boolean {
  if (!spritesReady()) return false;
  return drawSprite(g, n, X, Y + 2, { scale: (r * 1.6) / wOf(n), alpha });
}

// ===================================================================== fogo e agua

/** Jato do lanca-chamas saindo de (X, Y) no angulo ang (radianos de tela). */
export function drawFlameJet(g: CanvasRenderingContext2D, X: number, Y: number, ang: number, frameN: number, len: number): boolean {
  if (!spritesReady()) return false;
  const n = `flame${1 + ((frameN >> 1) % 4)}`;
  const f = FRAMES[n];
  return drawSprite(g, n, X, Y, { ax: 0, ay: (f?.[3] ?? 0) / 2, rot: ang, scale: len / wOf(n) });
}

/** Foguinho no chao com a base em (X, Y). */
export function drawGroundFire(g: CanvasRenderingContext2D, X: number, Y: number, frameN: number, seed: number, scale = 0.3): boolean {
  if (!spritesReady()) return false;
  return drawSprite(g, `fire${1 + (((frameN >> 2) + seed) % 6)}`, X, Y + 1, { scale });
}

/** Soldado derretido (poca de plastico escorrendo). */
export function drawMelt(g: CanvasRenderingContext2D, X: number, Y: number, team: number): boolean {
  if (!spritesReady()) return false;
  return drawSprite(g, 'melt', X, Y + 1, { ay: 10, scale: 0.55, tint: teamTint(team) });
}

/** Ondinhas na linha da agua, de ponta a ponta da tela. */
export function drawWaves(g: CanvasRenderingContext2D, wy: number, cx: number, frameN: number, VW: number): boolean {
  if (!spritesReady()) return false;
  const tw = wOf('wave1') - 1;
  const n = (frameN >> 4) % 2 ? 'wave1' : 'wave2';
  const off = Math.floor(cx + frameN * 0.15) % tw;
  for (let x = -off - tw; x < VW + tw; x += tw) drawSprite(g, n, x, wy - 2, { ax: 0, ay: 0, alpha: 0.75 });
  return true;
}

// ===================================================================== interface

/** Mira vermelha na frente da arma. */
export function drawCrosshair(g: CanvasRenderingContext2D, X: number, Y: number): boolean {
  if (!spritesReady()) return false;
  return mid(g, 'crosshair', X + 0.5, Y + 0.5, 0.5);
}

/**
 * Mira de alto contraste: anel branco com contorno preto, quatro tracos
 * vermelhos e ponto no meio, pulsando devagar. Com (ox, oy), puxa uma linha
 * pontilhada da boca da arma ate a mira. Aparece em qualquer fundo.
 */
export function drawAimReticle(g: CanvasRenderingContext2D, X: number, Y: number, frameN: number, ox?: number, oy?: number): void {
  const cx = X + 0.5;
  const cy = Y + 0.5;
  g.save();
  // linha da arma ate a mira
  if (ox !== undefined && oy !== undefined) {
    const dx = cx - ox;
    const dy = cy - oy;
    const L = Math.hypot(dx, dy);
    for (let t = 5; t < L - 7; t += 3) {
      const px = ox + (dx * t) / L;
      const py = oy + (dy * t) / L;
      g.fillStyle = 'rgba(0,0,0,.7)';
      g.fillRect(px - 1, py - 1, 2, 2);
      g.fillStyle = '#fff';
      g.fillRect(px - 0.5, py - 0.5, 1, 1);
    }
  }
  const r = 6 + Math.sin(frameN * 0.12) * 0.6;
  const ring = (w: number, col: string): void => {
    g.strokeStyle = col;
    g.lineWidth = w;
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.stroke();
  };
  const ticks = (w: number, col: string): void => {
    g.strokeStyle = col;
    g.lineWidth = w;
    g.beginPath();
    for (const [ux, uy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      g.moveTo(cx + ux * (r - 2.5), cy + uy * (r - 2.5));
      g.lineTo(cx + ux * (r + 3), cy + uy * (r + 3));
    }
    g.stroke();
  };
  ring(3, 'rgba(0,0,0,.75)');
  ticks(3, 'rgba(0,0,0,.85)');
  ring(1.2, '#ffffff');
  ticks(1.4, '#ff3030');
  // ponto do meio
  g.fillStyle = '#000';
  g.fillRect(cx - 1.5, cy - 1.5, 3, 3);
  g.fillStyle = '#ff3030';
  g.fillRect(cx - 0.75, cy - 0.75, 1.5, 1.5);
  g.restore();
  drawCrosshair(g, X, Y);
}

/** Setinha sobre a unidade da vez. */
export function drawArrow(g: CanvasRenderingContext2D, X: number, Y: number): boolean {
  if (!spritesReady()) return false;
  return drawSprite(g, 'arrow', X + 0.5, Y, { scale: 0.6 });
}

/** Alvo marcado pelo atirador de elite (pisca entre a mira pequena e a grande). */
export function drawMarkSprite(g: CanvasRenderingContext2D, X: number, Y: number, frameN: number): boolean {
  if (!spritesReady()) return false;
  const big = (frameN >> 3) % 2 === 1;
  return mid(g, big ? 'mark-b' : 'mark-s', X, Y, big ? 0.85 : 1, 0.9);
}

/** Olho de quem esta de guarda (pisca). */
export function drawEye(g: CanvasRenderingContext2D, X: number, Y: number, open: boolean): boolean {
  if (!spritesReady()) return false;
  return mid(g, open ? 'eye-open' : 'eye-closed', X, Y, 0.5);
}

/** Elipse tracejada no chao onde o radio vai mandar a bomba. */
export function drawTargetMark(g: CanvasRenderingContext2D, X: number, Y: number, frameN: number): boolean {
  if (!spritesReady()) return false;
  return mid(g, 'target', X, Y, 0.8 + Math.sin(frameN * 0.15) * 0.06, 0.9);
}

/** Estrela de impacto atras do numero de dano grande. */
export function drawCombo(g: CanvasRenderingContext2D, X: number, Y: number, big: boolean, t: number): boolean {
  if (!spritesReady()) return false;
  const k = Math.min(1, (70 - t) / 8);
  return mid(g, big ? 'combo-b' : 'combo-s', X, Y + 2, (big ? 0.7 : 0.6) * k, Math.min(1, t / 20), (70 - t) * 0.01);
}

/** Coracao da moral alta (combustivel a mais). */
export function drawHeart(g: CanvasRenderingContext2D, X: number, Y: number, frameN: number): boolean {
  if (!spritesReady()) return false;
  return mid(g, 'heart', X, Y, 0.45 + Math.abs(Math.sin(frameN * 0.12)) * 0.08);
}

// ===================================================================== estruturas

export interface AALook {
  alive: boolean;
  hp: number;
  ang: number;
  team: number;
  recoil: number;
}

/** Antiaereo: trincheira atras, radar girando, base de sacos e o canhao duplo. Base em (X, Y). */
export function drawAASprite(g: CanvasRenderingContext2D, s: AALook, X: number, Y: number, frameN: number): boolean {
  if (!spritesReady()) return false;
  const tint = teamTint(s.team);
  const flip = Math.cos(s.ang) < 0;
  drawSprite(g, 'trench-back', X, Y - 2, { scale: 0.55, alpha: 0.95 });
  if (!s.alive) return drawSprite(g, 'aa-dead', X, Y + 1, { flip, tint, scale: 0.85 });
  drawSprite(g, `radar${1 + ((frameN >> 4) % 4)}`, X - (flip ? -11 : 11), Y - 3, { tint, scale: 0.55 });
  if (s.hp < 22) return drawSprite(g, 'aa-damaged', X, Y + 1, { flip, tint, scale: 0.85 });
  drawSprite(g, 'aa-base', X, Y + 1, { tint, scale: 0.85 });
  return drawSprite(g, 'aa-gun', X - (flip ? -1 : 1) * s.recoil * 0.5, Y - 4, { flip, tint, scale: 0.7 });
}

/** Lata de esconderijo: fechada, aberta (alguem dentro) ou amassada. Base em (0, 0) ja transladada. */
export function drawCanSprite(g: CanvasRenderingContext2D, state: 'closed' | 'open' | 'crushed'): boolean {
  if (!spritesReady()) return false;
  const n = state === 'open' ? 'can-open' : state === 'crushed' ? 'can-crushed' : 'can-closed';
  return drawSprite(g, n, 0, 1, { scale: state === 'crushed' ? 0.75 : 0.95 });
}

/** Bandeira do time balancando ao vento. Base do mastro em (X, Y). */
export function drawFlagSprite(g: CanvasRenderingContext2D, X: number, Y: number, team: number, wind: number, frameN: number): boolean {
  if (!spritesReady()) return false;
  const sp = 6 - Math.min(4, Math.round(Math.abs(wind) * 4));
  const n = `flag${1 + (Math.floor(frameN / sp) % 3)}`;
  const flip = wind < 0;
  // mastro na beirada esquerda do desenho
  return drawSprite(g, n, X, Y + 1, { ax: 2, flip, tint: teamTint(team), scale: 1.5 });
}

// ===================================================================== objetos

/** Balde, barril ou bloco de brinquedo. Base em (X, Y); h = altura no jogo. */
export function drawPropSprite(g: CanvasRenderingContext2D, type: string, X: number, Y: number, h: number, hurt: boolean): boolean {
  if (!spritesReady()) return false;
  if (type === 'cone') return drawSprite(g, 'cone', X, Y + 1, { scale: h / hOf('cone'), rot: hurt ? 0.25 : 0 });
  // castelo de areia: ferido, fica mais baixo (desmanchando)
  if (type === 'castle') return drawSprite(g, 'castle', X, Y + 1, { scale: (h / hOf('castle')) * (hurt ? 0.85 : 1) });
  const n = type === 'bucket' ? (hurt ? 'bucket-tipped' : 'bucket') : type === 'barrel' ? (hurt ? 'barrel-crushed' : 'barrel') : type === 'block' ? 'block' : null;
  if (!n) return false;
  const base = type === 'bucket' ? 'bucket' : type === 'barrel' ? 'barrel' : 'block';
  return drawSprite(g, n, X, Y + 1, { scale: h / hOf(base) });
}

/** Bola de praia rolando. Centro em (X, Y), raio r. */
export function drawBallSprite(g: CanvasRenderingContext2D, X: number, Y: number, rot: number, r: number): boolean {
  if (!spritesReady()) return false;
  const n = `ball${1 + (Math.floor(Math.abs(rot) * 0.8) % 3)}`;
  return mid(g, n, X, Y, (r * 2 + 1) / wOf(n), 1, rot);
}

/** Irrigador girando, base em (X, Y). */
export function drawSprinklerSprite(g: CanvasRenderingContext2D, X: number, Y: number, frameN: number): boolean {
  if (!spritesReady()) return false;
  const n = ['sprinkler1', 'sprinkler3', 'sprinkler4'][(frameN >> 3) % 3] ?? 'sprinkler1';
  return drawSprite(g, n, X, Y + 1, { scale: 0.8 });
}

/** Mangueira enrolada no chao, base em (X, Y). */
export function drawHoseSprite(g: CanvasRenderingContext2D, X: number, Y: number, dir: number): boolean {
  if (!spritesReady()) return false;
  return drawSprite(g, 'hose', X, Y + 1, { flip: dir < 0, scale: 0.6 });
}

/** Carrinho de controle remoto capotado (chefe vencido). Base em (X, Y). */
export function drawCarWreck(g: CanvasRenderingContext2D, X: number, Y: number, frameN: number): boolean {
  if (!spritesReady()) return false;
  return drawSprite(g, frameN % 16 < 8 ? 'car1' : 'car2', X, Y + 1, { scale: 0.8 });
}

/** Tufo de grama balancando. Base em (X, Y). */
export function drawTuft(g: CanvasRenderingContext2D, X: number, Y: number, kind: number, sway: number): boolean {
  if (!spritesReady()) return false;
  return drawSprite(g, `tuft${1 + (kind % 4)}`, X, Y + 1, { rot: sway * 0.12, scale: 0.8 });
}

/**
 * Brinquedos do cenario no fundo (soldados de enfeite, canhao, moto,
 * castelo...). So enfeite: ficam atras do chao e meio apagados.
 */
export const DECOR: Readonly<Record<string, readonly string[]>> = {
  yard: ['x-cannon', 'x-mortar', 'x-moto', 'x-mg', 'x-prone', 'x-hedgehog', 'x-medic', 'i-ladder', 'cone', 'plank'],
  sand: ['x-hedgehog', 'x-prone', 'x-cannon', 'x-medic'],
  kitchen: ['plank', 'cone', 'x-mg', 'i-ladder', 'x-moto'],
  bedroom: ['x-mortar', 'x-medic', 'cone', 'x-cannon', 'i-ladder'],
};

/** Escada do engenheiro, base em (X, Y), com h pixels de altura (o desenho se repete). */
export function drawLadder(g: CanvasRenderingContext2D, X: number, Y: number, h: number): boolean {
  if (!spritesReady()) return false;
  const sh = hOf('i-ladder') * 1.6;
  for (let y = 0; y < h; y += sh - 1) drawSprite(g, 'i-ladder', X, Math.round(Y + 1 - y), { scale: 1.6 });
  return true;
}

export function drawDecor(g: CanvasRenderingContext2D, n: string, X: number, Y: number, flip: boolean): boolean {
  if (!spritesReady()) return false;
  const big = n === 'castle' || n === 'plank';
  return drawSprite(g, n, X, Y + 2, { flip, tint: n.startsWith('x-') ? 2 : 0, scale: big ? 0.8 : 0.7, alpha: 0.9 });
}

// ===================================================================== texturas do chao

/**
 * Textura de cada material do chao (null = cor feita por codigo). As telas
 * novas tem a paleta delas; ali so o queimado e a lama usam o desenho.
 * depth = pixels ate o ar acima; below = pixels ate o ar abaixo.
 */
export function texFor(theme: string, classic: boolean, m: number, depth: number, below: number): { n: string; row: number } | null {
  if (m === SCORCH) return { n: 'tx-scorch', row: -1 };
  if (m === MUD) return { n: 'tx-mud', row: -1 };
  if (!classic) return null;
  if (m === STEEL) return depth <= 1 ? { n: 'tx-edge-steel', row: depth * 2 } : { n: 'tx-steel', row: -1 };
  if (m === WOOD) return { n: 'tx-wood', row: -1 };
  if (m === TILE) return { n: 'tx-tile', row: -1 };
  if (m === BRICK) return { n: 'tx-brick', row: -1 };
  if (m !== DIRT && m !== GRASS) return null;
  if (theme === 'sand') return { n: 'tx-sand', row: -1 };
  if (theme === 'bedroom') return { n: 'tx-carpet', row: -1 };
  if (theme === 'kitchen') return m === DIRT ? { n: 'tx-kfloor', row: -1 } : null;
  if (m === GRASS) return { n: 'tx-grass', row: 8 + depth * 2 };
  if (below <= 2) return { n: 'tx-edge-bot', row: 8 - below * 3 };
  if (depth <= 2) return { n: 'tx-edge-top', row: depth * 3 };
  return { n: depth > 34 ? 'tx-deep' : 'tx-dirt', row: -1 };
}

/**
 * Cor da textura no subpixel (px, py) do atlas (o chao e pintado em 2x).
 * Repete espelhando, para nao aparecer a emenda. row >= 0 fixa a linha (faixas
 * de borda). Devolve false se o ponto e transparente.
 */
export function texSample(n: string, px: number, py: number, row: number, out: number[]): boolean {
  const t = spritePixels(n);
  if (!t) return false;
  const mir = (v: number, s: number): number => {
    const u = ((v % (2 * s)) + 2 * s) % (2 * s);
    return u < s ? u : 2 * s - 1 - u;
  };
  const x = mir(px, t.w);
  const y = row >= 0 ? Math.min(t.h - 1, row + (py & 1)) : mir(py, t.h);
  const o = (y * t.w + x) * 4;
  if (!t.d[o + 3]) return false;
  out[0] = t.d[o] ?? 0;
  out[1] = t.d[o + 1] ?? 0;
  out[2] = t.d[o + 2] ?? 0;
  return true;
}

/**
 * Poeira subindo no pouso, desenhada ATRAS do soldado. O quadro `dust-land`
 * traz uma silhueta lisa no meio: menor, ela fica escondida pelo soldado de
 * verdade e so a poeira dos lados aparece. t = quadros desde o pouso.
 */
export function drawLandDust(g: CanvasRenderingContext2D, X: number, Y: number, t: number, team: number, facing: number): boolean {
  if (!spritesReady()) return false;
  const k = Math.min(1, t / 16);
  return drawSprite(g, 'dust-land', X, Y + 1, { tint: teamTint(team), flip: facing < 0, scale: 0.7 + k * 0.25, alpha: 1 - k });
}
