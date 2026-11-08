/**
 * Modos novos: Missao secreta, Conquista (territorios), Resgate (cela com
 * prisioneiro) e Forte de travesseiros. Montagem no comeco da partida,
 * pontos no fim de cada vez e a vitoria. Numeros em data/gadgets.ts.
 */

import { WORLD_H, WORLD_W } from '../data/constants';
import { CELL, FORT, MISSION, TERRITORY } from '../data/gadgets';
import { CLOTH } from '../data/materials';
import { ROLES, TEAM_NAMES, type RoleId } from '../data/roles';
import type { MapDef } from '../data/maps';
import { emit } from './combat';
import { makeGadget } from './gadgets';
import type { Rng } from './rng';
import { groundAt, markDirty, solid, surfaceAt, waterY } from './terrain';
import type { GameMode, Mission, TeamId, World } from './types';

/** Texto curto do objetivo de cada modo (banner do comeco e HUD). */
export const MODE_GOAL: Readonly<Record<GameMode, string>> = {
  mata: 'OBJETIVO: ELIMINAR TODOS OS INIMIGOS',
  vip: 'OBJETIVO: DERRUBAR O GENERAL INIMIGO',
  rei: 'OBJETIVO: FICAR NA LATA E FAZER 4 PONTOS',
  bandeira: 'OBJETIVO: ENCOSTAR NA BANDEIRA INIMIGA',
  missao: 'OBJETIVO: CUMPRIR SUA MISSÃO SECRETA',
  territorio: `OBJETIVO: DOMINAR AS BANDEIRINHAS E FAZER ${TERRITORY.win} PONTOS`,
  resgate: 'OBJETIVO: SOLTAR O PRISIONEIRO DA CELA',
  forte: 'OBJETIVO: DEFENDER O FORTE E PEGAR A BANDEIRA INIMIGA',
};

/** Chao seco e firme perto de x: nem agua, nem queda da mesa, nem fundo do mundo. */
function dryFloor(w: World, x: number): number | null {
  const y = groundAt(w.terrain, x);
  if (y >= WORLD_H - 12) return null;
  if (waterY(w, x) <= y + 2) return null;
  if (w.fallY !== undefined && y >= w.fallY) return null;
  // precisa caber um soldado em pe (nada de dentro do tronco ou da parede)
  if (solid(w.terrain, x, y - 2) || solid(w.terrain, x, y - 12)) return null;
  return y;
}

/** O lugar seco mais perto do meio do mapa, alternando os dois lados. */
export function centerSpot(w: World): { x: number; y: number } {
  for (let k = 0; k < 60; k++) {
    for (const x of k === 0 ? [WORLD_W / 2] : [WORLD_W / 2 - k * 4, WORLD_W / 2 + k * 4]) {
      const y = dryFloor(w, x);
      if (y !== null) return { x, y: y - 1 };
    }
  }
  return { x: WORLD_W / 2, y: surfaceAt(w.terrain, WORLD_W / 2) - 1 };
}

function pickMission(w: World, team: TeamId, rng: Rng): Mission {
  const kind = rng.pick(['alvo', 'estrago', 'centro', 'baixas'] as const);
  if (kind === 'alvo') {
    const foes = w.units.filter((u) => u.team !== team && !ROLES[u.role].vehicle);
    const t = foes.length > 0 ? rng.pick(foes) : undefined;
    if (t) return { kind, target: t.id, need: 1, have: 0 };
  }
  if (kind === 'estrago') return { kind, target: -1, need: MISSION.estrago, have: 0 };
  if (kind === 'centro') return { kind, target: -1, need: MISSION.centro, have: 0 };
  return { kind: 'baixas', target: -1, need: MISSION.baixas, have: 0 };
}

/** Texto da missao, para o banner do comeco da vez. */
export function missionText(w: World, m: Mission): string {
  switch (m.kind) {
    case 'alvo': {
      const t = w.units[m.target];
      return `MISSÃO SECRETA: ELIMINE ${t ? t.name.toUpperCase() : 'O ALVO'}`;
    }
    case 'estrago':
      return `MISSÃO SECRETA: CAUSE ${m.need} DE DANO (${m.have}/${m.need})`;
    case 'centro':
      return `MISSÃO SECRETA: TERMINE ${m.need} VEZES NO MEIO DO MAPA (${m.have}/${m.need})`;
    default:
      return `MISSÃO SECRETA: ELIMINE ${m.need} INIMIGOS (${m.have}/${m.need})`;
  }
}

/** Parede de travesseiro na frente do time. */
function pillowWall(w: World, x: number): void {
  const top = surfaceAt(w.terrain, x);
  if (top >= WORLD_H - 4) return;
  const t = w.terrain;
  const x0 = Math.round(x - FORT.w / 2);
  for (let y = Math.max(0, top - FORT.h); y <= Math.min(WORLD_H - 1, top + 2); y++) {
    for (let xx = x0; xx < x0 + FORT.w; xx++) {
      if (xx >= 0 && xx < WORLD_W && t[y * WORLD_W + xx] === 0) t[y * WORLD_W + xx] = CLOTH;
    }
  }
  markDirty(w, x0 - 1, top - FORT.h - 1, x0 + FORT.w + 1, top + 3);
}

