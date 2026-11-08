/**
 * Objetos vivos das telas novas: ralo e patos da banheira, mangueira do
 * jardim, trenzinho e chave do trilho, velas e baloes da festa, grampeador da
 * escrivaninha, caixa-surpresa e lanterna do sotao, passaro do ninho, ima da
 * garagem e a cela do modo Resgate. Tambem o chao especial: lama, sabonete,
 * oleo, cola e teia. Numeros em data/gadgets.ts.
 */

import { G, WORLD_W } from '../data/constants';
import {
  BALLOON,
  BATH,
  CANDLE,
  CELL,
  HOSE,
  JACK,
  MAGNET,
  NEST,
  SLIDE_PX,
  STAPLER,
  TRAIN,
} from '../data/gadgets';
import { AIR, MUD, RUBBER, SLIPPERY, STICKY, WEB, type Material } from '../data/materials';
import { ROLES, TEAM_NAMES, type RoleId } from '../data/roles';
import { emit, hurt } from './combat';
import { part, rand, tracerFx } from './fx';
import { makeUnit } from './levels';
import { walkStep } from './physics';
import { clamp, type Rng } from './rng';
import { markDirty, matAt } from './terrain';
import type { Gadget, GadgetKind, Pond, Unit, World } from './types';

/** Cria um objeto pronto para o mundo. */
export function makeGadget(kind: GadgetKind, x: number, y: number, dir: 1 | -1 = 1, on = false): Gadget {
  return { kind, x, y, on, t: 0, dir, uid: -1, used: false, tx: x, ty: y, hit: [], px: x, py: y };
}

/** Quem pode ser pego por um objeto: soldado vivo, fora da lata e do tanque. */
function exposed(u: Unit): boolean {
  return u.alive && !u.hidden && u.inTank < 0 && u.placed;
}

/* ------------------------------------------------------------ chao especial */

/** Material debaixo do pe. */
export function floorMat(w: World, u: Unit): Material {
  const y = Math.floor(u.y) + 1;
  for (const dx of [0, -u.hw, u.hw]) {
    const m = matAt(w.terrain, u.x + dx, y);
    if (m !== AIR) return m;
  }
  return AIR;
}

/** Grudado na cola (pisando) ou na teia (encostando). */
export function stuck(w: World, u: Unit): boolean {
  if (!u.alive || u.inTank >= 0 || ROLES[u.role].vehicle) return false;
  if (u.grounded && STICKY.has(floorMat(w, u))) return true;
  for (let y = Math.floor(u.y - u.hh); y <= u.y; y += 2) {
    for (let x = Math.floor(u.x - u.hw); x <= u.x + u.hw; x++) {
      if (matAt(w.terrain, x, y) === WEB) return true;
    }
  }
  return false;
}

/** Lama debaixo do pe: anda devagar. */
export function muddy(w: World, u: Unit): boolean {
  return u.grounded && floorMat(w, u) === MUD;
}

/** Depois de um passo no sabonete ou no oleo, o soldado desliza mais um pouco. */
export function slipAfterStep(w: World, u: Unit, dir: 1 | -1): void {
  if (u.grounded && SLIPPERY.has(floorMat(w, u))) u.slide = dir * SLIDE_PX;
}

/** Deslizando: anda sozinho enquanto estiver no chao liso. */
export function stepSlide(w: World, u: Unit): void {
  const s = u.slide ?? 0;
  if (s === 0) return;
  if (!u.alive || !u.grounded || u.inTank >= 0 || u.hidden || !SLIPPERY.has(floorMat(w, u))) {
    u.slide = 0;
    return;
  }
  const dir: 1 | -1 = s > 0 ? 1 : -1;
  if (!walkStep(w, u, dir)) {
    u.slide = 0;
    return;
  }
  u.moving = true;
  const left = Math.abs(s) - u.spd;
  u.slide = left <= 0 ? 0 : dir * left;
  if (w.frame % 6 === 0) part(w, u.x - dir * 3, u.y, -dir * 0.3, -0.4, [240, 240, 255], 16, G, 1);
}

