/**
 * Os chefes da campanha. Cada um tem a sua vez depois do turno caqui (fase
 * 'boss') e, alguns, um comportamento fora dela (o carrinho nao para quieto).
 *
 * - Gato: atravessa o mapa de uma borda a outra derrubando quem estiver no
 *   caminho. Quem esta na lata ou no tanque escapa.
 * - Aspirador: puxa soldados, caixas e migalhas para o bocal; quem tem algo
 *   solido entre si e o bocal fica.
 * - Robo de Pilha: blindagem que so granada abre; anda e atira laser.
 * - Carrinho de controle remoto: patrulha o tempo todo e, na vez dele,
 *   arranca pelo mapa saltando rampas e atropelando.
 * - Irmao mais velho: a mao pega um soldado e joga longe; na mesa, quem cair
 *   da borda esta fora.
 *
 * Tudo deterministico: o sorteio vem de w.rngState.
 */

import { G, WORLD_W } from '../data/constants';
import { BOSSES, BOSS_HITS, BOSS_TEAM } from '../data/bosses';
import { explode, hurt, emit, tankHurt } from './combat';
import { focus, part, rand, shake, tracerFx } from './fx';
import { makeProj, raycast, settled } from './physics';
import { ROLES } from '../data/roles';
import { Rng } from './rng';
import { carve, solid, surfaceAt, waterY } from './terrain';
import { bossBox, bossCenter } from './bossBody';
import type { Boss, Unit, World } from './types';

/** Onde o chefe apoia em x: chao ou agua, o que vier primeiro. */
export function restY(w: World, x: number): number {
  const ix = Math.max(0, Math.min(WORLD_W - 1, Math.round(x)));
  return Math.min(surfaceAt(w.terrain, ix), waterY(w, ix)) - 1;
}

/** Colunas com chao firme acima da linha de queda (mesa) e longe das bordas. */
function safeColumns(w: World, margin = 16): number[] {
  const out: number[] = [];
  const lim = (w.fallY ?? Infinity) - 2;
  for (let x = margin; x < WORLD_W - margin; x += 4) {
    if (surfaceAt(w.terrain, x) < Math.min(lim, waterY(w, x))) out.push(x);
  }
  return out;
}

/** Alvos do chefe: soldados verdes vivos, fora da lata e do tanque. */
function targets(w: World): Unit[] {
  return w.units.filter((u) => u.alive && u.team !== BOSS_TEAM && !u.hidden && u.inTank < 0 && u.placed);
}

/** Atropelo: dano e empurrao em quem encosta na caixa do chefe (uma vez por golpe). */
function ram(w: World, b: Boss, dmg: number, push: number, lift: number): void {
  const r = bossBox(b);
  for (const u of targets(w)) {
    if (b.hit.includes(u.id)) continue;
    if (u.x < r.x0 - 2 || u.x > r.x1 + 2 || u.y < r.y0 - 4 || u.y - u.hh > r.y1 + 2) continue;
    b.hit.push(u.id);
    hurt(w, u, dmg, { team: BOSS_TEAM, role: 'boss', kind: 'crush' });
    u.vx = b.facing * push;
    u.vy = -lift;
    u.grounded = false;
    u.para = false;
    shake(w, 3);
  }
  for (let i = 0; i < w.tanks.length; i++) {
    const t = w.tanks[i];
    if (!t || !t.alive || t.state === 'buried' || b.hit.includes(1000 + i)) continue;
    if (Math.abs(t.x - b.x) > (r.x1 - r.x0) / 2 + 10 || Math.abs(t.y - b.y) > 14) continue;
    b.hit.push(1000 + i);
    tankHurt(w, i, dmg * 0.6);
    t.vx = b.facing * push * 0.5;
    t.vy = -lift * 0.5;
    t.grounded = false;
  }
}

/* --------------------------------------------------------- fora da vez */

/**
 * Todo quadro: piscar, animacao, assentar no chao, a patrulha do carrinho e
 * a fuga depois de derrotado.
 */
