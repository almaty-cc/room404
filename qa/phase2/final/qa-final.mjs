// Независимый QA этапа 4: node qa/phase2/final/qa-final.mjs [screens|bot|save|motion|audio|perf|all]
// dist отдаётся из подкаталога /ROOM404/ (как на GitHub Pages). Результат: qa/phase2/final/*.png + results.json
import { chromium } from '@playwright/test';
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { serveSub } from './serve-sub.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..', '..');
const PORT = 4181;
const BASE = `http://127.0.0.1:${PORT}/ROOM404/`;
const which = process.argv[2] ?? 'all';
const RES_FILE = join(HERE, 'results.json');
const R = existsSync(RES_FILE) ? JSON.parse(readFileSync(RES_FILE, 'utf8')) : {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const { srv, misses } = await serveSub(join(ROOT, 'dist'), PORT);
const browser = await chromium.launch();

async function ctxFor(w, h, extra = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, ...extra });
  const page = await ctx.newPage();
  const logs = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
  page.on('response', (r) => { if (r.status() >= 400) logs.push(`http ${r.status()} ${r.url()}`); });
  page.on('requestfailed', (r) => logs.push(`requestfailed ${r.url()} ${r.failure()?.errorText}`));
  return { ctx, page, logs };
}
const T = (page, id) => page.getByTestId(id);
async function fresh(page) { await page.goto(BASE); await page.evaluate(() => localStorage.clear()); await page.reload(); await T(page, 'menu-play').waitFor(); }
async function settle(page, ms = 700) {
  await sleep(ms);
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))));
}
async function boardReady(page) { await T(page, 'board').waitFor(); await page.waitForFunction(() => !document.querySelector('.game.enter')); }

