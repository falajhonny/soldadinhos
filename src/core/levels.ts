/**
 * Monta um nivel a partir de um MapDef declarativo (data/maps.ts).
 * Especificacao secao 5.
 */

import { WORLD_H, WORLD_W, UNIT_HP, PARA_HP, UNIT_HW, UNIT_HH, WALK_SPEED, WALK_STEP, GENERAL_HP, FUEL, TURN_FRAMES, WATER_START } from '../data/constants';
import { AIR, DIRT, GRASS, SAND } from '../data/materials';
import { MAPS, PROPS, STRUCTURES, type MapDef, type MapId } from '../data/maps';
import { NAMES, ROLES, type RoleId } from '../data/roles';
import { doctrinesFor } from '../data/doctrines';
import {
  createTerrain,
  digPond,
  fillHeights,
  foxhole,
  groundAt,
  markDirty,
  rect,
  surfaceAt,
} from './terrain';
import { Rng } from './rng';
import { buildMvpLevel } from './mvpLevels';
import type { MatchConfig, TeamId, Unit, World } from './types';

/** Campo de alturas de um mapa, antes dos blocos e cavidades. */
function heightField(def: MapDef): number[] {
  const h: number[] = new Array<number>(WORLD_W);
  const stepAt = (x: number): number => {
    let y = def.base;
    if (!def.steps) return y;
    for (const [sx, sy] of def.steps) if (x >= sx) y = sy;
    return y;
  };

  for (let x = 0; x < WORLD_W; x++) {
    let y: number;
    if (def.steps) {
      y = stepAt(x);
      const blend = def.stepBlend ?? 8;
      for (const [sx] of def.steps) {
        const d = x - sx;
        if (d >= 0 && d < blend) {
          const prev = stepAt(sx - 1);
          y = prev + (y - prev) * (d / blend);
        }
      }
    } else {
      y = def.base;
      for (const s of def.sines) y += s.amp * Math.sin(x * s.freq + s.phase);
    }
    for (const b of def.bumps) y -= b.h * Math.exp(-Math.pow((x - b.x) / b.w, 2));
    if (x < def.cliff) y += (def.cliff - x) * def.cliffSlope;
    if (x > WORLD_W - def.cliff) y += (x - (WORLD_W - def.cliff)) * def.cliffSlope;
    h[x] = y;
  }

  // zonas planas (chao dos bunkers), com transicao nas bordas
  for (const f of def.flats) {
    const hb = h[f.from] ?? def.base;
    for (let x = f.x0; x <= f.x1; x++) if (x >= 0 && x < WORLD_W) h[x] = hb;
    for (let k = 1; k <= f.blend; k++) {
      const a = f.x0 - k;
      const b = f.x1 + k;
      if (a >= 0) h[a] = (h[a] ?? hb) + (hb - (h[a] ?? hb)) * (1 - k / (f.blend + 1));
      if (b < WORLD_W) h[b] = (h[b] ?? hb) + (hb - (h[b] ?? hb)) * (1 - k / (f.blend + 1));
    }
  }

  for (const f of def.foxholes) foxhole(h, f.x, f.dir);
  return h;
}

/** Monta o terreno de um mapa e devolve o bitmap e as lagoas. */
export function buildLevel(def: MapDef): { terrain: Uint8Array; ponds: World['ponds'] } {
  const terrain = createTerrain();
  const h = heightField(def);
  const ponds: World['ponds'] = [];
  for (const [x0, x1] of def.ponds) ponds.push(digPond(h, x0, x1));
  fillHeights(terrain, h);

  for (const b of def.blocks) {
    const ax = b.anchorX ?? b.x0;
    if (b.anchor === 'abs' || b.anchor === undefined) {
      rect(terrain, b.x0, b.x1, b.y0, b.y1, b.mat, b.onlyAir ?? false);
    } else if (b.anchor === 'fill') {
      // pilar: de y0 absoluto ate o chao daquele x
      const base = Math.round(h[ax] ?? WORLD_H);
      rect(terrain, b.x0, b.x1, b.y0, base, b.mat, b.onlyAir ?? false);
      rect(terrain, b.x0, b.x1, b.y0, b.y0 + 2, 2, false);
    } else {
      const base = b.anchor === 'ground' ? groundAt(terrain, ax) : surfaceAt(terrain, ax);
      rect(terrain, b.x0, b.x1, base + b.y0, base + b.y1, b.mat, b.onlyAir ?? false);
    }
  }

  // cavidades dos tanques enterrados
  for (const c of def.cavities) {
    const top = surfaceAt(terrain, c.at);
    for (let x = c.x0; x <= c.x1; x++) {
      for (let y = top + c.top; y <= top + c.bottom; y++) {
        if (x < 0 || x >= WORLD_W || y < 0 || y >= WORLD_H) continue;
        terrain[y * WORLD_W + x] = AIR;
      }
    }
  }

  return { terrain, ponds };
}

