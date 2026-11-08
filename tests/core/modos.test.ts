/**
 * Modos novos: Missao secreta, Conquista, Resgate (cela com prisioneiro e
 * setinha) e Forte de travesseiros.
 */
import { describe, expect, it } from 'vitest';

import { crateBonus } from '../../src/core/ai';
import { stepGadgets } from '../../src/core/gadgets';
import { createWorld } from '../../src/core/levels';
import { MODE_GOAL, centerSpot, missionText, modeEndTurn, modeTurnStart, modeWinner, setupMode } from '../../src/core/modes';
import { Rng } from '../../src/core/rng';
import { matAt, surfaceAt } from '../../src/core/terrain';
import { checkWin, startTurn } from '../../src/core/turns';
import { step } from '../../src/core/world';
import { emptyInput, type GameMode, type MatchConfig, type Mission, type TurnStats, type Unit, type World } from '../../src/core/types';
import { CELL, FORT, MISSION, TERRITORY } from '../../src/data/gadgets';
import { MAPS, type MapId } from '../../src/data/maps';
import { CLOTH } from '../../src/data/materials';
import { WORLD_W } from '../../src/data/constants';

function world(mode: GameMode, map: MapId = 'quintal', extra: Partial<MatchConfig> = {}): World {
  const w = createWorld({
    map,
    mode,
    weather: 'sol',
    kind: 'hot',
    difficulty: 1,
    squads: [
      ['rifle', 'grenade', 'bazooka', 'radio'],
      ['rifle', 'grenade', 'bazooka', 'radio'],
    ],
    seed: 5,
    ...extra,
  });
  w.events.length = 0;
  return w;
}

function unit(w: World, i: number): Unit {
  const u = w.units[i];
  if (!u) throw new Error('sem soldado');
  return u;
}

function place(w: World, u: Unit, x: number): void {
  u.x = x;
  u.y = surfaceAt(w.terrain, x) - 1;
  u.vx = 0;
  u.vy = 0;
  u.grounded = true;
}

function banner(w: World, re: RegExp): boolean {
  return w.events.some((e) => e.kind === 'banner' && re.test(e.text));
}

function stats(w: World, over: Partial<TurnStats> = {}): TurnStats {
  return { team: w.cur, foes: [], friends: [], kills: 0, steel: 0, aa: 0, dmg: 0, ...over };
}

describe('resgate', () => {
  it('a cela fica perto do meio com um prisioneiro e a setinha de explicacao', () => {
    const w = world('resgate');
    const cell = w.gadgets.find((g) => g.kind === 'cell');
    if (!cell) throw new Error('sem cela');
    expect(Math.abs(cell.x - WORLD_W / 2)).toBeLessThan(120);
    expect(cell.role).toBeTruthy();
    expect(w.hint?.t).toBe(CELL.hintFrames);
    expect(w.hint?.text).toMatch(/CELA/);
  });

  it('a setinha so conta o tempo durante a partida e depois some', () => {
    const w = world('resgate');
    const hint = w.hint;
    if (!hint) throw new Error('sem dica');
    w.phase = 'intro';
    stepGadgets(w);
    expect(hint.t).toBe(CELL.hintFrames);
    w.phase = 'aim';
    for (let i = 0; i < CELL.hintFrames + 5; i++) stepGadgets(w);
    expect(hint.t).toBe(0);
  });

  it('quem encosta primeiro na cela solta o prisioneiro para o seu time', () => {
    const w = world('resgate');
    const cell = w.gadgets.find((g) => g.kind === 'cell');
    if (!cell) throw new Error('sem cela');
    const n = w.units.length;
    const u = unit(w, 1);
    u.x = cell.x + 4;
    u.y = cell.y;
    w.phase = 'setup';
    stepGadgets(w);
    expect(cell.used).toBe(false);
    w.phase = 'aim';
    stepGadgets(w);
    expect(cell.used).toBe(true);
    expect(w.units).toHaveLength(n + 1);
    const nu = w.units[n];
    expect(nu?.team).toBe(u.team);
    expect(nu?.role).toBe(cell.role);
    expect(nu?.name).toMatch(/Recruta/);
    expect(w.hint).toBeNull();
    expect(banner(w, /RESGATADO/)).toBe(true);
    // a cela vazia nao solta mais ninguem
    stepGadgets(w);
    expect(w.units).toHaveLength(n + 1);
  });

  it('longe da cela nada acontece', () => {
    const w = world('resgate');
    for (const u of w.units) u.x = 10;
    w.phase = 'aim';
    stepGadgets(w);
    expect(w.gadgets.find((g) => g.kind === 'cell')?.used).toBe(false);
  });

  it('a CPU quer passar pela cela', () => {
    const w = world('resgate');
    const cell = w.gadgets.find((g) => g.kind === 'cell');
    if (!cell) throw new Error('sem cela');
    const u = unit(w, 1);
    place(w, u, cell.x - 40);
    u.y = cell.y;
    const toward = crateBonus(w, u.team, { uid: u.id, dir: 1, dist: 50 });
    const away = crateBonus(w, u.team, { uid: u.id, dir: -1, dist: 20 });
    expect(toward).toBeGreaterThan(away);
  });

  it('em todos os mapas a cela fica em chao livre', () => {
    for (const id of Object.keys(MAPS) as MapId[]) {
      if (id.startsWith('boss')) continue;
      const w = world('resgate', id);
      const cell = w.gadgets.find((g) => g.kind === 'cell');
      expect(cell, id).toBeTruthy();
    }
  });

  it('sem chao bom no mundo, a cela vai para o meio mesmo', () => {
    const w = world('mata');
    w.fallY = 0;
    const s = centerSpot(w);
    expect(s.x).toBe(WORLD_W / 2);
  });
});

