/**
 * Camadas de fundo da partida a partir das ilustracoes (art/backgrounds.json).
 *
 * Para cada tema recorta dois retangulos da imagem de origem:
 * - back:  o que fica atras do rosto do menino (muro, parede...)
 * - front: a borda que passa na frente dele (tabua, cerca, rodape...)
 * reduz para 2x a resolucao do jogo (como o atlas) e grava cada um como um par
 * normal + espelhado, que repete na horizontal sem emenda:
 *   public/bg/<tema>-back.jpg, public/bg/<tema>-front.jpg
 * "front" e opcional (sem ele fica a borda desenhada por codigo); "backScale"
 * deixa o fundo maior que a borda, para cobrir a tela de cima a baixo.
 * "cap" desenha a capa do muro (cor escura, cor do brilho) no alto do back.
 * Depois escreve src/render/bgList.ts com os temas e a versao (cache).
 *
 * Usa o Chromium do Playwright so como "editor de imagem", como o sprites.mjs.
 *
 * Uso: node scripts/make-backgrounds.mjs
 */

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public/bg');
const cfg = JSON.parse(readFileSync(join(ROOT, 'art/backgrounds.json'), 'utf8'));
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage();
const hash = createHash('sha1');
const done = [];
const layers = [];
for (const [theme, t] of Object.entries(cfg.themes)) {
  const buf = readFileSync(join(ROOT, 'art', t.src));
  const mime = /png$/i.test(t.src) ? 'image/png' : 'image/jpeg';
  const res = await page.evaluate(
    async ({ src, t }) => {
      const im = await new Promise((ok, err) => {
        const i = new Image();
        i.onload = () => ok(i);
        i.onerror = err;
        i.src = src;
      });
      const layer = ([x, y, w, h], cap, scale) => {
        const cw = Math.round(w * scale);
        const capH = cap ? 6 : 0;
        const ch = Math.round(h * scale) + capH;
        const c = document.createElement('canvas');
        c.width = cw * 2;
        c.height = ch;
        const g = c.getContext('2d');
        g.imageSmoothingQuality = 'high';
        g.drawImage(im, x, y, w, h, 0, capH, cw, ch - capH);
        // metade espelhada: a borda direita casa com a esquerda
        g.save();
        g.translate(cw * 2, 0);
        g.scale(-1, 1);
        g.drawImage(im, x, y, w, h, 0, capH, cw, ch - capH);
        g.restore();
        if (cap) {
          g.fillStyle = cap[0];
          g.fillRect(0, 0, c.width, capH);
          g.fillStyle = cap[1];
          g.fillRect(0, 0, c.width, 2);
          g.fillStyle = 'rgba(0,0,0,.25)';
          g.fillRect(0, capH, c.width, 2);
        }
        return c.toDataURL('image/jpeg', 0.9);
      };
      return { back: layer(t.back, t.cap, t.backScale ?? t.scale), front: t.front ? layer(t.front, null, t.scale) : null };
    },
    { src: `data:${mime};base64,${buf.toString('base64')}`, t },
  );
  for (const k of ['back', 'front']) {
    if (!res[k]) continue;
    const out = Buffer.from(res[k].split(',')[1], 'base64');
    writeFileSync(join(OUT, `${theme}-${k}.jpg`), out);
    hash.update(out);
    layers.push(`${theme}-${k}`);
    console.log(`${theme}-${k}.jpg (${(out.length / 1024).toFixed(0)} KB)`);
  }
  done.push(theme);
}
await browser.close();

const ts = `/** Gerado por scripts/make-backgrounds.mjs. Nao edite a mao. */

/** Camadas de fundo em public/bg/<tema>-<back|front>.jpg. */
export const BG_LAYERS: readonly string[] = [
${layers.map((d) => `  '${d}',\n`).join('')}];

/** Muda quando alguma camada muda (fura o cache do navegador). */
export const BG_VERSION = '${hash.digest('hex').slice(0, 8)}';
`;
writeFileSync(join(ROOT, 'src/render/bgList.ts'), ts);
console.log(`${done.length} tema(s); src/render/bgList.ts atualizado`);
