/**
 * Maquina de estados de turno, eventos aleatorios e morte subita.
 * Especificacao secoes 4 e 8.
 */

import {
  BURN_DAMAGE,
  FUEL,
  INTRO_FRAMES,
  MORAL_FUEL,
  PLANE_Y,
  SUDDEN_DEATH_TURN,
  TURN_FRAMES,
  WATER_MIN,
  WATER_RISE,
  WIND_MAX,
  WIND_MAX_GALE,
  WIND_STEP,
  WORLD_W,
} from '../data/constants';
import { BOSS_TEAM } from '../data/bosses';
import { DOCTRINES, DOCTRINE_VALUES } from '../data/doctrines';
import { ROLES, ROLE_ORDER, TEAM_NAMES, type RoleId } from '../data/roles';
import { STRUCTURES } from '../data/maps';
import { Rng, clamp } from './rng';
import { cheer, emit, heal, hurt, teamDoctrines } from './combat';
import { surfaceAt } from './terrain';
import { vestDropX, vestTick, vestWinner } from './vest';
import { carrierDrops, jetTurn } from './carrier';
import { gadgetsTurnStart } from './gadgets';
import { modeEndTurn, modeTurnStart, modeWinner } from './modes';
import type { CrateType, PlaneDrop, TeamId, World } from './types';

/** Tiros da vigia automatica da metralhadora fixa. */
export const MG_GUARD_SHOTS = 3;

/** Unidade ativa do time da vez. */
export function activeUnit(w: World): World['units'][number] | undefined {
  return w.units[w.active[w.cur]];
}

/** O time e controlado pela CPU? */
export function isCpu(w: World, team: TeamId): boolean {
  return w.matchKind !== 'hot' && team === 1;
}

/** Sorteia o vento do turno em passos de 0,25. */
function rollWind(w: World, rng: Rng): void {
  const steps = Math.round(rng.range(-WIND_MAX / WIND_STEP, WIND_MAX / WIND_STEP));
  let wind = steps * WIND_STEP;
  if (w.weather === 'vendaval') wind = clamp(wind * 2, -WIND_MAX_GALE, WIND_MAX_GALE);
  w.wind = wind;
}

/** Sorteia um evento aleatorio de inicio de turno (a partir do turno 3). */
function rollEvent(w: World, rng: Rng): void {
  if (w.turnN < 3) return;
  const r = rng.next();

  if (r < 0.35) {
    // Aviao de suprimentos: 1 ou 2 caixas em pontos sorteados (MVP)
    const n = rng.chance(0.4) ? 2 : 1;
    const drops: PlaneDrop[] = [];
    for (let i = 0; i < n; i++) {
      drops.push({ kind: 'crate', x: rng.range(30, WORLD_W - 30), type: randomCrateType(rng), done: false });
    }
    callPlane(w, drops, rng.chance(0.5) ? 1 : -1);
    emit(w, { kind: 'banner', text: 'AVIÃO DE SUPRIMENTOS!' });
    return;
  }
  if (r < 0.47) {
    spawnBall(w, rng);
    return;
  }
  if (r < 0.58) {
    const x = Math.floor(rng.range(70, WORLD_W - 70));
    w.wets.push({ x0: x - 36, x1: x + 36, sx: x, turns: 4 });
    emit(w, { kind: 'banner', text: 'IRRIGADOR LIGADO: GRANADA NÃO QUICA!' });
    return;
  }
  if (r < 0.72) {
    // reforco surpresa, favorecendo o time com menos vida
    const total = (t: TeamId): number =>
      w.units.filter((u) => u.team === t && u.alive).reduce((a, u) => a + u.hp, 0);
    let team: TeamId = total(0) < total(1) ? 0 : 1;
    if (rng.chance(0.3)) team = (1 - team) as TeamId;

    // a CPU recebe so as funcoes que sabe usar; o time humano, as 8 (MVP)
    const pool: readonly RoleId[] = isCpu(w, team)
      ? ['rifle', 'grenade', 'bazooka', 'radio', 'medic', 'sniper']
      : ROLE_ORDER;
    const role = rng.pick(pool);
    const mine = w.units.filter((u) => u.team === team && u.alive);
    const anchor = mine.length > 0 ? rng.pick(mine).x : 256;
    const drift = teamDoctrines(w, team).includes('semradio')
      ? rng.range(-DOCTRINE_VALUES.semradioDrift, DOCTRINE_VALUES.semradioDrift)
      : rng.range(-30, 30);
    const x = clamp(anchor + drift, 20, WORLD_W - 20);

    // o soldado so e criado quando o aviao passa por cima de x, la no stepPlanes
    callPlane(w, [{ kind: 'trooper', x, team, role, done: false }], x < WORLD_W / 2 ? 1 : -1);
    emit(w, {
      kind: 'banner',
      text: `REFORÇO SURPRESA P/ O ${TEAM_NAMES[team]}: ${ROLES[role].nome.toUpperCase()}!`,
    });
    return;
  }
  if (r < 0.84) {
    // aviao de radios: um radio cai no lado de cada time; quem pegar chama um paraquedista
    const drops: PlaneDrop[] = [];
    for (const team of [0, 1] as TeamId[]) {
      const mine = w.units.filter((u) => u.team === team && u.alive);
      const mid = mine.length > 0 ? mine.reduce((a, u) => a + u.x, 0) / mine.length : team === 0 ? 120 : WORLD_W - 120;
      const left = mid < WORLD_W / 2;
      const x = left ? rng.range(30, WORLD_W / 2 - 30) : rng.range(WORLD_W / 2 + 30, WORLD_W - 30);
      drops.push({ kind: 'crate', x, type: 'radio', team, done: false });
    }
    drops.sort((a, b) => a.x - b.x);
    const dir: 1 | -1 = rng.chance(0.5) ? 1 : -1;
    if (dir === -1) drops.reverse();
    callPlane(w, drops, dir);
    emit(w, { kind: 'banner', text: 'RÁDIOS DE REFORÇO CAINDO! PEGUE O SEU 📻' });
  }
}

