// Разделы меню: «Персонажи», «Комнаты», «Достижения» (значки + статистика). Шиты в стиле меню.
import { useState } from 'react';
import type { Player } from '../../engine';
import type { Msg } from '../state';
import { Sheet } from '../menu/MainMenu';
import { HeroAvatar, HeroSprite } from '../hero/HeroSprite';
import { heroName, isHeroId, PLAYER_COLOR_NAME } from '../hero/heroes';
import { MANIFEST } from '../assets-manifest';
import { haptic } from '../motion/haptics';
import {
  ACHIEVEMENTS, achDone, badgeSrc, heroStatus, MODE_KEYS, ROOMS, ROSTER, roomUnlocked,
  type ModeKey, type Profile,
} from '../progress/progress';
import './screens.css';

type Dispatch = (m: Msg) => void;

export function Lock() {
  return <svg className="x-lock" viewBox="0 0 24 24" aria-hidden><rect x="5" y="10.5" width="14" height="10" rx="3" fill="currentColor" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" fill="none" stroke="currentColor" strokeWidth="2.2" /></svg>;
}
function Bar({ v, max }: { v: number; max: number }) {
  return <span className="x-bar" role="progressbar" aria-valuemin={0} aria-valuemax={max} aria-valuenow={v}><i style={{ width: `${Math.round((v / max) * 100)}%` }} /></span>;
}
/** Силуэт неоткрытого героя (арт пришлёт пользователь). */
function Silhouette() {
  return (
    <svg className="c-sil" viewBox="0 0 100 160" aria-hidden>
      <defs><linearGradient id="silg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#6E5D54" /><stop offset="1" stopColor="#3A2B24" /></linearGradient></defs>
      <circle cx="50" cy="38" r="24" fill="url(#silg)" />
      <path d="M18 150c0-44 12-74 32-74s32 30 32 74z" fill="url(#silg)" />
      <text x="50" y="47" textAnchor="middle" fontSize="26" fontWeight="800" fill="rgba(255,255,255,.55)" fontFamily="Onest, sans-serif">?</text>
    </svg>
  );
}

/* ================= Персонажи ================= */
export function CharactersSheet({ profile, dispatch, onClose }: { profile: Profile; dispatch: Dispatch; onClose: () => void }) {
  const [slot, setSlot] = useState<Player>(0);
  return (
    <Sheet title="Персонажи" id="chars-sheet" onClose={onClose} className="tall">
      <div className="c-slots" role="tablist" aria-label="Игрок">
        {([0, 1] as Player[]).map((p) => {
          const id = profile.heroes[p];
          return (
            <button key={p} type="button" role="tab" aria-selected={slot === p} className={`c-slot p${p}${slot === p ? ' on' : ''} spring`} data-testid={`chars-slot-${p}`}
              onClick={() => { haptic('tap'); setSlot(p); }}>
              {isHeroId(id) && <HeroAvatar id={id} player={p} />}
              <span><small>{PLAYER_COLOR_NAME[p]}</small><b>{heroName(id)}</b></span>
            </button>
          );
        })}
      </div>
      <div className="x-scroll">
        <div className="c-grid">
          {ROSTER.map((h, i) => {
            const st = heroStatus(profile, h.id);
            const owner = profile.heroes.indexOf(h.id);
            const [v, max] = h.need(profile);
            const ready = st === 'ready' && isHeroId(h.id);
            return (
              <button key={h.id} type="button" className={`c-card ${st}${owner >= 0 ? ` own p${owner}` : ''} spring`} style={{ ['--i' as string]: i }}
                data-testid={`hero-card-${h.id}`} aria-disabled={!ready} aria-label={`${ready ? h.name : 'Закрыто'}${owner >= 0 ? `, ${PLAYER_COLOR_NAME[owner]}` : ''}`}
                onClick={() => { if (!ready) { haptic('error'); return; } haptic('tap'); dispatch({ t: 'pickHero', player: slot, id: h.id }); }}>
                <span className="c-art">{ready && isHeroId(h.id) ? <HeroSprite id={h.id} pose={owner >= 0 ? 'win' : 'idle'} /> : <Silhouette />}</span>
                {owner >= 0 && <span className={`c-own p${owner}`}>{PLAYER_COLOR_NAME[owner]}</span>}
                <span className="c-name">{st === 'locked' ? <><Lock />{h.name}</> : h.name}</span>
                {st === 'locked' && <span className="c-need">{h.hint}<Bar v={v} max={max} /></span>}
                {st === 'soon' && <span className="c-need">Открыт · арт скоро</span>}
              </button>
            );
          })}
        </div>
        <p className="x-note">Цвет фишки закреплён за игроком: синий ходит первым. Новые герои открываются за победы над ботом.</p>
      </div>
    </Sheet>
  );
}