export function stepBossIdle(w: World): void {
  const b = w.boss;
  if (!b) return;
  b.anim++;
  if (b.flash > 0) b.flash--;
  if (!b.alive) {
    // derrotado: vai embora de cena
    b.t++;
    if (b.id === 'irmao') b.y -= 2;
    else if (b.id === 'gato' || b.id === 'carrinho') b.x += 3 * (b.x > WORLD_W / 2 ? 1 : -1);
    return;
  }
  if (w.phase === 'boss') return;
  if (b.id === 'carrinho' && (w.phase === 'aim' || w.phase === 'fire')) {
    // patrulha: vai e volta perto do ponto onde estacionou
    const nx = b.x + b.facing * BOSS_HITS.patrol;
    const ny = restY(w, nx);
    const wall = ny < b.y - 6;
    if (wall || Math.abs(nx - b.tx) > 46 || nx < 14 || nx > WORLD_W - 14) b.facing = b.facing === 1 ? -1 : 1;
    else {
      b.x = nx;
      b.y = ny;
    }
    return;
  }
  // assenta no chao (o terreno embaixo pode ter sumido numa explosao)
  if (b.id !== 'irmao' || b.state === 'idle') {
    const gy = restY(w, b.x);
    if (b.y < gy) b.y = Math.min(gy, b.y + 3);
    else b.y = gy;
  }
}

/* ------------------------------------------------------------- a vez */

/** Comeca a vez do chefe: anuncio e camera nele. */
function begin(w: World, b: Boss, rng: Rng): void {
  const d = BOSSES[b.id];
  emit(w, { kind: 'banner', text: rng.pick(d.grito) });
  emit(w, { kind: 'sfx', name: 'alarm' });
  const c = bossCenter(b);
  focus(w, c.x, c.y, 90);
  b.hit = [];
  b.t = 0;
}

/**
 * Um quadro da vez do chefe. Devolve true quando ele acabou e tudo assentou;
 * ai a vez passa.
 */
export function stepBossTurn(w: World): boolean {
  const b = w.boss;
  if (!b || !b.alive) return settled(w);
  const rng = new Rng(w.rngState.seed);
  if (b.state === 'turn') {
    begin(w, b, rng);
    b.state = 'start';
  }
  let done = false;
  switch (b.id) {
    case 'gato':
      done = stepCat(w, b);
      break;
    case 'aspirador':
      done = stepVacuum(w, b);
      break;
    case 'robo':
      done = stepRobot(w, b, rng);
      break;
    case 'carrinho':
      done = stepCar(w, b, rng);
      break;
    case 'irmao':
      done = stepHand(w, b, rng);
      break;
  }
  b.t++;
  w.rngState = rng.save();
  if (done && settled(w)) {
    b.state = 'idle';
    b.t = 0;
    return true;
  }
  return false;
}

/* ----------------------------------------------------------------- gato */

function stepCat(w: World, b: Boss): boolean {
  if (b.state === 'start') {
    b.facing = b.x > WORLD_W / 2 ? -1 : 1;
    b.tx = b.facing === 1 ? WORLD_W - 26 : 26;
    b.state = 'run';
  }
  if (b.state === 'run') {
    b.x += b.facing * BOSS_HITS.catSpeed;
    b.y = restY(w, b.x);
    ram(w, b, BOSS_HITS.catHit, 3.2, 3);
    if (b.anim % 6 === 0) part(w, b.x - b.facing * 14, b.y, -b.facing * 0.6, -0.6, [170, 140, 100], 20, G, 1, 1);
    if ((b.facing === 1 && b.x >= b.tx) || (b.facing === -1 && b.x <= b.tx)) {
      b.x = b.tx;
      b.state = 'sit';
      b.t = 0;
      b.facing = b.facing === 1 ? -1 : 1;
    }
    return false;
  }
  return b.t > 30;
}

/* ------------------------------------------------------------ aspirador */

/** Bocal do aspirador, na ponta da mangueira. */
export function nozzle(b: Boss): { x: number; y: number } {
  return { x: b.x + b.facing * (BOSSES.aspirador.w / 2 + 16), y: b.y - 4 };
}

/** Alcance da protecao: algo solido ate essa distancia, entre o soldado e o bocal. */
const SHELTER = 48;

/** Algo solido colado no soldado, do lado do bocal, protege. */
export function sheltered(w: World, x: number, y: number, nx: number, ny: number): boolean {
  const d = Math.hypot(nx - x, ny - y) || 1;
  const ux = (nx - x) / d;
  const uy = (ny - y) / d;
  for (let t = 4; t < Math.min(SHELTER, d - 6); t += 2) {
    if (solid(w.terrain, x + ux * t, y + uy * t) && solid(w.terrain, x + ux * t, y + uy * t - 5)) return true;
  }
  return false;
}

