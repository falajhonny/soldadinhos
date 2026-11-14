/**
 * Fisica em pixels por quadro a 60 Hz. Especificacao secao 6.
 * Colisao por amostragem de pontos no bitmap; movimentos rapidos em subpassos
 * de no maximo 1 px. Nenhum motor de fisica externo.
 */

import {
  G,
  FALL_DAMAGE_MUL,
  FALL_DAMAGE_VY,
  FRICTION_DRY,
  FRICTION_RAIN,
  MAX_FALL_UNIT,
  MUZZLE_LEN,
  MUZZLE_Y,
  PARA_TRIGGER_VY,
  PARA_VY_ACC,
  PARA_VY_MAX,
  PARA_WIND,
  PARA_WIND_LERP,
  VX_EPSILON,
  WORLD_H,
  WORLD_W,
} from '../data/constants';
import { ROLES, type ProjectileType } from '../data/roles';
import { DOCTRINE_VALUES } from '../data/doctrines';
import { clamp } from './rng';
import { matAt, normalAt, solid, waterY } from './terrain';
import { MUD } from '../data/materials';
import { part, rand } from './fx';
import type { Projectile, Unit, World } from './types';
import { inBoss } from './bossBody';

/** Algo com posicao e hitbox, suficiente para o teste de colisao. */
export interface Body {
  x: number;
  y: number;
  hw: number;
  hh: number;
  spd?: number;
  step?: number;
}

/**
 * O corpo encosta em terreno solido?
 * Checa x +- hw em quatro alturas: topo, 2/3, 1/3 e o pe.
 */
export function bodyHits(w: World, x: number, y: number, hw = 2, hh = 16): boolean {
  const oys = [-hh, -Math.round(hh * 0.66), -Math.round(hh * 0.33), -1];
  const oxs = hw > 4 ? [-hw, 0, hw] : [-hw, hw];
  for (const oy of oys) {
    for (const ox of oxs) {
      if (solid(w.terrain, x + ox, y + oy)) return true;
    }
  }
  return false;
}

/** Ha chao logo abaixo do corpo? */
export function onGround(w: World, x: number, y: number, hw = 2): boolean {
  const iy = Math.floor(y);
  return (
    solid(w.terrain, x - hw, iy + 1) ||
    solid(w.terrain, x, iy + 1) ||
    solid(w.terrain, x + hw, iy + 1)
  );
}

/**
 * Um passo de caminhada: sobe degraus de ate `step` px e desce ate 3 px.
 * Muta `body`. Devolve false quando a parede nao deixa passar.
 */
export function walkStep(w: World, body: Body, dir: 1 | -1): boolean {
  const nx = body.x + dir * (body.spd ?? 0.6);
  const maxUp = body.step ?? 3;
  for (let up = 0; up <= maxUp; up++) {
    if (!bodyHits(w, nx, body.y - up, body.hw, body.hh)) {
      body.x = nx;
      body.y -= up;
      if (up === 0) {
        // desce o degrau se ficou no ar
        for (let d = 0; d < 3; d++) {
          if (onGround(w, body.x, body.y, body.hw)) break;
          body.y++;
        }
      }
      return true;
    }
  }
  return false;
}

/** Esta encostado numa escada do engenheiro? */
export function onLadder(w: World, u: Pick<Unit, 'x' | 'y'>): boolean {
  return !!w.ladders?.some((l) => Math.abs(u.x - l.x) <= 5 && u.y <= l.y + 1 && u.y >= l.y - l.h - 1);
}

/** Atrito do chao conforme o clima. */
export function groundFriction(w: World): number {
  return w.weather === 'chuva' ? FRICTION_RAIN : FRICTION_DRY;
}

/** Direcao de mira (dx, dy) a partir do lado e do angulo em graus. */
export function aimDir(facing: 1 | -1, aimDeg: number): { dx: number; dy: number } {
  const a = (aimDeg * Math.PI) / 180;
  return { dx: Math.cos(a) * facing, dy: -Math.sin(a) };
}

/** Boca da arma de uma unidade. */
export function muzzle(
  u: Pick<Unit, 'x' | 'y'>,
  facing: 1 | -1,
  aimDeg: number,
  len = MUZZLE_LEN,
): { x: number; y: number; dx: number; dy: number } {
  const { dx, dy } = aimDir(facing, aimDeg);
  return { x: u.x + facing * 2 + dx * len, y: u.y + MUZZLE_Y + dy * len, dx, dy };
}

