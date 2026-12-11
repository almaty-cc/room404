import {
  applyAction, createGame, isLegal, legalPawnMoves, wallError,
  type Action, type GameState, type Player, type Pos, type Wall, type WallError,
} from '../engine';
import type { Difficulty } from '../bot';
import type { Facing } from './hero/heroes';
import { dailyGame } from './progress/daily';
import {
  emptyTally, noteAction, pickHero, recordGame, roomUnlocked, unlockAchievements,
  type Profile, type RoomId, type Tally,
} from './progress/progress';
import { loadSave, SCHEMA_VERSION, writeSave, type SavedGame, type Settings } from './progress/save';

export type { Settings } from './progress/save';
export type Screen = 'menu' | 'difficulty' | 'game' | 'result' | 'tutorial';
export type Mode = 'pvp' | 'bot';
/** exit — подтверждение выхода в меню из начатой партии */
export type Overlay = null | 'pause' | 'settings' | 'exit';

export interface UIState {
  screen: Screen;
  mode: Mode;
  level: Difficulty;
  game: GameState;
  owners: (Player | -1)[]; // владелец каждой стены (параллельно game.walls); -1 — нейтральная стена испытания дня
  facing: [Facing, Facing];
  walking: Player | null;
  wallMode: boolean;
  selMove: Pos | null;
  preview: Wall | null;
  overlay: Overlay;
  score: [number, number];
  settings: Settings;
  /** действия за текущую партию по игрокам */
  tally: Tally;
  /** дата испытания дня, если текущая партия — испытание */
  daily: string | null;
  profile: Profile;
  /** незавершённая партия для «Продолжить» (в меню) */
  resume: SavedGame | null;
  /** очередь только что полученных достижений (тосты) */
  toasts: string[];
}

export type Msg =
  | { t: 'goto'; screen: Screen }
  | { t: 'start'; mode: Mode; level?: Difficulty; daily?: string }
  | { t: 'resume' }
  | { t: 'restart' }
  | { t: 'toggleWall' }
  | { t: 'tapCell'; pos: Pos }
  | { t: 'tapWall'; x: number; y: number; o: Wall['o'] }
  | { t: 'cancel' }
  | { t: 'confirm' }
  | { t: 'botMove'; action: Action }
  | { t: 'walkEnd' }
  | { t: 'overlay'; overlay: Overlay }
  | { t: 'setting'; key: keyof Settings }
  | { t: 'resetScore' }
  | { t: 'toastDone' }
  | { t: 'pickHero'; player: Player; id: string }
  | { t: 'pickRoom'; id: RoomId }
  | { t: 'tutorialDone' };

export function initialState(): UIState {
  const d = loadSave();
  return {
    screen: 'menu', mode: 'pvp', level: 'medium', game: createGame(), owners: [], facing: ['up', 'down'],
    walking: null, wallMode: false, selMove: null, preview: null, overlay: null, score: d.score, settings: d.settings,
    tally: emptyTally(), daily: null, profile: d.profile, resume: d.resume, toasts: [],
  };
}
/** Совместимость с прежним именем. */
export const loadInitial = initialState;

export const plies = (s: Pick<UIState, 'tally'>) => s.tally.moves[0] + s.tally.moves[1] + s.tally.walls[0] + s.tally.walls[1];
/** Партия начата: сделано хотя бы одно действие и она не окончена. */
export const gameStarted = (s: UIState) => s.screen === 'game' && s.game.winner === null && plies(s) > 0;

export function snapshot(s: UIState): SavedGame {
  return { mode: s.mode, level: s.level, game: s.game, owners: s.owners, facing: s.facing, tally: s.tally, daily: s.daily };
}

/** Что сохранить: в партии — её снимок (если начата), иначе — отложенная партия. */
export function persist(s: UIState) {
  const resume = s.screen === 'game' ? (gameStarted(s) ? snapshot(s) : null) : s.resume;
  writeSave({ v: SCHEMA_VERSION, settings: s.settings, score: s.score, profile: s.profile, resume });
}

export function inputBlocked(s: UIState): boolean {
  return (s.screen !== 'game' && s.screen !== 'tutorial') || s.game.winner !== null || s.overlay !== null || (s.mode === 'bot' && s.game.turn === 1);
}

export function previewError(s: UIState): WallError | null {
  return s.preview ? wallError(s.game, s.preview) : null;
}

function fresh(s: UIState, mode: Mode, level: Difficulty, daily: string | null): UIState {
  const game = daily ? dailyGame(daily) : createGame();
  return { ...s, screen: 'game', mode, level, game, owners: game.walls.map(() => -1 as const), facing: ['up', 'down'], walking: null,
    wallMode: false, selMove: null, preview: null, overlay: null, tally: emptyTally(), daily, resume: null };
}

function dirOf(a: Pos, b: Pos): Facing {
  const dx = b.c - a.c, dy = b.r - a.r;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left';
  return dy > 0 ? 'down' : 'up';
}

const inc = (v: [number, number], p: Player): [number, number] => (p === 0 ? [v[0] + 1, v[1]] : [v[0], v[1] + 1]);

function withAchievements(s: UIState, profile: Profile): UIState {
  const { profile: p, fresh: got } = unlockAchievements(profile, Date.now());
  return { ...s, profile: p, toasts: got.length ? [...s.toasts, ...got] : s.toasts };
}

