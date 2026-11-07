import { describe, expect, it } from 'vitest';

import { BOOMS } from '../../src/data/booms';
import { BLAST_RADIUS_MUL, COMBO_MUL, GOLD_MUL, MARKED_MUL } from '../../src/data/constants';
import { DOCTRINE_VALUES, doctrinesFor } from '../../src/data/doctrines';
import { createWorld, makeUnit } from '../../src/core/levels';
import {
  doctrineMul,
  effectiveness,
  explode,
  heal,
  hurt,
  isMarked,
  teamDoctrines,
} from '../../src/core/combat';
import { groundAt } from '../../src/core/terrain';
import type { MatchConfig, World } from '../../src/core/types';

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
  seed: 7,
};

function world(): World {
  const w = createWorld(CFG);
  // doutrinas neutras: estes testes medem dano, nao combinacao
  w.teams[0].lastDocs = [];
  w.teams[1].lastDocs = [];
  return w;
}

describe('dano', () => {
  it('o dano cru vira perda de vida', () => {
    const w = world();
    const u = w.units[4];
    expect(u).toBeDefined();
    if (!u) return;
    const before = u.hp;
    const dealt = hurt(w, u, 30, { team: 0, role: 'rifle', uid: 0, kind: 'bullet' });
    expect(dealt).toBe(30);
    expect(u.hp).toBe(before - 30);
  });

  it('a municao dourada multiplica por 1,5', () => {
    const w = world();
    const u = w.units[4];
    if (!u) return;
    const dealt = hurt(w, u, 20, { team: 0, role: 'rifle', uid: 0, kind: 'bullet', gold: true });
    expect(dealt).toBe(Math.round(20 * GOLD_MUL));
  });

  it('um alvo marcado leva 50% mais dano', () => {
    const w = world();
    const u = w.units[4];
    if (!u) return;
    u.markTeam = 0;
    u.markTurn = w.turnN;
    expect(isMarked(w, u, 0)).toBe(true);
    const dealt = hurt(w, u, 20, { team: 0, role: 'rifle', uid: 0, kind: 'bullet' });
    expect(dealt).toBe(Math.round(20 * MARKED_MUL));
  });

  it('a marcacao expira depois de 2 turnos, e 4 com Reconhecimento', () => {
    const w = world();
    const u = w.units[4];
    if (!u) return;
    u.markTeam = 0;
    u.markTurn = 1;
    w.turnN = 3;
    expect(isMarked(w, u, 0)).toBe(true);
    w.turnN = 4;
    expect(isMarked(w, u, 0)).toBe(false);
    w.teams[0].lastDocs = ['recon'];
    // isMarked recalcula as doutrinas pelo esquadrao vivo, entao montamos um
    w.units.length = 0;
    w.units.push(makeUnit(0, 0, 'radio', 30, 100));
    w.units.push(makeUnit(1, 0, 'sniper', 40, 100));
    const foe = makeUnit(2, 1, 'rifle', 400, 100);
    foe.markTeam = 0;
    foe.markTurn = 1;
    w.units.push(foe);
    expect(teamDoctrines(w, 0)).toContain('recon');
    w.turnN = 5;
    expect(isMarked(w, foe, 0)).toBe(true);
    w.turnN = 6;
    expect(isMarked(w, foe, 0)).toBe(false);
  });

  it('o combo soma 25% quando a funcao e diferente da anterior', () => {
    const w = world();
    const u = w.units[4];
    if (!u) return;
    u.lastHit = { team: 0, role: 'grenade', turnN: w.turnN };
    const dealt = hurt(w, u, 20, { team: 0, role: 'rifle', uid: 0, kind: 'bullet' });
    expect(dealt).toBe(Math.round(20 * COMBO_MUL));
  });

  it('a mesma funcao duas vezes nao faz combo', () => {
    const w = world();
    const u = w.units[4];
    if (!u) return;
    u.lastHit = { team: 0, role: 'rifle', turnN: w.turnN };
    const dealt = hurt(w, u, 20, { team: 0, role: 'rifle', uid: 0, kind: 'bullet' });
    expect(dealt).toBe(20);
  });

  it('quem esta dentro do tanque nao leva dano direto', () => {
    const w = world();
    const u = w.units[4];
    if (!u) return;
    u.inTank = 0;
    expect(hurt(w, u, 50, { team: 0, kind: 'bullet' })).toBe(0);
    expect(u.hp).toBe(u.max);
  });

  it('a morte zera a vida e deixa o time abalado', () => {
    const w = world();
    const u = w.units[4];
    if (!u) return;
    hurt(w, u, 500, { team: 0, role: 'grenade', uid: 1, kind: 'boom' });
    expect(u.alive).toBe(false);
    expect(u.hp).toBe(0);
    expect(w.teams[1].shaken).toBe(true);
    expect(w.teams[0].moral).toBe(true);
  });

  it('a cura respeita a vida maxima', () => {
    const w = world();
    const u = w.units[0];
    if (!u) return;
    u.hp = 90;
    expect(heal(w, u, 35)).toBe(10);
    expect(u.hp).toBe(u.max);
  });

  it('Sem Suporte nao corta heal() direto (MVP: so a caixa de curativo da metade)', () => {
    const w = world();
    // esquadrao sem medico e sem engenheiro
    w.units.length = 0;
    const a = makeUnit(0, 0, 'rifle', 30, 100);
    w.units.push(a);
    w.units.push(makeUnit(1, 0, 'bazooka', 60, 100));
    expect(teamDoctrines(w, 0)).toContain('semcura');
    a.hp = 10;
    expect(heal(w, a, 30)).toBe(30);
  });
});

