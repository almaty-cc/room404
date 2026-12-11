// Локальный прогресс ROOM 404: статистика по режимам, достижения, открытие комнат и героев.
// Чистые функции без DOM — покрыты unit-тестами (progress.test.ts). Валюты нет: всё открывается игрой.
import type { Player } from '../../engine';
import type { Difficulty } from '../../bot';
import { MANIFEST } from '../assets-manifest';

export type ModeKey = 'pvp' | Difficulty;
export const MODE_KEYS: readonly ModeKey[] = ['pvp', 'easy', 'medium', 'hard'];

/** Статистика режима. pvp: wins — победы синих (P0), losses — победы красных (P1), серия — подряд побед одной стороны. */
export interface ModeStats {
  games: number;
  wins: number;
  losses: number;
  streak: number;
  best: number;
  /** самая быстрая победа — число действий победителя (ходы + стены); 0 = ещё не было */
  fastest: number;
  /** pvp: кто выиграл последнюю партию (-1 — никто) */
  last: -1 | Player;
}

export interface Counters { walls: number; jumps: number; cleanWins: number; detourWins: number }

export interface Profile {
  stats: Record<ModeKey, ModeStats>;
  counters: Counters;
  /** id достижения → время получения (ms) */
  ach: Record<string, number>;
  /** даты (YYYY-MM-DD) пройденных ежедневных испытаний, последние 90 */
  daily: string[];
  tutorialDone: boolean;
  room: RoomId;
  /** выбранные герои для P0 (синий) и P1 (красный); цвет закреплён за игроком, не за героем */
  heroes: [string, string];
}

export const emptyStats = (): ModeStats => ({ games: 0, wins: 0, losses: 0, streak: 0, best: 0, fastest: 0, last: -1 });

export function defaultProfile(): Profile {
  return {
    stats: { pvp: emptyStats(), easy: emptyStats(), medium: emptyStats(), hard: emptyStats() },
    counters: { walls: 0, jumps: 0, cleanWins: 0, detourWins: 0 },
    ach: {}, daily: [], tutorialDone: false, room: 'checker', heroes: ['hero', 'heroine'],
  };
}

/* ---------------- Сводные величины ---------------- */
export const botWins = (p: Profile) => p.stats.easy.wins + p.stats.medium.wins + p.stats.hard.wins;
export const totalGames = (p: Profile) => MODE_KEYS.reduce((a, k) => a + p.stats[k].games, 0);
export const bestBotStreak = (p: Profile) => Math.max(p.stats.easy.best, p.stats.medium.best, p.stats.hard.best);
export const fastestWin = (p: Profile) => {
  const v = MODE_KEYS.map((k) => p.stats[k].fastest).filter((x) => x > 0);
  return v.length ? Math.min(...v) : 0;
};

/* ---------------- Комнаты ---------------- */
export type RoomId = keyof typeof MANIFEST.rooms;
export interface RoomDef { id: RoomId; name: string; hint: string; need: (p: Profile) => [number, number] }
/** Условия открытия: шахматная (по умолчанию) и кремовая — сразу; розовая — 3 сыгранные партии в любом режиме; голубая — 3 победы над ботом. */
export const ROOMS: readonly RoomDef[] = [
  { id: 'checker', name: 'Шахматная', hint: 'Открыта сразу', need: () => [1, 1] },
  { id: 'cream', name: 'Кремовая', hint: 'Открыта сразу', need: () => [1, 1] },
  { id: 'pink', name: 'Розовая', hint: 'Сыграйте 3 партии', need: (p) => [Math.min(totalGames(p), 3), 3] },
  { id: 'blue', name: 'Голубая', hint: 'Победите бота 3 раза', need: (p) => [Math.min(botWins(p), 3), 3] },
];
export const roomUnlocked = (p: Profile, id: RoomId) => {
  const r = ROOMS.find((x) => x.id === id);
  if (!r) return false;
  const [a, b] = r.need(p);
  return a >= b;
};
export const isRoomId = (x: unknown): x is RoomId => typeof x === 'string' && x in MANIFEST.rooms;

/* ---------------- Герои ---------------- */
export interface HeroDef { id: string; name: string; hint: string; need: (p: Profile) => [number, number] }
/**
 * Состав героев. Арт есть у тех, чей id присутствует в MANIFEST.heroes (scripts/assets.mjs).
 * Чтобы добавить героя: положить PNG в assets-in, прогнать `npm run assets`, вписать имя здесь.
 * Условия: Тимур и Ника — сразу; 3-й — 5 побед над ботом; 4-й — 10 побед над ботом.
 */
export const ROSTER: readonly HeroDef[] = [
  { id: 'hero', name: 'Тимур', hint: 'Открыт сразу', need: () => [1, 1] },
  { id: 'heroine', name: 'Ника', hint: 'Открыта сразу', need: () => [1, 1] },
  { id: 'hero3', name: 'Герой 3', hint: 'Победите бота 5 раз', need: (p) => [Math.min(botWins(p), 5), 5] },
  { id: 'hero4', name: 'Герой 4', hint: 'Победите бота 10 раз', need: (p) => [Math.min(botWins(p), 10), 10] },
];
export const heroHasArt = (id: string) => id in MANIFEST.heroes;
export type HeroStatus = 'ready' | 'locked' | 'soon';
export function heroStatus(p: Profile, id: string): HeroStatus {
  const h = ROSTER.find((x) => x.id === id);
  if (!h) return 'locked';
  const [a, b] = h.need(p);
  if (a < b) return 'locked';
  return heroHasArt(id) ? 'ready' : 'soon';
}

