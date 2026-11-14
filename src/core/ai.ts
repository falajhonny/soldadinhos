/**
 * Planejador da CPU. Especificacao secao 9.
 *
 * A CPU simula os tiros com stepProj, a MESMA funcao do jogo, escolhe o plano de
 * maior pontuacao e so depois aplica um erro conforme a dificuldade. O erro e
 * sempre pequeno e continuo: nunca um tiro absurdo, nunca um tiro perfeito.
 */

import { AI_WEIGHTS, DIFFICULTIES } from '../data/difficulty';
import { G, JUMP_VX, JUMP_VY, WORLD_W } from '../data/constants';
import { MISSION, TERRITORY } from '../data/gadgets';
import { BOOMS, type BoomId } from '../data/booms';
import { BLUEPRINTS, BULLETS, aimLimits, FLAMER, MEDKIT, ROLES } from '../data/roles';
import { STRUCTURES } from '../data/maps';
import { Rng, clamp } from './rng';
import { solid, waterY } from './terrain';
import {
  aimDir,
  bodyHits,
  hitBodies,
  makeProj,
  muzzle,
  onGround,
  raycast,
  stepProj,
  vehicleProj,
  walkStep,
  type Body,
} from './physics';
import { aaCovering } from './combat';
import { bossDist, liveBoss } from './bossBody';
import { BOSS_TEAM } from '../data/bosses';
import type { AiPlan, TeamId, Unit, World } from './types';

/** Pontuacao de uma explosao em (x, y). Especificacao secao 9 (evalBoom). */
export function evalBoom(w: World, team: TeamId, x: number, y: number, boomId: BoomId): number {
  const def = BOOMS[boomId];
  const R = def.r * 1.75;
  let s = 0;
  const hasMissile = w.units.some(
    (u) => u.alive && u.team === team && u.role === 'radio' && u.ammo !== 0,
  );

  for (const u of w.units) {
    if (!u.alive || u.hidden) continue;
    const tank = u.inTank >= 0 ? w.tanks[u.inTank] : undefined;
    const ux = tank ? tank.x : u.x;
    const uy = tank ? tank.y : u.y;
    const d = Math.hypot(ux - x, uy - u.hh / 2 - y);
    if (d >= R) continue;
    const dm = def.dmg * (1 - d / R);
    if (u.team !== team) {
      if (tank) s += dm * AI_WEIGHTS.inTank;
      else if (u.role === 'launcher') s += dm * AI_WEIGHTS.launcherMul + AI_WEIGHTS.launcherBonus;
      else if (u.vip || u.vest) s += dm * AI_WEIGHTS.vipMul;
      else s += dm;
      if (!tank && dm >= u.hp) s += AI_WEIGHTS.killBonus;
    } else {
      s -= dm * AI_WEIGHTS.friendlyFire + (dm >= u.hp ? AI_WEIGHTS.friendlyKill : 0);
    }
  }

  for (const st of w.structs) {
    if (!st.alive || st.team === team) continue;
    const reach = def.r * 1.4;
    const d = Math.hypot(st.x - x, st.y - 6 - y);
    if (d >= reach) continue;
    s +=
      def.dmg *
      (1 - d / reach) *
      (hasMissile ? AI_WEIGHTS.aaWithRadio : AI_WEIGHTS.aaWithoutRadio);
  }

  if (w.hide?.alive && w.hide.occ >= 0) {
    const occ = w.units[w.hide.occ];
    if (occ && occ.team !== team) {
      const d = Math.hypot(w.hide.x - x, w.hide.y - 8 - y);
      if (d < R) s += def.dmg * (1 - d / R) * 0.5;
    }
  }

  // chefe: a escorta nao acerta o proprio chefe; os verdes miram nele
  const boss = liveBoss(w);
  if (boss) {
    const d = bossDist(boss, x, y);
    if (d < R) {
      const dm = def.dmg * (1 - d / R);
      s += team === BOSS_TEAM ? -(dm + 25) : dm;
    }
  }

  s += digValue(w, team, x, y, def.r) + breachValue(w, team, x, y, def.r);

  // sem dano nenhum, prefere cair perto do inimigo mais proximo
  if (s === 0) {
    let md = Number.POSITIVE_INFINITY;
    for (const u of w.units) {
      if (u.alive && u.team !== team && !u.hidden) md = Math.min(md, Math.hypot(u.x - x, u.y - y));
    }
    if (Number.isFinite(md)) s = -md * AI_WEIGHTS.movePerPx;
  }
  return s;
}

/** Veiculo enterrado que este time pode desenterrar e usar. */
function myBuried(w: World, team: TeamId): World['tanks'] {
  return w.tanks.filter(
    (t) => t.alive && t.state === 'buried' && (t.owner === team || (t.owner < 0 && t.kind === 'tank')),
  );
}

/**
 * Valor de cavar: uma explosao acima do proprio submarino (ou do tanque)
 * enterrado tira terra de cima dele. Vale menos que ferir o inimigo, mais que
 * um tiro perdido, entao a CPU cava quando nao tem alvo bom.
 */
