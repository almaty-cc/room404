export type Player = 0 | 1; // 0 = P1, старт (4,8), цель r=0; 1 = P2, старт (4,0), цель r=8
export interface Pos {
  c: number;
  r: number;
}
export type Orientation = 'H' | 'V';
/** Точка-центр 0..7. H: ребро между рядами y и y+1, столбцы x и x+1. V: ребро между столбцами x и x+1, ряды y и y+1. */
export interface Wall {
  o: Orientation;
  x: number;
  y: number;
}
export interface GameState {
  pawns: readonly [Pos, Pos];
  wallsLeft: readonly [number, number];
  walls: readonly Wall[];
  turn: Player;
  winner: Player | null;
}
export type Action = { type: 'move'; to: Pos } | { type: 'wall'; wall: Wall };
export type WallError =
  | 'out-of-bounds'
  | 'no-walls-left'
  | 'overlap'
  | 'cross'
  | 'blocks-path'
  | 'game-over';

export const BOARD = 9;
export const WALLS_PER_PLAYER = 10;
