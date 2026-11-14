/**
 * Funcoes de soldado e veiculos. Especificacao secao 7.
 * Cada soldado tem UMA funcao; vencer exige combinar funcoes.
 */

import type { BoomId } from './booms';

export type RoleId =
  | 'rifle'
  | 'grenade'
  | 'bazooka'
  | 'radio'
  | 'medic'
  | 'engineer'
  | 'sniper'
  | 'flamer'
  | 'launcher'
  | 'sub'
  | 'mortar'
  | 'mg'
  | 'moto'
  | 'cannon';

export type ProjectileType =
  | 'grenade'
  | 'medkit'
  | 'rocket'
  | 'smissile'
  | 'torpedo'
  | 'missile'
  | 'tshell'
  | 'shell'
  | 'mshell';

export interface RoleDef {
  /** Nome da funcao em pt-BR. */
  readonly nome: string;
  /** Icone do cartao (MVP). */
  readonly icon: string;
  /** Nome da arma em pt-BR, usado nos anuncios de combo. */
  readonly arma: string;
  /** Segurar A carrega a forca do disparo. */
  readonly charge: boolean;
  /** Rotulo do especial (botao R); ausente quando a funcao nao tem especial. */
  readonly spec?: string;
  /** Projetil que o botao A cria, quando a funcao lanca algo. */
  readonly proj?: ProjectileType;
  /** Explosao do projetil, quando ha uma. */
  readonly boom?: BoomId;
  /** Velocidade base do projetil, multiplicada pela forca. */
  readonly speed?: number;
  /** E um veiculo construido pelo engenheiro. */
  readonly vehicle?: boolean;
  /** Fica preso no chao: nao anda nem pula (morteiro, metralhadora). */
  readonly fixed?: boolean;
  /** Vida inicial; ausente usa UNIT_HP. */
  readonly hp?: number;
  /** Meia-largura da hitbox; ausente usa UNIT_HW. */
  readonly hw?: number;
  /** Altura da hitbox; ausente usa UNIT_HH. */
  readonly hh?: number;
  /** Velocidade de caminhada; ausente usa WALK_SPEED. */
  readonly spd?: number;
  /** Degrau maximo; ausente usa WALK_STEP. */
  readonly step?: number;
  /** Municao limitada por partida; ausente e ilimitada. */
  readonly ammo?: number;
  /** Texto de ajuda mostrado na linha de informacao. */
  readonly info: string;
}

