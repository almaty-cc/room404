// Иконки «на экран Домой» и превью ссылки: логотип на однотонном фоне.
// node scripts/icons.mjs → public/icons/*.png, public/og.png
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';

const SRC = 'assets-in/Пастельный 3D-логотип ROOM 404.png';
const BG = '#FFF4EA'; // кремовый фон игры
await mkdir('public/icons', { recursive: true });

const logo = await sharp(SRC).trim().toBuffer();

/** Логотип по центру холста w×h, вписанный в долю `fit` от меньшей стороны. */
async function make(out, w, h, fit) {
  const box = Math.round(Math.min(w, h) * fit);
  const img = await sharp(logo).resize(box, box, { fit: 'inside' }).toBuffer();
  await sharp({ create: { width: w, height: h, channels: 3, background: BG } })
    .composite([{ input: img, gravity: 'centre' }])
    .png({ compressionLevel: 9 })
    .toFile(out);
  console.log(out);
}

await make('public/icons/apple-touch-icon.png', 180, 180, 0.8);
await make('public/icons/icon-192.png', 192, 192, 0.8);
await make('public/icons/icon-512.png', 512, 512, 0.8);
await make('public/icons/icon-maskable-512.png', 512, 512, 0.62); // безопасная зона Android
await make('public/og.png', 1200, 630, 0.82);
