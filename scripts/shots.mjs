// Скриншоты для визуальной проверки: node scripts/shots.mjs [baseURL]  (нужен запущенный vite preview на 4173)
// → qa/phase2/png/<w>x<h>-<экран>.png
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const BASE = process.argv[2] ?? 'http://localhost:4173/';
const DIR = 'qa/phase2/png';
fs.mkdirSync(DIR, { recursive: true });
const sizes = [[360, 640], [390, 844], [430, 932]];
const browser = await chromium.launch();
for (const [w, h] of sizes) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errs = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errs.push(m.text()); });
  const T = (id) => page.getByTestId(id);
  const shot = async (name, wait = 500) => { await page.waitForTimeout(wait); await page.screenshot({ path: `${DIR}/${w}x${h}-${name}.png` }); };
  await page.goto(BASE);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await shot('menu-walk', 650);
  await shot('menu', 1600);
  await T('menu-play').click();
  await shot('sheet-mode', 700);
  await T('menu-pvp').click();
  await page.waitForTimeout(1100);
  // стены обоих цветов, затем подсказки
  const board = await T('board').boundingBox();
  const u = board.width / 104.8;
  const wall = async (p, x, y, o) => {
    await T(`wall-counter-${p}`).click();
    const cx = board.x + (2.6 + 11.2 * x + 10.6) * u, cy = board.y + (2.6 + 11.2 * y + 10.6) * u;
    await page.mouse.click(cx + (o === 'H' ? 3 * u : 0), cy + (o === 'V' ? 3 * u : 0));
    await T('btn-play').click({ force: true });
    await page.waitForTimeout(500);
  };
  await wall(0, 3, 5, 'H');
  await wall(1, 4, 2, 'V');
  await T('cell-4-7').click();
  await shot('game-hints', 400);
  await T('cell-4-7').click();
  await shot('game-walking', 180);
  await page.waitForTimeout(500);
  await T('wall-counter-1').click();
  await page.mouse.click(board.x + (2.6 + 11.2 * 4 + 10.6) * u + 3 * u, board.y + (2.6 + 11.2 * 6 + 10.6) * u);
  await shot('game-wallmode', 500);
  await T('wall-counter-1').click();
  await T('btn-pause').click();
  await shot('pause', 500);
  await T('pause-resume').click();
  await T('btn-settings').click();
  await shot('settings', 500);
  await T('set-close').click();
  // быстрая победа P0: колонка 4 вверх, P1 по колонке 5
  await T('btn-pause').click(); await T('pause-restart').click(); await page.waitForTimeout(300);
  for (let i = 0; i < 8; i++) {
    await T(`cell-4-${7 - i}`).click(); await T(`cell-4-${7 - i}`).click();
    if (i < 7) { const r = i === 0 ? 0 : i; await T(`cell-5-${r}`).click(); await T(`cell-5-${r}`).click(); }
  }
  await T('result').waitFor();
  await shot('result', 1600);
  console.log(`${w}x${h}`, errs.length ? errs : 'console clean');
  await ctx.close();
}
await browser.close();