/** Cria uma unidade pronta para entrar no mundo. */
export function makeUnit(
  id: number,
  team: TeamId,
  role: RoleId,
  x: number,
  y: number,
  opts: { para?: boolean; hp?: number; name?: string; vip?: boolean } = {},
): Unit {
  const def = ROLES[role];
  const max = opts.hp ?? def.hp ?? (opts.para ? PARA_HP : UNIT_HP);
  return {
    id,
    team,
    role,
    name: opts.name ?? NAMES[team]?.[role] ?? role,
    x,
    y,
    vx: 0,
    vy: 0,
    hp: max,
    max,
    alive: true,
    drowned: false,
    melted: false,
    facing: team === 0 ? 1 : -1,
    aim: 35,
    grounded: !opts.para,
    hw: def.hw ?? UNIT_HW,
    hh: def.hh ?? UNIT_HH,
    spd: def.spd ?? WALK_SPEED,
    step: def.step ?? WALK_STEP,
    ammo: def.ammo ?? -1,
    para: opts.para ?? false,
    burn: 0,
    gold: false,
    hidden: false,
    inTank: -1,
    guard: null,
    markTeam: -1,
    markTurn: -9,
    lastHit: null,
    vip: opts.vip ?? false,
    bp: 0,
    dealt: 0,
    kills: 0,
    movedThisTurn: false,
    placed: true,
    moving: false,
    dmgMul: 1,
    hop: 0,
    ant: 0,
    antV: 0,
    recoil: 0,
    anim: null,
    cheer: 0,
    flash: 0,
    bubble: 0,
    deadT: 0,
    tilt: 0,
    rotS: 0,
    spin: 0,
    jumpIn: 0,
    slotX: x,
    slotY: y,
  };
}

/** Mochila cheia no inicio da partida. */
function freshInventory(): World['teams'][0]['inv'] {
  return { para: 0, ladder: 2, shovel: 2, rope: 2, chute: 2, parts: 1 };
}

/** Cria um mundo pronto para jogar. */
export function createWorld(cfg: MatchConfig): World {
  const def = MAPS[cfg.map];
  const { terrain, ponds } = buildMvpLevel(cfg.map);
  const rng = new Rng(cfg.seed);

  const weather =
    cfg.weather === 'aleatorio'
      ? rng.pick(['sol', 'sol', 'chuva', 'vendaval', 'noite'] as const)
      : cfg.weather;
  // chuva nao faz sentido dentro de casa
  const finalWeather =
    weather === 'chuva' && (def.theme === 'kitchen' || def.theme === 'bedroom') ? 'sol' : weather;

  const units: Unit[] = [];
  for (const team of [0, 1] as TeamId[]) {
    const squad = cfg.squads[team];
    const slots = def.slots[team];
    squad.forEach((role, i) => {
      const x = slots[i % slots.length] ?? WORLD_W / 2;
      const isVip = cfg.mode === 'vip' && i === 0;
      units.push(
        makeUnit(units.length, team, role, x, groundAt(terrain, x) - 1, {
          vip: isVip,
          ...(isVip ? { hp: GENERAL_HP } : {}),
        }),
      );
    });
  }

  const structs: World['structs'] = [];
  def.aa.forEach((x, team) => {
    if (x === null || x === undefined) return;
    structs.push({
      team: team as TeamId,
      x,
      y: groundAt(terrain, x) - 1,
      hp: STRUCTURES.aa.hp,
      alive: true,
      ang: -Math.PI / 2 + (team === 1 ? -0.5 : 0.5),
      recoil: 0,
      alt: false,
    });
  });

  const tanks: World['tanks'] = def.tanks.map((t) => {
    const y = t.buried
      ? (() => {
          let iy = surfaceAt(terrain, t.x) + 9;
          while (iy < WORLD_H && terrain[iy * WORLD_W + Math.round(t.x)] === AIR) iy++;
          return iy - 1;
        })()
      : groundAt(terrain, t.x) - 1;
    return {
      x: t.x,
      y,
      vx: 0,
      vy: 0,
      hp: t.broken ? STRUCTURES.tank.brokenHp : STRUCTURES.tank.hp,
      max: STRUCTURES.tank.hp,
      facing: t.x < WORLD_W / 2 ? 1 : -1,
      aim: t.broken ? -12 : 15,
      driver: -1,
      alive: true,
      grounded: true,
      state: t.buried ? 'buried' : t.broken ? 'broken' : 'ok',
      kind: 'tank',
      ammo: -1,
      owner: -1,
      fix: 0,
      moving: false,
      tread: 0,
      ant: 0,
      recoil: 0,
    };
  });

  // um submarino de brinquedo enterrado fundo no lado de cada time (so mapas
  // com terra: a missao do chefe fica de fora)
  if (cfg.map !== 'boss1') {
    for (const side of [0, 1] as const) {
      const sx = buriedSubX(terrain, side);
      if (sx === null) continue;
      tanks.push({
        x: sx,
        y: surfaceAt(terrain, sx) + STRUCTURES.sub.depth,
        vx: 0,
        vy: 0,
        hp: STRUCTURES.sub.hp,
        max: STRUCTURES.sub.hp,
        facing: side === 0 ? 1 : -1,
        aim: 45,
        driver: -1,
        alive: true,
        grounded: true,
        state: 'buried',
        kind: 'sub',
        ammo: STRUCTURES.sub.ammo,
        owner: side,
        fix: 0,
        moving: false,
        tread: 0,
        ant: 0,
        recoil: 0,
      });
    }
  }

  const props: World['props'] = def.props.map((p) => {
    const d = PROPS[p.type];
    return {
      type: p.type,
      x: p.x,
      y: surfaceAt(terrain, p.x) - 1,
      w: d.w,
      h: d.h,
      hp: d.hp,
      vx: 0,
      vy: 0,
      alive: true,
    };
  });

  const world: World = {
    terrain,
    dirty: null,
    theme: def.theme,
    rngState: rng.save(),
    units,
    projs: [],
    tanks,
    structs,
    props,
    fires: [],
    flames: [],
    crates: [],
    balls: [],
    delayed: [],
    wets: [],
    ponds,
    planes: [],
    gusts: [],
    leaves: [],
    hide:
      def.hide === null
        ? null
        : {
            x: def.hide,
            y: surfaceAt(terrain, def.hide) - 1,
            hp: STRUCTURES.hide.hp,
            alive: true,
            occ: -1,
            turns: 0,
            lock: 0,
          },
    flags: def.flags.map((x, team) => ({ x, team: team as TeamId })),
    teams: [
      { inv: freshInventory(), shaken: false, moral: false, lastDocs: [], score: 0 },
      { inv: freshInventory(), shaken: false, moral: false, lastDocs: [], score: 0 },
    ],
    phase: 'intro',
    cur: 0,
    active: [units.find((u) => u.team === 0)?.id ?? 0, units.find((u) => u.team === 1)?.id ?? 1],
    turnN: 1,
    frame: 0,
    fuel: FUEL,
    timer: TURN_FRAMES,
    power: 0,
    charging: false,
    fired: false,
    retreat: 0,
    fireT: 0,
    settle: 0,
    introT: 60,
    wind: 0,
    windVis: 0,
    water: WATER_START,
    suddenDeath: false,
    carrier: def.carrier ?? false,
    jet: null,
    vestOn: cfg.vest ?? false,
    vest: null,
    weather: finalWeather,
    mode: cfg.mode,
    matchKind: cfg.kind,
    difficulty: cfg.difficulty,
    targetX: [420, 90],
    shakenAim: false,
    marked: false,
    used: {},
    radioMoved: false,
    hideHold: false,
    bpCool: 0,
    burst: null,
    flame: null,
    react: null,
    turn: { team: 0, foes: [], friends: [], kills: 0, steel: 0, aa: 0, dmg: 0 },
    ai: null,
    setup: null,
    slow: 0,
    events: [],
    cosmetic: false,
    effT: 0,
    briefT: 0,
    camY: 60,
    fx: { parts: [], booms: [], tracers: [], pops: [], smokes: [] },
    crumbs: [],
    trails: [null, null],
    result: null,
    nextProjId: 1,
  };

  markDirty(world, 0, 0, WORLD_W - 1, WORLD_H - 1);
  world.teams[0].lastDocs = doctrinesFor(cfg.squads[0]);
  world.teams[1].lastDocs = doctrinesFor(cfg.squads[1]);
  return world;
}

