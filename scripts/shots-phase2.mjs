// Скриншоты экранов этапа 3 (390×844): node scripts/shots-phase2.mjs [baseURL]  (нужен vite preview на 4173)
// → qa/phase2/png/390x844-<экран>.png
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const BASE = process.argv[2] ?? 'http://localhost:4173/';
const DIR = 'qa/phase2/png';
fs.mkdirSync(DIR, { recursive: true });
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
const errs = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errs.push(m.text()); });
const T = (id) => page.getByTestId(id);
const shot = async (name, wait = 700) => { await page.waitForTimeout(wait); await page.screenshot({ path: `${DIR}/390x844-${name}.png` }); };
// прогресс-образец: несколько партий и значков, чтобы экраны не были пустыми
await page.goto(BASE);
await page.evaluate(() => {
  const st = (g, w, l, s, b, f) => ({ games: g, wins: w, losses: l, streak: s, best: b, fastest: f, last: -1 });
  localStorage.setItem('room404.save', JSON.stringify({ v: 2, score: [4, 2], settings: { hints: true, confirm: true, vibro: true, sound: true, music: false },
    profile: { stats: { pvp: st(3, 2, 1, 1, 2, 11), easy: st(2, 2, 0, 2, 2, 9), medium: st(3, 1, 2, 0, 1, 14), hard: st(0, 0, 0, 0, 0, 0) },
      counters: { walls: 9, jumps: 1, cleanWins: 1, detourWins: 1 }, ach: { 'first-game': Date.now(), 'first-win': Date.now(), 'first-wall': Date.now(), jump: Date.now(), 'local-pair': Date.now(), 'clean-run': Date.now(), 'fast-finish': Date.now(), detour: Date.now() },
      daily: [], tutorialDone: false, room: 'pink', heroes: ['hero', 'heroine'] }, resume: null }));
});
await page.reload();
await shot('p3-menu', 1600);
await T('menu-chars').click(); await shot('p3-characters', 900); await T('sheet-close').click(); await page.waitForTimeout(300);
await T('menu-rooms').click(); await shot('p3-rooms', 900); await T('sheet-close').click(); await page.waitForTimeout(300);
await T('menu-ach').click(); await shot('p3-achievements', 900);
await T('ach-tab-stats').click(); await shot('p3-stats', 700); await T('sheet-close').click(); await page.waitForTimeout(300);
await T('menu-play').click(); await shot('p3-mode-daily', 700);
await T('menu-daily').click(); await page.waitForTimeout(1100); await shot('p3-daily-game', 300);
await T('cell-4-7').click(); await T('cell-4-7').click(); await page.waitForTimeout(2500);
await T('btn-pause').click(); await T('pause-menu').click(); await shot('p3-exit-confirm', 500);
await T('exit-yes').click(); await shot('p3-menu-continue', 1400);
await T('menu-settings').click(); await shot('p3-settings', 500); await T('set-close').click();
await T('menu-howto').click(); await shot('p3-tutorial-goal', 800);
await T('tut-next').click(); await shot('p3-tutorial-move', 700);
// тост достижения
await T('tut-skip').click(); await page.waitForTimeout(600);
await T('menu-continue').click(); await page.waitForTimeout(1100);
await T('wall-counter-0').click();
const b = await T('board').boundingBox(); const u = b.width / 104.8;
await page.mouse.click(b.x + (2.6 + 11.2 * 1 + 10.6) * u + 3 * u, b.y + (2.6 + 11.2 * 2 + 10.6) * u);
await T('btn-play').click({ force: true });
await page.evaluate(() => {}); await shot('p3-game-room-pink', 400);
console.log('390x844', errs.length ? errs : 'console clean');
await browser.close();
