import { describe, expect, it } from 'vitest';

import { G, MAX_FALL_UNIT, WALK_SPEED } from '../../src/data/constants';
import { ROLES } from '../../src/data/roles';
import { createWorld, makeUnit } from '../../src/core/levels';
import {
  aimDir,
  makeProj,
  muzzle,
  onGround,
  settled,
  stepProj,
  stepUnit,
  walkStep,
} from '../../src/core/physics';
import { groundAt, rect, solid } from '../../src/core/terrain';
import { DIRT } from '../../src/data/materials';
import type { MatchConfig, Unit, World } from '../../src/core/types';

const CFG: MatchConfig = {
  map: 'quintal',
  mode: 'mata',
  weather: 'sol',
  kind: 'cpu',
  difficulty: 1,
  squads: [
    ['rifle', 'grenade', 'bazooka', 'sniper'],
    ['rifle', 'grenade', 'bazooka', 'sniper'],
  ],
  seed: 99,
};

function world(): World {
  return createWorld(CFG);
}

/** Avanca uma unidade N quadros, ignorando dano, afogamento e paraquedas. */
function run(w: World, u: Unit, frames: number): { fallDamage: number; drowned: boolean } {
  let fallDamage = 0;
  let drowned = false;
  for (let i = 0; i < frames; i++) {
    stepUnit(
      w,
      u,
      (_, d) => {
        fallDamage += d;
      },
      () => {
        drowned = true;
      },
      () => undefined,
    );
    if (drowned) break;
  }
  return { fallDamage, drowned };
}

describe('fisica de unidades', () => {
  it('a unidade assenta no chao e para', () => {
    const w = world();
    const u = w.units[0];
    expect(u).toBeDefined();
    if (!u) return;
    run(w, u, 90);
    expect(u.grounded).toBe(true);
    expect(u.vy).toBe(0);
    expect(onGround(w, u.x, u.y, u.hw)).toBe(true);
  });

  it('a queda e limitada a 6,5 px por quadro', () => {
    const w = world();
    const u = makeUnit(w.units.length, 0, 'rifle', 256, 0);
    w.units.push(u);
    u.grounded = false;
    let maxVy = 0;
    for (let i = 0; i < 200; i++) {
      stepUnit(w, u, () => undefined, () => undefined, () => undefined);
      maxVy = Math.max(maxVy, u.vy);
      if (u.grounded) break;
    }
    expect(maxVy).toBeLessThanOrEqual(MAX_FALL_UNIT + 1e-9);
  });

  it('a queda alta causa dano acima de vy 4,6, sem paraquedas na mochila', () => {
    const w = world();
    w.teams[0].inv.chute = 0;
    const u = makeUnit(w.units.length, 0, 'rifle', 60, 2);
    w.units.push(u);
    u.grounded = false;
    const { fallDamage } = run(w, u, 300);
    expect(fallDamage).toBeGreaterThan(0);
  });

  it('o paraquedas pessoal abre sozinho na queda e evita o dano', () => {
    const w = world();
    w.teams[0].inv.chute = 2;
    const u = makeUnit(w.units.length, 0, 'rifle', 60, 2);
    w.units.push(u);
    u.grounded = false;
    const { fallDamage } = run(w, u, 400);
    expect(w.teams[0].inv.chute).toBe(1);
    expect(fallDamage).toBe(0);
    expect(u.grounded).toBe(true);
  });

  // A plataforma de teste fica no alto (y 60), bem acima de qualquer coisa que
  // o mapa Quintal desenhe: o bunker de aco chega a y 115, e encostar nele
  // faria o teste medir a parede do bunker em vez do degrau.
  const PLAT_TOP = 60;

  it('andar custa um passo de 0,6 px e sobe degraus de 3 px', () => {
    const w = world();
    rect(w.terrain, 100, 160, PLAT_TOP, PLAT_TOP + 20, DIRT);
    const u = makeUnit(w.units.length, 0, 'rifle', 110, PLAT_TOP - 1);
    w.units.push(u);
    const before = u.x;
    const ok = walkStep(w, u, 1);
    expect(ok).toBe(true);
    expect(u.x - before).toBeCloseTo(WALK_SPEED, 6);

    // degrau de 3 px a frente: passa
    rect(w.terrain, 130, 160, PLAT_TOP - 3, PLAT_TOP + 20, DIRT);
    const climber = makeUnit(w.units.length, 0, 'rifle', 129, PLAT_TOP - 1);
    w.units.push(climber);
    const climbed = walkStep(w, climber, 1);
    expect(climbed).toBe(true);
    expect(climber.y).toBeLessThanOrEqual(PLAT_TOP - 1);
  });

  it('uma parede alta bloqueia o passo', () => {
    const w = world();
    rect(w.terrain, 100, 160, PLAT_TOP, PLAT_TOP + 20, DIRT);
    rect(w.terrain, 140, 143, PLAT_TOP - 20, PLAT_TOP, DIRT);
    // a meia-largura e 2 px, entao o corpo encosta na parede a partir de x 138
    const u = makeUnit(w.units.length, 0, 'rifle', 138, PLAT_TOP - 1);
    w.units.push(u);
    const ok = walkStep(w, u, 1);
    expect(ok).toBe(false);
    expect(u.x).toBe(138);
  });

  it('a unidade afoga abaixo do nivel da agua', () => {
    const w = world();
    const pond = w.ponds[0];
    expect(pond).toBeDefined();
    if (!pond) return;
    const u = makeUnit(w.units.length, 0, 'rifle', (pond.x0 + pond.x1) / 2, pond.level + 10);
    w.units.push(u);
    const { drowned } = run(w, u, 5);
    expect(drowned).toBe(true);
  });
});

