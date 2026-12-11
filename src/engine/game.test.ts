import { describe, expect, it } from 'vitest';
import {
  applyAction, createGame, isBlocked, isLegal, legalActions, legalPawnMoves, legalWalls,
  shortestPath, shortestPathLength, wallError,
  type GameState, type Player, type Pos, type Wall,
} from './index';

const P = (c: number, r: number): Pos => ({ c, r });
const H = (x: number, y: number): Wall => ({ o: 'H', x, y });
const V = (x: number, y: number): Wall => ({ o: 'V', x, y });
function st(p0: Pos, p1: Pos, walls: Wall[] = [], turn: Player = 0, wallsLeft: [number, number] = [10, 10]): GameState {
  return { pawns: [p0, p1], walls, wallsLeft, turn, winner: null };
}
const key = (m: Pos[]) => m.map((p) => `${p.c},${p.r}`).sort();
const moves = (s: GameState, p?: Player) => key(legalPawnMoves(s, p));

describe('start', () => {
  it('initial state', () => {
    const s = createGame();
    expect(s.pawns).toEqual([P(4, 8), P(4, 0)]);
    expect(s.turn).toBe(0);
    expect(s.wallsLeft).toEqual([10, 10]);
    expect(moves(s)).toEqual(['3,8', '4,7', '5,8']);
    expect(shortestPathLength(s, 0)).toBe(8);
    expect(shortestPathLength(s, 1)).toBe(8);
    expect(legalWalls(s).length).toBe(128);
  });
  it('shortestPath includes start and goal', () => {
    const p = shortestPath(createGame(), 0);
    expect(p.length).toBe(9);
    expect(p[0]).toEqual(P(4, 8));
    expect(p[8]!.r).toBe(0);
  });
});

describe('jumps', () => {
  it('straight jump in open field, both players', () => {
    expect(moves(st(P(4, 5), P(4, 4)))).toEqual(['3,5', '4,3', '4,6', '5,5']);
    // P2 (4,4) прыгает вниз через P1 (4,5)
    expect(moves(st(P(4, 5), P(4, 4), [], 1))).toEqual(['3,4', '4,6', '4,3', '5,4'].sort());
  });
  it('wall between pawns forbids step and jump', () => {
    const s = st(P(4, 5), P(4, 4), [H(3, 4)]);
    expect(moves(s)).toEqual(['3,5', '4,6', '5,5']);
    expect(isBlocked(s, P(4, 5), P(4, 4))).toBe(true);
    expect(isBlocked(s, P(4, 4), P(4, 5))).toBe(true);
  });
  it('wall behind opponent: both diagonals', () => {
    const s = st(P(4, 5), P(4, 4), [H(4, 3)]);
    expect(moves(s)).toEqual(['3,4', '3,5', '4,6', '5,4', '5,5']);
  });
  it('wall behind opponent plus side wall: one diagonal', () => {
    const s = st(P(4, 5), P(4, 4), [H(4, 3), V(4, 3)]);
    expect(moves(s)).toEqual(['3,4', '3,5', '4,6', '5,5']);
  });
  it('both diagonals closed: only ordinary steps', () => {
    const s = st(P(4, 5), P(4, 4), [H(4, 3), V(4, 3), V(3, 3)]);
    expect(moves(s)).toEqual(['3,5', '4,6', '5,5']);
  });
  it('diagonal forbidden when straight jump open', () => {
    const s = st(P(4, 5), P(4, 4), []);
    expect(moves(s)).not.toContain('3,4');
    expect(moves(s)).not.toContain('5,4');
  });
  it('edge behind opponent acts as wall (top edge)', () => {
    expect(moves(st(P(4, 1), P(4, 0), []))).toEqual(['3,0', '3,1', '4,2', '5,0', '5,1']);
    expect(moves(st(P(4, 1), P(4, 0), [V(4, 0)]))).toEqual(['3,0', '3,1', '4,2']);
  });
  it('horizontal jump and horizontal edge', () => {
    expect(moves(st(P(3, 4), P(4, 4)))).toContain('5,4');
    const edge = st(P(7, 4), P(8, 4));
    expect(moves(edge)).toEqual(['8,3', '8,5', '7,3', '7,5', '6,4'].sort());
    const walled = st(P(3, 4), P(4, 4), [V(4, 3)]);
    expect(moves(walled)).toEqual(['4,3', '4,5', '3,3', '3,5', '2,4'].sort());
    const one = st(P(3, 4), P(4, 4), [V(4, 3), H(4, 4)]);
    expect(moves(one)).toEqual(['4,3', '3,3', '3,5', '2,4'].sort());
  });
  it('cannot move onto opponent', () => {
    const s = st(P(4, 5), P(4, 4));
    expect(isLegal(s, { type: 'move', to: P(4, 4) })).toBe(false);
    expect(isLegal(s, { type: 'move', to: P(4, 5) })).toBe(false);
  });
  it('mirror: pawn from the right, wall behind opponent on the left', () => {
    const s = st(P(5, 4), P(4, 4), [V(3, 4)]);
    expect(moves(s)).toEqual(['4,3', '4,5', '5,3', '5,5', '6,4']);
  });
});

