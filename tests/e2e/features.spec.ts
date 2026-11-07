import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';

/**
 * Telas novas: a abertura redesenhada, o colete na escolha da partida e o mapa
 * Porta-avioes jogavel.
 */

declare global {
  interface Window {
    __debug?: { world: unknown };
  }
}

function watchConsole(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (msg: ConsoleMessage) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err: Error) => errors.push(`pageerror: ${err.message}`));
  return errors;
}

/** Monta os dois esquadroes (2 jogadores) e entra na partida ate a mira. */
async function startHotMatch(page: Page): Promise<void> {
  for (let k = 0; k < 2; k++) {
    for (const r of ['rifle', 'grenade', 'bazooka', 'radio']) {
      await page.locator(`[data-role="${r}"]`).click();
    }
    await page.locator('[data-go]').click();
    await page.waitForTimeout(400);
  }
  const canvas = page.locator('#stage canvas');
  await expect(canvas).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(500);
  await canvas.click();
  for (let i = 0; i < 80; i++) {
    const st = await page.evaluate(() => window.__soldadinhos ?? null);
    if (st && st.phase === 'aim') return;
    const d = page.locator('#dialog');
    if (await d.isVisible()) await d.click({ force: true }).catch(() => undefined);
    await page.waitForTimeout(150);
  }
  throw new Error('a partida nao chegou na mira');
}

test('a abertura desenha a cena, o primeiro toque liga o som e o segundo pula', async ({ page }) => {
  const errors = watchConsole(page);
  // ?intro=3 forca a abertura (navegador automatizado pula) e congela em 3 s
  await page.goto('/?intro=3');
  const intro = page.locator('#intro');
  await expect(intro).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(800);

  // a cena tem de ter muitas cores (ceu, cerca, caixa, soldados), nao uma tela lisa
  const colors = await page.evaluate(() => {
    const cv = document.querySelector<HTMLCanvasElement>('#intro');
    const g = cv?.getContext('2d');
    if (!cv || !g) return 0;
    const d = g.getImageData(0, 0, cv.width, cv.height).data;
    const seen = new Set<number>();
    for (let i = 0; i < d.length; i += 4 * 97) {
      seen.add(((d[i] ?? 0) >> 4) * 256 + ((d[i + 1] ?? 0) >> 4) * 16 + ((d[i + 2] ?? 0) >> 4));
    }
    return seen.size;
  });
  expect(colors).toBeGreaterThan(40);

  // som ainda bloqueado: o primeiro toque so liga o som e a abertura continua
  await intro.click();
  await page.waitForTimeout(300);
  await expect(intro).toHaveCount(1);
  await intro.click();
  await expect(intro).toHaveCount(0, { timeout: 5_000 });
  await expect(page.locator('[data-k="cpu"]')).toBeVisible();
  expect(errors, `erros de console: ${errors.join(' | ')}`).toEqual([]);
});

test('o colete liga e desliga na escolha da partida e chega no jogo', async ({ page }) => {
  const errors = watchConsole(page);
  await page.goto('/?debug');
  await page.locator('[data-k="hot"]').click();

  const vest = page.locator('[data-cycle="vest"]');
  await expect(vest).toContainText('LIGADO');
  await vest.click();
  await expect(page.locator('[data-cycle="vest"]')).toContainText('DESLIGADO');
  await page.locator('[data-cycle="vest"]').click();
  await expect(page.locator('[data-cycle="vest"]')).not.toContainText('DESLIGADO');

  await startHotMatch(page);
  const on = await page.evaluate(() => (window.__debug?.world as { vestOn?: boolean } | undefined)?.vestOn);
  expect(on).toBe(true);
  expect(errors, `erros de console: ${errors.join(' | ')}`).toEqual([]);
});

test('o mapa Porta-avioes abre com cada time no seu convoo', async ({ page }) => {
  const errors = watchConsole(page);
  await page.goto('/?debug');
  await page.locator('[data-k="hot"]').click();

  const map = page.locator('[data-cycle="map"]');
  for (let i = 0; i < 10; i++) {
    if ((await page.locator('[data-cycle="map"]').textContent())?.includes('Porta')) break;
    await page.locator('[data-cycle="map"]').click();
  }
  await expect(map).toContainText('Porta');

  await startHotMatch(page);
  const info = await page.evaluate(() => {
    const w = window.__debug?.world as
      | { carrier?: boolean; units: { team: number; x: number; y: number; alive: boolean; placed?: boolean }[] }
      | undefined;
    if (!w) return null;
    return {
      carrier: w.carrier ?? false,
      units: w.units.filter((u) => u.alive).map((u) => ({ team: u.team, x: u.x, y: u.y })),
    };
  });
  expect(info?.carrier).toBe(true);
  const units = info?.units ?? [];
  expect(units.length).toBe(8);
  // verde no casco da esquerda, caqui no da direita, todos em cima do convoo
  for (const u of units) {
    if (u.team === 0) expect(u.x).toBeLessThan(205);
    else expect(u.x).toBeGreaterThan(306);
    expect(u.y).toBeLessThanOrEqual(140);
  }
  // a HUD mostra as pecas do caca
  await expect(page.locator('body')).toContainText('✈');
  expect(errors, `erros de console: ${errors.join(' | ')}`).toEqual([]);
});

