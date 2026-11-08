/**
 * Telas novas: banheira, jardim na chuva, trenzinho, festa, escrivaninha,
 * sotao escuro, casa na arvore e garagem. Cada uma com o seu objeto vivo e o
 * seu chao especial.
 */
import { describe, expect, it } from 'vitest';

import { createWorld } from '../../src/core/levels';
import { colorFor } from '../../src/core/colors';
import { explode } from '../../src/core/combat';
import { floatDuck, floorMat, gadgetsBoom, gadgetsTurnStart, makeGadget, muddy, slipAfterStep, stepGadgets, stepSlide, stuck } from '../../src/core/gadgets';
import { bodyHits, makeProj } from '../../src/core/physics';
import { Rng } from '../../src/core/rng';
import { carveMat, matAt, solid, surfaceAt } from '../../src/core/terrain';
import { activeUnit, startTurn } from '../../src/core/turns';
import { step } from '../../src/core/world';
import { emptyInput, type FrameInput, type Gadget, type MatchConfig, type Unit, type World } from '../../src/core/types';
import { BALLOON, BATH, CANDLE, HOSE, JACK, MAGNET, NEST, STAPLER, TRAIN } from '../../src/data/gadgets';
import { DESK, MAPS, SKIRMISH_MAPS, TRACK, type MapId } from '../../src/data/maps';
import { AIR, CAKE, CLOTH, MATERIALS, MUD, OIL, RUBBER, SOAP, WEB, type Material, type Theme } from '../../src/data/materials';
import { WORLD_H, WORLD_W } from '../../src/data/constants';

const NEW_MAPS: MapId[] = ['banheira', 'jardim', 'trem', 'festa', 'escrivaninha', 'sotao', 'arvore', 'garagem'];

function world(map: MapId, extra: Partial<MatchConfig> = {}): World {
  const w = createWorld({
    map,
    mode: 'mata',
    weather: 'sol',
    kind: 'hot',
    difficulty: 1,
    squads: [
      ['rifle', 'grenade', 'bazooka', 'radio'],
      ['rifle', 'grenade', 'bazooka', 'radio'],
    ],
    seed: 9,
    ...extra,
  });
  w.events.length = 0;
  return w;
}

function gadget(w: World, kind: Gadget['kind'], i = 0): Gadget {
  const g = w.gadgets.filter((k) => k.kind === kind)[i];
  if (!g) throw new Error(`sem ${kind}`);
  return g;
}

function unit(w: World, i: number): Unit {
  const u = w.units[i];
  if (!u) throw new Error('sem soldado');
  return u;
}

/** Poe o soldado de pe no chao em x. */
function place(w: World, u: Unit, x: number, y?: number): void {
  u.x = x;
  u.y = (y ?? surfaceAt(w.terrain, x)) - 1;
  u.vx = 0;
  u.vy = 0;
  u.grounded = true;
  u.para = false;
}

function banner(w: World, re: RegExp): boolean {
  return w.events.some((e) => e.kind === 'banner' && re.test(e.text));
}

function frames(w: World, n: number, inp: Partial<FrameInput> = {}): void {
  for (let i = 0; i < n; i++) {
    w.timer = 9999;
    step(w, { ...emptyInput(), ...inp });
  }
}

/** Entra na mira com o soldado escolhido ativo. */
function aimWith(w: World, u: Unit): void {
  startTurn(w);
  w.cur = u.team;
  w.active[u.team] = u.id;
  w.phase = 'aim';
  w.fuel = 999;
  w.events.length = 0;
}

