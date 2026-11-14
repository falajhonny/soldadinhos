/**
 * Gera o atlas de sprites a partir das folhas em art/sheets.
 *
 *   node scripts/sprites.mjs            -> public/sprites/atlas.png + src/render/spriteAtlas.ts
 *                                          (+ public/ui/*.png e public/ui/icons.png + src/ui/iconAtlas.ts)
 *   node scripts/sprites.mjs --debug D  -> tambem grava em D uma prancha de conferencia por folha
 *
 * Usa o Chromium do Playwright so como "editor de imagem": acha a grade preta de
 * cada folha, apaga o fundo (magenta, lilas e cinza quadriculado), tira os
 * rotulos de texto, recorta, reduz cada desenho para o tamanho do jogo e monta
 * tudo num atlas so. Os parametros de cada folha ficam em art/sheets.json.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CFG = JSON.parse(readFileSync(join(ROOT, 'art/sheets.json'), 'utf8'));
const di = process.argv.indexOf('--debug');
const DEBUG = di > 0 ? resolve(process.argv[di + 1]) : null;

/* ------------------------------------------------------------ no navegador */

/** Tudo isto roda dentro da pagina (canvas). */
async function inPage({ sheets, scale, debug }) {
  const load = (src) =>
    new Promise((ok, bad) => {
      const im = new Image();
      im.onload = () => ok(im);
      im.onerror = bad;
      im.src = src;
    });

  /** Fundo: magenta/lilas (vermelho e azul bem acima do verde) ou cinza claro. */
  // folhas so de magenta puro (explosoes com aneis brancos) usam um corte mais duro
  let PT = 25;
  const purple = (r, g, b) => r > g + PT && b > g + PT;
  const grayBg = (r, g, b) => Math.max(r, g, b) - Math.min(r, g, b) <= 30 && (r + g + b) / 3 >= 105;

  function grid(d, W, H) {
    const dark = (i) => d[i] + d[i + 1] + d[i + 2] < 210;
    const runs = (arr, thr) => {
      const out = [];
      let s = -1;
      for (let i = 0; i <= arr.length; i++) {
        const on = i < arr.length && arr[i] > thr;
        if (on && s < 0) s = i;
        if (!on && s >= 0) {
          // linha da grade e fina; faixa grossa escura e desenho
          if (i - s <= 10) out.push([s, i - 1]);
          s = -1;
        }
      }
      return out;
    };
    const rowD = [];
    for (let y = 0; y < H; y++) {
      let n = 0;
      for (let x = 0; x < W; x++) if (dark((y * W + x) * 4)) n++;
      rowD.push(n / W);
    }
    const cuts = (lines, max) => {
      const b = [];
      let prev = 0;
      for (const [a, z] of lines) {
        if (a - prev > 40) b.push([prev, a - 1]);
        prev = z + 1;
      }
      if (max - prev > 40) b.push([prev, max - 1]);
      return b;
    };
    const cells = [];
    for (const [y0, y1] of cuts(runs(rowD, 0.8), H)) {
      const colD = [];
      for (let x = 0; x < W; x++) {
        let n = 0;
        for (let y = y0; y <= y1; y++) if (dark((y * W + x) * 4)) n++;
        colD.push(n / (y1 - y0 + 1));
      }
      const row = [];
      for (const [x0, x1] of cuts(runs(colD, 0.9), W)) row.push({ x0: x0 + 3, y0: y0 + 3, x1: x1 - 3, y1: y1 - 3 });
      cells.push(row);
    }
    return cells;
  }

  /** Cor de fundo extra da folha (ex.: pele atras dos olhos), apagada a partir da borda. */
  let KEY = null;
  const keyed = (r, g, b) => KEY !== null && Math.max(Math.abs(r - KEY[0]), Math.abs(g - KEY[1]), Math.abs(b - KEY[2])) <= KEY[3];
  /** Recorte sem aparar: o quadro guarda o tamanho da caixa (encaixe conhecido). */
  let NOTRIM = false;
  /** Folha so com fundo magenta: o cinza claro e desenho (chave inglesa), nunca fundo. */
  let NOGRAY = false;

  /** Recorta uma celula: tira o fundo e os rotulos; devolve RGBA aparado. */
  function cut(d, W, c, label, lines) {
    const w = c.x1 - c.x0 + 1;
    const h = c.y1 - c.y0 + 1;
    const px = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const s = ((c.y0 + y) * W + c.x0 + x) * 4;
        const o = (y * w + x) * 4;
        px[o] = d[s];
        px[o + 1] = d[s + 1];
        px[o + 2] = d[s + 2];
        px[o + 3] = 255;
      }
    }
    if (lines) inpaint(px, w, h);
    const bg = new Uint8Array(w * h);
    const gray = (i) => grayBg(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]);
    // so usa o cinza como fundo se a borda da celula tem cinza (senao o branco
    // dos misseis e do kit medico some junto)
    let nb = 0;
    let ng = 0;
    for (let x = 0; x < w; x++) for (const y of [0, h - 1]) {
      nb++;
      if (gray(y * w + x)) ng++;
    }
    for (let y = 0; y < h; y++) for (const x of [0, w - 1]) {
      nb++;
      if (gray(y * w + x)) ng++;
    }
    const useGray = !NOGRAY && PT < 60 && ng / nb > 0.02;
    const isBg = (i) => {
      const o = i * 4;
      return purple(px[o], px[o + 1], px[o + 2]) || (useGray && gray(i)) || keyed(px[o], px[o + 1], px[o + 2]);
    };
    // inundacao a partir da borda
    const st = [];
    for (let x = 0; x < w; x++) st.push(x, (h - 1) * w + x);
    for (let y = 0; y < h; y++) st.push(y * w, y * w + w - 1);
    while (st.length) {
      const i = st.pop();
      if (bg[i] || !isBg(i)) continue;
      bg[i] = 1;
      const x = i % w;
      if (x > 0) st.push(i - 1);
      if (x < w - 1) st.push(i + 1);
      if (i >= w) st.push(i - w);
      if (i < w * (h - 1)) st.push(i + w);
    }
    // magenta preso por dentro (entre braco e corpo, cordas...) tambem e fundo;
    // a franja escura entre o magenta e o contorno vira contorno
    for (let i = 0; i < w * h; i++) {
      const o = i * 4;
      if (bg[i] || !purple(px[o], px[o + 1], px[o + 2])) continue;
      const lum = (px[o] + px[o + 1] + px[o + 2]) / 3;
      if (lum < 95) {
        const v = Math.round(Math.min(px[o], px[o + 2], 60) * 0.5);
        px[o] = v;
        px[o + 1] = v;
        px[o + 2] = v;
      } else bg[i] = 1;
    }
    // franja clara do fundo colada no desenho: mistura de magenta -> apaga
    for (let i = 0; i < w * h; i++) {
      if (bg[i]) continue;
      const o = i * 4;
      const [r, g, b] = [px[o], px[o + 1], px[o + 2]];
      const x = i % w;
      const edge = (x > 0 && bg[i - 1] === 1) || (x < w - 1 && bg[i + 1] === 1) || (i >= w && bg[i - w] === 1) || (i < w * (h - 1) && bg[i + w] === 1);
      if (edge && r > g + 12 && b > g + 12 && (r + b) / 2 > 110) bg[i] = 2;
    }
    if (useGray) {
      // quadradinhos cinza-claros presos entre as linhas da grade ou entre as pernas
      const lightGray = (i) => {
        const o = i * 4;
        const a = (px[o] + px[o + 1] + px[o + 2]) / 3;
        return !bg[i] && gray(i) && a >= 165 && a <= 225;
      };
      const seen = new Uint8Array(w * h);
      for (let i0 = 0; i0 < w * h; i0++) {
        if (seen[i0] || !lightGray(i0)) continue;
        const reg = [];
        const s3 = [i0];
        seen[i0] = 1;
        while (s3.length) {
          const i = s3.pop();
          reg.push(i);
          const x = i % w;
          for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
            if (j < 0 || j >= w * h || seen[j] || !lightGray(j)) continue;
            seen[j] = 1;
            s3.push(j);
          }
        }
        if (reg.length >= 60) for (const i of reg) bg[i] = 1;
      }
      // sobras das linhas escuras da grade: cinza neutro com fundo dos dois lados
      for (let pass = 0; pass < 2; pass++) {
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const i = y * w + x;
            if (bg[i]) continue;
            const o = i * 4;
            const mx = Math.max(px[o], px[o + 1], px[o + 2]);
            const mn = Math.min(px[o], px[o + 1], px[o + 2]);
            if (mx - mn > 16 || (px[o] + px[o + 1] + px[o + 2]) / 3 > 120) continue;
            const side = (dx, dy) => {
              for (let k = 1; k <= 3; k++) {
                const xx = x + dx * k;
                const yy = y + dy * k;
                if (xx < 0 || yy < 0 || xx >= w || yy >= h) return true;
                if (bg[yy * w + xx]) return true;
              }
              return false;
            };
            if ((side(-1, 0) && side(1, 0)) || (side(0, -1) && side(0, 1))) bg[i] = 1;
          }
        }
      }
    }
    // componentes: tira os rotulos e os farelos
    const comp = new Int32Array(w * h).fill(-1);
    const keep = new Uint8Array(w * h);
    let n = 0;
    for (let i0 = 0; i0 < w * h; i0++) {
      if (bg[i0] || comp[i0] >= 0) continue;
      const list = [];
      const s2 = [i0];
      comp[i0] = n;
      let bx0 = w;
      let by0 = h;
      let bx1 = 0;
      let by1 = 0;
      while (s2.length) {
        const i = s2.pop();
        list.push(i);
        const x = i % w;
        const y = (i / w) | 0;
        if (x < bx0) bx0 = x;
        if (x > bx1) bx1 = x;
        if (y < by0) by0 = y;
        if (y > by1) by1 = y;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx;
            const yy = y + dy;
            if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
            const j = yy * w + xx;
            if (!bg[j] && comp[j] < 0) {
              comp[j] = n;
              s2.push(j);
            }
          }
        }
      }
      n++;
      let drop = list.length < 8;
      const top = label && (label.side === 'top' || label.side === 'both');
      const bot = label && (label.side === 'bottom' || label.side === 'both');
      if (top && by1 < label.h && by1 - by0 < 45) drop = true;
      if (bot && by0 > h - (label.hb ?? label.h) && by1 - by0 < 45) drop = true;
      if (!drop) for (const i of list) keep[i] = 1;
    }
    let x0 = w;
    let y0 = h;
    let x1 = -1;
    let y1 = -1;
    for (let i = 0; i < w * h; i++) {
      if (!keep[i]) continue;
      const x = i % w;
      const y = (i / w) | 0;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    if (x1 < 0) return null;
    if (NOTRIM) {
      x0 = 0;
      y0 = 0;
      x1 = w - 1;
      y1 = h - 1;
    }
    const tw = x1 - x0 + 1;
    const th = y1 - y0 + 1;
    const out = new Uint8ClampedArray(tw * th * 4);
    for (let y = 0; y < th; y++) {
      for (let x = 0; x < tw; x++) {
        const i = (y + y0) * w + x + x0;
        const o = (y * tw + x) * 4;
        if (!keep[i]) continue;
        out[o] = px[i * 4];
        out[o + 1] = px[i * 4 + 1];
        out[o + 2] = px[i * 4 + 2];
        out[o + 3] = 255;
      }
    }
    return { w: tw, h: th, px: out, ox: x0, oy: y0 };
  }

  /**
   * Linhas pretas da grade que atravessam um desenho (o jato de fogo passa por
   * cima delas): troca cada pixel da linha pela mistura dos vizinhos dos dois lados.
   */
  function inpaint(px, w, h) {
    const dark = (x, y) => {
      const o = (y * w + x) * 4;
      return px[o] + px[o + 1] + px[o + 2] < 240;
    };
    const fix = (len, span, at) => {
      // at(i, k) -> indice do pixel; i ao longo da linha, k atravessando
      for (let k = 0; k < span; k++) {
        let n = 0;
        for (let i = 0; i < len; i++) if (dark(...at(i, k))) n++;
        if (n < len * 0.85) continue;
        let k1 = k;
        while (k1 + 1 < span) {
          let m = 0;
          for (let i = 0; i < len; i++) if (dark(...at(i, k1 + 1))) m++;
          if (m < len * 0.6) break;
          k1++;
        }
        if (k1 - k > 8) continue;
        const a = Math.max(0, k - 2);
        const b = Math.min(span - 1, k1 + 2);
        for (let i = 0; i < len; i++) {
          const [ax, ay] = at(i, a);
          const [bx, by] = at(i, b);
          const oa = (ay * w + ax) * 4;
          const ob = (by * w + bx) * 4;
          for (let q = k; q <= k1; q++) {
            const t = (q - a) / (b - a || 1);
            const [qx, qy] = at(i, q);
            const o = (qy * w + qx) * 4;
            for (let ch = 0; ch < 3; ch++) px[o + ch] = px[oa + ch] + (px[ob + ch] - px[oa + ch]) * t;
          }
        }
        k = k1;
      }
    };
    fix(h, w, (i, k) => [k, i]);
    fix(w, h, (i, k) => [i, k]);
  }

  /** Reduz por media de area (so dos pixels cheios) e corta o alfa no meio. */
  function shrink(s, k) {
    const tw = Math.max(1, Math.round(s.w * k));
    const th = Math.max(1, Math.round(s.h * k));
    const out = new Uint8ClampedArray(tw * th * 4);
    const fx = s.w / tw;
    const fy = s.h / th;
    for (let y = 0; y < th; y++) {
      for (let x = 0; x < tw; x++) {
        let r = 0;
        let g = 0;
        let b = 0;
        let a = 0;
        let tot = 0;
        const sx0 = x * fx;
        const sy0 = y * fy;
        for (let yy = Math.floor(sy0); yy < Math.ceil(sy0 + fy); yy++) {
          const wy = Math.min(yy + 1, sy0 + fy) - Math.max(yy, sy0);
          for (let xx = Math.floor(sx0); xx < Math.ceil(sx0 + fx); xx++) {
            const wx = Math.min(xx + 1, sx0 + fx) - Math.max(xx, sx0);
            const wgt = wx * wy;
            if (wgt <= 0 || xx >= s.w || yy >= s.h) continue;
            const o = (yy * s.w + xx) * 4;
            tot += wgt;
            if (s.px[o + 3]) {
              r += s.px[o] * wgt;
              g += s.px[o + 1] * wgt;
              b += s.px[o + 2] * wgt;
              a += wgt;
            }
          }
        }
        const o = (y * tw + x) * 4;
        if (a / tot >= 0.45) {
          out[o] = r / a;
          out[o + 1] = g / a;
          out[o + 2] = b / a;
          out[o + 3] = 255;
        }
      }
    }
    return { w: tw, h: th, px: out };
  }

  /** Plastico verde (ou oliva): o verde manda. */
  const green = (p, o) => p[o + 3] && p[o + 1] > p[o] + 30 && p[o + 1] > p[o + 2] + 25;

  /**
   * Pontos de encaixe: no braco, o ombro (a ponta verde mais a esquerda); no
   * soldado, o meio do capacete e o meio da base.
   */
  function measure(name, s) {
    const at = (x, y) => (y * s.w + x) * 4;
    if (name.startsWith('arm-')) {
      let minX = s.w;
      let maxX = 0;
      for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (green(s.px, at(x, y))) {
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
      }
      const lim = minX + Math.max(2, (maxX - minX) * 0.12);
      let sx = 0;
      let sy = 0;
      let n = 0;
      for (let y = 0; y < s.h; y++) for (let x = minX; x <= lim; x++) if (green(s.px, at(x, y))) {
        sx += x;
        sy += y;
        n++;
      }
      return { pivot: [Math.round(sx / n), Math.round(sy / n)] };
    }
    // capacete: as primeiras linhas com verde; base: as ultimas
    let top = -1;
    let hx = 0;
    for (let y = 0; y < s.h && top < 0; y++) {
      let a = s.w;
      let b = -1;
      for (let x = 0; x < s.w; x++) if (green(s.px, at(x, y))) {
        a = Math.min(a, x);
        b = Math.max(b, x);
      }
      if (b >= 0) {
        top = y;
        // desce 3 linhas para pegar a largura do capacete
        let a2 = s.w;
        let b2 = -1;
        for (let x = 0; x < s.w; x++) if (green(s.px, at(x, Math.min(s.h - 1, y + 3)))) {
          a2 = Math.min(a2, x);
          b2 = Math.max(b2, x);
        }
        hx = Math.round((a2 + b2) / 2);
      }
    }
    let fa = s.w;
    let fb = -1;
    for (let y = s.h - 3; y < s.h; y++) for (let x = 0; x < s.w; x++) if (s.px[at(x, y) + 3]) {
      fa = Math.min(fa, x);
      fb = Math.max(fb, x);
    }
    return { head: [hx, Math.max(0, top)], foot: Math.round((fa + fb) / 2) };
  }

  const toCanvas = (s) => {
    const c = document.createElement('canvas');
    c.width = s.w;
    c.height = s.h;
    c.getContext('2d').putImageData(new ImageData(s.px, s.w, s.h), 0, 0);
    return c;
  };

  const sprites = [];
  const debugOut = {};
  /** Pecas da interface HTML: cada uma vira um PNG proprio (border-image do CSS). */
  const ui = {};
  /** Icones do HTML (out: 'icons'): retratos, itens e insignias numa folha so. */
  const icons = [];
  for (const sh of sheets) {
    const im = await load(sh.src);
    const c = document.createElement('canvas');
    c.width = im.width;
    c.height = im.height;
    const g = c.getContext('2d');
    g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, im.width, im.height).data;
    PT = sh.strict ? 60 : 25;
    KEY = sh.key ?? null;
    NOTRIM = !!sh.notrim;
    NOGRAY = !!sh.nogray;
    // pinta regioes da folha antes do recorte: [x0, y0, x1, y1, de, tolerancia, para]
    //   de: [r,g,b] (com a tolerancia por canal) ou um numero (verde abaixo dele = mais escuro que a pele)
    //   para: [r,g,b] ou 'h' (mistura as cores dos dois lados da linha, segue o degrade da pele)
    for (const [rx0, ry0, rx1, ry1, from, tol, to] of sh.recolor ?? []) {
      const hit = (o) =>
        typeof from === 'number'
          ? d[o + 1] < from
          : Math.max(Math.abs(d[o] - from[0]), Math.abs(d[o + 1] - from[1]), Math.abs(d[o + 2] - from[2])) <= tol;
      for (let y = ry0; y <= ry1; y++) {
        if (to !== 'h') {
          for (let x = rx0; x <= rx1; x++) {
            const o = (y * im.width + x) * 4;
            if (!hit(o)) continue;
            d[o] = to[0];
            d[o + 1] = to[1];
            d[o + 2] = to[2];
          }
          continue;
        }
        let x = rx0;
        while (x <= rx1) {
          if (!hit((y * im.width + x) * 4)) {
            x++;
            continue;
          }
          let e = x;
          while (e + 1 <= rx1 && hit((y * im.width + e + 1) * 4)) e++;
          // 2 px de folga dos dois lados: pula a franja do JPEG
          const a = (y * im.width + Math.max(0, x - 3)) * 4;
          const b = (y * im.width + Math.min(im.width - 1, e + 3)) * 4;
          for (let q = x - 2; q <= e + 2; q++) {
            if (q < 0 || q >= im.width) continue;
            const t = (q - (x - 3)) / (e + 3 - (x - 3));
            const o = (y * im.width + q) * 4;
            for (let ch = 0; ch < 3; ch++) d[o + ch] = d[a + ch] + (d[b + ch] - d[a + ch]) * t;
          }
          x = e + 3;
        }
      }
    }
    // apaga regioes (vira fundo magenta): 'all' tudo; 'greendark' so verde e contorno escuro
    for (const [rx0, ry0, rx1, ry1, mode] of sh.erase ?? []) {
      for (let y = ry0; y <= ry1; y++) for (let x = rx0; x <= rx1; x++) {
        const o = (y * im.width + x) * 4;
        const [r, gg, b] = [d[o], d[o + 1], d[o + 2]];
        const hit = mode === 'all' || (gg > r + 20 && gg > b + 10) || r + gg + b < 200;
        if (!hit) continue;
        d[o] = 255;
        d[o + 1] = 0;
        d[o + 2] = 255;
      }
    }
    const cells = grid(d, im.width, im.height);
    const got = [];
    for (const [name, x0, y0, x1, y1] of sh.boxes ?? []) {
      const s = cut(d, im.width, { x0, y0, x1, y1 }, sh.label, sh.lines);
      if (!s) throw new Error(`${sh.file}: caixa vazia ${name}`);
      got.push({ name, s });
    }
    // texturas: recorte cru, sem tirar fundo
    for (const [name, x0, y0, x1, y1] of sh.raw ?? []) {
      const w = x1 - x0;
      const h = y1 - y0;
      const px = new Uint8ClampedArray(w * h * 4);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const s2 = ((y0 + y) * im.width + x0 + x) * 4;
        const o = (y * w + x) * 4;
        px[o] = d[s2];
        px[o + 1] = d[s2 + 1];
        px[o + 2] = d[s2 + 2];
        // o roxo do fundo (entre as folhas da grama) vira transparente
        px[o + 3] = d[s2] > d[s2 + 1] + 60 && d[s2 + 2] > d[s2 + 1] + 60 ? 0 : 255;
      }
      got.push({ name, s: { w, h, px } });
    }
    (sh.names ?? []).forEach((row, ri) => {
      row.forEach((name, ci) => {
        if (!name) return;
        const cell = cells[ri] && cells[ri][ci];
        if (!cell) throw new Error(`${sh.file}: sem celula ${ri},${ci} (${cells.map((r) => r.length).join(',')})`);
        const s = cut(d, im.width, cell, sh.label);
        if (!s) throw new Error(`${sh.file}: celula vazia ${name} ${JSON.stringify(cell)} grade ${JSON.stringify(cells.map((r) => r.map((q) => [q.x0, q.y0, q.x1, q.y1])))}`);
        got.push({ name, s });
      });
    });
    for (const { name, s } of got) {
      const k = scale[name] ?? scale[sh.group] ?? 0.25;
      const r = shrink(s, k);
      if (sh.out === 'icons') icons.push({ name, w: r.w, h: r.h, px: r.px });
      else if (sh.out) ui[name] = toCanvas(r).toDataURL('image/png');
      else sprites.push({ name, w: r.w, h: r.h, px: r.px, meta: measure(name, r) });
    }
    if (debug) {
      // prancha: cada recorte em tamanho real + reduzido, em xadrez
      const cw = 260;
      const chh = 230;
      const cols = 5;
      const rows = Math.ceil(got.length / cols);
      const dc = document.createElement('canvas');
      dc.width = cols * cw;
      dc.height = rows * chh;
      const dg = dc.getContext('2d');
      for (let y = 0; y < dc.height; y += 8) for (let x = 0; x < dc.width; x += 8) {
        dg.fillStyle = (x + y) % 16 ? '#9ab' : '#cde';
        dg.fillRect(x, y, 8, 8);
      }
      got.forEach(({ name, s }, i) => {
        const X = (i % cols) * cw;
        const Y = Math.floor(i / cols) * chh;
        const k = Math.min(1, (cw - 70) / s.w, (chh - 20) / s.h);
        dg.imageSmoothingEnabled = true;
        dg.drawImage(toCanvas(s), X + 2, Y + 16, s.w * k, s.h * k);
        const sp = sprites.find((q) => q.name === name) ?? (() => {
          const k = scale[name] ?? scale[sh.group] ?? 0.25;
          return shrink(s, k);
        })();
        dg.imageSmoothingEnabled = false;
        dg.drawImage(toCanvas(sp), X + cw - 66, Y + 16, sp.w * 2, sp.h * 2);
        dg.fillStyle = '#000';
        dg.font = '12px sans-serif';
        dg.fillText(`${name} ${sp.w}x${sp.h}`, X + 2, Y + 12);
        dg.strokeStyle = '#000';
        dg.strokeRect(X + 0.5, Y + 0.5, cw - 1, chh - 1);
      });
      // a mesma folha pode aparecer em mais de uma entrada (grupos diferentes)
      debugOut[debugOut[sh.file] ? sh.file.replace('.jpg', `-${sh.group}.jpg`) : sh.file] = dc.toDataURL('image/png');
    }
  }

  /** Empacota em prateleiras; devolve o PNG e os quadros. */
  const pack = (list, AW, gap) => {
    list.sort((a, b) => b.h - a.h);
    let x = 0;
    let y = 0;
    let rowH = 0;
    const frames = {};
    for (const s of list) {
      if (x + s.w + gap > AW) {
        x = 0;
        y += rowH + gap;
        rowH = 0;
      }
      frames[s.name] = { x, y, w: s.w, h: s.h, meta: s.meta };
      s.at = [x, y];
      x += s.w + gap;
      rowH = Math.max(rowH, s.h);
    }
    const ac = document.createElement('canvas');
    ac.width = AW;
    ac.height = Math.max(1, y + rowH);
    const ag = ac.getContext('2d');
    for (const s of list) ag.putImageData(new ImageData(s.px, s.w, s.h), s.at[0], s.at[1]);
    return { png: ac.toDataURL('image/png'), frames };
  };
  const atlas = pack(sprites, 1024, 1);
  // icones com 2 px de folga: o navegador nao puxa a cor do vizinho ao ampliar
  const iconSheet = icons.length ? pack(icons, 512, 2) : null;
  return { png: atlas.png, frames: atlas.frames, debugOut, ui, icons: iconSheet };
}

