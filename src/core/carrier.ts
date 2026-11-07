/**
 * Regras do mapa Porta-avioes.
 *
 * - Pecas do caca caem de aviao de tempos em tempos sobre os conveses. Com 5
 *   pecas o time monta o caca. Na vez, L > CACA: ele decola, passa rasante e
 *   solta um missil poderoso no melhor alvo inimigo. Pousa de volta no fim da
 *   rodada e precisa de uma vez para reabastecer antes de voar de novo.
 *   Uma explosao em cima do caca estacionado destroi o caca (volta a 0 pecas).
 * - Um aviao larga uma corda. Quem pegar amarra a corda da proa do seu
 *   porta-avioes ate a proa do inimigo: da para atravessar andando. A corda e
 *   terreno; um tiro em cima corta, e outra corda cai mais tarde.
 */

import { WORLD_W } from '../data/constants';
import { CARRIER } from '../data/carrier';
import { AIR, ROPE } from '../data/materials';
import { evalBoom } from './ai';
import { emit } from './combat';
import { part, rand } from './fx';
import type { Rng } from './rng';
import { markDirty } from './terrain';
import type { PlaneDrop, Projectile, TeamId, World } from './types';

/** Valor de `FrameInput.call` que pede a decolagem do caca. */
export const JET_CALL = 99;
/** Vezes do proprio time reabastecendo depois de pousar. */
export const JET_REARM = 1;
/** Velocidade maxima do caca (px por quadro). */
export const JET_SPEED = 3.2;
/** Altura do voo rasante. */
export const JET_RUN_Y = CARRIER.deck - 42;
/** Primeira corda cai nesta vez; se cortada, outra a cada ROPE_EVERY vezes. */
export const ROPE_TURN = 5;
export const ROPE_EVERY = 8;
/** Uma peca do caca cai a cada tantas vezes. */
export const PART_EVERY = 3;
/** A CPU so chama o caca se o alvo valer isto. */
export const JET_AI_MIN = 30;

/** Proa (x da ponta) do porta-avioes de cada time. */
export function bowX(team: TeamId): number {
  return team === 0 ? CARRIER.hulls[0][1] : CARRIER.hulls[1][0];
}

/** Altura da corda em x (cede no meio). */
export function ropeY(x: number): number {
  const a = bowX(0);
  const b = bowX(1);
  const t = (x - a) / (b - a);
  return Math.round(CARRIER.deck + CARRIER.ropeSag * 4 * t * (1 - t));
}

/** A corda esta inteira de proa a proa. */
export function ropeIntact(w: World): boolean {
  for (let x = bowX(0) + 1; x < bowX(1); x++) {
    const y = ropeY(x);
    let ok = false;
    for (let dy = -1; dy <= 1 && !ok; dy++) ok = w.terrain[(y + dy) * WORLD_W + x] === ROPE;
    if (!ok) return false;
  }
  return true;
}

/**
 * Amarra a corda de proa a proa (so ocupa onde for ar). Tem 2 px de grossura:
 * com 1 px o soldado afundava na linha quando ela subia e caia.
 */
export function tieRope(w: World): void {
  for (let x = bowX(0) + 1; x < bowX(1); x++) {
    for (let dy = 0; dy <= 1; dy++) {
      const i = (ropeY(x) + dy) * WORLD_W + x;
      if (w.terrain[i] === AIR) w.terrain[i] = ROPE;
    }
  }
  markDirty(w, bowX(0), CARRIER.deck - 2, bowX(1), CARRIER.deck + CARRIER.ropeSag + 2);
  emit(w, { kind: 'sfx', name: 'pick' });
  emit(w, { kind: 'banner', text: '🪢 CORDA AMARRADA NO PORTA-AVIÕES INIMIGO! DÁ PARA ATRAVESSAR' });
}