describe('telas novas: montagem', () => {
  it('as 8 telas entram na batalha rapida com descricao', () => {
    for (const id of NEW_MAPS) {
      expect(SKIRMISH_MAPS).toContain(id);
      expect(MAPS[id].desc?.length).toBeGreaterThan(20);
    }
  });

  it('ninguem nasce dentro da parede e os objetos do mapa aparecem', () => {
    for (const id of NEW_MAPS) {
      const w = world(id);
      for (const u of w.units) expect(bodyHits(w, u.x, u.y - 1, u.hw, u.hh - 2), `${id} ${u.id}`).toBe(false);
      expect(w.gadgets.length).toBe(MAPS[id].gadgets?.length ?? 0);
    }
  });

  it('clima fixo do mapa e sem chuva dentro de casa', () => {
    expect(world('jardim').weather).toBe('chuva');
    expect(world('sotao').weather).toBe('noite');
    expect(world('arvore', { weather: 'aleatorio' }).weather).toBe('vendaval');
    expect(world('banheira', { weather: 'chuva' }).weather).toBe('sol');
    expect(world('festa', { weather: 'chuva' }).weather).toBe('sol');
  });

  it('cada tema e material tem cor', () => {
    const themes: Theme[] = ['yard', 'sand', 'kitchen', 'bedroom', 'bath', 'garden', 'train', 'party', 'desk', 'attic', 'tree', 'garage'];
    const mats = Object.keys(MATERIALS).map(Number) as Material[];
    for (const th of themes) {
      for (const m of mats) {
        for (const [x, y] of [
          [3, 7],
          [24, 70],
          [40, 200],
          [16, 8],
          [11, 9],
          [77, 150],
          [0, 0],
        ] as const) {
          const c = colorFor(th, m, x, y);
          expect(c.every((v) => Number.isFinite(v))).toBe(true);
        }
      }
    }
  });
});

describe('banheira', () => {
  it('ralo fechado: a torneira enche a cada vez; aberto, esvazia; com limites', () => {
    const w = world('banheira');
    const pond = w.ponds[0];
    if (!pond) throw new Error('sem agua');
    const drain = gadget(w, 'drain');
    const rng = new Rng(1);
    const l0 = pond.level;
    gadgetsTurnStart(w, rng);
    expect(pond.level).toBe(l0 - BATH.fill);
    expect(banner(w, /TORNEIRA/)).toBe(true);
    for (let i = 0; i < 30; i++) gadgetsTurnStart(w, rng);
    expect(pond.level).toBe(BATH.high);
    // a explosao arranca a tampa do ralo
    gadgetsBoom(w, drain.x, drain.y, 10);
    expect(drain.on).toBe(true);
    expect(banner(w, /RALO ARRANCADA/)).toBe(true);
    gadgetsTurnStart(w, rng);
    expect(pond.level).toBe(BATH.high + BATH.drain);
    for (let i = 0; i < 30; i++) gadgetsTurnStart(w, rng);
    expect(pond.level).toBe(BATH.low);
    w.events.length = 0;
    gadgetsTurnStart(w, rng);
    expect(banner(w, /RALO|TORNEIRA/)).toBe(false);
    gadgetsBoom(w, drain.x, drain.y, 10);
    expect(drain.on).toBe(false);
    expect(banner(w, /TAMPADO/)).toBe(true);
  });

  it('o pato boia na linha da agua, vai com o vento e leva quem esta em cima', () => {
    const w = world('banheira');
    const duck = gadget(w, 'duck');
    const top = Math.round(duck.y - BATH.duckH + 2);
    expect(matAt(w.terrain, duck.x, top)).toBe(RUBBER);
    const u = unit(w, 0);
    place(w, u, duck.x, top);
    w.wind = 2;
    const x0 = duck.x;
    floatDuck(w, duck, 140, Math.round(w.wind * BATH.duckDrift));
    expect(duck.x).toBe(x0 + 2 * BATH.duckDrift);
    expect(u.x).toBe(x0 + 2 * BATH.duckDrift);
    expect(u.y).toBe(Math.round(140 - BATH.duckH + 2) - 1);
    expect(matAt(w.terrain, duck.x, 140 - BATH.duckH + 2)).toBe(RUBBER);
    // nao passa da parede da banheira
    floatDuck(w, duck, 140, 500);
    const pond = w.ponds[0];
    if (!pond) throw new Error('sem agua');
    expect(duck.x).toBeLessThanOrEqual(pond.x1 - BATH.duckW / 2 - 2);
    // pato fora da banheira fica parado
    const lost = makeGadget('duck', 20, 100);
    floatDuck(w, lost, 100, 30);
    expect(lost.x).toBe(20);
  });

  it('banheira sem agua nao mexe em nada', () => {
    const w = world('banheira');
    w.ponds.length = 0;
    const rng = new Rng(1);
    gadgetsTurnStart(w, rng);
    expect(banner(w, /TORNEIRA|RALO/)).toBe(false);
  });

  it('sabonete escorrega: depois do passo o soldado desliza sozinho', () => {
    const w = world('banheira');
    const u = unit(w, 2);
    expect(floorMat(w, u)).toBe(SOAP);
    aimWith(w, u);
    const x0 = u.x;
    frames(w, 1, { right: true });
    expect(u.slide).toBeGreaterThan(0);
    frames(w, 30);
    expect(u.x).toBeGreaterThan(x0 + 6);
  });
});

