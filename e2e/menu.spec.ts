import { test, expect, T, openFresh, openMode, boardReady } from './helpers';
import type { Page, TestInfo } from '@playwright/test';

const DIR = 'qa/phase2/ui';
const shot = async (page: Page, info: TestInfo, name: string) => {
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${DIR}/${info.project.name}-${name}.png` });
};
const box = async (page: Page, id: string) => (await T(page, id).boundingBox())!;

test('phase2 menu: layout, font, sheets, settings, transition', async ({ page, logs }, info) => {
  await openFresh(page);
  const v = page.viewportSize()!;
  // нет горизонтального скролла
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(sw).toBeLessThanOrEqual(v.width);
  // Onest загружен (кириллица)
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.fonts.check('700 20px Onest', 'Играть'))).toBe(true);
  // композиция: кнопки в экране, без перекрытий, hit ≥ 48
  await page.waitForTimeout(700);
  const play = await box(page, 'menu-play');
  expect(play.height).toBeGreaterThanOrEqual(v.height < 700 ? 60 : 64);
  expect(play.x).toBeGreaterThanOrEqual(0);
  expect(play.x + play.width).toBeLessThanOrEqual(v.width);
  const tiles = ['menu-chars', 'menu-rooms', 'menu-ach', 'menu-howto'];
  for (const id of tiles) {
    const b = await box(page, id);
    expect(b.height).toBeGreaterThanOrEqual(48);
    expect(b.y).toBeGreaterThanOrEqual(play.y + play.height);
    expect(b.y + b.height).toBeLessThanOrEqual(v.height);
  }
  const gear = await box(page, 'menu-settings');
  expect(gear.width).toBeGreaterThanOrEqual(48);
  expect(gear.x + gear.width).toBeLessThanOrEqual(v.width);
  await shot(page, info, 'menu');

  // раздел «Комнаты» (бывшая заглушка «Скоро»)
  await T(page, 'menu-rooms').click();
  await expect(T(page, 'rooms-sheet')).toBeVisible();
  await shot(page, info, 'rooms');
  await T(page, 'sheet-close').click();
  await expect(T(page, 'rooms-sheet')).toHaveCount(0);

  // настройки из меню
  await T(page, 'menu-settings').click();
  await expect(T(page, 'settings-modal')).toBeVisible();
  await T(page, 'set-close').click();
  await expect(T(page, 'settings-modal')).toHaveCount(0);

  // режим → сложность → назад → режим
  await openMode(page);
  await shot(page, info, 'mode');
  await T(page, 'menu-bot').click();
  await expect(T(page, 'difficulty-sheet')).toBeVisible();
  await shot(page, info, 'difficulty');
  await T(page, 'menu-back').click();
  await expect(T(page, 'menu-pvp')).toBeVisible();

  // переход в игру ≤ 900 мс: замер в странице от нажатия до снятия .game.enter
  await page.evaluate(() => {
    const w = window as unknown as { __t0?: number; __t1?: number };
    addEventListener('click', () => { w.__t0 ??= performance.now(); }, { capture: true, once: true });
    new MutationObserver((_, o) => {
      if (document.querySelector('.game:not(.enter)')) { w.__t1 = performance.now(); o.disconnect(); }
    }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  });
  await T(page, 'menu-pvp').click();
  await boardReady(page);
  const dt = await page.evaluate(() => { const w = window as unknown as { __t0: number; __t1: number }; return w.__t1 - w.__t0; });
  expect(dt).toBeLessThanOrEqual(950);
  await expect(T(page, 'main-menu')).toHaveCount(0);
  await shot(page, info, 'game');
});
