/**
 * Album de figurinhas: cada funcao em 4 acabamentos (normal e as raras
 * dourado, transparente e derretido) e um adesivo por chefe derrotado.
 * Aqui so a regra (sorteio, pacotes, contagem); a tela fica em ui/album.ts.
 */

import { BOSS_ORDER, type BossId } from '../data/bosses';
import { ROLE_ORDER, type RoleId } from '../data/roles';
import type { Rng } from './rng';

export type Variant = 'normal' | 'dourado' | 'transparente' | 'derretido';

/** Acabamentos, do mais comum ao mais raro. As chances somam 1. */
export const VARIANTS: readonly { id: Variant; nome: string; chance: number }[] = [
  { id: 'normal', nome: 'Normal', chance: 0.7 },
  { id: 'dourado', nome: 'Dourado', chance: 0.12 },
  { id: 'transparente', nome: 'Transparente', chance: 0.12 },
  { id: 'derretido', nome: 'Derretido', chance: 0.06 },
];

const VARIANT_NAME: Record<Variant, string> = {
  normal: 'Normal',
  dourado: 'Dourado',
  transparente: 'Transparente',
  derretido: 'Derretido',
};

/** Album guardado no save: quantas de cada figurinha ('rifle:dourado', 'boss:gato'). */
export type Album = Record<string, number>;

export function stickerKey(role: RoleId, v: Variant): string {
  return `${role}:${v}`;
}

export function bossKey(id: BossId): string {
  return `boss:${id}`;
}

/** Todas as figurinhas, na ordem do album. */
export function allStickers(): string[] {
  const out: string[] = [];
  for (const r of ROLE_ORDER) for (const v of VARIANTS) out.push(stickerKey(r, v.id));
  for (const b of BOSS_ORDER) out.push(bossKey(b));
  return out;
}

/** Le uma chave: funcao e acabamento, ou o chefe. */
export function parseKey(k: string): { role: RoleId; variant: Variant } | { boss: BossId } | null {
  const [a, b] = k.split(':');
  if (a === 'boss') return (BOSS_ORDER as readonly (string | undefined)[]).includes(b) ? { boss: b as BossId } : null;
  if (!(ROLE_ORDER as readonly (string | undefined)[]).includes(a)) return null;
  const v = VARIANTS.find((x) => x.id === b);
  return v ? { role: a as RoleId, variant: v.id } : null;
}

/** Sorteia um acabamento pelas chances. */
export function rollVariant(rng: Rng): Variant {
  let r = rng.next();
  for (const v of VARIANTS) {
    if (r < v.chance) return v.id;
    r -= v.chance;
  }
  return 'normal';
}

/** Um pacote: n figurinhas de funcoes sorteadas. */
export function rollPack(rng: Rng, n: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < n; i++) out.push(stickerKey(rng.pick(ROLE_ORDER), rollVariant(rng)));
  return out;
}

/** Figurinhas ganhas ao fim de uma partida. */
export function packSize(kind: 'cpu' | 'hot' | 'campanha' | 'online', result: 'win' | 'lose' | 'draw'): number {
  if (kind === 'hot' || kind === 'online') return 2;
  return result === 'win' ? 3 : 1;
}

/** Cola as figurinhas; devolve as que eram novas (sem repetir). */
export function addStickers(album: Album, keys: readonly string[]): string[] {
  const fresh: string[] = [];
  for (const k of keys) {
    if (!parseKey(k)) continue;
    if (!album[k]) fresh.push(k);
    album[k] = (album[k] ?? 0) + 1;
  }
  return [...new Set(fresh)];
}

/** Quantas figurinhas diferentes ja tem, de quantas. */
export function albumProgress(album: Album): { have: number; total: number } {
  const all = allStickers();
  return { have: all.filter((k) => (album[k] ?? 0) > 0).length, total: all.length };
}

/** Nome para mostrar: "Fuzileiro Dourado", "O Gato". */
export function stickerName(k: string, roleName: (r: RoleId) => string, bossName: (b: BossId) => string): string {
  const p = parseKey(k);
  if (!p) return k;
  if ('boss' in p) return bossName(p.boss);
  return p.variant === 'normal' ? roleName(p.role) : `${roleName(p.role)} ${VARIANT_NAME[p.variant]}`;
}
