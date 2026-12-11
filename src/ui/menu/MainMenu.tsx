import { useCallback, useEffect, useRef, useState } from 'react';
import type { Difficulty } from '../../bot';
import type { Mode, Msg, UIState } from '../state';
import { HeroAvatar, HeroSprite, type HeroPose } from '../hero/HeroSprite';
import { asset, heroName, playerHeroes, type HeroId } from '../hero/heroes';
import { AchievementsSheet, CharactersSheet, RoomsSheet } from '../screens/Collections';
import { DAILY_LEVEL, todayKey } from '../progress/daily';
import { plies } from '../state';
import { MANIFEST } from '../assets-manifest';
import { haptic } from '../motion/haptics';
import { prefersReducedMotion } from './quality';
import './menu.css';

const LEVELS: [Difficulty, string, string][] = [['easy', 'Лёгкий', 'Для разминки'], ['medium', 'Средний', 'Честная партия'], ['hard', 'Сложный', 'Думает наперёд']];
type Soon = 'chars' | 'rooms' | 'ach' | 'howto';
const LEVEL_NAME: Record<Difficulty, string> = { easy: 'лёгкий', medium: 'средний', hard: 'сложный' };
const TILES: [Soon, string, string][] = [
  ['chars', 'Персонажи', MANIFEST.menu.characters], ['rooms', 'Комнаты', MANIFEST.menu.rooms],
  ['ach', 'Достижения', MANIFEST.menu.achievements], ['howto', 'Как играть', MANIFEST.menu['how-to-play']],
];

export function Gear() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3.2" />
      <path d="M10.3 3h3.4l.5 2.4 1.8.8 2.1-1.3 2.4 2.4-1.3 2.1.8 1.8 2.4.5v3.4l-2.4.5-.8 1.8 1.3 2.1-2.4 2.4-2.1-1.3-1.8.8-.5 2.4h-3.4l-.5-2.4-1.8-.8-2.1 1.3-2.4-2.4 1.3-2.1-.8-1.8L2 13.7v-3.4l2.4-.5.8-1.8-1.3-2.1 2.4-2.4 2.1 1.3 1.8-.8z" />
    </svg>
  );
}
const Chevron = () => <svg className="m-chev" viewBox="0 0 24 24" aria-hidden><path d="M9 5.5l6.5 6.5L9 18.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>;

/** Шит: выезд с лёгкой пружиной, фон-затемнение с blur; закрытие — уезжает вниз (220 мс), затем onClose. */
export function Sheet({ title, id, onClose, children, closeId = 'sheet-close', className = '' }: { title: string; id: string; onClose: () => void; children: React.ReactNode | ((close: () => void) => React.ReactNode); closeId?: string; className?: string }) {
  const [closing, setClosing] = useState(false);
  const t = useRef(0);
  const close = useCallback(() => {
    if (prefersReducedMotion()) { onClose(); return; }
    setClosing(true);
    clearTimeout(t.current);
    t.current = window.setTimeout(onClose, 220);
  }, [onClose]);
  useEffect(() => () => clearTimeout(t.current), []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [close]);
  return (
    <div className={`m-sheet-wrap${closing ? ' closing' : ''}`} onClick={close}>
      <div className={`m-sheet g-glass ${className}`} role="dialog" aria-label={title} data-testid={id} onClick={(e) => e.stopPropagation()}>
        <i className="m-grab" aria-hidden />
        <div className="m-sheet-head">
          <h2>{title}</h2>
          <button type="button" className="m-x spring" aria-label="Закрыть" data-testid={closeId} onClick={close}>
            <svg viewBox="0 0 24 24" aria-hidden><path d="M7 7l10 10M17 7L7 17" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
          </button>
        </div>
        {typeof children === 'function' ? children(close) : children}
      </div>
    </div>
  );
}

