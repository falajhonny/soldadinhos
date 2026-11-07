import { describe, expect, it } from 'vitest';

import { DIFFICULTIES } from '../../src/data/difficulty';
import { createWorld } from '../../src/core/levels';
import { Planner, aiPlan, crateBonus, evalBoom, evalHeal, ghostPositions } from '../../src/core/ai';
import { emptyInput } from '../../src/core/types';
import { step } from '../../src/core/world';
import { beginMatch } from '../../src/core/world';
import type { MatchConfig, World } from '../../src/core/types';

function world(seed = 42, difficulty: 0 | 1 | 2 = 1): World {
  const cfg: MatchConfig = {
    map: 'quintal',
    mode: 'mata',
    weather: 'sol',
    kind: 'cpu',
    difficulty,
    squads: [
      ['rifle', 'grenade', 'bazooka', 'sniper'],
      ['rifle', 'grenade', 'bazooka', 'medic'],
    ],
    seed,
  };
  return createWorld(cfg);
}

describe('pontuacao da IA', () => {
  it('uma explosao em cima do inimigo vale mais que no vazio', () => {
    const w = world();
    const foe = w.units.find((u) => u.team === 1);
    expect(foe).toBeDefined();
    if (!foe) return;
    const onTarget = evalBoom(w, 0, foe.x, foe.y - 8, 'grenade');
    const inEmpty = evalBoom(w, 0, 256, 20, 'grenade');
    expect(onTarget).toBeGreaterThan(inEmpty);
  });

  it('acertar aliado pontua negativo', () => {
    const w = world();
    const friend = w.units.find((u) => u.team === 0);
    expect(friend).toBeDefined();
    if (!friend) return;
    expect(evalBoom(w, 0, friend.x, friend.y - 8, 'grenade')).toBeLessThan(0);
  });

  it('o lanca-missil inimigo vale mais que um soldado comum', () => {
    const w = world();
    const foe = w.units.find((u) => u.team === 1);
    if (!foe) return;
    const asRifle = evalBoom(w, 0, foe.x, foe.y - 8, 'grenade');
    foe.role = 'launcher';
    const asLauncher = evalBoom(w, 0, foe.x, foe.y - 8, 'grenade');
    expect(asLauncher).toBeGreaterThan(asRifle);
  });

  it('o kit medico pontua pela vida que falta no proprio time', () => {
    const w = world();
    const friend = w.units.find((u) => u.team === 0);
    if (!friend) return;
    expect(evalHeal(w, 0, friend.x, friend.y - 8)).toBe(0);
    friend.hp = 40;
    expect(evalHeal(w, 0, friend.x, friend.y - 8)).toBeGreaterThan(0);
  });
});

describe('posicoes alcancaveis', () => {
  it('inclui a posicao atual e nunca passa do combustivel', () => {
    const w = world();
    const u = w.units[0];
    expect(u).toBeDefined();
    if (!u) return;
    const spots = ghostPositions(w, u, 40);
    expect(spots[0]).toEqual({ x: u.x, y: u.y, dir: 0, d: 0 });
    for (const s of spots) expect(s.d).toBeLessThanOrEqual(40);
  });

  it('o submarino nao anda', () => {
    const w = world();
    const u = w.units[0];
    if (!u) return;
    u.role = 'sub';
    expect(ghostPositions(w, u, 80)).toHaveLength(1);
  });
});