/* ------------------------------------------------------------- banheira */

function pondAt(w: World, x: number): Pond | undefined {
  return w.ponds.find((p) => x >= p.x0 && x <= p.x1);
}

/** Apaga o pato e carimba de novo na linha d'agua, levando quem esta em cima. */
export function floatDuck(w: World, g: Gadget, level: number, drift: number): void {
  const p = pondAt(w, g.x);
  const hw = BATH.duckW / 2;
  const oldTop = Math.round(g.y - BATH.duckH + 2);
  const nx = p ? clamp(g.x + drift, p.x0 + hw + 2, p.x1 - hw - 2) : g.x;
  const ny = level;
  const top = Math.round(ny - BATH.duckH + 2);
  const riders = w.units.filter(
    (u) => exposed(u) && Math.abs(u.x - g.x) <= hw + 1 && Math.abs(u.y - (oldTop - 1)) < 3,
  );
  const t = w.terrain;
  const W = WORLD_W;
  for (let y = oldTop - 1; y <= oldTop + BATH.duckH; y++) {
    for (let x = Math.floor(g.x - hw - 1); x <= g.x + hw + 1; x++) {
      if (x >= 0 && x < W && y >= 0 && t[y * W + x] === RUBBER) t[y * W + x] = AIR;
    }
  }
  markDirty(w, g.x - hw - 2, oldTop - 2, g.x + hw + 2, oldTop + BATH.duckH + 1);
  for (let y = top; y < top + BATH.duckH; y++) {
    for (let x = Math.round(nx - hw); x < nx + hw; x++) {
      if (x >= 0 && x < W && y >= 0 && t[y * W + x] === AIR) t[y * W + x] = RUBBER;
    }
  }
  markDirty(w, nx - hw - 2, top - 2, nx + hw + 2, top + BATH.duckH + 1);
  for (const u of riders) {
    u.x += nx - g.x;
    u.y = top - 1;
  }
  g.x = nx;
  g.y = ny;
  g.px = nx;
  g.py = ny;
}

/** Ralo aberto esvazia; fechado, a torneira enche. Os patos sobem e descem. */
function bathTurn(w: World, g: Gadget): void {
  const p = pondAt(w, g.x);
  if (!p) return;
  const before = p.level;
  p.level = g.on ? Math.min(BATH.low, p.level + BATH.drain) : Math.max(BATH.high, p.level - BATH.fill);
  if (p.level !== before) {
    emit(w, { kind: 'banner', text: g.on ? 'RALO ABERTO: A ÁGUA ESTÁ BAIXANDO' : 'TORNEIRA ABERTA: A ÁGUA SOBE!' });
    emit(w, { kind: 'sfx', name: 'splash' });
  }
  const drift = Math.round(w.wind * BATH.duckDrift);
  for (const d of w.gadgets) if (d.kind === 'duck') floatDuck(w, d, p.level, drift);
}

/* ---------------------------------------------------------------- comeco da vez */

/** No comeco de cada vez: agua da banheira, trem, passaro e ima. */
export function gadgetsTurnStart(w: World, rng: Rng): void {
  for (const g of w.gadgets) {
    switch (g.kind) {
      case 'drain':
        bathTurn(w, g);
        break;
      case 'train':
        // a primeira vez de cada um e sem trem: ninguem e atropelado antes de jogar
        if (!g.on && w.turnN > 2) {
          g.on = true;
          g.dir = g.dir === 1 ? -1 : 1;
          g.x = g.dir === 1 ? -TRAIN.half * 2 : WORLD_W + TRAIN.half * 2;
          g.hit = [];
          emit(w, { kind: 'banner', text: 'PIUÍ! O TREM VEM AÍ: SAIA DO TRILHO' });
          emit(w, { kind: 'sfx', name: 'whistle' });
        }
        break;
      case 'nest':
        nestTurn(w, g, rng);
        break;
      case 'magnet':
        if (g.on) magnetTurn(w, g);
        break;
      default:
        break;
    }
  }
}

