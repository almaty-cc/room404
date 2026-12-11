// Бот ROOM 404: easy / medium / hard поверх легальных ходов движка. Без внешних API.
import {
  applyAction, goalRow, legalPawnMoves, shortestPath, shortestPathLength, wallError,
  type Action, type GameState, type Player, type Pos, type Wall,
} from '../engine';

export type Difficulty = 'easy' | 'medium' | 'hard';

export interface BotOptions {
  /** Бюджет времени, мс. */
  timeLimitMs?: number;
  /** Сид для детерминизма в тестах. */
  seed?: number;
}

const DEFAULT_HARD_MS = 600;
const WIN = 10000;

function rng(seed: number | undefined): () => number {
  let a = (seed ?? Math.floor(Math.random() * 2 ** 31)) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const other = (p: Player): Player => (p === 0 ? 1 : 0);
const moveAct = (to: Pos): Action => ({ type: 'move', to });

/** Стены, перекрывающие первые шаги пути игрока p (только легальные). */
function blockingWalls(s: GameState, target: Player, limit = 8): Wall[] {
  if (s.wallsLeft[s.turn] <= 0) return [];
  const path = shortestPath(s, target);
  const out: Wall[] = [];
  const seen = new Set<string>();
  const add = (w: Wall) => {
    if (w.x < 0 || w.y < 0 || w.x > 7 || w.y > 7) return;
    const k = w.o + w.x + ',' + w.y;
    if (seen.has(k)) return;
    seen.add(k);
    if (wallError(s, w) === null) out.push(w);
  };
  for (let i = 0; i + 1 < path.length && i < limit; i++) {
    const a = path[i], b = path[i + 1];
    if (a.c === b.c) {
      const y = Math.min(a.r, b.r);
      add({ o: 'H', x: a.c - 1, y });
      add({ o: 'H', x: a.c, y });
    } else {
      const x = Math.min(a.c, b.c);
      add({ o: 'V', x, y: a.r - 1 });
      add({ o: 'V', x, y: a.r });
    }
  }
  return out;
}

function bestPawnMove(s: GameState, rand: () => number): Pos {
  const moves = legalPawnMoves(s);
  let best = moves[0], bd = Infinity;
  for (const m of moves) {
    const d = m.r === goalRow(s.turn) ? -1 : shortestPathLength(applyAction(s, moveAct(m)), s.turn);
    if (d < bd || (d === bd && rand() < 0.5)) { bd = d; best = m; }
  }
  return best;
}

function easy(s: GameState, rand: () => number): Action {
  const moves = legalPawnMoves(s);
  const win = moves.find((m) => m.r === goalRow(s.turn));
  if (win) return moveAct(win);
  const r = rand();
  if (r < 0.08 && s.wallsLeft[s.turn] > 0) {
    const ws = blockingWalls(s, other(s.turn), 6);
    if (ws.length) return { type: 'wall', wall: ws[Math.floor(rand() * ws.length)] };
  }
  if (r < 0.3) return moveAct(moves[Math.floor(rand() * moves.length)]);
  return moveAct(bestPawnMove(s, rand));
}

/** Оценка с точки зрения игрока p. */
function evaluate(s: GameState, p: Player): number {
  const q = other(p);
  return (shortestPathLength(s, q) - shortestPathLength(s, p)) * 10 + (s.wallsLeft[p] - s.wallsLeft[q]);
}

interface Cand { a: Action; s: GameState; v: number }

/** Кандидаты хода (шаги + отобранные стены), упорядоченные по оценке для mover. */
function candidates(s: GameState, wallCap: number): Cand[] {
  const me = s.turn;
  const out: Cand[] = [];
  for (const m of legalPawnMoves(s)) {
    const a = moveAct(m);
    const n = applyAction(s, a);
    out.push({ a, s: n, v: n.winner === me ? WIN : evaluate(n, me) });
  }
  const walls: Cand[] = [];
  const ws = [...blockingWalls(s, other(me)), ...blockingWalls(s, me, 3)];
  const seen = new Set<string>();
  for (const w of ws) {
    const k = w.o + w.x + ',' + w.y;
    if (seen.has(k)) continue;
    seen.add(k);
    const a: Action = { type: 'wall', wall: w };
    const n = applyAction(s, a);
    walls.push({ a, s: n, v: evaluate(n, me) });
  }
  walls.sort((x, y) => y.v - x.v);
  out.push(...walls.slice(0, wallCap));
  out.sort((x, y) => y.v - x.v);
  return out;
}

class Timeout extends Error {}

function search(s: GameState, depth: number, alpha: number, beta: number, ply: number, wallCap: number, deadline: number): number {
  if (s.winner !== null) return s.winner === s.turn ? WIN - ply : -WIN + ply;
  if (depth === 0) return evaluate(s, s.turn);
  if (performance.now() > deadline) throw new Timeout();
  let best = -Infinity;
  for (const c of candidates(s, wallCap)) {
    const v = c.s.winner !== null
      ? (c.s.winner === s.turn ? WIN - ply : -WIN + ply)
      : -search(c.s, depth - 1, -beta, -alpha, ply + 1, wallCap, deadline);
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}

function minimax(s: GameState, maxDepth: number, wallCap: number, deadline: number, rand: () => number, minDepth: number): Action {
  const root = candidates(s, wallCap);
  // Немедленная победа.
  const win = root.find((c) => c.s.winner === s.turn);
  if (win) return win.a;
  let best = root[0].a;
  for (let d = 1; d <= maxDepth; d++) {
    try {
      const scored: { c: Cand; v: number }[] = [];
      let alpha = -Infinity;
      for (const c of root) {
        if (d >= minDepth && performance.now() > deadline) throw new Timeout();
        const v = -search(c.s, d - 1, -Infinity, -alpha + 1e-9, 1, wallCap, d >= minDepth ? deadline : Infinity);
        scored.push({ c, v });
        if (v > alpha) alpha = v;
      }
      const top = Math.max(...scored.map((x) => x.v));
      // Среди равных (в пределах 0) выбор по сиду; порядок кандидатов уже по эвристике.
      const ties = scored.filter((x) => x.v >= top);
      best = ties[ties.length > 1 ? Math.floor(rand() * Math.min(ties.length, 2)) : 0].c.a;
      scored.sort((x, y) => y.v - x.v);
      root.splice(0, root.length, ...scored.map((x) => x.c));
      if (top >= WIN - 50 || top <= -WIN + 50) break;
    } catch (e) {
      if (e instanceof Timeout) break;
      throw e;
    }
  }
  return best;
}

function medium(s: GameState, rand: () => number, budget: number): Action {
  return minimax(s, 2, 5, performance.now() + budget, rand, 1);
}

function hard(s: GameState, rand: () => number, budget: number): Action {
  return minimax(s, 6, 8, performance.now() + budget, rand, 2);
}

/** Возвращает легальное действие для s.turn. Не блокирует UI дольше бюджета. */
export async function chooseAction(s: GameState, level: Difficulty, opts: BotOptions = {}): Promise<Action> {
  if (s.winner !== null) throw new Error('Game is over');
  const rand = rng(opts.seed);
  switch (level) {
    case 'easy': return easy(s, rand);
    case 'medium': return medium(s, rand, opts.timeLimitMs ?? 300);
    case 'hard': return hard(s, rand, opts.timeLimitMs ?? DEFAULT_HARD_MS);
  }
}
