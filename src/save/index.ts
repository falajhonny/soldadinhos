/**
 * Save local em localStorage, com versao de schema.
 * Especificacao secao 10. Nada aqui lanca: um save corrompido volta ao padrao.
 */

import type { RoleId } from '../data/roles';
import type { DifficultyId } from '../data/difficulty';
import type { GameMode, Weather } from '../core/types';
import type { MapId } from '../data/maps';

const KEY = 'soldadinhos-save';
const SCHEMA = 1;

/** Patentes por XP. Especificacao secao 10. */
export const RANKS = [
  { id: 'soldado', prefixo: 'Sd.', xp: 0, hp: 0, dmg: 1.0 },
  { id: 'cabo', prefixo: 'Cb.', xp: 80, hp: 10, dmg: 1.05 },
  { id: 'sargento', prefixo: 'Sgt.', xp: 200, hp: 15, dmg: 1.1 },
  { id: 'tenente', prefixo: 'Ten.', xp: 400, hp: 25, dmg: 1.2 },
] as const;

export type Rank = (typeof RANKS)[number];
export type RankId = Rank['id'];

/** XP ao fim da missao. Especificacao secao 10. */
export const XP_RULES = {
  perDamage: 0.6,
  perKill: 30,
  survived: 25,
  won: 20,
} as const;

export interface SaveData {
  schema: number;
  /** Missoes concluidas: { c1: true, ... }. */
  missions: Record<string, boolean>;
  /** XP por funcao. */
  xp: Partial<Record<RoleId, number>>;
  /** Missoes de descanso restantes por funcao. */
  injured: Partial<Record<RoleId, number>>;
  /** Desafio do dia: melhor resultado de cada data (AAAA-MM-DD). */
  daily: Record<string, { won: boolean; rounds: number; hp: number }>;
  /** Album de figurinhas: quantas de cada (core/album.ts). */
  album: Record<string, number>;
  options: {
    difficulty: DifficultyId;
    sound: boolean;
    music: boolean;
    vibrate: boolean;
    map: MapId;
    mode: GameMode;
    weather: Weather | 'aleatorio';
    /** Colete salva-vidas na morte subita. */
    vest: boolean;
  };
}

/** Save vazio. */
export function emptySave(): SaveData {
  return {
    schema: SCHEMA,
    missions: {},
    xp: {},
    injured: {},
    daily: {},
    album: {},
    options: {
      difficulty: 1,
      sound: true,
      music: true,
      vibrate: true,
      map: 'quintal',
      mode: 'mata',
      weather: 'aleatorio',
      vest: true,
    },
  };
}

/** Le o save; devolve o padrao se faltar, estiver corrompido ou ser de outro schema. */
export function load(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptySave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    if (parsed.schema !== SCHEMA) return migrate(parsed);
    const base = emptySave();
    return {
      schema: SCHEMA,
      missions: parsed.missions ?? base.missions,
      xp: parsed.xp ?? base.xp,
      injured: parsed.injured ?? base.injured,
      daily: parsed.daily ?? base.daily,
      album: parsed.album && typeof parsed.album === 'object' ? parsed.album : base.album,
      options: { ...base.options, ...(parsed.options ?? {}) },
    };
  } catch {
    return emptySave();
  }
}

/** Grava o save. Silencioso quando o navegador bloqueia o armazenamento. */
export function save(data: SaveData): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...data, schema: SCHEMA }));
  } catch {
    // modo privado ou cota cheia: a partida segue, so nao persiste
  }
}

/**
 * Migra um save de schema anterior. Hoje existe so o schema 1, entao saves
 * desconhecidos sao descartados, preservando o que der para reconhecer.
 */
function migrate(old: Partial<SaveData>): SaveData {
  const base = emptySave();
  if (old.xp && typeof old.xp === 'object') base.xp = old.xp;
  if (old.missions && typeof old.missions === 'object') base.missions = old.missions;
  return base;
}

/** Patente de uma funcao conforme o XP acumulado. */
export function rankFor(xp: number): Rank {
  let out: Rank = RANKS[0];
  for (const r of RANKS) if (xp >= r.xp) out = r;
  return out;
}

/** XP ganho numa missao. */
export function xpEarned(damage: number, kills: number, survived: boolean, won: boolean): number {
  return Math.round(
    damage * XP_RULES.perDamage +
      kills * XP_RULES.perKill +
      (survived ? XP_RULES.survived : 0) +
      (won ? XP_RULES.won : 0),
  );
}

/** Exporta o save como texto, para o jogador guardar. */
export function exportSave(): string {
  return JSON.stringify(load());
}

/** Importa um save de texto. Devolve false se o texto nao servir. */
export function importSave(text: string): boolean {
  try {
    const parsed = JSON.parse(text) as Partial<SaveData>;
    if (typeof parsed !== 'object' || parsed === null) return false;
    save(parsed.schema === SCHEMA ? (parsed as SaveData) : migrate(parsed));
    return true;
  } catch {
    return false;
  }
}