function digValue(w: World, team: TeamId, x: number, y: number, r: number): number {
  let s = 0;
  for (const t of myBuried(w, team)) {
    if (y > t.y + 2) continue;
    const tank = t.kind === 'tank';
    const reach = tank ? r + 12 : r + 28;
    const d = Math.hypot(t.x - x, t.y - (tank ? 20 : 10) - y);
    if (d < reach) s += (tank ? DIG_TANK * tankWant(w, team) : DIG_VALUE) * (1 - d / reach);
  }
  return s;
}
/** Parte da explosao que serve ao tanque: cavar ate ele ou abrir o caminho. */
function tankWorkAt(w: World, team: TeamId, x: number, y: number, r: number): number {
  let s = breachValue(w, team, x, y, r);
  for (const t of myBuried(w, team)) {
    if (t.kind !== 'tank' || y > t.y + 2) continue;
    const reach = r + 12;
    const d = Math.hypot(t.x - x, t.y - 20 - y);
    if (d < reach) s += DIG_TANK * tankWant(w, team) * (1 - d / reach);
  }
  return s;
}

/** Pontos de uma explosao bem em cima do veiculo enterrado. */
const DIG_VALUE = 16;
/** Cavar ate o tanque de guerra (vezes a vontade de pegar o tanque). */
const DIG_TANK = 24;


/**
 * Caminho para entrar num veiculo pronto deste time: alguma posicao alcancavel
 * a pe precisa chegar perto dele (ou na beira da cratera dele, de onde o
 * soldado cai la dentro). Devolve direcao, distancia a andar e o valor.
 */
function enterPlan(
  w: World,
  team: TeamId,
  u: Unit,
  positions: Ghost[],
): { dir: -1 | 0 | 1; dist: number; value: number } | null {
  let best: { dir: -1 | 0 | 1; dist: number; value: number } | null = null;
  for (const t of w.tanks) {
    if (!t.alive || t.state !== 'ok' || t.driver >= 0) continue;
    if (t.owner >= 0 && t.owner !== team) continue;
    if (t.kind === 'sub' && t.ammo === 0) continue;
    const dx = t.x - u.x;
    const dist = Math.abs(dx);
    if (dist > w.fuel + 4) continue;
    // ja ao lado, ou uma posicao alcancavel ate a beira (no maximo 40 px) e acima
    const reach = positions.some((p) => Math.abs(p.x - t.x) <= 40 && p.y <= t.y + 4);
    if (!reach && dist > 14) continue;
    const value = t.kind === 'sub' ? ENTER_SUB + t.ammo * 5 : ENTER_TANK * tankWant(w, team);
    if (!best || value > best.value) best = { dir: dx === 0 ? 1 : dx > 0 ? 1 : -1, dist: dist + 6, value };
  }
  return best;
}
/**
 * Vantagem do time: (vida dele - vida do inimigo) / vida total, de -1 a 1.
 */
export function advantage(w: World, team: TeamId): number {
  let a = 0;
  let b = 0;
  for (const u of w.units) {
    if (!u.alive) continue;
    if (u.team === team) a += u.hp;
    else b += u.hp;
  }
  return a + b > 0 ? (a - b) / (a + b) : 0;
}

/**
 * Quanto a CPU quer o tanque de guerra: 1 empatado, ate 2,5 na frente (com
 * vantagem, garantir o tanque fecha a partida).
 */
function tankWant(w: World, team: TeamId): number {
  const adv = advantage(w, team);
  return adv > 0 ? 1 + Math.min(1, adv * 3) * 1.5 : 1;
}

/**
 * Plano de longo prazo com o tanque: andar na direcao dele (tanque pronto e
 * longe) ou, com o engenheiro, ir ate o tanque quebrado e consertar.
 */
function tankPlan(
  w: World,
  team: TeamId,
  u: Unit,
  positions: Ghost[],
): { kind: 'enter' | 'repair'; dir: -1 | 0 | 1; dist: number; value: number } | null {
  let best: { kind: 'enter' | 'repair'; dir: -1 | 0 | 1; dist: number; value: number } | null = null;
  const want = tankWant(w, team);
  for (const t of w.tanks) {
    if (t.kind !== 'tank' || !t.alive || t.driver >= 0) continue;
    if (t.state === 'broken' && u.role === 'engineer') {
      // posicao alcancavel ao lado do tanque: anda e conserta
      const p = positions
        .filter((q) => Math.abs(q.x - t.x) < 20 && Math.abs(q.y - t.y) < 12)
        .sort((a, b) => a.d - b.d)[0];
      if (p) {
        const value = (REPAIR_TANK + t.fix * 10) * want;
        if (!best || value > best.value) best = { kind: 'repair', dir: p.dir, dist: p.d, value };
        continue;
      }
    }
    if (t.state !== 'ok' && !(t.state === 'broken' && u.role === 'engineer')) continue;
    // longe demais para hoje: chega o mais perto possivel
    const dir: 1 | -1 = t.x > u.x ? 1 : -1;
    const far = positions
      .filter((q) => q.dir === dir && q.d > 0)
      .sort((a, b) => Math.abs(a.x - t.x) - Math.abs(b.x - t.x))[0];
    if (!far || Math.abs(far.x - t.x) >= Math.abs(u.x - t.x) - 8) continue;
    // quem esta mais perto do tanque vai primeiro; quem ja vinha vindo continua
    const runner = tankRunner && tankRunner.w === w && tankRunner.uid === u.id ? RUNNER_BONUS : 0;
    const value = APPROACH_TANK * want - Math.abs(far.x - t.x) * 0.05 + runner;
    if (!best || value > best.value) best = { kind: 'enter', dir, dist: far.d, value };
  }
  return best;
}
/**
 * Bonus de um tiro que antes anda para mais perto do tanque livre (pronto, ou
 * quebrado quando quem anda e o engenheiro). Cresce com a vantagem.
 */
