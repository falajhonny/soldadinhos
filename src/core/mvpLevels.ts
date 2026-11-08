/**
 * Montagem dos mapas traduzida linha a linha do MVP (buildSkirmish, buildBoss1,
 * buildSandbox, buildKitchen, buildBedroom). Assim o relevo, os bunkers, as
 * lagoas e as cavidades saem pixel a pixel iguais ao jogo original.
 */

import { WORLD_H as H, WORLD_W as W } from '../data/constants';
import { AIR, BRICK, CAKE, CLOTH, DIRT, GLASS, GLUE, GRASS, HULL, MUD, OIL, PLATE, RUBBER, SAND, SOAP, STEEL, TILE, WEB, WOOD, type Material } from '../data/materials';
import { CARRIER } from '../data/carrier';
import { BATHTUB, CAKE_AT, DESK, TABLE, TRACK, TREE, type MapId } from '../data/maps';
import { BATH } from '../data/gadgets';
import type { Pond } from './types';

interface Built {
  terrain: Uint8Array;
  ponds: Pond[];
}

/** Altura em x (fora da faixa: o fundo do mundo). */
export function hAt(h: readonly number[], x: number, def = H): number {
  return h[x] ?? def;
}

export class Builder {
  readonly terr = new Uint8Array(W * H);
  readonly ponds: Pond[] = [];

  fillHeights(h: number[]): void {
    for (let x = 0; x < W; x++) {
      const hh = Math.round(hAt(h, x));
      for (let y = Math.max(0, hh); y < H; y++) this.terr[y * W + x] = y < hh + 3 ? GRASS : DIRT;
    }
  }

  digPond(h: number[], x0: number, x1: number): void {
    const rim = Math.round(Math.max(hAt(h, x0 - 3, 0), hAt(h, x1 + 3, 0), hAt(h, x0, 0), hAt(h, x1, 0)));
    for (let x = x0 - 2; x <= x1 + 2; x++) {
      const k = Math.min(x - x0 + 2, x1 + 2 - x) / 5;
      h[x] = Math.max(hAt(h, x, 0), rim + Math.min(1, Math.max(0, k)) * 16);
    }
    this.ponds.push({ x0: x0 - 1, x1: x1 + 1, level: rim + 3 });
  }

  rect(x0: number, x1: number, y0: number, y1: number, m: Material, onlyAir = false): void {
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) {
        if (x < 0 || x >= W || y < 0 || y >= H) continue;
        if (onlyAir && this.terr[y * W + x]) continue;
        this.terr[y * W + x] = m;
      }
    }
  }

  groundAt(x: number): number {
    const ix = Math.min(W - 1, Math.max(0, Math.round(x)));
    for (let y = 0; y < H; y++) {
      const m = this.terr[y * W + ix];
      if (m === DIRT || m === GRASS || m === TILE) return y;
    }
    return H;
  }

  surfaceAt(x: number): number {
    const ix = Math.min(W - 1, Math.max(0, Math.round(x)));
    for (let y = 0; y < H; y++) if (this.terr[y * W + ix]) return y;
    return H;
  }

  /** Cavidade do tanque enterrado sob o topo de um morro. */
  hollow(xc: number, x0: number, x1: number): void {
    const top = this.surfaceAt(xc);
    for (let x = x0; x <= x1; x++) for (let y = top + 9; y <= top + 24; y++) this.terr[y * W + x] = AIR;
  }
}

function foxhole(h: number[], x: number, dir: number): void {
  for (let dx = -7; dx <= 7; dx++) h[x + dx] = hAt(h, x + dx, 0) + 6 * (1 - (dx * dx) / 56);
  for (let k = 7; k <= 13; k++) {
    const t = (k - 7) / 6;
    h[x + dir * k] = hAt(h, x + dir * k, 0) - 5 * Math.sin(t * Math.PI);
  }
}

function themeHeights(fn: (x: number) => number): number[] {
  const h: number[] = [];
  for (let x = 0; x < W; x++) {
    let y = fn(x);
    if (x < 10) y += (10 - x) * 9;
    if (x > W - 10) y += (x - (W - 10)) * 9;
    h[x] = y;
  }
  return h;
}

