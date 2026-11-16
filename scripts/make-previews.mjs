/**
 * Prévias dos mapas para a escolha de mapa.
 *
 * Lê art/previews/NN-<nome>.jpg|png (NN = posição em SKIRMISH_MAPS, a partir
 * de 1), recorta em 16:9 pelo centro e grava public/ui/mapas/<id>.jpg em
 * 640x360. Depois escreve src/ui/mapPreviews.ts com a lista dos mapas que têm
 * prévia, para o menu não pedir imagem que não existe.
 *
 * Usa o Chromium do Playwright só como "editor de imagem", como o sprites.mjs.
 *
 * Uso: node scripts/make-previews.mjs
 */

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'art/previews');
const OUT = join(ROOT, 'public/ui/mapas');
const W = 640;
const H = 360;

// ordem dos mapas da batalha rápida, lida do código para não duplicar a lista
const mapsTs = readFileSync(join(ROOT, 'src/data/maps.ts'), 'utf8');
const list = /SKIRMISH_MAPS[^=]*=\s*\[([^\]]*)\]/.exec(mapsTs);
if (!list) throw new Error('SKIRMISH_MAPS não encontrado em src/data/maps.ts');
const ORDER = [...list[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);

const files = readdirSync(SRC).filter((f) => /^\d\d-.*\.(jpe?g|png)$/i.test(f)).sort();
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage();
const done = [];
const hash = createHash('sha1');
for (const f of files) {
  const n = Number(f.slice(0, 2));
  const id = ORDER[n - 1];
  if (!id) throw new Error(`${f}: não há mapa na posição ${n}`);
  const buf = readFileSync(join(SRC, f));
  const mime = /png$/i.test(f) ? 'image/png' : 'image/jpeg';
  const url = await page.evaluate(
    async ({ src, W, H }) => {
      const im = await new Promise((ok, err) => {
        const i = new Image();
        i.onload = () => ok(i);
        i.onerror = err;
        i.src = src;
      });
      // recorte 16:9 pelo centro
      const k = Math.min(im.width / W, im.height / H);
      const sw = W * k;
      const sh = H * k;
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, 0, 0, W, H);
      return c.toDataURL('image/jpeg', 0.86);
    },
    { src: `data:${mime};base64,${buf.toString('base64')}`, W, H },
  );
  const out = Buffer.from(url.split(',')[1], 'base64');
  writeFileSync(join(OUT, `${id}.jpg`), out);
  hash.update(out);
  done.push(id);
  console.log(`${f} -> public/ui/mapas/${id}.jpg (${(out.length / 1024).toFixed(0)} KB)`);
}
await browser.close();

const ts = `/** Gerado por scripts/make-previews.mjs. Não edite à mão. */
import type { MapId } from '../data/maps';

/** Mapas que têm prévia em public/ui/mapas/<id>.jpg (640x360). */
export const MAP_PREVIEWS: readonly MapId[] = [${done.map((d) => `'${d}'`).join(', ')}];

/** Muda quando alguma prévia muda (fura o cache do navegador). */
export const MAP_PREVIEWS_VERSION = '${hash.digest('hex').slice(0, 8)}';
`;
writeFileSync(join(ROOT, 'src/ui/mapPreviews.ts'), ts);
console.log(`${done.length} prévias; src/ui/mapPreviews.ts atualizado`);
