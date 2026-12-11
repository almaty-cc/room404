// Конвейер ассетов ROOM 404: assets-in/ (PNG пользователя, только чтение) → public/assets/*.webp
// + манифест src/ui/assets-manifest.ts (размеры кадров). Запуск: npm run assets
// Пустые поля обрезаются по общему (union) прямоугольнику внутри группы — масштаб кадров/поз одинаковый.
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const IN = 'assets-in', OUT = 'public/assets', MANIFEST = 'src/ui/assets-manifest.ts';
const Q = 80;
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const HEROES = {
  hero: { dir: 'ROOM404-Hero', pre: 'ROOM404-Hero-' },
  heroine: { dir: 'ROOM404-Heroine', pre: 'ROOM404-' },
};
const POSES = { front: '01-standing-front-3q', back: '02-standing-back', side: '03-standing-right', win: '04-victory', lose: '05-defeat' };
const f = (id, name) => path.join(IN, HEROES[id].dir, `${HEROES[id].pre}${name}.png`);
const out = (name) => path.join(OUT, name);

async function bbox(file) {
  const { info } = await sharp(file).trim({ threshold: 1 }).toBuffer({ resolveWithObject: true });
  return { l: -info.trimOffsetLeft, t: -info.trimOffsetTop, w: info.width, h: info.height };
}
async function union(files, pad = 6) {
  const bs = await Promise.all(files.map(bbox));
  const { width: W, height: H } = await sharp(files[0]).metadata();
  const l = Math.max(0, Math.min(...bs.map((b) => b.l)) - pad), t = Math.max(0, Math.min(...bs.map((b) => b.t)) - pad);
  const r = Math.min(W, Math.max(...bs.map((b) => b.l + b.w)) + pad), b = Math.min(H, Math.max(...bs.map((b) => b.t + b.h)) + pad);
  return { left: l, top: t, width: r - l, height: b - t };
}
const webp = (s, q = Q) => s.webp({ quality: q, alphaQuality: 90, effort: 6 });

const manifest = { heroes: {}, rooms: {}, badges: [], menu: {} };

