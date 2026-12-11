import { describe, expect, it } from 'vitest';
import { createGame } from '../../engine';
import { gameOf, loadSave, migrate, profileOf, resumeOf, SAVE_KEY, SCHEMA_VERSION, writeSave, defaultSave } from './save';
import { defaultProfile } from './progress';

function mem(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return {
    m,
    getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
    setItem: (k: string, v: string) => { m.set(k, v); },
    removeItem: (k: string) => { m.delete(k); },
  };
}

describe('save: версия схемы, миграция, валидация', () => {
  it('пустое хранилище → значения по умолчанию', () => {
    const d = loadSave(mem());
    expect(d.v).toBe(SCHEMA_VERSION);
    expect(d.score).toEqual([0, 0]);
    expect(d.settings).toEqual({ hints: true, confirm: true, vibro: true, sound: true, music: true });
    expect(d.resume).toBeNull();
  });

  it('миграция со старого ключа room404.v1: счёт и настройки сохраняются, старый ключ удаляется', () => {
    const st = mem({ 'room404.v1': JSON.stringify({ score: [3, 5], settings: { hints: false, confirm: true, vibro: false } }) });
    const d = loadSave(st);
    expect(d.score).toEqual([3, 5]);
    expect(d.settings.hints).toBe(false);
    expect(d.settings.vibro).toBe(false);
    expect(d.settings.sound).toBe(true);
    expect(st.m.has('room404.v1')).toBe(false);
    expect(JSON.parse(st.m.get(SAVE_KEY)!).v).toBe(SCHEMA_VERSION);
  });

  it('повреждённый JSON и мусор → безопасные дефолты, без исключений', () => {
    expect(loadSave(mem({ [SAVE_KEY]: '{oops' })).score).toEqual([0, 0]);
    expect(loadSave(mem({ 'room404.v1': 'null' })).score).toEqual([0, 0]);
    expect(migrate(42).profile).toEqual(defaultProfile());
    const d = migrate({ v: 2, score: ['x', -4], settings: 'nope', profile: { stats: { easy: { games: -1, wins: 'a', streak: 9e99 } }, daily: ['bad', '2026-12-11', '2026-12-11'], room: 'castle', heroes: ['hero', 'hero'] } });
    expect(d.score).toEqual([0, 0]);
    expect(d.settings.hints).toBe(true);
    expect(d.profile.stats.easy.games).toBe(0);
    expect(d.profile.stats.easy.best).toBeGreaterThanOrEqual(d.profile.stats.easy.streak);
    expect(d.profile.daily).toEqual(['2026-12-11']);
    expect(d.profile.room).toBe('checker');
    expect(d.profile.heroes).toEqual(['hero', 'heroine']);
  });

  it('хранилище бросает исключения → дефолты', () => {
    const bad = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('quota'); }, removeItem: () => {} };
    expect(loadSave(bad).score).toEqual([0, 0]);
    expect(() => writeSave(defaultSave(), bad)).not.toThrow();
  });

  it('круговой путь: запись → чтение', () => {
    const st = mem();
    const d = defaultSave();
    d.score = [2, 1];
    d.profile.counters.walls = 7;
    d.profile.ach['first-wall'] = 123;
    writeSave(d, st);
    const r = loadSave(st);
    expect(r.score).toEqual([2, 1]);
    expect(r.profile.counters.walls).toBe(7);
    expect(r.profile.ach['first-wall']).toBe(123);
  });

  it('комната и герой не сохраняются, если не открыты', () => {
    expect(profileOf({ room: 'blue' }).room).toBe('checker');
    const p = profileOf({ room: 'pink', stats: { pvp: { games: 3, wins: 2, losses: 1 } } });
    expect(p.room).toBe('pink');
    expect(profileOf({ heroes: ['hero3', 'hero'] }).heroes).toEqual(['hero', 'heroine']);
    expect(profileOf({ heroes: ['heroine', 'hero'] }).heroes).toEqual(['heroine', 'hero']);
  });
});

describe('save: незавершённая партия', () => {
  const g = createGame();
  const ok = { mode: 'bot', level: 'hard', game: { ...g, walls: [{ o: 'H', x: 3, y: 4 }], wallsLeft: [9, 10], turn: 1 }, owners: [0], facing: ['up', 'down'], tally: { moves: [0, 0], walls: [1, 0], jumps: [0, 0] }, daily: null };

  it('валидная партия восстанавливается', () => {
    const r = resumeOf(JSON.parse(JSON.stringify(ok)));
    expect(r).not.toBeNull();
    expect(r!.game.walls).toHaveLength(1);
    expect(r!.game.turn).toBe(1);
    expect(r!.level).toBe('hard');
    expect(r!.owners).toEqual([0]);
  });

  it('нелегальные стены, пересечения, перекрытый путь, оконченная партия → null', () => {
    expect(gameOf({ ...ok.game, walls: [{ o: 'H', x: 3, y: 4 }, { o: 'H', x: 3, y: 4 }] })).toBeNull();
    expect(gameOf({ ...ok.game, walls: [{ o: 'H', x: 3, y: 4 }, { o: 'V', x: 3, y: 4 }] })).toBeNull();
    expect(gameOf({ ...ok.game, walls: [{ o: 'H', x: 9, y: 0 }] })).toBeNull();
    // стена через всё поле — нет пути
    const full = [0, 2, 4, 6].map((x) => ({ o: 'H', x, y: 3 }));
    expect(gameOf({ ...ok.game, walls: [...full, { o: 'H', x: 7, y: 3 }] })).toBeNull();
    expect(gameOf({ ...ok.game, winner: 0 })).toBeNull();
    expect(gameOf({ ...ok.game, pawns: [{ c: 4, r: 0 }, { c: 4, r: 0 }] })).toBeNull();
    expect(gameOf({ ...ok.game, wallsLeft: [11, 0] })).toBeNull();
    expect(resumeOf({ ...ok, mode: 'online' })).toBeNull();
  });

  it('migrate отбрасывает битую партию, но сохраняет остальное', () => {
    const d = migrate({ v: 2, score: [1, 1], resume: { ...ok, game: 'x' } });
    expect(d.resume).toBeNull();
    expect(d.score).toEqual([1, 1]);
  });
});

describe('save v3: music on by default', () => {
  it('v2 save with music off gets music on once; v3 keeps the choice', () => {
    expect(migrate({ v: 2, settings: { music: false, sound: false } }).settings).toMatchObject({ music: true, sound: false });
    expect(migrate({ v: 3, settings: { music: false } }).settings.music).toBe(false);
  });
});