/* ---------------------------------------------------------------- no node */

const browser = await chromium.launch();
const page = await browser.newPage();
const sheets = CFG.sheets.map((s) => ({
  ...s,
  src: 'data:image/jpeg;base64,' + readFileSync(join(ROOT, 'art/sheets', s.file)).toString('base64'),
}));
const res = await page.evaluate(inPage, { sheets, scale: CFG.scale, debug: !!DEBUG });
await browser.close();

const b64 = (u) => Buffer.from(u.split(',')[1], 'base64');
mkdirSync(join(ROOT, 'public/sprites'), { recursive: true });
writeFileSync(join(ROOT, 'public/sprites/atlas.png'), b64(res.png));
const names = Object.keys(res.frames).sort();
const body = names.map((n) => {
  const f = res.frames[n];
  const m = f.meta.pivot ? [...f.meta.pivot] : [f.meta.foot, f.meta.head[0], f.meta.head[1]];
  return `  '${n}': [${f.x}, ${f.y}, ${f.w}, ${f.h}, ${m.join(', ')}],`;
});
writeFileSync(
  join(ROOT, 'src/render/spriteAtlas.ts'),
  `// Gerado por scripts/sprites.mjs a partir de art/sheets. Nao editar a mao.\n` +
    `/**\n * Quadros do atlas em public/sprites/atlas.png (1 pixel do atlas = meio pixel do jogo):\n` +
    ` * [x, y, largura, altura, ...encaixe]. Bracos: [ombroX, ombroY]. Os outros: [meio da base,\n` +
    ` * meio do capacete, topo do capacete].\n */\n` +
    `export const FRAMES: Readonly<Record<string, readonly number[]>> = {\n${body.join('\n')}\n};\n\n` +
    `/** Muda a cada atlas novo: vai no endereco da imagem, para o navegador nao juntar a imagem velha com a tabela nova. */\n` +
    `export const ATLAS_VERSION = '${createHash('sha1').update(b64(res.png)).digest('hex').slice(0, 10)}';\n`,
);
mkdirSync(join(ROOT, 'public/ui'), { recursive: true });
for (const [n, u] of Object.entries(res.ui)) writeFileSync(join(ROOT, 'public/ui', `${n}.png`), b64(u));
if (res.icons) {
  const png = b64(res.icons.png);
  writeFileSync(join(ROOT, 'public/ui/icons.png'), png);
  const ib = Object.keys(res.icons.frames)
    .sort()
    .map((n) => {
      const f = res.icons.frames[n];
      return `  '${n}': [${f.x}, ${f.y}, ${f.w}, ${f.h}],`;
    });
  // largura e altura do PNG ficam no cabecalho IHDR
  const size = [png.readUInt32BE(16), png.readUInt32BE(20)];
  writeFileSync(
    join(ROOT, 'src/ui/iconAtlas.ts'),
    `// Gerado por scripts/sprites.mjs a partir de art/sheets. Nao editar a mao.\n` +
      `/** Icones do HTML em public/ui/icons.png: [x, y, largura, altura]. */\n` +
      `export const ICONS: Readonly<Record<string, readonly [number, number, number, number]>> = {\n${ib.join('\n')}\n};\n\n` +
      `/** Tamanho da folha de icones. */\n` +
      `export const ICONS_SIZE: readonly [number, number] = [${size.join(', ')}];\n\n` +
      `/** Muda a cada folha nova (vai no endereco da imagem). */\n` +
      `export const ICONS_VERSION = '${createHash('sha1').update(png).digest('hex').slice(0, 10)}';\n`,
  );
}
if (DEBUG) {
  mkdirSync(DEBUG, { recursive: true });
  for (const [f, u] of Object.entries(res.debugOut)) writeFileSync(join(DEBUG, f.replace('.jpg', '.png')), b64(u));
}
console.log(`atlas: ${names.length} sprites`);
