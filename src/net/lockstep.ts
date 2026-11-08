/**
 * Lockstep da partida online.
 *
 * O nucleo e deterministico: mesmas entradas, mesmo resultado. Cada aparelho
 * agenda a propria entrada DELAY quadros a frente e manda ao outro; o quadro f
 * so roda quando os dois tem as duas entradas de f. Vale a entrada do time da
 * vez (w.cur), decidido igual nos dois lados.
 *
 * Seguranca contra divergencia (Math.sin pode variar entre navegadores): a
 * cada HASH_EVERY quadros os dois comparam um resumo do estado; se diferir, o
 * anfitriao manda uma copia do mundo e o convidado assume essa copia.
 */

import { emptyInput, type FrameInput, type TeamId, type World } from '../core/types';
import type { NetLink } from './room';

const DELAY = 4;
const HASH_EVERY = 120;
/** Quadros de entrada guardados para refazer depois de uma ressincronia. */
const KEEP = 900;

const BITS: readonly (keyof FrameInput)[] = [
  'left',
  'right',
  'up',
  'down',
  'fire',
  'firePressed',
  'fireReleased',
  'jump',
  'special',
  'nextUnit',
  'pass',
  'jumpHeld',
];

interface Packed {
  b: number;
  px?: number;
  k?: number;
  s?: number;
  c?: number;
}

function pack(i: FrameInput): Packed {
  let b = 0;
  BITS.forEach((k, n) => {
    if (i[k] === true) b |= 1 << n;
  });
  const p: Packed = { b };
  if (i.pointer) p.px = Math.round(i.pointer.x);
  if (i.pick >= 0) p.k = i.pick;
  if (i.select >= 0) p.s = i.select;
  if (i.call >= 0) p.c = i.call;
  return p;
}

function unpack(p: Packed): FrameInput {
  const i = emptyInput();
  BITS.forEach((k, n) => {
    if (p.b & (1 << n)) (i as unknown as Record<string, boolean>)[k] = true;
  });
  if (p.px !== undefined) i.pointer = { x: p.px, y: 0 };
  if (p.k !== undefined) i.pick = p.k;
  if (p.s !== undefined) i.select = p.s;
  if (p.c !== undefined) i.call = p.c;
  return i;
}

/** Resumo do estado jogavel (ignora o cosmetico). */
export function worldHash(w: World): number {
  let h = (w.rngState.seed ^ (w.turnN * 2654435761)) >>> 0;
  const mix = (v: number): void => {
    h = Math.imul(h ^ (v | 0), 16777619) >>> 0;
  };
  mix(w.cur);
  mix(w.frame);
  mix(w.projs.length);
  for (const u of w.units) {
    mix(Math.round(u.x * 4));
    mix(Math.round(u.y * 4));
    mix(u.hp);
    mix(u.alive ? 1 : 0);
  }
  for (const t of w.tanks) mix(Math.round(t.x * 4) + t.hp);
  return h;
}

/** Copia do mundo para mandar pela rede (terreno em base64). */
function snapshot(w: World): { world: string; terrain: string } {
  const { terrain, fx, events, ...rest } = w;
  void fx;
  void events;
  let bin = '';
  for (let i = 0; i < terrain.length; i += 0x8000) {
    bin += String.fromCharCode(...terrain.subarray(i, i + 0x8000));
  }
  return { world: JSON.stringify(rest), terrain: btoa(bin) };
}

function restore(w: World, snap: { world: string; terrain: string }): void {
  const rest = JSON.parse(snap.world) as Partial<World>;
  const bin = atob(snap.terrain);
  const terrain = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) terrain[i] = bin.charCodeAt(i);
  const keep = { fx: w.fx, cosmetic: w.cosmetic, camY: w.camY, localTeam: w.localTeam };
  Object.assign(w, rest, keep, { terrain, events: [] });
  // repinta o terreno inteiro
  w.dirty = { x0: 0, y0: 0, x1: 100000, y1: 100000 };
}

type Msg =
  | { t: 'in'; f: number; i: Packed }
  | { t: 'hash'; f: number; h: number }
  | { t: 'resync' }
  | { t: 'snap'; next: number; world: string; terrain: string }
  | { t: 'bye' };