/* ================= Комнаты ================= */
export function RoomsSheet({ profile, dispatch, onClose }: { profile: Profile; dispatch: Dispatch; onClose: () => void }) {
  return (
    <Sheet title="Комнаты" id="rooms-sheet" onClose={onClose} className="tall">
      <div className="x-scroll">
        <div className="r-list">
          {ROOMS.map((r, i) => {
            const open = roomUnlocked(profile, r.id);
            const sel = profile.room === r.id;
            const [v, max] = r.need(profile);
            return (
              <button key={r.id} type="button" className={`r-room ${r.id}${open ? '' : ' locked'}${sel ? ' sel' : ''} spring`} style={{ ['--i' as string]: i }}
                data-testid={`room-${r.id}`} aria-pressed={sel} aria-disabled={!open}
                onClick={() => { if (!open) { haptic('error'); return; } haptic('tap'); dispatch({ t: 'pickRoom', id: r.id }); }}>
                <span className="r-thumb" style={{ backgroundImage: `url(${MANIFEST.rooms[r.id]})` }} aria-hidden><i className="r-mini" /></span>
                <span className="r-txt">
                  <b>{open ? r.name : <><Lock />{r.name}</>}</b>
                  {open ? <span>{sel ? 'Выбрана для партии' : 'Нажмите, чтобы выбрать'}</span> : <span>{r.hint} · {v}/{max}<Bar v={v} max={max} /></span>}
                </span>
                {sel && <i className="r-check" aria-hidden><svg viewBox="0 0 24 24"><path d="M6 12.5l4 4 8-9" fill="none" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" /></svg></i>}
              </button>
            );
          })}
        </div>
        <p className="x-note">Комната — фон партии. Правила везде одинаковые.</p>
      </div>
    </Sheet>
  );
}

/* ================= Достижения и статистика ================= */
const MODE_LABEL: Record<ModeKey, string> = { pvp: 'Вдвоём', easy: 'Лёгкий', medium: 'Средний', hard: 'Сложный' };

export function AchievementsSheet({ profile, onClose }: { profile: Profile; onClose: () => void }) {
  const [tab, setTab] = useState<'badges' | 'stats'>('badges');
  const [pick, setPick] = useState<string>(ACHIEVEMENTS[0]!.id);
  const [mode, setMode] = useState<ModeKey>('medium');
  const got = ACHIEVEMENTS.filter((a) => achDone(profile, a.id)).length;
  const cur = ACHIEVEMENTS.find((a) => a.id === pick)!;
  const [cv, cmax] = cur.progress(profile);
  const st = profile.stats[mode];
  const pvp = mode === 'pvp';
  const rate = st.games ? Math.round((st.wins / st.games) * 100) : 0;
  return (
    <Sheet title="Достижения" id="ach-sheet" onClose={onClose} className="tall">
      <div className="x-seg" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'badges'} className={tab === 'badges' ? 'on' : ''} data-testid="ach-tab-badges" onClick={() => { haptic('tap'); setTab('badges'); }}>Значки · {got}/{ACHIEVEMENTS.length}</button>
        <button type="button" role="tab" aria-selected={tab === 'stats'} className={tab === 'stats' ? 'on' : ''} data-testid="ach-tab-stats" onClick={() => { haptic('tap'); setTab('stats'); }}>Статистика</button>
        <i className={`x-seg-thumb${tab === 'stats' ? ' r' : ''}`} aria-hidden />
      </div>
      {tab === 'badges' ? (
        <div className="x-scroll" key="b">
          <div className={`a-detail${achDone(profile, cur.id) ? ' done' : ''}`} data-testid="ach-detail" key={cur.id}>
            <img src={badgeSrc(cur.id)} alt="" draggable={false} />
            <span><b>{cur.title}</b><span>{cur.desc}</span>
              {achDone(profile, cur.id) ? <em>Получено {new Date(profile.ach[cur.id]!).toLocaleDateString('ru-RU')}</em> : <span className="a-prog">{cv}/{cmax}<Bar v={cv} max={cmax} /></span>}
            </span>
          </div>
          <div className="a-grid">
            {ACHIEVEMENTS.map((a, i) => {
              const done = achDone(profile, a.id);
              return (
                <button key={a.id} type="button" className={`a-badge${done ? ' done' : ''}${pick === a.id ? ' sel' : ''} spring`} style={{ ['--i' as string]: i }}
                  data-testid={`badge-${a.id}`} aria-label={`${a.title}${done ? ', получено' : ''}`} onClick={() => { haptic('tap'); setPick(a.id); }}>
                  <img src={badgeSrc(a.id)} alt="" draggable={false} />
                  <span>{a.title}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="x-scroll" key="s">
          <div className="s-modes" role="tablist">
            {MODE_KEYS.map((k) => (
              <button key={k} type="button" role="tab" aria-selected={mode === k} className={`s-chip${mode === k ? ' on' : ''} spring`} data-testid={`stats-mode-${k}`} onClick={() => { haptic('tap'); setMode(k); }}>{MODE_LABEL[k]}</button>
            ))}
          </div>
          <div className="s-grid" data-testid="stats-grid" key={mode}>
            <div className="s-tile big"><small>Партии</small><b data-testid="stat-games">{st.games}</b></div>
            <div className="s-tile"><small>{pvp ? 'Победы синих' : 'Победы'}</small><b className="c-p0" data-testid="stat-wins">{st.wins}</b></div>
            <div className="s-tile"><small>{pvp ? 'Победы красных' : 'Поражения'}</small><b className="c-p1" data-testid="stat-losses">{st.losses}</b></div>
            {!pvp && <div className="s-tile"><small>Процент побед</small><b>{rate}%</b></div>}
            <div className="s-tile"><small>{pvp ? 'Серия стороны' : 'Серия'}</small><b>{st.streak}</b></div>
            <div className="s-tile"><small>Лучшая серия</small><b>{st.best}</b></div>
            <div className="s-tile"><small>Быстрая победа</small><b>{st.fastest ? `${st.fastest} ход.` : '—'}</b></div>
          </div>
          <div className="s-row"><span>Испытаний дня пройдено</span><b data-testid="stat-daily">{profile.daily.length}</b></div>
          <div className="s-row"><span>Стен поставлено</span><b>{profile.counters.walls}</b></div>
          <div className="s-row"><span>Прыжков через соперника</span><b>{profile.counters.jumps}</b></div>
        </div>
      )}
    </Sheet>
  );
}

/** Тост нового достижения: стеклянная пилюля сверху, не перехватывает касания. */
export function AchToast({ id }: { id: string }) {
  const a = ACHIEVEMENTS.find((x) => x.id === id);
  if (!a) return null;
  return (
    <div className="a-toast g-glass" role="status" aria-live="polite" data-testid="toast" key={id}>
      <img src={badgeSrc(id)} alt="" draggable={false} />
      <span><small>Новое достижение</small><b>{a.title}</b></span>
    </div>
  );
}
