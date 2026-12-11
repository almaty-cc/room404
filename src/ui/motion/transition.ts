// Переходы экранов (ART-DIRECTION §6): «дверь 404 раскрывает поле» и обратное закрытие в дверь.
// Только clip-path/transform/opacity через WAAPI; fill 'backwards' — после конца анимации стили не залипают.
import { prefersReducedMotion } from '../menu/quality';

export const EASE = 'cubic-bezier(.2,.75,.1,1)';
export interface Box { left: number; top: number; width: number; height: number }

/** Прямоугольник двери 404 в сцене меню; если сцены/двери нет — проём по центру экрана. */
export function doorRect(): Box {
  const d = document.querySelector('.m-root [data-door], .m-root .fb-door');
  const r = d?.getBoundingClientRect();
  if (r && r.width > 8 && r.height > 8) return { left: r.left, top: r.top, width: r.width, height: r.height };
  const w = innerWidth, h = innerHeight;
  return { left: w * 0.36, top: h * 0.34, width: w * 0.28, height: h * 0.2 };
}

/** clip-path проёма-арки в координатах host; k — доля пути от двери (0) к полному экрану (1), арка держится до конца. */
function archClip(b: Box, host: HTMLElement, k = 0): string {
  const h = host.getBoundingClientRect();
  const L = (v: number) => v * (1 - k);
  const t = L(b.top - h.top), l = L(b.left - h.left);
  const r = L(h.width - (b.left - h.left) - b.width), bt = L(h.height - (b.top - h.top) - b.height);
  const w = h.width - l - r;
  const a = Math.min(w / 2, (h.height - t - bt) / 2) * (1 - k * k);
  const lo = 10 + 12 * k;
  return `inset(${t}px ${r}px ${bt}px ${l}px round ${a}px ${a}px ${lo}px ${lo}px)`;
}
const FULL = 'inset(0px 0px 0px 0px round 0px 0px 0px 0px)';

const run = (el: Element, k: Keyframe[], o: KeyframeAnimationOptions) => {
  try { return el.animate(k, { easing: EASE, fill: 'backwards', ...o }); } catch { return null; }
};

/** Раскрыть игровой экран из двери. Тайминги — от монтирования игры (меню уже ушло на 200 мс). */
export function revealGame(host: HTMLElement, from: Box | null, reduced = prefersReducedMotion()) {
  if (reduced) { run(host, [{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'linear' }); return; }
  const d = from ?? doorRect();
  run(host, [{ clipPath: archClip(d, host) }, { clipPath: archClip(d, host, 0.3), offset: 0.5 }, { clipPath: archClip(d, host, 0.7), offset: 0.85 }, { clipPath: FULL }], { duration: 520 });
  const stage = host.querySelector('.stage');
  if (stage) run(stage, [{ scale: '.94' }, { scale: '1' }], { duration: 560 });
  host.querySelectorAll('.board .tile').forEach((t, i) => {
    const c = i % 9, r = Math.floor(i / 9);
    run(t, [{ opacity: 0, transform: 'scale(.9)' }, { opacity: 1, transform: 'none' }], { duration: 240, delay: 300 + (c + r) * 10 });
  });
  host.querySelectorAll('.board .pawn').forEach((p, i) => {
    run(p, [{ translate: '0 -45%', opacity: 0 }, { translate: '0 6%', opacity: 1, offset: 0.7 }, { translate: '0 0', opacity: 1 }], { duration: 320, delay: 380 + i * 60 });
  });
  host.querySelectorAll('.top > *, .bottom > *').forEach((p) => {
    const up = !!p.closest('.top');
    const i = Array.prototype.indexOf.call(p.parentElement!.children, p);
    run(p, [{ translate: `0 ${up ? -110 : 110}%`, opacity: 0 }, { translate: '0 0', opacity: 1 }], { duration: 240, delay: 410 + i * 40 });
  });
}

let ghost: HTMLElement | null = null;
/** Обратно в меню: статичная копия уходящего экрана (без test-id, inert) закрывается в дверь за 600 мс. */
export function closeToMenu(src: HTMLElement | null, reduced = prefersReducedMotion()) {
  if (!src) return;
  ghost?.remove();
  const g = src.cloneNode(true) as HTMLElement;
  g.querySelectorAll('[data-testid],[id]').forEach((n) => { n.removeAttribute('data-testid'); n.removeAttribute('id'); });
  g.setAttribute('aria-hidden', 'true');
  g.setAttribute('inert', '');
  g.classList.add('scr-ghost');
  document.body.appendChild(g);
  ghost = g;
  const done = () => { g.remove(); if (ghost === g) ghost = null; };
  requestAnimationFrame(() => {
    const a = reduced
      ? run(g, [{ opacity: 1 }, { opacity: 0 }], { duration: 150, easing: 'linear', fill: 'forwards' })
      : run(g, [{ clipPath: FULL, opacity: 1 }, { clipPath: archClip(doorRect(), g), opacity: 1, offset: 0.82 }, { clipPath: archClip(doorRect(), g), opacity: 0 }], { duration: 600, fill: 'forwards' });
    if (a) a.onfinish = done; else done();
    setTimeout(done, 900);
  });
}