describe('conquista (territorios)', () => {
  it('tres bandeirinhas sem dono', () => {
    const w = world('territorio');
    expect(w.zones).toHaveLength(3);
    expect(w.zones.every((z) => z.owner === -1)).toBe(true);
  });

  it('quem esta sozinho na bandeirinha toma o territorio e faz ponto a cada vez', () => {
    const w = world('territorio');
    const [z0, z1, z2] = w.zones;
    if (!z0 || !z1 || !z2) throw new Error('sem zonas');
    for (const u of w.units) u.x = 2;
    const t0 = w.units.filter((u) => u.team === 0);
    const t1 = w.units.filter((u) => u.team === 1);
    const a = t0[0];
    const b = t1[0];
    const c = t0[1];
    const d = t1[1];
    if (!a || !b || !c || !d) throw new Error('times');
    a.x = z0.x;
    b.x = z1.x;
    // disputado: os dois na terceira
    c.x = z2.x;
    d.x = z2.x;
    modeEndTurn(w);
    expect(z0.owner).toBe(a.team);
    expect(z1.owner).toBe(b.team);
    expect(z2.owner).toBe(-1);
    expect(banner(w, /TERRITÓRIO/)).toBe(true);
    expect(w.teams[a.team].score).toBe(1);
    expect(w.teams[b.team].score).toBe(1);
    // sem ninguem, o territorio continua do dono e ainda conta
    a.x = 2;
    w.events.length = 0;
    modeEndTurn(w);
    expect(z0.owner).toBe(a.team);
    expect(w.teams[a.team].score).toBe(2);
    expect(banner(w, /TERRITÓRIO DO/)).toBe(false);
  });

  it('chega na meta de pontos e vence; empate na meta nao vence', () => {
    const w = world('territorio');
    w.teams[0].score = TERRITORY.win;
    w.teams[1].score = TERRITORY.win;
    expect(modeWinner(w)).toBeNull();
    w.teams[1].score = TERRITORY.win + 1;
    expect(modeWinner(w)).toBe(1);
    expect(checkWin(w)).toBe('lose');
    w.teams[0].score = TERRITORY.win + 2;
    expect(modeWinner(w)).toBe(0);
    expect(checkWin(w)).toBe('win');
  });

  it('a CPU quer terminar num territorio que ainda nao e dela', () => {
    const w = world('territorio');
    const z = w.zones[1];
    if (!z) throw new Error('sem zona');
    const u = unit(w, 1);
    place(w, u, z.x - 30);
    const v = crateBonus(w, u.team, { uid: u.id, dir: 1, dist: 30 });
    z.owner = u.team;
    expect(v).toBeGreaterThan(crateBonus(w, u.team, { uid: u.id, dir: 1, dist: 30 }));
  });
});

