/**
 * Constantes do mundo e da fisica.
 * Fonte da verdade: especificacao secoes 4 e 6. Nenhum numero magico fora de /src/data.
 */

/** Largura do mundo em pixels. */
export const WORLD_W = 512;
/** Altura do mundo em pixels. */
export const WORLD_H = 224;

/** Largura da visao (resolucao interna) no celular. */
export const VIEW_W = 240;
/** Altura da visao em paisagem. */
export const VIEW_H_LANDSCAPE = 160;
/** Altura da visao em retrato. */
export const VIEW_H_PORTRAIT = 224;

/**
 * Visao do desktop, em unidades de mundo: 320 x 180, 16:9 exato.
 */
export const VIEW_W_DESKTOP = 320;
export const VIEW_H_DESKTOP = 180;

/**
 * Quantos pixels de ARTE cabem em cada pixel de MUNDO.
 *
 * A fisica continua num mundo de 512 x 224, como a especificacao manda. O que
 * dobra e a densidade do desenho: cada pixel de mundo vira 2 x 2 pixels de
 * arte, entao o soldado ocupa o mesmo tamanho na tela mas e desenhado com
 * quatro vezes mais pixels. E o que permite o nivel de detalhe da referencia
 * (capacete com aba, dobras do casaco, coturno) sem transformar o boneco num
 * gigante perto do terreno.
 *
 * A camera usa zoom igual a este fator, e cada textura e criada no dobro do
 * tamanho e desenhada com escala 0,5: assim a amostragem fica 1 para 1 e nada
 * borra.
 */
export const RENDER_SCALE = 2;

/** Passo fixo da simulacao. */
export const TICK_HZ = 60;
export const TICK_MS = 1000 / TICK_HZ;

/** Gravidade em px/quadro^2. */
export const G = 0.12;

/** Nivel da agua global inicial. */
export const WATER_START = 212;
/** Agua minima na morte subita. */
export const WATER_MIN = 96;
/** Subida da agua por turno na morte subita. */
export const WATER_RISE = 4;
/** Turno em que a morte subita comeca. */
export const SUDDEN_DEATH_TURN = 26;

/** Combustivel por turno. */
export const FUEL = 80;
/** Custo de combustivel por passo de soldado. */
export const FUEL_PER_STEP = 0.6;
/** Custo de combustivel por passo de veiculo. */
export const FUEL_PER_VEHICLE_STEP = 1;
/** Custo de combustivel do pulo. */
export const FUEL_JUMP = 6;

/** Duracao do turno em quadros (45 s). */
export const TURN_FRAMES = 45 * TICK_HZ;
/** Tempo de fuga depois de atirar, em quadros. */
export const RETREAT_FRAMES = 150;
/** Quadros de assentamento antes de encerrar o turno. */
export const SETTLE_FRAMES = 45;
/** Limite de seguranca da fase fire. */
export const FIRE_MAX_FRAMES = 1500;
/** Quadros do anuncio "SUA VEZ". */
export const INTRO_FRAMES = 60;

/** Queda maxima de uma unidade. */
export const MAX_FALL_UNIT = 6.5;
/** Queda maxima de um tanque. */
export const MAX_FALL_TANK = 6;
/** Velocidade de queda a partir da qual ha dano. */
export const FALL_DAMAGE_VY = 4.6;
/** Multiplicador do dano de queda. */
export const FALL_DAMAGE_MUL = 20;

/** Velocidade de caminhada. */
export const WALK_SPEED = 0.6;
/** Degrau maximo subido/descido ao andar. */
export const WALK_STEP = 3;

/** Impulso vertical do pulo. */
export const JUMP_VY = -2.5;
/** Impulso horizontal do pulo. */
export const JUMP_VX = 1.1;

/** Atrito no chao com tempo seco. */
export const FRICTION_DRY = 0.55;
/** Atrito no chao com chuva. */
export const FRICTION_RAIN = 0.86;
/** Abaixo disso vx vira zero. */
export const VX_EPSILON = 0.06;

/** Velocidade de descida com paraquedas. */
export const PARA_VY_MAX = 0.5;
/** Aceleracao do paraquedas. */
export const PARA_VY_ACC = 0.03;
/** Fator do vento sobre o paraquedas. */
export const PARA_WIND = 0.6;
/** Interpolacao do vento no paraquedas. */
export const PARA_WIND_LERP = 0.05;
/** vy a partir do qual o paraquedas pessoal abre sozinho. */
export const PARA_TRIGGER_VY = 3.2;

/** Passo do sorteio de vento. */
export const WIND_STEP = 0.25;
/** Limite do vento normal. */
export const WIND_MAX = 1;
/** Limite do vento em vendaval. */
export const WIND_MAX_GALE = 2;
/** Velocidade com que o vento visual persegue o real. */
export const WIND_VIS_LERP = 0.02;