/** Герой на сцене меню: входит шагом (полоса walk), затем стоит; тап — короткая победная реакция. */
function StageHero({ id, side }: { id: HeroId; side: 'l' | 'r' }) {
  const reduced = prefersReducedMotion();
  const [pose, setPose] = useState<HeroPose>(reduced ? 'idle' : 'walk');
  const t = useRef(0);
  useEffect(() => {
    if (reduced) return;
    const w = window.setTimeout(() => setPose('idle'), 1500);
    return () => { clearTimeout(w); clearTimeout(t.current); };
  }, [reduced]);
  const react = () => {
    if (pose === 'walk') return;
    haptic('tap');
    setPose('win');
    clearTimeout(t.current);
    t.current = window.setTimeout(() => setPose('idle'), 1300);
  };
  return (
    <button type="button" className={`m-hero ${side} ${pose}`} aria-label={heroName(id)} tabIndex={-1} onClick={react}>
      <i className="m-shadow" aria-hidden />
      <HeroSprite id={id} pose={pose} view="front" flip={side === 'r' && pose === 'walk'} />
    </button>
  );
}

interface Props {
  s: UIState;
  dispatch: (m: Msg) => void;
  leaving: boolean;
  onStart: (mode: Mode, level?: Difficulty, daily?: string) => void;
  onResume: () => void;
  onTutorial: () => void;
}

