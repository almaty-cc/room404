import { BOARD, type Pos, type Wall } from './types';

/** Быстрое представление стен. down[i]: стена между (c,r) и (c,r+1); right[i]: между (c,r) и (c+1,r); i=c+r*9. centers: 0 нет, 1 H, 2 V (индекс x+y*8). */
export interface Edges {
  down: Uint8Array;
  right: Uint8Array;
  centers: Uint8Array;
}

export const idx = (c: number, r: number): number => c + r * BOARD;
export const inBoard = (c: number, r: number): boolean => c >= 0 && c < BOARD && r >= 0 && r < BOARD;

export function addWall(e: Edges, w: Wall): void {
  if (w.o === 'H') {
    e.down[idx(w.x, w.y)] = 1;
    e.down[idx(w.x + 1, w.y)] = 1;
    e.centers[w.x + w.y * 8] = 1;
  } else {
    e.right[idx(w.x, w.y)] = 1;
    e.right[idx(w.x, w.y + 1)] = 1;
    e.centers[w.x + w.y * 8] = 2;
  }
}

export function removeWall(e: Edges, w: Wall): void {
  if (w.o === 'H') {
    e.down[idx(w.x, w.y)] = 0;
    e.down[idx(w.x + 1, w.y)] = 0;
  } else {
    e.right[idx(w.x, w.y)] = 0;
    e.right[idx(w.x, w.y + 1)] = 0;
  }
  e.centers[w.x + w.y * 8] = 0;
}

export function buildEdges(walls: readonly Wall[]): Edges {
  const e: Edges = {
    down: new Uint8Array(BOARD * BOARD),
    right: new Uint8Array(BOARD * BOARD),
    centers: new Uint8Array(64),
  };
  for (const w of walls) addWall(e, w);
  return e;
}

const cache = new WeakMap<readonly Wall[], Edges>();
export function edgesOf(walls: readonly Wall[]): Edges {
  let e = cache.get(walls);
  if (!e) {
    e = buildEdges(walls);
    cache.set(walls, e);
  }
  return e;
}

/** Копия кэша для нового массива стен (дёшево, без пересчёта всех стен). */
export function extendEdges(old: readonly Wall[], next: readonly Wall[], w: Wall): void {
  const src = edgesOf(old);
  const e: Edges = { down: src.down.slice(), right: src.right.slice(), centers: src.centers.slice() };
  addWall(e, w);
  cache.set(next, e);
}

/** Есть ли стена на ребре между соседними клетками (c1,r1)-(c2,r2). */
export function blockedBetween(e: Edges, c1: number, r1: number, c2: number, r2: number): boolean {
  if (c1 === c2) return e.down[idx(c1, r1 < r2 ? r1 : r2)] === 1;
  return e.right[idx(c1 < c2 ? c1 : c2, r1)] === 1;
}

const queue = new Int16Array(BOARD * BOARD);
const dist = new Int16Array(BOARD * BOARD);
const prev = new Int16Array(BOARD * BOARD);

function bfs(e: Edges, from: Pos, goalRow: number, wantPath: boolean): number {
  dist.fill(-1);
  const s = idx(from.c, from.r);
  dist[s] = 0;
  prev[s] = -1;
  let head = 0;
  let tail = 0;
  queue[tail++] = s;
  while (head < tail) {
    const cur = queue[head++]!;
    const c = cur % BOARD;
    const r = (cur - c) / BOARD;
    if (r === goalRow) return wantPath ? cur : dist[cur]!;
    const d = dist[cur]! + 1;
    let n: number;
    if (r > 0 && !e.down[cur - BOARD] && dist[(n = cur - BOARD)] < 0) { dist[n] = d; prev[n] = cur; queue[tail++] = n; }
    if (r < BOARD - 1 && !e.down[cur] && dist[(n = cur + BOARD)] < 0) { dist[n] = d; prev[n] = cur; queue[tail++] = n; }
    if (c > 0 && !e.right[cur - 1] && dist[(n = cur - 1)] < 0) { dist[n] = d; prev[n] = cur; queue[tail++] = n; }
    if (c < BOARD - 1 && !e.right[cur] && dist[(n = cur + 1)] < 0) { dist[n] = d; prev[n] = cur; queue[tail++] = n; }
  }
  return -1;
}

/** Длина кратчайшего пути до целевого ряда; пешки не мешают. Infinity, если пути нет. */
export function pathLength(e: Edges, from: Pos, goalRow: number): number {
  const d = bfs(e, from, goalRow, false);
  return d < 0 ? Infinity : d;
}

export function pathCells(e: Edges, from: Pos, goalRow: number): Pos[] {
  const end = bfs(e, from, goalRow, true);
  if (end < 0) return [];
  const out: Pos[] = [];
  for (let i = end; i >= 0; i = prev[i]!) out.push({ c: i % BOARD, r: Math.floor(i / BOARD) });
  return out.reverse();
}