/** Meia-largura da hitbox do soldado. */
export const UNIT_HW = 2;
/**
 * Altura da hitbox do soldado acima do pe. Igual ao MVP (`HH=u=>u.hh||16`):
 * o sprite agora e desenhado na mesma proporcao do MVP sobre essa hitbox, em
 * vez de um boneco redesenhado maior que o volume de colisao original.
 */
export const UNIT_HH = 16;

/** Graus por quadro ao mirar com cima/baixo (MVP). */
export const AIM_STEP = 1.3;

/** Quadros para a forca ir de 0 a 1. */
export const CHARGE_FRAMES = 70;
/** Forca minima de um disparo. */
export const CHARGE_MIN = 0.15;

/** Distancia da boca da arma a partir do centro. */
export const MUZZLE_LEN = 8;
/** Deslocamento vertical da boca da arma: na altura do ombro do boneco. */
export const MUZZLE_Y = -8;

/** Raio de dano = raio da explosao x isto. */
export const BLAST_RADIUS_MUL = 1.75;
/** Empurrao horizontal da explosao. */
export const BLAST_PUSH_X = 3.6;
/** Empurrao vertical da explosao. */
export const BLAST_PUSH_Y = 3.2;
/** Levantada extra da explosao. */
export const BLAST_LIFT = 2.2;
/** Acima deste fator a unidade gira no ar. */
export const BLAST_SPIN_F = 0.35;

/** Multiplicador da municao dourada. */
export const GOLD_MUL = 1.5;
/** Multiplicador de um alvo marcado. */
export const MARKED_MUL = 1.5;
/** Turnos que a marcacao dura. */
export const MARK_TURNS = 2;
/** Turnos que a marcacao dura com Reconhecimento. */
export const MARK_TURNS_RECON = 4;
/** Multiplicador do combo. */
export const COMBO_MUL = 1.25;
/** Janela do combo em turnos. */
export const COMBO_TURNS = 2;

/** Tremor da mira com a tropa abalada, em graus. */
export const SHAKEN_JITTER = 4;
/** Combustivel extra com moral alta. */
export const MORAL_FUEL = 40;

/** Cobertura da antiaerea para cada lado. */
export const AA_RANGE = 230;
/** Alcance do cone da vigia. */
export const OVERWATCH_RANGE = 240;
/** Meia-abertura do cone da vigia em graus. */
export const OVERWATCH_CONE = 15;
/** Tiros da vigia. */
export const OVERWATCH_SHOTS = 2;
/** Tiros da vigia com a doutrina Trincheira. */
export const OVERWATCH_SHOTS_TRENCH = 3;

/** Dano da queimadura por turno. */
export const BURN_DAMAGE = 7;
/** Turnos de queimadura. */
export const BURN_TURNS = 2;

/** Vida inicial de um soldado. */
export const UNIT_HP = 100;
/** Vida de um paraquedista. */
export const PARA_HP = 70;
/** Vida de um General no modo Proteja o General. */
export const GENERAL_HP = 150;
/** Soldados por esquadrao. */
export const SQUAD_SIZE = 4;

/** Zoom de impacto para explosoes grandes. */
export const ZOOM_BOOM = 1.12;
/** Raio minimo para o zoom de impacto. */
export const ZOOM_BOOM_R = 17;
/** Zoom de impacto de uma morte. */
export const ZOOM_DEATH = 1.2;
/** Volta do zoom ao normal, por quadro. */
export const ZOOM_DECAY = 0.05;

/** Fator de camera lenta. */
export const SLOW_FACTOR = 0.4;

/** Seguir projetil. */
export const CAM_FOLLOW_PROJ = 0.14;
/** Seguir unidade ativa. */
export const CAM_FOLLOW_UNIT = 0.08;
/** Decaimento do tremor de camera. */
export const CAM_SHAKE_DECAY = 0.86;

/** Maximo de pedacos soltos por explosao. */
export const CRUMBLE_MAX = 70;

/** Jolt de vento do vendaval durante a mira. Especificacao secao 8. */
export const GALE_JOLT_INTERVAL = 4 * TICK_HZ;
export const GALE_JOLT_AMOUNT = 0.8;

/** Rajadas visiveis: chance de nascer por quadro, por unidade de |vento visual|. */
export const GUST_SPAWN_CHANCE_PER_WIND = 0.006;
/** Rajadas visiveis simultaneas no maximo. */
export const GUST_MAX = 10;
/**
 * O sorteio da rajada ambiente so roda a cada N quadros, nao em todos.
 * Um efeito cosmetico raro nao precisa pagar o custo de um RNG por quadro;
 * a chance e multiplicada por N na hora de sortear, para a taxa esperada de
 * rajadas por segundo ficar igual a rolar todo quadro.
 */
export const GUST_ROLL_PERIOD = 6;

/** Aviao de suprimentos: velocidade horizontal e altura de voo. */
export const PLANE_SPEED = 1.8;
export const PLANE_Y = 20;

/** Mao da crianca no preparo: quadros por soldado e quadro em que ele e colocado. */
export const SETUP_UNIT_FRAMES = 50;
export const SETUP_PLACE_AT = 22;