function stepVacuum(w: World, b: Boss): boolean {
  if (b.state === 'start') {
    b.facing = targets(w).some((u) => u.x < b.x) ? -1 : 1;
    b.state = 'roll';
    b.t = 0;
  }
  if (b.state === 'roll') {
    // chega mais perto antes de ligar (ate uns 150 px do mais proximo)
    const near = Math.min(...targets(w).map((u) => Math.abs(u.x - b.x)), Infinity);
    const nx = b.x + b.facing;
    const ok = b.t < 80 && near > 150 && restY(w, nx) >= b.y - 4 && nx > 30 && nx < WORLD_W - 30;
    if (ok) {
      b.x = nx;
      b.y = restY(w, b.x);
      return false;
    }
    b.state = 'suck';
    b.t = 0;
  }
  const N = nozzle(b);
  if (b.state === 'suck') {
    if (b.t % 8 === 0) emit(w, { kind: 'sfx', name: 'whoosh' });
    // ar entrando no bocal
    part(w, N.x + b.facing * rand(20, 80), N.y + rand(-30, 6), -b.facing * 2.2, rand(-0.3, 0.3), [235, 235, 245], 16, 0, 1, 1);
    for (const u of targets(w)) {
      const dx = N.x - u.x;
      const dist = Math.abs(dx);
      if (sheltered(w, u.x, u.y - 8, N.x, N.y)) continue;
      if (dist < 12 && Math.abs(u.y - N.y) < 22) {
        if (!b.hit.includes(u.id)) {
          b.hit.push(u.id);
          hurt(w, u, BOSS_HITS.nozzleHit, { team: BOSS_TEAM, role: 'boss', kind: 'crush' });
          emit(w, { kind: 'banner', text: 'SUGADO E CUSPIDO!' });
          u.vx = b.facing * 3.6;
          u.vy = -3;
          u.grounded = false;
        }
        continue;
      }
      const f = BOSS_HITS.suck * (0.45 + 0.55 * Math.max(0, 1 - dist / BOSS_HITS.suckRange));
      u.vx = Math.max(-2.4, Math.min(2.4, u.vx + Math.sign(dx) * f));
      if (u.grounded && Math.abs(u.vx) > 0.25) {
        u.vy = -0.9;
        u.grounded = false;
      }
    }
    // caixas e migalhas soltas vao embora
    for (const c of w.crates) {
      if (!c.alive || c.para || Math.abs(N.x - c.x) > BOSS_HITS.suckRange) continue;
      c.x += Math.sign(N.x - c.x) * 0.9;
      if (Math.abs(N.x - c.x) < 8) c.alive = false;
    }
    for (const p of w.crumbs) p.vx += Math.sign(N.x - p.x) * 0.05;
    if (b.t >= BOSS_HITS.suckFrames) {
      b.state = 'off';
      b.t = 0;
    }
    return false;
  }
  return b.t > 20;
}

/* ----------------------------------------------------------------- robo */

function stepRobot(w: World, b: Boss, rng: Rng): boolean {
  if (b.state === 'start') {
    if (b.open > 0) {
      b.open--;
      if (b.open === 0) {
        b.armor = BOSS_HITS.armor;
        emit(w, { kind: 'banner', text: 'BLINDAGEM FECHOU!' });
      }
    }
    const all = targets(w);
    const near = all.reduce<Unit | null>((a, u) => (!a || Math.abs(u.x - b.x) < Math.abs(a.x - b.x) ? u : a), null);
    b.facing = near && near.x < b.x ? -1 : 1;
    b.state = 'walk';
    b.t = 0;
  }
  if (b.state === 'walk') {
    const nx = b.x + b.facing * 0.5;
    const ny = restY(w, nx);
    if (b.t % 16 === 0) emit(w, { kind: 'sfx', name: 'vrum' });
    if (b.t < 60 && ny >= b.y - 3 && nx > 20 && nx < WORLD_W - 20) {
      b.x = nx;
      b.y = ny;
    }
    if (b.t >= 60) {
      b.state = 'fire';
      b.t = 0;
      b.held = 0;
    }
    return false;
  }
  if (b.state === 'fire') {
    if (b.t % 20 === 10 && b.held < BOSS_HITS.laserShots) {
      b.held++;
      laser(w, b, rng);
    }
    return b.held >= BOSS_HITS.laserShots && b.t > 20 * BOSS_HITS.laserShots + 10;
  }
  return true;
}