function nestTurn(w: World, g: Gadget, rng: Rng): void {
  if (g.used || g.on) return;
  let best: Unit | null = null;
  let bd: number = NEST.reach;
  for (const u of w.units) {
    if (!exposed(u) || ROLES[u.role].vehicle) continue;
    const d = Math.hypot(u.x - g.x, u.y - g.y);
    if (d <= bd) {
      bd = d;
      best = u;
    }
  }
  if (!best) return;
  g.on = true;
  g.uid = best.id;
  g.t = NEST.frames;
  g.tx = rng.range(24, WORLD_W - 24);
  g.px = g.x;
  g.py = g.y;
  emit(w, { kind: 'banner', text: `O PÁSSARO PEGOU ${best.name.toUpperCase()}!` });
  emit(w, { kind: 'sfx', name: 'whoosh' });
}

/** Puxa com walkStep para nao atravessar parede. */
function pull(w: World, body: { x: number; y: number; hw: number; hh: number; spd: number; step: number }, toX: number, max: number): number {
  let moved = 0;
  const dir: 1 | -1 = toX > body.x ? 1 : -1;
  const s = body.spd;
  body.spd = 1;
  while (moved < max && Math.abs(toX - body.x) > 8) {
    if (!walkStep(w, body, dir)) break;
    moved++;
  }
  body.spd = s;
  return moved;
}

function magnetTurn(w: World, g: Gadget): void {
  let any = false;
  for (const t of w.tanks) {
    if (!t.alive || Math.abs(t.x - g.x) > MAGNET.reach) continue;
    const body = { x: t.x, y: t.y, hw: 12, hh: 10, spd: 1, step: 3 };
    if (pull(w, body, g.x, MAGNET.tankPull) > 0) {
      t.x = body.x;
      t.y = body.y;
      any = true;
    }
  }
  for (const u of w.units) {
    if (!exposed(u) || !u.grounded || Math.abs(u.x - g.x) > MAGNET.unitReach) continue;
    if (pull(w, u, g.x, MAGNET.unitPull) > 0) any = true;
  }
  if (any) emit(w, { kind: 'banner', text: 'O ÍMÃ PUXOU OS CAPACETES E O TANQUE!' });
}

/* ---------------------------------------------------------------- todo quadro */

/** Antes da fisica: trem, mangueira, velas, baloes, passaro, ima, caixa e cela. */
export function stepGadgets(w: World): void {
  // a setinha so conta o tempo com a partida rolando (nao na arrumacao nem no briefing)
  if (w.hint && w.hint.t > 0 && (w.phase === 'aim' || w.phase === 'fire')) w.hint.t--;
  for (const g of w.gadgets) {
    switch (g.kind) {
      case 'train':
        stepTrain(w, g);
        break;
      case 'hose':
        stepHose(w, g);
        break;
      case 'candle':
        stepCandle(w, g);
        break;
      case 'balloon':
        stepBalloon(w, g);
        break;
      case 'nest':
        stepNest(w, g);
        break;
      case 'magnet':
        stepMagnet(w, g);
        break;
      case 'jack':
        stepJack(w, g);
        break;
      case 'cell':
        stepCell(w, g);
        break;
      default:
        if (g.t > 0) g.t--;
        break;
    }
  }
}

