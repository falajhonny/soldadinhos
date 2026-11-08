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
/** Lama do jardim: anda devagar e a granada nao quica. */
export const MUD = 13;
/** Sabonete da banheira: escorrega. */
export const SOAP = 14;
/** Bolo de aniversario: macio, a explosao abre cratera maior. */
export const CAKE = 15;
/** Cola da escrivaninha: gruda quem pisa. */
export const GLUE = 16;
/** Teia de aranha do sotao: segura quem encosta; pega fogo. */
export const WEB = 17;
/** Mancha de oleo da garagem: escorrega. */
export const OIL = 18;
/** Travesseiro, toalha e cobertor: macio e firme. */
export const CLOTH = 19;
/** Borracha do pato da banheira. */
export const RUBBER = 20;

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
  | typeof GLASS
  | typeof MUD
  | typeof SOAP
  | typeof CAKE
  | typeof GLUE
  | typeof WEB
  | typeof OIL
  | typeof CLOTH
  | typeof RUBBER;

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
  [MUD]: { name: 'lama', needsSteelBreaker: false, flammable: false, isFloor: true, crumbles: true },
  [SOAP]: { name: 'sabonete', needsSteelBreaker: false, flammable: false, isFloor: true, crumbles: false },
  [CAKE]: { name: 'bolo', needsSteelBreaker: false, flammable: false, isFloor: true, crumbles: true },
  [GLUE]: { name: 'cola', needsSteelBreaker: false, flammable: false, isFloor: true, crumbles: false },
  [WEB]: { name: 'teia', needsSteelBreaker: false, flammable: true, isFloor: false, crumbles: false },
  [OIL]: { name: 'oleo', needsSteelBreaker: false, flammable: true, isFloor: true, crumbles: false },
  [CLOTH]: { name: 'tecido', needsSteelBreaker: false, flammable: false, isFloor: true, crumbles: false },
  [RUBBER]: { name: 'borracha', needsSteelBreaker: false, flammable: false, isFloor: true, crumbles: false },
};

/** Chao que escorrega (sabonete, oleo). */
export const SLIPPERY: ReadonlySet<number> = new Set([SOAP, OIL]);
/** O que gruda o soldado (cola, teia). */
export const STICKY: ReadonlySet<number> = new Set([GLUE, WEB]);

/** Tema visual do mapa; muda as cores de terra, capim e fundo. */
export type Theme =
  | 'yard'
  | 'sand'
  | 'kitchen'
  | 'bedroom'
  | 'bath'
  | 'garden'
  | 'train'
  | 'party'
  | 'desk'
  | 'attic'
  | 'tree'
  | 'garage';

/** Temas de dentro de casa: la nao chove. */
export const INDOOR: ReadonlySet<Theme> = new Set<Theme>(['kitchen', 'bedroom', 'bath', 'train', 'party', 'desk', 'attic', 'garage']);