test('a musica gravada toca na abertura, no menu e na cozinha', async ({ page }) => {
  const errors = watchConsole(page);
  // registra os <audio> que o jogo manda tocar (eles nao ficam no DOM)
  await page.addInitScript(() => {
    const w = window as unknown as { __tracks: HTMLMediaElement[] };
    w.__tracks = [];
    const proto = HTMLMediaElement.prototype;
    const desc = Object.getOwnPropertyDescriptor(proto, 'play');
    const play = desc?.value as (this: HTMLMediaElement) => Promise<void>;
    proto.play = function (this: HTMLMediaElement) {
      w.__tracks.push(this);
      return play.call(this);
    };
  });
  const playing = (): Promise<string[]> =>
    page.evaluate(() =>
      [...new Set((window as unknown as { __tracks: HTMLMediaElement[] }).__tracks)]
        .filter((a) => !a.paused)
        .map((a) => a.src.split('/').pop() ?? ''),
    );

  await page.goto('/?intro');
  const intro = page.locator('#intro');
  await expect(intro).toBeVisible({ timeout: 20_000 });
  await intro.click();
  await expect.poll(playing).toEqual(['charge_of_the_green_platoon.mp3']);
  await intro.click();
  await expect(intro).toHaveCount(0, { timeout: 5_000 });
  await expect.poll(playing).toEqual(['charge_of_the_green_platoon.mp3']);

  await page.locator('[data-k="hot"]').click();
  for (let i = 0; i < 10; i++) {
    if ((await page.locator('[data-cycle="map"]').textContent())?.includes('Cozinha')) break;
    await page.locator('[data-cycle="map"]').click();
  }
  await startHotMatch(page);
  await expect.poll(playing, { timeout: 10_000 }).toEqual(['silverware_siege.mp3']);
  expect(errors, `erros de console: ${errors.join(' | ')}`).toEqual([]);
});

test('o album mostra as figurinhas e a campanha abre o ato do gato', async ({ page }) => {
  const errors = watchConsole(page);
  await page.addInitScript(() => {
    // save com algumas figurinhas e o ato 1 vencido
    localStorage.setItem(
      'soldadinhos-save',
      JSON.stringify({
        schema: 1,
        missions: { c1: true },
        album: { 'rifle:normal': 2, 'grenade:dourado': 1, 'sniper:derretido': 1, 'boss:gato': 1 },
      }),
    );
  });
  await page.goto('/?debug');
  await page.locator('[data-k="album"]').click();
  await expect(page.locator('.stk')).toHaveCount(37);
  await expect(page.locator('.sub').first()).toContainText('4 de 37');
  await expect(page.locator('[data-stk="grenade:dourado"]')).toContainText('Dourado');
  await expect(page.locator('[data-stk="rifle:normal"] b')).toHaveText('x2');
  // a figurinha tem desenho de verdade (nao so o fundo)
  const colors = await page.evaluate(() => {
    const cv = document.querySelector<HTMLCanvasElement>('[data-stk="grenade:dourado"] canvas');
    const g = cv?.getContext('2d');
    if (!cv || !g) return 0;
    const d = g.getImageData(0, 0, cv.width, cv.height).data;
    const seen = new Set<number>();
    for (let i = 0; i < d.length; i += 4 * 7) seen.add(((d[i] ?? 0) >> 4) * 256 + ((d[i + 1] ?? 0) >> 4) * 16 + ((d[i + 2] ?? 0) >> 4));
    return seen.size;
  });
  expect(colors).toBeGreaterThan(12);
  await page.locator('[data-back]').click();

  await page.locator('[data-k="campanha"]').click();
  await expect(page.locator('[data-a="aspirador"]')).toBeEnabled();
  await expect(page.locator('[data-a="robo"]')).toBeDisabled();
  await page.locator('[data-a="gato"]').click();
  for (const r of ['rifle', 'grenade', 'bazooka', 'radio']) await page.locator(`[data-role="${r}"]`).click();
  await page.locator('[data-go]').click();
  await expect(page.locator('#stage canvas')).toBeVisible({ timeout: 20_000 });
  await expect
    .poll(() => page.evaluate(() => (window.__debug?.world as { boss?: { id: string } } | undefined)?.boss?.id ?? null), {
      timeout: 15_000,
    })
    .toBe('gato');
  expect(errors, `erros de console: ${errors.join(' | ')}`).toEqual([]);
});