/** Funcao do paraquedista de reforco: a CPU so recebe as que sabe usar (MVP). */
export function reinforceRole(w: World, team: TeamId, rng: Rng): RoleId {
  const pool: readonly RoleId[] = isCpu(w, team)
    ? ['rifle', 'grenade', 'bazooka', 'radio', 'medic', 'sniper']
    : ROLE_ORDER;
  return rng.pick(pool);
}

/** Rodada atual (cada rodada = uma vez de cada time). */
export function roundOf(w: World): number {
  return Math.ceil(w.turnN / 2);
}

/** A partir desta rodada o jogador escolhe o soldado do reforco. */
export const CHOOSE_REINFORCE_ROUND = 4;

/** Gasta um reforco da mochila: aviao solta um paraquedista perto do ativo. */
export function dropReinforcement(w: World, team: TeamId, role: RoleId): boolean {
  const inv = w.teams[team].inv;
  if (inv.para <= 0) return false;
  const u = w.units[w.active[team]] ?? w.units.find((v) => v.alive && v.team === team);
  if (!u) return false;
  inv.para--;
  const x = clamp(u.x + (u.x < WORLD_W / 2 ? 24 : -24), 20, WORLD_W - 20);
  callPlane(w, [{ kind: 'trooper', x, team, role, done: false }], x < WORLD_W / 2 ? 1 : -1);
  emit(w, { kind: 'sfx', name: 'radio' });
  emit(w, { kind: 'banner', text: `🪂 REFORÇO: ${ROLES[role].nome.toUpperCase()} A CAMINHO!` });
  return true;
}

/**
 * Poe um aviao de suprimentos a voar. O efeito de cada entrega (paraquedista,
 * caixa) so acontece em `stepPlanes`, quando o aviao passa por cima do x dela.
 */
export function callPlane(w: World, drops: PlaneDrop[], dir: 1 | -1): void {
  const startX = dir === 1 ? -30 : WORLD_W + 30;
  w.planes.push({ x: startX, y: PLANE_Y, dir, drops });
  emit(w, { kind: 'sfx', name: 'plane' });
}

/** Sorteio do conteudo de uma caixa (MVP randomCrateType). */
function randomCrateType(rng: Rng): CrateType {
  const r = rng.next();
  if (r < 0.22) return 'med';
  if (r < 0.33) return 'ammo';
  if (r < 0.44) return 'gold';
  if (r < 0.57) return 'para';
  if (r < 0.69) return 'parts';
  if (r < 0.79) return 'jetpack';
  if (r < 0.89) return 'shovel';
  return 'trap';
}