/** Um ponto esta numa zona molhada por irrigador? */
export function wetAt(w: World, x: number): boolean {
  return w.wets.some((z) => x >= z.x0 && x <= z.x1);
}

/** Restituicao do quique conforme o chao e o clima. */
function restitution(w: World, x: number, y: number): number {
  // lama: a granada afunda e quase nao quica
  if (matAt(w.terrain, x, y + 2) === MUD) return 0.04;
  if (wetAt(w, x)) return 0.12;
  if (w.weather === 'chuva') return 0.3;
  return 0.5;
}

/** Algum corpo (unidade, estrutura, tanque, lata, objeto) ocupa (x, y)? */
export function hitBodies(w: World, p: { age: number; owner: number }, x: number, y: number): boolean {
  for (const u of w.units) {
    if (!u.alive || u.hidden || u.inTank >= 0) continue;
    if (p.age <= 8 && u.id === p.owner) continue;
    if (Math.abs(u.x - x) <= u.hw + 1 && y >= u.y - u.hh && y <= u.y + 1) return true;
  }
  for (const s of w.structs) {
    if (s.alive && Math.abs(s.x - x) <= 7 && y >= s.y - 12 && y <= s.y + 1) return true;
  }
  for (const t of w.tanks) {
    if (!t.alive || t.state === 'buried') continue;
    if (p.age <= 8 && t.driver === p.owner) continue;
    if (Math.abs(t.x - x) <= 12 && y >= t.y - 15 && y <= t.y + 1) return true;
  }
  if (w.hide?.alive && Math.abs(w.hide.x - x) <= 7 && y >= w.hide.y - 15 && y <= w.hide.y + 1) {
    return true;
  }
  for (const q of w.props) {
    if (q.alive && Math.abs(q.x - x) <= q.w / 2 && y >= q.y - q.h && y <= q.y + 1) return true;
  }
  return inBoss(w, x, y, 1);
}

/** Resultado de um passo de projetil. */
export type ProjStep = 'boom' | 'water' | 'gone' | null;

/**
 * Avanca um projetil um quadro. Muta `p`.
 * Esta e a mesma funcao que a CPU usa para simular tiros, por isso nao emite
 * eventos nem toca em nada fora de `p`.
 */
export function stepProj(w: World, p: Projectile, wind: number): ProjStep {
  p.age++;

  if (p.type === 'grenade' || p.type === 'medkit') {
    p.vy += G;
    p.hit = 0;
    const sp = Math.hypot(p.vx, p.vy);
    const n = Math.max(1, Math.ceil(sp));
    const rest = restitution(w, p.x, p.y);
    for (let i = 0; i < n; i++) {
      const nx = p.x + p.vx / n;
      const ny = p.y + p.vy / n;
      if (solid(w.terrain, nx, ny)) {
        const nr = normalAt(w.terrain, nx, ny);
        const dot = p.vx * nr.x + p.vy * nr.y;
        if (dot < 0) {
          p.vx -= 2 * dot * nr.x;
          p.vy -= 2 * dot * nr.y;
        }
        p.vx *= rest;
        p.vy *= rest;
        p.hit = sp;
        if (solid(w.terrain, p.x, p.y)) {
          p.x += nr.x;
          p.y += nr.y;
        }
        break;
      }
      p.x = nx;
      p.y = ny;
    }
    if (--p.fuse <= 0) return 'boom';
    if (p.y > waterY(w, p.x) + 2) return 'water';
    if (p.x < -40 || p.x > WORLD_W + 40) return 'gone';
    return null;
  }

  // projeteis que explodem no contato
  if (p.type === 'rocket') {
    p.vy += G * 0.55;
    p.vx += wind * 0.022 * p.wm;
  } else if (p.type === 'smissile') {
    p.vy += G * 0.5;
    p.vx += wind * 0.01 * p.wm;
  } else if (p.type === 'torpedo') {
    p.vy += G * 0.5;
  } else if (p.type === 'tshell') {
    p.vy += G * 0.6;
  } else if (p.type === 'mshell') {
    // granada de morteiro: sobe alto e cai quase reta, o vento empurra pouco
    p.vy += G * 0.75;
    p.vx += wind * 0.012 * p.wm;
  } else {
    // missil aereo do radio: cai reto, acelerando ate 5,5
    p.vy = Math.min(p.vy + 0.1, 5.5);
  }

  const sp = Math.hypot(p.vx, p.vy);
  const n = Math.max(1, Math.ceil(sp));
  for (let i = 0; i < n; i++) {
    const nx = p.x + p.vx / n;
    const ny = p.y + p.vy / n;
    if (solid(w.terrain, nx, ny) || hitBodies(w, p, nx, ny)) {
      p.x = nx;
      p.y = ny;
      return 'boom';
    }
    p.x = nx;
    p.y = ny;
  }
  if (p.y > waterY(w, p.x) + 2) return 'water';
  if (p.x < -60 || p.x > WORLD_W + 60) return 'gone';
  return null;
}