export function MainMenu({ s, dispatch, leaving, onStart, onResume, onTutorial }: Props) {
  const PH = playerHeroes(s.profile.heroes);
  const today = todayKey();
  const dailyDone = s.profile.daily.includes(today);
  const r = s.resume;
  const [modeOpen, setModeOpen] = useState(false);
  const [soon, setSoon] = useState<Soon | null>(null);
  const diff = s.screen === 'difficulty';
  const closeMode = () => setModeOpen(false);
  // Меню остаётся смонтированным, пока уходит (leaving). Если игрок вернулся в меню
  // до конца анимации, сбрасываем открытые листы, иначе лист режима перекрывает «Играть».
  const wasLeaving = useRef(leaving);
  useEffect(() => {
    if (wasLeaving.current && !leaving) { setModeOpen(false); setSoon(null); }
    wasLeaving.current = leaving;
  }, [leaving]);

  return (
    <div className={`m-root${leaving ? ' leaving' : ''}`} data-testid="main-menu">
      <i className="m-bg" aria-hidden />
      <i className="m-light" aria-hidden />
      <div className="m-ui">
        <button type="button" className="m-gear g-glass spring c1" aria-label="Настройки" data-testid="menu-settings"
          onClick={() => { haptic('tap'); dispatch({ t: 'overlay', overlay: 'settings' }); }}><Gear /></button>
        <h1 className="m-logo" aria-label="ROOM 404"><img src={asset('logo.webp')} alt="" draggable={false} /></h1>
        <div className="m-stage" data-door>
          <StageHero key={`l-${PH[0]}`} id={PH[0]} side="l" />
          <StageHero key={`r-${PH[1]}`} id={PH[1]} side="r" />
          {r && !leaving && (
            <button type="button" className="m-continue g-glass spring" data-testid="menu-continue" onClick={() => { haptic('tap'); onResume(); }}>
              <i className="m-continue-dot" aria-hidden />
              <span><b>Продолжить</b><small>{r.daily ? 'Испытание дня' : r.mode === 'pvp' ? 'Вдвоём' : `Бот · ${LEVEL_NAME[r.level]}`} · ход {plies(r) + 1}</small></span>
              <svg viewBox="0 0 24 24" aria-hidden><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" /></svg>
            </button>
          )}
        </div>
        <button type="button" className="m-play spring" data-testid="menu-play" onClick={() => { haptic('tap'); setModeOpen(true); }}>
          <span>Играть</span>
          <i className="m-play-go" aria-hidden><svg viewBox="0 0 24 24"><path d="M5 12h13M13 6.5l5.5 5.5-5.5 5.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg></i>
        </button>
        <div className="m-tiles">
          {TILES.map(([k, label, img], i) => (
            <button key={k} type="button" className={`m-tile g-glass spring c${4 + i}`} data-testid={`menu-${k}`} onClick={() => { haptic('tap'); if (k === 'howto') onTutorial(); else setSoon(k); }}>
              {k === 'ach' && <span className="m-tile-n" aria-hidden>{Object.keys(s.profile.ach).length}</span>}
              {k === 'howto' && !s.profile.tutorialDone && <i className="m-tile-new" aria-hidden />}
              <span className="m-tile-t">{label}</span>
              <img className="m-tile-ico" src={img} alt="" draggable={false} />
            </button>
          ))}
        </div>
      </div>

      {modeOpen && !diff && (
        <Sheet title="Режим игры" id="mode-sheet" onClose={closeMode}>
          <button type="button" className="m-mode spring" data-testid="menu-pvp" onClick={() => { haptic('tap'); onStart('pvp'); }}>
            <span className="m-mode-av duo"><HeroAvatar id={PH[0]} player={0} /><HeroAvatar id={PH[1]} player={1} /></span>
            <span className="m-mode-txt"><span className="m-mode-t">Вдвоём</span><span className="m-mode-s">{heroName(PH[0])} и {heroName(PH[1])} на одном телефоне</span></span>
            <Chevron />
          </button>
          <button type="button" className="m-mode spring" data-testid="menu-bot" onClick={() => { haptic('tap'); dispatch({ t: 'goto', screen: 'difficulty' }); }}>
            <span className="m-mode-av"><HeroAvatar id={PH[1]} player={1} /></span>
            <span className="m-mode-txt"><span className="m-mode-t">Против бота</span><span className="m-mode-s">Три уровня сложности</span></span>
            <Chevron />
          </button>
          <button type="button" className={`m-mode daily${dailyDone ? ' done' : ''} spring`} data-testid="menu-daily" onClick={() => { haptic('tap'); onStart('bot', DAILY_LEVEL, today); }}>
            <span className="m-daily-ico" aria-hidden><b>{Number(today.slice(8))}</b><small>{['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'][Number(today.slice(5, 7)) - 1]}</small></span>
            <span className="m-mode-txt"><span className="m-mode-t">Испытание дня</span><span className="m-mode-s">{dailyDone ? 'Пройдено сегодня — можно ещё раз' : 'Стены уже стоят · бот средний'}</span></span>
            {dailyDone ? <i className="m-daily-ok" aria-label="Пройдено"><svg viewBox="0 0 24 24"><path d="M6 12.5l4 4 8-9" fill="none" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" /></svg></i> : <Chevron />}
          </button>
          <div className="m-score" data-testid="menu-score" aria-label={`Счёт ${s.score[0]}:${s.score[1]}`}>
            <span>Общий счёт</span><b className="c-p0">{s.score[0]}</b><i>:</i><b className="c-p1">{s.score[1]}</b>
          </div>
        </Sheet>
      )}
      {diff && (
        <Sheet title="Сложность" id="difficulty-sheet" closeId="menu-back" onClose={() => { setModeOpen(true); dispatch({ t: 'goto', screen: 'menu' }); }}>
          {LEVELS.map(([l, n, sub], i) => (
            <button key={l} type="button" className="m-mode lvl spring" data-testid={`level-${l}`} onClick={() => { haptic('tap'); onStart('bot', l); }}>
              <span className="m-lvl" aria-hidden>{[0, 1, 2].map((k) => <i key={k} className={k <= i ? 'on' : ''} />)}</span>
              <span className="m-mode-txt"><span className="m-mode-t">{n}</span><span className="m-mode-s">{sub}</span></span>
              <Chevron />
            </button>
          ))}
        </Sheet>
      )}
      {soon === 'chars' && <CharactersSheet profile={s.profile} dispatch={dispatch} onClose={() => setSoon(null)} />}
      {soon === 'rooms' && <RoomsSheet profile={s.profile} dispatch={dispatch} onClose={() => setSoon(null)} />}
      {soon === 'ach' && <AchievementsSheet profile={s.profile} onClose={() => setSoon(null)} />}
    </div>
  );
}