describe('jardim na chuva', () => {
  it('na lama o soldado anda devagar e gasta mais', () => {
    const w = world('jardim');
    const u = unit(w, 1);
    place(w, u, 140);
    expect(muddy(w, u)).toBe(true);
    aimWith(w, u);
    const f0 = w.fuel;
    const x0 = u.x;
    frames(w, 10, { right: true });
    const mudDx = u.x - x0;
    const mudFuel = f0 - w.fuel;
    const v = unit(w, 0);
    place(w, v, 60);
    expect(muddy(w, v)).toBe(false);
    aimWith(w, v);
    const g0 = w.fuel;
    const y0 = v.x;
    frames(w, 10, { right: true });
    expect(mudDx).toBeLessThan(v.x - y0);
    expect(mudFuel).toBeGreaterThan(g0 - w.fuel);
  });

  it('a granada nao quica na lama', () => {
    const w = world('jardim');
    const u = unit(w, 1);
    const x = 150;
    const top = surfaceAt(w.terrain, x);
    expect(matAt(w.terrain, x, top)).toBe(MUD);
    const p = makeProj(w, { ...u, x, y: top - 30 }, 'grenade', 1, -89, 0.2);
    p.vx = 0;
    p.vy = 3;
    w.projs.push(p);
    w.phase = 'fire';
    let maxUp = 0;
    for (let i = 0; i < 40 && w.projs.includes(p); i++) {
      step(w, emptyInput());
      maxUp = Math.min(maxUp, p.vy);
    }
    expect(maxUp).toBeGreaterThan(-0.3);
  });

  it('a mangueira atingida espirra, empurra para a frente e apaga o fogo', () => {
    const w = world('jardim');
    const hose = gadget(w, 'hose');
    const u = unit(w, 1);
    place(w, u, hose.x + 30);
    u.burn = 2;
    const behind = unit(w, 0);
    place(w, behind, hose.x - 30);
    const bx = behind.x;
    gadgetsBoom(w, hose.x, hose.y, 8);
    expect(hose.on).toBe(true);
    expect(banner(w, /MANGUEIRA/)).toBe(true);
    const x0 = u.x;
    w.phase = 'aim';
    for (let i = 0; i < HOSE.frames + 5; i++) stepGadgets(w);
    expect(u.x).toBeGreaterThan(x0 + 10);
    expect(u.burn).toBe(0);
    expect(behind.x).toBe(bx);
    expect(hose.on).toBe(false);
  });
});