function tankPull(w: World, team: TeamId, p: { uid: number; dir: number; dist: number }): number {
  if (p.dist <= 0) return 0;
  const u = w.units[p.uid];
  if (!u || u.inTank >= 0 || ROLES[u.role].vehicle) return 0;
  let best = 0;
  for (const t of w.tanks) {
    if (t.kind !== 'tank' || !t.alive || t.driver >= 0) continue;
    if (t.state !== 'ok' && !(t.state === 'broken' && u.role === 'engineer')) continue;
    const gain = Math.abs(u.x - t.x) - Math.abs(u.x + p.dir * p.dist - t.x);
    if (gain > 0) best = Math.max(best, gain * TANK_PULL * tankWant(w, team));
  }
  return best;
}
/** Pontos por px que o tiro aproxima o soldado do tanque. */
const TANK_PULL = 0.08;

/** Soldado que a CPU mandou rumo ao tanque no turno anterior. */
let tankRunner: { w: World; uid: number } | null = null;
const RUNNER_BONUS = 20;

/** Valor de andar rumo ao tanque e de consertar (mais 10 por conserto ja feito). */
const APPROACH_TANK = 28;
const REPAIR_TANK = 40;

/** Valor de entrar no submarino (mais 5 por missil) e no tanque. */
const ENTER_SUB = 70;
const ENTER_TANK = 55;

/** Pontuacao de um kit medico em (x, y). */
export function evalHeal(w: World, team: TeamId, x: number, y: number): number {
  let s = 0;
  for (const u of w.units) {
    if (!u.alive || u.hidden) continue;
    if (Math.hypot(u.x - x, u.y - 8 - y) >= MEDKIT.radius) continue;
    const h = Math.min(MEDKIT.heal, u.max - u.hp);
    s += u.team === team ? h : -h;
  }
  return s * 0.9;
}

/** Valor de uma caixa para a CPU (a armadilha parece kit medico). */
function crateValue(w: World, team: TeamId, u: Unit, type: string): number {
  switch (type) {
    case 'radio':
      return 30;
    case 'med':
    case 'trap':
      return u.hp < u.max ? Math.min(28, (u.max - u.hp) * 0.45) + 4 : 6;
    case 'gold':
      return 15;
    case 'ammo':
      return w.units.some((o) => o.alive && o.team === team && o.role === 'radio') ? 13 : 10;
    case 'para':
      return 14;
    case 'parts':
      return 11;
    case 'jetpart':
      return 26;
    case 'rope':
      return 18;
    case 'jetpack':
      return 16;
    case 'shovel':
      return 10;
    default:
      return 0;
  }
}

/**
 * Pontos por caixas pousadas que a unidade pega ao andar `dist` na direcao
 * `dir` (o caminho cobre de u.x ate u.x + dir*dist).
 */
export function crateBonus(w: World, team: TeamId, p: { uid: number; dir: number; dist: number }): number {
  const u = w.units[p.uid];
  if (!u || u.inTank >= 0 || ROLES[u.role].vehicle) return 0;
  const x0 = Math.min(u.x, u.x + p.dir * p.dist) - 6;
  const x1 = Math.max(u.x, u.x + p.dir * p.dist) + 6;
  let v = 0;
  for (const c of w.crates) {
    if (!c.alive || c.para) continue;
    if (c.team !== undefined && c.team !== team) continue;
    if (c.x < x0 || c.x > x1 || Math.abs(c.y - u.y) > 30) continue;
    v += crateValue(w, team, u, c.type);
  }
  // colete salva-vidas no chao: vale muito (vence a partida)
  const vest = w.vest;
  if (vest && vest.holder < 0 && !vest.para && vest.x >= x0 && vest.x <= x1 && Math.abs(vest.y - u.y) < 30) {
    v += VEST_VALUE;
  }
  return v + goalBonus(w, team, u, x0, x1, u.x + p.dir * p.dist);
}

/** Pontos dos objetivos dos modos: cela, territorios, bandeira e o meio do mapa. */
function goalBonus(w: World, team: TeamId, u: Unit, x0: number, x1: number, endX: number): number {
  let v = 0;
  // resgate: passar pela cela solta o prisioneiro para o nosso time
  for (const g of w.gadgets) {
    if (g.kind === 'cell' && !g.used && g.x >= x0 && g.x <= x1 && Math.abs(g.y - u.y) < 30) v += GOAL_VALUES.cell;
  }
  // conquista: terminar num territorio que ainda nao e nosso
  if (w.mode === 'territorio') {
    for (const z of w.zones) if (z.owner !== team && Math.abs(endX - z.x) <= TERRITORY.r - 4) v += GOAL_VALUES.zone;
  }
  // bandeira e forte: encostar na bandeira inimiga vence na hora
  if (w.mode === 'bandeira' || w.mode === 'forte') {
    const f = w.flags.find((fl) => fl.team !== team);
    if (f && f.x >= x0 && f.x <= x1) v += GOAL_VALUES.flag;
  }
  // missao secreta de ficar no meio
  const m = w.missions[team];
  if (w.mode === 'missao' && m?.kind === 'centro' && Math.abs(endX - WORLD_W / 2) <= MISSION.centroR - 4) v += GOAL_VALUES.center;
  return v;
}