for (const id of Object.keys(HEROES)) {
  const m = (manifest.heroes[id] = {});
  // Позы 01–05: общий кроп, высота 640
  const pf = Object.values(POSES).map((p) => f(id, p));
  const pu = await union(pf);
  const PH = 640, PW = Math.round((pu.width / pu.height) * PH);
  for (const [k, p] of Object.entries(POSES)) {
    await webp(sharp(f(id, p)).extract(pu).resize(PW, PH)).toFile(out(`${id}-${k}.webp`));
  }
  m.pose = { w: PW, h: PH };
  // Ходьба сбоку: 8 кадров → горизонтальная полоса
  const wf = Array.from({ length: 8 }, (_, i) => f(id, `08-walk-0${i + 1}`));
  const wu = await union(wf);
  const WH = 560, WW = Math.round((wu.width / wu.height) * WH);
  const frames = await Promise.all(wf.map((x) => sharp(x).extract(wu).resize(WW, WH).png().toBuffer()));
  await webp(sharp({ create: { width: WW * 8, height: WH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(frames.map((input, i) => ({ input, left: i * WW, top: 0 })))).toFile(out(`${id}-walk.webp`));
  m.walk = { w: WW, h: WH, frames: 8 };
  // Ходьба сверху: квадратный кадр по центру общего прямоугольника (ось поворота), 8 кадров → полоса
  const tf = Array.from({ length: 8 }, (_, i) => f(id, `09-walk-top-0${i + 1}`));
  const tu = await union(tf, 10);
  const side = Math.max(tu.width, tu.height), T = 200;
  const sq = { left: Math.round(tu.left + tu.width / 2 - side / 2), top: Math.round(tu.top + tu.height / 2 - side / 2), width: side, height: side };
  const tframes = await Promise.all(tf.map(async (x) => {
    const { width: W, height: H } = await sharp(x).metadata();
    // выход за холст — дополнить прозрачным
    const ext = { top: Math.max(0, -sq.top), left: Math.max(0, -sq.left), bottom: Math.max(0, sq.top + side - H), right: Math.max(0, sq.left + side - W), background: { r: 0, g: 0, b: 0, alpha: 0 } };
    const base = await sharp(x).extend(ext).png().toBuffer();
    return sharp(base).extract({ left: sq.left + ext.left, top: sq.top + ext.top, width: side, height: side }).resize(T, T).png().toBuffer();
  }));
  await webp(sharp({ create: { width: T * 8, height: T, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(tframes.map((input, i) => ({ input, left: i * T, top: 0 })))).toFile(out(`${id}-top.webp`));
  m.top = { size: T, frames: 8, facing: 'right' }; // исходник смотрит вправо
  // Токен и аватар 256
  for (const [k, n] of [['token', '06-board-token'], ['avatar', '07-score-avatar']]) {
    await webp(sharp(f(id, n)).trim({ threshold: 1 }).resize(256, 256, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }), 84).toFile(out(`${id}-${k}.webp`));
  }
}

// Фоны 1080w (меню — исходник 852w, не увеличиваем)
const bg = (src, name, w = 1080, q = Q) => webp(sharp(path.join(IN, src)).resize({ width: w, withoutEnlargement: true }), q).toFile(out(name));
await bg('Мягкий кремово-персиковый градиент.png', 'bg-menu.webp', 1080, 76);
// Заставка (статичная картинка пользователя 1080×1920)
await bg('splash.png', 'splash.webp', 1080, 80);
await bg('ROOM404-10-game-checkerboard- Игровой экран .png', 'room-checker.webp', 1080, 74);
manifest.rooms.checker = 'assets/room-checker.webp';
for (const [id, file] of [['cream', '01-cream-10-game.png'], ['pink', '02-pink-10-game.png'], ['blue', '03-blue-10-game.png']]) {
  await bg(`ROOM404-PNG/rooms/${file}`, `room-${id}.webp`, 1080, 74);
  manifest.rooms[id] = `assets/room-${id}.webp`;
}
// Логотип и надписи ≤ 1200w (обрезка полей)
const art = (src, name, w) => webp(sharp(path.join(IN, src)).trim({ threshold: 1 }).resize({ width: w, withoutEnlargement: true }), 84).toFile(out(name));
await art('Пастельный 3D-логотип ROOM 404.png', 'logo.webp', 900);
await art('Яркая победа надувными буквами.png', 'title-victory.webp', 1000);
await art('Воздушная надпись GAME OVER!.png', 'title-gameover.webp', 1000);
// Иконки карточек меню и бейджи достижений
for (const k of ['characters', 'rooms', 'achievements', 'how-to-play']) {
  await webp(sharp(path.join(IN, 'ROOM404-PNG/menu', `${k}.png`)).trim({ threshold: 1 }).resize(192, 192, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }), 84).toFile(out(`menu-${k}.webp`));
  manifest.menu[k] = `assets/menu-${k}.webp`;
}
const bdir = path.join(IN, 'ROOM404-PNG/badges');
for (const file of fs.readdirSync(bdir).filter((x) => x.endsWith('.png')).sort()) {
  const id = file.replace(/^badge-|\.png$/g, '');
  await webp(sharp(path.join(bdir, file)).trim({ threshold: 1 }).resize(256, 256, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }), 82).toFile(out(`badge-${id}.webp`));
  manifest.badges.push({ id, src: `assets/badge-${id}.webp` });
}

fs.writeFileSync(MANIFEST, '// Сгенерировано scripts/assets.mjs — не править вручную.\nexport const MANIFEST = ' + JSON.stringify(manifest, null, 2) + ' as const;\n');
let total = 0;
for (const x of fs.readdirSync(OUT)) total += fs.statSync(out(x)).size;
console.log(`public/assets: ${fs.readdirSync(OUT).length} files, ${(total / 1024).toFixed(0)} KB`);