function flatBunkerZone(h: number[]): number {
  const hb = hAt(h, 368, 0);
  for (let x = 330; x <= 402; x++) h[x] = hb;
  for (let x = 322; x < 330; x++) h[x] = hAt(h, x, 0) + (hb - hAt(h, x, 0)) * (x - 321) / 9;
  for (let x = 403; x < 412; x++) h[x] = hb + (hAt(h, x, 0) - hb) * (x - 402) / 10;
  return Math.round(hb);
}

const g = (x: number, c: number, w: number): number => Math.exp(-Math.pow((x - c) / w, 2));

function buildSkirmish(b: Builder): void {
  const h: number[] = [];
  for (let x = 0; x < W; x++) {
    let y = 150 + 5 * Math.sin(x * 0.03) + 3 * Math.sin(x * 0.08 + 1.3);
    y -= 52 * g(x, 256, 40); // morro central (lata + tanque enterrado)
    y -= 24 * g(x, 30, 18);
    y -= 24 * g(x, 482, 18); // ninhos de atirador no fundo
    y -= 13 * g(x, 62, 13);
    y -= 13 * g(x, 450, 13); // morrinhos da antiaerea
    if (x < 10) y += (10 - x) * 9;
    if (x > W - 10) y += (x - (W - 10)) * 9;
    h[x] = y;
  }
  // zonas planas dos bunkers
  const hg = hAt(h, 140, 0);
  for (let x = 114; x <= 166; x++) h[x] = hg;
  const ht = hAt(h, 372, 0);
  for (let x = 346; x <= 398; x++) h[x] = ht;
  for (let k = 1; k < 6; k++) {
    h[114 - k] = hAt(h, 114 - k, 0) + (hg - hAt(h, 114 - k, 0)) * (1 - k / 6);
    h[166 + k] = hAt(h, 166 + k, 0) + (hg - hAt(h, 166 + k, 0)) * (1 - k / 6);
    h[346 - k] = hAt(h, 346 - k, 0) + (ht - hAt(h, 346 - k, 0)) * (1 - k / 6);
    h[398 + k] = hAt(h, 398 + k, 0) + (ht - hAt(h, 398 + k, 0)) * (1 - k / 6);
  }
  foxhole(h, 96, 1);
  foxhole(h, 186, 1);
  foxhole(h, 418, -1);
  foxhole(h, 326, -1);
  b.digPond(h, 210, 230);
  b.digPond(h, 282, 302);
  b.fillHeights(h);
  // bunkers espelhados (parede virada p/ o inimigo)
  const gg = Math.round(hg);
  const t = Math.round(ht);
  b.rect(157, 161, gg - 25, gg + 3, STEEL);
  b.rect(118, 161, gg - 25, gg - 22, STEEL);
  b.rect(351, 355, t - 25, t + 3, STEEL);
  b.rect(351, 394, t - 25, t - 22, STEEL);
  // escudos de aco nas trincheiras da frente
  const g2 = b.groundAt(200);
  b.rect(198, 201, g2 - 15, g2 + 3, STEEL);
  const t2 = b.groundAt(312);
  b.rect(311, 314, t2 - 15, t2 + 3, STEEL);
  // tanque enterrado sob o topo do morro
  b.hollow(256, 244, 268);
}

function buildBoss1(b: Builder): void {
  const h: number[] = [];
  for (let x = 0; x < W; x++) {
    let y = 152 + 3 * Math.sin(x * 0.05) + 2 * Math.sin(x * 0.13 + 2);
    y -= 12 * g(x, 75, 55);
    if (x < 10) y += (10 - x) * 9;
    if (x > W - 10) y += (x - (W - 10)) * 9;
    h[x] = y;
  }
  const hb = hAt(h, 410, 0);
  for (let x = 362; x <= 458; x++) h[x] = hb;
  b.digPond(h, 288, 316);
  b.fillHeights(h);
  const base = Math.round(hAt(h, 251, 0));
  b.rect(240, 262, 108, base, DIRT);
  b.rect(240, 262, 108, 110, GRASS);
  b.rect(226, 239, 130, base, DIRT);
  b.rect(226, 239, 130, 132, GRASS);
  b.rect(263, 276, 130, base, DIRT);
  b.rect(263, 276, 130, 132, GRASS);
  const gg = b.groundAt(326);
  b.rect(324, 327, gg - 14, gg - 1, SAND, true);
}

