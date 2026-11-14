/**
 * Tipos do estado do core. Tudo serializavel: sem funcoes, sem referencias
 * circulares, sem objetos do Phaser. Unidades se referem umas as outras por id.
 */

import type { BoomId } from '../data/booms';
import type { DoctrineId } from '../data/doctrines';
import type { MapId, PropType } from '../data/maps';
import type { BossId } from '../data/bosses';
import type { ProjectileType, RoleId } from '../data/roles';
import type { Theme } from '../data/materials';
import type { RngState } from './rng';

/** 0 = Verde, 1 = Caqui. */
export type TeamId = 0 | 1;

export type Phase = 'setup' | 'brief' | 'intro' | 'aim' | 'fire' | 'boss' | 'over';

export type Weather = 'sol' | 'chuva' | 'vendaval' | 'noite';

export type GameMode = 'mata' | 'vip' | 'rei' | 'bandeira' | 'missao' | 'territorio' | 'resgate' | 'forte';

/** Objetos vivos do cenario das telas novas. Numeros em data/gadgets.ts. */
export type GadgetKind =
  | 'drain'
  | 'duck'
  | 'hose'
  | 'train'
  | 'switch'
  | 'candle'
  | 'balloon'
  | 'stapler'
  | 'jack'
  | 'lamp'
  | 'nest'
  | 'magnet'
  | 'cell';

export interface Gadget {
  kind: GadgetKind;
  x: number;
  y: number;
  /** Ligado, aceso, aberto ou em movimento, conforme o tipo. */
  on: boolean;
  /** Contador de quadros do efeito em curso. */
  t: number;
  dir: 1 | -1;
  /** Unidade carregada/presa (balao, passaro) ou -1. */
  uid: number;
  /** Ja gasto: balao estourado, caixa-surpresa aberta, cela aberta, passaro espantado. */
  used: boolean;
  /** Destino ou limites (passaro: destino; ralo: nivel minimo/maximo da agua). */
  tx: number;
  ty: number;
  /** Unidades ja atingidas nesta passagem do trem. */
  hit: number[];
  /** Posicao da parte que se move (passaro, balao). */
  px: number;
  py: number;
  /** Funcao do prisioneiro da cela. */
  role?: RoleId;
}

/** Missao secreta de um time. */
export interface Mission {
  kind: 'alvo' | 'estrago' | 'centro' | 'baixas';
  /** Unidade inimiga a eliminar (missao 'alvo'). */
  target: number;
  need: number;
  have: number;
}

/** Territorio do modo Conquista. */
export interface Zone {
  x: number;
  owner: TeamId | -1;
}

/** Aviso com setinha no comeco da partida (resgate e afins). */
export interface Hint {
  x: number;
  y: number;
  /** Quadros restantes. */
  t: number;
  text: string;
}

export type MatchKind = 'cpu' | 'hot' | 'campanha';

/** Quem causou um dano; viaja junto com o projetil. */
export interface DamageSource {
  readonly team?: TeamId;
  /** Funcao do atacante, ou 'tank' / 'boss' / 'queda'. */
  readonly role?: RoleId | 'tank' | 'boss' | 'queda' | 'esmagado';
  /** Municao dourada. */
  readonly gold?: boolean;
  /** Id da unidade atacante. */
  readonly uid?: number;
  /** Natureza do dano, para a tabela de efetividade. */
  readonly kind?: 'bullet' | 'boom' | 'fire' | 'crush' | 'fall' | 'burn';
}

