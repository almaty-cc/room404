import { describe, expect, it } from 'vitest';
import { createGame } from '../engine';
import { gameStarted, initialState, reducer, snapshot, type Msg, type UIState } from './state';

const run = (s: UIState, ...ms: Msg[]) => ms.reduce(reducer, s);
const tap = (c: number, r: number): Msg => ({ t: 'tapCell', pos: { c, r } });

describe('UI-состояние: прогресс, продолжение партии', () => {
  it('ход и стена считаются; уход в меню откладывает партию; resume восстанавливает', () => {
    let s = run(initialState(), { t: 'start', mode: 'pvp' }, tap(4, 7), tap(4, 7));
    expect(s.tally.moves).toEqual([1, 0]);
    expect(gameStarted(s)).toBe(true);
    s = run(s, { t: 'toggleWall' }, { t: 'tapWall', x: 3, y: 5, o: 'H' }, { t: 'confirm' });
    expect(s.tally.walls).toEqual([0, 1]);
    expect(s.profile.counters.walls).toBe(1);
    expect(s.toasts).toContain('first-wall');
    const game = s.game;
    s = reducer(s, { t: 'goto', screen: 'menu' });
    expect(s.resume).not.toBeNull();
    expect(s.resume!.game).toBe(game);
    s = reducer(s, { t: 'resume' });
    expect(s.screen).toBe('game');
    expect(s.game).toBe(game);
    expect(s.owners).toEqual([1]);
    expect(s.resume).toBeNull();
  });

  it('не начатая партия не откладывается; новая партия стирает отложенную', () => {
    let s = run(initialState(), { t: 'start', mode: 'pvp' }, { t: 'goto', screen: 'menu' });
    expect(s.resume).toBeNull();
    s = run(s, { t: 'start', mode: 'pvp' }, tap(4, 7), tap(4, 7), { t: 'goto', screen: 'menu' });
    expect(s.resume).not.toBeNull();
    s = reducer(s, { t: 'start', mode: 'bot', level: 'easy' });
    expect(s.resume).toBeNull();
  });

  it('победа: статистика, счёт, достижения, отложенной партии нет', () => {
    let s = run(initialState(), { t: 'start', mode: 'pvp' });
    s = { ...s, game: { ...createGame(), pawns: [{ c: 4, r: 1 }, { c: 0, r: 5 }] } };
    s = run(s, tap(4, 0), tap(4, 0));
    expect(s.game.winner).toBe(0);
    expect(s.score).toEqual([1, 0]);
    expect(s.profile.stats.pvp).toMatchObject({ games: 1, wins: 1 });
    expect(s.toasts).toContain('first-game');
    expect(snapshot(s).game.winner).toBe(0);
    s = reducer(s, { t: 'goto', screen: 'result' });
    expect(s.resume).toBeNull();
  });

  it('испытание дня: нейтральные стены, отметка при победе над ботом', () => {
    let s = reducer(initialState(), { t: 'start', mode: 'bot', level: 'medium', daily: '2026-12-11' });
    expect(s.game.walls.length).toBeGreaterThanOrEqual(4);
    expect(s.owners.every((o) => o === -1)).toBe(true);
    s = { ...s, game: { ...s.game, pawns: [{ c: 4, r: 1 }, { c: 0, r: 5 }], walls: [] }, owners: [] };
    s = run(s, tap(4, 0), tap(4, 0));
    expect(s.profile.daily).toEqual(['2026-12-11']);
    expect(s.toasts).toContain('daily-challenge');
    // реванш сохраняет испытание
    s = reducer(s, { t: 'restart' });
    expect(s.daily).toBe('2026-12-11');
    expect(s.game.walls.length).toBeGreaterThanOrEqual(4);
  });

  it('бот: стены бота не считаются в счётчик игрока', () => {
    let s = reducer(initialState(), { t: 'start', mode: 'bot', level: 'easy' });
    s = run(s, tap(4, 7), tap(4, 7), { t: 'botMove', action: { type: 'wall', wall: { o: 'H', x: 0, y: 0 } } });
    expect(s.tally.walls).toEqual([0, 1]);
    expect(s.profile.counters.walls).toBe(0);
  });

  it('выбор комнаты и героя: только открытые', () => {
    let s = reducer(initialState(), { t: 'pickRoom', id: 'blue' });
    expect(s.profile.room).toBe('checker');
    s = reducer(s, { t: 'pickHero', player: 0, id: 'heroine' });
    expect(s.profile.heroes).toEqual(['heroine', 'hero']);
  });
});
