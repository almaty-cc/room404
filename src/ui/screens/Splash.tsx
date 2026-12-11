import { useEffect, useRef, useState } from 'react';
import { asset } from '../hero/heroes';
import { haptic } from '../motion/haptics';
import './splash.css';

const AUTO_MS = 4500; // без тапа меню откроется само
const OUT_MS = 520;

/** Заставка при запуске: статичная картинка пользователя, тап → главное меню. */
export function Splash({ onDone }: { onDone: () => void }) {
  const [ready, setReady] = useState(false);
  const [out, setOut] = useState(false);
  const done = useRef(false);
  const close = (tap: boolean) => {
    if (done.current) return;
    done.current = true;
    if (tap) haptic('tap');
    setOut(true);
    setTimeout(onDone, OUT_MS);
  };
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => close(false), AUTO_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);
  const src = asset('splash.webp');
  return (
    <div className={`splash${ready ? ' in' : ''}${out ? ' out' : ''}`} data-testid="splash" role="button" tabIndex={0} aria-label="ROOM 404 — нажмите, чтобы начать"
      onClick={() => close(true)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') close(true); }}>
      <div className="sp-fill" aria-hidden style={{ backgroundImage: `url(${src})` }} />
      <img className="sp-img" src={src} alt="" draggable={false} onLoad={() => setReady(true)} onError={() => { setReady(true); close(false); }} />
      <span className="sp-tap glass">Нажмите, чтобы начать</span>
    </div>
  );
}