/** Quanto vale cada objetivo de modo para a CPU. */
const GOAL_VALUES = { cell: 60, zone: 22, flag: 120, center: 18 } as const;

/** Pontos de ir pegar o colete salva-vidas. */
const VEST_VALUE = 70;

/** Posicao alcancavel andando. */
export interface Ghost {
  x: number;
  y: number;
  dir: -1 | 0 | 1;
  d: number;
}

/**
 * Posicoes alcancaveis: a atual e, para cada lado, uma a cada 16 px.
 * Para se cair mais de 10 px ou chegar perto da agua.
 */
export function ghostPositions(w: World, u: Unit, maxD: number, jump = false): Ghost[] {
  const out: Ghost[] = [{ x: u.x, y: u.y, dir: 0, d: 0 }];
  if (u.role === 'sub' || ROLES[u.role].fixed) return out;

  for (const dir of [-1, 1] as const) {
    const g: Body = { x: u.x, y: u.y, hw: u.hw, hh: u.hh, spd: u.spd, step: u.step };
    let d = 0;
    let next = AI_WEIGHTS.ghostStep;
    let jumps = 0;
    /** Posicoes recentes, para pular com impulso (recuando um pouco). */
    const trail: { x: number; y: number }[] = [];
    for (let k = 0; k < 800 && d < maxD; k++) {
      // com pulos: agua a frente pula dali; degrau alto pula com impulso
      if (jump && jumps < 4 && (waterAhead(w, g.x, dir) || blocked(w, g, dir))) {
        let land = simJump(w, g, dir);
        const back = trail.find((q) => Math.abs(q.x - g.x) >= RUN_UP);
        if ((!land || land.x * dir <= g.x * dir + 2) && back) {
          land = simJump(w, { ...g, x: back.x, y: back.y }, dir);
        }
        if (!land || land.x * dir <= g.x * dir + 2) break;
        g.x = land.x;
        g.y = land.y;
        trail.length = 0;
        jumps++;
        continue;
      }
      trail.unshift({ x: g.x, y: g.y });
      if (trail.length > 40) trail.pop();
      if (!walkStep(w, g, dir)) break;
      d += u.spd;
      let fall = 0;
      while (!onGround(w, g.x, g.y, g.hw) && fall < 40) {
        g.y++;
        fall++;
      }
      if (fall > AI_WEIGHTS.ghostMaxDrop || g.y > waterY(w, g.x) - 4 || g.y > (w.fallY ?? Infinity) - 2) break;
      if (d >= next) {
        out.push({ x: g.x, y: g.y, dir, d });
        next += AI_WEIGHTS.ghostStep;
      }
    }
  }
  return out;
}

/** Agua (ou poca) logo a frente de quem anda em x. */
export function waterAhead(w: World, x: number, dir: 1 | -1): boolean {
  for (const dx of [6, 10]) {
    const xx = x + dir * dx;
    let y = 0;
    while (y < 224 && !solid(w.terrain, xx, y)) y++;
    if (y >= waterY(w, xx) - 3) return true;
  }
  return false;
}

/** Quanto recuar para pegar impulso antes de pular um degrau alto (px). */
export const RUN_UP = 16;

/** O proximo passo bate num degrau alto demais para andar. */
function blocked(w: World, g: Body, dir: 1 | -1): boolean {
  const t: Body = { ...g };
  return !walkStep(w, t, dir);
}

/**
 * Pulo simulado (mesmo impulso do botao B): onde cai, ou null se nao avanca
 * ou cai na agua.
 */
export function simJump(w: World, g: Body, dir: 1 | -1): { x: number; y: number } | null {
  let x = g.x;
  let y = g.y;
  let vx = JUMP_VX * dir;
  let vy = JUMP_VY;
  for (let k = 0; k < 120; k++) {
    vy += G;
    if (vx !== 0 && bodyHits(w, x + vx, y, g.hw, g.hh)) vx = 0;
    else x += vx;
    if (bodyHits(w, x, y + vy, g.hw, g.hh)) {
      if (vy < 0) {
        vy = 0;
        continue;
      }
      while (!bodyHits(w, x, y + 1, g.hw, g.hh) && !onGround(w, x, y, g.hw)) y++;
      break;
    }
    y += vy;
    if (vy > 0 && onGround(w, x, y, g.hw)) break;
    if (y > 224) return null;
  }
  if (Math.abs(x - g.x) < 6 || y > waterY(w, x) - 4 || y > (w.fallY ?? Infinity) - 2) return null;
  return { x, y };
}

/**
 * Obstaculo que impede a CPU de chegar no tanque livre, mesmo pulando: a
 * explosao nele abre passagem. Calculado no comeco de cada busca.
 */
let breach: { w: World; turnN: number; team: TeamId; x: number; y: number } | null = null;

