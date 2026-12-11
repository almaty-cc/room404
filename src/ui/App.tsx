import { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { isLegal, legalActions, type Player } from '../engine';
import { chooseAction, type Difficulty } from '../bot';
import { Board } from './Board';
import { gameStarted, inputBlocked, loadInitial, persist, previewError, reducer, type Mode, type Msg, type UIState } from './state';
import { MainMenu, Gear } from './menu/MainMenu';
import { detectQuality, prefersReducedMotion } from './menu/quality';
import { initGlare } from './motion/glare';
import { haptic, setHaptics } from './motion/haptics';
import { closeToMenu, doorRect, revealGame, type Box } from './motion/transition';
import { HeroAvatar, HeroSprite } from './hero/HeroSprite';
import { asset, heroName, playerHeroes, preloadHeroes } from './hero/heroes';
import { MANIFEST } from './assets-manifest';
import { initAudio, setAudio } from './audio/sound';
import { AchToast } from './screens/Collections';
import { Tutorial } from './screens/Tutorial';
import { Splash } from './screens/Splash';
import './tokens.css';
import './styles.css';

const WALK_MS = 450;

function Toggle({ on, label, onClick, id }: { on: boolean; label: string; onClick: () => void; id: string }) {
  return (
    <button type="button" className="row" role="switch" aria-checked={on} onClick={onClick} data-testid={id}>
      <span>{label}</span><span className={`sw${on ? ' on' : ''}`}><i /></span>
    </button>
  );
}

function GameScreen({ s, dispatch, entering }: { s: UIState; dispatch: React.Dispatch<Msg>; entering: boolean }) {
  const { game } = s;
  const bot = s.mode === 'bot';
  const PH = playerHeroes(s.profile.heroes);
  const playerName = (p: Player) => heroName(PH[p]);
  const thinking = bot && game.turn === 1 && game.winner === null && s.overlay === null;
  const blocked = inputBlocked(s);
  const err = previewError(s);
  const canPlay = !blocked && ((s.wallMode && !!s.preview && err === null) || (!s.wallMode && !!s.selMove));

  let status = `Ход: ${playerName(game.turn)}`;
  if (thinking) status = 'Бот думает…';
  else if (s.wallMode && err) status = err === 'blocks-path' ? 'Нельзя перекрыть путь' : err === 'overlap' || err === 'cross' ? 'Здесь стена не встанет' : 'Нельзя';
  else if (s.wallMode) status = s.preview ? 'Тап в ту же точку — повернуть' : 'Выберите место для стены';

  const panel = (p: Player) => {
    const active = game.turn === p && game.winner === null;
    const mine = !(bot && p === 1);
    const can = active && mine && !blocked && game.wallsLeft[p] > 0;
    const sub = bot && p === 1 ? (thinking ? 'думает…' : 'бот') : active ? 'ходит' : 'ждёт';
    return (
      <div className={`pbar glass p${p}${active ? ' active' : ''}`}>
        <HeroAvatar id={PH[p]} player={p} className="pb-av" />
        <span className="pb-txt"><b>{playerName(p)}</b><span>{sub}</span></span>
        <span className="pb-score" data-testid={`score-${p}`} aria-label={`Побед: ${s.score[p]}`}>{s.score[p]}</span>
        <button type="button" className={`wbtn p${p}${s.wallMode && active ? ' on' : ''}`}
          disabled={!can && !(s.wallMode && active && mine)} aria-pressed={s.wallMode && active} data-testid={`wall-counter-${p}`}
          aria-label={`Стены ${playerName(p)}: ${game.wallsLeft[p]}. Режим стены`}
          onClick={(e) => { e.stopPropagation(); haptic('tap'); dispatch({ t: 'toggleWall' }); }}>
          <i className="wi" aria-hidden /><b>×{game.wallsLeft[p]}</b>
        </button>
      </div>
    );
  };

  return (
    <div className={`game${entering ? ' enter' : ''}`} onClick={() => { if (s.wallMode || s.selMove) dispatch({ t: 'cancel' }); }}>
      <header className="top">
        <button type="button" className="round glass spring" data-testid="btn-pause" aria-label="Пауза" onClick={(e) => { e.stopPropagation(); haptic('tap'); dispatch({ t: 'overlay', overlay: 'pause' }); }}>
          <span className="bars"><i /><i /></span>
        </button>
        <span className="mode"><img className="mode-logo" src={asset("logo.webp")} alt="" draggable={false} /><span className="mode-chip">{s.daily ? 'Испытание дня' : bot ? `Бот · ${({ easy: 'лёгкий', medium: 'средний', hard: 'сложный' } as const)[s.level]}` : 'Вдвоём'}</span></span>
        <button type="button" className="round glass spring" data-testid="btn-settings" aria-label="Настройки" onClick={(e) => { e.stopPropagation(); haptic('tap'); dispatch({ t: 'overlay', overlay: 'settings' }); }}>
          <Gear />
        </button>
      </header>
      <div className="stage">
        {panel(1)}
        <Board s={s} dispatch={dispatch} />
        <div key={err && s.wallMode ? `bad-${status}` : 'ok'} className={`status${err && s.wallMode ? ' bad' : ''} t${game.turn}`} data-testid="status" aria-live="polite">
          {err && s.wallMode
            ? <svg className="st-ico" viewBox="0 0 24 24" aria-hidden><circle cx="12" cy="12" r="10" fill="currentColor" /><path d="M12 7v6.2M12 16.8v.1" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" /></svg>
            : <i className="st-dot" aria-hidden />}
          <span className="st-t" key={status}>{status}</span>
        </div>
        <div className="bottom">
          {panel(0)}
          <button type="button" className="play spring" data-testid="btn-play" aria-label="Подтвердить ход" disabled={!canPlay}
            onClick={(e) => { e.stopPropagation(); dispatch({ t: 'confirm' }); }}>
            <svg viewBox="0 0 24 24" aria-hidden><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>
          </button>
        </div>
      </div>
    </div>
  );
}

const CONFETTI = ['#2546D8', '#E0262F', '#FF7A1A', '#FFC93C', '#22B573', '#FF8FB8', '#fff'];
function Confetti() {
  return (
    <div className="confetti" aria-hidden>
      {Array.from({ length: 34 }, (_, i) => {
        const x = (i * 37) % 100, d = (i * 53) % 900, r = (i * 71) % 360, w = 6 + (i % 3) * 3;
        return <i key={i} style={{ left: `${x}%`, background: CONFETTI[i % CONFETTI.length], animationDelay: `${d}ms`, width: w, height: w * (i % 2 ? 1.8 : 1), rotate: `${r}deg`, ['--dx' as string]: `${((i * 29) % 60) - 30}px` }} />;
      })}
    </div>
  );
}

function ResultScreen({ s, dispatch, toMenu }: { s: UIState; dispatch: React.Dispatch<Msg>; toMenu: () => void }) {
  const w = (s.game.winner ?? 0) as Player;
  const l = (1 - w) as Player;
  const lost = s.mode === 'bot' && w === 1;
  const PH = playerHeroes(s.profile.heroes);
  const title = s.daily ? (w === 0 ? 'Испытание дня пройдено!' : 'Испытание не пройдено') : s.mode === 'bot' ? (w === 0 ? 'Вы победили!' : 'Победил бот') : `Победа: ${heroName(PH[w])}`;
  return (
    <div className={`result${lost ? ' lost' : ''}`}>
      {!lost && <Confetti />}
      <img className="r-title" src={asset(lost ? 'title-gameover.webp' : 'title-victory.webp')} alt={lost ? 'Game over' : 'Victory'} draggable={false} />
      <div className="r-stage">
        <span className={`r-hero loser p${l}`}><HeroSprite id={PH[l]} pose="lose" /></span>
        <span className={`r-hero winner p${w}`}><i className="r-glow" aria-hidden /><HeroSprite id={PH[w]} pose="win" /></span>
      </div>
      <div className="r-card glass" data-testid="result">
        <h2>{title}</h2>
        <div className="r-score">
          <span className="r-side"><HeroAvatar id={PH[0]} player={0} /><span>{heroName(PH[0])}</span></span>
          <b className="c0">{s.score[0]}</b><i>:</i><b className="c1">{s.score[1]}</b>
          <span className="r-side r"><span>{heroName(PH[1])}</span><HeroAvatar id={PH[1]} player={1} /></span>
        </div>
      </div>
      <div className="r-btns">
        <button type="button" className="big primary spring" data-testid="result-again" onClick={() => { haptic('tap'); dispatch({ t: 'restart' }); }}>Ещё раз</button>
        <button type="button" className="big glass spring" data-testid="result-menu" onClick={() => { haptic('tap'); toMenu(); }}>Меню</button>
      </div>
    </div>
  );
}

export function App() {
  const [s, dispatch] = useReducer(reducer, undefined, loadInitial);
  // Заставка при запуске. В автотестах (navigator.webdriver) пропускается, если нет ?splash.
  const [splash, setSplash] = useState(() => !navigator.webdriver || new URLSearchParams(location.search).has('splash'));
  const [leaving, setLeaving] = useState(false);
  const [entering, setEntering] = useState(false);
  const timers = useRef<number[]>([]);
  const door = useRef<Box | null>(null);
  const scr = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('lite', detectQuality() === 'lite');
    const t = timers.current;
    const off = initGlare();
    preloadHeroes();
    const audioOff = initAudio();
    return () => { t.forEach(clearTimeout); off(); audioOff(); };
  }, []);

  // Переход меню → игра ≤ 900 мс: 0–200 меню уходит, с 200 игра раскрывается проёмом от сцены героев
  // (motion/transition.ts), меню снимается на 720, .enter — на 860. Ввод на поле доступен сразу.
  const enterGame = (msg: Msg) => {
    if (leaving) return;
    const reduced = prefersReducedMotion();
    door.current = doorRect();
    setLeaving(true);
    const go = () => { dispatch(msg); setEntering(true); };
    if (reduced) go(); else timers.current.push(window.setTimeout(go, 200));
  };
  useLayoutEffect(() => {
    if (!entering) return;
    const reduced = prefersReducedMotion();
    if (scr.current) revealGame(scr.current, door.current, reduced);
    timers.current.push(window.setTimeout(() => setLeaving(false), reduced ? 200 : 520));
    timers.current.push(window.setTimeout(() => setEntering(false), reduced ? 200 : 660));
  }, [entering]);
  const startFromMenu = (mode: Mode, level?: Difficulty, daily?: string) => enterGame({ t: 'start', mode, level, daily });
  const toMenu = () => { closeToMenu(scr.current); dispatch({ t: 'goto', screen: 'menu' }); };
  /** Выход из партии: если она начата — сначала подтверждение (партия сохранится для «Продолжить»). */
  const askMenu = () => { if (gameStarted(s)) dispatch({ t: 'overlay', overlay: 'exit' }); else toMenu(); };

  useEffect(() => { persist(s); }, [s.score, s.settings, s.profile, s.game, s.screen, s.resume]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setHaptics(s.settings.vibro); }, [s.settings.vibro]);
  useEffect(() => { setAudio(s.settings.sound, s.settings.music); }, [s.settings.sound, s.settings.music]);

  // Тост нового достижения: вибрация + звук, 2.8 с, затем следующий в очереди
  const toast = s.toasts[0];
  useEffect(() => {
    if (!toast) return;
    haptic('badge');
    const t = setTimeout(() => dispatch({ t: 'toastDone' }), 2800);
    return () => clearTimeout(t);
  }, [toast, s.toasts.length]);

  // Тактильный отклик на события партии (ход, стена, победа, ошибка превью)
  const prev = useRef(s.game);
  useEffect(() => {
    const a = prev.current, b = s.game;
    prev.current = b;
    if (a === b || s.screen !== 'game') return;
    if (b.winner !== null && a.winner === null) haptic('win');
    else if (b.walls.length > a.walls.length) haptic('wall');
    else if (b.turn !== a.turn) haptic('move');
  }, [s.game, s.screen]);
  const err = previewError(s);
  useEffect(() => { if (err && s.wallMode) haptic('error'); }, [err, s.preview, s.wallMode]);

  // Ход бота
  useEffect(() => {
    if (s.screen !== 'game' || s.mode !== 'bot' || s.game.turn !== 1 || s.game.winner !== null || s.overlay) return;
    let cancelled = false;
    const g = s.game;
    const t = setTimeout(async () => {
      let a;
      try { a = await chooseAction(g, s.level); } catch { /* fallback */ }
      if (cancelled) return;
      if (!a || !isLegal(g, a)) a = legalActions(g)[0];
      dispatch({ t: 'botMove', action: a });
    }, 300);
    return () => { cancelled = true; clearTimeout(t); };
  }, [s.screen, s.mode, s.level, s.game, s.overlay]);

  // Конец анимации шага (полоса кадров фишки ~0.45 с)
  useEffect(() => {
    if (s.walking === null) return;
    const t = setTimeout(() => dispatch({ t: 'walkEnd' }), WALK_MS);
    return () => clearTimeout(t);
  }, [s.walking, s.game]);

  // Победа → экран результата
  useEffect(() => {
    if (s.screen !== 'game' || s.game.winner === null) return;
    const t = setTimeout(() => dispatch({ t: 'goto', screen: 'result' }), 700);
    return () => clearTimeout(t);
  }, [s.screen, s.game.winner]);

  let body;
  if (s.screen === 'menu' || s.screen === 'difficulty') body = null;
  else if (s.screen === 'result') body = <ResultScreen s={s} dispatch={dispatch} toMenu={toMenu} />;
  else if (s.screen === 'tutorial') body = <Tutorial base={s} onDone={(play) => {
    dispatch({ t: 'tutorialDone' });
    if (play) dispatch({ t: 'start', mode: 'bot', level: 'easy' }); else toMenu();
  }} />;
  else body = <GameScreen s={s} dispatch={dispatch} entering={entering} />;

  return (
    <div className="app">
      {splash && <Splash onDone={() => setSplash(false)} />}
      {!splash && (s.screen === 'menu' || s.screen === 'difficulty' || leaving) && (
        <div className="scr scr-menu"><MainMenu s={s} dispatch={dispatch} leaving={leaving} onStart={startFromMenu} onResume={() => enterGame({ t: 'resume' })} onTutorial={() => dispatch({ t: 'goto', screen: 'tutorial' })} /></div>
      )}
      {body && (
        <div className={`scr scr-top ${s.screen === 'result' ? 'is-result' : s.screen === 'tutorial' ? 'is-game is-tut' : 'is-game'}`} ref={scr}>
          <div className="bg" aria-hidden style={s.screen === 'game' || s.screen === 'tutorial' ? { backgroundImage: `url(${MANIFEST.rooms[s.profile.room]})` } : undefined} />
          {body}
        </div>
      )}
      {s.screen === 'game' && s.overlay === 'pause' && (
        <div className="modal" data-testid="pause-modal" role="dialog" aria-label="Пауза">
          <div className="sheet glass">
            <h2>Пауза</h2>
            <button type="button" className="big primary spring" data-testid="pause-resume" onClick={() => dispatch({ t: 'overlay', overlay: null })}>Продолжить</button>
            <button type="button" className="big soft spring" data-testid="pause-restart" onClick={() => dispatch({ t: 'restart' })}>Начать заново</button>
            <button type="button" className="big soft spring" data-testid="pause-menu" onClick={askMenu}>Главное меню</button>
          </div>
        </div>
      )}
      {s.screen === 'game' && s.overlay === 'exit' && (
        <div className="modal" data-testid="exit-modal" role="alertdialog" aria-label="Выйти в меню?">
          <div className="sheet glass">
            <h2>Выйти в меню?</h2>
            <p className="sheet-p">Партия сохранится — её можно продолжить из главного меню.</p>
            <button type="button" className="big primary spring" data-testid="exit-yes" onClick={() => { haptic('tap'); toMenu(); }}>Выйти</button>
            <button type="button" className="big soft spring" data-testid="exit-no" onClick={() => { haptic('tap'); dispatch({ t: 'overlay', overlay: 'pause' }); }}>Остаться</button>
          </div>
        </div>
      )}
      {s.screen !== 'result' && s.overlay === 'settings' && (
        <div className="modal" data-testid="settings-modal" role="dialog" aria-label="Настройки">
          <div className="sheet glass">
            <h2>Настройки</h2>
            <div className="rows">
              <Toggle id="set-hints" on={s.settings.hints} label="Подсказки ходов" onClick={() => dispatch({ t: 'setting', key: 'hints' })} />
              <Toggle id="set-confirm" on={s.settings.confirm} label="Подтверждать ход" onClick={() => dispatch({ t: 'setting', key: 'confirm' })} />
              <Toggle id="set-sound" on={s.settings.sound} label="Звуки" onClick={() => dispatch({ t: 'setting', key: 'sound' })} />
              <Toggle id="set-music" on={s.settings.music} label="Музыка" onClick={() => dispatch({ t: 'setting', key: 'music' })} />
              <Toggle id="set-vibro" on={s.settings.vibro} label="Вибрация" onClick={() => { dispatch({ t: 'setting', key: 'vibro' }); if (!s.settings.vibro) { setHaptics(true); haptic('tap'); } }} />
            </div>
            <button type="button" className="big soft spring" data-testid="set-reset" onClick={() => dispatch({ t: 'resetScore' })}>Сбросить счёт · {s.score[0]}:{s.score[1]}</button>
            <button type="button" className="big primary spring" data-testid="set-close" onClick={() => dispatch({ t: 'overlay', overlay: null })}>Готово</button>
          </div>
        </div>
      )}
      {toast && <AchToast key={toast} id={toast} />}
    </div>
  );
}