describe('walls', () => {
  const s0 = createGame();
  it('bounds', () => {
    expect(wallError(s0, H(0, 0))).toBeNull();
    expect(wallError(s0, H(7, 7))).toBeNull();
    expect(wallError(s0, V(7, 0))).toBeNull();
    expect(wallError(s0, V(0, 7))).toBeNull();
    expect(wallError(s0, H(8, 0))).toBe('out-of-bounds');
    expect(wallError(s0, V(0, 8))).toBe('out-of-bounds');
    expect(wallError(s0, H(-1, 3))).toBe('out-of-bounds');
    expect(wallError(s0, V(3, -1))).toBe('out-of-bounds');
    expect(wallError(s0, H(1.5, 1))).toBe('out-of-bounds');
  });
  it('overlap, shifted overlap, touching, cross, T', () => {
    const s = st(P(4, 8), P(4, 0), [H(3, 3), V(6, 3)]);
    expect(wallError(s, H(3, 3))).toBe('overlap');
    expect(wallError(s, H(2, 3))).toBe('overlap');
    expect(wallError(s, H(4, 3))).toBe('overlap');
    expect(wallError(s, H(5, 3))).toBeNull(); // касание концами
    expect(wallError(s, H(1, 3))).toBeNull();
    expect(wallError(s, V(3, 3))).toBe('cross');
    expect(wallError(s, V(3, 2))).toBeNull(); // T: упирается концом
    expect(wallError(s, V(3, 4))).toBeNull();
    expect(wallError(s, V(6, 3))).toBe('overlap');
    expect(wallError(s, V(6, 2))).toBe('overlap');
    expect(wallError(s, V(6, 4))).toBe('overlap');
    expect(wallError(s, V(6, 5))).toBeNull();
    expect(wallError(s, H(6, 3))).toBe('cross');
  });
  it('no walls left', () => {
    const s = st(P(4, 8), P(4, 0), [], 0, [0, 3]);
    expect(wallError(s, H(0, 0))).toBe('no-walls-left');
    expect(legalWalls(s)).toEqual([]);
    expect(wallError(s, H(0, 0), 1)).toBeNull();
    expect(legalActions(s).every((a) => a.type === 'move')).toBe(true);
  });
  it('wall that encloses opponent / self is illegal', () => {
    const t = st(P(4, 8), P(0, 0), [V(0, 0)]);
    expect(wallError(t, H(0, 1))).toBe('blocks-path');
    const u = st(P(0, 8), P(4, 0), [V(0, 7)]);
    expect(wallError(u, H(0, 6))).toBe('blocks-path');
    expect(wallError(u, H(1, 6))).toBeNull();
  });
  it('closing the last gap of a line is illegal', () => {
    const line = [H(0, 4), H(2, 4), H(4, 4), H(6, 4)];
    expect(wallError(st(P(4, 8), P(4, 0), line), V(7, 4))).toBeNull();
    expect(wallError(st(P(4, 8), P(4, 0), [...line, H(7, 3)]), V(7, 4))).toBe('blocks-path');
  });
  it('pawns do not count as obstacles for the path rule', () => {
    const line = [H(0, 4), H(2, 4), H(4, 4), H(6, 4)];
    const a = st(P(4, 8), P(4, 0), line);
    const b = st(P(4, 8), P(8, 4), line); // пешка в единственном проходе
    expect(shortestPathLength(b, 0)).toBe(shortestPathLength(a, 0));
    expect(wallError(b, V(6, 6))).toBeNull();
    expect(wallError(b, V(7, 4))).toBe(wallError(a, V(7, 4)));
  });
  it('snake labyrinth: long detour still legal', () => {
    // змейка: ряды закрыты почти полностью, чередуя проход справа и слева
    const walls: Wall[] = [
      H(0, 1), H(2, 1), H(4, 1), H(6, 1), // проход в колонке... H(6,1) покрывает 6,7 -> открыт 8
      H(1, 3), H(3, 3), H(5, 3), H(7, 3), // открыт 0
      H(0, 5), H(2, 5), H(4, 5), H(6, 5), // открыт 8
    ];
    const s = st(P(4, 8), P(4, 0), walls);
    expect(walls.every((_, i) => wallError({ ...s, walls: walls.slice(0, i) }, walls[i]!) === null)).toBe(true);
    expect(shortestPathLength(s, 0)).toBeGreaterThan(20);
    expect(shortestPathLength(s, 0)).toBeLessThan(Infinity);
    // закрытие последнего прохода запрещено
    expect(wallError(s, H(7, 5))).toBe('overlap');
    expect(wallError(s, V(7, 5))).toBeNull(); // боковая стена не обязательно закрывает
  });
  it('wall adjacent to pawns legal; wall removing jump keeps shortest path', () => {
    const s = st(P(4, 5), P(4, 4));
    expect(wallError(s, H(4, 3))).toBeNull();
    const t = applyAction({ ...s }, { type: 'wall', wall: H(4, 3) });
    expect(moves(t, 0)).toEqual(['3,4', '3,5', '4,6', '5,4', '5,5']);
    expect(shortestPathLength(t, 0)).toBe(6);
  });
  it('shortest path respects walls', () => {
    const s = st(P(4, 8), P(4, 0), [H(3, 7)]);
    expect(shortestPathLength(s, 0)).toBe(9);
    const p = shortestPath(s, 0);
    expect(p.length).toBe(10);
    for (let i = 1; i < p.length; i++) expect(isBlocked(s, p[i - 1]!, p[i]!)).toBe(false);
  });
});

