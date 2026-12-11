import { test, expect, T, startPvp, openFresh, openMode, boardReady, cell, movePawn, placeWall, playToWin } from './helpers';
import type { Page, TestInfo } from '@playwright/test';

async function noScroll(page: Page) {
  const r = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
    sh: document.documentElement.scrollHeight, ch: document.documentElement.clientHeight,
    bsw: document.body.scrollWidth, bsh: document.body.scrollHeight,
  }));
  expect(r.sw, 'h-scroll').toBeLessThanOrEqual(r.cw);
  expect(r.sh, 'v-scroll').toBeLessThanOrEqual(r.ch);
  expect(r.bsw).toBeLessThanOrEqual(r.cw);
  expect(r.bsh).toBeLessThanOrEqual(r.ch);
}
async function inViewport(page: Page, id: string) {
  const b = (await T(page, id).boundingBox())!;
  const v = page.viewportSize()!;
  expect(b.x).toBeGreaterThanOrEqual(0); expect(b.y).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width).toBeLessThanOrEqual(v.width); expect(b.y + b.height).toBeLessThanOrEqual(v.height);
}
async function minSizes(page: Page, ids: string[]) {
  for (const id of ids) {
    const b = (await T(page, id).boundingBox())!;
    expect(b.width, `${id} width`).toBeGreaterThanOrEqual(40);
    expect(b.height, `${id} height`).toBeGreaterThanOrEqual(40);
  }
}
const shot = async (page: Page, info: TestInfo, name: string) => {
  if (info.project.name === 'm430') return;
  await page.waitForTimeout(450); // дать закончиться анимациям
  await page.screenshot({ path: `qa/screenshots/${info.project.name}-${name}.png` });
};

test('layout: menu, difficulty, game, overlays, result', async ({ page, logs }, info) => {
  await openFresh(page);
  await noScroll(page);
  await minSizes(page, ['menu-play', 'menu-settings', 'menu-chars', 'menu-rooms', 'menu-ach', 'menu-howto']);
  await shot(page, info, 'menu');
  await openMode(page);
  await minSizes(page, ['menu-pvp', 'menu-bot']);
  await T(page, 'menu-bot').click();
  await noScroll(page);
  await minSizes(page, ['level-easy', 'level-medium', 'level-hard', 'menu-back']);
  await T(page, 'menu-back').click();
  await T(page, 'menu-pvp').click();
  await boardReady(page);
  await noScroll(page);
  await inViewport(page, 'board');
  await minSizes(page, ['btn-pause', 'btn-settings', 'btn-play', 'wall-counter-0', 'wall-counter-1']);
  // walls of both colors
  await placeWall(page, 1, 2, 'H');
  await placeWall(page, 5, 2, 'V');
  await placeWall(page, 3, 5, 'H');
  await placeWall(page, 6, 6, 'V');
  await movePawn(page, 4, 7);
  await movePawn(page, 4, 1);
  await noScroll(page);
  await inViewport(page, 'board');
  await shot(page, info, 'game');
  await T(page, 'wall-counter-0').click();
  await shot(page, info, 'game-wallmode');
  await T(page, 'wall-counter-0').click();
  await T(page, 'btn-pause').click();
  await noScroll(page);
  await minSizes(page, ['pause-resume', 'pause-restart', 'pause-menu']);
  await shot(page, info, 'pause');
  await T(page, 'pause-resume').click();
  await T(page, 'btn-settings').click();
  await noScroll(page);
  await minSizes(page, ['set-hints', 'set-confirm', 'set-reset', 'set-close']);
  await shot(page, info, 'settings');
  await T(page, 'set-close').click();
  await T(page, 'btn-pause').click();
  await T(page, 'pause-restart').click();
  await playToWin(page);
  await expect(T(page, 'result')).toBeVisible({ timeout: 5000 });
  await noScroll(page);
  await minSizes(page, ['result-again', 'result-menu']);
  await shot(page, info, 'result');
});
