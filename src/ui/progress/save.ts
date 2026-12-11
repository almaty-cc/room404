// Единое локальное сохранение ROOM 404: один ключ localStorage, версия схемы, валидация, миграция.
// Любые повреждённые/чужие данные → безопасные значения по умолчанию (поле за полем, без падений).
import { BOARD, shortestPathLength, wallError, type GameState, type Player, type Pos, type Wall } from '../../engine';
import type { Difficulty } from '../../bot';
import type { Facing } from '../hero/heroes';
import {
  defaultProfile, emptyStats, emptyTally, heroStatus, isRoomId, MODE_KEYS, roomUnlocked,
  type ModeStats, type Profile, type Tally,
} from './progress';

export const SAVE_KEY = 'room404.save';
/** v3: музыка по умолчанию включена; у сохранений v1/v2 она включается один раз при миграции. */
export const SCHEMA_VERSION = 3;
/** Ключ Phase 1 (v1): { score, settings: { hints, confirm, vibro } }. */
export const LEGACY_KEYS = ['room404.v1'] as const;

export interface Settings { hints: boolean; confirm: boolean; vibro: boolean; sound: boolean; music: boolean }
export const defaultSettings = (): Settings => ({ hints: true, confirm: true, vibro: true, sound: true, music: true });

/** Незавершённая партия для «Продолжить». owners: -1 — нейтральная стена испытания дня. */
export interface SavedGame {
  mode: 'pvp' | 'bot';
  level: Difficulty;
  game: GameState;
  owners: (Player | -1)[];
  facing: [Facing, Facing];
  tally: Tally;
  daily: string | null;
}

export interface SaveData {
  v: number;
  settings: Settings;
  score: [number, number];
  profile: Profile;
  resume: SavedGame | null;
}
export const defaultSave = (): SaveData => ({ v: SCHEMA_VERSION, settings: defaultSettings(), score: [0, 0], profile: defaultProfile(), resume: null });

/* ---------------- примитивы валидации ---------------- */
type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
const nat = (x: unknown, max = 1e9): number => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.min(Math.floor(x), max) : 0);
const bool = (x: unknown, d: boolean) => (typeof x === 'boolean' ? x : d);
const LEVELS: readonly Difficulty[] = ['easy', 'medium', 'hard'];
const FACINGS: readonly Facing[] = ['up', 'down', 'left', 'right'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function settingsOf(x: unknown): Settings {
  const d = defaultSettings();
  if (!isObj(x)) return d;
  return { hints: bool(x.hints, d.hints), confirm: bool(x.confirm, d.confirm), vibro: bool(x.vibro, d.vibro), sound: bool(x.sound, d.sound), music: bool(x.music, d.music) };
}
function scoreOf(x: unknown): [number, number] {
  return Array.isArray(x) ? [nat(x[0]), nat(x[1])] : [0, 0];
}
function statsOf(x: unknown): ModeStats {
  const d = emptyStats();
  if (!isObj(x)) return d;
  const s: ModeStats = { games: nat(x.games), wins: nat(x.wins), losses: nat(x.losses), streak: nat(x.streak), best: nat(x.best), fastest: nat(x.fastest), last: x.last === 0 || x.last === 1 ? x.last : -1 };
  if (s.wins + s.losses > s.games) s.games = s.wins + s.losses;
  s.best = Math.max(s.best, s.streak);
  return s;
}

export function profileOf(x: unknown): Profile {
  const p = defaultProfile();
  if (!isObj(x)) return p;
  const st = isObj(x.stats) ? x.stats : {};
  for (const k of MODE_KEYS) p.stats[k] = statsOf(st[k]);
  const c = isObj(x.counters) ? x.counters : {};
  p.counters = { walls: nat(c.walls), jumps: nat(c.jumps), cleanWins: nat(c.cleanWins), detourWins: nat(c.detourWins) };
  if (isObj(x.ach)) for (const [k, v] of Object.entries(x.ach)) if (typeof v === 'number' && Number.isFinite(v)) p.ach[k] = v;
  if (Array.isArray(x.daily)) p.daily = [...new Set(x.daily.filter((d): d is string => typeof d === 'string' && DATE.test(d)))].slice(-90);
  p.tutorialDone = bool(x.tutorialDone, false);
  // выбор комнаты/героев действителен, только если они открыты
  if (isRoomId(x.room) && roomUnlocked(p, x.room)) p.room = x.room;
  if (Array.isArray(x.heroes) && typeof x.heroes[0] === 'string' && typeof x.heroes[1] === 'string' && x.heroes[0] !== x.heroes[1]
    && heroStatus(p, x.heroes[0]) === 'ready' && heroStatus(p, x.heroes[1]) === 'ready') p.heroes = [x.heroes[0], x.heroes[1]];
  return p;
}

const posOf = (x: unknown): Pos | null =>
  isObj(x) && Number.isInteger(x.c) && Number.isInteger(x.r) && (x.c as number) >= 0 && (x.c as number) < BOARD && (x.r as number) >= 0 && (x.r as number) < BOARD
    ? { c: x.c as number, r: x.r as number } : null;

/** Проверка партии: позиции, стены по одной через wallError движка, пути у обоих, партия не окончена. */
export function gameOf(x: unknown): GameState | null {
  if (!isObj(x) || !Array.isArray(x.pawns) || !Array.isArray(x.walls) || !Array.isArray(x.wallsLeft)) return null;
  const a = posOf(x.pawns[0]), b = posOf(x.pawns[1]);
  if (!a || !b || (a.c === b.c && a.r === b.r)) return null;
  if (a.r === 0 || b.r === BOARD - 1) return null; // кто-то уже у цели — партия окончена
  const turn = x.turn === 0 || x.turn === 1 ? x.turn : null;
  if (turn === null || x.winner !== null) return null;
  const wl = x.wallsLeft.map((v) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 10 ? (v as number) : -1));
  if (wl.length !== 2 || wl[0]! < 0 || wl[1]! < 0) return null;
  let g: GameState = { pawns: [a, b], walls: [], wallsLeft: [10, 10], turn: 0, winner: null };
  for (const w of x.walls) {
    if (!isObj(w)) return null;
    const wall = { o: w.o, x: w.x, y: w.y } as Wall;
    if (wallError(g, wall, 0) !== null) return null;
    g = { ...g, walls: [...g.walls, wall] };
  }
  if (!Number.isFinite(shortestPathLength(g, 0)) || !Number.isFinite(shortestPathLength(g, 1))) return null;
  return { ...g, wallsLeft: [wl[0]!, wl[1]!], turn };
}

