/**
 * Mapa Porta-avioes: conveses, corda entre as proas, pecas do caca, voo e
 * missil do caca, e a CPU usando o caca.
 */
import { describe, expect, it } from 'vitest';

import { createWorld } from '../../src/core/levels';
import { startTurn } from '../../src/core/turns';
import { step } from '../../src/core/world';
import { explode } from '../../src/core/combat';
import { Rng } from '../../src/core/rng';
import {
  JET_CALL,
  JET_RUN_Y,
  PART_EVERY,
  ROPE_EVERY,
  ROPE_TURN,
  addJetPart,
  bowX,
  carrierDrops,
  deckX,
  jetBlast,
  jetBusy,
  jetReady,
  jetTarget,
  jetTurn,
  launchJet,
  ropeIntact,
  ropeY,
  stepJet,
  tieRope,
} from '../../src/core/carrier';
import { emptyInput, type FrameInput, type MatchConfig, type World } from '../../src/core/types';
import { CARRIER } from '../../src/data/carrier';
import { MAPS, SKIRMISH_MAPS } from '../../src/data/maps';
import { HULL, ROPE } from '../../src/data/materials';
import { WORLD_W } from '../../src/data/constants';
import { colorFor } from '../../src/core/colors';

function carrierWorld(over: Partial<MatchConfig> = {}): World {
  const w = createWorld({
    map: 'porta',
    mode: 'mata',
    weather: 'sol',
    kind: 'hot',
    difficulty: 1,
    squads: [
      ['rifle', 'grenade', 'bazooka', 'radio'],
      ['rifle', 'grenade', 'bazooka', 'radio'],
    ],
    seed: 9,
    ...over,
  });
  startTurn(w);
  w.events.length = 0;
  w.phase = 'aim';
  return w;
}

function banners(w: World): string[] {
  return w.events.flatMap((e) => (e.kind === 'banner' ? [e.text] : []));
}

function run(w: World, n: number, inp: Partial<FrameInput> = {}): void {
  for (let i = 0; i < n; i++) step(w, { ...emptyInput(), ...inp });
}

/** Rng de mentira com respostas fixas. */
function fixedRng(chance: boolean, range: number): Rng {
  return { chance: () => chance, range: () => range } as unknown as Rng;
}

describe('mapa porta-avioes', () => {
  it('esta na batalha rapida e cada time comeca no proprio convoo, sem submarino', () => {
    expect(SKIRMISH_MAPS).toContain('porta');
    expect(MAPS.porta.carrier).toBe(true);
    const w = carrierWorld();
    expect(w.carrier).toBe(true);
    expect(w.tanks).toEqual([]);
    for (const u of w.units) {
      expect(u.y).toBe(CARRIER.deck - 1);
      const [x0, x1] = CARRIER.hulls[u.team];
      expect(u.x).toBeGreaterThan(x0);
      expect(u.x).toBeLessThan(x1);
    }
    // antiaerea em cima da ilha
    for (const s of w.structs) expect(s.y).toBeLessThan(CARRIER.deck - 20);
    run(w, 120);
    expect(w.units.every((u) => u.alive)).toBe(true);
  });

  it('agua entre os navios e embaixo da quilha', () => {
    const w = carrierWorld();
    const mid = Math.round(WORLD_W / 2);
    expect(w.terrain[(CARRIER.deck + 2) * WORLD_W + mid]).toBe(0);
    expect(w.ponds[0]?.deep).toBe(true);
    expect(w.terrain[(CARRIER.deck + 2) * WORLD_W + 100]).toBe(HULL);
    expect(w.terrain[(CARRIER.keel + 4) * WORLD_W + 100]).toBe(0);
  });

  it('cores do casco e da corda', () => {
    expect(colorFor('yard', HULL, 10, CARRIER.deck + 1)).toEqual([236, 236, 228]);
    expect(colorFor('yard', HULL, 15, CARRIER.deck + 3)).toEqual([240, 200, 60]);
    expect(colorFor('yard', HULL, 5, CARRIER.deck + 2)[0]).toBeLessThan(110);
    expect(colorFor('yard', HULL, 5, CARRIER.sea)).toEqual([190, 60, 50]);
    expect(colorFor('yard', HULL, 5, CARRIER.sea + 4)[1]).toBe(60);
    expect(colorFor('yard', HULL, 9, CARRIER.deck + 8)).toEqual([70, 76, 84]);
    expect(colorFor('yard', HULL, 10, CARRIER.deck + 10)[0]).toBeGreaterThan(130);
    expect(colorFor('yard', ROPE, 3, 0)).toEqual([150, 118, 70]);
    expect(colorFor('yard', ROPE, 1, 0)).toEqual([222, 196, 140]);
  });
});