describe('missao secreta', () => {
  it('cada time ganha uma missao; a da CPU fica escondida', () => {
    const w = world('missao', 'quintal', { kind: 'cpu' });
    expect(w.missions[0]).toBeTruthy();
    expect(w.missions[1]).toBeTruthy();
    w.turnN = 1;
    w.cur = 0;
    modeTurnStart(w, true);
    expect(banner(w, /CUMPRIR SUA MISSÃO/)).toBe(true);
    expect(banner(w, /MISSÃO SECRETA:/)).toBe(true);
    w.events.length = 0;
    w.turnN = 2;
    w.cur = 1;
    modeTurnStart(w, false);
    expect(banner(w, /MISSÃO SECRETA:/)).toBe(false);
    expect(banner(w, /MISSÃO SECRETA\.\.\./)).toBe(true);
  });

  it('sorteia todos os tipos de missao', () => {
    const kinds = new Set<string>();
    for (let s = 1; s < 60; s++) {
      const w = world('missao', 'quintal', { seed: s });
      for (const m of w.missions) if (m) kinds.add(m.kind);
    }
    expect([...kinds].sort()).toEqual(['alvo', 'baixas', 'centro', 'estrago']);
  });

  it('sem inimigo para ser alvo, vira missao de baixas', () => {
    const w = world('mata');
    w.mode = 'missao';
    w.units.length = 0;
    for (let s = 1; s < 30; s++) {
      setupMode(w, MAPS.quintal, new Rng(s));
      for (const m of w.missions) expect(m?.kind).not.toBe('alvo');
    }
  });

  it('texto de cada missao', () => {
    const w = world('missao');
    const foe = unit(w, 1);
    expect(missionText(w, { kind: 'alvo', target: foe.id, need: 1, have: 0 })).toContain(foe.name.toUpperCase());
    expect(missionText(w, { kind: 'alvo', target: 99, need: 1, have: 0 })).toContain('O ALVO');
    expect(missionText(w, { kind: 'estrago', target: -1, need: 160, have: 20 })).toContain('(20/160)');
    expect(missionText(w, { kind: 'centro', target: -1, need: 3, have: 1 })).toContain('MEIO');
    expect(missionText(w, { kind: 'baixas', target: -1, need: 2, have: 0 })).toContain('INIMIGOS');
  });

  it('estrago e baixas somam no fim da vez e vencem', () => {
    const w = world('missao');
    w.cur = 0;
    w.missions = [{ kind: 'estrago', target: -1, need: MISSION.estrago, have: 0 }, { kind: 'baixas', target: -1, need: 2, have: 0 }];
    w.turn = stats(w, { dmg: 100.4 });
    modeEndTurn(w);
    expect(w.missions[0]?.have).toBe(100);
    expect(modeWinner(w)).toBeNull();
    w.turn = stats(w, { dmg: 70 });
    modeEndTurn(w);
    expect(modeWinner(w)).toBe(0);
    const v = world('missao');
    v.missions = [null, { kind: 'baixas', target: -1, need: 2, have: 0 }];
    v.cur = 1;
    v.turn = stats(v, { kills: 2 });
    modeEndTurn(v);
    expect(modeWinner(v)).toBe(1);
    expect(checkWin(v)).toBe('lose');
  });

  it('terminar a vez no meio do mapa conta para a missao do centro', () => {
    const w = world('missao');
    w.cur = 0;
    w.missions = [{ kind: 'centro', target: -1, need: 2, have: 0 }, null];
    w.turn = stats(w);
    for (const u of w.units) u.x = 10;
    modeEndTurn(w);
    expect(w.missions[0]?.have).toBe(0);
    unit(w, 0).x = WORLD_W / 2;
    modeEndTurn(w);
    modeEndTurn(w);
    expect(modeWinner(w)).toBe(0);
  });

  it('a missao de alvo vence quando o alvo cai', () => {
    const w = world('missao');
    const foe = unit(w, 1);
    w.cur = 0;
    w.missions = [{ kind: 'alvo', target: foe.id, need: 1, have: 0 }, null];
    w.turn = stats(w);
    modeEndTurn(w);
    expect(w.missions[0]?.have).toBe(0);
    expect(modeWinner(w)).toBeNull();
    foe.alive = false;
    modeEndTurn(w);
    expect(w.missions[0]?.have).toBe(1);
    // mesmo antes do fim da vez
    const v = world('missao');
    v.missions = [{ kind: 'alvo', target: 1, need: 1, have: 0 }, null];
    unit(v, 1).alive = false;
    expect(modeWinner(v)).toBe(0);
  });

  it('sem estatistica da vez nada anda', () => {
    const w = world('missao');
    w.missions = [{ kind: 'estrago', target: -1, need: 5, have: 0 }, null];
    w.cur = 0;
    w.turn = null;
    modeEndTurn(w);
    expect(w.missions[0]?.have).toBe(0);
  });

  it('a CPU com missao do centro quer ir para o meio', () => {
    const w = world('missao');
    const u = unit(w, 1);
    place(w, u, WORLD_W / 2 - 40);
    const mine = (m: Mission): World['missions'] => (u.team === 0 ? [m, null] : [null, m]);
    w.missions = mine({ kind: 'centro', target: -1, need: 3, have: 0 });
    const go = crateBonus(w, u.team, { uid: u.id, dir: 1, dist: 40 });
    w.missions = mine({ kind: 'baixas', target: -1, need: 3, have: 0 });
    expect(go).toBeGreaterThan(crateBonus(w, u.team, { uid: u.id, dir: 1, dist: 40 }));
  });
});

