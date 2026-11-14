/**
 * Explosoes. Especificacao secao 7, tabela "Explosao / Raio / Dano / Quebra aco".
 */

export interface BoomDef {
  /** Raio de escavacao em pixels. O raio de dano e este x BLAST_RADIUS_MUL. */
  readonly r: number;
  /** Dano no centro. */
  readonly dmg: number;
  /** Rompe aco e azulejo. */
  readonly steel: boolean;
}

export type BoomId =
  | 'grenade'
  | 'rocket'
  | 'missile'
  | 'smissile'
  | 'torpedo'
  | 'tshell'
  | 'shell'
  | 'trap'
  | 'barrel'
  | 'tankboom'
  | 'jet'
  | 'mortar'
  | 'cannon';

export const BOOMS: Readonly<Record<BoomId, BoomDef>> = {
  /** Granada do granadeiro. */
  grenade: { r: 15, dmg: 42, steel: true },
  /** Foguete da bazuca. */
  rocket: { r: 17, dmg: 48, steel: false },
  /** Missil aereo do radio. */
  missile: { r: 24, dmg: 62, steel: true },
  /** Missil terra-terra do lanca-missil. */
  smissile: { r: 22, dmg: 55, steel: true },
  /** Torpedo do submarino. */
  torpedo: { r: 18, dmg: 50, steel: false },
  /** Granada do tanque de guerra. */
  tshell: { r: 19, dmg: 58, steel: false },
  /** Tiro do boss Rolo Compressor. */
  shell: { r: 20, dmg: 45, steel: true },
  /** Caixa-armadilha. */
  trap: { r: 13, dmg: 30, steel: false },
  /** Barril de tinta. */
  barrel: { r: 14, dmg: 32, steel: false },
  /** Tanque destruido. */
  tankboom: { r: 16, dmg: 30, steel: false },
  /** Missil do caca do porta-avioes. */
  jet: { r: 26, dmg: 75, steel: true },
  /** Granada do morteiro. */
  mortar: { r: 16, dmg: 44, steel: false },
  /** Bala do canhao fixo. */
  cannon: { r: 14, dmg: 40, steel: false },
};