function buildSandbox(b: Builder): void {
  const h = themeHeights(
    (x) =>
      152 +
      8 * Math.sin(x * 0.022) +
      4 * Math.sin(x * 0.07 + 2) -
      44 * g(x, 256, 56) -
      18 * g(x, 38, 22) -
      20 * g(x, 458, 24),
  );
  const s = flatBunkerZone(h);
  b.digPond(h, 306, 330);
  b.fillHeights(h);
  const gS = b.surfaceAt(176);
  b.rect(173, 178, gS - 16, gS + 2, SAND);
  b.hollow(206, 194, 218);
  // castelo de areia do caqui
  b.rect(338, 344, s - 28, s + 2, SAND);
  b.rect(338, 394, s - 26, s - 22, SAND);
  for (let x = 338; x <= 394; x += 6) b.rect(x, x + 2, s - 30, s - 27, SAND);
}

function buildKitchen(b: Builder): void {
  const steps: [number, number][] = [
    [0, 150], [64, 140], [118, 152], [206, 128], [236, 104],
    [278, 128], [306, 150], [336, 150], [404, 134], [470, 150],
  ];
  const base = (x: number): number => {
    let y = 150;
    for (const [sx, sy] of steps) if (x >= sx) y = sy;
    return y;
  };
  const h = themeHeights((x) => {
    let y = base(x);
    for (const [sx] of steps) {
      const d = x - sx;
      if (d >= 0 && d < 8) {
        const prev = base(sx - 1);
        y = prev + (y - prev) * (d / 8);
      }
    }
    return y;
  });
  b.digPond(h, 180, 204);
  b.fillHeights(h);
  b.rect(0, W - 1, 198, H - 1, TILE);
  const s = Math.round(hAt(h, 368, 0));
  b.rect(338, 342, s - 25, s + 3, STEEL);
  b.rect(338, 394, s - 25, s - 22, STEEL);
  const gS = b.surfaceAt(176);
  b.rect(174, 177, gS - 17, gS + 3, STEEL);
}

function buildBedroom(b: Builder): void {
  const h = themeHeights(
    (x) =>
      150 +
      5 * Math.sin(x * 0.04) +
      3 * Math.sin(x * 0.11 + 1) -
      50 * g(x, 256, 48) -
      16 * g(x, 38, 20) -
      22 * g(x, 458, 22),
  );
  const s = flatBunkerZone(h);
  b.digPond(h, 182, 206);
  b.fillHeights(h);
  const gS = b.surfaceAt(176);
  b.rect(172, 178, gS - 18, gS + 2, BRICK);
  b.rect(338, 347, s - 30, s + 2, BRICK);
  b.rect(338, 394, s - 30, s - 25, BRICK);
  b.rect(222, 231, b.surfaceAt(226) - 24, b.surfaceAt(226) + 2, BRICK);
  b.rect(281, 290, b.surfaceAt(285) - 24, b.surfaceAt(285) + 2, BRICK);
}

/**
 * Porta-avioes: piscina de fundo azulejado com dois porta-avioes de plastico,
 * proa contra proa, e agua no meio.
 */
