import { test, expect, T, startBot, openMode, cell, turnText, wallsLeft } from './helpers';
import type { Page } from '@playwright/test';

async function humanMove(page: Page) {
  // choose hinted tile with smallest row (forward), click twice
  const ids = await page.locator('.tile.move').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!));
  expect(ids.length).toBeGreaterThan(0);
  const best = ids.map((id) => id.split('-').map(Number)).sort((a, b) => a[2] - b[2])[0];
  await cell(page, best[1], best[2]).click();
  await cell(page, best[1], best[2]).click();
}
async function snapshot(page: Page) {
  return page.evaluate(() => ({
    pawns: [...document.querySelectorAll('.tile.under')].map((e) => e.getAttribute('data-testid')),
    walls: document.querySelectorAll('[data-testid^="wall-H-"],[data-testid^="wall-V-"]').length,
  }));
}

const settled = (page: Page) => page.evaluate(() =>
  !!document.querySelector('[data-testid="result"]') || (/Тимур/.test(document.querySelector('[data-testid="status"]')?.textContent ?? '') && document.querySelectorAll('.tile.move').length > 0));

for (const level of ['easy', 'medium', 'hard'] as const) {
  test(`bot ${level}: replies, input blocked, plays up to 12 human moves or ends`, async ({ page, logs }) => {
    test.setTimeout(150_000);
    await startBot(page, level);
    let humanMoves = 0, botActs = 0, ended = false;
    for (let i = 0; i < 12; i++) {
      await expect.poll(() => settled(page), { timeout: 15000 }).toBe(true);
      if (await T(page, 'result').count()) { ended = true; break; }
      const before = await snapshot(page);
      await humanMove(page);
      humanMoves++;
      // after our move: either win (result screen) or bot turn
      await expect.poll(async () => (await T(page, 'result').count()) > 0 || (await turnText(page)).includes('Бот') || (await turnText(page)).includes('Тимур') && JSON.stringify(await snapshot(page)) !== JSON.stringify(before), { timeout: 5000 }).toBe(true);
      if ((await turnText(page).catch(() => '')).includes('Бот')) {
        await expect(T(page, 'btn-play')).toBeDisabled();
        await expect(T(page, 'wall-counter-1')).toBeDisabled();
        await expect(T(page, 'wall-counter-0')).toBeDisabled();
        const snap = JSON.stringify(await snapshot(page));
        await cell(page, 0, 8).click({ force: true }).catch(() => {});
        expect(JSON.stringify(await snapshot(page))).toBe(snap); // input during bot turn does nothing
      }
      await expect.poll(() => settled(page), { timeout: 20000, message: 'bot reply' }).toBe(true);
      if (await T(page, 'result').count()) { ended = true; break; }
      const after = await snapshot(page);
      const botActed = after.walls > before.walls || JSON.stringify(after.pawns) !== JSON.stringify(before.pawns);
      expect(botActed).toBe(true);
      botActs++;
    }
    expect(humanMoves).toBeGreaterThan(0);
    expect(ended || botActs >= 10 || humanMoves === 12).toBe(true);
  });
}

test('bot: restart during bot turn keeps state consistent', async ({ page, logs }) => {
  await startBot(page, 'hard');
  await humanMove(page);
  await expect(T(page, 'status')).toContainText('Бот');
  await T(page, 'btn-pause').click();
  await T(page, 'pause-restart').click();
  await page.waitForTimeout(1500);
  expect(await turnText(page)).toContain('Тимур');
  expect(await wallsLeft(page, 1)).toBe(10);
  expect((await snapshot(page)).walls).toBe(0);
  // pause during bot turn then resume -> bot still moves
  await humanMove(page);
  await T(page, 'btn-pause').click();
  await page.waitForTimeout(800);
  await T(page, 'pause-resume').click();
  await expect.poll(() => turnText(page), { timeout: 15000 }).toContain('Тимур');
  // menu during bot turn then new game
  await humanMove(page);
  await T(page, 'btn-pause').click();
  await T(page, 'pause-menu').click();
  await expect(T(page, 'exit-modal')).toBeVisible();
  await T(page, 'exit-yes').click();
  await page.waitForTimeout(1500);
  await expect(T(page, 'menu-play')).toBeVisible();
  await openMode(page);
  await T(page, 'menu-bot').click();
  await T(page, 'level-easy').click();
  expect(await turnText(page)).toContain('Тимур');
  expect((await snapshot(page)).walls).toBe(0);
});

test('bot: menu-back from difficulty', async ({ page, logs }) => {
  await page.goto('/');
  await openMode(page);
  await T(page, 'menu-bot').click();
  await T(page, 'menu-back').click();
  await expect(T(page, 'menu-pvp')).toBeVisible();
});

test('bot easy: game reaches the result screen (up to 90 human moves)', async ({ page, logs }) => {
  test.setTimeout(170_000);
  await startBot(page, 'easy');
  for (let i = 0; i < 90; i++) {
    await expect.poll(() => settled(page), { timeout: 20000 }).toBe(true);
    if (await T(page, 'result').count()) break;
    await humanMove(page);
  }
  await expect(T(page, 'result')).toBeVisible({ timeout: 8000 });
  await T(page, 'result-again').click();
  await expect(T(page, 'board')).toBeVisible();
});
