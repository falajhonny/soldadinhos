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
  /** Tem colega ferido perto (o medico se abaixa com a maleta). */
  nearHurt?: boolean;
  active: boolean;
  fired: boolean;
  charging: boolean;
  power: number;
  frameN: number;
  /** Fim de jogo: 1 venceu, -1 perdeu, 0 nao acabou ou empate. */
  outcome: number;
  /** Cavando com a pa: fase do balanco (radianos). */
  dig?: number | null;
  /** Radio escolhendo o alvo: angulo ate la (graus). */
  targetAng?: number | null;
}

/** Braco de cada funcao: parado e atirando. */
const ARMS: Readonly<Record<string, readonly [string, string]>> = {
  rifle: ['arm-rifle', 'arm-rifle-fire'],
  sniper: ['arm-sniper', 'arm-sniper-fire'],
  bazooka: ['arm-bazooka', 'arm-bazooka-fire'],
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
  radio: [3, 16],
  engineer: [3, 16],
};

const hOf = (name: string): number => FRAMES[name]?.[3] ?? 0;

/** Bracos esticados vieram compridos demais para o corpo. */
const ARM_SCALE: Readonly<Record<string, number>> = {
  'arm-grenade': 0.6,
  'arm-throw': 0.6,
  'arm-medkit': 0.7,
  'arm-empty': 0.8,
  'arm-wrench': 0.6,
  'arm-shovel': 0.6,
  'arm-flare': 0.7,
  'arm-phone': 0.6,
};

/** Poe um quadro de corpo com o meio da base na origem. */
function body(g: CanvasRenderingContext2D, name: string, tint: Tint): void {
  const m = spriteMeta(name);
  drawSprite(g, name, 0, 0, { tint, ax: m[0] ?? 0, ay: hOf(name) });
}

/** Corpo sem o braco da frente + um braco girando no ombro (graus, 0 = frente). */
function bodyArm(g: CanvasRenderingContext2D, role: string, arm: string, aim: number, tint: Tint, back = 0): void {
  const bn = `${role}-body`;
  body(g, bn, tint);
  const m = spriteMeta(bn);
  const sh = SHOULDER[role] ?? [3, 16];
  const sx = ((m[1] ?? 0) + sh[0] - (m[0] ?? 0)) / SCALE;
  const sy = -(hOf(bn) - ((m[2] ?? 0) + sh[1])) / SCALE;
  const pm = spriteMeta(arm);
  drawSprite(g, arm, sx - back, sy, { tint, ax: pm[0] ?? 0, ay: pm[1] ?? 0, rot: -aim * DEG, scale: ARM_SCALE[arm] });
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
  if (u.alive && p.dig != null) {
    bodyArm(g, r, 'arm-shovel', -30 + Math.sin(p.dig) * 35, tint);
    return true;
  }
  if (u.alive && u.anim) {
    if (u.anim.type === 'call' && r === 'radio') {
      if (Math.floor(u.anim.t / 6) % 2) bodyArm(g, r, 'arm-phone', 70, tint);
      else body(g, 'radio-act', tint);
      return true;
    }
    if (u.anim.type === 'throw' && r === 'grenade') return body(g, 'grenade-act', tint), true;
  }
  const still = u.alive && !u.para && !u.moving;
  // depois do tiro: pose de quem acabou de agir
  if (still && p.active && p.fired && !u.anim) {
    if (r === 'grenade') bodyArm(g, r, 'arm-empty', -40, tint);
    else if (r === 'medic') body(g, 'x-medic', tint);
    else if (r === 'radio') body(g, 'x-headset', tint);
    else if (FRAMES[`${r}-act`]) body(g, `${r}-act`, tint);
    else body(g, `${r}-idle`, tint);
    return true;
  }
  // radio mira o sinalizador para o alvo; engenheiro gira a chave
  if (still && p.active && !p.fired && r === 'radio') {
    bodyArm(g, r, 'arm-flare', Math.max(-30, Math.min(80, p.targetAng ?? 30)), tint);
    return true;
  }
  if (still && p.active && !p.fired && r === 'engineer') {
    bodyArm(g, r, 'arm-wrench', -20 + Math.sin(p.frameN * 0.15) * 25, tint);
    return true;
  }
  // fuzileiro de vigia com a mira baixa: deitado no chao
  if (still && !p.active && r === 'rifle' && u.guard && Math.abs(u.guard.aim) < 15) {
    body(g, 'x-prone', tint);
    return true;
  }
  // medico parado perto de colega ferido: com a maleta pronta
  if (still && !p.active && r === 'medic' && p.nearHurt && !u.anim) {
    body(g, 'x-medic', tint);
    return true;
  }
  const arm = ARMS[r];
  const aiming = u.alive && !u.para && !!arm && ((p.active && !p.fired && !u.moving) || !!u.guard || (u.anim?.type === 'throw' && r === 'medic'));
  if (!aiming || !arm) {
    const walk = u.alive && u.moving && Math.floor(u.hop * 1.2) % 2 === 1;
    // recuando depois de atirar: correndo de verdade
    if (u.alive && u.moving && p.active && p.fired && (r === 'rifle' || r === 'sniper')) body(g, 'x-run', tint);
    // ferido e parado: ajoelha
    else if (still && !p.active && u.hp < u.max * 0.3 && (r === 'rifle' || r === 'sniper')) body(g, 'x-kneel', tint);
    else body(g, `${r}-${walk ? 'walk' : 'idle'}`, tint);
    return true;
  }
  let aim = u.guard ? u.guard.aim : u.aim;
  let an = u.recoil > 0 ? arm[1] : arm[0];
  if (r === 'grenade' || r === 'medic') {
    if (p.active && p.charging) aim += p.power * 130;
    if (u.anim?.type === 'throw') {
      aim -= 60 * (1 - u.anim.t / 12);
      an = 'arm-throw';
    }
  }
  bodyArm(g, r, an, aim, tint, u.recoil > 0 ? u.recoil * 0.5 : 0);
  return true;
}