/** Bola de futebol entrando por uma das bordas (MVP spawnBall). */
export function spawnBall(w: World, rng: Rng): void {
  const dir = rng.chance(0.5) ? 1 : -1;
  const x = dir > 0 ? -8 : WORLD_W + 8;
  const y = surfaceAt(w.terrain, clamp(x, 0, WORLD_W - 1)) - 5;
  w.balls.push({ x, y, vx: dir * 2.2, rot: 0, hit: [], hitTanks: [], life: 600 });
  emit(w, { kind: 'banner', text: 'OLHA A BOLA!' });
  emit(w, { kind: 'sfx', name: 'boing' });
}

/**
 * Inicia o turno do time atual.
 * Ordem da especificacao secao 8: vento, vigia, queimaduras, lata, irrigadores,
 * doutrinas, moral, morte subita, evento, unidade ativa.
 */
export function startTurn(w: World): void {
  const rng = new Rng(w.rngState.seed);
  const team = w.cur;

  w.fuel = FUEL;
  w.timer = TURN_FRAMES;
  w.power = 0;
  w.charging = false;
  w.fired = false;
  w.burst = null;
  w.flame = null;
  w.flight = null;
  w.dig = null;
  w.react = null;
  w.settle = 0;
  w.retreat = 0;
  w.marked = false;
  w.used = {};

  rollWind(w, rng);
  // telas novas: agua da banheira, trem, passaro, ima
  gadgetsTurnStart(w, rng);

  // a vigia do proprio time expira
  for (const u of w.units) if (u.team === team) u.guard = null;
  // metralhadora fixa: no turno do inimigo ela vigia sozinha a mira que ficou
  for (const u of w.units) {
    if (u.team !== team && u.alive && u.role === 'mg' && !u.guard) u.guard = { aim: u.aim, facing: u.facing, shots: MG_GUARD_SHOTS };
  }
  for (const u of w.units) if (u.team === team) u.movedThisTurn = false;

  // queimaduras
  for (const u of w.units) {
    if (u.team !== team || !u.alive || u.burn <= 0) continue;
    u.burn--;
    hurt(w, u, BURN_DAMAGE, { kind: 'burn', role: 'queda' });
    emit(w, { kind: 'banner', text: 'DERRETENDO!' });
  }

  // lata: cura o ocupante e tomba no terceiro turno
  const hide = w.hide;
  if (hide) {
    if (hide.lock > 0) hide.lock--;
    const occ = hide.occ >= 0 ? w.units[hide.occ] : undefined;
    if (occ && occ.team === team) {
      hide.turns++;
      heal(w, occ, STRUCTURES.hide.healPerTurn);
      if (hide.turns >= STRUCTURES.hide.tipTurns) {
        hide.occ = -1;
        occ.hidden = false;
        occ.vx = rng.range(-1.5, 1.5);
        occ.vy = -2.2;
        occ.grounded = false;
        occ.y = hide.y - 4;
        hide.lock = STRUCTURES.hide.lockTurns;
        emit(w, { kind: 'banner', text: 'A LATA TOMBOU! SAIU DO ESCONDERIJO' });
      }
    }
  }

  // irrigadores
  for (const z of w.wets) z.turns--;
  w.wets = w.wets.filter((z) => z.turns > 0);

  // doutrinas: combustivel, hospital e anuncio das novas
  w.shakenAim = false;
  const docs = teamDoctrines(w, team);
  if (docs.includes('leve')) w.fuel = Math.round(FUEL * DOCTRINE_VALUES.leveFuel);
  if (docs.includes('pesado')) w.fuel = Math.round(FUEL * DOCTRINE_VALUES.pesadoFuel);
  if (docs.includes('hosp')) {
    for (const u of w.units) {
      if (u.alive && u.team === team && !ROLES[u.role].vehicle && u.hp < u.max) {
        heal(w, u, DOCTRINE_VALUES.hospHeal);
      }
    }
  }
  const prev = w.teams[team].lastDocs;
  docs
    .filter((d) => !prev.includes(d) && d !== 'semradio' && d !== 'semcura')
    .slice(0, 2)
    .forEach((d) => {
      emit(w, {
        kind: 'banner',
        text: `${DOCTRINES[d].bom ? 'DOUTRINA' : 'PENALIDADE'}: ${DOCTRINES[d].nome}!`,
      });
    });
  w.teams[team].lastDocs = docs;

  // moral
  if (w.teams[team].moral) {
    w.teams[team].moral = false;
    w.fuel += MORAL_FUEL;
    emit(w, { kind: 'banner', text: 'MORAL ALTA! +MOVIMENTO' });
  }
  if (w.teams[team].shaken) {
    w.teams[team].shaken = false;
    w.shakenAim = true;
    emit(w, { kind: 'banner', text: 'TROPA ABALADA: MIRA TREMENDO' });
  }

  // morte subita
  if (w.turnN >= SUDDEN_DEATH_TURN) {
    if (!w.suddenDeath) {
      w.suddenDeath = true;
      emit(w, { kind: 'banner', text: 'MORTE SÚBITA: LIGARAM A MANGUEIRA!' });
      emit(w, { kind: 'hose' });
      // colete salva-vidas: um aviao larga num ponto qualquer
      if (w.vestOn && !w.vest) {
        const x = vestDropX(w, rng);
        callPlane(w, [{ kind: 'vest', x, done: false }], rng.chance(0.5) ? 1 : -1);
      }
    }
    w.water = Math.max(WATER_MIN, w.water - WATER_RISE);
  }

  rollEvent(w, rng);

  // porta-avioes: caca pousa/reabastece; pecas e corda caem de aviao
  jetTurn(w, team);
  const cd = carrierDrops(w, rng);
  if (cd.length) callPlane(w, cd, rng.chance(0.5) ? 1 : -1);

  // unidade ativa: gira entre os vivos do time
  const alive = w.units.filter((u) => u.team === team && u.alive);
  const ids = w.units.filter((u) => u.team === team).map((u) => u.id);
  let idx = w.active[team];
  if (w.turnN > 2 && ids.length > 0) {
    const k = ids.indexOf(idx);
    for (let j = 1; j <= ids.length; j++) {
      const c = ids[(k + j) % ids.length];
      const cu = c !== undefined ? w.units[c] : undefined;
      if (cu && cu.alive && !cu.hidden) {
        idx = c;
        break;
      }
    }
  }
  const cur = w.units[idx];
  if ((!cur || !cur.alive) && alive.length > 0) idx = (alive[0] as { id: number }).id;
  w.active[team] = idx;

  w.turn = { team, foes: [], friends: [], kills: 0, steel: 0, aa: 0, dmg: 0 };
  w.phase = 'intro';
  w.introT = INTRO_FRAMES;
  w.ai = isCpu(w, team) ? { stage: 'think', t: 0, plan: null, walked: 0, stuck: 0 } : null;
  // a CPU gasta o reforco guardado logo no comeco da vez
  if (isCpu(w, team) && w.teams[team].inv.para > 0) {
    dropReinforcement(w, team, reinforceRole(w, team, rng));
  }

  // chefe: a escorta joga e depois vem ele; sem escorta, ele joga direto
  const boss = w.boss;
  if (boss && boss.alive && team === BOSS_TEAM) {
    boss.acted = false;
    if (alive.length === 0) {
      bossPhase(w);
      w.rngState = rng.save();
      return;
    }
  }

  emit(w, { kind: 'turn', team, turnN: w.turnN });
  // primeira vez de cada jogador: lembra onde esta o submarino enterrado
  if (w.turnN <= 2 && !isCpu(w, team) && w.tanks.some((t) => t.kind === 'sub' && t.owner === team && t.state === 'buried')) {
    emit(w, { kind: 'banner', text: '🎯 SEU SUBMARINO ESTÁ ENTERRADO (PERISCÓPIO)! EXPLODA A TERRA EM CIMA' });
  }
  emit(w, {
    kind: 'banner',
    text: isCpu(w, team)
      ? 'VEZ DO CÁQUI'
      : w.matchKind === 'hot'
        ? `VEZ DO ${TEAM_NAMES[team]}`
        : 'SUA VEZ!',
  });
  modeTurnStart(w, !isCpu(w, team));
  emit(w, { kind: 'sfx', name: 'sel' });
  w.rngState = rng.save();
}

