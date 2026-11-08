/**
 * Itens do aviao de suprimentos: a mochila a jato (voo de 7 s ate a metade
 * do mapa, com vento, mirando e atirando do alto) e a pa (buraco do tamanho
 * da granada).
 */
import { describe, expect, it } from 'vitest';

import { createWorld } from '../../src/core/levels';
import { activeUnit, startTurn } from '../../src/core/turns';
import { flying, step, useItem } from '../../src/core/world';
import { emptyInput, type Crate, type FrameInput, type Unit, type World } from '../../src/core/types';
import { WORLD_H, WORLD_W } from '../../src/data/constants';
import { JETPACK, JETPACK_CALL, SHOVEL, SHOVEL_CALL } from '../../src/data/items';
import { STEEL } from '../../src/data/materials';
import { STRUCTURES } from '../../src/data/maps';

const GROUND = 150;

function flatWorld(): World {
  const w = createWorld({
    map: 'quintal',
    mode: 'mata',
    weather: 'sol',
    kind: 'hot',
    difficulty: 1,
    squads: [
      ['rifle', 'grenade', 'bazooka', 'radio'],
      ['rifle', 'grenade', 'bazooka', 'radio'],
    ],
    seed: 5,
  });
  w.terrain.fill(0);
  for (let y = GROUND; y < WORLD_H; y++) for (let x = 0; x < WORLD_W; x++) w.terrain[y * WORLD_W + x] = 1;
  w.ponds = [];
  w.water = WORLD_H + 10;
  w.structs = [];
  w.tanks = [];
  w.props = [];
  w.hide = null;
  w.crates = [];
  w.units.forEach((u, i) => {
    u.x = u.team === 0 ? 40 + i * 12 : WORLD_W - 40 - (i - 4) * 12;
    u.y = GROUND - 1;
    u.grounded = true;
  });
  startTurn(w);
  w.events.length = 0;
  w.phase = 'aim';
  w.wind = 0;
  return w;
}

/** Roda quadros com o relogio e o combustivel cheios. */
function run(w: World, n: number, inp: Partial<FrameInput> = {}): void {
  for (let i = 0; i < n; i++) {
    w.timer = 9999;
    step(w, { ...emptyInput(), ...inp });
  }
}

function me(w: World): Unit {
  const u = activeUnit(w);
  if (!u) throw new Error('sem soldado');
  return u;
}

function banner(w: World, re: RegExp): boolean {
  return w.events.some((e) => e.kind === 'banner' && re.test(e.text));
}

function crate(x: number, type: Crate['type']): Crate {
  return { x, y: GROUND - 1, vy: 0, para: false, alive: true, type } as unknown as Crate;
}

describe('caixas novas do aviao', () => {
  it('pegar a mochila e a pa enche a mochila do time', () => {
    const w = flatWorld();
    const u = me(w);
    expect(w.teams[0].inv.jetpack).toBe(0);
    expect(w.teams[0].inv.shovel).toBe(0);
    w.crates = [crate(u.x, 'jetpack')];
    run(w, 3);
    expect(w.teams[0].inv.jetpack).toBe(1);
    w.crates = [crate(u.x, 'shovel')];
    run(w, 3);
    expect(w.teams[0].inv.shovel).toBe(SHOVEL.charges);
  });
});