/** Veiculos que sao unidades: caminhao lanca-missil e submarino. Base em (0, 0). */
export function drawVehicleUnit(g: CanvasRenderingContext2D, u: SoldierLook, loaded: boolean, frameN: number): boolean {
  if (!spritesReady()) return false;
  const tint = teamTint(u.team);
  if (u.role === 'launcher') {
    let n = 'truck-idle';
    if (!u.alive) n = 'truck-dead';
    else if (u.recoil > 0) n = 'truck-fire';
    else if (!loaded) n = 'truck-empty';
    else if (u.moving) n = Math.floor(u.hop * 2) % 2 ? 'truck-walk1' : 'truck-walk2';
    else if (u.hp < u.max * 0.3) n = 'truck-flat';
    drawSprite(g, n, 0, 1, { tint });
    return true;
  }
  if (u.role === 'sub') {
    let n = frameN % 8 < 4 ? 'sub-prop1' : 'sub-prop2';
    if (!u.alive) n = 'sub-sinking';
    else if (u.recoil > 0) n = 'sub-launch';
    else if (u.hp < u.max * 0.5) n = 'sub-damaged';
    drawSprite(g, n, 0, 1, { tint, scale: 0.75 });
    return true;
  }
  if (u.role === 'mortar') {
    // guarnicao de dois: o tubo cospe fogo e fumaca ao atirar
    const kick = u.recoil > 0 ? 1 : 0;
    drawSprite(g, 'x-mortar', 0, 1 + kick, { tint });
    if (u.recoil > 0 && u.alive) {
      drawSprite(g, 'fx-flash', -2, -16, { ax: 0, ay: 14, rot: -Math.PI / 2.6, scale: 0.4 });
      drawSprite(g, 'smoke-s', -3, -18, { scale: 0.5, alpha: 0.7 });
    }
    return true;
  }
  if (u.role === 'moto') {
    // moto: chacoalha andando e o piloto atira de cima
    const bump = u.moving ? Math.floor(u.hop * 3) % 2 : 0;
    drawSprite(g, 'x-moto', 0, 1 - bump, { tint, scale: 0.9 });
    if (u.recoil > 0 && u.alive) drawSprite(g, 'fx-flash', 9, -14, { ax: 0, ay: 14, scale: 0.25 });
    if (u.moving && u.alive) drawSprite(g, `fx-gas${1 + ((frameN >> 3) % 3)}`, -11, -3, { scale: 0.3, alpha: 0.6 });
    return true;
  }
  if (u.role === 'cannon') {
    // canhao: recua no tiro, com clarao e fumaca na boca
    drawSprite(g, 'x-cannon', -u.recoil, 1, { tint });
    if (u.recoil > 1 && u.alive) {
      const a = (-u.aim * Math.PI) / 180;
      drawSprite(g, 'fx-flash', 15 + Math.cos(a) * 3, -9 + Math.sin(a) * 3, { ax: 0, ay: 14, rot: a, scale: 0.4 });
      drawSprite(g, 'smoke-m', 12, -12, { scale: 0.5, alpha: 0.6 });
    }
    return true;
  }
  if (u.role === 'mg') {
    // metralhadora no tripe: o cano treme e solta clarao a cada tiro
    const kick = u.recoil > 0 ? (Math.floor(frameN / 2) % 2 ? -1 : 0) : 0;
    drawSprite(g, 'x-mg', kick, 1, { tint });
    if (u.recoil > 0 && u.alive && frameN % 4 < 2) drawSprite(g, 'fx-flash', 16 + kick, -13, { ax: 0, ay: 14, scale: 0.32 });
    return true;
  }
  return false;
}

