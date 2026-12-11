// Звук ROOM 404: только WebAudio-синтез, без файлов и внешних API.
// AudioContext создаётся лишь после жеста пользователя (pointerdown/keydown). Любая ошибка API → тишина.
import { onHaptic, type Haptic } from '../motion/haptics';

type Ctx = AudioContext;
let ctx: Ctx | null = null;
let failed = false;
let sfxOn = true;
let musicOn = false;
let sfxBus: GainNode | null = null;
let musicBus: GainNode | null = null;
let timer = 0;
let nextT = 0;
let step = 0;

function ensure(): Ctx | null {
  if (failed) return null;
  if (ctx) return ctx;
  try {
    const AC = (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext
      ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) { failed = true; return null; }
    ctx = new AC();
    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.5; sfxBus.connect(ctx.destination);
    musicBus = ctx.createGain(); musicBus.gain.value = 0; musicBus.connect(ctx.destination);
    return ctx;
  } catch { failed = true; ctx = null; return null; }
}

/** Короткий тон с огибающей. */
function tone(f0: number, f1: number, at: number, dur: number, gain: number, type: OscillatorType = 'sine', bus = sfxBus) {
  if (!ctx || !bus) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, at);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g); g.connect(bus);
  o.start(at); o.stop(at + dur + 0.02);
}

/** Мягкий шумовой «тук» (стена). */
function thud(at: number) {
  if (!ctx || !sfxBus) return;
  const len = Math.floor(ctx.sampleRate * 0.12);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = buf; f.type = 'lowpass'; f.frequency.value = 900; g.gain.value = 0.35;
  src.connect(f); f.connect(g); g.connect(sfxBus);
  src.start(at);
}

export function playSfx(kind: Haptic) {
  if (!sfxOn || !ctx || ctx.state !== 'running') return;
  try {
    const t = ctx.currentTime + 0.005;
    switch (kind) {
      case 'tap': tone(880, 1180, t, 0.05, 0.06); break;
      case 'move': tone(420, 640, t, 0.09, 0.1, 'triangle'); tone(840, 1280, t + 0.02, 0.06, 0.03); break;
      case 'wall': thud(t); tone(170, 90, t, 0.16, 0.22); break;
      case 'error': tone(240, 230, t, 0.09, 0.07, 'square'); tone(190, 180, t + 0.1, 0.12, 0.07, 'square'); break;
      case 'win': [523, 659, 784, 1047].forEach((f, i) => tone(f, f, t + i * 0.09, 0.32, 0.12, 'triangle')); break;
      case 'badge': [1047, 1319, 1568, 2093].forEach((f, i) => tone(f, f * 1.01, t + i * 0.06, 0.22, 0.07)); break;
    }
  } catch { /* тихий fallback */ }
}

/* ---------------- Фоновая петля: тёплые аккорды + перебор, ~96 BPM ---------------- */
const CHORDS = [[261.6, 329.6, 392, 493.9], [220, 261.6, 329.6, 392], [174.6, 220, 261.6, 329.6], [196, 246.9, 293.7, 392]];
const BEAT = 60 / 96 / 2; // восьмые
function schedule() {
  if (!ctx || !musicBus) return;
  while (nextT < ctx.currentTime + 0.4) {
    const bar = Math.floor(step / 8) % CHORDS.length, i = step % 8;
    const ch = CHORDS[bar]!;
    if (i === 0) { tone(ch[0]! / 2, ch[0]! / 2, nextT, BEAT * 7.5, 0.16, 'sine', musicBus); ch.forEach((f) => tone(f, f, nextT, BEAT * 7.8, 0.035, 'sine', musicBus)); }
    const arp = [0, 2, 1, 3, 2, 1, 3, 2][i]!;
    tone(ch[arp]! * 2, ch[arp]! * 2, nextT, BEAT * 1.6, 0.05, 'triangle', musicBus);
    nextT += BEAT; step++;
  }
}
function startMusic() {
  if (!ctx || !musicBus || timer) return;
  try {
    nextT = ctx.currentTime + 0.05;
    musicBus.gain.cancelScheduledValues(ctx.currentTime);
    musicBus.gain.setTargetAtTime(0.55, ctx.currentTime, 0.4);
    timer = window.setInterval(schedule, 120);
    schedule();
  } catch { /* тихо */ }
}
function stopMusic() {
  if (timer) { clearInterval(timer); timer = 0; }
  try { if (ctx && musicBus) musicBus.gain.setTargetAtTime(0, ctx.currentTime, 0.15); } catch { /* тихо */ }
}

function sync() {
  if (!ctx) return;
  if (musicOn && document.visibilityState === 'visible') startMusic(); else stopMusic();
}

/** Применить переключатели «Звук» и «Музыка». */
export function setAudio(sound: boolean, music: boolean) {
  sfxOn = sound; musicOn = music;
  sync();
}

/** Подключить звук: контекст — по первому жесту, события — от haptic(). Возвращает отписку. */
export function initAudio(): () => void {
  const gesture = () => {
    if (!sfxOn && !musicOn) return;
    const c = ensure();
    if (!c) return;
    if (c.state === 'suspended') c.resume().then(sync, () => { /* тихо */ });
    else sync();
  };
  const vis = () => {
    if (!ctx) return;
    if (document.visibilityState === 'hidden') { stopMusic(); ctx.suspend().catch(() => {}); }
    else ctx.resume().then(sync, () => {});
  };
  addEventListener('pointerdown', gesture, true);
  addEventListener('keydown', gesture, true);
  document.addEventListener('visibilitychange', vis);
  onHaptic(playSfx);
  return () => {
    removeEventListener('pointerdown', gesture, true);
    removeEventListener('keydown', gesture, true);
    document.removeEventListener('visibilitychange', vis);
    onHaptic(null);
    stopMusic();
  };
}