/** Назначить героя игроку p; если он уже у соперника — поменять местами (цвета остаются за игроками). */
export function pickHero(p: Profile, player: Player, id: string): Profile {
  if (heroStatus(p, id) !== 'ready') return p;
  const h: [string, string] = [p.heroes[0], p.heroes[1]];
  const other = (1 - player) as Player;
  if (h[other] === id) h[other] = h[player];
  h[player] = id;
  return { ...p, heroes: h };
}

/* ---------------- Достижения (12 значков из manifest.badges) ---------------- */
export interface AchDef { id: string; title: string; desc: string; progress: (p: Profile) => [number, number] }
const one = (v: number, max = 1): [number, number] => [Math.min(v, max), max];
export const ACHIEVEMENTS: readonly AchDef[] = [
  { id: 'first-game', title: 'Первая партия', desc: 'Доиграйте любую партию до конца', progress: (p) => one(totalGames(p)) },
  { id: 'first-win', title: 'Первая победа', desc: 'Победите бота на любом уровне', progress: (p) => one(botWins(p)) },
  { id: 'first-wall', title: 'Строитель', desc: 'Поставьте первую стену', progress: (p) => one(p.counters.walls) },
  { id: 'jump', title: 'Прыжок', desc: 'Перепрыгните через соперника', progress: (p) => one(p.counters.jumps) },
  { id: 'local-pair', title: 'Вдвоём', desc: 'Сыграйте 3 партии вдвоём на одном телефоне', progress: (p) => one(p.stats.pvp.games, 3) },
  { id: 'clean-run', title: 'Чистый забег', desc: 'Победите бота, не поставив ни одной стены', progress: (p) => one(p.counters.cleanWins) },
  { id: 'fast-finish', title: 'Спринт', desc: 'Победите за 10 действий или быстрее', progress: (p) => one(fastestWin(p) > 0 && fastestWin(p) <= 10 ? 1 : 0) },
  { id: 'detour', title: 'Обходной путь', desc: 'Победите, сделав 12 и больше шагов', progress: (p) => one(p.counters.detourWins) },
  { id: 'win-streak', title: 'Серия', desc: 'Победите бота 3 раза подряд', progress: (p) => one(bestBotStreak(p), 3) },
  { id: 'bot-match', title: 'Гроссмейстер', desc: 'Победите сложного бота', progress: (p) => one(p.stats.hard.wins) },
  { id: 'daily-challenge', title: 'Испытание дня', desc: 'Пройдите ежедневное испытание', progress: (p) => one(p.daily.length) },
  { id: 'room-collection', title: 'Коллекция комнат', desc: 'Откройте все комнаты', progress: (p) => one(ROOMS.filter((r) => roomUnlocked(p, r.id)).length, ROOMS.length) },
];
export const badgeSrc = (id: string) => MANIFEST.badges.find((b) => b.id === id)?.src ?? '';
export const achDone = (p: Profile, id: string) => id in p.ach;

/** Открыть все выполненные достижения. Возвращает новый профиль и id только что полученных. */
export function unlockAchievements(p: Profile, now: number): { profile: Profile; fresh: string[] } {
  const fresh: string[] = [];
  let ach = p.ach;
  for (const a of ACHIEVEMENTS) {
    if (a.id in ach) continue;
    const [v, max] = a.progress(p);
    if (v >= max) { if (ach === p.ach) ach = { ...ach }; ach[a.id] = now; fresh.push(a.id); }
  }
  return { profile: ach === p.ach ? p : { ...p, ach }, fresh };
}

/* ---------------- События партии ---------------- */
/** Счётчики действий за партию по игрокам. */
export interface Tally { moves: [number, number]; walls: [number, number]; jumps: [number, number] }
export const emptyTally = (): Tally => ({ moves: [0, 0], walls: [0, 0], jumps: [0, 0] });

/** Живое событие (стена/прыжок) от игрока-человека: увеличивает счётчики профиля. */
export function noteAction(p: Profile, kind: 'wall' | 'jump'): Profile {
  const c = { ...p.counters };
  if (kind === 'wall') c.walls += 1; else c.jumps += 1;
  return { ...p, counters: c };
}

export interface GameRecord {
  mode: 'pvp' | 'bot';
  level: Difficulty;
  winner: Player;
  tally: Tally;
  /** дата ежедневного испытания, если партия — испытание */
  daily: string | null;
}

/** Учесть завершённую партию: статистика режима, счётчики, отметка испытания дня. */
export function recordGame(p: Profile, r: GameRecord): Profile {
  const key: ModeKey = r.mode === 'pvp' ? 'pvp' : r.level;
  const s = { ...p.stats[key] };
  const w = r.winner;
  const acts = r.tally.moves[w] + r.tally.walls[w];
  s.games += 1;
  let humanWon = false;
  if (r.mode === 'bot') {
    humanWon = w === 0;
    if (humanWon) { s.wins += 1; s.streak += 1; } else { s.losses += 1; s.streak = 0; }
  } else {
    humanWon = true; // вдвоём победитель — всегда человек
    if (w === 0) s.wins += 1; else s.losses += 1;
    s.streak = s.last === w ? s.streak + 1 : 1;
    s.last = w;
  }
  s.best = Math.max(s.best, s.streak);
  if (humanWon && acts > 0) s.fastest = s.fastest > 0 ? Math.min(s.fastest, acts) : acts;
  const c = { ...p.counters };
  if (r.mode === 'bot' && humanWon && r.tally.walls[0] === 0) c.cleanWins += 1;
  if (humanWon && r.tally.moves[w] >= 12) c.detourWins += 1;
  let daily = p.daily;
  if (r.daily && r.mode === 'bot' && humanWon && !daily.includes(r.daily)) daily = [...daily, r.daily].slice(-90);
  return { ...p, stats: { ...p.stats, [key]: s }, counters: c, daily };
}