describe('trenzinho eletrico', () => {
  it('nas duas primeiras vezes nao passa trem; depois ele vem e atropela quem esta no trilho', () => {
    const w = world('trem');
    const train = gadget(w, 'train');
    startTurn(w);
    expect(train.on).toBe(false);
    w.turnN = 3;
    startTurn(w);
    expect(train.on).toBe(true);
    expect(train.dir).toBe(1);
    expect(banner(w, /PIUÍ/)).toBe(true);
    const onTrack = unit(w, 3);
    place(w, onTrack, 180);
    const safe = unit(w, 0);
    const hp0 = onTrack.hp;
    const safeHp = safe.hp;
    w.phase = 'aim';
    for (let i = 0; i < 400 && train.on; i++) stepGadgets(w);
    expect(onTrack.hp).toBeLessThan(hp0);
    expect(train.hit).toContain(onTrack.id);
    expect(safe.hp).toBe(safeHp);
    expect(train.on).toBe(false);
    // a proxima passagem vem do outro lado
    w.turnN = 4;
    startTurn(w);
    expect(train.dir).toBe(-1);
    expect(train.x).toBeGreaterThan(WORLD_W);
  });

  it('a chave atingida desvia o trem antes de chegar no outro lado', () => {
    const w = world('trem');
    const train = gadget(w, 'train');
    const sw = gadget(w, 'switch');
    gadgetsBoom(w, sw.x, sw.y, 8);
    expect(sw.on).toBe(true);
    expect(banner(w, /DESVIO LIGADO/)).toBe(true);
    const far = unit(w, 7);
    place(w, far, 420);
    const hp0 = far.hp;
    w.turnN = 3;
    gadgetsTurnStart(w, new Rng(2));
    for (let i = 0; i < 400 && train.on; i++) stepGadgets(w);
    expect(banner(w, /DESVIADO/)).toBe(true);
    expect(far.hp).toBe(hp0);
    gadgetsBoom(w, sw.x, sw.y, 8);
    expect(sw.on).toBe(false);
    expect(banner(w, /CAMINHO LIVRE/)).toBe(true);
    // trem ja andando nao recomeca
    train.on = true;
    const x = train.x;
    gadgetsTurnStart(w, new Rng(2));
    expect(train.x).toBe(x);
  });

  it('o trilho fica na altura do tapete', () => {
    const w = world('trem');
    expect(gadget(w, 'train').ty).toBe(TRACK.y - 1);
    expect(solid(w.terrain, 256, TRACK.y - 10)).toBe(false);
    expect(TRAIN.dmg).toBeGreaterThan(0);
  });
});

describe('festa de aniversario', () => {
  it('a vela queima quem encosta na chama; a explosao apaga', () => {
    const w = world('festa');
    const c = gadget(w, 'candle');
    const u = unit(w, 0);
    u.x = c.x;
    u.y = c.y - CANDLE.h + 4;
    stepGadgets(w);
    expect(u.burn).toBe(CANDLE.burn);
    expect(banner(w, /VELA/)).toBe(true);
    gadgetsBoom(w, c.x, c.y - CANDLE.h, 6);
    expect(c.on).toBe(false);
    u.burn = 0;
    stepGadgets(w);
    expect(u.burn).toBe(0);
  });

  it('o balao leva o soldado para o alto e estoura; ele desce de paraquedas', () => {
    const w = world('festa');
    const b = gadget(w, 'balloon');
    const u = unit(w, 3);
    place(w, u, b.x);
    stepGadgets(w);
    expect(b.on).toBe(true);
    expect(b.uid).toBe(u.id);
    const y0 = u.y;
    w.phase = 'aim';
    frames(w, 60);
    expect(u.y).toBeLessThan(y0 - 15);
    frames(w, BALLOON.frames);
    expect(b.used).toBe(true);
    expect(u.para).toBe(true);
    expect(banner(w, /ESTOUROU/)).toBe(true);
  });

  it('atirar no balao parado ou carregando estoura', () => {
    const w = world('festa');
    const b = gadget(w, 'balloon', 1);
    gadgetsBoom(w, b.x, b.y - BALLOON.height, 4);
    expect(b.used).toBe(true);
    const a = gadget(w, 'balloon');
    const u = unit(w, 3);
    place(w, u, a.x);
    stepGadgets(w);
    stepGadgets(w);
    gadgetsBoom(w, a.px, a.py, 4);
    expect(a.used).toBe(true);
    expect(u.para).toBe(true);
    // estourado nao pega mais ninguem
    stepGadgets(w);
    expect(a.on).toBe(false);
  });

  it('quem morre segurando o balao solta o balao', () => {
    const w = world('festa');
    const b = gadget(w, 'balloon');
    const u = unit(w, 3);
    place(w, u, b.x);
    stepGadgets(w);
    u.alive = false;
    stepGadgets(w);
    expect(b.used).toBe(true);
  });

  it('o bolo e macio: a explosao abre mais bolo que a cratera normal', () => {
    const w = world('festa');
    const count = (): number => {
      let n = 0;
      for (let i = 0; i < w.terrain.length; i++) if (w.terrain[i] === CAKE) n++;
      return n;
    };
    const n0 = count();
    explode(w, 256, 140, 'grenade', {});
    const big = n0 - count();
    const v = world('festa');
    let m0 = 0;
    for (let i = 0; i < v.terrain.length; i++) if (v.terrain[i] === CAKE) m0++;
    v.theme = 'yard';
    explode(v, 256, 140, 'grenade', {});
    let m1 = 0;
    for (let i = 0; i < v.terrain.length; i++) if (v.terrain[i] === CAKE) m1++;
    expect(big).toBeGreaterThan(m0 - m1);
  });

  it('os presentes ja estao no chao com mochila a jato', () => {
    const w = world('festa');
    const gifts = w.crates.filter((c) => c.gift);
    expect(gifts).toHaveLength(2);
    expect(gifts.every((c) => c.type === 'jetpack' && !c.para)).toBe(true);
  });
});