describe('efetividade contra veiculos', () => {
  it('bala no lanca-missil e super efetiva', () => {
    const launcher = makeUnit(0, 1, 'launcher', 300, 100);
    const r = effectiveness(launcher, { kind: 'bullet', role: 'rifle', team: 0 });
    expect(r.mul).toBe(1.5);
    expect(r.banner).toContain('PNEU FURADO');
  });

  it('bala no submarino e pouco efetiva', () => {
    const sub = makeUnit(0, 1, 'sub', 300, 100);
    const r = effectiveness(sub, { kind: 'bullet', role: 'rifle', team: 0 });
    expect(r.mul).toBe(0.25);
    expect(r.banner).toContain('NÃO É MUITO EFETIVO');
  });

  it('bazuca em veiculo e super efetiva', () => {
    const launcher = makeUnit(0, 1, 'launcher', 300, 100);
    expect(effectiveness(launcher, { kind: 'boom', role: 'bazooka', team: 0 }).mul).toBe(1.5);
  });

  it('granada no submarino e meia efetiva', () => {
    const sub = makeUnit(0, 1, 'sub', 300, 100);
    expect(effectiveness(sub, { kind: 'boom', role: 'grenade', team: 0 }).mul).toBe(0.5);
  });

  it('soldado comum nao entra na tabela de efetividade', () => {
    const rifle = makeUnit(0, 1, 'rifle', 300, 100);
    expect(effectiveness(rifle, { kind: 'bullet', role: 'rifle', team: 0 }).mul).toBe(1);
  });
});

