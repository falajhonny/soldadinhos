/**
 * Colete salva-vidas da morte subita: um aviao larga o colete num ponto
 * qualquer; o soldado que pegar e aguentar 3 rodadas vivo vence pelo time.
 * Se ele morrer, o colete cai no chao e qualquer um pode pegar. Quem veste nao
 * se afoga (boia na agua), entao so morre em combate.
 */

import { WORLD_W } from '../data/constants';
import { ROLES } from '../data/roles';
import { emit } from './combat';
import { clamp, type Rng } from './rng';
import { solid, surfaceAt, waterY } from './terrain';
import type { TeamId, Unit, World } from './types';

/** Vezes (as duas equipes) que quem veste precisa aguentar: 3 rodadas. */
export const VEST_TURNS = 6;

/** Rodadas que ainda faltam para quem veste o colete vencer. */
export function vestRoundsLeft(w: World): number {
  return Math.ceil((w.vest?.left ?? VEST_TURNS) / 2);
}

/** Quem esta com o colete agora, ou undefined. */
export function vestHolder(w: World): Unit | undefined {
  const v = w.vest;
  if (!v || v.holder < 0) return undefined;
  const u = w.units[v.holder];
  return u && u.alive ? u : undefined;
}

/** Um x sobre terra firme (fora da agua) para o colete cair. */
export function vestDropX(w: World, rng: Rng): number {
  const dry: number[] = [];
  for (let x = 40; x <= WORLD_W - 40; x += 4) {
    if (surfaceAt(w.terrain, x) < waterY(w, x) - 4) dry.push(x);
  }
  // tudo alagado: cai em qualquer lugar (e boia)
  return dry.length ? rng.pick(dry) : Math.round(rng.range(40, WORLD_W - 40));
}

/** O aviao soltou o colete neste x. */
export function spawnVest(w: World, x: number, y: number): void {
  w.vest = { x, y, vy: 0.2, para: true, holder: -1, left: VEST_TURNS };
  emit(w, { kind: 'banner', text: '🦺 COLETE SALVA-VIDAS! QUEM AGUENTAR 3 RODADAS COM ELE VENCE' });
}

/** Pode vestir: soldado vivo a pe (nao veiculo, nao escondido nem caindo). */
function canWear(u: Unit): boolean {
  return u.alive && u.placed && !u.hidden && !u.para && u.inTank < 0 && !ROLES[u.role].vehicle;
}

/** Colete caindo, boiando, sendo pego ou largado quando quem veste morre. */
export function stepVest(w: World): void {
  const v = w.vest;
  if (!v) return;
  if (v.holder >= 0) {
    const u = w.units[v.holder];
    if (u && u.alive) {
      v.x = u.x;
      v.y = u.y;
      return;
    }
    // quem vestia morreu: o colete cai ali e a contagem recomeca
    if (u) {
      u.vest = false;
      v.x = u.x;
      v.y = u.y - 6;
    }
    v.holder = -1;
    v.vy = -1.2;
    v.para = false;
    v.left = VEST_TURNS;
    emit(w, { kind: 'banner', text: '🦺 O COLETE CAIU! QUALQUER UM PODE PEGAR' });
    return;
  }

  if (v.para) {
    v.vy = Math.min(v.vy + 0.03, 0.45);
    v.x = clamp(v.x + w.windVis * 0.3, 4, WORLD_W - 4);
  } else v.vy = Math.min(v.vy + 0.12, 5);
  const wl = waterY(w, v.x);
  if (solid(w.terrain, v.x, v.y + v.vy + 1)) {
    if (v.para || v.vy > 1) emit(w, { kind: 'sfx', name: 'thud' });
    v.para = false;
    v.vy = 0;
  } else if (v.y + v.vy >= wl) {
    // salva-vidas boia
    if (v.para || v.vy > 1) emit(w, { kind: 'sfx', name: 'splash' });
    v.para = false;
    v.vy = 0;
    v.y = wl;
  } else v.y += v.vy;

  if (v.para) return;
  for (const u of w.units) {
    if (!canWear(u)) continue;
    if (Math.abs(u.x - v.x) < 8 && Math.abs(u.y - v.y) < 12) {
      v.holder = u.id;
      v.left = VEST_TURNS;
      u.vest = true;
      emit(w, { kind: 'sfx', name: 'pick' });
      emit(w, { kind: 'banner', text: `🦺 ${u.name.toUpperCase()} VESTIU O COLETE! AGUENTE 3 RODADAS` });
      return;
    }
  }
}

/** Fim de uma vez: quem veste o colete aguentou mais uma. */
export function vestTick(w: World): void {
  const u = vestHolder(w);
  const v = w.vest;
  if (!u || !v) return;
  v.left = Math.max(0, v.left - 1);
  if (v.left > 0 && v.left % 2 === 0) {
    const n = v.left / 2;
    emit(w, { kind: 'banner', text: `🦺 COLETE: ${n} RODADA${n > 1 ? 'S' : ''} PARA ${u.name.toUpperCase()} VENCER` });
  }
}

/** Time que venceu pelo colete, ou null. */
export function vestWinner(w: World): TeamId | null {
  const u = vestHolder(w);
  return u && w.vest && w.vest.left <= 0 ? u.team : null;
}