function computeBreach(w: World, team: TeamId): void {
  breach = null;
  const eng = w.units.some((u) => u.alive && u.team === team && u.role === 'engineer');
  const tanks = w.tanks.filter(
    (t) => t.kind === 'tank' && t.alive && t.driver < 0 && (t.state === 'ok' || (t.state === 'broken' && eng)),
  );
  if (tanks.length === 0 || tankWant(w, team) < 1) return;
  let best: { rest: number; x: number; y: number } | null = null;
  for (const u of w.units) {
    if (!u.alive || u.team !== team || u.inTank >= 0 || u.hidden || ROLES[u.role].vehicle) continue;
    const path = ghostPositions(w, u, 400, true);
    for (const t of tanks) {
      const dir: 1 | -1 = t.x > u.x ? 1 : -1;
      const cand = path.filter((p) => p.dir === dir || p.dir === 0);
      const end = cand.sort((a, b) => Math.abs(a.x - t.x) - Math.abs(b.x - t.x))[0];
      if (!end) continue;
      const rest = Math.abs(end.x - t.x);
      if (rest <= 30) return; // alguem ja chega: nada a abrir
      if (!best || rest < best.rest) best = { rest, x: end.x + dir * 12, y: end.y - 14 };
    }
  }
  if (best) breach = { w, turnN: w.turnN, team, x: best.x, y: best.y };
}

/** Pontos por explodir o obstaculo do caminho do tanque. */
function breachValue(w: World, team: TeamId, x: number, y: number, r: number): number {
  const b = breach;
  if (!b || b.w !== w || b.turnN !== w.turnN || b.team !== team) return 0;
  const reach = r + 16;
  const d = Math.hypot(b.x - x, b.y - y);
  return d < reach ? BREACH_VALUE * tankWant(w, team) * (1 - d / reach) : 0;
}
const BREACH_VALUE = 24;

/** Clona uma unidade numa posicao, para simular um tiro dali. */
function ghostUnit(u: Unit, pos: Ghost): Unit {
  return { ...u, x: pos.x, y: pos.y };
}

/**
 * Busca o melhor plano, cedendo o controle de tempo em tempo.
 *
 * Um esquadrao de armas de arco gera cerca de 2.000 simulacoes de tiro, o que
 * levava mais de um segundo num unico quadro no MVP. Aqui a busca e um gerador:
 * `Planner` consome um orcamento de milissegundos por quadro, entao a CPU pensa
 * durante varios quadros sem derrubar os 60 fps.
 *
 * Nao muta o mundo: `stepProj` roda sobre projeteis descartaveis.
 */
