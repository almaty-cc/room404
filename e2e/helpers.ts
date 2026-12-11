import { test as base, expect, type Page } from '@playwright/test';

export const test = base.extend<{ logs: string[] }>({
  logs: async ({ page }, use) => {
    const logs: string[] = [];
    page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`${m.type()}: ${m.text()}`); });
    page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
    await use(logs);
    expect(logs, 'console errors/warnings').toEqual([]);
  },
});
export { expect };

export const T = (page: Page, id: string) => page.getByTestId(id);

export async function openFresh(page: Page) {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
}
/** Главное меню Phase 2: «Играть» открывает шит режима (menu-pvp / menu-bot). */
export async function openMode(page: Page) {
  await T(page, 'menu-play').click();
  await expect(T(page, 'mode-sheet')).toBeVisible();
}
/** Дождаться окончания перехода меню → игра (поле на месте, ввод доступен). */
export async function boardReady(page: Page) {
  await expect(T(page, 'board')).toBeVisible();
  await expect(page.locator('.game.enter')).toHaveCount(0);
}
export async function startPvp(page: Page) {
  await openFresh(page);
  await openMode(page);
  await T(page, 'menu-pvp').click();
  await boardReady(page);
}
export async function startBot(page: Page, level: 'easy' | 'medium' | 'hard') {
  await openFresh(page);
  await openMode(page);
  await T(page, 'menu-bot').click();
  await T(page, `level-${level}`).click();
  await boardReady(page);
}
export const cell = (page: Page, c: number, r: number) => T(page, `cell-${c}-${r}`);

/** pawn move with confirmation on: select then tap again */
export async function movePawn(page: Page, c: number, r: number, twice = true) {
  await cell(page, c, r).click();
  if (twice) await cell(page, c, r).click();
}

export async function tapWall(page: Page, x: number, y: number, o: 'H' | 'V') {
  const box = (await T(page, 'board').boundingBox())!;
  const u = box.width / 120;
  const cx = box.x + (3 + 13 * x + 11.5) * u;
  const cy = box.y + (3 + 13 * y + 11.5) * u;
  await page.mouse.click(cx + (o === 'H' ? 3 * u : 0), cy + (o === 'V' ? 3 * u : 0));
}
export async function placeWall(page: Page, x: number, y: number, o: 'H' | 'V') {
  const player = (await T(page, 'status').innerText()).includes('Ника') ? 1 : 0;
  await T(page, `wall-counter-${player}`).click();
  await tapWall(page, x, y, o);
  await expect(T(page, 'wall-preview')).toBeVisible();
  await T(page, 'btn-play').click({ force: true });
}
export const wallsLeft = async (page: Page, p: 0 | 1) =>
  Number((await T(page, `wall-counter-${p}`).innerText()).replace(/\D/g, ''));
export const turnText = (page: Page) => T(page, 'status').innerText();

/** P1 up column 4 (8 moves); P2 sidesteps to column 5 first, then down (so P1 wins the race). */
export async function playToWin(page: Page) {
  for (let i = 0; i < 8; i++) {
    await movePawn(page, 4, 7 - i);
    if (i < 7) await movePawn(page, 5, i === 0 ? 0 : i);
  }
}
