/**
 * Dano, explosoes, doutrinas, efetividade e combo. Especificacao secoes 7 e 8.
 */

import {
  G,
  BLAST_LIFT,
  BLAST_PUSH_X,
  BLAST_PUSH_Y,
  BLAST_RADIUS_MUL,
  BLAST_SPIN_F,
  COMBO_MUL,
  COMBO_TURNS,
  GOLD_MUL,
  MARKED_MUL,
  MARK_TURNS,
  MARK_TURNS_RECON,
  ZOOM_BOOM,
  ZOOM_BOOM_R,
  ZOOM_DEATH,
} from '../data/constants';
import { BOOMS, type BoomDef, type BoomId } from '../data/booms';
import { DOCTRINE_VALUES, doctrinesFor, type DoctrineId } from '../data/doctrines';
import { ROLES, type RoleId } from '../data/roles';
import { STRUCTURES } from '../data/maps';
import { Rng, clamp } from './rng';
import { carve, carveMat, crumble, matAt, STEEL_BREACH_PIXELS, waterY } from './terrain';
import { gadgetsBoom } from './gadgets';
import { CAKE_BOOM } from '../data/gadgets';
import { colorFor } from './colors';
import { boomFx, hexRgb, part, pickFx, pop, punch, rand, shake, smokeFx, tracerFx } from './fx';
import { PALETTES } from '../data/palettes';
import { BRICK, CAKE, STEEL, TILE } from '../data/materials';
import type { DamageSource, TeamId, Unit, World } from './types';
import { BOSSES, BOSS_HITS, BOSS_TEAM } from '../data/bosses';
import { bossCenter, bossDist, liveBoss } from './bossBody';

/** Armas pesadas: o que acerta em cheio o robo com a blindagem aberta. */
const HEAVY: readonly string[] = ['bazooka', 'launcher', 'radio', 'tank', 'sub', 'mortar'];

/**
 * Dano no chefe. O Robo de Pilha tem blindagem: fechada, quase nada passa e so
 * explosao de granada a amassa; aberta, arma pesada acerta em cheio.
 * Devolve o dano tirado da vida.
 */
export function bossHurt(w: World, raw: number, src: DamageSource): number {
  const b = liveBoss(w);
  // o chefe e a escorta nao se machucam
  if (!b || raw <= 0 || src.team === BOSS_TEAM) return 0;
  const attacker = src.uid !== undefined ? w.units[src.uid] : undefined;
  let dmg = raw * (attacker?.dmgMul ?? 1);
  const c = bossCenter(b);
  if (b.id === 'robo') {
    if (b.open > 0) {
      dmg *= HEAVY.includes(src.role ?? '') ? 2.2 : src.kind === 'bullet' ? 0.25 : 0.7;
    } else {
      if (src.role === 'grenade' && src.kind === 'boom') {
        b.armor = Math.max(0, b.armor - Math.round(raw));
        pop(w, c.x, c.y - 14, b.armor > 0 ? `🛡${b.armor}` : '🛡0', '#9ad0ff');
        if (b.armor === 0) {
          b.open = BOSS_HITS.armorOpenTurns;
          emit(w, { kind: 'banner', text: 'BLINDAGEM ABERTA! AGORA A BAZUCA!' });
          emit(w, { kind: 'sfx', name: 'alarm' });
        }
      }
      dmg *= src.kind === 'bullet' ? 0.1 : 0.15;
    }
  }
  const d = Math.max(1, Math.round(dmg));
  b.hp -= d;
  b.flash = 12;
  if (attacker && attacker.team !== 1) attacker.dealt += d;
  if (w.turn) w.turn.dmg += d;
  pop(w, c.x, c.y - 10, `-${d}`, '#ffe070');
  emit(w, { kind: 'sfx', name: 'ping' });
  if (b.hp <= 0) {
    b.hp = 0;
    b.alive = false;
    b.state = 'flee';
    b.t = 0;
    emit(w, { kind: 'banner', text: BOSSES[b.id].derrota });
    emit(w, { kind: 'mood', mood: 'wow', t: 120 });
    punch(w, c.x, c.y, ZOOM_DEATH);
    for (let i = 0; i < 30; i++) part(w, c.x, c.y, rand(-2.5, 2.5), rand(-3.5, -0.5), [255, 220, 90], rand(30, 60), G, 2, 2);
  }
  return d;
}

