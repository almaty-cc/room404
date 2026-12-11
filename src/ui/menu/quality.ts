export type SceneQuality = 'high' | 'lite';

export function prefersReducedMotion(): boolean {
  try { return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
}

/** lite: deviceMemory ≤ 4, hardwareConcurrency ≤ 4 или reduced motion. */
export function detectQuality(reduced = prefersReducedMotion()): SceneQuality {
  const nav = (typeof navigator !== 'undefined' ? navigator : {}) as Navigator & { deviceMemory?: number };
  if (reduced) return 'lite';
  if (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4) return 'lite';
  if (typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency <= 4) return 'lite';
  return 'high';
}
