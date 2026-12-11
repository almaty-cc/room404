import { useRef, useState } from 'react';
import { legalPawnMoves, wallError, type Pos, type Wall } from '../engine';
import { HeroToken } from './hero/HeroSprite';
import { playerHeroes } from './hero/heroes';
import { inputBlocked, type Msg, type UIState } from './state';

// Единицы поля: клетка 10, паз 1.2 (~12% клетки), поля 2.6. Геометрия hit-targets — не менять.
const CELL = 10, GAP = 1.2, PAD = 2.6, PITCH = CELL + GAP, MID = CELL + GAP / 2;
const U = 2 * PAD + 9 * CELL + 8 * GAP;
const pc = (u: number) => `${(u / U) * 100}%`;

function wallStyle(w: Wall): React.CSSProperties {
  const along = 2 * CELL + GAP - 1.0, thick = GAP + 2.2; // небольшой отступ на концах, выступ на плитки
  const cx = PAD + PITCH * w.x + MID, cy = PAD + PITCH * w.y + MID;
  if (w.o === 'H') return { left: pc(cx - along / 2), top: pc(cy - thick / 2), width: pc(along), height: pc(thick) };
  return { left: pc(cx - thick / 2), top: pc(cy - along / 2), width: pc(thick), height: pc(along) };
}

function Arrow({ from, to }: { from: Pos; to: Pos }) {
  const deg = (Math.atan2(to.r - from.r, to.c - from.c) * 180) / Math.PI + 90; // стрелка вверх = 0°
  return (
    <svg viewBox="0 0 24 24" className="arrow" style={{ transform: `rotate(${deg}deg)` }} aria-hidden>
      <path d="M12 5.5 L12 18.5 M6.5 11 L12 5.5 L17.5 11" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const sameWall = (a: Wall | null, b: Wall | null) => !!a && !!b && a.x === b.x && a.y === b.y && a.o === b.o;

export function Board({ s, dispatch }: { s: UIState; dispatch: (m: Msg) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<Wall | null>(null);
  const { game } = s;
  const blocked = inputBlocked(s);
  const moves = !blocked && !s.wallMode ? legalPawnMoves(game) : [];
  const isMove = (c: number, r: number) => moves.some((m) => m.c === c && m.r === r);
  const me = game.pawns[game.turn];
  const col = (p: number) => (p === 0 ? 'p0' : p === 1 ? 'p1' : 'pn');
  const heroes = playerHeroes(s.profile.heroes);

  const slotAt = (e: { clientX: number; clientY: number }): Wall => {
    const rect = ref.current!.getBoundingClientRect();
    const ux = ((e.clientX - rect.left) / rect.width) * U;
    const uy = ((e.clientY - rect.top) / rect.height) * U;
    const cl = (v: number) => Math.max(0, Math.min(7, Math.round((v - PAD - MID) / PITCH)));
    const x = cl(ux), y = cl(uy);
    const dx = ux - (PAD + PITCH * x + MID), dy = uy - (PAD + PITCH * y + MID);
    return { x, y, o: Math.abs(dx) < Math.abs(dy) ? 'V' : 'H' };
  };
  const onWallTap = (e: React.MouseEvent) => {
    e.stopPropagation();
    setHover(null);
    dispatch({ t: 'tapWall', ...slotAt(e) });
  };
  // Мышь: «призрак» стены в слоте под курсором. Тач: превью появляется по тапу (state.preview).
  const onHover = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    const w = slotAt(e);
    if (!sameWall(hover, w)) setHover(w);
  };

  const previewBad = s.preview ? wallError(game, s.preview) !== null : false;
  const ghost = s.wallMode && !blocked && hover && !sameWall(hover, s.preview) ? hover : null;

  return (
    <div className="board-wrap">
      <div className={`board${s.wallMode ? ` wallmode ${col(game.turn)}` : ''}`} ref={ref} data-testid="board">
        <i className="board-rim" aria-hidden />
        {Array.from({ length: 81 }, (_, i) => {
          const c = i % 9, r = Math.floor(i / 9);
          const mv = isMove(c, r);
          const sel = s.selMove?.c === c && s.selMove?.r === r;
          const under = game.pawns.findIndex((p) => p.c === c && p.r === r);
          const cls = ['tile'];
          if (r === 0) cls.push('goal-0'); else if (r === 8) cls.push('goal-1'); // финишные ряды: P0 идёт вверх, P1 — вниз
          if (under >= 0) cls.push('under', col(under));
          if (mv && (s.settings.hints || sel)) cls.push('move', col(game.turn));
          if (sel) cls.push('sel');
          return (
            <button key={i} type="button" className={cls.join(' ')} data-testid={`cell-${c}-${r}`}
              aria-label={`Клетка ${c + 1}, ${r + 1}`} tabIndex={-1}
              style={{ left: pc(PAD + PITCH * c), top: pc(PAD + PITCH * r), width: pc(CELL), height: pc(CELL), ['--i' as string]: c + r }}
              onClick={(e) => { e.stopPropagation(); dispatch({ t: 'tapCell', pos: { c, r } }); }}>
              {mv && (s.settings.hints || sel) && <Arrow from={me} to={{ c, r }} />}
            </button>
          );
        })}
        <div className="layer">
          {game.walls.map((w, i) => (
            <div key={`${w.o}${w.x}${w.y}`} className={`wall ${w.o} ${col(s.owners[i] ?? 0)}`} style={wallStyle(w)} data-testid={`wall-${w.o}-${w.x}-${w.y}`} />
          ))}
          {s.preview && (
            <div className={`wall ${s.preview.o} ${col(game.turn)} preview${previewBad ? ' bad' : ''}`} style={wallStyle(s.preview)} data-testid="wall-preview" />
          )}
          {ghost && <div className={`wall ${ghost.o} ${col(game.turn)} ghost${wallError(game, ghost) ? ' bad' : ''}`} style={wallStyle(ghost)} aria-hidden />}
          {game.pawns.map((p, i) => (
            <div key={i} className={`pawn p${i}${game.turn === i && game.winner === null ? ' turn' : ''}`} style={{ left: pc(PAD), top: pc(PAD), width: pc(CELL), height: pc(CELL),
              transform: `translate(${p.c * PITCH * 10}%, ${p.r * PITCH * 10}%)` }}>
              <div className="pawn-in"><HeroToken id={heroes[i]!} player={i as 0 | 1} facing={s.facing[i]} walking={s.walking === i} /></div>
            </div>
          ))}
        </div>
        {s.wallMode && !blocked && (
          <div className="slots" data-testid="wall-slot" onClick={onWallTap} onPointerMove={onHover} onPointerLeave={() => setHover(null)}>
            {Array.from({ length: 64 }, (_, i) => {
              const x = i % 8, y = Math.floor(i / 8);
              const on = s.preview && s.preview.x === x && s.preview.y === y;
              return <i key={i} className={`dot${on ? ' on' : ''}`} data-testid={`wall-slot-${x}-${y}`}
                style={{ left: pc(PAD + PITCH * x + MID), top: pc(PAD + PITCH * y + MID), ['--i' as string]: x + y }} />;
            })}
          </div>
        )}
      </div>
    </div>
  );
}