function commit(s: UIState, a: Action): UIState {
  if (!isLegal(s.game, a)) return s;
  const p = s.game.turn;
  const human = s.mode === 'pvp' || p === 0;
  const game = applyAction(s.game, a);
  const next: UIState = { ...s, game, wallMode: false, selMove: null, preview: null };
  let profile = s.profile;
  const t = s.tally;
  if (a.type === 'move') {
    const from = s.game.pawns[p];
    const f: [Facing, Facing] = [s.facing[0], s.facing[1]];
    f[p] = dirOf(from, a.to);
    next.facing = f;
    next.walking = p;
    const jump = Math.abs(a.to.c - from.c) + Math.abs(a.to.r - from.r) >= 2;
    next.tally = { ...t, moves: inc(t.moves, p), jumps: jump ? inc(t.jumps, p) : t.jumps };
    if (jump && human) profile = noteAction(profile, 'jump');
  } else {
    next.owners = [...s.owners, p];
    next.tally = { ...t, walls: inc(t.walls, p) };
    if (human) profile = noteAction(profile, 'wall');
  }
  if (game.winner !== null) {
    const sc: [number, number] = [s.score[0], s.score[1]];
    sc[game.winner] += 1;
    next.score = sc;
    next.resume = null;
    if (s.screen === 'game') profile = recordGame(profile, { mode: s.mode, level: s.level, winner: game.winner, tally: next.tally, daily: s.daily });
  }
  return profile === s.profile ? next : withAchievements(next, profile);
}

export function reducer(s: UIState, m: Msg): UIState {
  switch (m.t) {
    case 'goto': {
      // уход из начатой партии в меню — партия откладывается для «Продолжить»
      if (m.screen === 'menu' && s.screen === 'game') return { ...s, screen: 'menu', overlay: null, wallMode: false, selMove: null, preview: null, resume: gameStarted(s) ? snapshot(s) : null };
      return { ...s, screen: m.screen, overlay: null };
    }
    case 'start': return fresh(s, m.mode, m.level ?? s.level, m.daily ?? null);
    case 'resume': {
      const r = s.resume;
      if (!r) return s;
      return { ...s, screen: 'game', mode: r.mode, level: r.level, game: r.game, owners: r.owners, facing: r.facing, tally: r.tally, daily: r.daily,
        walking: null, wallMode: false, selMove: null, preview: null, overlay: null, resume: null };
    }
    case 'restart': return fresh(s, s.mode, s.level, s.daily);
    case 'toggleWall':
      if (inputBlocked(s) || s.game.wallsLeft[s.game.turn] <= 0) return s;
      return { ...s, wallMode: !s.wallMode, selMove: null, preview: null };
    case 'tapCell': {
      if (inputBlocked(s) || s.wallMode) return s;
      const { pos } = m;
      const me = s.game.pawns[s.game.turn];
      if (me.c === pos.c && me.r === pos.r) return { ...s, selMove: null };
      if (!legalPawnMoves(s.game).some((q) => q.c === pos.c && q.r === pos.r)) return { ...s, selMove: null };
      const same = s.selMove && s.selMove.c === pos.c && s.selMove.r === pos.r;
      if (same || !s.settings.confirm) return commit(s, { type: 'move', to: pos });
      return { ...s, selMove: pos };
    }
    case 'tapWall': {
      if (inputBlocked(s) || !s.wallMode) return s;
      const p = s.preview;
      if (p && p.x === m.x && p.y === m.y) return { ...s, preview: { ...p, o: p.o === 'H' ? 'V' : 'H' } };
      return { ...s, preview: { o: m.o, x: m.x, y: m.y } };
    }
    case 'cancel':
      if (s.preview) return { ...s, preview: null };
      if (s.selMove) return { ...s, selMove: null };
      return { ...s, wallMode: false };
    case 'confirm':
      if (inputBlocked(s)) return s;
      if (s.wallMode && s.preview) return commit(s, { type: 'wall', wall: s.preview });
      if (!s.wallMode && s.selMove) return commit(s, { type: 'move', to: s.selMove });
      return s;
    case 'botMove':
      if ((s.screen !== 'game' && s.screen !== 'tutorial') || s.game.winner !== null || s.mode !== 'bot' || s.game.turn !== 1) return s;
      return commit(s, m.action);
    case 'walkEnd': return s.walking === null ? s : { ...s, walking: null };
    case 'overlay': return { ...s, overlay: m.overlay };
    case 'setting': return { ...s, settings: { ...s.settings, [m.key]: !s.settings[m.key] } };
    case 'resetScore': return { ...s, score: [0, 0] };
    case 'toastDone': return s.toasts.length ? { ...s, toasts: s.toasts.slice(1) } : s;
    case 'pickHero': {
      const profile = pickHero(s.profile, m.player, m.id);
      return profile === s.profile ? s : { ...s, profile };
    }
    case 'pickRoom':
      if (!roomUnlocked(s.profile, m.id) || s.profile.room === m.id) return s;
      return { ...s, profile: { ...s.profile, room: m.id } };
    case 'tutorialDone':
      return s.profile.tutorialDone ? s : { ...s, profile: { ...s.profile, tutorialDone: true } };
  }
}