describe('doutrinas', () => {
  it('bazuca + granada da Artilharia', () => {
    expect(doctrinesFor(['bazooka', 'grenade'])).toContain('art');
  });

  it('radio + bazuca da Cerco', () => {
    expect(doctrinesFor(['radio', 'bazooka'])).toContain('cerco');
  });

  it('fuzil + atirador da Linha de Fogo', () => {
    expect(doctrinesFor(['rifle', 'sniper'])).toContain('fogo');
  });

  it('medico + engenheiro da Hospital', () => {
    expect(doctrinesFor(['medic', 'engineer'])).toContain('hosp');
  });

  it('tres armas pesadas dao a penalidade Tropa Pesada', () => {
    expect(doctrinesFor(['bazooka', 'grenade', 'bazooka'])).toContain('pesado');
  });

  it('nenhuma arma de arco da Tropa Leve', () => {
    const docs = doctrinesFor(['rifle', 'sniper', 'medic', 'flamer']);
    expect(docs).toContain('leve');
    expect(docs).not.toContain('pesado');
  });

  it('sem radio e sem suporte sao penalidades', () => {
    const docs = doctrinesFor(['rifle', 'bazooka']);
    expect(docs).toContain('semradio');
    expect(docs).toContain('semcura');
  });

  it('Ultimo de Pe aparece com um soldado vivo so', () => {
    const w = world();
    for (const u of w.units) if (u.team === 0) u.alive = false;
    const last = w.units.find((u) => u.team === 0);
    if (!last) return;
    last.alive = true;
    expect(teamDoctrines(w, 0)).toContain('sozinho');
  });

  it('Artilharia multiplica explosoes por 1,2', () => {
    const w = world();
    w.units.length = 0;
    w.units.push(makeUnit(0, 0, 'bazooka', 30, 100));
    w.units.push(makeUnit(1, 0, 'grenade', 60, 100));
    expect(doctrineMul(w, 0, 'boom')).toBeCloseTo(DOCTRINE_VALUES.artBoom, 6);
    expect(doctrineMul(w, 0, 'bullet')).toBe(1);
  });

  it('Linha de Fogo multiplica balas por 1,25', () => {
    const w = world();
    w.units.length = 0;
    w.units.push(makeUnit(0, 0, 'rifle', 30, 100));
    w.units.push(makeUnit(1, 0, 'sniper', 60, 100));
    expect(doctrineMul(w, 0, 'bullet')).toBeCloseTo(DOCTRINE_VALUES.fogoBullet, 6);
  });
});

describe('explosao', () => {
  it('o dano cai com a distancia e zera no raio de dano', () => {
    const w = world();
    const def = BOOMS.grenade;
    const R = def.r * BLAST_RADIUS_MUL;

    const x = 256;
    const y = groundAt(w.terrain, x) - 8;
    const near = makeUnit(w.units.length, 1, 'rifle', x, y + 8);
    w.units.push(near);
    const far = makeUnit(w.units.length, 1, 'rifle', x + R + 10, groundAt(w.terrain, x + R + 10) - 1);
    w.units.push(far);

    const nearBefore = near.hp;
    const farBefore = far.hp;
    explode(w, x, y, 'grenade', { team: 0, role: 'grenade', uid: 0 });

    expect(near.hp).toBeLessThan(nearBefore);
    expect(far.hp).toBe(farBefore);
  });

  it('a explosao empurra a unidade e a tira do chao', () => {
    const w = world();
    const x = 256;
    const y = groundAt(w.terrain, x) - 1;
    const u = makeUnit(w.units.length, 1, 'rifle', x + 8, y);
    w.units.push(u);
    u.grounded = true;
    explode(w, x, y - 4, 'grenade', { team: 0, role: 'grenade', uid: 0 });
    expect(u.grounded).toBe(false);
    expect(u.vx).toBeGreaterThan(0);
  });

  it('a antiaerea so cai por explosao', () => {
    const w = world();
    const aa = w.structs.find((s) => s.team === 1);
    expect(aa).toBeDefined();
    if (!aa) return;
    const before = aa.hp;
    explode(w, aa.x, aa.y - 6, 'missile', { team: 0, role: 'radio', uid: 0 });
    expect(aa.hp).toBeLessThan(before);
  });

  it('todos os raios e danos batem com a tabela da especificacao', () => {
    expect(BOOMS.grenade).toEqual({ r: 15, dmg: 42, steel: true });
    expect(BOOMS.rocket).toEqual({ r: 17, dmg: 48, steel: false });
    expect(BOOMS.missile).toEqual({ r: 24, dmg: 62, steel: true });
    expect(BOOMS.smissile).toEqual({ r: 22, dmg: 55, steel: true });
    expect(BOOMS.torpedo).toEqual({ r: 18, dmg: 50, steel: false });
    expect(BOOMS.tshell).toEqual({ r: 19, dmg: 58, steel: false });
    expect(BOOMS.shell).toEqual({ r: 20, dmg: 45, steel: true });
    expect(BOOMS.trap).toEqual({ r: 13, dmg: 30, steel: false });
    expect(BOOMS.tankboom).toEqual({ r: 16, dmg: 30, steel: false });
  });
});