function buildCarrier(b: Builder): void {
  const C = CARRIER;
  b.rect(0, W - 1, C.floor, H - 1, TILE);
  b.ponds.push({ x0: 0, x1: W - 1, level: C.sea, deep: true });
  C.hulls.forEach(([x0, x1], team) => {
    const bow = team === 0 ? x1 : x0;
    const stern = team === 0 ? x0 : x1;
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) {
      // proa afinando por baixo; popa reta com um chanfro
      const fromBow = Math.abs(bow - x);
      const fromStern = Math.abs(x - stern);
      let keel: number = C.keel;
      if (fromBow < 30) keel = Math.round(C.deck + 6 + ((C.keel - C.deck - 6) * fromBow) / 30);
      if (fromStern < 6) keel = Math.min(keel, C.keel - (6 - fromStern) * 2);
      b.rect(x, x, C.deck, keel, HULL);
    }
  });
  for (const [x0, x1, hgt] of C.islands) {
    b.rect(x0, x1, C.deck - hgt, C.deck - 1, HULL);
    // mastro de antena
    b.rect(Math.round((x0 + x1) / 2), Math.round((x0 + x1) / 2) + 1, C.deck - hgt - 8, C.deck - hgt - 1, STEEL);
  }
}

/**
 * Mesa de jantar: tampo de madeira com toalha xadrez, pernas, pratos de
 * porcelana, copos de vidro (da para entrar e se proteger) e saleiros de aco.
 * Embaixo do tampo so ha o chao da cozinha, longe: quem cai esta fora.
 */
function buildMesa(b: Builder): void {
  const T = TABLE;
  // chao da cozinha la embaixo
  b.rect(0, W - 1, H - 10, H - 1, TILE);
  // pernas
  for (const [x0, x1] of T.legs) b.rect(x0, x1, T.under, H - 11, DIRT);
  // tampo: madeira, com a toalha por cima e caindo um pouco pelas bordas
  b.rect(T.x0, T.x1, T.top + 3, T.under, DIRT);
  b.rect(T.x0, T.x1, T.top, T.top + 2, GRASS);
  b.rect(T.x0 - 2, T.x0 - 1, T.top, T.top + 14, GRASS);
  b.rect(T.x1 + 1, T.x1 + 2, T.top, T.top + 14, GRASS);
  // pratos: fundo raso e aba mais alta
  for (const [cx, r] of T.plates) {
    for (let x = cx - r; x <= cx + r; x++) {
      const k = Math.abs(x - cx) / r;
      const hgt = k > 0.78 ? 4 : 2;
      b.rect(x, x, T.top - hgt, T.top - 1, PLATE);
    }
  }
  // copos: paredes de 2 px e fundo de 2 px, ocos por dentro
  for (const cx of T.cups) {
    b.rect(cx - 6, cx - 5, T.top - 20, T.top - 1, GLASS);
    b.rect(cx + 4, cx + 5, T.top - 20, T.top - 1, GLASS);
    b.rect(cx - 6, cx + 5, T.top - 2, T.top - 1, GLASS);
  }
  // saleiro e pimenteiro
  for (const cx of T.shakers) {
    b.rect(cx - 4, cx + 3, T.top - 14, T.top - 1, STEEL);
    b.rect(cx - 3, cx + 2, T.top - 17, T.top - 15, STEEL);
  }
}

/**
 * Banheira: armarios de madeira dos lados, banheira de porcelana no meio com
 * agua (a lagoa 0, que sobe e desce) e o pedestal da saboneteira no centro.
 */
function buildBath(b: Builder): void {
  const T = BATHTUB;
  b.rect(0, W - 1, T.floor, H - 1, TILE);
  // armarios encostados na banheira
  b.rect(0, T.x0 - 1, T.shelf, T.floor - 1, WOOD);
  b.rect(T.x1 + 1, W - 1, T.shelf, T.floor - 1, WOOD);
  b.rect(0, T.x0 - 1, T.shelf, T.shelf + 1, CLOTH);
  b.rect(T.x1 + 1, W - 1, T.shelf, T.shelf + 1, CLOTH);
  // banheira: paredes, borda e fundo
  b.rect(T.x0, T.x0 + T.wall - 1, T.rim, T.floor - 1, PLATE);
  b.rect(T.x1 - T.wall + 1, T.x1, T.rim, T.floor - 1, PLATE);
  b.rect(T.x0, T.x1, T.bottom, T.floor - 1, PLATE);
  // pedestal da saboneteira
  const [s0, s1, st] = T.stand;
  b.rect(s0, s1, st, T.bottom - 1, PLATE);
  // sabonetes nos armarios e na saboneteira
  b.rect(58, 72, T.shelf - 5, T.shelf - 1, SOAP);
  b.rect(440, 454, T.shelf - 5, T.shelf - 1, SOAP);
  b.rect(s0 + 4, s1 - 4, st - 3, st - 1, SOAP);
  b.ponds.push({ x0: T.x0 + T.wall, x1: T.x1 - T.wall, level: BATH.start, deep: true });
}

