/**
 * Gera os icones do PWA desenhando um soldadinho verde por codigo, sem
 * dependencia de editor de imagem. Saida: public/icon-192.png e icon-512.png.
 *
 * Uso: node scripts/make-icons.mjs
 */

import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { join } from 'node:path';

/** Paleta verde da especificacao secao 11. */
const GREEN = { K: [16, 40, 26], D: [42, 100, 39], M: [63, 143, 55], L: [102, 189, 85] };
const SHELL = [42, 36, 98];

/** Soldadinho em 16x16, desenhado a mao: K contorno, D escuro, M medio, L claro. */
const ART = [
  '................',
  '.....KKKKK......',
  '....KLMMMK......',
  '....KMMMDK......',
  '...KDDDDDDK.....',
  '.....KMLDK......',
  '...KKMMMDKK.....',
  '..KLMMMMMDDK....',
  '..KLMMMMMDDKKKK.',
  '..KMDMMMDDKMMMK.',
  '...KDDDDDK..KKK.',
  '...KMMKMMDK.....',
  '...KMDKMMDK.....',
  '..KDDDKKDDDK....',
  '.KKKKKKKKKKKK...',
  '..DDDDDDDDDD....',
];

/** Monta o RGBA do icone no tamanho pedido. */
function pixels(size) {
  const scale = Math.floor(size / 16);
  const pad = Math.floor((size - scale * 16) / 2);
  const data = Buffer.alloc(size * size * 4);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const o = (y * size + x) * 4;
      // fundo roxo da carcaca, com um degrade suave
      const t = y / size;
      data[o] = Math.round(SHELL[0] + 32 * (1 - t));
      data[o + 1] = Math.round(SHELL[1] + 28 * (1 - t));
      data[o + 2] = Math.round(SHELL[2] + 48 * (1 - t));
      data[o + 3] = 255;
    }
  }

  for (let ay = 0; ay < 16; ay++) {
    const row = ART[ay];
    for (let ax = 0; ax < 16; ax++) {
      const ch = row[ax];
      if (ch === '.' || ch === undefined) continue;
      const col = GREEN[ch];
      if (!col) continue;
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          const x = pad + ax * scale + dx;
          const y = pad + ay * scale + dy;
          if (x < 0 || x >= size || y < 0 || y >= size) continue;
          const o = (y * size + x) * 4;
          data[o] = col[0];
          data[o + 1] = col[1];
          data[o + 2] = col[2];
          data[o + 3] = 255;
        }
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

const out = join(process.cwd(), 'public');
for (const size of [192, 512]) {
  const file = join(out, `icon-${size}.png`);
  writeFileSync(file, png(size, pixels(size)));
  console.log('escrito', file);
}