describe('escrivaninha', () => {
  it('a cola gruda: nao anda nem pula', () => {
    const w = world('escrivaninha');
    const u = unit(w, 3);
    place(w, u, 158, DESK.floor);
    expect(stuck(w, u)).toBe(true);
    aimWith(w, u);
    const x0 = u.x;
    for (let i = 0; i < 81; i++) {
      w.timer = 9999;
      step(w, { ...emptyInput(), right: true, jump: i === 5 });
    }
    expect(u.x).toBe(x0);
    expect(u.grounded).toBe(true);
    expect(banner(w, /GRUDOU/)).toBe(true);
  });

  it('o grampeador atingido dispara para a frente, nao para tras', () => {
    const w = world('escrivaninha');
    const s = gadget(w, 'stapler');
    const front = unit(w, 3);
    place(w, front, s.x + 40);
    const back = unit(w, 2);
    place(w, back, s.x - 30, s.y + 1);
    const f0 = front.hp;
    const b0 = back.hp;
    gadgetsBoom(w, s.x, s.y, 8);
    expect(front.hp).toBeLessThan(f0);
    expect(back.hp).toBe(b0);
    expect(banner(w, /GRAMPEADOR/)).toBe(true);
    // recarregando: outra explosao logo em seguida nao dispara
    const f1 = front.hp;
    gadgetsBoom(w, s.x, s.y, 8);
    expect(front.hp).toBe(f1);
    for (let i = 0; i < 31; i++) stepGadgets(w);
    gadgetsBoom(w, s.x, s.y, 8);
    expect(front.hp).toBeLessThan(f1);
    expect(STAPLER.reach).toBeGreaterThan(40);
  });
});

describe('sotao escuro', () => {
  it('a teia gruda quem encosta, mas nao segura o corpo nem conta como chao', () => {
    const w = world('sotao');
    let wx = -1;
    let wy = -1;
    for (let x = 150; x < 190 && wx < 0; x++) {
      for (let y = 140; y < 165; y++) {
        if (matAt(w.terrain, x, y) === WEB) {
          wx = x;
          wy = y;
          break;
        }
      }
    }
    expect(wx).toBeGreaterThan(0);
    expect(solid(w.terrain, wx, wy)).toBe(false);
    expect(surfaceAt(w.terrain, wx)).toBeGreaterThan(wy);
    const u = unit(w, 0);
    place(w, u, wx, wy + 8);
    u.y = wy + 4;
    expect(stuck(w, u)).toBe(true);
    // fora da teia, solto
    place(w, u, 30);
    expect(stuck(w, u)).toBe(false);
    // dentro do tanque ninguem gruda
    u.inTank = 0;
    expect(stuck(w, u)).toBe(false);
  });

  it('a caixa-surpresa pula quando alguem chega perto, empurra e machuca', () => {
    const w = world('sotao');
    const j = gadget(w, 'jack');
    const u = unit(w, 0);
    place(w, u, j.x - JACK.trigger + 2);
    const hp0 = u.hp;
    w.phase = 'intro';
    stepGadgets(w);
    expect(j.used).toBe(false);
    w.phase = 'aim';
    stepGadgets(w);
    expect(j.used).toBe(true);
    expect(u.hp).toBeLessThan(hp0);
    expect(u.vx).toBeLessThan(0);
    expect(banner(w, /CAIXA-SURPRESA/)).toBe(true);
    for (let i = 0; i < 60; i++) stepGadgets(w);
    expect(j.t).toBe(0);
  });

  it('a explosao abre a caixa-surpresa e quebra a lanterna', () => {
    const w = world('sotao');
    const j = gadget(w, 'jack', 1);
    gadgetsBoom(w, j.x, j.y - 6, 6);
    expect(j.used).toBe(true);
    const l = gadget(w, 'lamp');
    gadgetsBoom(w, l.x, l.y - 8, 6);
    expect(l.used).toBe(true);
    expect(banner(w, /LANTERNA/)).toBe(true);
  });
});

