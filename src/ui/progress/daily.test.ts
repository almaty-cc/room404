import { describe, expect, it } from 'vitest';
import { applyAction, legalActions, shortestPathLength, wallError, createGame, type GameState } from '../../engine';
import { dailyGame, todayKey } from './daily';

const days = Array.from({ length: 60 }, (_, i) => todayKey(new Date(2026, 0, 1 + i * 6)));

describe('ежедневное испытание', () => {
  it('todayKey — локальная дата YYYY-MM-DD', () => {
    expect(todayKey(new Date(2026, 11, 1, 23, 59))).toBe('2026-12-01');
    expect(todayKey(new Date(2027, 0, 9))).toBe('2027-01-09');
  });

  it('детерминизм: одна дата → одна позиция; разные даты → разные позиции', () => {
    expect(dailyGame('2026-12-11')).toEqual(dailyGame('2026-12-11'));
    const set = new Set(days.map((d) => JSON.stringify(dailyGame(d).walls)));
    expect(set.size).toBeGreaterThan(50);
  });

  it('легальность: каждая стена легальна при последовательной расстановке, у обоих есть путь, пути честные', () => {
    for (const d of days) {
      const g = dailyGame(d);
      expect(g.walls.length).toBeGreaterThanOrEqual(4);
      expect(g.walls.length).toBeLessThanOrEqual(6);
      let s: GameState = createGame();
      for (const w of g.walls) {
        expect(wallError(s, w, 0)).toBeNull();
        s = { ...s, walls: [...s.walls, w] };
      }
      const a = shortestPathLength(g, 0), b = shortestPathLength(g, 1);
      expect(Number.isFinite(a) && Number.isFinite(b)).toBe(true);
      expect(Math.abs(a - b)).toBeLessThanOrEqual(1);
      expect(g.wallsLeft).toEqual([10, 10]);
      expect(g.turn).toBe(0);
      expect(g.winner).toBeNull();
      expect(g.pawns).toEqual(createGame().pawns);
    }
  });

  it('позицию можно играть движком: есть ходы, ход применяется', () => {
    const g = dailyGame('2026-12-11');
    const acts = legalActions(g);
    expect(acts.length).toBeGreaterThan(0);
    const next = applyAction(g, acts.find((a) => a.type === 'move')!);
    expect(next.turn).toBe(1);
  });
});
