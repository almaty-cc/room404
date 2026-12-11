// Тактильный отклик: короткие паттерны navigator.vibrate. Где vibrate нет (iOS Safari) — тихо ничего не делает.
// Каждое событие также передаётся слушателю (звук, audio/sound.ts) — независимо от переключателя вибрации.
export type Haptic = 'tap' | 'move' | 'wall' | 'error' | 'win' | 'badge';
const PATTERN: Record<Haptic, number | number[]> = { tap: 8, move: 14, wall: [18, 30, 12], error: [30, 40, 30], win: [20, 60, 20, 60, 40], badge: [12, 40, 12, 40, 24] };
let enabled = true;
let listener: ((k: Haptic) => void) | null = null;
export function setHaptics(on: boolean) { enabled = on; }
export function onHaptic(fn: ((k: Haptic) => void) | null) { listener = fn; }
export function haptic(kind: Haptic) {
  try { listener?.(kind); } catch { /* звук не должен ломать ввод */ }
  if (!enabled) return;
  try {
    const n = navigator as Navigator & { vibrate?: (p: number | number[]) => boolean };
    if (typeof n.vibrate === 'function') n.vibrate(PATTERN[kind]);
  } catch { /* нет поддержки — только визуальный отклик */ }
}