/** O que um raio encontrou primeiro. */
export interface RayHit {
  x: number;
  y: number
  unit?: Unit;
  structIndex?: number;
  tankIndex?: number;
  hide?: boolean;
  propIndex?: number;
  terrain?: number;
  none?: boolean;
  boss?: boolean;
}

/** Raycast com passo de 0,7 px, usado pelas armas de bala. */
export function raycast(
  w: World,
  sx: number,
  sy: number,
  dx: number,
  dy: number,
  range: number,
  ignoreUid: number,
  ignoreBoss = false,
): RayHit {
  for (let t = 0; t < range; t += 0.7) {
    const x = sx + dx * t;
    const y = sy + dy * t;
    if (!ignoreBoss && inBoss(w, x, y)) return { boss: true, x, y };
    for (const u of w.units) {
      if (!u.alive || u.hidden || u.inTank >= 0 || u.id === ignoreUid) continue;
      if (Math.abs(u.x - x) <= u.hw + 0.5 && y >= u.y - u.hh && y <= u.y) return { unit: u, x, y };
    }
    for (let i = 0; i < w.structs.length; i++) {
      const s = w.structs[i];
      if (s && s.alive && Math.abs(s.x - x) <= 7 && y >= s.y - 12 && y <= s.y) {
        return { structIndex: i, x, y };
      }
    }
    for (let i = 0; i < w.tanks.length; i++) {
      const tk = w.tanks[i];
      if (tk && tk.alive && tk.state !== 'buried' && Math.abs(tk.x - x) <= 12 && y >= tk.y - 15 && y <= tk.y) {
        return { tankIndex: i, x, y };
      }
    }
    if (w.hide?.alive && Math.abs(w.hide.x - x) <= 7 && y >= w.hide.y - 15 && y <= w.hide.y) {
      return { hide: true, x, y };
    }
    for (let i = 0; i < w.props.length; i++) {
      const q = w.props[i];
      if (q && q.alive && Math.abs(q.x - x) <= q.w / 2 && y >= q.y - q.h && y <= q.y) {
        return { propIndex: i, x, y };
      }
    }
    if (solid(w.terrain, x, y)) return { terrain: w.terrain[Math.floor(y) * WORLD_W + Math.floor(x)], x, y };
  }
  return { none: true, x: sx + dx * range, y: sy + dy * range };
}

/** Cria um projetil a partir de uma unidade, lado, angulo e forca. */
export function makeProj(
  w: World,
  u: Pick<Unit, 'x' | 'y' | 'id' | 'team' | 'role'>,
  type: ProjectileType,
  facing: 1 | -1,
  aimDeg: number,
  power: number,
  gold = false,
): Projectile {
  const def = ROLES[u.role];
  const speed = def.speed ?? 6;
  const windMul = w.teams[u.team].lastDocs.includes('cerco') ? DOCTRINE_VALUES.cercoWind : 1;
  const src = { team: u.team, role: u.role, gold, uid: u.id };
  const id = w.nextProjId++;

  if (type === 'smissile' || type === 'torpedo') {
    const d = aimDir(facing, aimDeg);
    const offY = type === 'torpedo' ? -12 : -9;
    const offLen = type === 'torpedo' ? 6 : 12;
    return {
      id,
      type,
      x: u.x + (type === 'torpedo' ? 0 : facing * 2) + d.dx * offLen,
      y: u.y + offY + d.dy * offLen,
      vx: d.dx * speed * power,
      vy: d.dy * speed * power,
      fuse: 9999,
      age: 0,
      owner: u.id,
      team: u.team,
      src,
      wm: windMul,
      trail: [],
    };
  }

  const m = muzzle(u, facing, aimDeg);
  const fuse = type === 'grenade' ? 150 : type === 'medkit' ? 100 : 9999;
  return {
    id,
    type,
    x: m.x,
    y: m.y,
    vx: m.dx * speed * power,
    vy: m.dy * speed * power,
    fuse,
    age: 0,
    owner: u.id,
    team: u.team,
    src,
    wm: windMul,
    trail: [],
  };
}