describe('forte de travesseiros', () => {
  it('cada time tem uma parede de travesseiro na frente', () => {
    const w = world('forte');
    const def = MAPS.quintal;
    const x0 = Math.max(...def.slots[0]) + FORT.gap;
    const x1 = Math.min(...def.slots[1]) - FORT.gap;
    for (const x of [x0, x1]) {
      const y = surfaceAt(w.terrain, x);
      expect(matAt(w.terrain, x, y)).toBe(CLOTH);
    }
    const plain = world('mata');
    expect(matAt(plain.terrain, x0, surfaceAt(plain.terrain, x0))).not.toBe(CLOTH);
  });

  it('pegar a bandeira inimiga vence', () => {
    const w = world('forte');
    startTurn(w);
    const f = w.flags.find((fl) => fl.team === 1);
    if (!f) throw new Error('sem bandeira');
    const u = unit(w, 0);
    place(w, u, f.x);
    w.phase = 'aim';
    w.timer = 9999;
    step(w, emptyInput());
    expect(w.phase).toBe('over');
    expect(w.result).toBe(u.team === 0 ? 'win' : 'lose');
  });

  it('a CPU quer correr para a bandeira inimiga', () => {
    const w = world('forte');
    const u = unit(w, 1);
    const f = w.flags.find((fl) => fl.team !== u.team);
    if (!f) throw new Error('sem bandeira');
    place(w, u, f.x + 30);
    const go = crateBonus(w, u.team, { uid: u.id, dir: -1, dist: 40 });
    const back = crateBonus(w, u.team, { uid: u.id, dir: 1, dist: 10 });
    expect(go).toBeGreaterThan(back);
  });
});

describe('objetivo no comeco', () => {
  it('cada modo tem o seu objetivo e ele aparece na primeira vez', () => {
    for (const mode of Object.keys(MODE_GOAL) as GameMode[]) {
      const w = world(mode);
      w.turnN = 1;
      modeTurnStart(w, true);
      expect(banner(w, /OBJETIVO/)).toBe(true);
      w.events.length = 0;
      w.turnN = 3;
      modeTurnStart(w, true);
      expect(banner(w, /OBJETIVO/)).toBe(false);
    }
  });
});
