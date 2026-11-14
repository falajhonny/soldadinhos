/**
 * Montagem dos sprites desenhados a mao: soldado (corpo + braco que gira com
 * a mira), caminhao lanca-missil, submarino, tanque em partes, aviao,
 * paraquedas, caixas e projeteis. Cada funcao devolve false se o atlas nao
 * carregou, e o MvpView cai no desenho antigo.
 */
import { SCALE, drawSprite, spriteMeta, spritesReady, type Tint } from './sprites';
import { FRAMES } from './spriteAtlas';

const DEG = Math.PI / 180;

const teamTint = (team: number): Tint => (team === 1 ? 1 : 0);

/** O que o desenho do soldado precisa saber da unidade. */
export interface SoldierLook {
  id: number;
  role: string;
  team: number;
  aim: number;
  moving: boolean;
  hop: number;
  alive: boolean;
  grounded: boolean;
  para: boolean;
  cheer: number;
  recoil: number;
  hp: number;
  max: number;
  anim: { type: string; t: number } | null;
  guard?: { aim: number } | null;
}

/** O que muda o desenho e vem da partida. */
export interface PoseInfo {
  active: boolean;
  fired: boolean;
  charging: boolean;
  power: number;
  frameN: number;
  /** Fim de jogo: 1 venceu, -1 perdeu, 0 nao acabou ou empate. */
  outcome: number;
}

/** Braco de cada funcao: parado e atirando. */
const ARMS: Readonly<Record<string, readonly [string, string]>> = {
  rifle: ['arm-rifle', 'arm-rifle-fire'],
  sniper: ['arm-sniper', 'arm-sniper-fire'],
  bazooka: ['arm-bazooka', 'arm-bazooka'],
  flamer: ['arm-flamer', 'arm-flamer-fire'],
  grenade: ['arm-grenade', 'arm-grenade'],
  medic: ['arm-medkit', 'arm-medkit'],
};

/** Ombro em relacao ao capacete (pixels do atlas), por funcao. */
const SHOULDER: Readonly<Record<string, readonly [number, number]>> = {
  rifle: [3, 16],
  grenade: [3, 16],
  bazooka: [3, 15],
  medic: [3, 16],
  sniper: [2, 16],
  flamer: [3, 16],
};

const hOf = (name: string): number => FRAMES[name]?.[3] ?? 0;

/** Bracos esticados vieram compridos demais para o corpo. */
const ARM_SCALE: Readonly<Record<string, number>> = { 'arm-grenade': 0.6, 'arm-throw': 0.6, 'arm-medkit': 0.7 };

/** Poe um quadro de corpo com o meio da base na origem. */
function body(g: CanvasRenderingContext2D, name: string, tint: Tint): void {
  const m = spriteMeta(name);
  drawSprite(g, name, 0, 0, { tint, ax: m[0] ?? 0, ay: hOf(name) });
}

/**
 * Desenha o soldado com a base em (0, 0), virado para a direita (quem chama
 * espelha). Devolve false se nao ha sprite para ele.
 */
