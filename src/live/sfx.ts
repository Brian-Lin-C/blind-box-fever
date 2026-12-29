// 直播间高爽感合成音效：撕袋脆响 + 按铃叮铃 + 连碰音调爬升（带压缩器防破音）
let ctx: AudioContext | null = null;
let master: DynamicsCompressorNode | null = null;
let muted = false;
let lastCoinAt = 0;
let lastRipAt = 0;

function ac(): AudioContext | null {
  if (muted) return null;
  try {
    if (!ctx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctx = new Ctor();
      master = ctx.createDynamicsCompressor();
      master.threshold.value = -16;
      master.knee.value = 18;
      master.ratio.value = 6;
      master.attack.value = 0.003;
      master.release.value = 0.15;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, delay: number, dur: number, type: OscillatorType = 'sine', vol = 0.12, slideTo?: number) {
  const c = ac();
  if (!c || !master) return;
  const t = c.currentTime + delay;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g);
  g.connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.03);
}

function noise(delay: number, dur: number, vol: number, freq: number, q = 1.2, slideFreq?: number) {
  const c = ac();
  if (!c || !master) return;
  const t = c.currentTime + delay;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const filter = c.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(freq, t);
  if (slideFreq) filter.frequency.exponentialRampToValueAtTime(slideFreq, t + dur);
  filter.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter);
  filter.connect(g);
  g.connect(master);
  src.start(t);
}

// 大调五声音阶，连中/连碰时一级一级往上爬，超过后高八度循环，极度洗脑
const SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98, 1760.0, 2093.0];
function pitchFor(streak: number): number {
  const s = Math.max(0, streak);
  const idx = s % SCALE.length;
  const oct = Math.floor(s / SCALE.length) >= 1 ? 1.122 : 1;
  return SCALE[idx] * oct;
}

export const liveSfx = {
  setMuted(m: boolean) {
    muted = m;
  },
  unlockAudio() {
    ac();
  },
  buy() {
    noise(0, 0.09, 0.12, 1500, 1);
    tone(520, 0, 0.1, 'triangle', 0.1, 880);
  },
  // 每撕一袋的基础声：纸袋撕裂 + 轻脆弹跳音（随连击升高）
  rip(streak = 0) {
    const now = performance.now();
    if (now - lastRipAt < 28) return;
    lastRipAt = now;
    noise(0, 0.08, 0.15, 3200, 1.4, 1800);
    const f = pitchFor(streak);
    tone(f * 0.5, 0.01, 0.12, 'triangle', 0.09, f * 0.75);
  },
  // 灵魂按铃：两碰/许愿命中时「叮铃铃！」清脆金属铃，音调随连碰飙升
  bell(streak = 0, isPair = true) {
    const f = pitchFor(streak) * (isPair ? 1.5 : 1.25);
    // 基频 + 金属泛音
    tone(f, 0, 0.42, 'sine', 0.13);
    tone(f * 2.0, 0, 0.25, 'sine', 0.05);
    tone(f * 2.76, 0, 0.16, 'triangle', 0.035);
    if (isPair) {
      // 双响铃「叮-铃！」
      tone(f * 1.06, 0.075, 0.48, 'sine', 0.11);
      tone(f * 2.12, 0.075, 0.22, 'sine', 0.04);
    }
  },
  // 碰后拍铃连携专属音效：先一声金属铃响，紧跟上行琶音；+6 进阶档更华丽，连续保持 +6 时音调逐级微升（streak 连携计数）
  bellCombo(tier: number, streak = 0) {
    const lift = Math.min(1.28, 1 + Math.min(6, Math.max(0, streak)) * 0.04); // 连携音调微升上限封顶防刺耳
    if (tier >= 2) {
      const base = 587.33 * lift; // D5 起步上行四音琶音
      tone(base, 0, 0.32, 'sine', 0.13);
      [1, 1.25, 1.5, 2].forEach((m, i) => {
        tone(base * m, 0.05 + i * 0.04, 0.28, 'triangle', 0.11);
        tone(base * m * 2, 0.05 + i * 0.04, 0.18, 'sine', 0.03);
      });
      noise(0.06, 0.2, 0.045, 7800, 1.2);
    } else {
      const base = 659.25 * lift; // E5 起步轻快双音「叮-咚！」
      tone(base, 0, 0.26, 'sine', 0.12);
      tone(base * 2, 0, 0.15, 'triangle', 0.04);
      tone(base * 1.25, 0.065, 0.22, 'triangle', 0.11);
      tone(base * 1.5, 0.12, 0.3, 'sine', 0.11);
    }
  },
  // 三连碰 / 连爆赏金爆发
  combo(streak = 3) {
    const base = pitchFor(streak);
    [1, 1.25, 1.5, 2].forEach((m, i) => {
      tone(base * m, i * 0.045, 0.32, 'triangle', 0.11);
      tone(base * m * 2, i * 0.045, 0.2, 'sine', 0.035);
    });
    noise(0, 0.25, 0.08, 6000, 0.8, 9000);
  },
  coin() {
    const now = performance.now();
    if (now - lastCoinAt < 65) return;
    lastCoinAt = now;
    tone(1567.98, 0, 0.07, 'sine', 0.045);
    tone(2093.0, 0.035, 0.1, 'sine', 0.035);
  },
  sr() {
    [659.25, 830.61, 987.77, 1318.51].forEach((f, i) => tone(f, i * 0.05, 0.28, 'triangle', 0.11));
  },
  sp() {
    [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => tone(f, i * 0.055, 0.5, 'triangle', 0.12));
    noise(0.05, 0.4, 0.06, 7000, 0.8);
  },
  se() {
    // 大隐藏辉煌号角
    [523.25, 659.25, 783.99, 1046.5].forEach((f) => tone(f, 0, 0.7, 'sawtooth', 0.04));
    [523.25, 659.25, 783.99, 1046.5].forEach((f) => tone(f, 0, 0.7, 'triangle', 0.1));
    [1046.5, 1318.51, 1567.98, 2093.0, 2637.0].forEach((f, i) => tone(f, 0.16 + i * 0.07, 0.6, 'triangle', 0.12));
    noise(0.02, 0.7, 0.1, 5000, 0.7, 9000);
  },
  // 离谱款音效：滑稽滑音 + 弹簧boing
  meme() {
    tone(700, 0, 0.22, 'sine', 0.12, 180);
    tone(220, 0.18, 0.24, 'triangle', 0.11, 620);
    tone(440, 0.32, 0.16, 'square', 0.03, 330);
  },
  rocket() {
    noise(0, 0.5, 0.12, 800, 1.2, 4500);
    [1046.5, 1318.5, 1567.98].forEach((f, i) => tone(f, 0.15 + i * 0.05, 0.35, 'sine', 0.06));
  },
  rentBad() {
    tone(311.13, 0, 0.25, 'sawtooth', 0.07, 220);
    tone(220, 0.18, 0.4, 'sawtooth', 0.08, 146.83);
  },
  upgrade() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.05, 0.22, 'triangle', 0.1));
  },
  click() {
    tone(880, 0, 0.05, 'triangle', 0.05, 1046.5);
  },
};
