/**
 * Varredura: partidas completas em todos os mapas, modos, climas e
 * dificuldades, com efeitos visuais ligados. Um jogador-robo escolhe a cada vez
 * um jeito de jogar (atirar, andar, pular, especial, trocar soldado, passar,
 * pedir reforco, mirar no mapa). Garante que nada trava nem quebra e mantem o
 * jogo inteiro exercitado na cobertura.
 */
import { describe, expect, it } from 'vitest';

import { createWorld } from '../../src/core/levels';
import { activeUnit, isCpu, startTurn } from '../../src/core/turns';
import { step } from '../../src/core/world';
import { JET_CALL } from '../../src/core/carrier';
import { emptyInput, type FrameInput, type MatchConfig, type World } from '../../src/core/types';
import { ROLE_ORDER, type RoleId } from '../../src/data/roles';
import type { MapId } from '../../src/data/maps';
import { BOSSES, BOSS_ORDER } from '../../src/data/bosses';

type Style = 'fire' | 'walk' | 'jump' | 'special' | 'swap' | 'pass' | 'call' | 'point' | 'idle';
const STYLES: Style[] = ['fire', 'fire', 'fire', 'walk', 'jump', 'special', 'swap', 'pass', 'call', 'point', 'idle'];

/** Jogador-robo: decide o comportamento da vez e gera a entrada de cada quadro. */
class Bot {
  private r: number;
  private style: Style = 'fire';
  private aim = 40;
  private power = 0.6;
  private hold = 0;
  private walk = 0;
  private dir: 1 | -1 = 1;
  private turn = -1;
  private t = 0;
  /** Quadros fora da mira (fuga, preparo). */
  private f = 0;

  constructor(seed: number) {
    this.r = seed;
  }

  private rnd(): number {
    this.r = (this.r * 1103515245 + 12345) & 0x7fffffff;
    return this.r / 0x7fffffff;
  }

  input(w: World): FrameInput {
    const inp = emptyInput();
    if (w.turnN !== this.turn) {
      this.turn = w.turnN;
      this.style = STYLES[Math.floor(this.rnd() * STYLES.length)] ?? 'fire';
      this.aim = 10 + this.rnd() * 75;
      this.power = 0.25 + this.rnd() * 0.75;
      this.hold = 0;
      this.walk = Math.floor(this.rnd() * 90);
      this.dir = this.rnd() < 0.5 ? 1 : -1;
      this.t = 0;
    }
    // o relogio da vez so anda na mira (o anuncio da vez vem antes)
    if (w.phase === 'aim' && !w.fired) this.t++;
    else this.f++;
    // fuga depois do tiro: anda um pouco
    if (w.phase === 'fire' && w.retreat > 0) {
      if (this.f % 3 === 0) inp[this.dir === 1 ? 'right' : 'left'] = true;
      if (this.f % 40 === 0) inp.jump = true;
      return inp;
    }
    if (w.phase === 'setup') {
      inp.fire = this.f % 20 < 10;
      inp.firePressed = this.f % 20 === 0;
      inp.fireReleased = this.f % 20 === 10;
      inp[this.dir === 1 ? 'right' : 'left'] = this.f % 7 < 3;
      return inp;
    }
    if (w.phase !== 'aim' || w.fired) return inp;
    if (w.timer < 90) return { ...inp, pass: true };
    const u = activeUnit(w);
    if (!u) return { ...inp, pass: true };
    switch (this.style) {
      case 'pass':
        return { ...inp, pass: true };
      case 'swap':
        if (this.t === 2) return { ...inp, nextUnit: true };
        if (this.t === 6) return { ...inp, pick: Math.floor(this.rnd() * 5) };
        if (this.t === 10) return { ...inp, select: w.units.find((v) => v.team === w.cur && v.alive)?.id ?? -1 };
        break;
      case 'call':
        if (this.t === 2) return { ...inp, call: this.rnd() < 0.3 ? JET_CALL : Math.floor(this.rnd() * ROLE_ORDER.length) };
        break;
      case 'special':
        if (this.t < 12 && this.t % 4 === 0) return { ...inp, special: true };
        if (this.t < 40) return { ...inp, [this.t % 2 ? 'up' : 'right']: true };
        break;
      case 'point':
        if (this.t < 20) return { ...inp, pointer: { x: 40 + this.rnd() * 430, y: 40 + this.rnd() * 120 } };
        break;
      case 'walk':
      case 'jump':
        if (this.walk-- > 0) {
          inp[this.dir === 1 ? 'right' : 'left'] = true;
          if (this.style === 'jump' && this.walk % 25 === 0) inp.jump = true;
          return inp;
        }
        break;
      case 'idle':
        if (this.t < 200) return inp;
        break;
      default:
        break;
    }
    // mirar e atirar segurando A
    const want: 1 | -1 = this.dir;
    if (u.facing !== want && this.t < 60) return { ...inp, [want === 1 ? 'right' : 'left']: true };
    if (Math.abs(u.aim - this.aim) > 2 && this.t < 160) return { ...inp, [u.aim < this.aim ? 'up' : 'down']: true };
    if (this.hold < this.power * 80) {
      inp.fire = true;
      inp.firePressed = this.hold === 0;
      this.hold++;
      return inp;
    }
    inp.fireReleased = true;
    this.hold = 0;
    this.power = 2;
    return inp;
  }
}