/** Explosao perto do chefe: dano pela distancia ate a caixa dele. */
function boomOnBoss(w: World, x: number, y: number, R: number, dmg: number, src: DamageSource): void {
  const b = liveBoss(w);
  if (!b) return;
  const d = bossDist(b, x, y);
  if (d >= R) return;
  bossHurt(w, dmg * (1 - d / R), { ...src, kind: 'boom' });
}

/** Empurra um evento na fila que render e audio consomem. */
export function emit(w: World, ev: World['events'][number]): void {
  w.events.push(ev);
}

/** Doutrinas ativas de um time, incluindo "Ultimo de Pe". */
export function teamDoctrines(w: World, team: TeamId): DoctrineId[] {
  const alive = w.units.filter((u) => u.team === team && u.alive);
  const docs = doctrinesFor(alive.map((u) => u.role));
  if (alive.filter((u) => !ROLES[u.role].vehicle).length === 1) docs.push('sozinho');
  return docs;
}

/** O time tem a doutrina? */
export function hasDoctrine(w: World, team: TeamId | undefined, id: DoctrineId): boolean {
  if (team === undefined) return false;
  return teamDoctrines(w, team).includes(id);
}

/** Multiplicador de dano das doutrinas para um tipo de ataque. */
export function doctrineMul(w: World, team: TeamId | undefined, kind: 'boom' | 'bullet'): number {
  if (team === undefined) return 1;
  const docs = teamDoctrines(w, team);
  let m = 1;
  if (kind === 'boom' && docs.includes('art')) m *= DOCTRINE_VALUES.artBoom;
  if (kind === 'bullet' && docs.includes('fogo')) m *= DOCTRINE_VALUES.fogoBullet;
  if (docs.includes('sozinho')) m *= DOCTRINE_VALUES.sozinhoDmg;
  return m;
}

/** A unidade esta marcada pelo time atacante e a marcacao ainda vale? */
export function isMarked(w: World, u: Unit, team: TeamId): boolean {
  if (u.markTeam !== team) return false;
  const dur = hasDoctrine(w, team, 'recon') ? MARK_TURNS_RECON : MARK_TURNS;
  return w.turnN - u.markTurn <= dur;
}

/**
 * Efetividade estilo Pokemon contra veiculos (MVP hurt).
 * Devolve o multiplicador e o anuncio, quando houver.
 */
export function effectiveness(
  target: Unit,
  src: DamageSource,
): { mul: number; banner: string | null } {
  if (!ROLES[target.role].vehicle || !src.kind) return { mul: 1, banner: null };
  let eff = 1;
  if (src.kind === 'bullet') {
    // pneu do lanca-missil fura; a guarnicao do morteiro e da metralhadora fica meio exposta
    eff = target.role === 'launcher' ? 1.5 : target.role === 'mortar' || target.role === 'mg' ? 0.6 : 0.25;
  } else if (src.role && ['bazooka', 'launcher', 'tank', 'sub'].includes(src.role)) {
    eff = 1.5;
  } else if (src.role === 'grenade' && target.role === 'sub') {
    eff = 0.5;
  }
  if (eff === 1) return { mul: 1, banner: null };
  if (eff > 1) {
    return {
      mul: eff,
      banner: src.kind === 'bullet' ? 'PNEU FURADO! É SUPER EFETIVO!' : 'É SUPER EFETIVO!',
    };
  }
  return { mul: eff, banner: 'NÃO É MUITO EFETIVO...' };
}

/** Nome da arma para o anuncio de combo. */
function weaponName(role: string): string {
  if (role in ROLES) return ROLES[role as RoleId].arma.toUpperCase();
  if (role === 'tank') return 'TANQUE';
  return '?';
}

/**
 * Aplica dano a uma unidade (MVP hurt). Devolve o dano efetivo.
 * Esta e a unica porta de entrada de dano em unidades.
 */