/** Monta o que o modo precisa no mundo recem-criado. */
export function setupMode(w: World, def: MapDef, rng: Rng): void {
  switch (w.mode) {
    case 'missao':
      w.missions = [pickMission(w, 0, rng), pickMission(w, 1, rng)];
      break;
    case 'territorio': {
      w.zones = [0.25, 0.5, 0.75].map((k) => {
        const s = centerSpotNear(w, Math.round(WORLD_W * k));
        return { x: s, owner: -1 as const };
      });
      break;
    }
    case 'resgate': {
      const s = centerSpot(w);
      const g = makeGadget('cell', s.x, s.y);
      g.role = rng.pick<RoleId>(['rifle', 'grenade', 'bazooka', 'medic', 'sniper']);
      w.gadgets.push(g);
      w.hint = {
        x: s.x,
        y: s.y - 20,
        t: CELL.hintFrames,
        text: 'UM SOLDADO ESTÁ PRESO NA CELA! CHEGUE NELA PRIMEIRO PARA SOLTÁ-LO: ELE ENTRA NO SEU TIME',
      };
      break;
    }
    case 'forte': {
      const inner0 = Math.max(...def.slots[0]);
      const inner1 = Math.min(...def.slots[1]);
      pillowWall(w, inner0 + FORT.gap);
      pillowWall(w, inner1 - FORT.gap);
      break;
    }
    default:
      break;
  }
}

/** Territorio perto de x em chao seco. */
function centerSpotNear(w: World, x0: number): number {
  for (let k = 0; k < 30; k++) {
    for (const x of k === 0 ? [x0] : [x0 - k * 4, x0 + k * 4]) {
      if (dryFloor(w, x) !== null) return x;
    }
  }
  return x0;
}

/**
 * Comeco da vez: na primeira, o objetivo; na missao, o lembrete da missao do
 * time (a da CPU fica escondida).
 */
export function modeTurnStart(w: World, reveal: boolean): void {
  if (w.turnN === 1) emit(w, { kind: 'banner', text: MODE_GOAL[w.mode] });
  const m = w.missions[w.cur];
  if (w.mode !== 'missao' || !m) return;
  emit(w, { kind: 'banner', text: reveal ? missionText(w, m) : 'O CÁQUI TEM UMA MISSÃO SECRETA...' });
}

/** Quem esta dentro do territorio. */
function holders(w: World, x: number): Set<TeamId> {
  const s = new Set<TeamId>();
  for (const u of w.units) {
    if (!u.alive || u.hidden || u.inTank >= 0 || !u.placed) continue;
    if (Math.abs(u.x - x) <= TERRITORY.r) s.add(u.team);
  }
  return s;
}

/** Fim da vez: territorios contam ponto e a missao do time anda. */
export function modeEndTurn(w: World): void {
  if (w.mode === 'territorio') {
    for (const z of w.zones) {
      const h = holders(w, z.x);
      if (h.size === 1) {
        const team = [...h][0];
        if (z.owner !== team) emit(w, { kind: 'banner', text: `TERRITÓRIO DO ${TEAM_NAMES[team]}!` });
        z.owner = team;
      }
      const o = z.owner;
      if (o !== -1) w.teams[o].score++;
    }
  }
  const m = w.missions[w.cur];
  const T = w.turn;
  if (w.mode === 'missao' && m && T) {
    if (m.kind === 'estrago') m.have += Math.round(T.dmg);
    else if (m.kind === 'baixas') m.have += T.kills;
    else if (m.kind === 'centro') {
      if (w.units.some((u) => u.alive && u.team === w.cur && Math.abs(u.x - WORLD_W / 2) <= MISSION.centroR)) m.have++;
    } else {
      const t = w.units[m.target];
      m.have = !t || !t.alive ? 1 : 0;
    }
  }
}

/** Vitoria pelos modos novos; null se nenhum time completou. */
export function modeWinner(w: World): TeamId | null {
  if (w.mode === 'territorio') {
    const [a, b] = [w.teams[0].score, w.teams[1].score];
    if (a >= TERRITORY.win && a > b) return 0;
    if (b >= TERRITORY.win && b > a) return 1;
  }
  if (w.mode === 'missao') {
    for (const team of [0, 1] as TeamId[]) {
      const m = w.missions[team];
      if (!m) continue;
      if (m.kind === 'alvo') {
        const t = w.units[m.target];
        if (!t || !t.alive) m.have = 1;
      }
      if (m.have >= m.need) return team;
    }
  }
  return null;
}