describe('planejador', () => {
  it('escolhe um plano valido para o time da CPU', () => {
    const w = world();
    const plan = aiPlan(w, 1);
    expect(plan).not.toBeNull();
    if (!plan) return;
    expect(['shot', 'guard', 'build', 'hide']).toContain(plan.kind);
    const unit = w.units[plan.uid];
    expect(unit?.team).toBe(1);
    expect(Number.isFinite(plan.aim)).toBe(true);
    expect(Number.isFinite(plan.score)).toBe(true);
  });

  it('o tiro escolhido tem forca no intervalo valido', () => {
    for (let seed = 1; seed <= 4; seed++) {
      const ww = world(seed * 13);
      const plan = aiPlan(ww, 1);
      if (!plan || plan.kind !== 'shot') continue;
      expect(plan.power).toBeGreaterThanOrEqual(0);
      expect(plan.power).toBeLessThanOrEqual(1);
      expect(Math.abs(plan.aim)).toBeLessThanOrEqual(180);
    }
  }, 60_000);

  it('a busca fatiada chega ao mesmo plano da busca de uma vez', () => {
    const direct = aiPlan(world(777), 1);

    const w = world(777);
    const planner = new Planner(w, 1);
    let slices = 0;
    while (!planner.step(4) && slices < 5000) slices++;
    const sliced = planner.result();

    expect(slices).toBeGreaterThan(0); // realmente precisou de varias fatias
    expect(sliced?.uid).toBe(direct?.uid);
    expect(sliced?.kind).toBe(direct?.kind);
    expect(sliced?.score).toBeCloseTo(direct?.score ?? 0, 6);
  }, 60_000);

  it('cada fatia da busca respeita o orcamento do quadro', () => {
    const w = world(2024);
    const planner = new Planner(w, 1);
    let worst = 0;
    let done = false;
    for (let i = 0; i < 2000 && !done; i++) {
      const t0 = performance.now();
      done = planner.step(6);
      worst = Math.max(worst, performance.now() - t0);
    }
    expect(done).toBe(true);
    // folga generosa: o importante e nao gastar o segundo inteiro num quadro.
    // Medindo cobertura o codigo instrumentado e disputado nao mede tempo real.
    if (!process.env.COVERAGE) expect(worst).toBeLessThan(60);
  }, 60_000);

  it('sem inimigo vivo nao ha plano', () => {
    const w = world();
    for (const u of w.units) if (u.team === 0) u.alive = false;
    expect(aiPlan(w, 1)).toBeNull();
  });

  it('a dificuldade muda o tamanho do erro, nao a escolha', () => {
    const recruit = DIFFICULTIES[0];
    const sergeant = DIFFICULTIES[1];
    const general = DIFFICULTIES[2];
    expect(recruit?.aim).toBeGreaterThan(sergeant?.aim ?? 0);
    expect(sergeant?.aim).toBeGreaterThan(general?.aim ?? 0);
    expect(recruit?.power).toBeGreaterThan(general?.power ?? 0);
    expect(recruit?.target).toBeGreaterThan(general?.target ?? 0);
  });

  it('planejar nao mata nem move ninguem', () => {
    const w = world();
    const before = w.units.map((u) => ({ x: u.x, y: u.y, hp: u.hp, alive: u.alive }));
    aiPlan(w, 1);
    w.units.forEach((u, i) => {
      const b = before[i];
      expect(u.x).toBeCloseTo(b?.x ?? 0, 6);
      expect(u.hp).toBe(b?.hp);
      expect(u.alive).toBe(b?.alive);
    });
  });
});

describe('partida completa', () => {
  it('a CPU joga sozinha ate o fim sem travar, nas 3 dificuldades', () => {
    for (const diff of [0, 1, 2] as const) {
      const w = world(2026 + diff, diff);
      w.matchKind = 'cpu';
      beginMatch(w);
      // os dois times no automatico: forcamos a CPU nos dois lados
      const input = emptyInput();
      let frames = 0;
      const LIMIT = 60 * 60 * 12; // 12 minutos de jogo
      while (w.phase !== 'over' && frames < LIMIT) {
        // o time 0 e humano: passa a vez assim que pode
        if (w.phase === 'aim' && w.cur === 0) {
          w.fired = true;
          w.phase = 'fire';
          w.fireT = 0;
          w.settle = 0;
        }
        step(w, input);
        w.events.length = 0;
        frames++;
      }
      expect(w.phase).toBe('over');
      expect(w.result).not.toBeNull();
      expect(frames).toBeLessThan(LIMIT);
    }
  }, process.env.COVERAGE ? 1_200_000 : 300_000); // simula 12 min de jogo x 3 dificuldades; a margem absorve
  // a variacao real de maquina observada neste ambiente (38 a 97s so nesta
  // suite, antes de qualquer mudanca de codigo)
});

describe('CPU e suprimentos', () => {
  it('um radio pousado no caminho vale pontos, e o radio do inimigo nao', () => {
    const w = world();
    const u = w.units.find((v) => v.team === 1 && v.alive);
    expect(u).toBeDefined();
    if (!u) return;
    w.crates.push({ x: u.x + 20, y: u.y, vx: 0, vy: 0, type: 'radio', para: false, alive: true, team: 1 });
    expect(crateBonus(w, 1, { uid: u.id, dir: 1, dist: 30 })).toBeGreaterThan(0);
    expect(crateBonus(w, 1, { uid: u.id, dir: -1, dist: 30 })).toBe(0);
    const c = w.crates[0];
    if (c) c.team = 0;
    expect(crateBonus(w, 1, { uid: u.id, dir: 1, dist: 30 })).toBe(0);
  });
});