export interface Unit {
  id: number;
  team: TeamId;
  role: RoleId;
  name: string;
  x: number;
  /** Linha da base de plastico (o pe). */
  y: number;
  vx: number;
  vy: number;
  hp: number;
  max: number;
  alive: boolean;
  drowned: boolean;
  melted: boolean;
  /** 1 olhando para a direita, -1 para a esquerda. */
  facing: 1 | -1;
  /** Angulo da mira em graus. */
  aim: number;
  grounded: boolean;
  /** Meia-largura da hitbox. */
  hw: number;
  /** Altura da hitbox acima do pe. */
  hh: number;
  /** Velocidade de caminhada. */
  spd: number;
  /** Degrau maximo ao andar. */
  step: number;
  /** Municao restante (radio); -1 = ilimitada. */
  ammo: number;
  /** Descendo de paraquedas. */
  para: boolean;
  /** Turnos de queimadura restantes. */
  burn: number;
  /** Proximo ataque x1,5. */
  gold: boolean;
  /** Escondido na lata. */
  hidden: boolean;
  /** Pilotando o tanque de indice N; -1 = fora. */
  inTank: number;
  /** Vigia armada: mira e lado travados. */
  guard: { aim: number; facing: 1 | -1; shots: number } | null;
  /** Time que marcou esta unidade; -1 = nao marcada. */
  markTeam: number;
  /** Turno em que foi marcada. */
  markTurn: number;
  /** Ultimo acerto sofrido, para o combo. */
  lastHit: { team: TeamId; role: string; turnN: number } | null;
  /** General do modo Proteja o General. */
  vip: boolean;
  /** Vestindo o colete salva-vidas (nao se afoga). */
  vest?: boolean;
  /** Projeto selecionado do engenheiro. */
  bp: number;
  /** Dano total causado nesta partida, para o XP. */
  dealt: number;
  /** Abates nesta partida. */
  kills: number;
  /** Andou neste turno (precisao do atirador). */
  movedThisTurn: boolean;
  /** Ainda nao foi posto no campo pela mao da crianca. */
  placed: boolean;
  /** Andou neste quadro (vigia e animacao). Zerado a cada passo. */
  moving: boolean;
  /** Multiplicador de dano da patente (campanha). */
  dmgMul: number;
  /* ---- estado visual do MVP (so desenho; nao decide nada do jogo) ---- */
  hop: number;
  ant: number;
  antV: number;
  recoil: number;
  anim: { type: 'throw' | 'call'; t: number } | null;
  cheer: number;
  flash: number;
  bubble: number;
  deadT: number;
  tilt: number;
  rotS: number;
  spin: number;
  /** Quadros ate o pulinho da comemoracao (MVP setTimeout em cheer). */
  jumpIn: number;
  /** No ar so pelo pulinho da comemoracao (nao segura a troca de vez). */
  cheerHop?: boolean;
  /** Escorregando no sabonete/oleo: px que ainda vai deslizar (sinal = lado). */
  slide?: number;
  /** Lugar onde a mao da crianca poe o soldado na montagem. */
  slotX: number;
  slotY: number;
}

export interface Projectile {
  id: number;
  type: ProjectileType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Quadros de vida; a granada explode quando chega a zero. */
  fuse: number;
  age: number;
  owner: number;
  team: TeamId;
  src: DamageSource;
  /** Fator de vento (doutrina Cerco reduz). */
  wm: number;
  /** Rastro para o desenho. */
  /** Pontos x,y gravados a cada 2 quadros (MVP p.trail). */
  trail: number[];
  /** Quadros ate entrar em cena (missil do radio chega depois do chamado). */
  delay?: number;
  /** Direcao do bombardeiro que solta o missil do radio (so desenho). */
  bomberDir?: 1 | -1;
  /** Antiaerea (indice) que travou neste missil. */
  lock?: number;
  /** Quadros desde a trava da antiaerea. */
  lockT?: number;
  /** Velocidade do ultimo quique neste quadro (MVP p.hit). */
  hit?: number;
  /** Missil do caca do porta-avioes (explosao mais forte). */
  jet?: boolean;
}

export interface Tank {
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  max: number;
  facing: 1 | -1;
  aim: number;
  /** Id da unidade pilotando; -1 = vazio. */
  driver: number;
  alive: boolean;
  grounded: boolean;
  state: 'buried' | 'broken' | 'ok';
  /** Tanque de guerra ou submarino de brinquedo (enterrado no campo). */
  kind: 'tank' | 'sub';
  /** Misseis do submarino; -1 = ilimitado (tanque). */
  ammo: number;
  /** Time dono (submarino de cada time); -1 = qualquer um (tanque). */
  owner: number;
  /** Submarino boiando na agua (navega com ◀▶). */
  afloat?: boolean;
  /** Consertos feitos (2 deixam o tanque ok). */
  fix: number;
  /** Andou neste quadro. */
  moving: boolean;
  tread: number;
  ant: number;
  recoil: number;
}

export interface Structure {
  team: TeamId;
  x: number;
  y: number;
  hp: number;
  alive: boolean;
  /** Angulo do canhao em radianos. */
  ang: number;
  recoil: number;
  alt: boolean;
}

export interface Hide {
  x: number;
  y: number;
  hp: number;
  alive: boolean;
  /** Id do ocupante; -1 = vazia. */
  occ: number;
  /** Turnos que o ocupante esta dentro. */
  turns: number;
  /** Turnos travada depois de tombar. */
  lock: number;
}