function stepTrain(w: World, g: Gadget): void {
  if (!g.on) return;
  const prev = g.x;
  g.x += g.dir * TRAIN.speed;
  const sw = w.gadgets.find((s) => s.kind === 'switch' && s.on);
  if (sw && (prev - sw.x) * (g.x - sw.x) <= 0) {
    g.on = false;
    emit(w, { kind: 'banner', text: 'TREM DESVIADO NA CHAVE!' });
    return;
  }
  if (g.x < -TRAIN.half * 3 || g.x > WORLD_W + TRAIN.half * 3) {
    g.on = false;
    return;
  }
  for (const u of w.units) {
    if (!exposed(u) || g.hit.includes(u.id)) continue;
    if (Math.abs(u.x - g.x) > TRAIN.half || Math.abs(u.y - g.ty) > TRAIN.reachY) continue;
    g.hit.push(u.id);
    hurt(w, u, TRAIN.dmg, { kind: 'crush', role: 'esmagado' });
    u.vx = g.dir * TRAIN.knockX;
    u.vy = TRAIN.knockY;
    u.grounded = false;
    emit(w, { kind: 'banner', text: 'ATROPELADO PELO TREM!' });
    emit(w, { kind: 'sfx', name: 'thud' });
  }
  if (w.frame % 4 === 0) part(w, g.x - g.dir * TRAIN.half, g.ty - 22, rand(-0.2, 0.2), -0.5, [220, 220, 220], 40, -0.01, 2, 3);
}

function stepHose(w: World, g: Gadget): void {
  if (!g.on) return;
  if (--g.t <= 0) g.on = false;
  if (w.frame % 2 === 0) {
    for (const u of w.units) {
      if (!exposed(u) || !u.grounded) continue;
      const dx = (u.x - g.x) * g.dir;
      if (dx <= 0 || dx > HOSE.reach || Math.abs(u.y - g.y) > HOSE.cone) continue;
      walkStep(w, u, g.dir);
      u.burn = 0;
    }
  }
  if (w.frame % 2 === 0) part(w, g.x + g.dir * 6, g.y - 6, g.dir * rand(2, 3.4), rand(-1.4, -0.4), [150, 200, 255], 40, G, 1);
}

function stepCandle(w: World, g: Gadget): void {
  if (!g.on) return;
  const fy = g.y - CANDLE.h - 2;
  for (const u of w.units) {
    if (!exposed(u) || u.burn > 0) continue;
    if (Math.abs(u.x - g.x) > u.hw + 2 || u.y - u.hh > fy || u.y < fy) continue;
    u.burn = CANDLE.burn;
    emit(w, { kind: 'banner', text: 'QUEIMOU NA VELA!' });
    emit(w, { kind: 'sfx', name: 'flame' });
  }
}

function popBalloon(w: World, g: Gadget): void {
  const u = g.uid >= 0 ? w.units[g.uid] : undefined;
  g.used = true;
  g.on = false;
  g.uid = -1;
  if (u && u.alive) {
    u.para = true;
    u.vy = 0.4;
  }
  emit(w, { kind: 'banner', text: 'POF! O BALÃO ESTOUROU' });
  emit(w, { kind: 'sfx', name: 'pew' });
}

function stepBalloon(w: World, g: Gadget): void {
  if (g.used) return;
  if (!g.on) {
    for (const u of w.units) {
      if (!exposed(u) || ROLES[u.role].vehicle || u.para || w.flight?.uid === u.id) continue;
      if (Math.abs(u.x - g.x) > BALLOON.grab || u.y < g.y - BALLOON.height || u.y > g.y + 2) continue;
      g.on = true;
      g.uid = u.id;
      g.t = BALLOON.frames;
      emit(w, { kind: 'banner', text: `${u.name.toUpperCase()} PEGOU O BALÃO!` });
      emit(w, { kind: 'sfx', name: 'boing' });
      break;
    }
    return;
  }
  const u = w.units[g.uid];
  if (!u || !u.alive || u.inTank >= 0 || --g.t <= 0 || u.y - u.hh < 18) {
    popBalloon(w, g);
    return;
  }
  u.vy = BALLOON.lift - G;
  u.vx = w.wind * 0.12;
  u.grounded = false;
  g.px = u.x;
  g.py = u.y - u.hh - 10;
}