/** Fantasma do que o engenheiro vai montar, com a base em (X, Y). */
export function drawBuildGhost(g: CanvasRenderingContext2D, kind: string, X: number, Y: number, facing: number, team: number, alpha: number): boolean {
  if (!spritesReady()) return false;
  if (kind === 'sand') return drawSprite(g, 'trench-front', X, Y + 1, { scale: 0.45, alpha });
  if (kind === 'mortar' || kind === 'mg') return drawSprite(g, kind === 'mg' ? 'x-mg' : 'x-mortar', X, Y + 1, { flip: facing < 0, tint: teamTint(team), alpha });
  if (kind === 'moto' || kind === 'cannon') return drawSprite(g, kind === 'moto' ? 'x-moto' : 'x-cannon', X, Y + 1, { flip: facing < 0, tint: teamTint(team), scale: kind === 'moto' ? 0.9 : 1, alpha });
  if (kind === 'ladder') return drawSprite(g, 'i-ladder', X, Y + 1, { scale: 1.6, alpha });
  if (kind === 'bridge') return drawSprite(g, 'plank', X, Y + 2, { flip: facing < 0, ax: facing < 0 ? 86 : 0, scale: 0.55, alpha });
  if (kind === 'hedgehog') return drawSprite(g, 'x-hedgehog', X, Y + 1, { scale: 1.1, alpha });
  if (kind === 'sub') return drawSprite(g, 'sub', X, Y + 1, { flip: facing < 0, tint: teamTint(team), scale: 0.75, alpha });
  return drawSprite(g, 'truck-build', X, Y + 1, { flip: facing < 0, tint: teamTint(team), alpha });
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
  /** Andou neste quadro (solta fumaca do escapamento). */
  moving?: boolean;
}

/** Tanque com a base em (X, Y + 1): esteira, torre (ou comandante) e cano girando. */
export function drawTankSprite(g: CanvasRenderingContext2D, t: TankLook, X: number, Y: number, frameN: number): boolean {
  if (!spritesReady()) return false;
  const flip = t.facing < 0;
  const dir = flip ? -1 : 1;
  const base = Y + 2;
  if (!t.alive) {
    drawSprite(g, 'tank-wreck', X, base, { flip });
    drawSprite(g, 'smoke-col', X + dir * 2, base - 8, { scale: 0.55, alpha: 0.55, flip: frameN % 40 < 20 });
    return true;
  }
  if (t.state === 'broken') {
    drawSprite(g, 'tank-broken', X, base, { flip });
    drawSprite(g, frameN % 30 < 15 ? 'fx-smoke1' : 'fx-smoke2', X - dir * 3, base - 9, { flip, scale: 0.5, alpha: 0.8 });
    return true;
  }
  const tint: Tint = t.driverTeam < 0 ? 0 : t.driverTeam === 1 ? 1 : 3;
  // escapamento atras quando anda
  if (t.moving) drawSprite(g, `fx-gas${1 + ((frameN >> 2) % 3)}`, X - dir * 15, base - 3, { flip: !flip, scale: 0.4, alpha: 0.8 });
  const hull = `tank-hull${1 + (Math.floor(t.tread * 2) % 3)}`;
  drawSprite(g, hull, X, base, { flip, tint });
  const top = base - hOf(hull) / SCALE + 1;
  // cano: gira em volta da ponta de tras, que fica escondida dentro da torre
  const bx = X + dir * 3;
  const by = top - 4.5;
  const rot = -t.aim * DEG;
  if (t.recoil > 0) {
    drawSprite(g, 'tank-barrel-back', bx, by, { flip, tint, ax: t.recoil * 3, ay: 4, rot, scale: 0.62 });
    // clarao na boca do cano logo depois do tiro
    if (t.recoil > 1.5) {
      const L = 15;
      const fx = bx + dir * Math.cos(t.aim * DEG) * L;
      const fy = by - Math.sin(t.aim * DEG) * L;
      drawSprite(g, 'fx-flash', fx, fy, { flip, ax: 0, ay: 14, rot, scale: 0.4 });
    }
  } else drawSprite(g, 'tank-barrel', bx, by, { flip, tint, ax: 0, ay: 3, rot, scale: 0.62 });
  const tur = t.driverTeam >= 0 ? (frameN % 80 < 40 ? 'tank-cmdr1' : 'tank-cmdr2') : 'tank-turret';
  drawSprite(g, tur, X - dir, top, { flip, tint });
  return true;
}

