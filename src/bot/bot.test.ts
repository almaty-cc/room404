import { describe, expect, it } from 'vitest';
import { applyAction, createGame, goalRow, isLegal, legalActions, type Action, type GameState } from '../engine';
import { chooseAction, type Difficulty } from './index';

function lcg(seed: number) {
  let a = seed >>> 0;
  return () => ((a = (Math.imul(a, 1664525) + 1013904223) >>> 0) / 4294967296);
}

/** Случайные позиции: серия случайных легальных действий. */
function randomPosition(seed: number, plies: number): GameState {
  const r = lcg(seed);
  let s = createGame();
  for (let i = 0; i < plies && s.winner === null; i++) {
    const acts = legalActions(s);
    const walls = acts.filter((a) => a.type === 'wall');
    const a = walls.length && r() < 0.5 ? walls[Math.floor(r() * walls.length)] : acts[Math.floor(r() * acts.length)];
    s = applyAction(s, a);
  }
  return s;
}

describe('bot legality', () => {
  for (const level of ['easy', 'medium', 'hard'] as Difficulty[]) {
    it(`${level}: only legal actions on many positions (both sides)`, async () => {
      const n = level === 'hard' ? 25 : 60;
      for (let i = 0; i < n; i++) {
        const s = randomPosition(1000 + i, 4 + (i * 3) % 50);
        if (s.winner !== null) continue;
        const a = await chooseAction(s, level, { seed: i, timeLimitMs: 150 });
        expect(isLegal(s, a)).toBe(true);
      }
    }, 60000);
  }

  it('plays for both sides', async () => {
    const s = applyAction(createGame(), { type: 'move', to: { c: 4, r: 7 } });
    expect(s.turn).toBe(1);
    expect(isLegal(s, await chooseAction(s, 'hard', { seed: 1, timeLimitMs: 100 }))).toBe(true);
  });

  it('is deterministic with seed', async () => {
    const s = randomPosition(5, 12);
    const a = await chooseAction(s, 'easy', { seed: 42 });
    const b = await chooseAction(s, 'easy', { seed: 42 });
    expect(a).toEqual(b);
  });

  it('takes the win in one move', async () => {
    for (const level of ['easy', 'medium', 'hard'] as Difficulty[]) {
      const s: GameState = { ...createGame(), pawns: [{ c: 2, r: 1 }, { c: 6, r: 3 }], turn: 0 };
      const a = await chooseAction(s, level, { seed: 3 });
      expect(a).toEqual({ type: 'move', to: { c: 2, r: goalRow(0) } });
    }
  });

  it('hard blocks obvious loss when it has walls', async () => {
    // Соперник (P2) в одном шаге от цели r=8, ход P1 со стенами: ходить пешкой бесполезно.
    const s: GameState = { ...createGame(), pawns: [{ c: 4, r: 5 }, { c: 4, r: 7 }], turn: 0 };
    const a = await chooseAction(s, 'hard', { seed: 1 });
    expect(a.type).toBe('wall');
  });

  it('without walls moves the pawn', async () => {
    for (const level of ['easy', 'medium', 'hard'] as Difficulty[]) {
      const s: GameState = { ...createGame(), wallsLeft: [0, 0], turn: 0 };
      const a = await chooseAction(s, level, { seed: 7, timeLimitMs: 100 });
      expect(a.type).toBe('move');
    }
  });
});

describe('bot timing', () => {
  it('hard stays within ~1s per move on heavy positions', async () => {
    let worst = 0;
    for (let i = 0; i < 12; i++) {
      const s = randomPosition(77 + i, 20 + i * 2);
      if (s.winner !== null) continue;
      const t = performance.now();
      await chooseAction(s, 'hard', { seed: i });
      worst = Math.max(worst, performance.now() - t);
    }
    console.log('hard worst ms', Math.round(worst));
    expect(worst).toBeLessThan(1000);
  }, 60000);
});

async function play(hardSide: 0 | 1, seed: number, hardLevel: Difficulty, other: Difficulty): Promise<'hard' | 'other' | 'draw'> {
  let s = createGame();
  for (let ply = 0; ply < 300 && s.winner === null; ply++) {
    const lvl = s.turn === hardSide ? hardLevel : other;
    const a: Action = await chooseAction(s, lvl, { seed: seed * 1000 + ply, timeLimitMs: 150 });
    s = applyAction(s, a);
  }
  if (s.winner === null) return 'draw';
  return s.winner === hardSide ? 'hard' : 'other';
}

describe('matches', () => {
  it('hard beats easy in >= 8 of 10', async () => {
    let wins = 0;
    for (let i = 0; i < 10; i++) if ((await play((i % 2) as 0 | 1, i + 1, 'hard', 'easy')) === 'hard') wins++;
    console.log('hard vs easy', wins, '/ 10');
    expect(wins).toBeGreaterThanOrEqual(8);
  }, 300000);
});
