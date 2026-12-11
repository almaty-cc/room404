import { test, expect, T, openFresh, openMode, boardReady } from './helpers';
import type { Page } from '@playwright/test';

// QA этапа 4: самый узкий экран 320×568 — имена игроков, подписи плиток меню и карточка обучения не обрезаются.
test.use({ viewport: { width: 320, height: 568 } });

const truncated = (page: Page, sel: string) => page.locator(sel).evaluateAll((els) =>
  els.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => `${e.textContent} ${e.scrollWidth}>${e.clientWidth}`));
const noHScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

test('320x568: menu tiles, player panels, tutorial fit', async ({ page, logs }, info) => {
  test.skip(info.project.name !== 'm360', 'одна прогонка достаточно: вьюпорт задан явно');
  await openFresh(page);
  expect(await truncated(page, '.m-tile-t')).toEqual([]);
  expect(await noHScroll(page)).toBe(true);

  await openMode(page);
  await T(page, 'menu-pvp').click();
  await boardReady(page);
  expect(await truncated(page, '.pb-txt b, .pb-txt span')).toEqual([]);
  const bar = (await page.locator('.bottom .pbar').boundingBox())!;
  const score = (await T(page, 'score-0').boundingBox())!;
  const name = (await page.locator('.bottom .pb-txt').boundingBox())!;
  expect(name.x + name.width).toBeLessThanOrEqual(score.x + 0.5); // счёт не налезает на имя
  expect(bar.x + bar.width).toBeLessThanOrEqual(320);
  expect(await noHScroll(page)).toBe(true);

  await page.goto('/'); await T(page, 'menu-howto').click();
  await expect(T(page, 'tut-step-goal')).toBeVisible();
  for (const id of ['tut-next', 'tut-skip', 'tut-wall', 'tut-confirm']) {
    const b = (await T(page, id).boundingBox())!;
    expect(b.y + b.height, `${id} в пределах экрана`).toBeLessThanOrEqual(568);
  }
});
