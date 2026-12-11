// Интерактивное обучение «Как играть»: 5 шагов на настоящем поле (цель, ход, стена, финиш, готово).
// Свой локальный экземпляр reducer'а — прогресс и статистика основной игры не затрагиваются.
import { useEffect, useState } from 'react';
import { createGame, isLegal, legalPawnMoves, shortestPath, type Action, type GameState } from '../../engine';
import { Board } from '../Board';
import { reducer, type Msg, type UIState } from '../state';
import { emptyTally } from '../progress/progress';
import { HeroAvatar } from '../hero/HeroSprite';
import { playerHeroes, playerName } from '../hero/heroes';
import { haptic } from '../motion/haptics';
import './screens.css';

const STEPS = [
  { k: 'goal', t: 'Цель', p: 'Первым доведите своего героя до противоположного края. Синий идёт вверх — к голубому ряду, красный — вниз.' },
  { k: 'move', t: 'Ход', p: 'Нажмите яркую клетку со стрелкой, затем ещё раз (или ▶) — герой сделает шаг.' },
  { k: 'wall', t: 'Стена', p: 'Нажмите кнопку стен, коснитесь щели между клетками и подтвердите ▶. Стена удлиняет путь соперника.' },
  { k: 'finish', t: 'Финиш', p: 'Стену нельзя ставить так, чтобы закрыть путь полностью. Теперь сделайте последний шаг к цели!' },
  { k: 'done', t: 'Готово!', p: 'Вы знаете всё, чтобы играть. Ходите или ставьте стены — по одному действию за ход.' },
] as const;

/** Позиция финального шага: синий в шаге от цели. */
const finishGame = (): GameState => ({ ...createGame(), pawns: [{ c: 4, r: 1 }, { c: 2, r: 4 }], turn: 0 });

function tutorialState(s: UIState): UIState {
  return { ...s, screen: 'tutorial', mode: 'bot', level: 'easy', game: createGame(), owners: [], facing: ['up', 'down'], walking: null,
    wallMode: false, selMove: null, preview: null, overlay: null, tally: emptyTally(), daily: null, toasts: [], resume: null,
    settings: { ...s.settings, hints: true, confirm: true } };
}

/** Простой ответ соперника: шаг по кратчайшему пути. */
function reply(g: GameState): Action {
  const path = shortestPath(g, 1);
  const to = path[1];
  if (to && isLegal(g, { type: 'move', to })) return { type: 'move', to };
  return { type: 'move', to: legalPawnMoves(g)[0]! };
}

export function Tutorial({ base, onDone }: { base: UIState; onDone: (play: boolean) => void }) {
  const [ts, setTs] = useState(() => tutorialState(base));
  const [step, setStep] = useState(0);
  const dispatch = (m: Msg) => setTs((x) => reducer(x, m));
  const S = STEPS[step]!;
  const heroes = playerHeroes(ts.profile.heroes);

  // ответ соперника и конец анимации шага
  useEffect(() => {
    if (ts.game.turn !== 1 || ts.game.winner !== null) return;
    const t = setTimeout(() => setTs((x) => reducer(x, { t: 'botMove', action: reply(x.game) })), 650);
    return () => clearTimeout(t);
  }, [ts.game]);
  useEffect(() => {
    if (ts.walking === null) return;
    const t = setTimeout(() => setTs((x) => reducer(x, { t: 'walkEnd' })), 450);
    return () => clearTimeout(t);
  }, [ts.walking, ts.game]);

  // переход по шагам по факту действий игрока (после ответа соперника)
  useEffect(() => {
    const g = ts.game, back = g.turn === 0 && ts.walking === null;
    if (S.k === 'move' && ts.tally.moves[0] >= 1 && back) { haptic('win'); setStep(2); }
    else if (S.k === 'wall' && ts.tally.walls[0] >= 1 && back) {
      haptic('win');
      setTs((x) => ({ ...x, game: { ...finishGame(), walls: x.game.walls, wallsLeft: x.game.wallsLeft }, facing: ['up', 'down'], selMove: null, wallMode: false, preview: null }));
      setStep(3);
    } else if (S.k === 'finish' && g.winner === 0) {
      const t = setTimeout(() => setStep(4), 700);
      return () => clearTimeout(t);
    }
  }, [ts, S.k]);

  const finish = (play: boolean) => { haptic('tap'); onDone(play); };
  const info = S.k === 'goal' || S.k === 'done';
  const canPlay = ts.game.turn === 0 && ts.game.winner === null && ((ts.wallMode && !!ts.preview) || (!ts.wallMode && !!ts.selMove));
  const wallOn = S.k === 'wall';

  return (
    <div className={`game tut step-${S.k}`} data-testid="tutorial" onClick={() => { if (ts.wallMode || ts.selMove) dispatch({ t: 'cancel' }); }}>
      <header className="top">
        <span className="tut-dots" aria-label={`Шаг ${step + 1} из ${STEPS.length}`}>
          {STEPS.map((x, i) => <i key={x.k} className={i < step ? 'done' : i === step ? 'on' : ''} />)}
        </span>
        <button type="button" className="tut-skip glass spring" data-testid="tut-skip" onClick={(e) => { e.stopPropagation(); finish(false); }}>{S.k === 'done' ? 'Закрыть' : 'Пропустить'}</button>
      </header>
      <div className="stage">
        <div className="tut-coach g-glass" key={S.k} data-testid={`tut-step-${S.k}`} aria-live="polite">
          <span className="tut-n">{step + 1}</span>
          <span className="tut-txt"><b>{S.t}</b><span>{S.p}</span></span>
          {S.k === 'goal' && <button type="button" className="tut-next spring" data-testid="tut-next" onClick={(e) => { e.stopPropagation(); haptic('tap'); setStep(1); }}>Дальше</button>}
        </div>
        <div className={`tut-board${S.k === 'goal' ? ' goal-hint' : ''}`}><Board s={info ? { ...ts, overlay: 'pause' } : ts} dispatch={dispatch} /></div>
        {S.k === 'done' ? (
          <div className="tut-end">
            <button type="button" className="big primary spring" data-testid="tut-play" onClick={() => finish(true)}>Играть с ботом</button>
            <button type="button" className="big glass spring" data-testid="tut-menu" onClick={() => finish(false)}>В меню</button>
          </div>
        ) : (
          <div className="bottom">
            <div className="pbar glass p0 active">
              <HeroAvatar id={heroes[0]} player={0} className="pb-av" />
              <span className="pb-txt"><b>{playerName(0, ts.profile.heroes)}</b><span>{ts.game.turn === 0 ? 'ваш ход' : 'соперник…'}</span></span>
              <button type="button" className={`wbtn p0${ts.wallMode ? ' on' : ''}${wallOn && !ts.wallMode ? ' tut-glow' : ''}`} data-testid="tut-wall"
                disabled={!wallOn || ts.game.turn !== 0} aria-pressed={ts.wallMode} aria-label={`Стены: ${ts.game.wallsLeft[0]}. Режим стены`}
                onClick={(e) => { e.stopPropagation(); haptic('tap'); dispatch({ t: 'toggleWall' }); }}>
                <i className="wi" aria-hidden /><b>×{ts.game.wallsLeft[0]}</b>
              </button>
            </div>
            <button type="button" className="play spring" data-testid="tut-confirm" aria-label="Подтвердить ход" disabled={!canPlay || info}
              onClick={(e) => { e.stopPropagation(); dispatch({ t: 'confirm' }); }}>
              <svg viewBox="0 0 24 24" aria-hidden><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
