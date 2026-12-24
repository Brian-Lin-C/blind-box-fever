let ctx: AudioContext | null = null;
let muted = false;
let lastTickAt = 0;
let lastShakeOpenAt = 0;

function getCtx(): AudioContext | null {
  if (muted) return null;
  try {
    if (!ctx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctx = new Ctor();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

export function setMuted(m: boolean) {
  muted = m;
}
export function isMuted() {
  return muted;
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', gainVal = 0.12, slideTo?: number) {
  const c = getCtx();
  if (!c) return;
  const t0 = c.currentTime + start;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gainVal, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g);
  g.connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst(start: number, dur: number, gainVal = 0.14, filterFreq = 2400) {
  const c = getCtx();
  if (!c) return;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = filterFreq;
  const g = c.createGain();
  const t0 = c.currentTime + start;
  g.gain.setValueAtTime(gainVal, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f);
  f.connect(g);
  g.connect(c.destination);
  src.start(t0);
}

// 五声音阶：连拆时音调一级级往上爬，超过一级后高八度循环，极度洗脑
const PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98, 1760.0];

export const sfx = {
  click() {
    tone(680, 0, 0.06, 'triangle', 0.07, 880);
  },
  rip(combo = 0) {
    // 纸壳撕裂 + 盒盖弹跳 + 音阶木琴
    noiseBurst(0, 0.16, 0.18, 3400);
    tone(220, 0, 0.11, 'sine', 0.11, 520);
    const idx = Math.min(PENTA.length - 1, combo % PENTA.length);
    const octave = Math.floor(combo / PENTA.length) > 0 ? 1.12 : 1;
    const f = PENTA[idx] * octave;
    tone(f, 0.03, 0.22, 'triangle', 0.14);
    tone(f * 2, 0.03, 0.12, 'sine', 0.04);
  },
  shakeOpen() {
    const now = Date.now();
    if (now - lastShakeOpenAt < 80) return;
    lastShakeOpenAt = now;
    noiseBurst(0, 0.07, 0.1, 1800);
    noiseBurst(0.06, 0.07, 0.12, 2000);
    noiseBurst(0.12, 0.06, 0.14, 2400);
    [1046.5, 1318.5, 1567.98, 2093.0].forEach((f, i) => {
      tone(f, 0.16 + i * 0.04, 0.35, 'sine', 0.09);
      tone(f * 1.5, 0.16 + i * 0.04, 0.2, 'triangle', 0.03);
    });
  },
  pop() {
    tone(380, 0, 0.09, 'sine', 0.12, 900);
  },
  coin() {
    tone(1318.5, 0, 0.08, 'sine', 0.06);
    tone(1760, 0.04, 0.1, 'sine', 0.05);
  },
  srChime() {
    [659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, i * 0.055, 0.28, 'triangle', 0.11));
  },
  seFanfare() {
    // 大隐藏号角和弦
    const chords = [523.25, 659.25, 783.99, 1046.5];
    chords.forEach((f) => tone(f, 0, 0.5, 'triangle', 0.1));
    [1046.5, 1318.5, 1567.98, 2093.0].forEach((f, i) => tone(f, 0.14 + i * 0.07, 0.45, 'triangle', 0.11));
    noiseBurst(0.02, 0.5, 0.1, 5000);
  },
  machineTick() {
    const now = Date.now();
    if (now - lastTickAt < 90) return;
    lastTickAt = now;
    tone(900 + Math.random() * 300, 0, 0.035, 'triangle', 0.03);
  },
  upgrade() {
    [440, 554.37, 659.25, 880].forEach((f, i) => tone(f, i * 0.05, 0.18, 'triangle', 0.1));
  },
};