describe('casa na arvore', () => {
  it('o passaro leva quem chegou perto do ninho e solta de paraquedas', () => {
    const w = world('arvore');
    const nest = gadget(w, 'nest');
    const u = unit(w, 0);
    u.x = nest.x - 10;
    u.y = nest.y + 10;
    u.grounded = true;
    gadgetsTurnStart(w, new Rng(4));
    expect(nest.on).toBe(true);
    expect(nest.uid).toBe(u.id);
    expect(banner(w, /PÁSSARO PEGOU/)).toBe(true);
    for (let i = 0; i < NEST.frames + 2 && nest.on; i++) stepGadgets(w);
    expect(nest.on).toBe(false);
    expect(u.para).toBe(true);
    expect(banner(w, /SOLTOU/)).toBe(true);
    // ninguem perto: o passaro fica
    gadgetsTurnStart(w, new Rng(4));
    expect(nest.on).toBe(false);
  });

  it('espantar o passaro carregando solta o soldado e esvazia o ninho', () => {
    const w = world('arvore');
    const nest = gadget(w, 'nest');
    const u = unit(w, 0);
    u.x = nest.x - 10;
    u.y = nest.y + 10;
    gadgetsTurnStart(w, new Rng(4));
    for (let i = 0; i < 40; i++) stepGadgets(w);
    gadgetsBoom(w, nest.px, nest.py, 4);
    expect(nest.used).toBe(true);
    expect(u.para).toBe(true);
    expect(banner(w, /ESPANTADO/)).toBe(true);
    // ninho vazio nao pega mais
    u.x = nest.x;
    u.y = nest.y;
    gadgetsTurnStart(w, new Rng(4));
    expect(nest.on).toBe(false);
  });

  it('se o carregado morre no caminho, o passaro larga', () => {
    const w = world('arvore');
    const nest = gadget(w, 'nest');
    const u = unit(w, 0);
    u.x = nest.x - 10;
    u.y = nest.y + 10;
    gadgetsTurnStart(w, new Rng(4));
    u.alive = false;
    stepGadgets(w);
    expect(nest.on).toBe(false);
    expect(nest.px).toBe(nest.x);
  });
});

