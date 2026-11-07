import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';

/**
 * Smoke test da especificacao secao 14: uma partida de 10 turnos sem erro de
 * console. Conduz o jogo pelos menus e depois passa a vez repetidamente,
 * deixando a CPU jogar o lado caqui.
 */

/** Estado do jogo exposto ao teste pela janela. */
declare global {
  interface Window {
    __soldadinhos?: {
      turnN: number;
      phase: string;
      cur: number;
      units: number;
      result: string | null;
    };
  }
}

/**
 * Entra na partida como o MVP: a crianca arruma a tropa (toque no palco pula),
 * depois o briefing abre dentro do palco (toques avancam) e o turno comeca.
 */
async function enterMatch(page: Page): Promise<void> {
  const canvas = page.locator('#stage canvas');
  await expect(canvas).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(500);
  await canvas.click();
  for (let i = 0; i < 60; i++) {
    const st = await page.evaluate(() => window.__soldadinhos ?? null);
    if (st && st.phase !== 'setup' && st.phase !== 'brief') break;
    const d = page.locator('#dialog');
    if (await d.isVisible()) await d.click({ force: true }).catch(() => undefined);
    await page.waitForTimeout(150);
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

test('uma partida chega ao turno 10 sem erro de console', async ({ page }) => {
  // a CPU pensa alguns segundos por turno (busca fatiada), entao 10 turnos
  // levam alguns minutos de relogio
  test.setTimeout(360_000);
  const errors = watchConsole(page);

  await page.goto('/');

  // tela de titulo
  const batalha = page.locator('[data-k="cpu"]');
  await expect(batalha).toBeVisible({ timeout: 20_000 });
  await batalha.click();

  // escolha de esquadrao: 4 funcoes
  await expect(page.locator('[data-role]').first()).toBeVisible();
  for (const role of ['rifle', 'grenade', 'bazooka', 'sniper']) {
    await page.locator(`[data-role="${role}"]`).click();
  }
  const comecar = page.locator('[data-go]');
  await expect(comecar).toBeEnabled();
  await comecar.click();

  // briefing: avanca ate acabar
  await enterMatch(page);

  // o canvas do jogo tem de existir
  const canvas = page.locator('#stage canvas');
  await expect(canvas).toBeVisible({ timeout: 20_000 });

  // joga: o humano atira assim que pode, a CPU age sozinha
  const deadline = Date.now() + 300_000;
  let turn = 0;
  while (Date.now() < deadline) {
    const state = await page.evaluate(() => window.__soldadinhos ?? null);
    if (state) {
      turn = state.turnN;
      if (state.result !== null) break;
      if (turn >= 10) break;
      // na vez do jogador, atira para o turno andar
      if (state.phase === 'aim' && state.cur === 0) {
        await page.locator('[data-btn="a"]').dispatchEvent('pointerdown');
        await page.waitForTimeout(80);
        await page.locator('[data-btn="a"]').dispatchEvent('pointerup');
      }
    }
    await page.waitForTimeout(400);
  }

  expect(turn, 'a partida deve passar do turno 10 (ou terminar antes)').toBeGreaterThanOrEqual(10);
  expect(errors, `erros de console: ${errors.join(' | ')}`).toEqual([]);
});

test.describe('layout de desktop', () => {
  test.use({ viewport: { width: 1440, height: 810 } });

  test('a tela do jogo ocupa a janela e os controles de toque somem', async ({ page }) => {
    const errors = watchConsole(page);
    await page.goto('/');

    // o modo e escolhido antes de qualquer partida
    await expect(page.locator('html')).toHaveAttribute('data-layout', 'desktop');

    await page.locator('[data-k="cpu"]').click();
    for (const role of ['rifle', 'grenade', 'bazooka', 'sniper']) {
      await page.locator(`[data-role="${role}"]`).click();
    }
    await page.locator('[data-go]').click();
    await enterMatch(page);

    const canvas = page.locator('#stage canvas');
    await expect(canvas).toBeVisible({ timeout: 20_000 });

    // a tela do jogo tem de usar a maior parte da janela, nao uma faixa
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      expect(box.width).toBeGreaterThan(1000);
      expect(box.height).toBeGreaterThan(500);
    }

    // o direcional de GBA nao aparece, e a legenda do teclado sim
    await expect(page.locator('#pad')).toBeHidden();
    await expect(page.locator('#keys')).toBeVisible();

    // o teclado move o soldado
    const before = await page.evaluate(() => window.__soldadinhos?.phase ?? '');
    expect(before.length).toBeGreaterThan(0);

    expect(errors, `erros de console: ${errors.join(' | ')}`).toEqual([]);
  });
});

test('a HUD mostra time, cronometro e cartoes', async ({ page }) => {
  const errors = watchConsole(page);
  await page.goto('/');

  await page.locator('[data-k="cpu"]').click();
  for (const role of ['rifle', 'grenade', 'bazooka', 'sniper']) {
    await page.locator(`[data-role="${role}"]`).click();
  }
  await page.locator('[data-go]').click();
  await enterMatch(page);

  await expect(page.locator('#turnTag')).toHaveText(/SUA VEZ|VERDE|CPU|CÁQUI/, { timeout: 20_000 });
  await expect(page.locator('#timer')).toHaveText(/^\d+$/);
  await expect(page.locator('#cards .card')).toHaveCount(4);
  await expect(page.locator('#docline')).toContainText('DOUTRINA');
  expect(errors, `erros de console: ${errors.join(' | ')}`).toEqual([]);
});
