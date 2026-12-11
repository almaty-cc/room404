import { test, expect, T, startPvp, openFresh, openMode, cell, movePawn, tapWall, placeWall, wallsLeft, turnText, playToWin } from './helpers';

test.describe('pvp', () => {
  test('menu -> pvp, pawn move: select + Play', async ({ page, logs }) => {
    await startPvp(page);
    await expect(T(page, 'btn-play')).toBeDisabled();
    await cell(page, 4, 7).click();
    await expect(T(page, 'btn-play')).toBeEnabled();
    await T(page, 'btn-play').click({ force: true });
    expect(await turnText(page)).toContain('Ника');
    await expect(T(page, 'btn-play')).toBeDisabled();
  });

  test('pawn move: select + second tap', async ({ page, logs }) => {
    await startPvp(page);
    await movePawn(page, 4, 7);
    expect(await turnText(page)).toContain('Ника');
    await movePawn(page, 4, 1);
    expect(await turnText(page)).toContain('Тимур');
  });

  test('illegal pawn cell ignored', async ({ page, logs }) => {
    await startPvp(page);
    await cell(page, 0, 0).click();
    await expect(T(page, 'btn-play')).toBeDisabled();
    expect(await turnText(page)).toContain('Тимур');
  });

  test('wall mode: preview, rotate, cancel, confirm, counter', async ({ page, logs }) => {
    await startPvp(page);
    await T(page, 'wall-counter-0').click();
    await expect(T(page, 'wall-slot')).toBeVisible();
    await expect(T(page, 'btn-play')).toBeDisabled();
    await tapWall(page, 3, 3, 'H');
    const prev = T(page, 'wall-preview');
    await expect(prev).toBeVisible();
    const b1 = (await prev.boundingBox())!;
    expect(b1.width).toBeGreaterThan(b1.height);
    await expect(T(page, 'btn-play')).toBeEnabled();
    await tapWall(page, 3, 3, 'H'); // same point -> rotate
    const b2 = (await prev.boundingBox())!;
    expect(b2.height).toBeGreaterThan(b2.width);
    await tapWall(page, 3, 3, 'H');
    const b3 = (await prev.boundingBox())!;
    expect(b3.width).toBeGreaterThan(b3.height);
    // cancel by tapping outside the board
    await page.mouse.click(5, 5);
    await expect(prev).toHaveCount(0);
    await tapWall(page, 3, 3, 'H');
    await T(page, 'btn-play').click({ force: true });
    await expect(page.locator('[data-testid^="wall-H-"]')).toHaveCount(1);
    expect(await wallsLeft(page, 0)).toBe(9);
    expect(await wallsLeft(page, 1)).toBe(10);
    expect(await turnText(page)).toContain('Ника');
  });

  test('wall mode toggle off via capsule', async ({ page, logs }) => {
    await startPvp(page);
    await T(page, 'wall-counter-0').click();
    await expect(T(page, 'wall-slot')).toBeVisible();
    await T(page, 'wall-counter-0').click();
    await expect(T(page, 'wall-slot')).toHaveCount(0);
  });

  test('illegal wall (overlap) not placed, Play disabled', async ({ page, logs }) => {
    await startPvp(page);
    await placeWall(page, 3, 3, 'H');
    await movePawn(page, 4, 1);
    await T(page, 'wall-counter-0').click();
    await tapWall(page, 4, 3, 'H'); // overlaps H(3,3)
    await expect(T(page, 'btn-play')).toBeDisabled();
    await T(page, 'btn-play').click({ force: true });
    await expect(page.locator('[data-testid^="wall-H-"]')).toHaveCount(1);
    expect(await wallsLeft(page, 0)).toBe(9);
    // cross
    await tapWall(page, 3, 3, 'V');
    await expect(T(page, 'btn-play')).toBeDisabled();
  });

  test('alternating turns with mixed actions + wall owner colors', async ({ page, logs }) => {
    await startPvp(page);
    await placeWall(page, 1, 1, 'H');
    expect(await turnText(page)).toContain('Ника');
    await placeWall(page, 5, 5, 'V');
    expect(await turnText(page)).toContain('Тимур');
    await movePawn(page, 4, 7);
    expect(await turnText(page)).toContain('Ника');
    expect(await wallsLeft(page, 0)).toBe(9);
    expect(await wallsLeft(page, 1)).toBe(9);
    // non-active capsule inactive
    await expect(T(page, 'wall-counter-0')).toBeDisabled();
  });

  test('pause: resume / restart / menu', async ({ page, logs }) => {
    await startPvp(page);
    await movePawn(page, 4, 7);
    await T(page, 'btn-pause').click();
    await expect(T(page, 'pause-modal')).toBeVisible();
    await cell(page, 4, 1).click({ force: true }).catch(() => {});
    await T(page, 'pause-resume').click();
    await expect(T(page, 'pause-modal')).toHaveCount(0);
    expect(await turnText(page)).toContain('Ника');
    await T(page, 'btn-pause').click();
    await T(page, 'pause-restart').click();
    await expect(T(page, 'pause-modal')).toHaveCount(0);
    expect(await turnText(page)).toContain('Тимур');
    expect(await wallsLeft(page, 0)).toBe(10);
    await T(page, 'btn-pause').click();
    await T(page, 'pause-menu').click();
    await expect(T(page, 'menu-play')).toBeVisible();
  });

  test('settings: hints toggle, confirm toggle, reset score, close', async ({ page, logs }) => {
    await startPvp(page);
    const hints = page.locator('.tile.move');
    expect(await hints.count()).toBeGreaterThan(0);
    await expect(page.locator('.tile.move svg.arrow').first()).toBeVisible();
    await T(page, 'btn-settings').click();
    await expect(T(page, 'settings-modal')).toBeVisible();
    await T(page, 'set-hints').click();
    await expect(T(page, 'set-hints')).toHaveAttribute('aria-checked', 'false');
    await T(page, 'set-close').click();
    await expect(T(page, 'settings-modal')).toHaveCount(0);
    await expect(page.locator('.tile.move svg.arrow')).toHaveCount(0);
    // confirm off -> immediate move
    await T(page, 'btn-settings').click();
    await T(page, 'set-confirm').click();
    await T(page, 'set-close').click();
    await cell(page, 4, 7).click();
    expect(await turnText(page)).toContain('Ника');
    // reset score
    await playToWinImmediate(page);
    await expect(T(page, 'result')).toBeVisible();
    await T(page, 'result-again').click();
    await T(page, 'btn-settings').click();
    await expect(T(page, 'set-reset')).toContainText('1:0');
    await T(page, 'set-reset').click();
    await expect(T(page, 'set-reset')).toContainText('0:0');
    await T(page, 'set-close').click();
    await expect(T(page, 'score-0')).toHaveText('0');
  });

  test('full game to win, score +1, again, menu, reload persistence', async ({ page, logs }) => {
    await startPvp(page);
    await playToWin(page);
    await expect(T(page, 'result')).toBeVisible({ timeout: 5000 });
    await T(page, 'result-again').click();
    await expect(T(page, 'board')).toBeVisible();
    await expect(T(page, 'score-0')).toHaveText('1');
    expect(await wallsLeft(page, 0)).toBe(10);
    await T(page, 'btn-settings').click();
    await T(page, 'set-hints').click();
    await T(page, 'set-close').click();
    await T(page, 'btn-pause').click();
    await T(page, 'pause-menu').click();
    await page.reload();
    await openMode(page);
    await T(page, 'menu-pvp').click();
    await expect(T(page, 'score-0')).toHaveText('1');
    await expect(page.locator('.tile.move svg.arrow')).toHaveCount(0); // hints persisted off
    await T(page, 'btn-pause').click();
    await T(page, 'pause-menu').click();
    // result -> menu path
    await openMode(page);
    await T(page, 'menu-pvp').click();
    await playToWin(page);
    await expect(T(page, 'result')).toBeVisible({ timeout: 5000 });
    await T(page, 'result-menu').click();
    await expect(T(page, 'menu-play')).toBeVisible();
  });

  test('no input after win', async ({ page, logs }) => {
    await startPvp(page);
    await playToWin(page);
    await expect(T(page, 'result')).toBeVisible({ timeout: 5000 });
    await expect(T(page, 'board')).toHaveCount(0);
  });
});

async function playToWinImmediate(page: import('@playwright/test').Page) {
  // confirm off: single taps. State: P1 at (4,7), P2 to move.
  await cell(page, 5, 0).click();
  for (let i = 0; i < 7; i++) {
    await cell(page, 4, 6 - i).click();
    if (i < 6) await cell(page, 5, i + 1).click();
  }
  await expect(T(page, 'result')).toBeVisible({ timeout: 5000 });
}