/** Tanque enterrado (visto quando cavam em volta). Base em (X, Y). */
export function drawTankBuried(g: CanvasRenderingContext2D, X: number, Y: number, facing: number): boolean {
  if (!spritesReady()) return false;
  return drawSprite(g, 'tank-buried', X, Y + 3, { flip: facing < 0 });
}

/** Marca na superficie: pa cavando (tanque enterrado). Base em (X, Y). */
export function drawDigMarker(g: CanvasRenderingContext2D, X: number, Y: number, frameN: number): boolean {
  if (!spritesReady()) return false;
  return drawSprite(g, 'fx-shovel', X, Y, { scale: 0.45, rot: Math.sin(frameN * 0.12) * 0.25 });
}

/** Chave de boca piscando sobre o tanque quebrado. */
export function drawWrench(g: CanvasRenderingContext2D, X: number, Y: number, frameN: number): boolean {
  if (!spritesReady()) return false;
  return drawSprite(g, 'fx-wrench', X, Y, { scale: 0.4, rot: Math.sin(frameN * 0.2) * 0.3 });
}

/** Submarino de brinquedo (o do mapa, que se pega cavando). Base em (X, Y). */
export function drawSubSprite(g: CanvasRenderingContext2D, X: number, Y: number, facing: number, owner: number, hurt: boolean, frameN: number, recoil = 0, alive = true): boolean {
  if (!spritesReady()) return false;
  let n = frameN % 8 < 4 ? 'sub-prop1' : 'sub-prop2';
  if (!alive) n = 'sub-sinking';
  else if (recoil > 0) n = 'sub-launch';
  else if (hurt) n = 'sub-damaged';
  else if (owner < 0) n = 'sub';
  return drawSprite(g, n, X, Y + 1, { flip: facing < 0, tint: owner < 0 ? 2 : teamTint(owner) });
}

/** Submarino enterrado: silhueta embaixo da terra e periscopio na superficie. */
export function drawSubBuried(g: CanvasRenderingContext2D, X: number, Y: number, surfY: number, facing: number, owner: number, frameN: number): boolean {
  if (!spritesReady()) return false;
  const tint = owner < 0 ? 2 : teamTint(owner);
  drawSprite(g, 'sub-under', X, Y, { flip: facing < 0, tint, scale: 2, alpha: 0.6 + Math.sin(frameN * 0.08) * 0.25 });
  return drawSprite(g, 'sub-periscope', X, surfY + 1, { flip: facing < 0, tint, scale: 0.7 });
}

/** Aviao de suprimento com a helice girando. Centro em (X, Y). */
export function drawPlaneSprite(g: CanvasRenderingContext2D, X: number, Y: number, dir: number, frameN: number, mode: 'fly' | 'drop' | 'burn' = 'fly', scale = 1): boolean {
  if (!spritesReady()) return false;
  const n = mode === 'drop' ? 'plane-drop' : mode === 'burn' ? 'plane-burning' : `plane${1 + ((frameN >> 1) % 5)}`;
  const f = FRAMES[n];
  const w = f?.[2] ?? 0;
  // o aviao pegando fogo traz o rastro de fumaca atras (a esquerda do desenho)
  const ax = mode === 'burn' ? w - 28 : w / 2;
  return drawSprite(g, n, X, Y, { flip: dir < 0, ax, ay: (f?.[3] ?? 0) / 2, scale });
}