/** Аудит экрана: гориз. скролл, размер/видимость/перекрытие интерактивных элементов, обрезанный текст. */
async function audit(page, scope) {
  return page.evaluate((scope) => {
    const de = document.documentElement, vw = innerWidth, vh = innerHeight;
    const root = (scope && [...document.querySelectorAll(scope)].pop()) || document;
    const res = { hScroll: Math.max(de.scrollWidth, document.body.scrollWidth) - vw, small: [], clipped: [], covered: [], truncated: [], cells: null, n: 0 };
    const name = (el) => el.dataset.testid || el.getAttribute('aria-label') || (el.textContent || '').trim().slice(0, 24) || el.className;
    const cellSizes = [];
    for (const el of root.querySelectorAll('button,a,input,[role=switch],[role=tab],[role=button]')) {
      const b = el.getBoundingClientRect();
      const st = getComputedStyle(el);
      if (b.width < 1 || b.height < 1 || st.visibility === 'hidden' || st.pointerEvents === 'none' || +st.opacity === 0) continue;
      // элементы внутри прокручиваемого листа за пределами его видимой области — не ошибка
      const sc = el.closest('.sheet-body,.m-sheet-body,[data-scroll]');
      res.n++;
      const id = name(el);
      if (/^cell-/.test(el.dataset.testid || '')) { cellSizes.push(Math.min(b.width, b.height)); }
      else if (Math.min(b.width, b.height) < 40) res.small.push(`${id} ${b.width.toFixed(0)}x${b.height.toFixed(0)}`);
      if (b.left < -1 || b.right > vw + 1 || b.top < -1 || b.bottom > vh + 1) { res.clipped.push(`${id} [${b.left.toFixed(0)},${b.top.toFixed(0)},${b.right.toFixed(0)},${b.bottom.toFixed(0)}]${sc ? ' (in scroll)' : ''}`); continue; }
      const cx = (b.left + b.right) / 2, cy = (b.top + b.bottom) / 2;
      const hit = document.elementFromPoint(cx, cy);
      if (!hit || !(hit === el || el.contains(hit))) res.covered.push(`${id} <- ${hit ? (hit.dataset?.testid || hit.className || hit.tagName) : 'null'}`);
    }
    for (const el of root.querySelectorAll('h1,h2,h3,p,span,b,small,strong,label,button')) {
      if (!el.childNodes.length || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
      const st = getComputedStyle(el);
      if (st.overflowX === 'visible' && st.textOverflow !== 'ellipsis') continue;
      if (el.scrollWidth > el.clientWidth + 1) res.truncated.push(`${name(el)} ${el.scrollWidth}>${el.clientWidth}`);
    }
    if (cellSizes.length) res.cells = `${cellSizes.length} cells, ${Math.min(...cellSizes).toFixed(1)}px`;
    return res;
  }, scope);
}
async function shot(page, tag, w, h, scope, out) {
  const a = await audit(page, scope);
  await page.screenshot({ path: join(HERE, `${w}x${h}-${tag}.png`) });
  out[tag] = a;
}

// ---------- 1. Экраны на 5 размерах (touch: tap вместо click) ----------
async function screens() {
  const sizes = [[320, 568], [320, 690], [360, 640], [390, 844], [430, 932]];
  R.screens = {};
  for (const [w, h] of sizes) {
    const { ctx, page, logs } = await ctxFor(w, h);
    const out = {};
    const tap = async (id) => { await T(page, id).tap(); };
    await fresh(page); await settle(page, 1200);
    await shot(page, 'menu', w, h, null, out);
    await tap('menu-settings'); await settle(page); await shot(page, 'settings-menu', w, h, '.modal', out); await tap('set-close'); await settle(page, 400);
    await tap('menu-play'); await settle(page); await shot(page, 'mode', w, h, '[data-testid=mode-sheet]', out);
    await tap('menu-bot'); await settle(page); await shot(page, 'difficulty', w, h, '[data-testid=difficulty-sheet]', out);
    await tap('menu-back'); await settle(page, 400); await tap('sheet-close'); await settle(page, 500);
    await tap('menu-chars'); await settle(page); await shot(page, 'chars', w, h, '[data-testid=chars-sheet]', out); await tap('sheet-close'); await settle(page, 400);
    await tap('menu-rooms'); await settle(page); await shot(page, 'rooms', w, h, '[data-testid=rooms-sheet]', out); await tap('sheet-close'); await settle(page, 400);
    await tap('menu-ach'); await settle(page); await shot(page, 'achievements', w, h, '[data-testid=ach-sheet]', out);
    await tap('ach-tab-stats'); await settle(page); await shot(page, 'stats', w, h, '[data-testid=ach-sheet]', out); await tap('sheet-close'); await settle(page, 400);
    await tap('menu-howto'); await settle(page, 1000); await shot(page, 'tutorial', w, h, null, out); await tap('tut-skip'); await settle(page, 600);
    // pvp
    await tap('menu-play'); await settle(page, 400); await tap('menu-pvp'); await boardReady(page); await settle(page, 600);
    await shot(page, 'game-pvp', w, h, null, out);
    await T(page, 'cell-4-7').tap(); await T(page, 'cell-4-7').tap(); await settle(page, 1200);
    await tap('wall-counter-1'); await settle(page, 300);
    const box = await T(page, 'board').boundingBox(); const u = box.width / 120;
    await page.touchscreen.tap(box.x + (3 + 13 * 3 + 11.5) * u + 3 * u, box.y + (3 + 13 * 4 + 11.5) * u);
    await T(page, 'wall-preview').waitFor(); await settle(page, 300);
    await shot(page, 'game-wall', w, h, null, out);
    await T(page, 'btn-play').tap({ force: true }); await settle(page, 800);
    await tap('btn-settings'); await settle(page); await shot(page, 'settings-game', w, h, '.modal', out); await tap('set-close'); await settle(page, 300);
    await tap('btn-pause'); await settle(page); await shot(page, 'pause', w, h, '.modal', out);
    await tap('pause-menu'); await settle(page); await shot(page, 'exit-confirm', w, h, '.modal', out);
    await tap('exit-yes'); await T(page, 'menu-continue').waitFor(); await settle(page, 1000);
    await shot(page, 'menu-continue', w, h, null, out);
    // reload → continue
    await page.reload(); await T(page, 'menu-continue').waitFor(); await tap('menu-continue'); await boardReady(page);
    out.resumeOk = await T(page, 'wall-H-3-4').count() === 1 && (await T(page, 'wall-counter-1').innerText()).includes('9');
    // result: restart and race
    await tap('btn-pause'); await tap('pause-restart'); await settle(page, 600);
    for (let i = 0; i < 8; i++) {
      await T(page, `cell-4-${7 - i}`).tap(); await T(page, `cell-4-${7 - i}`).tap();
      if (i < 7) { const r = i === 0 ? 0 : i; await T(page, `cell-5-${r}`).tap(); await T(page, `cell-5-${r}`).tap(); }
    }
    await T(page, 'result').waitFor({ timeout: 15000 }); await settle(page, 1500);
    await shot(page, 'result', w, h, null, out);
    await tap('result-menu'); await settle(page, 800);
    // bot medium + daily
    await tap('menu-play'); await settle(page, 400); await tap('menu-bot'); await settle(page, 300); await tap('level-medium'); await boardReady(page); await settle(page, 600);
    await shot(page, 'game-bot', w, h, null, out);
    await tap('btn-pause'); await tap('pause-menu'); await settle(page, 300); out.botUnstartedExitAsks = await T(page, 'exit-modal').count(); if (out.botUnstartedExitAsks) await tap('exit-yes'); await settle(page, 900);
    await tap('menu-play'); await settle(page, 400); await tap('menu-daily'); await boardReady(page); await settle(page, 600);
    await shot(page, 'game-daily', w, h, null, out);
    out.logs = logs;
    R.screens[`${w}x${h}`] = out;
    console.log(`${w}x${h}`, JSON.stringify(out));
    await ctx.close();
  }
}

// ---------- 3. Бот: партия до результата + проверка правил ----------
function edges(walls) {
  const down = new Set(), right = new Set();
  for (const w of walls) {
    if (w.o === 'H') { down.add(`${w.x},${w.y}`); down.add(`${w.x + 1},${w.y}`); }
    else { right.add(`${w.x},${w.y}`); right.add(`${w.x},${w.y + 1}`); }
  }
  return { down, right };
}
function dist(walls, from, goalRow) {
  const e = edges(walls); const seen = new Map([[`${from.c},${from.r}`, 0]]); const q = [from];
  while (q.length) {
    const p = q.shift(); const d = seen.get(`${p.c},${p.r}`);
    if (p.r === goalRow) return d;
    const nb = [];
    if (p.r > 0 && !e.down.has(`${p.c},${p.r - 1}`)) nb.push({ c: p.c, r: p.r - 1 });
    if (p.r < 8 && !e.down.has(`${p.c},${p.r}`)) nb.push({ c: p.c, r: p.r + 1 });
    if (p.c > 0 && !e.right.has(`${p.c - 1},${p.r}`)) nb.push({ c: p.c - 1, r: p.r });
    if (p.c < 8 && !e.right.has(`${p.c},${p.r}`)) nb.push({ c: p.c + 1, r: p.r });
    for (const n of nb) { const k = `${n.c},${n.r}`; if (!seen.has(k)) { seen.set(k, d + 1); q.push(n); } }
  }
  return Infinity;
}
/** Независимая проверка правил по состоянию: границы, наложения, пересечения, путь у обоих. */
function checkRules(g) {
  const errs = [];
  const ws = g.walls;
  ws.forEach((w, i) => {
    if (!(w.x >= 0 && w.x <= 7 && w.y >= 0 && w.y <= 7)) errs.push(`oob ${JSON.stringify(w)}`);
    ws.slice(i + 1).forEach((v) => {
      if (w.o === v.o && w.x === v.x && w.y === v.y) errs.push('dup');
      if (w.o !== v.o && w.x === v.x && w.y === v.y) errs.push(`cross ${JSON.stringify([w, v])}`);
      if (w.o === v.o && w.o === 'H' && w.y === v.y && Math.abs(w.x - v.x) === 1) errs.push('overlapH');
      if (w.o === v.o && w.o === 'V' && w.x === v.x && Math.abs(w.y - v.y) === 1) errs.push('overlapV');
    });
  });
  if (dist(ws, g.pawns[0], 0) === Infinity) errs.push('P0 no path');
  if (dist(ws, g.pawns[1], 8) === Infinity) errs.push('P1 no path');
  if (g.wallsLeft[0] < 0 || g.wallsLeft[1] < 0) errs.push('wallsLeft<0');
  return errs;
}
const readGame = (page) => page.evaluate(() => { try { return JSON.parse(localStorage.getItem('room404.save')).resume?.game ?? null; } catch { return null; } });

async function botGames() {
  R.bot = {};
  for (const level of ['easy', 'medium', 'hard']) {
    const { ctx, page, logs } = await ctxFor(390, 844);
    await fresh(page);
    await T(page, 'menu-play').click(); await T(page, 'menu-bot').click(); await T(page, `level-${level}`).click(); await boardReady(page);
    const t0 = Date.now(); let human = 0, ruleErrs = [], botThink = [], last = null, wallSpan = [];
    for (let i = 0; i < 120; i++) {
      // ждать свой ход или результат
      const tw = Date.now();
      await page.waitForFunction(() => !!document.querySelector('[data-testid="result"]') || (!/Бот/.test(document.querySelector('[data-testid="status"]')?.textContent ?? '') && document.querySelectorAll('.tile.move').length > 0), null, { timeout: 30000 });
      if (i > 0) botThink.push(Date.now() - tw);
      if (await T(page, 'result').count()) break;
      const g = await readGame(page);
      if (g) { ruleErrs.push(...checkRules(g)); last = g; }
      // человек: легальная подсвеченная клетка с минимальной длиной пути (независимый BFS)
      const ids = await page.locator('.tile.move').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
      const cands = ids.map((id) => { const [, c, r] = id.split('-').map(Number); return { c, r, d: dist(g?.walls ?? [], { c, r }, 0) }; }).sort((a, b) => a.d - b.d);
      const b = cands[0];
      await T(page, `cell-${b.c}-${b.r}`).click(); await T(page, `cell-${b.c}-${b.r}`).click(); human++;
      await sleep(150);
    }
    await T(page, 'result').waitFor({ timeout: 30000 }).catch(() => {});
    const resultText = await T(page, 'result').innerText().catch(() => 'NO RESULT');
    // ширина отрисованной стены ≈ 2 клетки
    if (last && last.walls.length) {
      await page.goto(BASE); // состояние уже завершено; измерим стены на последнем сохранённом положении нельзя — меряем в сцене ниже
    }
    const save = await page.evaluate(() => JSON.parse(localStorage.getItem('room404.save')));
    R.bot[level] = { human, ms: Date.now() - t0, botThinkMaxMs: Math.max(0, ...botThink), botThinkAvgMs: Math.round(botThink.reduce((a, b) => a + b, 0) / (botThink.length || 1)), wallsOnBoard: last?.walls.length ?? 0, botWallsUsed: last ? 10 - last.wallsLeft[1] : 0, ruleErrs: [...new Set(ruleErrs)], result: resultText.replace(/\s+/g, ' ').slice(0, 80), statsBot: save.profile?.stats?.bot ?? save.profile?.stats, logs };
    console.log('bot', level, JSON.stringify(R.bot[level]));
    await ctx.close();
  }
  // Геометрия стен: стена занимает 2 клетки + 1 зазор, ровно на ребре
  const { ctx, page, logs } = await ctxFor(360, 640);
  await fresh(page); await T(page, 'menu-play').click(); await T(page, 'menu-pvp').click(); await boardReady(page);
  for (const [x, y, o, p] of [[0, 0, 'H', 0], [7, 7, 'V', 1], [3, 4, 'H', 0]]) {
    await T(page, `wall-counter-${p}`).click();
    const box = await T(page, 'board').boundingBox(); const u = box.width / 120;
    await page.mouse.click(box.x + (3 + 13 * x + 11.5) * u + (o === 'H' ? 3 * u : 0), box.y + (3 + 13 * y + 11.5) * u + (o === 'V' ? 3 * u : 0));
    await T(page, 'wall-preview').waitFor(); await T(page, 'btn-play').click({ force: true }); await T(page, `wall-${o}-${x}-${y}`).waitFor();
  }
  await sleep(2000); await page.screenshot({ path: join(HERE, '360x640-wall-geometry.png') });
  R.wallGeom = await page.evaluate(() => {
    const cell = (c, r) => document.querySelector(`[data-testid="cell-${c}-${r}"]`).getBoundingClientRect();
    return [...document.querySelectorAll('[data-testid^="wall-H-"],[data-testid^="wall-V-"]')].map((el) => {
      const [, o, x, y] = el.dataset.testid.split('-'); const b = el.getBoundingClientRect(); const a = cell(+x, +y), z = cell(+x + 1, +y + 1);
      const span = o === 'H' ? [b.left - a.left, b.right - z.right, (b.top + b.bottom) / 2 - (a.bottom + z.top) / 2] : [b.top - a.top, b.bottom - z.bottom, (b.left + b.right) / 2 - (a.right + z.left) / 2];
      return `${el.dataset.testid}: start ${span[0].toFixed(1)} end ${span[1].toFixed(1)} centerOff ${span[2].toFixed(1)} (cell ${a.width.toFixed(1)})`;
    });
  });
  R.wallGeomLogs = logs;
  console.log('wallGeom', R.wallGeom);
  await ctx.close();
}

// ---------- 4. Сохранения ----------
async function saves() {
  R.save = {};
  const cases = {
    garbage: { 'room404.save': '{not json' },
    wrongTypes: { 'room404.save': JSON.stringify({ v: 2, settings: { hints: 'yes', sound: 5 }, score: ['a', -3], profile: 7, resume: { mode: 'pvp', game: { walls: 'x' } } }) },
    illegalResume: { 'room404.save': JSON.stringify({ v: 2, score: [1, 1], resume: { mode: 'pvp', level: 'easy', game: { pawns: [{ c: 4, r: 8 }, { c: 4, r: 0 }], wallsLeft: [8, 10], walls: [{ o: 'H', x: 3, y: 4 }, { o: 'H', x: 3, y: 4 }], turn: 0, winner: null }, owners: [0, 0], facing: ['up', 'down'], tally: {}, daily: null } }) },
    future: { 'room404.save': JSON.stringify({ v: 99, score: [2, 0], extra: { a: 1 } }) },
    nullValue: { 'room404.save': 'null' },
    legacyV1: { 'room404.v1': JSON.stringify({ score: [3, 2], settings: { hints: false, confirm: true, vibro: false } }) },
  };
  for (const [name, kv] of Object.entries(cases)) {
    const { ctx, page, logs } = await ctxFor(390, 844);
    await page.goto(BASE); await page.evaluate((kv) => { localStorage.clear(); for (const [k, v] of Object.entries(kv)) localStorage.setItem(k, v); }, kv);
    await page.reload(); await T(page, 'menu-play').waitFor({ timeout: 8000 }).catch(() => logs.push('menu not shown'));
    await sleep(800);
    const st = await page.evaluate(() => ({ keys: Object.keys(localStorage), save: localStorage.getItem('room404.save') }));
    const cont = await T(page, 'menu-continue').count();
    await T(page, 'menu-play').click(); const score = (await T(page, 'menu-score').getAttribute('aria-label')) ?? '';
    // играть после восстановления
    await T(page, 'menu-pvp').click(); await boardReady(page); await T(page, 'cell-4-7').click(); await T(page, 'cell-4-7').click(); await sleep(600);
    let settings = null; try { settings = JSON.parse(st.save)?.settings ?? null; } catch {}
    R.save[name] = { keys: st.keys, continueShown: cont, score, settings, v: (() => { try { return JSON.parse(st.save)?.v; } catch { return 'unparsable'; } })(), logs };
    console.log('save', name, JSON.stringify(R.save[name]));
    await ctx.close();
  }
  // перезагрузка посреди хода бота
  const { ctx, page, logs } = await ctxFor(390, 844);
  await fresh(page); await T(page, 'menu-play').click(); await T(page, 'menu-bot').click(); await T(page, 'level-hard').click(); await boardReady(page);
  await T(page, 'cell-4-7').click(); await T(page, 'cell-4-7').click();
  await page.reload(); await T(page, 'menu-continue').waitFor();
  const label = await T(page, 'menu-continue').innerText();
  await T(page, 'menu-continue').click(); await boardReady(page);
  await page.waitForFunction(() => !/Бот/.test(document.querySelector('[data-testid="status"]')?.textContent ?? ''), null, { timeout: 15000 });
  const g = await readGame(page);
  R.save.reloadDuringBotTurn = { label: label.replace(/\s+/g, ' '), plies: g ? `p0 ${JSON.stringify(g.pawns[0])} turn ${g.turn}` : null, rules: g ? checkRules(g) : 'no game', logs };
  console.log('save reloadBot', JSON.stringify(R.save.reloadDuringBotTurn));
  await ctx.close();
}

// ---------- 5. reduced motion + lite ----------
async function motion() {
  R.motion = {};
  for (const [name, extra, init] of [['normal', {}, null], ['reduced', { reducedMotion: 'reduce' }, null], ['lite-cpu2', {}, () => Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 2 })]]) {
    const { ctx, page, logs } = await ctxFor(390, 844, extra);
    if (init) await page.addInitScript(init);
    await fresh(page); await sleep(1200);
    const menu = await page.evaluate(() => ({ lite: document.documentElement.classList.contains('lite'), running: document.getAnimations().filter((a) => a.playState === 'running').length, infinite: document.getAnimations().filter((a) => a.effect?.getTiming().iterations === Infinity && a.playState === 'running').length }));
    await T(page, 'menu-play').click(); await T(page, 'mode-sheet').waitFor();
    const t0 = await page.evaluate(() => performance.now());
    await T(page, 'menu-pvp').click(); await boardReady(page);
    const enterMs = Math.round(await page.evaluate(() => performance.now()) - t0);
    await T(page, 'cell-4-7').click(); const m0 = Date.now(); await T(page, 'cell-4-7').click();
    await page.waitForFunction(() => document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity && a.playState === 'running').length === 0, null, { timeout: 5000 }).catch(() => {});
    const moveAnimMs = Date.now() - m0;
    await page.screenshot({ path: join(HERE, `390x844-motion-${name}.png`) });
    R.motion[name] = { ...menu, enterMs, moveSettleMs: moveAnimMs, logs };
    console.log('motion', name, JSON.stringify(R.motion[name]));
    await ctx.close();
  }
}