export interface Prop {
  type: PropType;
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  vx: number;
  vy: number;
  alive: boolean;
}

export interface Fire {
  x: number;
  y: number;
  life: number;
  team: TeamId | -1;
}

/** Tipos de caixa de paraquedas (MVP randomCrateType). */
export type CrateType =
  | 'med'
  | 'ammo'
  | 'gold'
  | 'para'
  | 'parts'
  | 'trap'
  | 'radio'
  | 'rope'
  | 'jetpart'
  | 'jetpack'
  | 'shovel';

/** Caixa largada pelo aviao. */
export interface Crate {
  x: number;
  y: number;
  vx: number;
  vy: number;
  type: CrateType;
  para: boolean;
  alive: boolean;
  /** Radio de reforco: so o time dono pega. */
  team?: TeamId;
  /** Presente da festa de aniversario (so muda o desenho). */
  gift?: boolean;
}

/** Bola de futebol que atravessa o campo. */
export interface Ball {
  x: number;
  y: number;
  vx: number;
  rot: number;
  /** Ids das unidades ja atingidas. */
  hit: number[];
  /** Indices dos tanques ja atingidos. */
  hitTanks: number[];
  life: number;
}

/** Particula do lanca-chamas. */
export interface Flame {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  team: TeamId;
  uid: number;
  gold: boolean;
}

/** Explosao atrasada (armadilha, barril de tinta). */
export interface DelayedBoom {
  t: number;
  x: number;
  y: number;
  boom: BoomId;
  banner?: string;
  paint?: boolean;
}

export interface WetZone {
  x0: number;
  x1: number;
  sx: number;
  turns: number;
}

export interface Pond {
  x0: number;
  x1: number;
  level: number;
  /** Piscina funda: agua tambem embaixo do que boia (casco do porta-avioes). */
  deep?: boolean;
}

/** Entrega que um aviao solta ao passar por um x: um paraquedista ou pecas. */
export type PlaneDrop =
  | { kind: 'trooper'; x: number; team: TeamId; role: RoleId; done: boolean }
  | { kind: 'parts'; x: number; team: TeamId; amount: number; done: boolean }
  | { kind: 'crate'; x: number; type: CrateType; done: boolean; team?: TeamId }
  | { kind: 'vest'; x: number; done: boolean };

/** Colete salva-vidas da morte subita. */
export interface Vest {
  x: number;
  y: number;
  vy: number;
  /** Descendo de paraquedas. */
  para: boolean;
  /** Id de quem veste, ou -1 (no chao). */
  holder: number;
  /** Vezes que quem veste ainda precisa aguentar. */
  left: number;
}

/** Aviao de suprimentos cruzando o ceu. */
export interface Plane {
  x: number;
  y: number;
  dir: 1 | -1;
  drops: PlaneDrop[];
}

/** Rajada de vento visivel, que atravessa a tela. */
export interface Gust {
  x: number;
  y: number;
  /** Comprimento do risco. */
  len: number;
  /** Quadros de vida restantes. */
  life: number;
  max: number;
  /** Velocidade propria, somada ao vento. */
  sp: number;
}

/** Folha solta levada pelo vento. */
export interface Leaf {
  x: number;
  y: number;
  /** Fase do bamboleio. */
  phase: number;
  kind: 0 | 1;
}

/** Mao da crianca montando o campo, na fase de preparo. */
/** Mao da crianca montando o campo (MVP startSetup/updateSetup). */
export interface SetupState {
  /** Ids das unidades, na ordem em que a mao as poe. */
  q: number[];
  i: number;
  stage: 'fetch' | 'hop' | 'lower' | 'release' | 'leave';
  t: number;
  hx: number;
  hy: number;
  open: number;
  /** Unidade carregada pela mao, ou -1. */
  held: number;
  sx: number;
  sy: number;
  side: 1 | -1;
  hop: boolean;
}

/** Particula cosmetica do MVP (part()). kind: 0 detrito, 1 terra, 2 faisca, 3 fumaca, 4 plastico derretido. */
export interface FxPart {
  x: number;
  y: number;
  vx: number;
  vy: number;
  col: readonly [number, number, number];
  life: number;
  max: number;
  grav: number;
  size: number;
  kind: number;
}