describe('corda entre as proas', () => {
  it('cede no meio e encosta no convoo nas pontas', () => {
    expect(ropeY(bowX(0))).toBe(CARRIER.deck);
    expect(ropeY(bowX(1))).toBe(CARRIER.deck);
    expect(ropeY(Math.round((bowX(0) + bowX(1)) / 2))).toBe(CARRIER.deck + CARRIER.ropeSag);
  });

  it('amarrada, um soldado atravessa andando ate o porta-avioes inimigo', () => {
    const w = carrierWorld();
    expect(ropeIntact(w)).toBe(false);
    tieRope(w);
    expect(ropeIntact(w)).toBe(true);
    expect(banners(w).some((b) => b.includes('CORDA AMARRADA'))).toBe(true);
    const u = w.units[w.active[0]];
    if (!u) throw new Error('sem unidade');
    u.x = bowX(0) - 6;
    w.fuel = 99999;
    w.timer = 99999;
    run(w, 400, { right: true });
    expect(u.alive).toBe(true);
    expect(u.x).toBeGreaterThan(bowX(1) + 4);
    // em cima do convoo (como em rampa de terra, pode ficar 1 px 'dentro')
    expect(u.y).toBeGreaterThanOrEqual(CARRIER.deck - 1);
    expect(u.y).toBeLessThanOrEqual(CARRIER.deck);
    expect(u.grounded).toBe(true);
  });

  it('uma explosao em cima corta a corda', () => {
    const w = carrierWorld();
    tieRope(w);
    const mid = Math.round((bowX(0) + bowX(1)) / 2);
    explode(w, mid, ropeY(mid), 'grenade', { team: 0 });
    expect(ropeIntact(w)).toBe(false);
    // amarrar de novo refaz o trecho cortado
    tieRope(w);
    expect(ropeIntact(w)).toBe(true);
    expect(w.terrain[ropeY(mid) * WORLD_W + mid]).toBe(ROPE);
  });

  it('a caixa de corda, ao ser pega, amarra a corda', () => {
    const w = carrierWorld();
    const u = w.units[0];
    if (!u) throw new Error('sem unidade');
    w.crates.push({ x: u.x, y: u.y, vx: 0, vy: 0, type: 'rope', para: false, alive: true });
    run(w, 1);
    expect(ropeIntact(w)).toBe(true);
  });
});

describe('entregas do aviao no porta-avioes', () => {
  it('pecas a cada PART_EVERY vezes e a corda na vez ROPE_TURN', () => {
    const w = carrierWorld();
    w.turnN = PART_EVERY * 2;
    expect(carrierDrops(w, new Rng(1)).map((d) => d.kind === 'crate' && d.type)).toEqual(['jetpart']);
    w.turnN = ROPE_TURN;
    expect(carrierDrops(w, new Rng(1)).map((d) => d.kind === 'crate' && d.type)).toEqual(['rope']);
    w.turnN = ROPE_TURN + ROPE_EVERY;
    expect(carrierDrops(w, new Rng(1)).some((d) => d.kind === 'crate' && d.type === 'rope')).toBe(true);
    w.turnN = ROPE_TURN + 2;
    expect(carrierDrops(w, new Rng(1))).toEqual([]);
  });

  it('sem corda nova enquanto a corda esta inteira ou uma caixa de corda espera no chao', () => {
    const w = carrierWorld();
    w.turnN = ROPE_TURN;
    w.crates.push({ x: 50, y: 100, vx: 0, vy: 0, type: 'rope', para: false, alive: true });
    expect(carrierDrops(w, new Rng(1))).toEqual([]);
    w.crates = [];
    tieRope(w);
    expect(carrierDrops(w, new Rng(1))).toEqual([]);
  });

  it('outros mapas nao tem entregas do porta-avioes', () => {
    const w = carrierWorld({ map: 'quintal' });
    w.turnN = PART_EVERY;
    expect(w.carrier).toBe(false);
    expect(carrierDrops(w, new Rng(1))).toEqual([]);
  });

  it('as entregas caem no convoo, fora da ilha', () => {
    for (let s = 1; s < 60; s++) {
      const x = deckX(new Rng(s));
      const team = x < WORLD_W / 2 ? 0 : 1;
      const [x0, x1] = CARRIER.hulls[team];
      const [i0, i1] = CARRIER.islands[team];
      expect(x).toBeGreaterThanOrEqual(x0 + 8);
      expect(x).toBeLessThanOrEqual(x1 - 8);
      expect(x < i0 - 6 || x > i1 + 6).toBe(true);
    }
    // sorteio sempre na ilha: cai perto da proa
    expect(deckX(fixedRng(true, CARRIER.islands[0][0]))).toBe(CARRIER.hulls[0][1] - 30);
    expect(deckX(fixedRng(false, CARRIER.islands[1][0]))).toBe(CARRIER.hulls[1][0] + 30);
  });

  it('o aviao do comeco da vez solta a peca', () => {
    const w = carrierWorld();
    w.turnN = PART_EVERY - 1;
    w.cur = 1;
    w.turnN++;
    w.planes = [];
    startTurn(w);
    expect(w.planes.some((p) => p.drops.some((d) => d.kind === 'crate' && d.type === 'jetpart'))).toBe(true);
  });
});