function* planSearch(w: World, team: TeamId): Generator<void, AiPlan | null, void> {
  let best: AiPlan | null = null;
  /** Simulacoes desde o ultimo yield. */
  let sims = 0;
  /** Melhor plano que trabalha pelo tanque (cavar, abrir caminho, ir, consertar). */
  let bestTank: AiPlan | null = null;
  const considerTank = (p: Omit<AiPlan, 'score'>, score: number): void => {
    if (!bestTank || score > bestTank.score) bestTank = { ...p, score };
  };
  const consider = (p: Omit<AiPlan, 'score'>, score: number): void => {
    // passar por cima de uma caixa ou radio no caminho vale pontos extras;
    // atirar de um lugar mais perto do tanque livre tambem
    const s2 =
      (p.kind === 'crate' ? score : score + crateBonus(w, team, p)) +
      (p.kind === 'shot' ? tankPull(w, team, p) : 0);
    if (!best || s2 > best.score) best = { ...p, score: s2 };
  };

  const mine = w.units.filter((u) => u.alive && u.team === team && !u.para && u.placed);
  const foes = w.units.filter((u) => u.alive && u.team !== team && !u.hidden);
  if (foes.length === 0) return null;
  computeBreach(w, team);

  for (const u of mine) {
    if (u.hidden) continue;
    if (u.inTank >= 0) {
      // ja pilotando: simula o canhao do tanque ou o missil do submarino
      const t = w.tanks[u.inTank];
      if (!t || t.state !== 'ok' || (t.kind === 'sub' && t.ammo === 0)) continue;
      const amin = t.kind === 'sub' ? 15 : -10;
      const amax = t.kind === 'sub' ? 85 : 70;
      const boom = t.kind === 'sub' ? 'smissile' : 'tshell';
      const id0 = w.nextProjId;
      for (const facing of [-1, 1] as const) {
        const gt = { ...t, facing };
        for (let aim = amin; aim <= amax; aim += 5) {
          for (let pw = 0.25; pw <= 1.001; pw += 0.075) {
            if (++sims >= PLAN_SIMS_PER_YIELD) {
              sims = 0;
              yield;
            }
            const p = vehicleProj(w, u, gt, aim, pw, false);
            w.nextProjId = id0;
            let landed = false;
            for (let k = 0; k < AI_WEIGHTS.simFrames; k++) {
              const ev = stepProj(w, p, w.wind);
              if (ev === 'boom') {
                landed = true;
                break;
              }
              if (ev !== null) break;
            }
            if (!landed) continue;
            // municao do submarino e rara: so vale num tiro que fere de verdade
            const score = evalBoom(w, team, p.x, p.y, boom) - (t.kind === 'sub' ? 6 : 0);
            consider({ uid: u.id, kind: 'shot', dir: 0, dist: 0, facing, aim, power: pw }, score + 4);
          }
        }
      }
      continue;
    }
    const positions = ghostPositions(w, u, w.fuel);

    // veiculo desenterrado: entrar nele e parte da estrategia. O veiculo
    // costuma estar no fundo da cratera, entao basta chegar na beira andando;
    // dali o soldado pula para dentro.
    if (!ROLES[u.role].vehicle && !u.vip) {
      const e = enterPlan(w, team, u, positions);
      if (e) {
        consider(
          { uid: u.id, kind: 'enter', dir: e.dir, dist: e.dist, facing: u.facing, aim: u.aim, power: 0 },
          e.value - e.dist * AI_WEIGHTS.movePerPx,
        );
      }
      const tp = tankPlan(w, team, u, ghostPositions(w, u, w.fuel, true));
      if (tp) {
        const plan = { uid: u.id, kind: tp.kind, dir: tp.dir, dist: tp.dist, facing: u.facing, aim: u.aim, power: 0 };
        consider(plan, tp.value - tp.dist * AI_WEIGHTS.movePerPx);
        considerTank(plan, tp.value - tp.dist * AI_WEIGHTS.movePerPx);
      }
    }

    // so buscar uma caixa/radio, quando nada melhor aparecer
    for (const p of positions) {
      if (p.d === 0 || ROLES[u.role].vehicle) continue;
      const v = crateBonus(w, team, { uid: u.id, dir: p.dir, dist: p.d });
      if (v > 0) {
        consider({ uid: u.id, kind: 'crate', dir: p.dir, dist: p.d, facing: u.facing, aim: u.aim, power: 0 }, v - 4);
      }
    }

    // ferido ou Rei da Lata: ir para o esconderijo
    const hide = w.hide;
    if (
      hide?.alive &&
      hide.occ < 0 &&
      hide.lock <= 0 &&
      (u.hp <= 45 || w.mode === 'rei') &&
      !ROLES[u.role].vehicle
    ) {
      for (const p of positions) {
        if (Math.abs(p.x - hide.x) < 5 && Math.abs(p.y - hide.y) < 6) {
          consider(
            { uid: u.id, kind: 'hide', dir: p.dir, dist: p.d, facing: u.facing, aim: u.aim, power: 0 },
            w.mode === 'rei' ? 60 : 40 + (45 - u.hp),
          );
        }
      }
    }

    if (u.role === 'engineer') {
      if (w.teams[team].inv.parts > 0 && !w.units.some((o) => o.alive && o.team === team && o.role === 'launcher')) {
        consider(
          { uid: u.id, kind: 'build', dir: 0, dist: 0, facing: u.facing, aim: u.aim, power: 0, bp: 1 },
          26,
        );
      }
      const near = foes.reduce((a, b) => (Math.abs(a.x - u.x) < Math.abs(b.x - u.x) ? a : b));
      const toFoe: 1 | -1 = near.x > u.x ? 1 : -1;
      // morteiro e metralhadora: um de cada vivo por time
      for (const [role, score] of [['mortar', 22], ['cannon', 20], ['mg', 18], ['moto', 10]] as const) {
        const bp = BLUEPRINTS.indexOf(role);
        if (w.teams[team].inv.parts > 0 && !w.units.some((o) => o.alive && o.team === team && o.role === role)) {
          consider({ uid: u.id, kind: 'build', dir: 0, dist: 0, facing: toFoe, aim: u.aim, power: 0, bp }, score);
        }
      }
      // ourico de aco: vale quando o inimigo anda de tanque
      if (foes.some((f) => f.inTank >= 0)) {
        consider({ uid: u.id, kind: 'build', dir: 0, dist: 0, facing: toFoe, aim: u.aim, power: 0, bp: BLUEPRINTS.indexOf('hedgehog') }, 12);
      }
      consider(
        {
          uid: u.id,
          kind: 'build',
          dir: 0,
          dist: 0,
          facing: near.x > u.x ? 1 : -1,
          aim: u.aim,
          power: 0,
          bp: 0,
        },
        4,
      );
      continue;
    }

    if (u.role === 'flamer') {
      for (const pos of positions) {
        const gu = ghostUnit(u, pos);
        for (const f of foes) {
          if (f.inTank >= 0) continue;
          const dx = f.x - gu.x;
          const dy = f.y - gu.y;
          const dist = Math.hypot(dx, dy);
          if (dist > FLAMER.range + 8 || dist < 6) continue;
          const facing: 1 | -1 = dx >= 0 ? 1 : -1;
          const aim = clamp((Math.atan2(-dy, Math.abs(dx)) * 180) / Math.PI, -60, 60);
          const m = muzzle(gu, facing, aim, 12);
          const h = raycast(w, m.x, m.y, m.dx, m.dy, 90, u.id);
          if (h.unit?.id === f.id) {
            consider(
              { uid: u.id, kind: 'shot', dir: pos.dir, dist: pos.d, facing, aim, power: 0 },
              24 + (f.burn > 0 ? 0 : 10) + (f.vip ? 15 : 0) - pos.d * AI_WEIGHTS.movePerPx,
            );
          }
        }
      }
      continue;
    }

    for (const pos of positions) {
      const gu = ghostUnit(u, pos);
      const movePenalty = pos.d * AI_WEIGHTS.movePerPx;

      if (u.role === 'rifle' || u.role === 'sniper' || u.role === 'mg' || u.role === 'moto') {
        const b = u.role === 'sniper' ? BULLETS.sniper : u.role === 'mg' ? BULLETS.mg : BULLETS.rifle;
        const totalDmg = b.dmg * b.shots;
        const [alo, ahi] = aimLimits(u.role);
        for (const f of foes) {
          const tank = f.inTank >= 0 ? w.tanks[f.inTank] : undefined;
          const fx = tank ? tank.x : f.x;
          const fy = tank ? tank.y : f.y;
          const dx = fx - gu.x;
          const dy = fy - 8 - (gu.y - 8);
          const dist = Math.hypot(dx, dy);
          if (dist > b.range) continue;
          const facing: 1 | -1 = dx >= 0 ? 1 : -1;
          const aim = (Math.atan2(-dy, Math.abs(dx)) * 180) / Math.PI;
          if (aim < alo || aim > ahi) continue;
          const m = muzzle(gu, facing, aim, 12);
          const h = raycast(w, m.x, m.y, m.dx, m.dy, b.range + 10, u.id);
          if (h.unit?.id !== f.id || tank || f.role === 'sub') continue;
          consider(
            { uid: u.id, kind: 'shot', dir: pos.dir, dist: pos.d, facing, aim, power: 0 },
            totalDmg -
              4 +
              (f.hp <= totalDmg ? AI_WEIGHTS.killBonusBullet : 0) +
              (f.role === 'launcher' ? 30 : 0) -
              dist * AI_WEIGHTS.movePerPx -
              movePenalty,
          );
        }
        // fuzileiro sem tiro: fica de vigia virado para o inimigo mais proximo
        if (u.role === 'rifle' && pos.d === 0) {
          const f = foes.reduce((a, b2) => (Math.abs(a.x - u.x) < Math.abs(b2.x - u.x) ? a : b2));
          const dx = f.x - u.x;
          const dy = f.y - u.y;
          consider(
            {
              uid: u.id,
              kind: 'guard',
              dir: 0,
              dist: 0,
              facing: dx >= 0 ? 1 : -1,
              aim: clamp((Math.atan2(-dy, Math.abs(dx)) * 180) / Math.PI, -60, 60),
              power: 0,
            },
            6,
          );
        }
        continue;
      }

      if (['grenade', 'bazooka', 'medic', 'launcher', 'sub', 'mortar', 'cannon'].includes(u.role)) {
        const def = ROLES[u.role];
        if (!def.proj) continue;
        const step = pos.d === 0 ? 5 : 10;
        const pstep = pos.d === 0 ? 0.075 : 0.125;
        const [amin, amax] = u.role === 'grenade' || u.role === 'bazooka' || u.role === 'medic' ? [-15, 85] : aimLimits(u.role);

        for (const facing of [-1, 1] as const) {
          for (let aim = amin; aim <= amax; aim += step) {
            for (let pw = 0.25; pw <= 1.001; pw += pstep) {
              if (++sims >= PLAN_SIMS_PER_YIELD) {
                sims = 0;
                yield;
              }
              const p = makeProj(w, gu, def.proj, facing, aim, pw);
              let landed = false;
              for (let k = 0; k < AI_WEIGHTS.simFrames; k++) {
                const ev = stepProj(w, p, w.wind);
                if (ev === 'boom') {
                  landed = true;
                  break;
                }
                if (ev !== null) break;
              }
              if (!landed) continue;
              const score =
                u.role === 'medic'
                  ? evalHeal(w, team, p.x, p.y) - 5
                  : evalBoom(w, team, p.x, p.y, def.boom ?? 'grenade') -
                    (u.role === 'grenade' ? 3 : 0);
              consider(
                { uid: u.id, kind: 'shot', dir: pos.dir, dist: pos.d, facing, aim, power: pw },
                score - movePenalty,
              );
              if (u.role !== 'medic' && tankWorkAt(w, team, p.x, p.y, BOOMS[def.boom ?? 'grenade'].r) > 8) {
                considerTank(
                  { uid: u.id, kind: 'shot', dir: pos.dir, dist: pos.d, facing, aim, power: pw },
                  score - movePenalty,
                );
              }
            }
          }
        }
        continue;
      }

      if (u.role === 'radio' && u.ammo !== 0 && pos.d === 0) {
        // testa alvos a cada 4 px fora da cobertura da antiaerea inimiga
        for (let tx = 6; tx < 512 - 6; tx += 4) {
          if (aaCovering(w, tx, team) >= 0) continue;
          let y = 0;
          const probe = { age: 99, owner: -1 };
          while (y < 224 && !solid(w.terrain, tx, y) && !hitBodies(w, probe, tx, y)) y++;
          if (y >= waterY(w, tx)) continue;
          consider(
            {
              uid: u.id,
              kind: 'shot',
              dir: 0,
              dist: 0,
              facing: u.facing,
              aim: u.aim,
              power: 0,
              targetX: tx,
            },
            evalBoom(w, team, tx, y, 'missile') * 1.05,
          );
        }
      }
    }
  }

  let chosen = best as AiPlan | null;
  // estrategia: na vantagem, o turno vai para o tanque, a nao ser que exista
  // um tiro bem melhor (abater alguem, acertar varios)
  const tankBest = bestTank as AiPlan | null;
  if (
    chosen &&
    tankBest &&
    tankBest !== chosen &&
    advantage(w, team) > TANK_FOCUS_ADV &&
    chosen.score - tankBest.score < TANK_FOCUS_MARGIN
  ) {
    chosen = tankBest;
  }
  if (chosen === null) return null;
  if (chosen.kind === 'enter' || chosen.kind === 'repair') tankRunner = { w, uid: chosen.uid };
  if (chosen.score < AI_WEIGHTS.passThreshold && chosen.kind !== 'shot') return null;

  // erro da dificuldade, aplicado DEPOIS da escolha
  if (chosen.kind === 'shot') {
    const rng = new Rng(w.rngState.seed);
    const D = DIFFICULTIES[w.difficulty] ?? DIFFICULTIES[1];
    if (D) {
      chosen.aim += rng.range(-D.aim, D.aim);
      chosen.power = clamp(chosen.power * (1 + rng.range(-D.power, D.power)), 0.15, 1);
      if (chosen.targetX !== undefined) {
        chosen.targetX = Math.round(chosen.targetX + rng.range(-D.target, D.target));
      }
    }
    w.rngState = rng.save();
  }
  return chosen;
}