// ---------- 8. Звук ----------
async function audio() {
  const { ctx, page, logs } = await ctxFor(390, 844);
  await page.addInitScript(() => {
    const log = (window.__ac = []);
    for (const k of ['AudioContext', 'webkitAudioContext']) {
      const O = window[k]; if (!O) continue;
      window[k] = class extends O { constructor(...a) { super(...a); log.push({ t: performance.now(), activation: navigator.userActivation?.hasBeenActive ?? null }); window.__acInst = this; } };
    }
  });
  await fresh(page); await sleep(2500);
  const beforeGesture = await page.evaluate(() => window.__ac.length);
  await page.mouse.move(100, 100); await page.mouse.wheel(0, 50); await sleep(300);
  const afterHover = await page.evaluate(() => window.__ac.length);
  await T(page, 'menu-play').click(); await sleep(400);
  const afterTap = await page.evaluate(() => ({ n: window.__ac.length, activation: window.__ac[0]?.activation, state: window.__acInst?.state }));
  await T(page, 'sheet-close').click(); await sleep(300);
  await T(page, 'menu-settings').click(); await T(page, 'set-sound').click(); await T(page, 'set-music').click(); await sleep(500);
  const toggled = await page.evaluate(() => ({ n: window.__ac.length, state: window.__acInst?.state, aria: [...document.querySelectorAll('[role=switch]')].map((e) => `${e.dataset.testid}=${e.getAttribute('aria-checked')}`) }));
  await T(page, 'set-sound').click(); await T(page, 'set-music').click(); await T(page, 'set-close').click(); await sleep(300);
  await T(page, 'menu-play').click(); await T(page, 'menu-pvp').click(); await boardReady(page); await T(page, 'cell-4-7').click(); await T(page, 'cell-4-7').click(); await sleep(600);
  // без Web Audio API
  const { ctx: c2, page: p2, logs: l2 } = await ctxFor(390, 844);
  await p2.addInitScript(() => { delete window.AudioContext; delete window.webkitAudioContext; window.AudioContext = undefined; });
  await fresh(p2); await T(p2, 'menu-play').click(); await T(p2, 'menu-pvp').click(); await boardReady(p2); await T(p2, 'cell-4-7').click(); await T(p2, 'cell-4-7').click(); await sleep(500);
  // vibrate отсутствует / бросает
  const { ctx: c3, page: p3, logs: l3 } = await ctxFor(390, 844);
  await p3.addInitScript(() => { navigator.vibrate = () => { throw new Error('nope'); }; });
  await fresh(p3); await T(p3, 'menu-play').click(); await T(p3, 'menu-pvp').click(); await boardReady(p3); await T(p3, 'cell-4-7').click(); await T(p3, 'cell-4-7').click(); await sleep(500);
  R.audio = { beforeGesture, afterHover, afterTap, toggled, logs, noWebAudioLogs: l2, throwingVibrateLogs: l3 };
  console.log('audio', JSON.stringify(R.audio));
  await ctx.close(); await c2.close(); await c3.close();
}