export function drawSoldier(g: CanvasRenderingContext2D, u: SoldierLook, p: PoseInfo): boolean {
  if (!spritesReady() || !FRAMES[`${u.role}-idle`]) return false;
  const tint = teamTint(u.team);
  const r = u.role;
  if (u.alive && p.outcome !== 0) {
    body(g, p.outcome > 0 ? 'x-salute' : 'x-whiteflag', tint);
    return true;
  }
  if (u.alive && u.cheer > 0) {
    body(g, 'x-salute', tint);
    return true;
  }
  if (u.alive && u.anim) {
    if (u.anim.type === 'call' && r === 'radio') return body(g, 'radio-act', tint), true;
    if (u.anim.type === 'throw' && r === 'grenade') return body(g, 'grenade-act', tint), true;
  }
  const arm = ARMS[r];
  const aiming = u.alive && !u.para && !!arm && ((p.active && !p.fired && !u.moving) || !!u.guard || (u.anim?.type === 'throw' && r === 'medic'));
  if (!aiming || !arm) {
    const walk = u.alive && u.moving && Math.floor(u.hop * 1.2) % 2 === 1;
    if (r === 'engineer' && p.active && p.fired) body(g, 'engineer-act', tint);
    else body(g, `${r}-${walk ? 'walk' : 'idle'}`, tint);
    return true;
  }
  // corpo sem o braco da frente + braco girando no ombro
  const bn = `${r}-body`;
  body(g, bn, tint);
  const m = spriteMeta(bn);
  const sh = SHOULDER[r] ?? [3, 16];
  const sx = ((m[1] ?? 0) + sh[0] - (m[0] ?? 0)) / SCALE;
  const sy = -(hOf(bn) - ((m[2] ?? 0) + sh[1])) / SCALE;
  let aim = u.guard ? u.guard.aim : u.aim;
  let an = u.recoil > 0 ? arm[1] : arm[0];
  if (r === 'grenade' || r === 'medic') {
    if (p.active && p.charging) aim += p.power * 130;
    if (u.anim?.type === 'throw') {
      aim -= 60 * (1 - u.anim.t / 12);
      an = 'arm-throw';
    }
  }
  const pm = spriteMeta(an);
  drawSprite(g, an, sx - (u.recoil > 0 ? u.recoil * 0.5 : 0), sy, { tint, ax: pm[0] ?? 0, ay: pm[1] ?? 0, rot: -aim * DEG, scale: ARM_SCALE[an] });
  return true;
}

/** Veiculos que sao unidades: caminhao lanca-missil e submarino. Base em (0, 0). */
export function drawVehicleUnit(g: CanvasRenderingContext2D, u: SoldierLook, loaded: boolean, frameN: number): boolean {
  if (!spritesReady()) return false;
  const tint = teamTint(u.team);
  if (u.role === 'launcher') {
    let n = 'truck-idle';
    if (!u.alive) n = 'truck-dead';
    else if (!loaded) n = 'truck-empty';
    else if (u.moving) n = Math.floor(u.hop * 2) % 2 ? 'truck-walk1' : 'truck-walk2';
    else if (u.hp < u.max * 0.3) n = 'truck-flat';
    drawSprite(g, n, 0, 1, { tint });
    return true;
  }
  if (u.role === 'sub') {
    let n = frameN % 8 < 4 ? 'sub-prop1' : 'sub-prop2';
    if (!u.alive) n = 'sub-sinking';
    else if (u.hp < u.max * 0.5) n = 'sub-damaged';
    drawSprite(g, n, 0, 1, { tint, scale: 0.75 });
    return true;
  }
  return false;
}

/** O que o tanque precisa para ser desenhado. */
export interface TankLook {
  x: number;
  y: number;
  facing: number;
  aim: number;
  recoil: number;
  tread: number;
  alive: boolean;
  state: string;
  driverTeam: number;
}

/** Tanque com a base em (X, Y + 1): esteira, torre (ou comandante) e cano girando. */
export function drawTankSprite(g: CanvasRenderingContext2D, t: TankLook, X: number, Y: number, frameN: number): boolean {
  if (!spritesReady()) return false;
  const flip = t.facing < 0;
  const base = Y + 2;
  if (!t.alive) return drawSprite(g, 'tank-wreck', X, base, { flip });
  if (t.state === 'broken') return drawSprite(g, 'tank-broken', X, base, { flip });
  const tint: Tint = t.driverTeam < 0 ? 0 : t.driverTeam === 1 ? 1 : 3;
  const hull = `tank-hull${1 + (Math.floor(t.tread * 2) % 3)}`;
  drawSprite(g, hull, X, base, { flip, tint });
  const top = base - hOf(hull) / SCALE + 1;
  // cano: gira em volta da ponta de tras, que fica escondida dentro da torre
  const dir = flip ? -1 : 1;
  const bx = X + dir * 3;
  const by = top - 4.5;
  drawSprite(g, 'tank-barrel', bx, by, { flip, tint, ax: t.recoil * 3, ay: 3, rot: -t.aim * DEG, scale: 0.62 });
  const tur = t.driverTeam >= 0 ? (frameN % 80 < 40 ? 'tank-cmdr1' : 'tank-cmdr2') : 'tank-turret';
  drawSprite(g, tur, X - dir, top, { flip, tint });
  return true;
}