describe('projeteis', () => {
  it('a granada tem fuse de 150 quadros e explode sozinha no ar', () => {
    const w = world();
    const u = w.units[1];
    expect(u).toBeDefined();
    if (!u) return;
    // atira reto para cima: nao encosta em nada, so o fuse decide
    const p = makeProj(w, u, 'grenade', 1, 90, 0.2);
    expect(p.fuse).toBe(150);
    let frames = 0;
    let ev: ReturnType<typeof stepProj> = null;
    while (frames < 400) {
      ev = stepProj(w, p, 0);
      frames++;
      if (ev !== null) break;
    }
    expect(ev).not.toBeNull();
    expect(frames).toBeLessThanOrEqual(150);
  });

  it('o foguete sofre vento e a granada nao', () => {
    const w = world();
    const u = w.units[2];
    expect(u).toBeDefined();
    if (!u) return;

    const drift = (type: 'rocket' | 'grenade', wind: number): number => {
      const p = makeProj(w, u, type, 1, 60, 1);
      const x0 = p.x;
      for (let i = 0; i < 25; i++) if (stepProj(w, p, wind) !== null) break;
      return p.x - x0;
    };
    const rocketRight = drift('rocket', 1);
    const rocketLeft = drift('rocket', -1);
    expect(rocketRight).toBeGreaterThan(rocketLeft);

    const grenadeRight = drift('grenade', 1);
    const grenadeLeft = drift('grenade', -1);
    expect(grenadeRight).toBeCloseTo(grenadeLeft, 6);
  });

  it('a doutrina Cerco reduz o vento no foguete em 60%', () => {
    const w = world();
    const u = w.units[2];
    expect(u).toBeDefined();
    if (!u) return;

    w.teams[0].lastDocs = [];
    const plain = makeProj(w, u, 'rocket', 1, 45, 1);
    expect(plain.wm).toBe(1);

    w.teams[0].lastDocs = ['cerco'];
    const siege = makeProj(w, u, 'rocket', 1, 45, 1);
    expect(siege.wm).toBeCloseTo(0.4, 6);
  });

  it('a velocidade do projetil escala com a forca', () => {
    const w = world();
    const u = w.units[1];
    expect(u).toBeDefined();
    if (!u) return;
    const weak = makeProj(w, u, 'grenade', 1, 45, 0.25);
    const strong = makeProj(w, u, 'grenade', 1, 45, 1);
    const speed = (p: { vx: number; vy: number }): number => Math.hypot(p.vx, p.vy);
    expect(speed(strong)).toBeCloseTo(speed(weak) * 4, 4);
    expect(speed(strong)).toBeCloseTo(ROLES.grenade.speed ?? 0, 4);
  });

  it('a gravidade do foguete e 55% da gravidade normal', () => {
    const w = world();
    const u = w.units[2];
    expect(u).toBeDefined();
    if (!u) return;
    const rocket = makeProj(w, u, 'rocket', 1, 0, 0.01);
    const vy0 = rocket.vy;
    stepProj(w, rocket, 0);
    expect(rocket.vy - vy0).toBeCloseTo(G * 0.55, 6);
  });
});

describe('mira', () => {
  it('aimDir espelha com o lado', () => {
    const right = aimDir(1, 0);
    const left = aimDir(-1, 0);
    expect(right.dx).toBeCloseTo(1, 6);
    expect(left.dx).toBeCloseTo(-1, 6);
  });

  it('a boca da arma fica a frente e acima do pe', () => {
    const w = world();
    const u = w.units[0];
    expect(u).toBeDefined();
    if (!u) return;
    const m = muzzle(u, 1, 0);
    expect(m.x).toBeGreaterThan(u.x);
    expect(m.y).toBeLessThan(u.y);
    void solid;
    void groundAt;
  });
});

describe('assentamento do turno', () => {
  it('o turno so assenta quando nada esta no ar', () => {
    const w = world();
    for (const u of w.units) run(w, u, 120);
    expect(settled(w)).toBe(true);

    const flyer = w.units[0];
    if (!flyer) return;
    flyer.grounded = false;
    flyer.vy = -3;
    expect(settled(w)).toBe(false);
  });

  it('caixa ou paraquedista descendo nao seguram a troca de vez', () => {
    const w = world();
    for (const u of w.units) run(w, u, 120);
    w.crates.push({ x: 100, y: 20, vy: 0.4, alive: true, para: true, type: 'med', team: -1 } as never);
    const u0 = w.units[0];
    if (u0) {
      u0.para = true;
      u0.grounded = false;
      u0.vy = 0.5;
    }
    expect(settled(w)).toBe(true);
  });

  it('pulinho de comemoracao e corpo voando nao seguram a troca de vez', () => {
    const w = world();
    for (const u of w.units) run(w, u, 120);
    const [a, b] = w.units;
    if (!a || !b) throw new Error('faltam soldados');
    a.cheerHop = true;
    a.grounded = false;
    a.vy = -1.7;
    b.alive = false;
    b.grounded = false;
    b.vx = 2;
    b.vy = -2;
    expect(settled(w)).toBe(true);
    // pulinho com empurrao para o lado (explosao) ainda segura
    a.vx = 1;
    expect(settled(w)).toBe(false);
  });
});
