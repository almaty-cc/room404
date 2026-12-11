import { test, expect, T, openFresh, openMode, boardReady, startPvp, movePawn, placeWall, turnText } from './helpers';

const noHScroll = async (page: import('@playwright/test').Page) => {
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(sw).toBeLessThanOrEqual(page.viewportSize()!.width);
};

test('continue: exit with confirmation, reload, resume the same game', async ({ page, logs }) => {
  await startPvp(page);
  await movePawn(page, 4, 7);
  await placeWall(page, 3, 4, 'H');
  await expect(T(page, 'toast')).toBeVisible(); // «Строитель» — первая стена
  await T(page, 'btn-pause').click();
  await T(page, 'pause-menu').click();
  await expect(T(page, 'exit-modal')).toBeVisible();
  await T(page, 'exit-no').click();
  await expect(T(page, 'pause-modal')).toBeVisible();
  await T(page, 'pause-menu').click();
  await T(page, 'exit-yes').click();
  await expect(T(page, 'menu-continue')).toBeVisible();
  await page.reload();
  await expect(T(page, 'menu-continue')).toContainText('Вдвоём');
  await T(page, 'menu-continue').click();
  await boardReady(page);
  expect(await turnText(page)).toContain('Тимур');
  await expect(T(page, 'wall-H-3-4')).toBeVisible();
  await expect(T(page, 'wall-counter-1')).toContainText('9');
});

test('sections: characters, rooms, achievements + stats; selection persists', async ({ page, logs }) => {
  await openFresh(page);
  await T(page, 'menu-chars').click();
  await expect(T(page, 'chars-sheet')).toBeVisible();
  await expect(page.locator('[data-testid^="hero-card-"]')).toHaveCount(4);
  await expect(T(page, 'hero-card-hero3')).toHaveAttribute('aria-disabled', 'true');
  await noHScroll(page);
  await T(page, 'hero-card-heroine').click(); // синему — Ника, красному — Тимур (обмен)
  await expect(T(page, 'chars-slot-0')).toContainText('Ника');
  await expect(T(page, 'chars-slot-1')).toContainText('Тимур');
  await T(page, 'sheet-close').click();

  await T(page, 'menu-rooms').click();
  await expect(T(page, 'room-checker')).toHaveAttribute('aria-pressed', 'true');
  await expect(T(page, 'room-blue')).toHaveAttribute('aria-disabled', 'true');
  await T(page, 'sheet-close').click();

  await T(page, 'menu-ach').click();
  await expect(page.locator('[data-testid^="badge-"]')).toHaveCount(12);
  await T(page, 'badge-jump').click();
  await expect(T(page, 'ach-detail')).toContainText('Прыжок');
  await T(page, 'ach-tab-stats').click();
  await T(page, 'stats-mode-pvp').click();
  await expect(T(page, 'stat-games')).toHaveText('0');
  await noHScroll(page);
  await T(page, 'sheet-close').click();

  await page.reload();
  await openMode(page);
  await T(page, 'menu-pvp').click();
  await boardReady(page);
  expect(await turnText(page)).toContain('Ника'); // синий теперь Ника
});

test('settings: sound and music toggles persist', async ({ page, logs }) => {
  await openFresh(page);
  await T(page, 'menu-settings').click();
  await expect(T(page, 'set-sound')).toHaveAttribute('aria-checked', 'true');
  await expect(T(page, 'set-music')).toHaveAttribute('aria-checked', 'true'); // музыка по умолчанию включена
  await T(page, 'set-music').click();
  await T(page, 'set-sound').click();
  await T(page, 'set-close').click();
  await page.reload();
  await T(page, 'menu-settings').click();
  await expect(T(page, 'set-music')).toHaveAttribute('aria-checked', 'false');
  await expect(T(page, 'set-sound')).toHaveAttribute('aria-checked', 'false');
});

test('tutorial: goal → move → wall → finish → done', async ({ page, logs }) => {
  test.setTimeout(60_000);
  await openFresh(page);
  await T(page, 'menu-howto').click();
  await expect(T(page, 'tut-step-goal')).toBeVisible();
  await noHScroll(page);
  await T(page, 'tut-next').click();
  await expect(T(page, 'tut-step-move')).toBeVisible();
  await movePawn(page, 4, 7);
  await expect(T(page, 'tut-step-wall')).toBeVisible({ timeout: 5000 });
  await T(page, 'tut-wall').click();
  const { tapWall } = await import('./helpers');
  await tapWall(page, 0, 2, 'H');
  await expect(T(page, 'wall-preview')).toBeVisible();
  await T(page, 'tut-confirm').click();
  await expect(T(page, 'tut-step-finish')).toBeVisible({ timeout: 5000 });
  await movePawn(page, 4, 0);
  await expect(T(page, 'tut-step-done')).toBeVisible({ timeout: 5000 });
  await T(page, 'tut-menu').click();
  await expect(T(page, 'menu-play')).toBeVisible();
});

test('tutorial can be skipped', async ({ page, logs }) => {
  await openFresh(page);
  await T(page, 'menu-howto').click();
  await T(page, 'tut-skip').click();
  await expect(T(page, 'menu-play')).toBeVisible();
});

test('daily challenge: pre-placed neutral walls, bot level, chip', async ({ page, logs }) => {
  await openFresh(page);
  await openMode(page);
  await T(page, 'menu-daily').click();
  await boardReady(page);
  await expect(page.locator('.wall.pn')).not.toHaveCount(0);
  expect(await page.locator('.wall.pn').count()).toBeGreaterThanOrEqual(4);
  await expect(page.locator('.mode-chip')).toHaveText('Испытание дня');
  await expect(T(page, 'wall-counter-0')).toContainText('10');
});

test('splash: shows on launch, tap opens the menu', async ({ page, logs }) => {
  await page.goto('./?splash');
  await expect(T(page, 'splash')).toBeVisible();
  await expect(T(page, 'menu-play')).toHaveCount(0);
  await expect(page.getByText('Нажмите, чтобы начать')).toBeVisible();
  await noHScroll(page);
  await T(page, 'splash').click();
  await expect(T(page, 'splash')).toHaveCount(0);
  await expect(T(page, 'menu-play')).toBeVisible();
  expect(logs).toEqual([]);
});
