// Блик Liquid Glass следует за пальцем/курсором: пишет --gx/--gy (px) в стекло под указателем
// и во все элементы с [data-glare] (плитки логотипа). Один rAF на кадр, без ререндера React.
const SEL = '.g-glass, .glass';
let started = false;

export function initGlare(): () => void {
  if (started || typeof window === 'undefined') return () => {};
  started = true;
  let ev: PointerEvent | null = null;
  let raf = 0;
  const put = (el: HTMLElement, x: number, y: number) => {
    const r = el.getBoundingClientRect();
    el.style.setProperty('--gx', `${(x - r.left).toFixed(1)}px`);
    el.style.setProperty('--gy', `${(y - r.top).toFixed(1)}px`);
  };
  const frame = () => {
    raf = 0;
    const e = ev; ev = null;
    if (!e) return;
    const hit = (e.target as Element | null)?.closest?.(SEL) as HTMLElement | null;
    if (hit) put(hit, e.clientX, e.clientY);
    document.querySelectorAll<HTMLElement>('[data-glare]').forEach((el) => { if (el !== hit) put(el, e.clientX, e.clientY); });
  };
  const on = (e: PointerEvent) => { ev = e; if (!raf) raf = requestAnimationFrame(frame); };
  addEventListener('pointermove', on, { passive: true });
  addEventListener('pointerdown', on, { passive: true });
  return () => {
    removeEventListener('pointermove', on);
    removeEventListener('pointerdown', on);
    cancelAnimationFrame(raf);
    started = false;
  };
}