/** Jardim na chuva: relevo do quintal, pocas, lama nos canteiros. */
function buildGarden(b: Builder): void {
  const h = themeHeights(
    (x) => 150 + 6 * Math.sin(x * 0.025) + 3 * Math.sin(x * 0.09 + 1) - 40 * g(x, 256, 40) - 18 * g(x, 40, 20) - 18 * g(x, 472, 20),
  );
  b.digPond(h, 196, 214);
  b.digPond(h, 298, 316);
  b.fillHeights(h);
  b.hollow(256, 244, 268);
  // lama: os canteiros viram barro nos primeiros pixels
  for (const [x0, x1] of [
    [118, 172],
    [340, 394],
  ] as const) {
    for (let x = x0; x <= x1; x++) {
      const top = b.surfaceAt(x);
      b.rect(x, x, top, top + 6, MUD);
    }
  }
}

/** Trenzinho: tapete plano, caixas de brinquedo nos cantos e o tunel de terra no meio. */
function buildTrain(b: Builder): void {
  const T = TRACK;
  const h = themeHeights((x) => T.y - 46 * g(x, 256, 34) * (x >= T.tunnel[0] && x <= T.tunnel[1] ? 1 : 0));
  b.fillHeights(h);
  // tunel: o trem e os soldados passam por baixo do morro
  b.rect(T.tunnel[0] - 4, T.tunnel[1] + 4, T.y - 20, T.y - 1, AIR);
  // caixas de brinquedo
  b.rect(0, T.x0 - 1, 128, T.y - 1, WOOD);
  b.rect(T.x1 + 1, W - 1, 128, T.y - 1, WOOD);
  b.rect(0, T.x0 - 1, 128, 129, CLOTH);
  b.rect(T.x1 + 1, W - 1, 128, 129, CLOTH);
  // blocos de montar como trincheira no tapete
  b.rect(124, 133, T.y - 18, T.y - 1, BRICK);
  b.rect(379, 388, T.y - 18, T.y - 1, BRICK);
}

/** Festa: toalha da mesa, bolo de dois andares, embrulhos de presente. */
function buildParty(b: Builder): void {
  const C = CAKE_AT;
  b.fillHeights(themeHeights(() => C.floor));
  b.rect(C.x0, C.x1, C.top, C.floor - 1, CAKE);
  const [t0, t1, tt] = C.tier;
  b.rect(t0, t1, tt, C.top - 1, CAKE);
  // caixas embrulhadas (cobertura)
  b.rect(84, 99, C.floor - 16, C.floor - 1, BRICK);
  b.rect(413, 428, C.floor - 16, C.floor - 1, BRICK);
}

/**
 * Escrivaninha: pilhas de livros nos cantos, ponte de lapis e de regua ate o
 * porta-lapis do meio, poças de cola na mesa.
 */
function buildDesk(b: Builder): void {
  const D = DESK;
  b.fillHeights(themeHeights(() => D.floor));
  // livros
  b.rect(8, 92, D.books, D.floor - 1, CLOTH);
  b.rect(420, 504, D.books, D.floor - 1, CLOTH);
  // porta-lapis de metal, oco
  const [c0, c1] = D.cup;
  b.rect(c0, c0 + 3, D.books, D.floor - 1, STEEL);
  b.rect(c1 - 3, c1, D.books, D.floor - 1, STEEL);
  // lapis (esquerda) e regua (direita) de ponte
  b.rect(93, c0 - 1, D.books, D.books + 3, WOOD);
  b.rect(c1 + 1, 419, D.books, D.books + 3, WOOD);
  // cola derramada
  b.rect(140, 176, D.floor, D.floor + 2, GLUE);
  b.rect(336, 372, D.floor, D.floor + 2, GLUE);
}