function tallyOf(x: unknown): Tally {
  const t = emptyTally();
  if (!isObj(x)) return t;
  const pair = (v: unknown): [number, number] => (Array.isArray(v) ? [nat(v[0], 999), nat(v[1], 999)] : [0, 0]);
  return { moves: pair(x.moves), walls: pair(x.walls), jumps: pair(x.jumps) };
}

export function resumeOf(x: unknown): SavedGame | null {
  if (!isObj(x)) return null;
  const game = gameOf(x.game);
  if (!game) return null;
  const mode = x.mode === 'pvp' || x.mode === 'bot' ? x.mode : null;
  if (!mode) return null;
  const level = LEVELS.includes(x.level as Difficulty) ? (x.level as Difficulty) : 'medium';
  const raw = Array.isArray(x.owners) ? x.owners : [];
  const owners = game.walls.map((_, i) => (raw[i] === 0 || raw[i] === 1 || raw[i] === -1 ? (raw[i] as Player | -1) : 0));
  const f = Array.isArray(x.facing) ? x.facing : [];
  const facing: [Facing, Facing] = [FACINGS.includes(f[0]) ? f[0] : 'up', FACINGS.includes(f[1]) ? f[1] : 'down'];
  const daily = typeof x.daily === 'string' && DATE.test(x.daily) ? x.daily : null;
  return { mode, level, game, owners, facing, tally: tallyOf(x.tally), daily };
}

/**
 * Миграция и валидация произвольных данных к текущей схеме.
 * v1 (Phase 1, ключ room404.v1): { score, settings } → v2. Будущие версии (v > текущей) читаются
 * мягко: известные поля, остальное — по умолчанию.
 */
export function migrate(raw: unknown): SaveData {
  if (!isObj(raw)) return defaultSave();
  const v = typeof raw.v === 'number' ? raw.v : 1;
  const settings = settingsOf(raw.settings);
  if (v < 3) settings.music = true; // до v3 музыка была выключена по умолчанию
  if (v < 2) return { ...defaultSave(), settings, score: scoreOf(raw.score) };
  return { v: SCHEMA_VERSION, settings, score: scoreOf(raw.score), profile: profileOf(raw.profile), resume: resumeOf(raw.resume) };
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const storage = (): Store | null => { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; } };

/** Чтение: новый ключ, иначе старый (с миграцией и удалением старого ключа). */
export function loadSave(st: Store | null = storage()): SaveData {
  if (!st) return defaultSave();
  try {
    const cur = st.getItem(SAVE_KEY);
    if (cur !== null) {
      try { return migrate(JSON.parse(cur)); } catch { return defaultSave(); }
    }
    for (const k of LEGACY_KEYS) {
      const old = st.getItem(k);
      if (old === null) continue;
      let data: SaveData;
      try { data = migrate(JSON.parse(old)); } catch { data = defaultSave(); }
      writeSave(data, st);
      st.removeItem(k);
      return data;
    }
  } catch { /* приватный режим / квота — играем без сохранения */ }
  return defaultSave();
}

export function writeSave(d: SaveData, st: Store | null = storage()) {
  if (!st) return;
  try { st.setItem(SAVE_KEY, JSON.stringify({ ...d, v: SCHEMA_VERSION })); } catch { /* квота/приватный режим */ }
}
