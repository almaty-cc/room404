import { describe, expect, it } from 'vitest';
import {
  ACHIEVEMENTS, botWins, defaultProfile, emptyTally, heroStatus, MODE_KEYS, noteAction, pickHero, recordGame,
  roomUnlocked, ROSTER, unlockAchievements, type GameRecord, type Profile,
} from './progress';
import { MANIFEST } from '../assets-manifest';

const rec = (o: Partial<GameRecord> = {}): GameRecord => ({ mode: 'bot', level: 'medium', winner: 0, tally: { moves: [9, 8], walls: [2, 3], jumps: [0, 0] }, daily: null, ...o });
const play = (p: Profile, n: number, o: Partial<GameRecord> = {}) => { for (let i = 0; i < n; i++) p = recordGame(p, rec(o)); return p; };
const unlocked = (p: Profile) => unlockAchievements(p, 1).profile;

describe('статистика по режимам', () => {
  it('бот: партии, победы, поражения, серии, рекорд', () => {
    let p = play(defaultProfile(), 3);
    p = recordGame(p, rec({ winner: 1 }));
    p = play(p, 1, { tally: { moves: [8, 7], walls: [0, 1], jumps: [0, 0] } });
    const s = p.stats.medium;
    expect([s.games, s.wins, s.losses, s.streak, s.best]).toEqual([5, 4, 1, 1, 3]);
    expect(s.fastest).toBe(8);
    expect(p.stats.easy.games).toBe(0);
    expect(p.stats.pvp.games).toBe(0);
  });

  it('вдвоём: победы синих/красных, серия одной стороны', () => {
    let p = defaultProfile();
    for (const w of [0, 0, 1, 1, 1, 0] as const) p = recordGame(p, rec({ mode: 'pvp', winner: w }));
    const s = p.stats.pvp;
    expect([s.games, s.wins, s.losses, s.streak, s.best, s.last]).toEqual([6, 3, 3, 1, 3, 0]);
    expect(botWins(p)).toBe(0);
  });

  it('режимы раздельны', () => {
    let p = recordGame(defaultProfile(), rec({ level: 'hard' }));
    p = recordGame(p, rec({ level: 'easy', winner: 1 }));
    expect(MODE_KEYS.map((k) => p.stats[k].games)).toEqual([0, 1, 0, 1]);
  });

  it('испытание дня отмечается только победой и один раз в день', () => {
    let p = recordGame(defaultProfile(), rec({ daily: '2026-12-11', winner: 1 }));
    expect(p.daily).toEqual([]);
    p = recordGame(p, rec({ daily: '2026-12-11' }));
    p = recordGame(p, rec({ daily: '2026-12-11' }));
    expect(p.daily).toEqual(['2026-12-11']);
  });
});

describe('открытия: комнаты и герои', () => {
  it('комнаты: кремовая сразу, розовая — 3 партии, голубая — 3 победы над ботом', () => {
    let p = defaultProfile();
    expect(['checker', 'cream', 'pink', 'blue'].map((r) => roomUnlocked(p, r as 'cream'))).toEqual([true, true, false, false]);
    p = play(p, 3, { winner: 1 });
    expect(roomUnlocked(p, 'pink')).toBe(true);
    expect(roomUnlocked(p, 'blue')).toBe(false);
    p = play(p, 3);
    expect(roomUnlocked(p, 'blue')).toBe(true);
  });

  it('герои: 4 в составе, 2 сразу; 3-й за 5 побед, 4-й за 10; без арта — «скоро»', () => {
    expect(ROSTER).toHaveLength(4);
    let p = defaultProfile();
    expect(ROSTER.map((h) => heroStatus(p, h.id))).toEqual(['ready', 'ready', 'locked', 'locked']);
    p = play(p, 5);
    expect(heroStatus(p, 'hero3')).toBe('hero3' in MANIFEST.heroes ? 'ready' : 'soon');
    expect(heroStatus(p, 'hero4')).toBe('locked');
    p = play(p, 5);
    expect(heroStatus(p, 'hero4')).toBe('hero4' in MANIFEST.heroes ? 'ready' : 'soon');
  });

  it('выбор героя: обмен при совпадении, закрытых выбрать нельзя', () => {
    const p = defaultProfile();
    expect(pickHero(p, 0, 'heroine').heroes).toEqual(['heroine', 'hero']);
    expect(pickHero(p, 1, 'hero3')).toBe(p);
  });
});

describe('достижения: 12 условий', () => {
  it('12 значков, у каждого есть картинка в manifest', () => {
    expect(ACHIEVEMENTS).toHaveLength(12);
    const ids = new Set<string>(MANIFEST.badges.map((b) => b.id));
    for (const a of ACHIEVEMENTS) expect(ids.has(a.id)).toBe(true);
  });

  it('новый профиль — ничего не открыто', () => {
    expect(unlockAchievements(defaultProfile(), 1).fresh).toEqual([]);
  });

  it('первая партия (поражение) открывает только first-game', () => {
    const { fresh } = unlockAchievements(recordGame(defaultProfile(), rec({ winner: 1 })), 1);
    expect(fresh).toEqual(['first-game']);
  });

  it('стена и прыжок', () => {
    const p = noteAction(noteAction(defaultProfile(), 'wall'), 'jump');
    expect(unlockAchievements(p, 1).fresh.sort()).toEqual(['first-wall', 'jump']);
  });

  it('победа над ботом без стен за 9 ходов: first-game, first-win, clean-run, fast-finish', () => {
    const p = recordGame(defaultProfile(), rec({ tally: { moves: [9, 8], walls: [0, 2], jumps: [0, 0] } }));
    expect(unlockAchievements(p, 1).fresh.sort()).toEqual(['clean-run', 'fast-finish', 'first-game', 'first-win']);
  });

  it('обходной путь: победа за 12+ шагов; спринт не засчитан', () => {
    const p = recordGame(defaultProfile(), rec({ tally: { moves: [13, 12], walls: [1, 2], jumps: [0, 0] } }));
    const f = unlockAchievements(p, 1).fresh;
    expect(f).toContain('detour');
    expect(f).not.toContain('fast-finish');
  });

  it('вдвоём ×3 → local-pair; сложный бот → bot-match; серия 3 → win-streak; испытание → daily-challenge', () => {
    let p = play(defaultProfile(), 3, { mode: 'pvp' });
    expect(unlocked(p).ach).toHaveProperty('local-pair');
    p = recordGame(p, rec({ level: 'hard' }));
    expect(unlocked(p).ach).toHaveProperty('bot-match');
    expect(unlocked(p).ach).not.toHaveProperty('win-streak');
    p = play(p, 3, { level: 'easy' });
    expect(unlocked(p).ach).toHaveProperty('win-streak');
    p = recordGame(p, rec({ daily: '2026-12-11' }));
    expect(unlocked(p).ach).toHaveProperty('daily-challenge');
  });

  it('коллекция комнат — все три открыты; повторно не выдаётся', () => {
    let p = play(defaultProfile(), 3);
    const a = unlockAchievements(p, 5);
    expect(a.fresh).toContain('room-collection');
    p = a.profile;
    expect(p.ach['room-collection']).toBe(5);
    expect(unlockAchievements(p, 9).fresh).toEqual([]);
  });

  it('прогресс не превышает максимум', () => {
    const p = play(defaultProfile(), 20);
    for (const a of ACHIEVEMENTS) { const [v, m] = a.progress(p); expect(v).toBeLessThanOrEqual(m); }
  });

  it('emptyTally — нули', () => {
    expect(emptyTally()).toEqual({ moves: [0, 0], walls: [0, 0], jumps: [0, 0] });
  });
});