/** Submarino de brinquedo (o do mapa, que se pega cavando). Base em (X, Y). */
export function drawSubSprite(g: CanvasRenderingContext2D, X: number, Y: number, facing: number, owner: number, hurt: boolean, frameN: number): boolean {
  if (!spritesReady()) return false;
  const n = hurt ? 'sub-damaged' : frameN % 8 < 4 ? 'sub-prop1' : 'sub-prop2';
  return drawSprite(g, n, X, Y + 1, { flip: facing < 0, tint: owner < 0 ? 2 : teamTint(owner) });
}

/** Aviao de suprimento com a helice girando. Centro em (X, Y). */
export function drawPlaneSprite(g: CanvasRenderingContext2D, X: number, Y: number, dir: number, frameN: number): boolean {
  if (!spritesReady()) return false;
  const n = `plane${1 + ((frameN >> 1) % 4)}`;
  const f = FRAMES[n];
  return drawSprite(g, n, X, Y, { flip: dir < 0, ax: (f?.[2] ?? 0) / 2, ay: (f?.[3] ?? 0) / 2 });
}

/** Paraquedas aberto com a parte de baixo em (X, Y). */
export function drawCanopy(g: CanvasRenderingContext2D, X: number, Y: number, team: number, small = false): boolean {
  if (!spritesReady()) return false;
  return drawSprite(g, 'para-empty', X, Y, { tint: team < 0 ? 2 : teamTint(team), scale: small ? 0.75 : 1 });
}

/** Caixa do aviao com a base em (X, Y + 1). So os tipos que tem desenho. */
export function drawCrateSprite(g: CanvasRenderingContext2D, type: string, X: number, Y: number): boolean {
  if (!spritesReady()) return false;
  const n =
    type === 'med' || type === 'trap'
      ? 'crate-health'
      : type === 'parts'
        ? 'crate-tools'
        : type === 'rope'
          ? 'i-rope'
          : type === 'ammo' || type === 'para'
            ? 'crate-weapon'
            : null;
  if (!n) return false;
  return drawSprite(g, n, X, Y + 2, { scale: n === 'i-rope' ? 0.8 : 1 });
}

/** Projetil em voo. Centro em (X, Y), apontando na direcao da velocidade. */
export function drawProjSprite(g: CanvasRenderingContext2D, type: string, X: number, Y: number, vx: number, vy: number, frameN: number): boolean {
  if (!spritesReady()) return false;
  const ang = Math.atan2(vy, vx);
  const at = (n: string, rot: number, scale = 1): boolean => {
    const f = FRAMES[n];
    return drawSprite(g, n, X, Y, { ax: (f?.[2] ?? 0) / 2, ay: (f?.[3] ?? 0) / 2, rot, scale });
  };
  switch (type) {
    case 'grenade':
      return at('p-grenade', frameN * 0.25, 0.7);
    case 'medkit':
      return at('crate-health', 0, 0.45);
    case 'rocket':
      return at(frameN % 4 < 2 ? 'p-rocket1' : 'p-rocket2', ang);
    case 'tshell':
      return at('p-tshell', ang);
    case 'smissile':
      return at('p-lmissile', ang);
    case 'torpedo':
      return at('p-torpedo', ang);
    case 'missile':
      // o desenho ja vem caindo de bico para baixo
      return at('p-missile', ang - Math.PI / 2);
    default:
      return false;
  }
}