export const ROLES: Readonly<Record<RoleId, RoleDef>> = {
  rifle: {
    nome: 'Fuzileiro',
    icon: '🔫',
    arma: 'Fuzil',
    charge: false,
    spec: 'VIGIA',
    info: 'A: rajada de 3 tiros. R: VIGIA — atira sozinho em quem se mexer na mira dele.',
  },
  grenade: {
    nome: 'Granadeiro',
    icon: '💣',
    arma: 'Granada',
    charge: true,
    proj: 'grenade',
    boom: 'grenade',
    speed: 5.6,
    info: 'Segure A p/ força. Quica e explode em 2,5s. ROMPE AÇO.',
  },
  bazooka: {
    nome: 'Bazuqueiro',
    icon: '🚀',
    arma: 'Bazuca',
    charge: true,
    proj: 'rocket',
    boom: 'rocket',
    speed: 7,
    info: 'Segure A p/ força. Sofre vento. Cava terra, NÃO fura aço.',
  },
  radio: {
    nome: 'Rádio',
    icon: '📡',
    arma: 'Míssil',
    charge: false,
    spec: 'MARCAR',
    proj: 'missile',
    boom: 'missile',
    ammo: 2,
    info: 'Toque no mapa p/ mirar. A: míssil (antiaérea abate). R: MARCAR inimigo — +50% dano e mira guiada p/ os aliados.',
  },
  medic: {
    nome: 'Médico',
    icon: '🩹',
    arma: 'Kit',
    charge: true,
    proj: 'medkit',
    speed: 5.2,
    info: 'Segure A p/ arremessar o kit: cura +35 de quem estiver perto (inimigo também!).',
  },
  engineer: {
    nome: 'Engenheiro',
    icon: '🧱',
    arma: 'Obras',
    charge: false,
    spec: 'CONSERTAR',
    info: '▲▼ escolhe o projeto, A constrói. R conserta antiaérea, tanque e veículos.',
  },
  sniper: {
    nome: 'Atirador',
    icon: '🎯',
    arma: 'Sniper',
    charge: false,
    info: 'A: 1 tiro de 40, alcance enorme. Parado = precisão total; se andou, a mira treme.',
  },
  flamer: {
    nome: 'Lança-chamas',
    icon: '🔥',
    arma: 'Chamas',
    charge: false,
    info: 'A: jato de fogo curto. DERRETE o plástico (dano por turno) e incendeia capim e madeira. Água e chuva apagam.',
  },
  launcher: {
    nome: 'Lança-míssil',
    icon: '🚛',
    arma: 'Míssil T-T',
    charge: true,
    vehicle: true,
    proj: 'smissile',
    boom: 'smissile',
    speed: 6.5,
    hp: 60,
    hw: 9,
    hh: 12,
    spd: 0.4,
    step: 2,
    info: 'Segure A: míssil pesado que ROMPE AÇO. 4 rodas = frágil a bala (pneus!). O inimigo vai caçar ele: proteja!',
  },
  sub: {
    nome: 'Submarino',
    icon: '⚓',
    arma: 'Torpedo',
    charge: true,
    vehicle: true,
    proj: 'torpedo',
    boom: 'torpedo',
    speed: 6,
    hp: 55,
    hw: 9,
    hh: 11,
    info: 'Vive na poça: não afunda e bala quase não pega. ◀▶ navega, segure A: míssil que sai de baixo d’água.',
  },
  mortar: {
    nome: 'Morteiro',
    icon: '🎯',
    arma: 'Morteiro',
    charge: true,
    vehicle: true,
    fixed: true,
    proj: 'mshell',
    boom: 'mortar',
    speed: 6.2,
    hp: 45,
    hw: 7,
    hh: 9,
    info: 'Fixo no chão. Segure A: granada em arco ALTO que cai por cima das trincheiras. Só mira para o alto.',
  },
  moto: {
    nome: 'Moto',
    icon: '🏍',
    arma: 'Pistola',
    charge: false,
    vehicle: true,
    hp: 40,
    hw: 9,
    hh: 12,
    spd: 1.2,
    step: 3,
    info: 'Veículo rápido: anda quase 3 vezes mais longe com o mesmo combustível. A: rajada de 3 tiros. Bala fura o pneu!',
  },
  cannon: {
    nome: 'Canhão',
    icon: '💥',
    arma: 'Canhão',
    charge: true,
    vehicle: true,
    fixed: true,
    proj: 'tshell',
    boom: 'cannon',
    speed: 8,
    hp: 55,
    hw: 9,
    hh: 8,
    info: 'Fixo no chão. Segure A: bala de canhão rápida e reta (−10° a 35°). Bom para furar trincheira de longe.',
  },
  mg: {
    nome: 'Metralhadora',
    icon: '🔩',
    arma: 'Metralhadora',
    charge: false,
    vehicle: true,
    fixed: true,
    hp: 50,
    hw: 8,
    hh: 8,
    info: 'Fixa no chão. A: rajada de 6 tiros. No turno do inimigo ela VIGIA sozinha a mira que ficou.',
  },
};

/** Limites da mira de cada funcao, em graus. */
export function aimLimits(role: RoleId): [number, number] {
  if (role === 'sub') return [20, 90];
  if (role === 'launcher') return [5, 80];
  if (role === 'mortar') return [40, 88];
  if (role === 'mg') return [-25, 45];
  if (role === 'cannon') return [-10, 35];
  return [-85, 85];
}