/** Missil aereo do radio: cai de y = -30 sobre o alvo. */
export function makeMissile(w: World, u: Unit, targetX: number, gold: boolean): Projectile {
  return {
    id: w.nextProjId++,
    type: 'missile',
    x: targetX,
    y: -30,
    vx: 0,
    vy: 2,
    fuse: 9999,
    age: 0,
    owner: u.id,
    team: u.team,
    src: { team: u.team, role: 'radio', gold, uid: u.id },
    wm: 1,
    trail: [],
  };
}

/**
 * Avanca uma unidade um quadro.
 * `onFallDamage` recebe o dano de queda: o core de combate decide o que fazer,
 * para que a fisica nao dependa de combat.ts.
 */
export function stepUnit(
  w: World,
  u: Unit,
  onFallDamage: (u: Unit, dmg: number) => void,
  onDrown: (u: Unit) => void,
  onParachute: (u: Unit) => void,
): void {
  if (u.drowned || !u.placed) return;
  // campos visuais do MVP (piscar, balao, comemoracao, recuo, antena)
  if (u.flash > 0) u.flash--;
  if (u.bubble > 0) u.bubble--;
  if (u.cheer > 0) u.cheer--;
  u.recoil = Math.max(0, u.recoil - 0.35);
  if (u.anim && --u.anim.t <= 0) u.anim = null;
  u.antV += -u.ant * 0.18 - u.vx * 0.25 + (u.moving ? Math.sin(u.hop * 2) * 0.3 : 0) + w.windVis * 0.04;
  u.antV *= 0.84;
  u.ant = clamp(u.ant + u.antV, -4, 4);
  if (u.cheerHop && u.grounded && u.vy === 0) u.cheerHop = false;
  if (u.jumpIn > 0 && --u.jumpIn === 0 && u.alive && u.grounded) {
    u.vy = -1.7;
    u.grounded = false;
    u.cheerHop = true;
  }

  if (u.inTank >= 0) {
    const t = w.tanks[u.inTank];
    if (t) {
      u.x = t.x;
      u.y = t.y;
      u.facing = t.facing;
      u.grounded = true;
    }
    return;
  }
  if (u.hidden && w.hide) {
    u.x = w.hide.x;
    u.y = w.hide.y;
    u.grounded = true;
    return;
  }
  if (!u.alive) u.deadT++;

  // queimadura apaga na agua
  if (u.burn > 0 && waterY(w, u.x) - u.y < 8) u.burn = 0;

  // paraquedas pessoal abre sozinho numa queda feia
  if (
    !u.grounded &&
    u.vy > PARA_TRIGGER_VY &&
    !u.para &&
    u.alive &&
    !ROLES[u.role].vehicle &&
    w.teams[u.team].inv.chute > 0
  ) {
    w.teams[u.team].inv.chute--;
    u.para = true;
    u.vy = 0.4;
    onParachute(u);
  }

  // submarino: flutua na lagoa em vez de afogar
  if (u.role === 'sub') {
    const wl = waterY(w, u.x);
    const open = !solid(w.terrain, u.x, wl + 1);
    if (!u.alive) {
      u.y = Math.min(u.y + 0.15, wl + 14);
      return;
    }
    if (open && u.y >= wl - 8) {
      u.y += (wl + 3 + Math.sin(w.frame * 0.05 + u.id) * 0.8 - u.y) * 0.2;
      u.grounded = true;
      u.vy = 0;
      u.vx *= 0.8;
      if (Math.abs(u.vx) > 0.05) {
        const nx = u.x + u.vx;
        if (subCanGo(w, u, nx)) u.x = nx;
        else u.vx = 0;
      }
      if (w.frame % 14 === 0) part(w, u.x - u.facing * 9, wl, rand(-0.2, 0.2), -0.2, [200, 230, 255], 14, 0, 1);
      return;
    }
  } else if (u.vest && u.alive && vestFloat(w, u)) {
    return;
  } else if (u.y > waterY(w, u.x) + 3) {
    onDrown(u);
    return;
  }

  if (u.para) {
    u.vy = Math.min(u.vy + PARA_VY_ACC, PARA_VY_MAX);
    u.vx += (w.windVis * PARA_WIND - u.vx) * PARA_WIND_LERP;
    u.x += u.vx;
    const ny = u.y + u.vy;
    if (onGround(w, u.x, ny) && ny > 0) {
      u.y = Math.floor(ny);
      u.para = false;
      u.vy = 0;
      u.vx = 0;
      u.grounded = true;
      w.events.push({ kind: 'sfx', name: 'thud' });
      for (let k = 0; k < 5; k++) part(w, u.x + rand(-4, 4), u.y, rand(-0.6, 0.6), rand(-0.6, -0.1), [170, 140, 100], 16, 0.03, 1);
    } else {
      u.y = ny;
    }
    u.x = clamp(u.x, 4, WORLD_W - 4);
    return;
  }

  const g = onGround(w, u.x, u.y, u.hw) || (u.alive && onLadder(w, u));
  if (g && u.vy >= 0) {
    u.grounded = true;
    u.vy = 0;
    u.vx *= groundFriction(w);
    if (Math.abs(u.vx) < VX_EPSILON) u.vx = 0;
  } else {
    u.grounded = false;
    u.vy = Math.min(u.vy + G, MAX_FALL_UNIT);
  }

  const tiltT = u.grounded ? 0 : clamp(u.vx * 0.18, -0.5, 0.5);
  u.tilt += (tiltT - u.tilt) * 0.25;
  if (u.spin && !u.grounded) u.rotS += u.spin;
  else if (u.grounded) {
    u.spin = 0;
    u.rotS = 0;
  }

  // movimento horizontal, com um degrau de 2 px de tolerancia
  if (u.vx !== 0) {
    const nx = u.x + u.vx;
    if (!bodyHits(w, nx, u.y, u.hw, u.hh)) {
      u.x = nx;
    } else if (u.grounded && !bodyHits(w, nx, u.y - 2, u.hw, u.hh)) {
      u.x = nx;
      u.y -= 2;
    } else {
      u.vx = -u.vx * 0.3;
    }
  }

  // movimento vertical em subpassos de no maximo 1 px
  if (!u.grounded) {
    const steps = Math.max(1, Math.ceil(Math.abs(u.vy)));
    for (let i = 0; i < steps; i++) {
      const ny = u.y + u.vy / steps;
      if (u.vy > 0 && onGround(w, u.x, ny, u.hw)) {
        u.y = Math.floor(ny);
        let k = 0;
        while (bodyHits(w, u.x, u.y, u.hw, u.hh) && k++ < 6) u.y--;
        if (u.vy > FALL_DAMAGE_VY && u.alive) {
          onFallDamage(u, (u.vy - FALL_DAMAGE_VY) * FALL_DAMAGE_MUL);
        }
        if (u.vy > 1.5) {
          for (let k = 0; k < 4; k++) part(w, u.x + rand(-4, 4), u.y, rand(-0.6, 0.6), rand(-0.6, -0.1), [170, 140, 100], rand(12, 22), 0.03, 1);
        }
        u.vy = 0;
        u.vx *= 0.3;
        u.grounded = true;
        break;
      }
      if (
        u.vy < 0 &&
        (solid(w.terrain, u.x, ny - u.hh - 1) ||
          solid(w.terrain, u.x - 2, ny - u.hh - 1) ||
          solid(w.terrain, u.x + 2, ny - u.hh - 1))
      ) {
        u.vy = 0;
        break;
      }
      u.y = ny;
    }
  }

  u.x = clamp(u.x, 1, WORLD_W - 2);
  if (u.y > WORLD_H + 20) u.y = WORLD_H + 20;
}