/** Encerra a acao do turno e vai para a fase de assentamento. */
export function endShot(w: World): void {
  w.fired = true;
  w.charging = false;
  w.phase = 'fire';
  w.fireT = 0;
  w.settle = 0;
}

/** Quem venceu, ou null se a partida continua. */
/** Passa a vez para o chefe (ele joga depois da escorta). */
function bossPhase(w: World): void {
  const b = w.boss;
  if (!b) return;
  b.acted = true;
  b.state = 'turn';
  b.t = 0;
  w.phase = 'boss';
  w.ai = null;
  w.turn = { team: BOSS_TEAM, foes: [], friends: [], kills: 0, steel: 0, aa: 0, dmg: 0 };
}

export function checkWin(w: World): 'win' | 'lose' | 'draw' | null {
  const a0 = w.units.some((u) => u.team === 0 && u.alive);
  const a1 = w.units.some((u) => u.team === 1 && u.alive);

  // chefe: a vitoria e derrota-lo; a escorta nao conta
  if (w.boss) {
    if (!w.boss.alive) return a0 ? 'win' : 'draw';
    return a0 ? null : 'lose';
  }

  if (w.mode === 'rei') {
    if (w.teams[0].score >= 4) return 'win';
    if (w.teams[1].score >= 4) return 'lose';
  }
  if (w.mode === 'vip') {
    const v0 = w.units.find((u) => u.vip && u.team === 0);
    const v1 = w.units.find((u) => u.vip && u.team === 1);
    if (v0 && !v0.alive && v1 && !v1.alive) return 'draw';
    if (v1 && !v1.alive) return 'win';
    if (v0 && !v0.alive) return 'lose';
  }
  // missao secreta e conquista
  const mw = modeWinner(w);
  if (mw !== null) return mw === 0 ? 'win' : 'lose';
  if (!a0 && !a1) return 'draw';
  if (!a1) return 'win';
  if (!a0) return 'lose';
  // colete salva-vidas: aguentou 3 rodadas vestido
  const vw = vestWinner(w);
  if (vw !== null) return vw === 0 ? 'win' : 'lose';
  return null;
}