/** Um x no convoo (fora da ilha) de um dos porta-avioes. */
export function deckX(rng: Rng): number {
  const team = rng.chance(0.5) ? 0 : 1;
  const [x0, x1] = CARRIER.hulls[team];
  const [i0, i1] = CARRIER.islands[team];
  for (let k = 0; k < 8; k++) {
    const x = Math.round(rng.range(x0 + 8, x1 - 8));
    if (x < i0 - 6 || x > i1 + 6) return x;
  }
  return team === 0 ? x1 - 30 : x0 + 30;
}

/** Entregas do aviao no comeco desta vez: pecas do caca e a corda. */
export function carrierDrops(w: World, rng: Rng): PlaneDrop[] {
  if (!w.carrier) return [];
  const drops: PlaneDrop[] = [];
  if (w.turnN % PART_EVERY === 0) drops.push({ kind: 'crate', x: deckX(rng), type: 'jetpart', done: false });
  const ropeTime = w.turnN === ROPE_TURN || (w.turnN > ROPE_TURN && (w.turnN - ROPE_TURN) % ROPE_EVERY === 0);
  const waiting = w.crates.some((c) => c.alive && c.type === 'rope');
  if (ropeTime && !waiting && !ropeIntact(w)) drops.push({ kind: 'crate', x: deckX(rng), type: 'rope', done: false });
  return drops;
}

/** Peca do caca pega por alguem do time. */
export function addJetPart(w: World, team: TeamId): void {
  const T = w.teams[team];
  if ((T.jetParts ?? 0) >= CARRIER.jetParts) {
    // caca ja montado: a peca vai para a mochila do engenheiro
    T.inv.parts++;
    emit(w, { kind: 'banner', text: 'PEÇAS DE MONTAR! 🔧 +1' });
    return;
  }
  T.jetParts = (T.jetParts ?? 0) + 1;
  if (T.jetParts >= CARRIER.jetParts) {
    emit(w, { kind: 'banner', text: '✈ CAÇA MONTADO! NA VEZ, APERTE L PARA DECOLAR' });
  } else {
    emit(w, { kind: 'banner', text: `✈ PEÇA DO CAÇA ${T.jetParts}/${CARRIER.jetParts}` });
  }
}

/** O caca deste time esta montado, no convoo e abastecido. */
export function jetReady(w: World, team: TeamId): boolean {
  const T = w.teams[team];
  return !!w.carrier && (T.jetParts ?? 0) >= CARRIER.jetParts && !T.jetAway && !((T.jetCool ?? 0) > 0) && !w.jet;
}

/** Comeco da vez do time: o caca volta e reabastece. */
export function jetTurn(w: World, team: TeamId): void {
  if (!w.carrier) return;
  const T = w.teams[team];
  if (T.jetAway) {
    T.jetAway = false;
    T.jetCool = JET_REARM;
    emit(w, { kind: 'banner', text: '✈ CAÇA POUSOU NO PORTA-AVIÕES: REABASTECENDO' });
    return;
  }
  const cool = T.jetCool ?? 0;
  if (cool > 0) {
    T.jetCool = cool - 1;
    if (T.jetCool === 0 && (T.jetParts ?? 0) >= CARRIER.jetParts) {
      emit(w, { kind: 'banner', text: '✈ CAÇA PRONTO PARA DECOLAR (L)' });
    }
  }
}

/** Melhor x para o missil do caca, e quanto vale. */
export function jetTarget(w: World, team: TeamId): { x: number; value: number } {
  const dir = team === 0 ? 1 : -1;
  const start = CARRIER.jetX[team];
  let best = { x: bowX((1 - team) as TeamId) + dir * 60, value: 0 };
  for (const u of w.units) {
    if (!u.alive || u.team === team || u.hidden) continue;
    // so alvos a frente da decolagem (atras, o missil cairia no proprio convoo)
    if ((u.x - start) * dir < 60) continue;
    const value = evalBoom(w, team, u.x, u.y - 4, 'jet');
    if (value > best.value) best = { x: u.x, value };
  }
  return best;
}