describe('garagem do pai', () => {
  it('o ima puxa a granada no ar', () => {
    const w = world('garagem');
    const m = gadget(w, 'magnet');
    const u = unit(w, 0);
    const p = makeProj(w, { ...u, x: m.x - 60, y: m.y + 60 }, 'grenade', 1, 0, 0);
    p.vx = 0;
    p.vy = 0;
    w.projs.push(p);
    const far = makeProj(w, { ...u, x: 20, y: 30 }, 'grenade', 1, 0, 0);
    far.vx = 0;
    far.vy = 0;
    w.projs.push(far);
    stepGadgets(w);
    expect(p.vx).toBeGreaterThan(0);
    expect(p.vy).toBeLessThan(0);
    expect(far.vx).toBe(0);
  });

  it('no comeco da vez o ima puxa o tanque e os capacetes perto; atingido, desliga', () => {
    const w = world('garagem');
    const m = gadget(w, 'magnet');
    const t = w.tanks[0];
    if (!t) throw new Error('sem tanque');
    const tx = t.x;
    const u = unit(w, 3);
    place(w, u, m.x + 40);
    const ux = u.x;
    gadgetsTurnStart(w, new Rng(1));
    expect(t.x).toBeGreaterThan(tx);
    expect(u.x).toBeLessThan(ux);
    expect(banner(w, /ÍMÃ PUXOU/)).toBe(true);
    gadgetsBoom(w, m.x, m.y, 10);
    expect(m.on).toBe(false);
    expect(banner(w, /DESLIGADO/)).toBe(true);
    const t2 = t.x;
    gadgetsTurnStart(w, new Rng(1));
    expect(t.x).toBe(t2);
    // desligado nao puxa granada
    const p = makeProj(w, { ...u, x: m.x - 30, y: m.y + 30 }, 'grenade', 1, 0, 0);
    p.vx = 0;
    w.projs.push(p);
    stepGadgets(w);
    expect(p.vx).toBe(0);
  });

  it('o oleo escorrega e o deslize para fora do oleo ou na parede', () => {
    const w = world('garagem');
    const u = unit(w, 3);
    place(w, u, 190);
    expect(floorMat(w, u)).toBe(OIL);
    slipAfterStep(w, u, 1);
    expect(u.slide).toBeGreaterThan(0);
    const x0 = u.x;
    for (let i = 0; i < 40; i++) stepSlide(w, u);
    expect(u.x).toBeGreaterThan(x0);
    expect(u.slide).toBe(0);
    // fora do oleo nao desliza
    place(w, u, 60, 150);
    slipAfterStep(w, u, 1);
    expect(u.slide ?? 0).toBe(0);
    u.slide = 5;
    stepSlide(w, u);
    expect(u.slide).toBe(0);
    // parede no caminho
    place(w, u, 226);
    u.slide = -30;
    w.terrain.fill(CLOTH, (Math.floor(u.y) - 12) * WORLD_W, (Math.floor(u.y) + 1) * WORLD_W);
    for (let x = 0; x < WORLD_W; x++) for (let y = Math.floor(u.y) - 12; y <= u.y; y++) if (Math.abs(x - u.x) <= 2) w.terrain[y * WORLD_W + x] = AIR;
    stepSlide(w, u);
    expect(u.slide).toBe(0);
  });

  it('carveMat so tira o material pedido', () => {
    const w = world('garagem');
    expect(carveMat(w, 200, 177, 6, OIL)).toBeGreaterThan(0);
    expect(carveMat(w, 200, 177, 6, OIL)).toBe(0);
    expect(carveMat(w, -50, -50, 3, OIL)).toBe(0);
    expect(MAGNET.reach).toBeGreaterThan(0);
    expect(WORLD_H).toBe(224);
  });
});

describe('objetos: casos de borda', () => {
  it('objetos que nao reagem a explosao ficam como estao', () => {
    const w = world('trem');
    const cell = makeGadget('cell', 100, 100);
    const duck = makeGadget('duck', 120, 100);
    w.gadgets.push(cell, duck);
    gadgetsBoom(w, 100, 100, 30);
    expect(cell.used).toBe(false);
    stepGadgets(w);
    duck.t = 3;
    stepGadgets(w);
    expect(duck.t).toBe(2);
  });

  it('a vela apagada nao queima e o soldado longe da chama nao queima', () => {
    const w = world('festa');
    const c = gadget(w, 'candle');
    const u = unit(w, 0);
    u.x = c.x + 30;
    u.y = c.y;
    stepGadgets(w);
    expect(u.burn).toBe(0);
    u.x = c.x;
    u.y = c.y - CANDLE.h - 30;
    stepGadgets(w);
    expect(u.burn).toBe(0);
  });

  it('sem nada perto, a caixa-surpresa e o ima nao fazem nada', () => {
    const w = world('sotao');
    w.phase = 'aim';
    for (const u of w.units) u.x = 20;
    stepGadgets(w);
    expect(gadget(w, 'jack').used).toBe(false);
    const g = world('garagem');
    g.tanks.length = 0;
    for (const u of g.units) place(g, u, 20);
    gadgetsTurnStart(g, new Rng(1));
    expect(banner(g, /ÍMÃ/)).toBe(false);
    expect(activeUnit(g)).toBeTruthy();
  });
});