/** Sombra do aviao no chao, mais fraca quanto mais alto. */
export function drawPlaneShadow(g: CanvasRenderingContext2D, X: number, Y: number, dir: number, frameN: number, alpha: number): boolean {
  if (!spritesReady()) return false;
  return drawSprite(g, frameN % 20 < 10 ? 'plane-shadow1' : 'plane-shadow2', X, Y, { flip: dir < 0, ay: 14, scale: 0.6, alpha });
}

/** Paraquedas aberto com a parte de baixo em (X, Y). */
export function drawCanopy(g: CanvasRenderingContext2D, X: number, Y: number, team: number, small = false): boolean {
  if (!spritesReady()) return false;
  return drawSprite(g, 'para-empty', X, Y, { tint: team < 0 ? 2 : teamTint(team), scale: small ? 0.75 : 1 });
}

/** Paraquedista de fuzil inteiro (velame + soldado), pes em (X, Y). */
export function drawParaSoldier(g: CanvasRenderingContext2D, X: number, Y: number, team: number): boolean {
  if (!spritesReady()) return false;
  return drawSprite(g, 'para-soldier', X, Y + 2, { tint: teamTint(team) });
}

/** Caixa descendo de paraquedas listrado, base em (X, Y). */
export function drawParaCrate(g: CanvasRenderingContext2D, X: number, Y: number): boolean {
  if (!spritesReady()) return false;
  return drawSprite(g, 'para-crate', X, Y + 2, { scale: 0.8 });
}

/** Paraquedas murcho no chao depois do pouso. */
export function drawLandedChute(g: CanvasRenderingContext2D, X: number, Y: number, team: number, facing: number, alpha: number): boolean {
  if (!spritesReady()) return false;
  return drawSprite(g, 'para-landed', X, Y + 1, { tint: teamTint(team), flip: facing < 0, scale: 0.7, alpha });
}

/** Caixa do aviao com a base em (X, Y + 1). So os tipos que tem desenho. */
export function drawCrateSprite(g: CanvasRenderingContext2D, type: string, X: number, Y: number): boolean {
  if (!spritesReady()) return false;
  const CR: Readonly<Record<string, readonly [string, number]>> = {
    med: ['crate-health', 1],
    trap: ['crate-health2', 1],
    parts: ['crate-tools', 1],
    rope: ['i-rope', 0.8],
    ammo: ['x-ammobox', 0.6],
    para: ['crate-weapon', 1],
    gold: ['crate-weapon2', 1],
    jetpack: ['i-backpack', 1],
    shovel: ['fx-shovel', 0.55],
  };
  const c = CR[type];
  if (!c) return false;
  return drawSprite(g, c[0], X, Y + 2, { scale: c[1] });
}

/** Mochila a jato nas costas, base em (X, Y). */
export function drawBackpack(g: CanvasRenderingContext2D, X: number, Y: number, facing: number): boolean {
  if (!spritesReady()) return false;
  return drawSprite(g, 'i-backpack', X, Y, { flip: facing < 0, scale: 0.6 });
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
      return at(frameN % 8 < 4 ? 'p-grenade' : 'p-grenade-spin', frameN * 0.25, 0.7);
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
    case 'bomb':
      // bomba do aviao do radio: tambem vem de bico para baixo
      return at('p-bomb', ang - Math.PI / 2);
    case 'missile':
      // o desenho ja vem caindo de bico para baixo
      return at('p-missile', ang - Math.PI / 2);
    default:
      return false;
  }
}

/** Bala correndo pelo risco do tiro. Centro em (X, Y). */
export function drawBullet(g: CanvasRenderingContext2D, X: number, Y: number, ang: number): boolean {
  if (!spritesReady()) return false;
  return drawSprite(g, 'p-bullet', X, Y, { ax: 7, ay: 6, rot: ang, scale: 0.5 });
}