/** Decola o caca do time da vez; a decolagem gasta a vez. */
export function launchJet(w: World): boolean {
  const team = w.cur;
  if (w.phase !== 'aim' || w.fired || !jetReady(w, team)) {
    if (w.carrier && w.phase === 'aim') emit(w, { kind: 'banner', text: '✈ CAÇA NÃO ESTÁ PRONTO' });
    return false;
  }
  const t = jetTarget(w, team);
  w.jet = {
    team,
    x: CARRIER.jetX[team],
    y: CARRIER.deck - 4,
    vx: 0.4,
    dir: team === 0 ? 1 : -1,
    tx: t.x,
    dropped: false,
  };
  w.teams[team].jetAway = true;
  w.fired = true;
  w.charging = false;
  w.phase = 'fire';
  w.fireT = 0;
  w.settle = 0;
  emit(w, { kind: 'sfx', name: 'plane' });
  emit(w, { kind: 'banner', text: '✈ CAÇA DECOLOU!' });
  return true;
}

/** Voo do caca: corrida no convoo, subida, rasante e missil no alvo. */
export function stepJet(w: World): void {
  const J = w.jet;
  if (!J) return;
  J.vx = Math.min(JET_SPEED, J.vx + 0.06);
  J.x += J.vx * J.dir;
  // sai do convoo e sobe para o rasante
  if ((J.x - bowX(J.team)) * J.dir > -20) J.y = Math.max(JET_RUN_Y, J.y - 0.9);
  if (w.frame % 2 === 0) part(w, J.x - J.dir * 10, J.y + 1, -J.dir * 0.3, rand(-0.1, 0.1), [255, 170, 60], 10, 0, 1);

  if (!J.dropped && (J.x - J.tx) * J.dir >= 0) {
    J.dropped = true;
    const shooter = w.units[w.active[J.team]];
    const p: Projectile = {
      id: w.nextProjId++,
      type: 'missile',
      x: J.x,
      y: J.y + 5,
      vx: 0,
      vy: 1.5,
      fuse: 9999,
      age: 0,
      owner: shooter?.id ?? -1,
      team: J.team,
      src: { team: J.team, role: 'radio', uid: shooter?.id ?? -1, kind: 'boom' },
      wm: 0,
      trail: [],
      jet: true,
    };
    w.projs.push(p);
    emit(w, { kind: 'sfx', name: 'whistle' });
    emit(w, { kind: 'banner', text: '✈ MÍSSIL DO CAÇA!' });
  }
  if (J.x < -40 || J.x > WORLD_W + 40) w.jet = null;
}

/** O caca ainda segura a troca de vez (ate soltar o missil). */
export function jetBusy(w: World): boolean {
  return !!w.jet && !w.jet.dropped;
}

/** Explosao em cima do caca estacionado: destroi e zera as pecas. */
export function jetBlast(w: World, x: number, y: number, r: number): void {
  if (!w.carrier) return;
  for (const team of [0, 1] as const) {
    const T = w.teams[team];
    if ((T.jetParts ?? 0) < CARRIER.jetParts || T.jetAway) continue;
    if (Math.hypot(x - CARRIER.jetX[team], y - (CARRIER.deck - 3)) > r + 8) continue;
    T.jetParts = 0;
    T.jetCool = 0;
    emit(w, { kind: 'banner', text: '✈ CAÇA DESTRUÍDO NO CONVÉS! JUNTE AS PEÇAS DE NOVO' });
    emit(w, { kind: 'shake', amount: 3 });
    for (let k = 0; k < 14; k++) part(w, CARRIER.jetX[team] + rand(-8, 8), CARRIER.deck - 4, rand(-1.5, 1.5), rand(-2.5, -0.5), [120, 126, 134], rand(30, 60), 0.08, 2, 2);
  }
}
