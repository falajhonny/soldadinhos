/**
 * Balas e danos em coisas que nao sao soldados (tanque, lata, objetos de
 * cenario) e as bordas do dano: morto, escondido, piloto, combo sem funcao.
 */
import { describe, expect, it } from 'vitest';

import { WORLD_H, WORLD_W } from '../../src/data/constants';
import { STRUCTURES } from '../../src/data/maps';
import {
  effectiveness,
  explode,
  fireBullet,
  hasDoctrine,
  heal,
  hideHurt,
  hurt,
  ignite,
  killUnit,
  drown,
  propHurt,
  tankHurt,
} from '../../src/core/combat';
import { createWorld, makeUnit } from '../../src/core/levels';
import { muzzle, raycast } from '../../src/core/physics';
import { Rng } from '../../src/core/rng';
import type { Tank, World } from '../../src/core/types';

const GROUND = 150;

function flat(): World {
  const w = createWorld({
    map: 'quintal',
    mode: 'mata',
    weather: 'sol',
    kind: 'hot',
    difficulty: 1,
    squads: [['rifle'], ['rifle']],
    seed: 11,
  });
  w.terrain.fill(0);
  for (let y = GROUND; y < WORLD_H; y++) for (let x = 0; x < WORLD_W; x++) w.terrain[y * WORLD_W + x] = 1;
  w.ponds = [];
  w.water = WORLD_H + 10;
  w.structs = [];
  w.tanks = [];
  w.props = [];
  w.hide = null;
  w.teams[0].lastDocs = [];
  w.teams[1].lastDocs = [];
  const [a, b] = w.units;
  if (!a || !b) throw new Error('sem soldados');
  a.x = 40;
  b.x = 480;
  a.y = b.y = GROUND - 1;
  a.facing = 1;
  a.aim = 0;
  w.events.length = 0;
  return w;
}

function tank(x: number, over: Partial<Tank> = {}): Tank {
  return {
    x,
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
    ...over,
  };
}

function shooter(w: World): World['units'][number] {
  const u = w.units[0];
  if (!u) throw new Error('sem atirador');
  return u;
}

function shoot(w: World, sniper: boolean): void {
  fireBullet(w, shooter(w), 0, 300, 10, sniper, { team: 0, role: 'rifle', uid: 0 }, raycast, muzzle, false);
}

function banners(w: World): string[] {
  return w.events.flatMap((e) => (e.kind === 'banner' ? [e.text] : []));
}

describe('bala em coisas', () => {
  it('no tanque tira vida (atirador tira mais)', () => {
    const w = flat();
    const t = tank(100);
    w.tanks = [t];
    shoot(w, false);
    expect(t.hp).toBe(STRUCTURES.tank.hp - 2);
    shoot(w, true);
    expect(t.hp).toBe(STRUCTURES.tank.hp - 10);
  });

  it('na lata amassa ate destruir e solta quem estava dentro', () => {
    const w = flat();
    const occ = w.units[1];
    if (!occ) throw new Error('sem ocupante');
    w.hide = { x: 100, y: GROUND - 1, hp: 14, alive: true, occ: occ.id, turns: 0, lock: 0 };
    occ.hidden = true;
    shoot(w, false);
    expect(w.hide.hp).toBe(10);
    shoot(w, true);
    expect(w.hide.alive).toBe(false);
    expect(occ.hidden).toBe(false);
    expect(banners(w)).toContain('A LATA FOI DESTRUÍDA!');
    // lata vazia e destruida: mais dano nao faz nada
    hideHurt(w, 5);
    expect(w.hide.hp).toBe(0);
  });

  it('no objeto de cenario derruba balde e bloco', () => {
    const w = flat();
    w.props = [{ type: 'bucket', x: 100, y: GROUND - 1, w: 8, h: 10, hp: 25, vx: 0, vy: 0, alive: true }];
    w.cosmetic = true;
    shoot(w, false);
    expect(w.props[0]?.hp).toBe(17);
    shoot(w, true);
    expect(w.props[0]?.alive).toBe(false);
    // bloco destruido por explosao vira confete azul; ja destruido, ignora
    w.props.push({ type: 'block', x: 300, y: GROUND - 1, w: 8, h: 8, hp: 1, vx: 0, vy: 0, alive: true });
    propHurt(w, 1, 5, 1, -1);
    expect(w.props[1]?.alive).toBe(false);
    propHurt(w, 1, 5, 1, -1);
    expect(w.props[1]?.hp).toBe(-4);
  });
});