/** Camada so de desenho, preenchida apenas quando world.cosmetic e verdadeiro. */
export interface Cosmetic {
  parts: FxPart[];
  booms: { x: number; y: number; r: number; t: number }[];
  tracers: { x1: number; y1: number; x2: number; y2: number; t: number; col: string | null }[];
  pops: { x: number; y: number; txt: string; col: string; t: number }[];
  smokes: { x: number; y: number; life: number }[];
}

/** Pedaco de terreno solto pela explosao: cai e vira terreno onde pousa (MVP crumble, kind 5). */
export interface Crumb {
  x: number;
  y: number;
  vx: number;
  vy: number;
  m: number;
  life: number;
}

/** Mochila de um time. Especificacao secao 8. */
export interface Inventory {
  para: number;
  ladder: number;
  /** Cavadas de pa restantes (cada caixa da 3). */
  shovel: number;
  /** Mochilas a jato. */
  jetpack: number;
  rope: number;
  chute: number;
  /** Pecas para montar veiculos. */
  parts: number;
}

export interface TeamState {
  inv: Inventory;
  /** Tropa abalada no proximo turno. */
  shaken: boolean;
  /** Moral alta no proximo turno. */
  moral: boolean;
  /** Doutrinas no ultimo turno, para anunciar as novas. */
  lastDocs: DoctrineId[];
  /** Pontos no Rei da Lata. */
  score: number;
  /** Porta-avioes: pecas do caca juntadas (5 monta). */
  jetParts?: number;
  /** O caca esta voando; pousa no comeco da proxima vez do time. */
  jetAway?: boolean;
  /** Vezes do time reabastecendo antes de poder voar de novo. */
  jetCool?: number;
}

/** Caca do porta-avioes em voo. */
export interface JetFlight {
  team: TeamId;
  x: number;
  y: number;
  vx: number;
  dir: 1 | -1;
  /** x onde solta o missil. */
  tx: number;
  dropped: boolean;
}

/** Acumulador do turno, para os anuncios de estrago. */
export interface TurnStats {
  team: TeamId;
  /** Inimigos atingidos. */
  foes: number[];
  /** Aliados atingidos. */
  friends: number[];
  kills: number;
  /** Pixels de aco rompidos. */
  steel: number;
  /** Antiaereas destruidas. */
  aa: number;
  dmg: number;
}

/** Plano escolhido pela CPU. */
export interface AiPlan {
  uid: number;
  kind: 'shot' | 'guard' | 'build' | 'hide' | 'pass' | 'crate' | 'enter' | 'repair';
  dir: -1 | 0 | 1;
  dist: number;
  facing: 1 | -1;
  aim: number;
  power: number;
  score: number;
  /** Alvo do missil do radio. */
  targetX?: number;
  /** Projeto do engenheiro. */
  bp?: number;
}

export interface AiState {
  stage: 'think' | 'walk' | 'turn' | 'charge' | 'fire' | 'done';
  t: number;
  plan: AiPlan | null;
  walked: number;
  stuck: number;
  /** Pulos dados para vencer um degrau no caminho do veiculo. */
  jumps?: number;
  /** Recuo (px) antes de pular com impulso. */
  back?: number;
}

/** Evento emitido pelo core; render e audio consomem e esvaziam a fila. */
export type GameEvent =
  | { kind: 'banner'; text: string }
  | { kind: 'sfx'; name: string; arg?: number }
  | { kind: 'shake'; amount: number }
  | { kind: 'zoom'; x: number; y: number; z: number }
  | { kind: 'boom'; x: number; y: number; r: number }
  | { kind: 'damage'; x: number; y: number; amount: number; team: TeamId; heal?: boolean }
  | { kind: 'muzzle'; x: number; y: number; dx: number; dy: number; big?: boolean }
  | { kind: 'tracer'; x0: number; y0: number; x1: number; y1: number; sniper: boolean }
  | { kind: 'dust'; x: number; y: number; vx: number; vy: number }
  | { kind: 'splash'; x: number; y: number }
  | { kind: 'death'; x: number; y: number; team: TeamId; melted: boolean }
  | { kind: 'heal'; x: number; y: number }
  | { kind: 'turn'; team: TeamId; turnN: number }
  | { kind: 'over'; result: 'win' | 'lose' | 'draw' }
  | { kind: 'debris'; x: number; y: number; r: number }
  | { kind: 'vibrate'; ms: number }
  | { kind: 'place'; x: number; y: number; team: TeamId }
  | { kind: 'gust'; power: number }
  | { kind: 'paint'; x: number; y: number }
  | { kind: 'steam'; x: number; y: number }
  | { kind: 'focus'; x: number; y: number; t: number }
  | { kind: 'kid'; text: string }
  | { kind: 'brief' }
  | { kind: 'hose' }
  | { kind: 'mood'; mood: 'happy' | 'sad' | 'wow' | 'tense'; t: number };

