/**
 * Gera os icones do site a partir do rosto do soldado de bazuca
 * (art/icon/soldado-rosto.jpg, fundo magenta):
 *
 * - public/favicon.ico        aba do navegador (16, 32 e 48 px; so o rosto)
 * - public/favicon-64.png     aba em telas de alta densidade
 * - public/apple-touch-icon.png  tela inicial do iPhone (180 px, fundo cheio)
 * - public/icon-192.png, icon-512.png  PWA (maskable: rosto na area segura)
 *
 * Usa o Chromium do Playwright so como "editor de imagem", como o sprites.mjs.
 *
 * Uso: node scripts/make-icons.mjs
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'art/icon/soldado-rosto.jpg');

/**
 * Cada icone: tamanho, recorte da folha [x, y, lado] e onde ele cai no icone
 * ([x, y, lado] em fracao do tamanho), e o raio dos cantos (0 = quadrado cheio).
 * Os pequenos so tem o rosto e o capacete; os grandes mostram a bazuca no ombro.
 */
const FACE = [250, 20, 700];
const BUST = [0, 0, 1024];
const ICONS = [
  { name: 'fav16', size: 16, crop: FACE, at: [0, 0, 1], round: 3 },
  { name: 'fav32', size: 32, crop: FACE, at: [0, 0, 1], round: 6 },
  { name: 'fav48', size: 48, crop: FACE, at: [0, 0, 1], round: 9 },
  { name: 'favicon-64.png', size: 64, crop: FACE, at: [0, 0, 1], round: 12 },
  // iPhone recorta os cantos sozinho: fundo cheio, busto encostado embaixo
  { name: 'apple-touch-icon.png', size: 180, crop: BUST, at: [0.04, 0.08, 0.92], round: 0 },
  // maskable: o rosto (meio do desenho) fica no circulo seguro de 80%
  { name: 'icon-192.png', size: 192, crop: BUST, at: [0.1, 0.14, 0.86], round: 0 },
  { name: 'icon-512.png', size: 512, crop: BUST, at: [0.1, 0.14, 0.86], round: 0 },
];

/** Roda no navegador: tira o magenta e desenha cada icone sobre o roxo da carcaca. */
async function inPage({ src, icons }) {
  const im = new Image();
  await new Promise((ok, bad) => {
    im.onload = ok;
    im.onerror = bad;
    im.src = src;
  });
  const c = document.createElement('canvas');
  c.width = im.width;
  c.height = im.height;
  const g = c.getContext('2d');
  g.drawImage(im, 0, 0);
  const id = g.getImageData(0, 0, c.width, c.height);
  const d = id.data;
  // magenta (vermelho e azul bem acima do verde) vira transparente; a franja
  // escura entre o magenta e o contorno vira contorno
  for (let o = 0; o < d.length; o += 4) {
    const [r, gg, b] = [d[o], d[o + 1], d[o + 2]];
    if (r > gg + 50 && b > gg + 50) {
      if ((r + gg + b) / 3 < 90) {
        d[o] = 12;
        d[o + 1] = 20;
        d[o + 2] = 10;
      } else d[o + 3] = 0;
    }
  }
  g.putImageData(id, 0, 0);

  const out = {};
  for (const ic of icons) {
    const S = ic.size;
    const ec = document.createElement('canvas');
    ec.width = S;
    ec.height = S;
    const eg = ec.getContext('2d');
    // fundo: o roxo da carcaca (theme-color #2a2462), mais claro em cima
    const grad = eg.createLinearGradient(0, 0, 0, S);
    grad.addColorStop(0, '#4a4096');
    grad.addColorStop(1, '#2a2462');
    eg.fillStyle = grad;
    if (ic.round > 0) {
      eg.beginPath();
      eg.roundRect(0, 0, S, S, ic.round);
      eg.fill();
      eg.clip();
    } else eg.fillRect(0, 0, S, S);
    // reduz em passos de metade: a media fica limpa mesmo de 700 para 16 px
    let srcC = c;
    let [sx, sy, sw] = ic.crop;
    const target = ic.at[2] * S;
    while (sw / 2 >= target) {
      const h = document.createElement('canvas');
      h.width = Math.ceil(srcC.width / 2);
      h.height = Math.ceil(srcC.height / 2);
      const hg = h.getContext('2d');
      hg.imageSmoothingQuality = 'high';
      hg.drawImage(srcC, 0, 0, h.width, h.height);
      srcC = h;
      sx /= 2;
      sy /= 2;
      sw /= 2;
    }
    eg.imageSmoothingQuality = 'high';
    eg.drawImage(srcC, sx, sy, sw, sw, ic.at[0] * S, ic.at[1] * S, target, target);
    out[ic.name] = ec.toDataURL('image/png');
  }
  return out;
}

/** ICO com PNGs dentro (aceito por todos os navegadores atuais). */
function ico(images) {
  const head = Buffer.alloc(6);
  head.writeUInt16LE(0, 0);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  const dir = Buffer.alloc(16 * images.length);
  let at = 6 + dir.length;
  images.forEach(({ size, data }, i) => {
    const o = i * 16;
    dir[o] = size >= 256 ? 0 : size;
    dir[o + 1] = size >= 256 ? 0 : size;
    dir.writeUInt16LE(1, o + 4); // planos
    dir.writeUInt16LE(32, o + 6); // bits
    dir.writeUInt32LE(data.length, o + 8);
    dir.writeUInt32LE(at, o + 12);
    at += data.length;
  });
  return Buffer.concat([head, dir, ...images.map((m) => m.data)]);
}

const browser = await chromium.launch();
const page = await browser.newPage();
const res = await page.evaluate(inPage, {
  src: 'data:image/jpeg;base64,' + readFileSync(SRC).toString('base64'),
  icons: ICONS,
});
await browser.close();

const b64 = (u) => Buffer.from(u.split(',')[1], 'base64');
const write = (name, buf) => {
  writeFileSync(join(ROOT, 'public', name), buf);
  console.log('escrito', name);
};
write(
  'favicon.ico',
  ico([16, 32, 48].map((size) => ({ size, data: b64(res[`fav${size}`]) }))),
);
for (const ic of ICONS) if (ic.name.endsWith('.png')) write(ic.name, b64(res[ic.name]));