export function hurt(w: World, u: Unit, raw: number, src: DamageSource = {}): number {
  if (!u.alive || raw <= 0 || u.hidden) return 0;
  if (u.inTank >= 0) return 0;

  let mult = 1;
  if (src.gold) mult *= GOLD_MUL;

  const eff = effectiveness(u, src);
  if (eff.mul !== 1) {
    if (!(w.effT > 0) && eff.banner) {
      w.effT = 40;
      emit(w, { kind: 'banner', text: eff.banner });
    }
    mult *= eff.mul;
  }

  const enemy = src.team !== undefined && src.team !== u.team;
  if (enemy && src.team !== undefined && isMarked(w, u, src.team)) mult *= MARKED_MUL;

  if (
    enemy &&
    u.lastHit &&
    src.team !== undefined &&
    u.lastHit.team === src.team &&
    u.lastHit.role !== src.role &&
    w.turnN - u.lastHit.turnN <= COMBO_TURNS &&
    w.turnN - u.lastHit.turnN >= 0
  ) {
    mult *= COMBO_MUL;
    emit(w, {
      kind: 'banner',
      text: `COMBO! ${weaponName(u.lastHit.role)} + ${weaponName(src.role ?? '?')}`,
    });
    emit(w, { kind: 'sfx', name: 'pick' });
  }
  if (enemy && src.team !== undefined) {
    u.lastHit = { team: src.team, role: src.role ?? '?', turnN: w.turnN };
  }

  const attacker = src.uid !== undefined ? w.units[src.uid] : undefined;
  if (attacker && attacker.dmgMul) mult *= attacker.dmgMul;

  const dmg = Math.round(raw * mult);
  if (attacker && attacker.team !== u.team) attacker.dealt += dmg;
  if (src.kind === 'fire') u.burn = Math.max(u.burn, 2);
  u.hp -= dmg;
  emit(w, { kind: 'vibrate', ms: 25 });
  u.flash = 26;
  u.bubble = 40;
  pop(w, u.x, u.y - 24, `-${dmg}`, u.team ? '#ffd27a' : '#a8ff8a');
  emit(w, { kind: 'sfx', name: 'hurt' });

  const T = w.turn;
  if (T) {
    if (u.team !== T.team) {
      if (!T.foes.includes(u.id)) T.foes.push(u.id);
    } else if (!T.friends.includes(u.id)) {
      T.friends.push(u.id);
    }
    T.dmg += dmg;
  }

  if (u.hp <= 0) killUnit(w, u, src);
  return dmg;
}

/** Mata uma unidade e dispara moral, comemoracao e efeitos (MVP killUnit). */
export function killUnit(w: World, u: Unit, src: DamageSource = {}): void {
  if (!u.alive) return;
  if (src.uid !== undefined) {
    const k = w.units[src.uid];
    if (k && k.team !== u.team) k.kills++;
  }
  if (src.kind === 'fire' || u.burn > 0) u.melted = true;
  if (ROLES[u.role].vehicle) {
    boomFx(w, u.x, u.y - 6, 12);
    emit(w, { kind: 'sfx', name: 'boom', arg: 12 });
    for (let i = 0; i < 16; i++) part(w, u.x, u.y - 6, rand(-2, 2), rand(-3, -1), [80, 80, 80], 50, G, 1, 1);
  }
  emit(w, { kind: 'mood', mood: w.matchKind !== 'hot' && u.team === 0 ? 'sad' : 'happy', t: 100 });

  u.hp = 0;
  u.alive = false;
  u.deadT = 0;
  u.guard = null;
  // seguranca do port: quem morre fora do alcance normal (tanque destruido) sai da lata/tanque
  u.hidden = false;
  if (w.hide && w.hide.occ === u.id) w.hide.occ = -1;
  if (u.inTank >= 0) {
    const t = w.tanks[u.inTank];
    if (t) t.driver = -1;
    u.inTank = -1;
  }

  if (w.turn) w.turn.kills++;
  emit(w, { kind: 'banner', text: `BAIXA! ${u.name.toUpperCase()}` });
  w.slow = 50;
  shake(w, 4);
  for (let i = 0; i < 14; i++) {
    part(w, u.x, u.y - 8, rand(-1.5, 1.5), rand(-2.5, -0.5), u.team ? [187, 149, 88] : [69, 151, 60], rand(40, 70), G, 1);
  }
  w.teams[u.team].shaken = true;
  punch(w, u.x, u.y - 8, ZOOM_DEATH);
  const P = PALETTES[u.team];
  if (P) {
    const cols = [hexRgb(P.M), hexRgb(P.D), hexRgb(P.L)];
    for (let i = 0; i < 10; i++) {
      part(w, u.x, u.y - 8, rand(-2, 2), rand(-3, -0.5), pickFx(cols), rand(700, 1100), G, 1, 4);
    }
  }

  const killer = src.team !== undefined ? src.team : w.turn?.team;
  if (killer !== undefined && killer !== u.team) {
    w.teams[killer].moral = true;
    cheer(w, killer);
  }
}