export class Lockstep {
  private readonly mine = new Map<number, FrameInput>();
  private readonly theirs = new Map<number, FrameInput>();
  private readonly myHash = new Map<number, number>();
  private readonly peerHash = new Map<number, number>();
  /** Proximo quadro a simular. */
  private next = 0;
  /** Ultimo quadro com a minha entrada agendada. */
  private lastSched = DELAY - 1;
  private resyncCool = 0;
  /** Quadros seguidos esperando o outro (para avisar "aguardando"). */
  waiting = 0;
  /** Quantas vezes o estado precisou ser corrigido. */
  resyncs = 0;

  constructor(
    private readonly link: NetLink,
    private readonly team: TeamId,
    private readonly world: World,
  ) {
    // os primeiros DELAY quadros andam sem entrada
    for (let f = 0; f < DELAY; f++) {
      this.mine.set(f, emptyInput());
      this.theirs.set(f, emptyInput());
    }
    link.onMessage((raw) => this.onMsg(raw as Msg));
  }

  /**
   * Agenda a entrada local e devolve a entrada combinada do quadro a simular,
   * ou null enquanto falta a do outro jogador. `consumed` e chamado quando a
   * entrada local foi usada (para zerar os toques do controle).
   */
  tick(local: FrameInput, consumed: () => void): FrameInput | null {
    const target = this.next + DELAY;
    if (this.lastSched < target) {
      while (this.lastSched < target) {
        this.lastSched++;
        const inp = this.lastSched === target ? local : emptyInput();
        this.mine.set(this.lastSched, inp);
        this.link.send({ t: 'in', f: this.lastSched, i: pack(inp) } satisfies Msg);
      }
      consumed();
    }
    const a = this.mine.get(this.next);
    const b = this.theirs.get(this.next);
    if (!a || !b) {
      this.waiting++;
      return null;
    }
    this.waiting = 0;
    const in0 = this.team === 0 ? a : b;
    const in1 = this.team === 0 ? b : a;
    const out = this.world.cur === 0 ? in0 : in1;
    this.next++;
    // poda o historico antigo
    const old = this.next - KEEP;
    this.mine.delete(old);
    this.theirs.delete(old);
    return out;
  }

  /** Depois de simular um quadro: confere o resumo de tempos em tempos. */
  afterStep(): void {
    if (this.resyncCool > 0) this.resyncCool--;
    const f = this.next - 1;
    if (f % HASH_EVERY !== 0) return;
    const h = worldHash(this.world);
    this.myHash.set(f, h);
    this.link.send({ t: 'hash', f, h } satisfies Msg);
    this.compare(f);
  }

  /** Avisa o outro que saiu. */
  bye(): void {
    this.link.send({ t: 'bye' } satisfies Msg);
  }

  /** Chamado quando o outro manda 'bye'. */
  onBye: () => void = () => undefined;
  /** Chamado depois de assumir a copia do anfitriao. */
  onResync: () => void = () => undefined;

  private compare(f: number): void {
    const mine = this.myHash.get(f);
    const theirs = this.peerHash.get(f);
    if (mine === undefined || theirs === undefined) return;
    this.myHash.delete(f);
    this.peerHash.delete(f);
    if (mine === theirs || this.resyncCool > 0) return;
    this.resyncCool = 180;
    if (this.team === 0) this.sendSnapshot();
    else this.link.send({ t: 'resync' } satisfies Msg);
  }

  private sendSnapshot(): void {
    this.link.send({ t: 'snap', next: this.next, ...snapshot(this.world) } satisfies Msg);
  }

  private onMsg(m: Msg): void {
    switch (m.t) {
      case 'in':
        this.theirs.set(m.f, unpack(m.i));
        break;
      case 'hash':
        this.peerHash.set(m.f, m.h);
        this.compare(m.f);
        break;
      case 'resync':
        if (this.team === 0) this.sendSnapshot();
        break;
      case 'snap':
        if (this.team === 1) {
          restore(this.world, m);
          this.next = m.next;
          // garante que a minha entrada cobre o novo ponto de partida
          if (this.lastSched < this.next + DELAY - 1) this.lastSched = this.next + DELAY - 1;
          for (let f = this.next; f <= this.lastSched; f++) {
            if (!this.mine.has(f)) {
              this.mine.set(f, emptyInput());
              this.link.send({ t: 'in', f, i: pack(emptyInput()) } satisfies Msg);
            }
          }
          this.resyncs++;
          this.resyncCool = 180;
          this.onResync();
        }
        break;
      case 'bye':
        this.onBye();
        break;
      default:
        break;
    }
  }
}