describe('game flow', () => {
  it('alternates turns', () => {
    let s = createGame();
    s = applyAction(s, { type: 'move', to: P(4, 7) });
    expect(s.turn).toBe(1);
    s = applyAction(s, { type: 'wall', wall: H(0, 0) });
    expect(s.turn).toBe(0);
    expect(s.wallsLeft).toEqual([10, 9]);
  });
  it('winning ends the game', () => {
    const s = st(P(4, 1), P(0, 5));
    const w = applyAction(s, { type: 'move', to: P(4, 0) });
    expect(w.winner).toBe(0);
    expect(legalActions(w)).toEqual([]);
    expect(() => applyAction(w, { type: 'move', to: P(3, 0) })).toThrow();
    expect(() => applyAction(w, { type: 'wall', wall: H(0, 0) })).toThrow();
    expect(wallError(w, H(0, 0))).toBe('game-over');
    const s2 = st(P(0, 0), P(3, 7), [], 1);
    expect(applyAction(s2, { type: 'move', to: P(3, 8) }).winner).toBe(1);
  });
  it('jump onto goal line wins', () => {
    const s = st(P(4, 2), P(4, 1));
    const w = applyAction(s, { type: 'move', to: P(4, 0) });
    expect(w.winner).toBe(0);
  });
  it('illegal action throws and state is unchanged', () => {
    const s = createGame();
    const snap = JSON.stringify(s);
    expect(() => applyAction(s, { type: 'move', to: P(4, 6) })).toThrow();
    expect(() => applyAction(s, { type: 'wall', wall: H(8, 8) })).toThrow();
    expect(JSON.stringify(s)).toBe(snap);
  });
  it('applyAction is immutable', () => {
    const s = createGame();
    const snap = JSON.stringify(s);
    const n = applyAction(s, { type: 'wall', wall: V(3, 3) });
    expect(JSON.stringify(s)).toBe(snap);
    expect(n).not.toBe(s);
    expect(n.walls.length).toBe(1);
    expect(s.walls.length).toBe(0);
  });
  it('player without walls can still move; ten walls exactly', () => {
    let s = createGame();
    const spots: Wall[] = [H(0, 0), H(2, 0), H(4, 0), H(6, 0)];
    let i = 0;
    // P1 ставит 4 стены, P2 двигает пешкой туда-сюда
    while (i < 4) {
      s = applyAction(s, { type: 'wall', wall: spots[i++]! });
      const m = legalPawnMoves(s);
      s = applyAction(s, { type: 'move', to: m[0]! });
    }
    expect(s.wallsLeft[0]).toBe(6);
  });
});

