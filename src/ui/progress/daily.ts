// Ежедневное испытание: по локальной дате детерминированно строится стартовая позиция
// со «старыми» нейтральными стенами. Легальность и пути проверяются функциями движка (wallError,
// shortestPathLength). Сервер не нужен: одна и та же дата → одна и та же позиция на любом устройстве.
import { createGame, shortestPathLength, wallError, type GameState, type Wall } from '../../engine';
import type { Difficulty } from '../../bot';

/** Уровень бота в испытании дня. */
export const DAILY_LEVEL: Difficulty = 'medium';

/** Локальная дата YYYY-MM-DD. */
export function todayKey(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
/** mulberry32 — маленький детерминированный ГПСЧ. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Позиция дня: 4–6 нейтральных стен (у игроков по-прежнему по 10 своих), у обоих есть путь,
 * пути не короче стартовых 8 и отличаются не более чем на 1 — партия честная.
 */
export function dailyGame(key: string): GameState {
  const r = rng(hash(`room404/${key}`));
  const base = createGame();
  for (let attempt = 0; attempt < 200; attempt++) {
    const n = 4 + Math.floor(r() * 3);
    let g: GameState = base;
    let guard = 0;
    while (g.walls.length < n && guard++ < 200) {
      // стены — в средней части поля (ряды стен 1..6), чтобы не запирать стартовые клетки
      const w: Wall = { o: r() < 0.5 ? 'H' : 'V', x: Math.floor(r() * 8), y: 1 + Math.floor(r() * 6) };
      if (wallError(g, w, 0) === null) g = { ...g, walls: [...g.walls, w] };
    }
    if (g.walls.length < n) continue;
    const a = shortestPathLength(g, 0), b = shortestPathLength(g, 1);
    if (Number.isFinite(a) && Number.isFinite(b) && a >= 8 && b >= 8 && Math.abs(a - b) <= 1 && a + b >= 17) return g;
  }
  return base;
}