describe('mochila a jato', () => {
  function takeOff(w: World): Unit {
    w.teams[0].inv.jetpack = 1;
    run(w, 1, { call: JETPACK_CALL });
    expect(w.flight).not.toBeNull();
    return me(w);
  }

  it('sem mochila nao voa; fora da mira tambem nao', () => {
    const w = flatWorld();
    useItem(w, 'jetpack');
    expect(w.flight).toBeNull();
    expect(banner(w, /SEM MOCHILA/)).toBe(true);
    w.teams[0].inv.jetpack = 1;
    w.phase = 'fire';
    useItem(w, 'jetpack');
    expect(w.flight).toBeNull();
    expect(w.teams[0].inv.jetpack).toBe(1);
  });

  it('segurar B sobe, soltar paira, e o voo dura 7 s', () => {
    const w = flatWorld();
    const u = takeOff(w);
    expect(w.teams[0].inv.jetpack).toBe(0);
    expect(flying(w, u)).toBe(true);
    run(w, 40, { jumpHeld: true });
    const high = u.y;
    expect(high).toBeLessThan(GROUND - 30);
    // pairando: quase parado no ar
    run(w, 30);
    const y0 = u.y;
    run(w, 60);
    expect(Math.abs(u.y - y0)).toBeLessThan(3);
    expect(u.grounded).toBe(false);
    // o pulo nao dispara voando
    run(w, 1, { jump: true });
    // acaba o combustivel: desce planando e pousa sem se machucar
    run(w, JETPACK.fuel);
    expect(w.flight?.glide).toBe(true);
    expect(banner(w, /ACABOU O JATO/)).toBe(true);
    run(w, 600);
    expect(w.flight).toBeNull();
    expect(u.grounded).toBe(true);
    expect(u.hp).toBe(u.max);
  });

  it('nao passa do teto', () => {
    const w = flatWorld();
    const u = takeOff(w);
    run(w, 300, { jumpHeld: true });
    expect(u.y - u.hh).toBeGreaterThanOrEqual(JETPACK.ceiling - 2);
  });

  it('so voa ate a metade do mapa, nem com o vento a favor', () => {
    const w = flatWorld();
    const u = takeOff(w);
    w.wind = 2;
    run(w, 40, { jumpHeld: true });
    run(w, 300, { right: true });
    expect(u.x).toBeLessThanOrEqual(WORLD_W / 2 - JETPACK.midGap);
    expect(u.facing).toBe(1);
    // o caqui tambem fica do lado dele
    const t = flatWorld();
    t.cur = 1;
    t.active[1] = (t.units.find((v) => v.team === 1) as Unit).id;
    t.teams[1].inv.jetpack = 1;
    run(t, 1, { call: JETPACK_CALL });
    const k = me(t);
    t.wind = -2;
    run(t, 40, { jumpHeld: true });
    run(t, 300, { left: true });
    expect(k.x).toBeGreaterThanOrEqual(WORLD_W / 2 + JETPACK.midGap);
  });

  it('o vento empurra quem esta parado no ar', () => {
    const w = flatWorld();
    const u = takeOff(w);
    run(w, 30, { jumpHeld: true });
    const x0 = u.x;
    w.wind = -2;
    run(w, 60);
    expect(u.x).toBeLessThan(x0 - 5);
  });

  it('o vento nao leva ninguem para fora do mapa', () => {
    const w = flatWorld();
    const u = takeOff(w);
    w.wind = -2;
    run(w, 30, { jumpHeld: true });
    run(w, 360);
    expect(u.x).toBeGreaterThan(JETPACK.midGap - 1);
    const t = flatWorld();
    t.cur = 1;
    t.active[1] = (t.units.find((v) => v.team === 1) as Unit).id;
    t.teams[1].inv.jetpack = 1;
    run(t, 1, { call: JETPACK_CALL });
    const k = me(t);
    t.wind = 2;
    run(t, 30, { jumpHeld: true });
    run(t, 360);
    expect(k.x).toBeLessThan(WORLD_W - JETPACK.midGap + 1);
  });

  it('atira do alto e depois desce planando', () => {
    const w = flatWorld();
    const u = takeOff(w);
    run(w, 40, { jumpHeld: true });
    const y = u.y;
    run(w, 1, { fire: true, firePressed: true });
    run(w, 1, { fireReleased: true });
    expect(w.fired).toBe(true);
    expect(w.projs.length + (w.burst ? 1 : 0)).toBeGreaterThan(0);
    run(w, 2);
    expect(w.flight?.glide).toBe(true);
    expect(u.y).toBeLessThan(GROUND - 20);
    expect(y).toBeLessThan(GROUND - 20);
    run(w, 900);
    expect(u.grounded).toBe(true);
  });

  it('R desliga o jato sem ligar a vigia do fuzileiro', () => {
    const w = flatWorld();
    const u = takeOff(w);
    expect(u.role).toBe('rifle');
    run(w, 30, { jumpHeld: true });
    run(w, 1, { special: true });
    expect(w.flight?.glide).toBe(true);
    expect(u.guard).toBeNull();
    expect(banner(w, /JATO DESLIGADO/)).toBe(true);
    // planando nao pega outro item
    w.teams[0].inv.jetpack = 1;
    useItem(w, 'jetpack');
    expect(banner(w, /TERMINE/)).toBe(true);
  });

  it('com a mochila ligada no chao, nao gasta jato; desligar no chao encerra o voo', () => {
    const w = flatWorld();
    const u = me(w);
    w.flight = { uid: u.id, fuel: JETPACK.fuel, glide: false, thrust: false };
    run(w, 5);
    expect(u.grounded).toBe(true);
    expect(w.flight.fuel).toBe(JETPACK.fuel);
    run(w, 1, { special: true });
    expect(u.para).toBe(false);
    run(w, 1);
    expect(w.flight).toBeNull();
  });

  it('voando ate o tanque, entra nele', () => {
    const w = flatWorld();
    const u = takeOff(w);
    w.tanks = [
      {
        x: u.x + 40,
        y: GROUND - 1,
        vx: 0,
        vy: 0,
        hp: STRUCTURES.tank.hp,
        max: STRUCTURES.tank.hp,
        facing: 1,
        aim: 15,
        driver: -1,
        alive: true,
        grounded: true,
        state: 'ok',
        kind: 'tank',
        ammo: -1,
        owner: -1,
        fix: 0,
        moving: false,
        tread: 0,
        ant: 0,
        recoil: 0,
      },
    ];
    run(w, 12, { jumpHeld: true });
    run(w, 120, { right: true });
    expect(u.inTank).toBe(0);
    expect(w.flight).toBeNull();
  });

  it('a vez acaba voando: desce planando; morrer no ar cancela', () => {
    const w = flatWorld();
    const u = takeOff(w);
    run(w, 30, { jumpHeld: true });
    run(w, 1, { pass: true });
    run(w, 2);
    expect(w.flight?.glide).toBe(true);
    u.alive = false;
    run(w, 1);
    expect(w.flight).toBeNull();
  });
});