/** Vantagem a partir da qual a CPU dedica turnos ao tanque. */
const TANK_FOCUS_ADV = 0.12;
/** Um tiro so passa na frente do tanque se valer isto a mais. */
const TANK_FOCUS_MARGIN = 30;

/** Simulacoes de tiro entre dois yields da busca. */
const PLAN_SIMS_PER_YIELD = 8;

/**
 * Busca de plano fatiada por quadro.
 *
 * `step(budgetMs)` gasta no maximo esse tempo e devolve true quando terminou;
 * `result()` entao da o plano escolhido (ou null quando nada vale a pena).
 */
export class Planner {
  private readonly gen: Generator<void, AiPlan | null, void>;
  private finished = false;
  private out: AiPlan | null = null;

  constructor(w: World, team: TeamId) {
    this.gen = planSearch(w, team);
  }

  /** Gasta ate `budgetMs` na busca. Devolve true quando ela acabou. */
  step(budgetMs: number): boolean {
    if (this.finished) return true;
    const until = nowMs() + budgetMs;
    do {
      const r = this.gen.next();
      if (r.done === true) {
        this.finished = true;
        this.out = r.value;
        return true;
      }
    } while (nowMs() < until);
    return false;
  }

  /** O plano escolhido; só tem valor depois de `step` devolver true. */
  result(): AiPlan | null {
    return this.out;
  }