/** Os soldados vivos de um time comemoram e pulam em sequencia (MVP cheer). */
export function cheer(w: World, team: TeamId): void {
  w.units.forEach((v, i) => {
    if (v.alive && v.team === team && !v.hidden && v.inTank < 0) {
      v.cheer = 70;
      // setTimeout(i*90 ms) do MVP, em quadros
      v.jumpIn = Math.max(1, Math.round((i * 90) / (1000 / 60)));
    }
  });
}

/** Afoga uma unidade na poca (MVP drown). */
export function drown(w: World, u: Unit): void {
  if (u.drowned) return;
  // colete salva-vidas: boia em vez de afogar
  if (u.vest && u.alive) return;
  const was = u.alive;
  u.alive = false;
  u.hp = 0;
  u.drowned = true;
  u.guard = null;
  emit(w, { kind: 'sfx', name: 'splash' });
  const wy = waterY(w, u.x);
  for (let i = 0; i < 18; i++) part(w, u.x, wy, rand(-1.2, 1.2), rand(-3, -1), [150, 200, 255], rand(30, 50), G, 1);
  if (!was) return;
  emit(w, { kind: 'banner', text: 'CAIU NA POÇA!' });
  w.teams[u.team].shaken = true;
  if (w.turn) {
    w.turn.kills++;
    if (u.team !== w.turn.team) {
      w.teams[w.turn.team].moral = true;
      cheer(w, w.turn.team);
    }
  }
  w.slow = 40;
}

/** Cura uma unidade (MVP heal). */
export function heal(w: World, u: Unit, amount: number): number {
  if (!u.alive) return 0;
  u.burn = 0;
  const before = u.hp;
  u.hp = Math.min(u.max, u.hp + amount);
  const d = u.hp - before;
  if (d > 0) {
    pop(w, u.x, u.y - 24, `+${d}`, '#80ff90');
    for (let i = 0; i < 6; i++) part(w, u.x + rand(-4, 4), u.y - rand(4, 16), 0, -0.4, [120, 255, 140], 30, 0, 1, 2);
  }
  return d;
}

/** Dano em um tanque (MVP tankHurt). */
export function tankHurt(w: World, index: number, raw: number): void {
  const t = w.tanks[index];
  if (!t || !t.alive) return;
  let d = raw;
  if (t.state === 'buried') d *= STRUCTURES.tank.buriedDamageMul;
  if (t.state !== 'ok' && t.hp - d <= STRUCTURES.tank.minHp) {
    t.hp = Math.max(STRUCTURES.tank.minHp, t.hp - d);
    return;
  }
  d = Math.round(d);
  t.hp -= d;
  pop(w, t.x, t.y - 18, `-${d}`, '#ffffff');
  emit(w, { kind: 'sfx', name: 'ping' });
  if (t.hp > 0) return;

  t.alive = false;
  t.hp = 0;
  emit(w, { kind: 'banner', text: 'TANQUE DESTRUÍDO!' });
  const dr = t.driver >= 0 ? w.units[t.driver] : undefined;
  if (dr) {
    dr.inTank = -1;
    t.driver = -1;
    dr.vy = -2.5;
    dr.vx = rand(-1, 1);
    dr.grounded = false;
    dr.y = t.y - 2;
  }
  w.delayed.push({ t: 1, x: t.x, y: t.y - 5, boom: 'tankboom' });
  if (dr) hurt(w, dr, 25, {});
}

/** Dano na lata (MVP hideHurt). */
export function hideHurt(w: World, raw: number): void {
  const h = w.hide;
  if (!h || !h.alive) return;
  h.hp -= Math.round(raw);
  pop(w, h.x, h.y - 22, `-${Math.round(raw)}`, '#ddd');
  if (h.hp > 0) return;
  h.alive = false;
  emit(w, { kind: 'banner', text: 'A LATA FOI DESTRUÍDA!' });
  for (let i = 0; i < 12; i++) part(w, h.x, h.y - 8, rand(-2, 2), rand(-3, -1), [180, 190, 200], 50, G, 1, 1);
  if (h.occ >= 0) {
    const o = w.units[h.occ];
    h.occ = -1;
    if (o) {
      o.hidden = false;
      o.vy = -2;
      o.grounded = false;
    }
  }
}