/** Raio laser dos olhos no soldado visivel mais perto. */
function laser(w: World, b: Boss, rng: Rng): void {
  const ex = b.x + b.facing * 6;
  const ey = b.y - BOSSES.robo.h + 8;
  // prefere quem esta a vista; sem ninguem, abre caminho no mais perto
  const ahead = targets(w)
    .filter((u) => (u.x - b.x) * b.facing > 0)
    .sort((p, q) => Math.abs(p.x - b.x) - Math.abs(q.x - b.x));
  const seen = ahead.find((u) => {
    const L = Math.hypot(u.x - ex, u.y - 8 - ey) || 1;
    return raycast(w, ex, ey, (u.x - ex) / L, (u.y - 8 - ey) / L, WORLD_W, -1, true).unit === u;
  });
  const t = seen ?? ahead[0];
  if (!seen && t) {
    // ninguem a vista: lanca uma pilha-bomba por cima do morro e encerra
    lob(w, b, t.x, rng);
    b.held = BOSS_HITS.laserShots;
    return;
  }
  let dx = b.facing as number;
  let dy = 0.15;
  if (t) {
    const L = Math.hypot(t.x - ex, t.y - 8 - ey) || 1;
    dx = (t.x - ex) / L;
    dy = (t.y - 8 - ey) / L;
  }
  const s = rng.range(-0.06, 0.06);
  const ddx = dx - dy * s;
  const ddy = dy + dx * s;
  const h = raycast(w, ex, ey, ddx, ddy, WORLD_W, -1, true);
  tracerFx(w, ex, ey, h.x, h.y, 8, '#ff3040');
  emit(w, { kind: 'sfx', name: 'snipe' });
  shake(w, 2);
  if (h.unit) hurt(w, h.unit, BOSS_HITS.laserDmg, { team: BOSS_TEAM, role: 'boss', kind: 'bullet' });
  else if (h.tankIndex !== undefined) tankHurt(w, h.tankIndex, BOSS_HITS.laserDmg * 0.5);
  else if (h.terrain) carve(w, h.x, h.y, 5, false, false);
  for (let i = 0; i < 5; i++) part(w, h.x, h.y, rand(-1, 1), rand(-1.5, 0), [255, 80, 90], 14, G, 1, 2);
}

/** Pilha-bomba em arco (granada que quica) na direcao de x. */
function lob(w: World, b: Boss, x: number, rng: Rng): void {
  const ang = 55;
  const sp = Number(ROLES.grenade.speed);
  const dist = Math.abs(x - b.x) * rng.range(0.85, 1.1);
  const power = Math.max(0.3, Math.min(1.3, Math.sqrt((dist * G) / Math.sin((2 * ang * Math.PI) / 180)) / sp));
  const head = { x: b.x, y: b.y - BOSSES.robo.h + 2, id: -1, team: BOSS_TEAM, role: 'grenade' as const };
  w.projs.push(makeProj(w, head, 'grenade', x < b.x ? -1 : 1, ang, power));
  emit(w, { kind: 'banner', text: 'PILHA-BOMBA!' });
  emit(w, { kind: 'sfx', name: 'whoosh' });
}

/* -------------------------------------------------------------- carrinho */

function stepCar(w: World, b: Boss, rng: Rng): boolean {
  if (b.state === 'start') {
    const all = targets(w);
    const goal = all.length > 0 ? rng.pick(all).x : WORLD_W - b.x;
    b.facing = goal < b.x ? -1 : 1;
    b.vx = b.facing * BOSS_HITS.dash;
    b.vy = 0;
    b.state = 'dash';
    b.t = 0;
    emit(w, { kind: 'sfx', name: 'vrum' });
  }
  if (b.state === 'dash') {
    const air = b.y < restY(w, b.x) - 1 || b.vy < 0;
    if (air) {
      b.vy += 0.18;
      b.x += b.vx;
      b.y += b.vy;
      const gy = restY(w, b.x);
      if (b.vy > 0 && b.y >= gy) {
        b.y = gy;
        b.vy = 0;
        shake(w, 2);
        part(w, b.x, b.y, 0, -0.8, [210, 180, 120], 20, G, 2, 1);
      }
    } else {
      const nx = b.x + b.vx;
      const gy = restY(w, nx);
      if (gy < b.y - 14) {
        // parede: da meia volta
        b.vx = -b.vx;
        b.facing = b.facing === 1 ? -1 : 1;
      } else if (gy < b.y - 2) {
        // rampa: salta
        b.x = nx;
        b.y = gy;
        b.vy = -3.4;
        emit(w, { kind: 'sfx', name: 'whoosh' });
      } else {
        b.x = nx;
        if (gy > b.y + 3) b.vy = 0.1;
        else b.y = gy;
      }
    }
    if (b.x < 14 || b.x > WORLD_W - 14) {
      b.x = Math.max(14, Math.min(WORLD_W - 14, b.x));
      b.vx = -b.vx;
      b.facing = b.facing === 1 ? -1 : 1;
    }
    ram(w, b, BOSS_HITS.ramHit, 2, 2);
    if (b.anim % 4 === 0) part(w, b.x - b.facing * 12, b.y - 2, -b.facing * 0.8, -0.4, [200, 170, 120], 18, G, 1, 1);
    if (b.t >= BOSS_HITS.dashFrames && b.vy === 0) {
      b.state = 'park';
      b.t = 0;
      b.vx = 0;
      b.tx = b.x;
    }
    return false;
  }
  return b.t > 20;
}