/** Terra, exportada para quem monta blocos de nivel. */
export { DIRT };

/** Mapas por id, reexportado para conveniencia. */
export function mapDef(id: MapId): MapDef {
  return MAPS[id];
}

/**
 * Lugar do submarino enterrado de um lado: terra firme e longe da agua, entre
 * 18% e 34% da largura (espelhado para o lado caqui). null se nao couber.
 */
function buriedSubX(terrain: Uint8Array, side: 0 | 1): number | null {
  // primeiro a faixa preferida; se nao couber, uma faixa mais larga
  for (const [a, b] of [
    [0.18, 0.34],
    [0.1, 0.44],
  ] as const) {
    const lo = Math.round(WORLD_W * a);
    const hi = Math.round(WORLD_W * b);
    for (let k = 0; k <= hi - lo; k += 6) {
      const xs = lo + k;
      const x = side === 0 ? xs : WORLD_W - xs;
      if (diggable(terrain, x)) return x;
    }
  }
  return null;
}

/**
 * Da para enterrar o submarino em x? Toda a coluna, da superficie ate o fundo
 * do casco, precisa ser terra/grama/areia: nada de aco (bunker), vao vazio ou
 * desnivel grande.
 */
function diggable(terrain: Uint8Array, x: number): boolean {
  const top = surfaceAt(terrain, x);
  const deep = top + STRUCTURES.sub.depth;
  if (deep >= WORLD_H - 12) return false;
  for (let dx = -14; dx <= 14; dx += 2) {
    const xx = Math.round(x + dx);
    if (xx < 0 || xx >= WORLD_W) return false;
    const t2 = surfaceAt(terrain, xx);
    if (Math.abs(t2 - top) > 10) return false;
    for (let y = t2; y <= deep; y++) {
      const m = terrain[y * WORLD_W + xx];
      if (m === AIR || (m !== DIRT && m !== GRASS && m !== SAND)) return false;
    }
  }
  return true;
}