/** Dano em um objeto de cenario (MVP propHurt). */
export function propHurt(w: World, index: number, raw: number, vx: number, vy: number): void {
  const q = w.props[index];
  if (!q || !q.alive) return;
  q.hp -= raw;
  q.vx += vx;
  if (vy < 0) q.vy += vy;
  if (q.hp > 0) return;
  q.alive = false;
  if (q.type === 'barrel') {
    // barril de tinta: estoura 60 ms depois, com confete
    w.delayed.push({ t: 4, x: q.x, y: q.y - 5, boom: 'barrel', banner: 'BARRIL DE TINTA!', paint: true });
  } else {
    for (let i = 0; i < 14; i++) {
      part(w, q.x, q.y - 4, rand(-2, 2), rand(-3, -1), q.type === 'block' ? [60, 110, 220] : q.type === 'castle' ? [214, 184, 124] : q.type === 'cone' ? [240, 120, 30] : [220, 60, 60], rand(200, 400), G, 1, 4);
    }
  }
}

/** Explosao (MVP explode): detritos, cratera, migalhas, dano e empurrao. */
export function explode(w: World, x: number, y: number, boomId: BoomId, src: DamageSource): void {
  const def: BoomDef = BOOMS[boomId];
  const T = w.turn;
  const gold = src.gold ? GOLD_MUL : 1;
  const rng = new Rng(w.rngState.seed);

  if (w.cosmetic) {
    for (let i = 0; i < def.r * 3; i++) {
      const a = rand(0, Math.PI * 2);
      const rr = rand(0, def.r);
      const px = x + Math.cos(a) * rr;
      const py = y + Math.sin(a) * rr;
      const m = matAt(w.terrain, px, py);
      if (m) {
        part(w, px, py, Math.cos(a) * rand(1, 3.2), Math.sin(a) * rand(1, 3.2) - 1.5, colorFor(w.theme, m, px | 0, py | 0), rand(40, 90), G, 1, 1);
      }
    }
  }
  const broken = carve(w, x, y, def.r, def.steel, true);
  crumble(w, x, y, def.r, rng);
  // festa: o bolo cede mais que o resto
  if (w.theme === 'party') carveMat(w, x, y, def.r * CAKE_BOOM, CAKE);
  // telas novas: ralo, mangueira, chave, velas, baloes, grampeador, passaro, ima
  gadgetsBoom(w, x, y, def.r);
  if (broken > STEEL_BREACH_PIXELS && T) {
    T.steel += broken;
    emit(w, { kind: 'banner', text: 'BARRICADA ROMPIDA!' });
  }
  for (let i = 0; i < 22; i++) {
    const a = rand(0, Math.PI * 2);
    const s = rand(0.5, 2.6);
    part(w, x, y, Math.cos(a) * s, Math.sin(a) * s, [255, rand(140, 230), 40], rand(12, 26), 0.02, 2, 2);
  }
  for (let i = 0; i < 10; i++) {
    part(w, x + rand(-6, 6), y + rand(-6, 6), rand(-0.4, 0.4), rand(-0.8, -0.2), [110, 110, 110], rand(50, 90), -0.005, 3, 3);
  }
  boomFx(w, x, y, def.r);
  shake(w, def.r * 0.35);
  emit(w, { kind: 'sfx', name: 'boom', arg: def.r });
  if (def.r >= ZOOM_BOOM_R) punch(w, x, y, ZOOM_BOOM);
  if (def.r >= 15) smokeFx(w, x, y, 420);
  if (def.r >= 15) emit(w, { kind: 'mood', mood: 'wow', t: 55 });

  const R = def.r * BLAST_RADIUS_MUL;
  const boomMul = doctrineMul(w, src.team, 'boom');

  for (const u of w.units) {
    if (u.drowned || u.hidden || u.inTank >= 0) continue;
    const dx = u.x - x;
    const dy = u.y - u.hh / 2 - y;
    const d = Math.hypot(dx, dy) || 1;
    if (d >= R) continue;
    const f = 1 - d / R;
    if (u.alive) hurt(w, u, def.dmg * f * gold * boomMul, { ...src, kind: 'boom' });
    if (ROLES[u.role].vehicle) continue;
    u.vx += (dx / d) * f * BLAST_PUSH_X;
    u.vy += (dy / d) * f * BLAST_PUSH_Y - f * BLAST_LIFT;
    u.grounded = false;
    u.para = false;
    if (f > BLAST_SPIN_F) u.spin = (dx > 0 ? 1 : -1) * f * 0.45;
  }

  boomOnBoss(w, x, y, R, def.dmg * gold * boomMul, src);

  for (let i = 0; i < w.tanks.length; i++) {
    const t = w.tanks[i];
    if (!t || !t.alive) continue;
    const d = Math.hypot(t.x - x, t.y - 7 - y);
    if (d >= R) continue;
    const f = 1 - d / R;
    tankHurt(w, i, def.dmg * f * gold);
    t.vx += ((t.x - x) / (d || 1)) * f * 1.2;
    t.vy -= f;
    t.grounded = false;
  }

  if (w.hide?.alive) {
    const d = Math.hypot(w.hide.x - x, w.hide.y - 8 - y);
    if (d < R) hideHurt(w, def.dmg * (1 - d / R) * gold);
  }

  // caixas no raio somem; a armadilha estoura logo depois
  for (const c of w.crates) {
    if (!c.alive || Math.hypot(c.x - x, c.y - 3 - y) >= def.r) continue;
    c.alive = false;
    if (c.type === 'trap') w.delayed.push({ t: 7, x: c.x, y: c.y - 3, boom: 'trap' });
    else for (let i = 0; i < 6; i++) part(w, c.x, c.y - 3, rand(-1.5, 1.5), rand(-2, -0.5), [170, 120, 60], 40, G, 1, 1);
  }

  for (const s of w.structs) {
    if (!s.alive) continue;
    const reach = def.r * 1.4;
    const d = Math.hypot(s.x - x, s.y - 6 - y);
    if (d >= reach) continue;
    const dm = Math.round(def.dmg * (1 - d / reach) * 1.1 * gold);
    s.hp -= dm;
    pop(w, s.x, s.y - 22, `-${dm}`, '#ffffff');
    if (s.hp > 0) continue;
    s.alive = false;
    s.hp = 0;
    if (T) T.aa++;
    emit(w, { kind: 'banner', text: s.team === 1 ? 'ANTIAÉREA CÁQUI DESTRUÍDA!' : 'NOSSA ANTIAÉREA CAIU!' });
    for (let i = 0; i < 20; i++) {
      part(w, s.x, s.y - 6, rand(-2.2, 2.2), rand(-3.5, -1), i % 3 ? [90, 96, 104] : [200, 176, 120], rand(50, 80), G, 1, 1);
    }
    boomFx(w, s.x, s.y - 6, 12);
    emit(w, { kind: 'sfx', name: 'boom', arg: 12 });
    if (T && s.team !== T.team) cheer(w, T.team);
  }

  // escada perto da explosao cai
  if (w.ladders) w.ladders = w.ladders.filter((l) => Math.hypot(l.x - x, Math.max(0, Math.abs(l.y - l.h / 2 - y) - l.h / 2)) > R * 0.6);

  for (let i = 0; i < w.props.length; i++) {
    const q = w.props[i];
    if (!q || !q.alive) continue;
    const d = Math.hypot(q.x - x, q.y - q.h / 2 - y);
    if (d >= R) continue;
    const f = 1 - d / R;
    propHurt(w, i, def.dmg * f, ((q.x - x) / (d || 1)) * f * 2.2, -f * 2.6);
  }
  // toda explosao treme o celular, mais forte quanto maior o raio
  emit(w, { kind: 'vibrate', ms: def.r >= 15 ? def.r * 5 : def.r * 3 });

  w.rngState = rng.save();
}

