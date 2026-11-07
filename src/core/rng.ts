/**
 * RNG com semente, serializavel.
 *
 * O MVP usava Math.random espalhado pelo codigo, o que impedia replay e partida
 * online. Aqui o estado e um unico inteiro de 32 bits: salvar e restaurar o jogo
 * reproduz exatamente a mesma partida. Algoritmo mulberry32.
 */

export interface RngState {
  seed: number;
}

export class Rng {
  private s: number;

  constructor(seed = 0x9e3779b9) {
    this.s = seed >>> 0;
  }

  /** Estado serializavel. */
  save(): RngState {
    return { seed: this.s };
  }

  /** Restaura um estado salvo. */
  load(state: RngState): void {
    this.s = state.seed >>> 0;
  }

  /** Proximo float em [0, 1). */
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Float em [a, b). */
  range(a: number, b: number): number {
    return a + this.next() * (b - a);
  }

  /** Inteiro em [a, b]. */
  int(a: number, b: number): number {
    return a + Math.floor(this.next() * (b - a + 1));
  }

  /** Um item do array. Lanca se o array estiver vazio. */
  pick<T>(arr: readonly T[]): T {
    if (arr.length === 0) throw new Error('Rng.pick: array vazio');
    return arr[Math.floor(this.next() * arr.length)];
  }

  /** true com a probabilidade dada. */
  chance(p: number): boolean {
    return this.next() < p;
  }

  /** Embaralha uma copia do array. */
  shuffle<T>(arr: readonly T[]): T[] {
    const out = [...arr];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      const a = out[i];
      out[i] = out[j];
      out[j] = a;
    }
    return out;
  }
}

/**
 * Hash deterministico de duas coordenadas, em [0, 1).
 * Usado para a granulacao do terreno: nao consome o RNG, porque precisa dar o
 * mesmo valor sempre que o mesmo pixel for repintado.
 */
export function hash2(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

/** Limita v ao intervalo [a, b]. */
export function clamp(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v;
}