/** Configuracao de uma partida. */
export interface MatchConfig {
  map: MapId;
  mode: GameMode;
  weather: Weather | 'aleatorio';
  kind: MatchKind;
  difficulty: 0 | 1 | 2;
  squads: readonly [readonly RoleId[], readonly RoleId[]];
  seed: number;
  /** Colete salva-vidas na morte subita (padrao: desligado). */
  vest?: boolean;
  /** Chefe da campanha que joga pelo time caqui. */
  boss?: BossId;
}

/** Chefe em campo. Os numeros fixos estao em data/bosses.ts. */
export interface Boss {
  id: BossId;
  /** Centro da base. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  max: number;
  alive: boolean;
  facing: 1 | -1;
  /** O que esta fazendo agora (cada chefe tem os seus). */
  state: string;
  /** Quadros no estado atual. */
  t: number;
  /** A vez dele ja foi jogada neste turno caqui. */
  acted: boolean;
  /** Robo: blindagem restante e rodadas que ela fica aberta. */
  armor: number;
  open: number;
  /** Irmao: soldado na mao (-1 = nenhum); x de destino. */
  held: number;
  tx: number;
  /** Ids ja atingidos neste golpe (gato, carrinho, bocal). */
  hit: number[];
  /** Quadros piscando depois de levar dano (so desenho). */
  flash: number;
  /** Fase da animacao (so desenho). */
  anim: number;
}

/** Estado completo do jogo. Serializar isto salva a partida. */
export interface World {
  /** Bitmap de materiais, WORLD_W x WORLD_H. */
  terrain: Uint8Array;
  /** Regiao do terreno alterada desde o ultimo desenho. */
  dirty: { x0: number; y0: number; x1: number; y1: number } | null;
  theme: Theme;
  rngState: RngState;

  units: Unit[];
  projs: Projectile[];
  tanks: Tank[];
  structs: Structure[];
  props: Prop[];
  fires: Fire[];
  /** Ourico de aco do engenheiro: canto de cima-esquerda da caixa 13x10 (o aco fica no terreno). */
  hedges?: { x: number; y: number }[];
  /** Escadas do engenheiro: x do meio, y da base e altura. */
  ladders?: { x: number; y: number; h: number }[];
  /** Pontes de tabua: de x0 a x1 na linha y (3 pixels de madeira para baixo). */
  planks?: { x0: number; x1: number; y: number }[];
  flames: Flame[];
  crates: Crate[];
  balls: Ball[];
  delayed: DelayedBoom[];
  wets: WetZone[];
  ponds: Pond[];
  planes: Plane[];
  gusts: Gust[];
  leaves: Leaf[];
  hide: Hide | null;
  flags: { x: number; team: TeamId }[];

  teams: [TeamState, TeamState];

  phase: Phase;
  /** Time da vez. */
  cur: TeamId;
  /** Unidade ativa de cada time (id). */
  active: [number, number];
  turnN: number;
  frame: number;

  fuel: number;
  timer: number;
  power: number;
  charging: boolean;
  fired: boolean;
  /** Quadros restantes do tempo de fuga. */
  retreat: number;
  /** Quadros seguidos sem se mexer durante o tempo de fuga. */
  retreatIdle?: number;
  /** Contador da fase fire. */
  fireT: number;
  /** Quadros assentados seguidos. */
  settle: number;
  /** Quadros restantes do anuncio de turno. */
  introT: number;

  wind: number;
  windVis: number;
  water: number;
  suddenDeath: boolean;
  /** Mapa porta-avioes (pecas do caca e corda). */
  carrier?: boolean;
  jet?: JetFlight | null;
  /** O colete salva-vidas cai na morte subita. */
  vestOn?: boolean;
  vest?: Vest | null;
  /** Chefe da campanha; null fora das missoes de chefe. */
  boss?: Boss | null;
  /** Mapa sem chao (mesa): abaixo disto o soldado caiu e esta fora. */
  fallY?: number;
  weather: Weather;
  mode: GameMode;
  matchKind: MatchKind;
  difficulty: 0 | 1 | 2;

