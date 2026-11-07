/**
 * Materiais do terreno destrutivel. Especificacao secao 5.
 * O indice de cada material e o byte gravado no bitmap do terreno.
 */

export const AIR = 0;
export const DIRT = 1;
export const GRASS = 2;
export const STEEL = 3;
export const SCORCH = 4;
export const SAND = 5;
export const WOOD = 6;
export const TILE = 7;
export const BRICK = 8;
/** Casco de plastico do porta-avioes. */
export const HULL = 9;
/** Corda de barbante esticada entre os porta-avioes. */
export const ROPE = 10;
/** Prato de porcelana da mesa de jantar. */
export const PLATE = 11;
/** Copo de vidro da mesa de jantar. */
export const GLASS = 12;

export type Material =
  | typeof AIR
  | typeof DIRT
  | typeof GRASS
  | typeof STEEL
  | typeof SCORCH
  | typeof SAND
  | typeof WOOD
  | typeof TILE
  | typeof BRICK
  | typeof HULL
  | typeof ROPE
  | typeof PLATE
  | typeof GLASS;

export interface MaterialInfo {
  /** Nome legivel, usado em logs e testes. */
  readonly name: string;
  /** Precisa de uma explosao com steel:true para ser quebrado. */
  readonly needsSteelBreaker: boolean;
  /** Pega fogo com chamas. */
  readonly flammable: boolean;
  /** Serve de chao para posicionar unidades (groundAt). */
  readonly isFloor: boolean;
  /** Vira pedaco solto no crumble depois de uma explosao. */
  readonly crumbles: boolean;
}

export const MATERIALS: Readonly<Record<Material, MaterialInfo>> = {
  [AIR]: { name: 'ar', needsSteelBreaker: false, flammable: false, isFloor: false, crumbles: false },
  [DIRT]: { name: 'terra', needsSteelBreaker: false, flammable: false, isFloor: true, crumbles: true },
  [GRASS]: { name: 'capim', needsSteelBreaker: false, flammable: true, isFloor: true, crumbles: true },
  [STEEL]: { name: 'aco', needsSteelBreaker: true, flammable: false, isFloor: false, crumbles: false },
  [SCORCH]: { name: 'queimado', needsSteelBreaker: false, flammable: false, isFloor: false, crumbles: true },
  [SAND]: { name: 'sacos de areia', needsSteelBreaker: false, flammable: false, isFloor: false, crumbles: true },
  [WOOD]: { name: 'madeira', needsSteelBreaker: false, flammable: true, isFloor: false, crumbles: true },
  [TILE]: { name: 'azulejo', needsSteelBreaker: true, flammable: false, isFloor: true, crumbles: false },
  [BRICK]: { name: 'bloco de montar', needsSteelBreaker: false, flammable: false, isFloor: false, crumbles: false },
  [HULL]: { name: 'casco de plastico', needsSteelBreaker: false, flammable: false, isFloor: true, crumbles: false },
  [ROPE]: { name: 'corda', needsSteelBreaker: false, flammable: true, isFloor: false, crumbles: false },
  [PLATE]: { name: 'porcelana', needsSteelBreaker: false, flammable: false, isFloor: true, crumbles: false },
  [GLASS]: { name: 'vidro', needsSteelBreaker: false, flammable: false, isFloor: true, crumbles: false },
};

/** Tema visual do mapa; muda as cores de terra, capim e fundo. */
export type Theme = 'yard' | 'sand' | 'kitchen' | 'bedroom';