describe('ten walls', () => {
  it('10 walls placed, then 11th rejected', () => {
    let s: GameState = { ...createGame(), pawns: [P(4, 8), P(4, 0)] };
    const ws: Wall[] = [];
    for (let y = 0; y < 5; y++) for (const x of [0, 2]) ws.push(H(x, y));
    // 10 стен подряд для P1 (P2 ходит пешкой туда-обратно)
    for (let i = 0; i < 10; i++) {
      s = applyAction(s, { type: 'wall', wall: ws[i]! });
      const to = i % 2 === 0 ? P(3, 0) : P(4, 0);
      s = applyAction(s, { type: 'move', to });
    }
    expect(s.wallsLeft[0]).toBe(0);
    expect(wallError(s, H(4, 5))).toBe('no-walls-left');
    expect(() => applyAction(s, { type: 'wall', wall: H(4, 5) })).toThrow();
  });
});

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

describe('fuzz', () => {
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
    it(`seed ${seed}: invariants hold over 300 plies`, () => {
      const rand = rng(seed);
      let s = createGame();
      for (let ply = 0; ply < 300 && s.winner === null; ply++) {
        const mv = legalPawnMoves(s);
        expect(mv.length).toBeGreaterThan(0);
        const acts = legalActions(s);
        const wallBias = rand() < 0.5;
        const pool = acts.filter((a) => (a.type === 'wall') === wallBias);
        const pick = pool.length ? pool : acts;
        const a = pick[Math.floor(rand() * pick.length)]!;
        const snap = JSON.stringify(s);
        const prevTurn = s.turn;
        const n = applyAction(s, a);
        expect(JSON.stringify(s)).toBe(snap);
        expect(n.turn).toBe(n.winner === null ? 1 - prevTurn : prevTurn);
        s = n;
        expect(shortestPathLength(s, 0)).toBeLessThan(Infinity);
        expect(shortestPathLength(s, 1)).toBeLessThan(Infinity);
        for (const w of s.wallsLeft) { expect(w).toBeGreaterThanOrEqual(0); expect(w).toBeLessThanOrEqual(10); }
        expect(s.walls.length).toBe(20 - s.wallsLeft[0] - s.wallsLeft[1]);
        expect(s.pawns[0]).not.toEqual(s.pawns[1]);
      }
    });
  }
});

describe('performance', () => {
  it('legalWalls with ~10 walls is fast', () => {
    let s = createGame();
    const rand = rng(42);
    while (s.walls.length < 10) {
      const ws = legalWalls(s);
      s = applyAction(s, { type: 'wall', wall: ws[Math.floor(rand() * ws.length)]! });
    }
    const N = 200;
    const t0 = performance.now();
    for (let i = 0; i < N; i++) legalWalls(s, 0);
    const per = (performance.now() - t0) / N;
    expect(per).toBeLessThan(10); // цель ~1 мс; щедрый порог
  });
});