/** Na agua com o colete salva-vidas: boia na superficie e pode remar. */
function vestFloat(w: World, u: Unit): boolean {
  const wl = waterY(w, u.x);
  const deep = u.y > wl + 2;
  if (!deep && !(u.y >= wl - 1 && !onGround(w, u.x, u.y, u.hw))) return false;
  u.y = wl + 2;
  u.vy = 0;
  u.grounded = true;
  u.para = false;
  u.vx *= 0.8;
  if (Math.abs(u.vx) < 0.05) u.vx = 0;
  u.x = clamp(u.x + u.vx, 4, WORLD_W - 4);
  return true;
}

/** O submarino so navega dentro da mesma lagoa. */
export function subCanGo(w: World, u: Unit, nx: number): boolean {
  const wl = waterY(w, u.x);
  const w2 = waterY(w, nx);
  if (Math.abs(w2 - wl) > 3) return false;
  // basta ter agua por cima do chao (a enchente rasa da morte subita tambem vale)
  for (const ox of [-u.hw, 0, u.hw]) {
    if (solid(w.terrain, nx + ox, w2 + 1)) return false;
  }
  return true;
}

/** Tudo parou: o turno pode terminar. Especificacao secao 4. */
export function settled(w: World): boolean {
  const unitsOk = w.units.every(
    (u) =>
      // corpo voando depois da morte e so enfeite
      !u.alive ||
      u.drowned ||
      u.hidden ||
      u.inTank >= 0 ||
      !u.placed ||
      // paraquedista descendo devagar nao segura a troca de vez: continua caindo na proxima
      u.para ||
      // pulinho de comemoracao e so enfeite
      (u.cheerHop === true && Math.abs(u.vx) < 0.07) ||
      (u.role === 'sub' && !solid(w.terrain, u.x, waterY(w, u.x) + 3)) ||
      // boiando de colete
      (u.vest === true && u.y >= waterY(w, u.x) + 1 && Math.abs(u.vx) < 0.07) ||
      (!u.para && onGround(w, u.x, u.y, u.hw) && Math.abs(u.vx) < 0.07 && u.vy === 0),
  );
  const structsOk = w.structs.every((s) => !s.alive || onGround(w, s.x, s.y));
  const tanksOk = w.tanks.every((t) => !t.alive || t.grounded || t.state === 'buried');
  const propsOk = w.props.every((q) => !q.alive || q.vy === 0);
  return (
    unitsOk &&
    structsOk &&
    tanksOk &&
    propsOk &&
    w.projs.length === 0 &&
    w.burst === null &&
    w.flame === null &&
    w.flames.length === 0 &&
    w.balls.length === 0 &&
    w.delayed.length === 0 &&
    w.react === null &&
    w.retreat <= 0
  );
}