const MAPS: MapId[] = ['quintal', 'areia', 'cozinha', 'quarto', 'porta', 'mesa'];
const MODES: MatchConfig['mode'][] = ['mata', 'vip', 'rei', 'bandeira'];
const WEATHERS: MatchConfig['weather'][] = ['sol', 'chuva', 'vendaval', 'noite', 'aleatorio'];
const SQUADS: RoleId[][] = [
  ['rifle', 'grenade', 'bazooka', 'radio'],
  ['medic', 'engineer', 'sniper', 'flamer'],
  ['rifle', 'flamer', 'engineer', 'radio'],
  ['sniper', 'grenade', 'medic', 'bazooka'],
];

/** Joga uma partida ate o fim (ou o limite) e devolve quantas vezes passaram. */
function play(cfg: MatchConfig, frames: number): { w: World; turns: number } {
  const w = createWorld(cfg);
  w.cosmetic = true;
  startTurn(w);
  const bots = [new Bot(cfg.seed * 7 + 1), new Bot(cfg.seed * 13 + 5)];
  let turns = 0;
  for (let f = 0; f < frames && w.phase !== 'over'; f++) {
    const before = w.cur;
    const bot = bots[w.cur];
    const inp = isCpu(w, w.cur) || !bot ? emptyInput() : bot.input(w);
    step(w, inp);
    // efeitos visuais sao descartados pelo app depois de desenhar
    if (f % 30 === 0) {
      w.events.length = 0;
      w.fx.parts.length = Math.min(w.fx.parts.length, 400);
    }
    if (w.cur !== before) turns++;
  }
  return { w, turns };
}

describe('varredura de partidas completas', () => {
  let seed = 100;
  for (const map of MAPS) {
    it(`${map}: todos os modos contra a CPU e em 2 jogadores`, () => {
      MODES.forEach((mode, i) => {
        seed++;
        const kind: MatchConfig['kind'] = i % 2 === 0 ? 'cpu' : 'hot';
        const { w, turns } = play(
          {
            map,
            mode,
            weather: WEATHERS[(seed + i) % WEATHERS.length] ?? 'sol',
            kind,
            difficulty: (i % 3) as 0 | 1 | 2,
            squads: [SQUADS[i % SQUADS.length] ?? [], SQUADS[(i + 1) % SQUADS.length] ?? []],
            seed,
            vest: i % 2 === 0,
          },
          60 * 60 * 6,
        );
        // na mesa da para perder cedo: quem anda para fora da borda cai
        if (map === 'mesa' && w.phase === 'over') expect(w.result).not.toBeNull();
        else expect(turns).toBeGreaterThan(3);
        expect(Number.isFinite(w.water)).toBe(true);
      });
    }, 600000);
  }

  // telas novas: uma partida em cada, girando os modos novos
  const NEW_MAPS: MapId[] = ['banheira', 'jardim', 'trem', 'festa', 'escrivaninha', 'sotao', 'arvore', 'garagem'];
  const NEW_MODES: MatchConfig['mode'][] = ['missao', 'territorio', 'resgate', 'forte', 'mata'];
  NEW_MAPS.forEach((map, i) => {
    it(`${map}: partida no modo ${NEW_MODES[i % NEW_MODES.length] ?? 'mata'}`, () => {
      const { w, turns } = play(
        {
          map,
          mode: NEW_MODES[i % NEW_MODES.length] ?? 'mata',
          weather: WEATHERS[i % WEATHERS.length] ?? 'sol',
          kind: i % 2 === 0 ? 'cpu' : 'hot',
          difficulty: (i % 3) as 0 | 1 | 2,
          squads: [SQUADS[i % SQUADS.length] ?? [], SQUADS[(i + 1) % SQUADS.length] ?? []],
          seed: 300 + i,
        },
        60 * 60 * 3,
      );
      // o robo pode gastar a vez inteira parado: so garante que as vezes andam
      expect(turns > 1 || w.phase === 'over').toBe(true);
      expect(w.units.every((u) => Number.isFinite(u.x) && Number.isFinite(u.y))).toBe(true);
    }, 600000);
  });

  it('campanha contra o chefe', () => {
    const { turns } = play(
      {
        map: 'boss1',
        mode: 'mata',
        weather: 'sol',
        kind: 'campanha',
        difficulty: 1,
        squads: [['rifle', 'grenade', 'bazooka', 'radio'], ['rifle', 'grenade']],
        seed: 77,
      },
      60 * 60 * 5,
    );
    expect(turns).toBeGreaterThan(3);
  }, 600000);

  for (const id of BOSS_ORDER) {
    it(`chefe ${id}: campanha ate o fim`, () => {
      const d = BOSSES[id];
      const { w, turns } = play(
        {
          map: d.map,
          mode: 'mata',
          weather: 'sol',
          kind: 'campanha',
          difficulty: 1,
          squads: [['rifle', 'grenade', 'bazooka', 'radio'], d.escort],
          seed: 300 + d.ato,
          boss: id,
        },
        60 * 60 * 8,
      );
      expect(turns).toBeGreaterThan(3);
      expect(w.boss).toBeTruthy();
    }, 600000);
  }

  it('partida longa chega na morte subita com colete', () => {
    const { w } = play(
      {
        map: 'quintal',
        mode: 'mata',
        weather: 'sol',
        kind: 'hot',
        difficulty: 1,
        squads: [['medic', 'medic', 'engineer', 'radio'], ['medic', 'medic', 'engineer', 'radio']],
        seed: 4242,
        vest: true,
      },
      60 * 60 * 20,
    );
    expect(w.turnN).toBeGreaterThan(10);
  }, 600000);
});