describe('tanque destruido', () => {
  it('derruba o piloto, que leva dano, e explode depois', () => {
    const w = flat();
    const dr = shooter(w);
    const t = tank(200, { hp: 5, driver: dr.id });
    dr.inTank = 0;
    w.tanks = [t];
    tankHurt(w, 0, 10);
    expect(t.alive).toBe(false);
    expect(dr.inTank).toBe(-1);
    expect(dr.hp).toBeLessThan(dr.max);
    expect(w.delayed.some((d) => d.boom === 'tankboom')).toBe(true);
    expect(banners(w)).toContain('TANQUE DESTRUÍDO!');
    // destruido nao leva mais dano
    tankHurt(w, 0, 10);
    expect(t.hp).toBe(0);
  });

  it('vazio tambem explode', () => {
    const w = flat();
    w.tanks = [tank(200, { hp: 1 })];
    tankHurt(w, 0, 3);
    expect(w.tanks[0]?.alive).toBe(false);
  });
});

describe('bordas do dano', () => {
  it('morto ou escondido nao leva dano; morto nao cura', () => {
    const w = flat();
    const u = shooter(w);
    u.hidden = true;
    expect(hurt(w, u, 10)).toBe(0);
    u.hidden = false;
    u.alive = false;
    expect(hurt(w, u, 10)).toBe(0);
    expect(heal(w, u, 10)).toBe(0);
    killUnit(w, u);
    expect(u.alive).toBe(false);
  });

  it('quem morre dentro da lata ou do tanque sai deles', () => {
    const w = flat();
    const [a, b] = w.units;
    if (!a || !b) throw new Error('sem soldados');
    w.hide = { x: a.x, y: a.y, hp: 30, alive: true, occ: a.id, turns: 0, lock: 0 };
    a.hidden = true;
    killUnit(w, a);
    expect(w.hide.occ).toBe(-1);
    w.tanks = [tank(b.x, { driver: b.id })];
    b.inTank = 0;
    killUnit(w, b);
    expect(b.inTank).toBe(-1);
    expect(w.tanks[0]?.driver).toBe(-1);
  });

  it('afogado nao afoga de novo', () => {
    const w = flat();
    const u = shooter(w);
    drown(w, u);
    const n = w.events.length;
    drown(w, u);
    expect(w.events.length).toBe(n);
  });

  it('combo e efetividade com fonte sem funcao', () => {
    const w = flat();
    const [a, b] = w.units;
    if (!a || !b) throw new Error('sem soldados');
    b.lastHit = { team: 0, role: 'tank', turnN: w.turnN };
    hurt(w, b, 5, { team: 0 });
    expect(banners(w)).toContain('COMBO! TANQUE + ?');
    expect(b.lastHit?.role).toBe('?');
    b.lastHit = { team: 0, role: 'xis', turnN: w.turnN };
    hurt(w, b, 5, { team: 0, role: 'rifle' });
    expect(banners(w).some((t) => t.startsWith('COMBO! ? +'))).toBe(true);

    // veiculo atingido por arma que nao muda a efetividade
    const launcher = makeUnit(w.units.length, 1, 'launcher', 300, GROUND - 1);
    expect(effectiveness(launcher, { kind: 'boom', role: 'grenade' })).toEqual({ mul: 1, banner: null });
    expect(hasDoctrine(w, undefined, 'trinch')).toBe(false);
  });

  it('explosao dourada e fogo com teto', () => {
    const w = flat();
    const b = w.units[1];
    if (!b) throw new Error('sem alvo');
    const hp0 = b.hp;
    explode(w, b.x, b.y - 4, 'grenade', { team: 0, role: 'grenade', gold: true });
    expect(b.hp).toBeLessThan(hp0);

    const rng = new Rng(1);
    for (let i = 0; i < 200; i++) ignite(w, (i % 100) * 5, i < 100 ? 10 : 60, 0, rng);
    expect(w.fires.length).toBe(161);
  });
});