/* ---------------------------------------------------------------- irmao */

/** Altura em que a mao viaja. */
const HAND_UP = 70;

function stepHand(w: World, b: Boss, rng: Rng): boolean {
  if (b.state === 'start') {
    const all = targets(w);
    // pega o mais forte (mais vida); sem ninguem a vista, da um tapa na mesa
    const t = all.sort((p, q) => q.hp - p.hp || p.id - q.id)[0];
    b.held = -1;
    const cols = safeColumns(w);
    b.tx = t ? t.x : cols.length > 0 ? rng.pick(cols) : b.x;
    b.hit = t ? [t.id] : [];
    b.state = 'up';
    b.t = 0;
  }
  const top = restY(w, b.tx) - HAND_UP;
  const held = b.held >= 0 ? w.units[b.held] : undefined;
  if (held) {
    // o soldado vai junto, sem cair
    held.x = b.x;
    held.y = b.y - 2;
    held.vx = 0;
    held.vy = 0;
    held.grounded = false;
  }
  switch (b.state) {
    case 'up':
      b.y -= 3;
      if (b.y <= top) b.state = 'go';
      return false;
    case 'go': {
      const d = b.tx - b.x;
      b.facing = d < 0 ? -1 : 1;
      b.x += Math.sign(d) * Math.min(Math.abs(d), 3.5);
      if (Math.abs(d) < 1) b.state = 'down';
      return false;
    }
    case 'down': {
      const victim = b.hit[0] !== undefined ? w.units[b.hit[0]] : undefined;
      const floor = victim && victim.alive && !victim.hidden ? victim.y - 1 : restY(w, b.x);
      b.y += 4;
      if (b.y >= floor) {
        b.y = floor;
        b.t = 0;
        if (victim && victim.alive && !victim.hidden && Math.abs(victim.x - b.x) < 14) {
          b.held = victim.id;
          emit(w, { kind: 'banner', text: `PEGOU O ${victim.name.toUpperCase()}!` });
          emit(w, { kind: 'sfx', name: 'whoosh' });
          b.state = 'lift';
          // para onde vai jogar: um lugar qualquer da mesa, as vezes perto da borda
          const cols = safeColumns(w);
          const edge = rng.chance(0.3);
          const inner = safeColumns(w, 60);
          const pool = edge ? (rng.chance(0.5) ? cols.slice(4, 12) : cols.slice(-12, -4)) : inner;
          b.tx = pool.length > 0 ? rng.pick(pool) : WORLD_W / 2;
        } else {
          // tapa na mesa
          explode(w, b.x, b.y - 2, 'grenade', { team: BOSS_TEAM, role: 'boss' });
          shake(w, 6);
          b.state = 'rest';
        }
      }
      return false;
    }
    case 'lift':
      b.y -= 3;
      if (b.y <= restY(w, b.tx) - HAND_UP) b.state = 'carry';
      return false;
    case 'carry': {
      const d = b.tx - b.x;
      b.x += Math.sign(d) * Math.min(Math.abs(d), 3);
      if (Math.abs(d) < 1) {
        if (held) {
          // solta com um empurrao para fora (o soldado ainda pode cair)
          held.vx = (rng.range(-0.5, 0.5) + (b.tx < WORLD_W / 2 ? -1 : 1)) * 0.7;
          held.vy = -1.5;
          held.grounded = false;
          emit(w, { kind: 'banner', text: 'LÁ VAI!' });
        }
        b.held = -1;
        b.state = 'rest';
        b.t = 0;
        const cols = safeColumns(w, 40);
        b.tx = rng.pick(cols.length > 0 ? cols : [WORLD_W / 2]);
      }
      return false;
    }
    case 'rest': {
      // volta a apoiar a mao na mesa num lugar novo
      const d = b.tx - b.x;
      b.x += Math.sign(d) * Math.min(Math.abs(d), 3);
      if (Math.abs(d) < 1) {
        const gy = restY(w, b.x);
        b.y = Math.min(gy, b.y + 4);
        return b.y >= gy;
      }
      b.y = Math.max(b.y - 2, restY(w, b.x) - HAND_UP);
      return false;
    }
    default:
      return true;
  }
}