function stepNest(w: World, g: Gadget): void {
  if (!g.on) return;
  const u = w.units[g.uid];
  if (!u || !u.alive || u.inTank >= 0 || u.hidden) {
    g.on = false;
    g.uid = -1;
    g.px = g.x;
    g.py = g.y;
    return;
  }
  g.t--;
  const swoop = NEST.frames - g.t < 24;
  if (swoop) {
    g.px += (u.x - g.px) * 0.25;
    g.py += (u.y - u.hh - g.py) * 0.25;
    return;
  }
  g.px += clamp(g.tx - g.px, -2, 2);
  g.py += clamp(NEST.flyY - g.py, -1.5, 1.5);
  u.x = g.px;
  u.y = g.py + u.hh + 2;
  u.vx = 0;
  u.vy = -G;
  u.grounded = false;
  if (Math.abs(g.tx - g.px) < 3 || g.t <= 0) dropFromBird(w, g, u);
}

function dropFromBird(w: World, g: Gadget, u: Unit): void {
  g.on = false;
  g.uid = -1;
  u.para = true;
  u.vy = 0.4;
  g.px = g.x;
  g.py = g.y;
  emit(w, { kind: 'banner', text: 'O PÁSSARO SOLTOU! PARAQUEDAS ABERTO' });
}

function stepMagnet(w: World, g: Gadget): void {
  if (!g.on) return;
  for (const p of w.projs) {
    if (p.type !== 'grenade') continue;
    const dx = g.x - p.x;
    const dy = g.y - p.y;
    if (Math.hypot(dx, dy) > MAGNET.reach) continue;
    p.vx += Math.sign(dx) * MAGNET.pull;
    p.vy += Math.sign(dy) * MAGNET.pull * 0.6;
  }
}

function springJack(w: World, g: Gadget): void {
  g.used = true;
  g.t = 50;
  for (const u of w.units) {
    if (!exposed(u)) continue;
    const dx = u.x - g.x;
    if (Math.abs(dx) > JACK.r || Math.abs(u.y - g.y) > JACK.r) continue;
    hurt(w, u, JACK.dmg, { kind: 'boom', role: 'queda' });
    u.vx = (dx >= 0 ? 1 : -1) * JACK.push;
    u.vy = -JACK.push;
    u.grounded = false;
  }
  emit(w, { kind: 'banner', text: 'CAIXA-SURPRESA! BOING!' });
  emit(w, { kind: 'sfx', name: 'boing' });
}

function stepJack(w: World, g: Gadget): void {
  if (g.t > 0) g.t--;
  if (g.used || (w.phase !== 'aim' && w.phase !== 'fire')) return;
  if (w.units.some((u) => exposed(u) && Math.abs(u.x - g.x) <= JACK.trigger && Math.abs(u.y - g.y) < 16)) springJack(w, g);
}

/** Abre a cela: o prisioneiro entra no time de quem chegou primeiro. */
export function rescue(w: World, g: Gadget, team: 0 | 1): Unit {
  g.used = true;
  const role: RoleId = g.role ?? 'rifle';
  const nu = makeUnit(w.units.length, team, role, g.x, g.y, { name: `Recruta ${ROLES[role].nome}` });
  nu.facing = team === 0 ? 1 : -1;
  w.units.push(nu);
  w.hint = null;
  emit(w, { kind: 'banner', text: `RESGATADO! O RECRUTA ENTROU NO TIME ${TEAM_NAMES[team]}` });
  emit(w, { kind: 'sfx', name: 'heal' });
  return nu;
}

function stepCell(w: World, g: Gadget): void {
  if (g.used || (w.phase !== 'aim' && w.phase !== 'fire')) return;
  for (const u of w.units) {
    if (!exposed(u) || ROLES[u.role].vehicle) continue;
    if (Math.abs(u.x - g.x) <= CELL.reach && Math.abs(u.y - g.y) <= 14) {
      rescue(w, g, u.team);
      return;
    }
  }
}

/* ------------------------------------------------------------- explosoes */

