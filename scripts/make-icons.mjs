/**
 * Gera todos os icones do site a partir de um soldadinho verde de 16x16
 * desenhado aqui mesmo, sem editor de imagem:
 *
 * - public/favicon.svg        aba do navegador (nitido em qualquer tamanho)
 * - public/favicon.ico        navegadores antigos (16 e 32 px)
 * - public/apple-touch-icon.png  tela inicial do iPhone (180 px)
 * - public/icon-192.png, icon-512.png  PWA (maskable: soldado na area segura)
 *
 * Uso: node scripts/make-icons.mjs
 */

import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { join } from 'node:path';

/** Paleta verde da especificacao secao 11 (K contorno, D escuro, M medio, L claro). */
const PAL = { K: [16, 40, 26], D: [42, 100, 39], M: [63, 143, 55], L: [120, 205, 98] };
/** Fundo: o roxo da carcaca (theme-color #2a2462), mais claro em cima. */
const BG_TOP = [74, 64, 150];
const BG_BOT = [42, 36, 98];

/** Soldadinho de capacete com o fuzil no ombro, sobre a base de plastico. */
const ART = [
  '.....KKKK....K..',
  '....KLLMDK..KDK.',
  '...KLMMMMDK.KDK.',
  '..KKKKKKKKKKKDK.',
  '....KLMMDK..KDK.',
  '....KDMDDK..KDK.',
  '....KMMMDK..KDK.',
  '..KKKKMDKKKKKDK.',
  '.KLMMKKKKMMMDDK.',
  '.KLMMMMMDKKKDK..',
  '.KMKMMMMDK..KK..',
  '.KKKMMMDDK......',
  '...KMMDKMDK.....',
  '...KMDDKDDK.....',
  '.KKKKKKKKKKKK...',
  '..KDDDDDDDDK....',
];

/** Soldado: lista de [x, y, cor] dos pixels pintados. */
function cells() {
  const out = [];
  ART.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      const c = PAL[ch];
      if (c) out.push([x, y, c]);
    });
  });
  return out;
}

const hex = (c) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

/**
 * RGBA do icone. `art` e o tamanho do soldado em pixels (multiplo de 16),
 * centralizado; `round` arredonda os cantos do fundo (0 = quadrado cheio).
 */
function pixels(size, art, round) {
  const s = art / 16;
  const off = Math.floor((size - art) / 2);
  const data = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    const bg = mix(BG_TOP, BG_BOT, y / size);
    for (let x = 0; x < size; x++) {
      // canto arredondado: fora do raio fica transparente
      const cx = Math.max(round - x - 0.5, x + 0.5 - (size - round), 0);
      const cy = Math.max(round - y - 0.5, y + 0.5 - (size - round), 0);
      const inside = round === 0 || cx * cx + cy * cy <= round * round;
      const o = (y * size + x) * 4;
      data[o] = bg[0];
      data[o + 1] = bg[1];
      data[o + 2] = bg[2];
      data[o + 3] = inside ? 255 : 0;
    }
  }
  for (const [ax, ay, c] of cells()) {
    for (let dy = 0; dy < s; dy++) {
      for (let dx = 0; dx < s; dx++) {
        const o = ((off + ay * s + dy) * size + off + ax * s + dx) * 4;
        data[o] = c[0];
        data[o + 1] = c[1];
        data[o + 2] = c[2];
        data[o + 3] = 255;
      }
    }
  }
  return data;
}

/** CRC32, para os chunks do PNG. */
function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type, body) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(body.length, 0);
  const head = Buffer.concat([Buffer.from(type, 'ascii'), body]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(head), 0);
  return Buffer.concat([len, head, crc]);
}

/** Codifica RGBA em PNG sem filtro. */
function png(size, rgba) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // filtro "none"
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // 8 bits por canal
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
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

/** SVG de 16x16 com cantos arredondados e um rect por pixel do soldado. */
function svg() {
  const rects = cells()
    .map(([x, y, c]) => `<rect x="${x}" y="${y}" width="1" height="1" fill="${hex(c)}"/>`)
    .join('');
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">' +
    `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hex(BG_TOP)}"/>` +
    `<stop offset="1" stop-color="${hex(BG_BOT)}"/></linearGradient></defs>` +
    '<rect width="16" height="16" rx="2.5" fill="url(#g)" shape-rendering="geometricPrecision"/>' +
    rects +
    '</svg>\n'
  );
}

const out = join(process.cwd(), 'public');
const write = (name, buf) => {
  writeFileSync(join(out, name), buf);
  console.log('escrito', name);
};

write('favicon.svg', svg());
write(
  'favicon.ico',
  ico([
    { size: 16, data: png(16, pixels(16, 16, 2)) },
    { size: 32, data: png(32, pixels(32, 32, 5)) },
    { size: 48, data: png(48, pixels(48, 48, 7)) },
  ]),
);
// iPhone recorta os cantos sozinho: fundo cheio, soldado com folga
write('apple-touch-icon.png', png(180, pixels(180, 144, 0)));
// maskable: o soldado cabe no circulo seguro de 80%
write('icon-192.png', png(192, pixels(192, 128, 0)));
write('icon-512.png', png(512, pixels(512, 352, 0)));
// previa grande para conferir o desenho (ignorada pelo git)
write('../shots/favicon-preview.png', png(256, pixels(256, 256, 40)));