describe('caca do porta-avioes', () => {
  it('5 pecas montam o caca; peca a mais vira peca do engenheiro', () => {
    const w = carrierWorld();
    expect(jetReady(w, 0)).toBe(false);
    for (let k = 1; k < CARRIER.jetParts; k++) addJetPart(w, 0);
    expect(banners(w)).toContain(`✈ PEÇA DO CAÇA ${CARRIER.jetParts - 1}/${CARRIER.jetParts}`);
    expect(jetReady(w, 0)).toBe(false);
    addJetPart(w, 0);
    expect(jetReady(w, 0)).toBe(true);
    expect(banners(w).some((b) => b.includes('CAÇA MONTADO'))).toBe(true);
    const parts = w.teams[0].inv.parts;
    addJetPart(w, 0);
    expect(w.teams[0].inv.parts).toBe(parts + 1);
    expect(w.teams[0].jetParts).toBe(CARRIER.jetParts);
  });

  it('caixa de peca pega por um soldado conta para o time dele', () => {
    const w = carrierWorld();
    const u = w.units[5];
    if (!u) throw new Error('sem unidade');
    w.crates.push({ x: u.x, y: u.y, vx: 0, vy: 0, type: 'jetpart', para: false, alive: true });
    run(w, 1);
    expect(w.teams[1].jetParts).toBe(1);
  });

  it('sem caca pronto, L > caca nao faz nada', () => {
    const w = carrierWorld();
    run(w, 1, { call: JET_CALL });
    expect(w.jet).toBeNull();
    expect(w.phase).toBe('aim');
    expect(banners(w).some((b) => b.includes('NÃO ESTÁ PRONTO'))).toBe(true);
    expect(launchJet(carrierWorld({ map: 'quintal' }))).toBe(false);
  });

  it('decola, passa rasante, solta o missil no inimigo e a vez so passa depois', () => {
    const w = carrierWorld();
    w.structs = [];
    w.teams[0].jetParts = CARRIER.jetParts;
    const foe = w.units.find((u) => u.team === 1);
    if (!foe) throw new Error('sem inimigo');
    run(w, 1, { call: JET_CALL });
    const J = w.jet;
    if (!J) throw new Error('nao decolou');
    expect(w.phase).toBe('fire');
    expect(w.teams[0].jetAway).toBe(true);
    expect(jetReady(w, 0)).toBe(false);
    expect(jetBusy(w)).toBe(true);
    expect(banners(w)).toContain('✈ CAÇA DECOLOU!');
    let minY = J.y;
    let turnPassed = false;
    for (let i = 0; i < 600 && w.jet; i++) {
      run(w, 1);
      if (w.jet) minY = Math.min(minY, w.jet.y);
      if (w.cur === 1 && w.jet && !w.jet.dropped) turnPassed = true;
    }
    expect(turnPassed).toBe(false);
    expect(minY).toBe(JET_RUN_Y);
    expect(w.jet).toBeNull();
    run(w, 300);
    const hurt = w.units.filter((u) => u.team === 1 && u.hp < u.max);
    expect(hurt.length).toBeGreaterThan(0);
  });

  it('pousa no comeco da proxima vez do time e reabastece uma vez', () => {
    const w = carrierWorld();
    const T = w.teams[0];
    T.jetParts = CARRIER.jetParts;
    T.jetAway = true;
    jetTurn(w, 0);
    expect(T.jetAway).toBe(false);
    expect(jetReady(w, 0)).toBe(false);
    expect(banners(w).some((b) => b.includes('POUSOU'))).toBe(true);
    jetTurn(w, 0);
    expect(jetReady(w, 0)).toBe(true);
    expect(banners(w).some((b) => b.includes('PRONTO PARA DECOLAR'))).toBe(true);
    // nada a fazer
    jetTurn(w, 0);
    expect(jetReady(w, 0)).toBe(true);
    // pousou sem caca montado (foi destruido): nao avisa pronto
    T.jetCool = 1;
    T.jetParts = 2;
    w.events.length = 0;
    jetTurn(w, 0);
    expect(banners(w)).toEqual([]);
    const q = carrierWorld({ map: 'quintal' });
    q.teams[0].jetAway = true;
    jetTurn(q, 0);
    expect(q.teams[0].jetAway).toBe(true);
  });

  it('explosao no caca estacionado destroi o caca', () => {
    const w = carrierWorld();
    w.teams[0].jetParts = CARRIER.jetParts;
    w.teams[1].jetParts = 3;
    jetBlast(w, CARRIER.jetX[1], CARRIER.deck - 3, 20);
    expect(w.teams[1].jetParts).toBe(3);
    jetBlast(w, CARRIER.jetX[0] + 80, CARRIER.deck - 3, 10);
    expect(w.teams[0].jetParts).toBe(CARRIER.jetParts);
    w.teams[0].jetAway = true;
    jetBlast(w, CARRIER.jetX[0], CARRIER.deck - 3, 10);
    expect(w.teams[0].jetParts).toBe(CARRIER.jetParts);
    w.teams[0].jetAway = false;
    jetBlast(w, CARRIER.jetX[0], CARRIER.deck - 3, 10);
    expect(w.teams[0].jetParts).toBe(0);
    expect(banners(w).some((b) => b.includes('CAÇA DESTRUÍDO'))).toBe(true);
    const q = carrierWorld({ map: 'quintal' });
    q.teams[0].jetParts = CARRIER.jetParts;
    jetBlast(q, CARRIER.jetX[0], CARRIER.deck - 3, 10);
    expect(q.teams[0].jetParts).toBe(CARRIER.jetParts);
  });

  it('um tiro no convoo atinge o caca estacionado', () => {
    const w = carrierWorld();
    w.teams[1].jetParts = CARRIER.jetParts;
    w.projs.push({
      id: 99, type: 'rocket', x: CARRIER.jetX[1], y: CARRIER.deck - 6, vx: 0, vy: 3, fuse: 9999, age: 0,
      owner: 0, team: 0, src: { team: 0, role: 'bazooka' }, wm: 0, trail: [],
    });
    run(w, 5);
    expect(w.teams[1].jetParts).toBe(0);
  });

  it('o alvo do missil fica a frente da decolagem e ignora escondidos', () => {
    const w = carrierWorld();
    for (const u of w.units) u.alive = false;
    // sem inimigo a frente: mira o meio do porta-avioes inimigo
    expect(jetTarget(w, 0)).toEqual({ x: bowX(1) + 60, value: 0 });
    expect(jetTarget(w, 1)).toEqual({ x: bowX(0) - 60, value: 0 });
    const foe = w.units[5];
    if (!foe) throw new Error('sem unidade');
    w.units.forEach((u) => (u.alive = u.team === 0));
    foe.alive = true;
    foe.hidden = true;
    expect(jetTarget(w, 0).value).toBe(0);
    foe.hidden = false;
    // atras da decolagem nao vale
    foe.x = CARRIER.jetX[0] - 10;
    expect(jetTarget(w, 0).value).toBe(0);
    foe.x = 400;
    expect(jetTarget(w, 0).x).toBe(400);
  });

  it('stepJet sem caca nao faz nada', () => {
    const w = carrierWorld();
    stepJet(w);
    expect(w.jet).toBeNull();
    expect(jetBusy(w)).toBe(false);
  });

  it('a CPU com caca pronto e alvo bom decola', () => {
    const w = carrierWorld({ kind: 'cpu' });
    w.structs = [];
    w.teams[1].jetParts = CARRIER.jetParts;
    // inimigos juntinhos no proprio convoo: alvo valioso
    w.units.filter((u) => u.team === 0).forEach((u, i) => (u.x = 120 + i * 6));
    w.cur = 1;
    w.turnN = 2;
    startTurn(w);
    let launched = false;
    for (let i = 0; i < 1200 && !launched && w.cur === 1; i++) {
      step(w, emptyInput());
      if (w.jet) launched = true;
    }
    expect(launched).toBe(true);
  });
});