// ---------- 7. Производительность ----------
async function perf() {
  R.perf = {};
  for (const cpu of [1, 4]) {
    const { ctx, page, logs } = await ctxFor(390, 844);
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    await page.addInitScript(() => {
      window.__lt = [];
      try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push({ s: Math.round(e.startTime), d: Math.round(e.duration) }); }).observe({ type: 'longtask', buffered: true }); } catch {}
    });
    await page.goto(BASE); await page.evaluate(() => localStorage.clear());
    await cdp.send('Network.enable'); await cdp.send('Network.clearBrowserCache');
    await page.reload({ waitUntil: 'load' }); await T(page, 'menu-play').waitFor(); await sleep(1500);
    const nav = await page.evaluate(() => {
      const n = performance.getEntriesByType('navigation')[0]; const res = performance.getEntriesByType('resource');
      const fcp = performance.getEntriesByType('paint').find((p) => p.name === 'first-contentful-paint')?.startTime;
      const by = {}; for (const r of res) { const ext = (r.name.split('?')[0].match(/\.(\w+)$/) || [])[1] || 'other'; by[ext] = (by[ext] || 0) + r.encodedBodySize; }
      return { dcl: Math.round(n.domContentLoadedEventEnd), load: Math.round(n.loadEventEnd), fcp: Math.round(fcp ?? -1), requests: res.length, kbByType: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, Math.round(v / 1024)])), kbTotal: Math.round(res.reduce((a, r) => a + r.encodedBodySize, 0) / 1024) };
    });
    const fps = (ms) => page.evaluate((ms) => new Promise((ok) => { let n = 0, worst = 0, prev = performance.now(); const t0 = prev; const f = (t) => { n++; worst = Math.max(worst, t - prev); prev = t; if (t - t0 < ms) requestAnimationFrame(f); else ok({ fps: Math.round((n * 1000) / (t - t0)), worstFrameMs: Math.round(worst) }); }; requestAnimationFrame(f); }), ms);
    const menuFps = await fps(2000);
    await T(page, 'menu-play').click(); await T(page, 'menu-pvp').click(); await boardReady(page); await sleep(500);
    const lt0 = await page.evaluate(() => window.__lt.length);
    // ходьба: 6 ходов, во время анимации меряем FPS
    const walk = [];
    for (const [c, r] of [[4, 7], [4, 1], [4, 6], [4, 2], [4, 5], [4, 3]]) {
      await T(page, `cell-${c}-${r}`).click(); const p = fps(700); await T(page, `cell-${c}-${r}`).click(); walk.push(await p);
    }
    // стена
    await T(page, 'wall-counter-0').click(); const box = await T(page, 'board').boundingBox(); const u = box.width / 120;
    await page.mouse.click(box.x + (3 + 13 * 1 + 11.5) * u + 3 * u, box.y + (3 + 13 * 1 + 11.5) * u); await T(page, 'wall-preview').waitFor();
    const wp = fps(700); await T(page, 'btn-play').click({ force: true }); walk.push(await wp);
    await sleep(300);
    const lts = await page.evaluate((i) => window.__lt.slice(i), lt0);
    const loadLts = await page.evaluate((i) => window.__lt.slice(0, i), lt0);
    R.perf[`cpu${cpu}x`] = { nav, menuFps, walkFps: walk, longTasksDuringPlay: lts, longTasksDuringLoad: loadLts, logs };
    console.log('perf', cpu, JSON.stringify(R.perf[`cpu${cpu}x`]));
    await ctx.close();
  }
}

try {
  if (which === 'screens' || which === 'all') await screens();
  if (which === 'bot' || which === 'all') await botGames();
  if (which === 'save' || which === 'all') await saves();
  if (which === 'motion' || which === 'all') await motion();
  if (which === 'audio' || which === 'all') await audio();
  if (which === 'perf' || which === 'all') await perf();
  R.serverMisses = misses;
  console.log('server 404s:', JSON.stringify(misses));
} finally {
  writeFileSync(RES_FILE, JSON.stringify(R, null, 1));
  await browser.close(); srv.close();
}
