/**
 * Abre o jogo, passa pelos menus e salva capturas de tela.
 * Uso: node scripts/shot.mjs [url] [celular|desktop]
 */

import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const url = process.argv[2] ?? 'http://127.0.0.1:4173';
const mode = process.argv[3] ?? 'celular';
/** Clima a forcar: sol, chuva, vendaval, noite. Vazio = aleatorio. */
const weather = process.argv[4] ?? '';
const desktop = mode === 'desktop';
const out = (desktop ? 'shots/desktop' : 'shots') + (weather ? `/${weather}` : '');
mkdirSync(out, { recursive: true });

/** Quantos cliques no ciclo de clima para chegar no escolhido. */
const WEATHER_ORDER = ['aleatorio', 'sol', 'chuva', 'vendaval', 'noite'];

const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: desktop ? { width: 1440, height: 810 } : { width: 420, height: 900 },
  // o layout de desktop so liga com apontador preciso
  ...(desktop ? { hasTouch: false, isMobile: false } : {}),
});
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});

await page.goto(url);
await page.waitForSelector('[data-k="cpu"]', { timeout: 20000 });
await page.screenshot({ path: `${out}/1-titulo.png` });

await page.locator('[data-k="cpu"]').click();
await page.waitForSelector('[data-role]');
for (const r of ['rifle', 'grenade', 'bazooka', 'sniper']) {
  await page.locator(`[data-role="${r}"]`).click();
}
if (weather) {
  const want = WEATHER_ORDER.indexOf(weather);
  if (want < 0) throw new Error(`clima desconhecido: ${weather}`);
  for (let i = 0; i < want; i++) {
    await page.locator('[data-cycle="weather"]').click();
    await page.waitForTimeout(80);
  }
}
await page.screenshot({ path: `${out}/2-esquadrao.png` });

await page.locator('[data-go]').click();
await page.waitForTimeout(600);
await page.screenshot({ path: `${out}/3-briefing.png` });

for (let i = 0; i < 12; i++) {
  const n = page.locator('[data-next]');
  if ((await n.count()) === 0) break;
  await n.click().catch(() => {});
  await page.waitForTimeout(200);
}

await page.waitForTimeout(2500);
await page.screenshot({ path: `${out}/4-batalha.png` });

// mira para cima e atira, para ver projetil e explosao
for (let i = 0; i < 25; i++) {
  await page.locator('[data-btn="up"]').dispatchEvent('pointerdown');
  await page.waitForTimeout(20);
  await page.locator('[data-btn="up"]').dispatchEvent('pointerup');
}
await page.screenshot({ path: `${out}/5-mira.png` });

await page.locator('[data-btn="a"]').dispatchEvent('pointerdown');
await page.waitForTimeout(500);
await page.locator('[data-btn="a"]').dispatchEvent('pointerup');
await page.waitForTimeout(700);
await page.screenshot({ path: `${out}/6-tiro.png` });

await page.waitForTimeout(2500);
await page.screenshot({ path: `${out}/7-depois.png` });

console.log('erros:', errors.length ? errors : 'nenhum');
await browser.close();