  /** Alvo do missil de cada time. */
  targetX: [number, number];
  /** Mira tremendo neste turno. */
  shakenAim: boolean;
  /** Marcacao ja usada neste turno. */
  marked: boolean;
  /** Itens da mochila usados neste turno. */
  used: Record<string, boolean>;
  /** O alvo do radio foi movido com A segurado (soltar cancela o tiro). */
  radioMoved: boolean;
  /** Acabou de entrar na lata: espera soltar o direcional antes de sair. */
  hideHold: boolean;
  /** Espera entre trocas de projeto do engenheiro. */
  bpCool: number;

  /** Rajada do fuzil/atirador em andamento. */
  burst: { uid: number; left: number; t: number; gold: boolean; jit: number; sniper: boolean } | null;
  /** Jato do lanca-chamas em andamento. */
  flame: { uid: number; t: number; gold: boolean } | null;
  /** Mochila a jato ligada: quem voa, quadros de voo restantes, planando (sem jato) e se o jato esta empurrando. */
  flight: { uid: number; fuel: number; glide: boolean; thrust: boolean } | null;
  /** Soldado cavando com a pa: quadros ate o buraco abrir. */
  dig: { uid: number; t: number } | null;
  /** Objetos vivos do cenario (telas novas e cela do resgate). */
  gadgets: Gadget[];
  /** Missao secreta de cada time (modo Missao secreta). */
  missions: [Mission | null, Mission | null];
  /** Territorios (modo Conquista). */
  zones: Zone[];
  /** Setinha de aviso do comeco da partida. */
  hint: Hint | null;
  /** Vigia disparando. */
  react: { uid: number; targetUid: number; left: number; t: number; first: boolean } | null;

  turn: TurnStats | null;
  ai: AiState | null;
  /** Mao da crianca montando o campo; null fora da fase de preparo. */
  setup: SetupState | null;

  /** Camera lenta: quadros restantes. */
  slow: number;
  events: GameEvent[];
  /** Liga a camada cosmetica (particulas, numeros de dano). Desligada nos testes e na CPU. */
  cosmetic: boolean;
  /** Espera para repetir o anuncio de efetividade (MVP game.effT). */
  effT: number;
  /** Quadros ate o briefing depois da arrumacao (MVP setTimeout 350 ms). */
  briefT: number;
  /** Topo da camera, escrito pelo app; a mao da crianca nasce acima dele. */
  camY: number;
  fx: Cosmetic;
  crumbs: Crumb[];
  /** Rastro do ultimo tiro de cada time (MVP game.trails). */
  trails: [number[] | null, number[] | null];
  result: 'win' | 'lose' | 'draw' | null;
  /** Proximo id de projetil. */
  nextProjId: number;
  /** Partida online: o time deste aparelho (so a interface usa). */
  localTeam?: TeamId;
}

/** Entrada de um quadro. O core nunca le teclado nem toque direto. */
export interface FrameInput {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  /** Botao A mantido. */
  fire: boolean;
  /** Botao A pressionado neste quadro. */
  firePressed: boolean;
  /** Botao A soltou neste quadro. */
  fireReleased: boolean;
  jump: boolean;
  /** Botao B mantido (empuxo da mochila a jato). */
  jumpHeld: boolean;
  special: boolean;
  nextUnit: boolean;
  /** Alvo apontado no mapa (radio / paraquedista). */
  pointer: { x: number; y: number } | null;
  /** Teclas 1-8: posicao do soldado na lista do time da vez; -1 = nada. */
  pick: number;
  /** Cartao tocado: id do soldado; -1 = nada. */
  select: number;
  /** Passar a vez (menu de pausa). */
  pass: boolean;
  /** Reforco escolhido no menu L: indice em ROLE_ORDER; -1 = nada. */
  call: number;
}

/** Entrada neutra. */
export function emptyInput(): FrameInput {
  return {
    left: false,
    right: false,
    up: false,
    down: false,
    fire: false,
    firePressed: false,
    fireReleased: false,
    jump: false,
    jumpHeld: false,
    special: false,
    nextUnit: false,
    pointer: null,
    pick: -1,
    select: -1,
    pass: false,
    call: -1,
  };
}

/** Explosao resolvida, para quem precisa do par tipo/definicao. */
export interface BoomRef {
  id: BoomId;
  x: number;
  y: number;
}
