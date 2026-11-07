/**
 * Doutrinas: bonus e penalidades que nascem da combinacao de funcoes vivas.
 * Especificacao secao 8, tabela "Doutrina / Condicao / Efeito".
 */

import type { RoleId } from './roles';

export type DoctrineId =
  | 'art'
  | 'cerco'
  | 'fogo'
  | 'hosp'
  | 'recon'
  | 'trinch'
  | 'leve'
  | 'sozinho'
  | 'pesado'
  | 'semradio'
  | 'semcura';

export interface DoctrineDef {
  /** Nome em pt-BR, como aparece no anuncio. */
  readonly nome: string;
  /** Icone de uma letra ou emoji para a linha de doutrinas. */
  readonly icone: string;
  /** Efeito em uma frase curta. */
  readonly efeito: string;
  /** true = bonus, false = penalidade. */
  readonly bom: boolean;
}

export const DOCTRINES: Readonly<Record<DoctrineId, DoctrineDef>> = {
  art: { nome: 'ARTILHARIA', icone: '💥', efeito: 'explosões +20%', bom: true },
  cerco: { nome: 'CERCO', icone: '🧭', efeito: 'foguetes -60% vento', bom: true },
  fogo: { nome: 'LINHA DE FOGO', icone: '🔫', efeito: 'balas +25%', bom: true },
  hosp: { nome: 'HOSPITAL', icone: '⛑', efeito: '+8 HP/turno', bom: true },
  recon: { nome: 'RECONHECIMENTO', icone: '🔭', efeito: 'marcação dura 2x', bom: true },
  trinch: { nome: 'TRINCHEIRA', icone: '🧱', efeito: 'vigia +1 tiro, sacos maiores', bom: true },
  leve: { nome: 'TROPA LEVE', icone: '🪶', efeito: '+40% movimento', bom: true },
  sozinho: { nome: 'ÚLTIMO DE PÉ', icone: '🔥', efeito: 'dano +30%', bom: true },
  pesado: { nome: 'TROPA PESADA', icone: '🐢', efeito: '-30% movimento', bom: false },
  semradio: { nome: 'SEM RÁDIO', icone: '📵', efeito: 'reforço cai torto', bom: false },
  semcura: { nome: 'SEM SUPORTE', icone: '🩸', efeito: 'curativos curam metade', bom: false },
};

/** Multiplicadores e valores de cada doutrina. */
export const DOCTRINE_VALUES = {
  /** Artilharia: explosoes. */
  artBoom: 1.2,
  /** Linha de Fogo: balas. */
  fogoBullet: 1.25,
  /** Ultimo de Pe: todo dano. */
  sozinhoDmg: 1.3,
  /** Cerco: fator de vento nos foguetes (1 - 0,6). */
  cercoWind: 0.4,
  /** Hospital: cura por turno. */
  hospHeal: 8,
  /** Tropa Leve: combustivel. */
  leveFuel: 1.4,
  /** Tropa Pesada: combustivel. */
  pesadoFuel: 0.7,
  /** Sem Radio: desvio maximo do reforco em pixels. */
  semradioDrift: 55,
  /** Sem Suporte: fator dos curativos. */
  semcuraHeal: 0.5,
  /** Trincheira: altura dos sacos de areia. */
  trinchSandbagH: 20,
  /** Altura normal dos sacos de areia. */
  sandbagH: 15,
} as const;

/**
 * Calcula as doutrinas de um conjunto de funcoes vivas.
 * "Ultimo de Pe" nao entra aqui porque depende da contagem de soldados nao-veiculo.
 */
export function doctrinesFor(roles: readonly RoleId[]): DoctrineId[] {
  const has = (r: RoleId): boolean => roles.includes(r);
  const count = (r: RoleId): number => roles.filter((x) => x === r).length;
  const out: DoctrineId[] = [];

  if (has('bazooka') && has('grenade')) out.push('art');
  if (has('radio') && has('bazooka')) out.push('cerco');
  if (has('rifle') && has('sniper')) out.push('fogo');
  if (has('medic') && has('engineer')) out.push('hosp');
  if (has('radio') && has('sniper')) out.push('recon');
  if (has('engineer') && has('rifle')) out.push('trinch');

  if (count('bazooka') + count('grenade') + count('launcher') >= 3) out.push('pesado');
  if (!has('bazooka') && !has('grenade') && !has('launcher') && !has('radio') && !has('sub')) {
    out.push('leve');
  }
  if (!has('radio')) out.push('semradio');
  if (!has('medic') && !has('engineer')) out.push('semcura');

  return out;
}