/** Passinho do MVP walk(): balanca o soldado e solta poeira a cada pisada. */
export function walkFx(w: World, u: Unit, dir: 1 | -1): void {
  u.hop += 0.28;
  if (Math.floor(u.hop / Math.PI) !== Math.floor((u.hop - 0.28) / Math.PI)) {
    part(w, u.x - dir * 3, u.y, rand(-0.3, 0.3) - dir * 0.3, rand(-0.5, -0.1), [180, 150, 110], 14, 0.02, 1);
  }
}

/**
 * Projetil disparado de um veiculo: granada de canhao do tanque ou missil do
 * submarino. Usado pelo disparo e pela simulacao da CPU.
 */
export function vehicleProj(
  w: World,
  u: Unit,
  t: World['tanks'][number],
  aimDeg: number,
  power: number,
  gold: boolean,
): Projectile {
  const d = aimDir(t.facing, aimDeg);
  const src = { team: u.team, role: t.kind === 'sub' ? ('sub' as const) : ('tank' as const), gold, uid: u.id };
  if (t.kind === 'sub') {
    return {
      id: w.nextProjId++,
      type: 'smissile',
      x: t.x + t.facing * 3 + d.dx * 8,
      y: t.y - 14 + d.dy * 8,
      vx: d.dx * SUB_SPEED * power,
      vy: d.dy * SUB_SPEED * power,
      fuse: 9999,
      age: 0,
      owner: u.id,
      team: u.team,
      src,
      wm: 1,
      trail: [],
    };
  }
  return {
    id: w.nextProjId++,
    type: 'tshell',
    x: t.x + t.facing * 4 + d.dx * 16,
    y: t.y - 13 + d.dy * 16,
    vx: d.dx * 7.5 * power,
    vy: d.dy * 7.5 * power,
    fuse: 9999,
    age: 0,
    owner: u.id,
    team: u.team,
    src,
    wm: 1,
    trail: [],
  };
}

/** Velocidade maxima do missil do submarino. */
const SUB_SPEED = 7;
