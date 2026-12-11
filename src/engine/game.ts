import {
  addWall, blockedBetween, edgesOf, extendEdges, inBoard, pathCells, pathLength, removeWall,
} from './board';
import {
  BOARD, WALLS_PER_PLAYER,
  type Action, type GameState, type Player, type Pos, type Wall, type WallError,
} from './types';

export const goalRow = (p: Player): number => (p === 0 ? 0 : BOARD - 1);

export function createGame(): GameState {
  return {
    pawns: [{ c: 4, r: 8 }, { c: 4, r: 0 }],
    wallsLeft: [WALLS_PER_PLAYER, WALLS_PER_PLAYER],
    walls: [],
    turn: 0,
    winner: null,
  };
}

export function isBlocked(s: GameState, a: Pos, b: Pos): boolean {
  if (Math.abs(a.c - b.c) + Math.abs(a.r - b.r) !== 1) return false;
  if (!inBoard(a.c, a.r) || !inBoard(b.c, b.r)) return false;
  return blockedBetween(edgesOf(s.walls), a.c, a.r, b.c, b.r);
}

const DIRS: readonly (readonly [number, number])[] = [[0, -1], [0, 1], [-1, 0], [1, 0]];

export function legalPawnMoves(s: GameState, p: Player = s.turn): Pos[] {
  if (s.winner !== null) return [];
  const e = edgesOf(s.walls);
  const me = s.pawns[p];
  const opp = s.pawns[p === 0 ? 1 : 0];
  const out: Pos[] = [];
  for (const [dc, dr] of DIRS) {
    const nc = me.c + dc;
    const nr = me.r + dr;
    if (!inBoard(nc, nr) || blockedBetween(e, me.c, me.r, nc, nr)) continue;
    if (nc !== opp.c || nr !== opp.r) {
      out.push({ c: nc, r: nr });
      continue;
    }
    const jc = nc + dc;
    const jr = nr + dr;
    if (inBoard(jc, jr) && !blockedBetween(e, nc, nr, jc, jr)) {
      out.push({ c: jc, r: jr });
      continue;
    }
    // за соперником стена или край: диагонали (перпендикуляр к линии прыжка)
    for (const [pc, pr] of [[dr, dc], [-dr, -dc]] as const) {
      const sc = nc + pc;
      const sr = nr + pr;
      if (inBoard(sc, sr) && !blockedBetween(e, nc, nr, sc, sr)) out.push({ c: sc, r: sr });
    }
  }
  return out;
}

function wallErrorFast(s: GameState, w: Wall, p: Player): WallError | null {
  if (s.winner !== null) return 'game-over';
  if (
    (w.o !== 'H' && w.o !== 'V') ||
    !Number.isInteger(w.x) || !Number.isInteger(w.y) ||
    w.x < 0 || w.x > 7 || w.y < 0 || w.y > 7
  ) return 'out-of-bounds';
  if (s.wallsLeft[p] <= 0) return 'no-walls-left';
  const e = edgesOf(s.walls);
  const k = w.x + w.y * 8;
  const here = e.centers[k]!;
  if (here !== 0) return here === (w.o === 'H' ? 1 : 2) ? 'overlap' : 'cross';
  if (w.o === 'H') {
    if ((w.x > 0 && e.centers[k - 1] === 1) || (w.x < 7 && e.centers[k + 1] === 1)) return 'overlap';
  } else if ((w.y > 0 && e.centers[k - 8] === 2) || (w.y < 7 && e.centers[k + 8] === 2)) return 'overlap';
  // условие пути: временно ставим стену в кэшированную структуру
  addWall(e, w);
  const ok =
    pathLength(e, s.pawns[0], 0) !== Infinity && pathLength(e, s.pawns[1], BOARD - 1) !== Infinity;
  removeWall(e, w);
  return ok ? null : 'blocks-path';
}

export function wallError(s: GameState, w: Wall, p: Player = s.turn): WallError | null {
  return wallErrorFast(s, w, p);
}

export function isLegal(s: GameState, a: Action): boolean {
  if (s.winner !== null) return false;
  if (a.type === 'wall') return wallErrorFast(s, a.wall, s.turn) === null;
  return legalPawnMoves(s).some((m) => m.c === a.to.c && m.r === a.to.r);
}

export function applyAction(s: GameState, a: Action): GameState {
  if (!isLegal(s, a)) throw new Error('Illegal action: ' + JSON.stringify(a));
  const p = s.turn;
  if (a.type === 'move') {
    const to = { c: a.to.c, r: a.to.r };
    const pawns: [Pos, Pos] = p === 0 ? [to, s.pawns[1]] : [s.pawns[0], to];
    const won = to.r === goalRow(p);
    return { ...s, pawns, winner: won ? p : null, turn: won ? p : p === 0 ? 1 : 0 };
  }
  const w: Wall = { o: a.wall.o, x: a.wall.x, y: a.wall.y };
  const walls = [...s.walls, w];
  extendEdges(s.walls, walls, w);
  const wallsLeft: [number, number] = [s.wallsLeft[0], s.wallsLeft[1]];
  wallsLeft[p] -= 1;
  return { ...s, walls, wallsLeft, turn: p === 0 ? 1 : 0 };
}

export function legalWalls(s: GameState, p: Player = s.turn): Wall[] {
  const out: Wall[] = [];
  if (s.winner !== null || s.wallsLeft[p] <= 0) return out;
  for (const o of ['H', 'V'] as const) {
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const w: Wall = { o, x, y };
        if (wallErrorFast(s, w, p) === null) out.push(w);
      }
    }
  }
  return out;
}

export function legalActions(s: GameState): Action[] {
  const out: Action[] = legalPawnMoves(s).map((to) => ({ type: 'move', to }));
  for (const wall of legalWalls(s)) out.push({ type: 'wall', wall });
  return out;
}

export function shortestPathLength(s: GameState, p: Player): number {
  return pathLength(edgesOf(s.walls), s.pawns[p], goalRow(p));
}

/** Путь включает стартовую клетку и целевую; [] если пути нет. */
export function shortestPath(s: GameState, p: Player): Pos[] {
  return pathCells(edgesOf(s.walls), s.pawns[p], goalRow(p));
}