/** Uma explosao em (x, y) de raio r: liga, apaga, estoura ou espanta os objetos. */
export function gadgetsBoom(w: World, x: number, y: number, r: number): void {
  for (const g of w.gadgets) {
    const near = (gx: number, gy: number, extra = 0): boolean => Math.hypot(gx - x, gy - y) <= r + extra;
    switch (g.kind) {
      case 'drain':
        if (near(g.x, g.y, 8)) {
          g.on = !g.on;
          emit(w, { kind: 'banner', text: g.on ? 'TAMPA DO RALO ARRANCADA!' : 'RALO TAMPADO DE NOVO!' });
        }
        break;
      case 'hose':
        if (near(g.x, g.y - 4, 6)) {
          g.on = true;
          g.t = HOSE.frames;
          emit(w, { kind: 'banner', text: 'A MANGUEIRA ESTOUROU: ÁGUA!' });
          emit(w, { kind: 'sfx', name: 'splash' });
        }
        break;
      case 'switch':
        if (near(g.x, g.y - 4, 6)) {
          g.on = !g.on;
          emit(w, { kind: 'banner', text: g.on ? 'CHAVE DO TRILHO: DESVIO LIGADO' : 'CHAVE DO TRILHO: CAMINHO LIVRE' });
          emit(w, { kind: 'sfx', name: 'clack' });
        }
        break;
      case 'candle':
        if (g.on && near(g.x, g.y - CANDLE.h, 4)) {
          g.on = false;
          emit(w, { kind: 'banner', text: 'VELA APAGADA!' });
        }
        break;
      case 'balloon':
        if (!g.used && (near(g.px, g.on ? g.py : g.y - BALLOON.height, 6) || (!g.on && near(g.x, g.y)))) popBalloon(w, g);
        break;
      case 'stapler':
        if (g.t <= 0 && near(g.x, g.y - 3, 6)) staple(w, g);
        break;
      case 'jack':
        if (!g.used && near(g.x, g.y - 6, 4)) springJack(w, g);
        break;
      case 'lamp':
        if (!g.used && near(g.x, g.y - 8, 2)) {
          g.used = true;
          emit(w, { kind: 'banner', text: 'LANTERNA QUEBRADA: FICOU MAIS ESCURO' });
        }
        break;
      case 'nest':
        if (!g.used && near(g.px, g.py, NEST.scareR)) {
          g.used = true;
          const u = g.on ? w.units[g.uid] : undefined;
          if (u) dropFromBird(w, g, u);
          g.on = false;
          emit(w, { kind: 'banner', text: 'PÁSSARO ESPANTADO! O NINHO FICOU VAZIO' });
        }
        break;
      case 'magnet':
        if (g.on && near(g.x, g.y, 8)) {
          g.on = false;
          emit(w, { kind: 'banner', text: 'ÍMÃ DESLIGADO!' });
          emit(w, { kind: 'sfx', name: 'clack' });
        }
        break;
      default:
        break;
    }
  }
}

/** Grampeador atingido: dispara grampos rente a mesa, para a frente. */
function staple(w: World, g: Gadget): void {
  g.t = 30;
  emit(w, { kind: 'banner', text: 'O GRAMPEADOR DISPAROU!' });
  emit(w, { kind: 'sfx', name: 'clack' });
  for (let k = 0; k < STAPLER.shots; k++) {
    const y = g.y - 3 - k * 2;
    tracerFx(w, g.x + g.dir * 8, y, g.x + g.dir * STAPLER.reach, y, 8, '#d0d8e0');
  }
  for (const u of w.units) {
    if (!exposed(u)) continue;
    const dx = (u.x - g.x) * g.dir;
    if (dx <= 4 || dx > STAPLER.reach || Math.abs(u.y - g.y) > STAPLER.band) continue;
    hurt(w, u, STAPLER.dmg, { kind: 'bullet', role: 'queda' });
  }
}
