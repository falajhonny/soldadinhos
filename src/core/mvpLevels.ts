/**
 * Montagem dos mapas traduzida linha a linha do MVP (buildSkirmish, buildBoss1,
 * buildSandbox, buildKitchen, buildBedroom). Assim o relevo, os bunkers, as
 * lagoas e as cavidades saem pixel a pixel iguais ao jogo original.
 */

import { WORLD_H as H, WORLD_W as W } from '../data/constants';
import { AIR, BRICK, DIRT, GLASS, GRASS, HULL, PLATE, SAND, STEEL, TILE, type Material } from '../data/materials';
import { CARRIER } from '../data/carrier';
import { TABLE, type MapId } from '../data/maps';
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

const BUILDERS: Record<MapId, (b: Builder) => void> = {
  quintal: buildSkirmish,
  areia: buildSandbox,
  cozinha: buildKitchen,
  quarto: buildBedroom,
  boss1: buildBoss1,
  porta: buildCarrier,
  mesa: buildMesa,
};

/** Monta o terreno do mapa exatamente como o MVP. */
export function buildMvpLevel(id: MapId): Built {
  const b = new Builder();
  BUILDERS[id](b);
  return { terrain: b.terr, ponds: b.ponds };
}