/** Projetos do engenheiro, na ordem em que as setas percorrem. */
export const BLUEPRINTS = ['sand', 'launcher', 'sub', 'mortar', 'mg', 'hedgehog', 'ladder', 'bridge', 'moto', 'cannon'] as const;
export type Blueprint = (typeof BLUEPRINTS)[number];
export const BLUEPRINT_NAMES: Record<Blueprint, string> = {
  sand: 'SACOS DE AREIA (grátis)',
  launcher: 'LANÇA-MÍSSIL (1 🔧)',
  sub: 'SUBMARINO (1 🔧, perto d’água)',
  mortar: 'MORTEIRO (1 🔧)',
  mg: 'METRALHADORA (1 🔧)',
  hedgehog: 'OURIÇO DE AÇO (grátis)',
  ladder: 'ESCADA (grátis, encoste na parede)',
  bridge: 'PONTE DE TÁBUA (grátis, na beira do buraco)',
  moto: 'MOTO (1 🔧)',
  cannon: 'CANHÃO (1 🔧)',
};

/** Ordem de apresentacao das funcoes de soldado na escolha de esquadrao. */
export const ROLE_ORDER: readonly RoleId[] = [
  'rifle',
  'grenade',
  'bazooka',
  'radio',
  'medic',
  'engineer',
  'sniper',
  'flamer',
];

/** Funcoes liberadas antes da primeira missao da campanha. */
export const ROLES_START: readonly RoleId[] = ['rifle', 'grenade', 'bazooka', 'radio', 'medic'];

/** Armas de bala instantanea: alcance e dano por tiro. Especificacao secao 7. */
export const BULLETS = {
  rifle: { range: 260, dmg: 12, shots: 3, interval: 7, spread: 1.8 },
  mg: { range: 220, dmg: 9, shots: 6, interval: 5, spread: 2.4 },
  sniper: { range: 430, dmg: 40, shots: 1, interval: 0, spread: 0, spreadMoved: 3 },
} as const;

/** Lanca-chamas. Especificacao secao 7. */
export const FLAMER = {
  /** Duracao do jato em quadros. */
  frames: 48,
  /** Chamas criadas por quadro. */
  perFrame: 2,
  /** Alcance aproximado em pixels. */
  range: 70,
  /** Dano por chama. */
  dmg: 3,
} as const;

/** Kit medico. Especificacao secao 7. */
export const MEDKIT = { heal: 35, radius: 24, fuse: 100 } as const;

/** Nomes dos soldados por time. Especificacao secao 13. */
export const NAMES: readonly Readonly<Record<RoleId, string>>[] = [
  {
    'rifle': 'Sgt. Rocha',
    'grenade': 'Cb. Pino',
    'bazooka': 'Sd. Bala',
    'radio': 'Sd. Antena',
    'medic': 'Sd. Gaze',
    'engineer': 'Cb. Pá',
    'sniper': 'Sd. Mira',
    'flamer': 'Cb. Brasa',
    'launcher': 'Lança-míssil',
    'sub': 'Submarino',
    'mortar': 'Morteiro',
    'mg': 'Metralhadora',
    'moto': 'Moto',
    'cannon': 'Canhão'
  },
  {
    'rifle': 'Sgt. Duna',
    'grenade': 'Cb. Cáqui',
    'bazooka': 'Sd. Poeira',
    'radio': 'Sd. Miragem',
    'medic': 'Sd. Atadura',
    'engineer': 'Cb. Tijolo',
    'sniper': 'Sd. Lupa',
    'flamer': 'Cb. Fagulha',
    'launcher': 'Lança-míssil',
    'sub': 'Submarino',
    'mortar': 'Morteiro',
    'mg': 'Metralhadora',
    'moto': 'Moto',
    'cannon': 'Canhão'
  }
];

/** Nome dos times. */
export const TEAM_NAMES = ['VERDE', 'CÁQUI'] as const;