describe('pa', () => {
  function hole(w: World, x0: number, x1: number, y: number): number {
    let n = 0;
    for (let x = x0; x <= x1; x++) if (!w.terrain[y * WORLD_W + x]) n++;
    return n;
  }

  it('cava a frente um buraco do tamanho da granada e gasta uma cavada', () => {
    const w = flatWorld();
    const u = me(w);
    u.facing = 1;
    w.teams[0].inv.shovel = SHOVEL.charges;
    run(w, 1, { call: SHOVEL_CALL });
    expect(w.dig).not.toBeNull();
    expect(w.teams[0].inv.shovel).toBe(SHOVEL.charges - 1);
    // cavando o soldado fica parado
    const x0 = u.x;
    run(w, SHOVEL.frames - 2, { right: true, special: true });
    expect(u.x).toBe(x0);
    expect(hole(w, Math.round(x0), Math.round(x0 + 20), GROUND + 4)).toBe(0);
    run(w, 4);
    expect(w.dig).toBeNull();
    expect(banner(w, /BURACO ABERTO/)).toBe(true);
    const cx = Math.round(x0 + SHOVEL.ahead);
    // largura parecida com a da cratera da granada, a frente do soldado
    expect(hole(w, cx - SHOVEL.r - 3, cx + SHOVEL.r + 3, GROUND + 4)).toBeGreaterThanOrEqual(SHOVEL.r * 2 - 4);
    expect(w.terrain[(GROUND + 4) * WORLD_W + cx + SHOVEL.r + 8]).toBe(1);
  });

  it('nao cava aco, nem no ar, nem sem pa', () => {
    const w = flatWorld();
    const u = me(w);
    u.facing = 1;
    useItem(w, 'shovel');
    expect(banner(w, /SEM PÁ/)).toBe(true);
    for (let y = GROUND; y < GROUND + 30; y++) for (let x = 0; x < WORLD_W; x++) w.terrain[y * WORLD_W + x] = STEEL;
    w.teams[0].inv.shovel = 1;
    run(w, 1, { call: SHOVEL_CALL });
    run(w, SHOVEL.frames + 2);
    expect(w.terrain[(GROUND + 2) * WORLD_W + Math.round(u.x + SHOVEL.ahead)]).toBe(STEEL);
    w.teams[0].inv.shovel = 1;
    u.grounded = false;
    useItem(w, 'shovel');
    expect(banner(w, /NO CHÃO/)).toBe(true);
    expect(w.teams[0].inv.shovel).toBe(1);
  });

  it('cavador que morre cancela a cavada; dentro do tanque nao usa item', () => {
    const w = flatWorld();
    const u = me(w);
    w.teams[0].inv.shovel = 2;
    useItem(w, 'shovel');
    u.alive = false;
    run(w, 1);
    expect(w.dig).toBeNull();
    const t = flatWorld();
    const v = me(t);
    v.inTank = 0;
    t.teams[0].inv.shovel = 2;
    useItem(t, 'shovel');
    expect(banner(t, /AGORA NÃO/)).toBe(true);
  });
});