/** Fecha o turno, anuncia o estrago e passa a vez. */
export function endTurn(w: World): void {
  // a escorta terminou: agora e a vez do chefe
  if (w.boss && w.boss.alive && w.cur === BOSS_TEAM && !w.boss.acted && checkWin(w) === null) {
    bossPhase(w);
    return;
  }
  const T = w.turn;
  if (T) {
    if (T.foes.length >= 2) {
      emit(w, { kind: 'banner', text: `ESTRAGO ${T.foes.length >= 3 ? 'TRIPLO' : 'DUPLO'}!` });
    } else if (T.friends.length > 0 && T.foes.length === 0) {
      emit(w, { kind: 'banner', text: 'FOGO AMIGO!' });
    } else if (T.dmg >= 40 && T.foes.length > 0) {
      emit(w, { kind: 'banner', text: 'TIRO CERTEIRO!' });
    }
  }

  // Rei da Lata: ponto para quem ocupa a lata ao fim do turno
  if (w.mode === 'rei' && w.hide && w.hide.occ >= 0) {
    const occ = w.units[w.hide.occ];
    if (occ) {
      w.teams[occ.team].score++;
      emit(w, {
        kind: 'banner',
        text: `REI DA LATA: ${TEAM_NAMES[occ.team]} ${w.teams[occ.team].score}/4`,
      });
    }
  }

  modeEndTurn(w);
  vestTick(w);
  const res = checkWin(w);
  if (res) {
    w.result = res;
    w.phase = 'over';
    emit(w, { kind: 'over', result: res });
    return;
  }

  w.cur = (1 - w.cur) as TeamId;
  w.turnN++;
  startTurn(w);
}

/** Troca para o proximo soldado vivo do time da vez. */
export function nextUnit(w: World): void {
  if (w.fired) return;
  const ids = w.units.filter((u) => u.team === w.cur).map((u) => u.id);
  if (ids.length === 0) return;
  const k = ids.indexOf(w.active[w.cur]);
  for (let j = 1; j <= ids.length; j++) {
    const c = ids[(k + j) % ids.length];
    const cu = c !== undefined ? w.units[c] : undefined;
    if (cu && cu.alive && !cu.hidden) {
      w.active[w.cur] = c;
      emit(w, { kind: 'sfx', name: 'sel' });
      return;
    }
  }
}

/** Comemoracao reexportada para o boss. */
export { cheer };