  /** A busca terminou? */
  get done(): boolean {
    return this.finished;
  }
}

/** Relogio monotonico, com recuo onde performance nao existe. */
function nowMs(): number {
  return typeof performance === 'undefined' ? Date.now() : performance.now();
}

/**
 * Busca o plano de uma vez, sem fatiar. Usado nos testes e em ferramentas;
 * a partida usa `Planner` para nao travar o quadro.
 */
export function aiPlan(w: World, team: TeamId): AiPlan | null {
  const p = new Planner(w, team);
  while (!p.step(Number.POSITIVE_INFINITY)) {
    // step com orcamento infinito termina na primeira chamada
  }
  return p.result();
}

/** Posicao livre para montar um lanca-missil perto do engenheiro. */
export function launcherSpot(w: World, u: Unit): { x: number; y: number } | null {
  for (const d of [16, 22, 28, 36]) {
    for (const s of [u.facing, -u.facing] as const) {
      const x = Math.round(u.x + s * d);
      if (x < 12 || x > 512 - 12) continue;
      let y0 = Math.floor(u.y - 26);
      while (y0 < 224 && !solid(w.terrain, x, y0)) y0++;
      y0 -= 1;
      if (y0 >= waterY(w, x) - 2) continue;
      for (let dy = 0; dy <= 8; dy++) {
        if (!bodyHits(w, x, y0 - dy, 9, 12)) return { x, y: y0 - dy };
      }
    }
  }
  return null;
}

/** Posicao livre na agua para montar um submarino. */
export function subSpot(w: World, u: Unit): { x: number; y: number } | null {
  for (let d = 0; d <= 90; d += 2) {
    for (const s of [u.facing, -u.facing] as const) {
      const x = Math.round(u.x + s * d);
      if (x < 10 || x > 512 - 10) continue;
      const wl = waterY(w, x);
      if (
        !solid(w.terrain, x, wl + 3) &&
        !solid(w.terrain, x - 9, wl + 3) &&
        !solid(w.terrain, x + 9, wl + 3) &&
        !solid(w.terrain, x, wl - 2) &&
        !w.units.some((o) => o.alive && o.role === 'sub' && Math.abs(o.x - x) < 20)
      ) {
        return { x, y: wl + 3 };
      }
    }
  }
  return null;
}

/** Cobertura da antiaerea, reexportada. */
export const AA_RANGE = STRUCTURES.aa.range;

/** Direcao de mira reexportada para quem desenha o plano. */
export { aimDir };