/** Teia em losango: so os fios sao teia, o soldado passa por entre eles. */
function web(b: Builder, x0: number, x1: number, y0: number, y1: number): void {
  for (let x = x0; x <= x1; x++) {
    for (let y = y0; y <= y1; y++) {
      if ((x + y) % 7 === 0 || (x - y + 700) % 7 === 0) b.rect(x, x, y, y, WEB, true);
    }
  }
}

/** Sotao: assoalho, caixas velhas, bau no meio e teias. */
function buildAttic(b: Builder): void {
  b.fillHeights(themeHeights(() => 166));
  b.rect(96, 140, 126, 165, WOOD);
  b.rect(372, 416, 126, 165, WOOD);
  b.rect(228, 284, 136, 165, WOOD);
  // tampas de papelao: da para ficar em cima
  b.rect(96, 140, 126, 127, CLOTH);
  b.rect(372, 416, 126, 127, CLOTH);
  b.rect(228, 284, 136, 137, CLOTH);
  web(b, 150, 190, 108, 165);
  web(b, 322, 362, 108, 165);
}

/** Casa na arvore: chao la embaixo, tronco no meio, casinhas e galhos de madeira. */
function buildTree(b: Builder): void {
  const T = TREE;
  b.fillHeights(themeHeights((x) => T.ground + 2 * Math.sin(x * 0.05)));
  const [k0, k1] = T.trunk;
  b.rect(k0, k1, T.top, T.ground + 2, WOOD);
  // casinhas: assoalho de tabua (piso), mastro e parede de fora
  b.rect(16, 120, T.deck, T.deck + 5, DIRT);
  b.rect(392, 496, T.deck, T.deck + 5, DIRT);
  b.rect(64, 68, T.deck + 6, T.ground + 2, WOOD);
  b.rect(444, 448, T.deck + 6, T.ground + 2, WOOD);
  b.rect(16, 19, T.deck - 14, T.deck - 1, WOOD);
  b.rect(493, 496, T.deck - 14, T.deck - 1, WOOD);
  // galhos
  b.rect(120, k0 - 1, T.branch, T.branch + 4, DIRT);
  b.rect(k1 + 1, 392, T.branch, T.branch + 4, DIRT);
  b.rect(160, k0 - 1, T.high, T.high + 3, DIRT);
  b.rect(k1 + 1, 352, T.high, T.high + 3, DIRT);
}

/** Garagem: piso de cimento, caixa de ferramentas, bancada, pneus e oleo. */
function buildGarage(b: Builder): void {
  b.fillHeights(themeHeights(() => 176));
  b.rect(112, 156, 140, 175, STEEL);
  b.rect(126, 142, 134, 135, STEEL);
  b.rect(340, 424, 128, 133, WOOD);
  b.rect(342, 346, 134, 175, WOOD);
  b.rect(418, 422, 134, 175, WOOD);
  b.rect(52, 66, 150, 175, RUBBER);
  b.rect(456, 470, 150, 175, RUBBER);
  for (const [x0, x1] of [
    [180, 226],
    [286, 332],
  ] as const) {
    b.rect(x0, x1, 176, 178, OIL);
  }
}

const BUILDERS: Record<MapId, (b: Builder) => void> = {
  quintal: buildSkirmish,
  areia: buildSandbox,
  cozinha: buildKitchen,
  quarto: buildBedroom,
  boss1: buildBoss1,
  porta: buildCarrier,
  mesa: buildMesa,
  banheira: buildBath,
  jardim: buildGarden,
  trem: buildTrain,
  festa: buildParty,
  escrivaninha: buildDesk,
  sotao: buildAttic,
  arvore: buildTree,
  garagem: buildGarage,
};

/** Monta o terreno do mapa exatamente como o MVP. */
export function buildMvpLevel(id: MapId): Built {
  const b = new Builder();
  BUILDERS[id](b);
  return { terrain: b.terr, ponds: b.ponds };
}