/** Antiaerea inimiga que cobre um x. */
export function aaCovering(w: World, x: number, team: TeamId): number {
  return w.structs.findIndex(
    (s) => s.alive && s.team !== team && Math.abs(s.x - x) <= STRUCTURES.aa.range,
  );
}

/** Faiscas amarelas de bala batendo em metal. */
function sparks(w: World, x: number, y: number, n: number, short = false): void {
  for (let i = 0; i < n; i++) {
    part(w, x, y, rand(-1.5, 1.5), rand(-1.5, 0.5), [255, 230, 90], short ? 12 : rand(8, 16), G, 1, 2);
  }
}

/** Resultado do raio que a bala usa. */
export interface BulletHit {
  x: number;
  y: number;
  unit?: Unit;
  structIndex?: number;
  tankIndex?: number;
  hide?: boolean;
  propIndex?: number;
  terrain?: number;
  boss?: boolean;
}

/** Dispara uma bala instantanea e aplica o que ela encontrar (MVP shootBullet). */
export function fireBullet(
  w: World,
  u: Unit,
  aimDeg: number,
  range: number,
  dmg: number,
  sniper: boolean,
  src: DamageSource & { react?: boolean },
  raycastFn: (w: World, sx: number, sy: number, dx: number, dy: number, range: number, ignore: number) => BulletHit,
  muzzleFn: (
    u: Pick<Unit, 'x' | 'y'>,
    facing: 1 | -1,
    aimDeg: number,
    len?: number,
  ) => { x: number; y: number; dx: number; dy: number },
  cpu: boolean,
): void {
  const m = muzzleFn(u, u.facing, aimDeg, sniper ? 16 : 12);
  const h = raycastFn(w, m.x, m.y, m.dx, m.dy, range, u.id);
  emit(w, { kind: 'sfx', name: sniper ? 'snipe' : 'shot' });
  shake(w, sniper ? 2 : 1);
  u.recoil = 2;
  part(w, m.x, m.y, 0, 0, [255, 240, 120], 3, 0, 2, 2);
  part(w, m.x + m.dx * 2, m.y + m.dy * 2, 0, 0, [255, 255, 200], 2, 0, 1, 2);
  part(w, u.x, u.y - 9, -u.facing * rand(0.5, 1), rand(-1.5, -0.8), [220, 190, 80], 30, G, 1, 1);
  tracerFx(w, m.x, m.y, h.x, h.y, sniper ? 10 : 5, sniper ? '#ffffff' : null);
  if (!src.react && !cpu) w.trails[u.team] = [m.x, m.y, h.x, h.y];

  const s: DamageSource = { ...src, kind: 'bullet' };
  delete (s as { react?: boolean }).react;
  if (h.unit) {
    const t = h.unit;
    hurt(w, t, dmg * (src.gold ? GOLD_MUL : 1) * doctrineMul(w, src.team, 'bullet'), s);
    t.vx += m.dx * (sniper ? 1.4 : 0.7);
    t.vy -= 0.7;
    t.grounded = false;
    for (let i = 0; i < 5; i++) part(w, h.x, h.y, rand(-1, 1), rand(-1.5, 0), [255, 255, 255], 12, G, 1);
  } else if (h.boss) {
    bossHurt(w, dmg * (src.gold ? GOLD_MUL : 1) * doctrineMul(w, src.team, 'bullet'), s);
    sparks(w, h.x, h.y, 6);
  } else if (h.tankIndex !== undefined) {
    tankHurt(w, h.tankIndex, sniper ? 8 : 2);
    sparks(w, h.x, h.y, 7);
  } else if (h.hide) {
    hideHurt(w, sniper ? 10 : 4);
    emit(w, { kind: 'sfx', name: 'ping' });
    sparks(w, h.x, h.y, 5);
  } else if (h.propIndex !== undefined) {
    propHurt(w, h.propIndex, sniper ? 20 : 8, 0, 0);
    emit(w, { kind: 'sfx', name: 'ping' });
    sparks(w, h.x, h.y, 5, true);
  } else if (h.structIndex !== undefined || h.terrain === STEEL || h.terrain === TILE || h.terrain === BRICK) {
    emit(w, { kind: 'sfx', name: 'ping' });
    sparks(w, h.x, h.y, 7);
  } else if (h.terrain) {
    if (w.cosmetic) {
      const c = colorFor(w.theme, h.terrain, h.x | 0, h.y | 0);
      for (let i = 0; i < 5; i++) part(w, h.x, h.y, rand(-1, 1) - m.dx, rand(-1.6, -0.2), c, rand(20, 40), G, 1, 1);
    }
    carve(w, h.x, h.y, sniper ? 2.2 : 1.6, false, false);
  }
}

/** Acende fogo em um ponto, se nao houver chama perto. */
export function ignite(w: World, x: number, y: number, team: TeamId | -1, rng: Rng): void {
  if (w.fires.length > 160) return;
  if (w.fires.some((f) => Math.abs(f.x - x) < 3 && Math.abs(f.y - y) < 4)) return;
  w.fires.push({ x, y, life: 220 + rng.range(0, 140), team });
}

/** Clamp reexportado para quem monta planos de IA. */
export { clamp };
