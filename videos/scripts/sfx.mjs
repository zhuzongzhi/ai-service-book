// 程序化合成音效库（44.1kHz 单声道 Float32），全部确定性生成，无需外部素材
export const SR = 44100;

/** 确定性噪声源 */
function noiseGen(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return (s / 4294967296) * 2 - 1;
  };
}

const buf = (sec) => new Float32Array(Math.ceil(sec * SR));
const expEnv = (t, decay) => Math.exp(-t / decay);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** 状态变量滤波器（可时变截止频率），mode: lp/bp/hp */
function svf(input, cutoffAt, q = 0.7, mode = 'bp') {
  const out = new Float32Array(input.length);
  let low = 0, band = 0;
  const damp = 1 / q;
  for (let i = 0; i < input.length; i++) {
    const fc = clamp(cutoffAt(i / SR), 20, SR / 4);
    const f = 2 * Math.sin((Math.PI * fc) / SR);
    low += f * band;
    const high = input[i] - low - damp * band;
    band += f * high;
    out[i] = mode === 'lp' ? low : mode === 'hp' ? high : band;
  }
  return out;
}

/** 正弦（可变频率）+ 包络 */
function tone(sec, freqAt, envAt, phase0 = 0) {
  const b = buf(sec);
  let ph = phase0;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    ph += (2 * Math.PI * freqAt(t)) / SR;
    b[i] = Math.sin(ph) * envAt(t);
  }
  return b;
}

const mix = (...parts) => {
  const len = Math.max(...parts.map(([b]) => b.length));
  const out = new Float32Array(len);
  for (const [b, g = 1, off = 0] of parts) {
    const o = Math.round(off * SR);
    for (let i = 0; i < b.length && i + o < len; i++) out[i + o] += b[i] * g;
  }
  return out;
};
const pad = (b, sec) => {
  const out = buf(sec);
  out.set(b.subarray(0, out.length));
  return out;
};

// ================= 音效 =================

/** 呼啸转场：带通噪声扫频 */
export function whoosh({ dur = 0.8, from = 300, peak = 2600, to = 500, seed = 3 } = {}) {
  const n = noiseGen(seed);
  const src = buf(dur).map(() => n());
  const f = svf(src, (t) => {
    const x = t / dur;
    return x < 0.55 ? from + (peak - from) * (x / 0.55) ** 1.5 : peak + (to - peak) * ((x - 0.55) / 0.45);
  }, 1.4, 'bp');
  return f.map((v, i) => {
    const x = i / SR / dur;
    return v * Math.sin(Math.PI * x) ** 2 * 1.6;
  });
}

/** 电影感低频冲击 */
export function boom({ dur = 2.2, f0 = 62, f1 = 34, seed = 5 } = {}) {
  const n = noiseGen(seed);
  const body = tone(dur, (t) => f1 + (f0 - f1) * Math.exp(-t * 6), (t) => expEnv(t, 0.55) * Math.min(1, t * 400));
  const sub = tone(dur, () => f1 * 0.98, (t) => expEnv(t, 0.9) * Math.min(1, t * 60) * 0.6);
  const hit = svf(buf(0.4).map(() => n()), () => 900, 0.7, 'lp').map((v, i) => v * expEnv(i / SR, 0.05));
  return mix([body, 0.9], [sub, 0.7], [hit, 1.2]);
}

/** 出拳打击 */
export function punch({ seed = 9 } = {}) {
  const n = noiseGen(seed);
  const body = tone(0.4, (t) => 50 + 110 * Math.exp(-t * 30), (t) => expEnv(t, 0.09) * Math.min(1, t * 800));
  const snap = svf(buf(0.15).map(() => n()), () => 2500, 0.8, 'hp').map((v, i) => v * expEnv(i / SR, 0.018));
  return mix([body, 1], [snap, 0.7]);
}

/** 盖章：低沉闷响 + 纸面拍击 */
export function stampHit({ seed = 11 } = {}) {
  const n = noiseGen(seed);
  const thud = tone(0.5, (t) => 70 + 60 * Math.exp(-t * 25), (t) => expEnv(t, 0.12) * Math.min(1, t * 600));
  const slap = svf(buf(0.2).map(() => n()), () => 1800, 0.9, 'bp').map((v, i) => v * expEnv(i / SR, 0.035));
  return mix([thud, 1], [slap, 1.6]);
}

/** UI 弹出（柔和"啵"） */
export function pop({ f = 620, seed = 13 } = {}) {
  const n = noiseGen(seed);
  const b = tone(0.22, (t) => f * (1 + 0.9 * (1 - Math.exp(-t * 40))), (t) => expEnv(t, 0.045) * Math.min(1, t * 900));
  const air = svf(buf(0.06).map(() => n()), () => 4000, 0.7, 'hp').map((v, i) => v * expEnv(i / SR, 0.01));
  return mix([b, 0.8], [air, 0.25]);
}

/** 短促滴答（计数、落笔） */
export function tick({ f = 2800, seed = 17 } = {}) {
  const n = noiseGen(seed);
  const b = tone(0.05, () => f, (t) => expEnv(t, 0.008));
  const c = svf(buf(0.03).map(() => n()), () => f * 1.3, 2, 'bp').map((v, i) => v * expEnv(i / SR, 0.004));
  return mix([b, 0.6], [c, 0.8]);
}

/** 叮（揭示/正向反馈）：钟琴泛音 */
export function ding({ f = 1046.5, dur = 2.2 } = {}) {
  const parts = [[1, 1, 0.9], [2.76, 0.45, 0.45], [5.4, 0.22, 0.25], [2, 0.3, 0.7]];
  return mix(...parts.map(([m, g, d]) => [tone(dur, () => f * m, (t) => expEnv(t, d) * Math.min(1, t * 1500)), g * 0.6]));
}

/** 拳击场铃声（两下） */
export function bell() {
  const one = mix(
    ...[[700, 1, 1.1], [1680, 0.6, 0.7], [2930, 0.35, 0.45], [4100, 0.2, 0.3]].map(([f, g, d]) => [
      tone(1.6, (t) => f * (1 + 0.002 * Math.sin(t * 30)), (t) => expEnv(t, d) * Math.min(1, t * 2000)),
      g * 0.45,
    ]),
  );
  return mix([one, 1], [one, 0.9, 0.32]);
}

/** 闪烁亮音（金色粒子） */
export function shimmer({ dur = 1.8, seed = 19 } = {}) {
  const r = noiseGen(seed);
  const parts = [];
  for (let k = 0; k < 14; k++) {
    const f = 2200 + Math.abs(r()) * 4200;
    const off = Math.abs(r()) * dur * 0.6;
    parts.push([tone(dur - off, () => f, (t) => expEnv(t, 0.25) * Math.min(1, t * 300)), 0.12, off]);
  }
  return mix(...parts);
}

/** 上升音（蓄力） */
export function riser({ dur = 3.2, seed = 23 } = {}) {
  const n = noiseGen(seed);
  const nz = svf(buf(dur).map(() => n()), (t) => 200 * Math.pow(30, t / dur), 2.5, 'bp');
  const tn = tone(dur, (t) => 180 * Math.pow(4.5, t / dur), () => 1);
  return mix([nz, 1], [tn, 0.25]).map((v, i) => v * Math.pow(i / SR / dur, 2.2) * 1.2);
}

/** 扫描音（图表展开） */
export function sweep({ dur = 2.6, seed = 29 } = {}) {
  const n = noiseGen(seed);
  return svf(buf(dur).map(() => n()), (t) => 500 + 3500 * (t / dur), 6, 'bp').map((v, i) => {
    const x = i / SR / dur;
    return v * Math.sin(Math.PI * x) * 0.9;
  });
}

/** 火焰噼啪（持续床音） */
export function crackle({ dur = 11, seed = 31 } = {}) {
  const n = noiseGen(seed);
  const r = noiseGen(seed + 1);
  const rumble = svf(buf(dur).map(() => n()), () => 400, 0.7, 'lp').map((v) => v * 0.35);
  const pops = buf(dur);
  let t = 0;
  while (t < dur) {
    t += 0.03 + Math.abs(r()) * 0.16;
    const i0 = Math.floor(t * SR);
    const amp = 0.3 + Math.abs(r()) * 0.7;
    for (let i = 0; i < 600 && i0 + i < pops.length; i++) pops[i0 + i] += n() * amp * Math.exp(-i / 60);
  }
  const pf = svf(pops, () => 2500, 0.8, 'hp');
  return mix([rumble, 1], [pf, 0.6]).map((v, i) => {
    const x = i / SR;
    return v * Math.min(1, x / 0.8, (dur - x) / 1.2);
  });
}

/** 风暴（低通噪声 + 缓慢起伏） */
export function wind({ dur = 7.5, seed = 37 } = {}) {
  const n = noiseGen(seed);
  return svf(buf(dur).map(() => n()), (t) => 500 + 450 * Math.sin(t * 1.7) + 300 * Math.sin(t * 0.6 + 1), 3, 'bp').map((v, i) => {
    const x = i / SR;
    return v * Math.min(1, x / 1.5, (dur - x) / 1.5) * 1.6;
  });
}

/** 剪刀"咔嚓" */
export function snip({ seed = 41 } = {}) {
  const n = noiseGen(seed);
  const c = () => svf(buf(0.05).map(() => n()), () => 5200, 3, 'bp').map((v, i) => v * expEnv(i / SR, 0.006));
  const m = tone(0.08, () => 3600, (t) => expEnv(t, 0.012));
  return mix([c(), 1.2], [m, 0.25], [c(), 0.9, 0.055]);
}

/** 上锁"咔哒" */
export function lockClick({ seed = 43 } = {}) {
  const n = noiseGen(seed);
  const c = (f, d) => svf(buf(0.06).map(() => n()), () => f, 4, 'bp').map((v, i) => v * expEnv(i / SR, d));
  return mix([c(1800, 0.01), 1.3], [c(3200, 0.008), 1.1, 0.07], [tone(0.15, () => 900, (t) => expEnv(t, 0.03)), 0.3, 0.07]);
}

/** 金属盾牌撞击 */
export function clang() {
  return mix(
    ...[[523, 1, 0.9], [1307, 0.7, 0.6], [2210, 0.5, 0.4], [3400, 0.3, 0.25], [190, 0.6, 0.15]].map(([f, g, d]) => [
      tone(1.4, () => f, (t) => expEnv(t, d) * Math.min(1, t * 3000)),
      g * 0.35,
    ]),
    [punch({ seed: 47 }), 0.8],
  );
}

/** 警示蜂鸣（两短声） */
export function buzz() {
  const one = (off) => {
    const b = buf(0.18);
    for (let i = 0; i < b.length; i++) {
      const t = i / SR;
      b[i] = (Math.sign(Math.sin(2 * Math.PI * 140 * t)) * 0.5 + Math.sin(2 * Math.PI * 280 * t) * 0.3) * Math.min(1, t * 200, (0.18 - t) * 200);
    }
    return [svf(b, () => 1400, 0.7, 'lp'), 0.5, off];
  };
  return mix(one(0), one(0.24));
}

/** 低沉鼓点（开场紧张感） */
export function drum({ f = 90, seed = 53 } = {}) {
  const n = noiseGen(seed);
  const body = tone(0.6, (t) => f * 0.65 + f * 0.35 * Math.exp(-t * 18), (t) => expEnv(t, 0.18) * Math.min(1, t * 700));
  const skin = svf(buf(0.1).map(() => n()), () => 1200, 0.8, 'bp').map((v, i) => v * expEnv(i / SR, 0.02));
  return mix([body, 1], [skin, 0.5]);
}

/** 仪表棘轮（连续上升的滴答） */
export function ratchet({ dur = 3, n = 24, f0 = 1400, f1 = 2600 } = {}) {
  const parts = [];
  for (let k = 0; k < n; k++) {
    const x = k / (n - 1);
    parts.push([tick({ f: f0 + (f1 - f0) * x, seed: 60 + k }), 0.7, dur * Math.pow(x, 0.85)]);
  }
  return mix(...parts);
}

/** 下滑音（代谢下降） */
export function fall({ dur = 3 } = {}) {
  return tone(dur, (t) => 520 * Math.pow(0.4, t / dur), (t) => Math.min(1, t * 8) * (1 - t / dur) * 0.5);
}

/** 落地闷响 */
export function thud() {
  return tone(0.4, (t) => 45 + 40 * Math.exp(-t * 20), (t) => expEnv(t, 0.1) * Math.min(1, t * 500));
}

/** 纸张滑动 */
export function paper({ seed = 71 } = {}) {
  return whoosh({ dur: 0.6, from: 1500, peak: 5000, to: 2500, seed });
}


// ================= RSI 追加音效 =================

/** 齿轮咬合：金属咔哒 + 低频顿挫 */
export function gear({ seed = 101 } = {}) {
  const n = noiseGen(seed);
  const clickA = svf(buf(0.05).map(() => n()), () => 2600, 3, 'bp').map((v, i) => v * expEnv(i / SR, 0.008));
  const clickB = svf(buf(0.05).map(() => n()), () => 1700, 3, 'bp').map((v, i) => v * expEnv(i / SR, 0.01));
  const thunk = tone(0.25, (t) => 90 + 60 * Math.exp(-t * 30), (t) => expEnv(t, 0.06) * Math.min(1, t * 800));
  const ring = tone(0.5, () => 1240, (t) => expEnv(t, 0.12) * Math.min(1, t * 2000));
  return mix([clickA, 1.2], [clickB, 1, 0.06], [thunk, 0.8], [ring, 0.15]);
}

/** 撞玻璃：闷响 + 玻璃高频共鸣 */
export function glassHit({ seed = 103 } = {}) {
  const thud = tone(0.3, (t) => 80 + 50 * Math.exp(-t * 25), (t) => expEnv(t, 0.07) * Math.min(1, t * 800));
  const ring = mix(
    ...[2350, 3720, 5180].map((f, k) => [tone(0.9, () => f, (t) => expEnv(t, 0.25 - k * 0.05) * Math.min(1, t * 3000)), 0.25]),
  );
  return mix([thud, 1], [ring, 0.8], [tick({ f: 4200, seed }), 0.4]);
}

/** 玻璃破碎：密集高频碎片 + 低频冲击 */
export function shatter({ dur = 1.6, seed = 107 } = {}) {
  const n = noiseGen(seed);
  const r = noiseGen(seed + 1);
  const crash = svf(buf(dur).map(() => n()), () => 5000, 0.8, 'hp').map((v, i) => v * expEnv(i / SR, 0.18));
  const parts = [[crash, 0.8], [boom({ dur: 1.2, f0: 70, f1: 40, seed }), 0.5]];
  for (let k = 0; k < 26; k++) {
    const f = 2500 + Math.abs(r()) * 5500;
    parts.push([tone(0.25, () => f, (t) => expEnv(t, 0.05) * Math.min(1, t * 4000)), 0.18, 0.02 + Math.abs(r()) * dur * 0.55]);
  }
  return mix(...parts);
}

/** 喷漆：持续的高频嘶声 */
export function spray({ dur = 1.0, seed = 109 } = {}) {
  const n = noiseGen(seed);
  return svf(buf(dur).map(() => n()), (t) => 5200 + 800 * Math.sin(t * 25), 1.2, 'bp').map((v, i) => {
    const x = i / SR;
    return v * Math.min(1, x / 0.04, (dur - x) / 0.12) * 1.4;
  });
}

/** 疯狂写字：快速的笔尖摩擦 */
export function scribble({ dur = 3, seed = 113 } = {}) {
  const n = noiseGen(seed);
  const r = noiseGen(seed + 1);
  const src = svf(buf(dur).map(() => n()), () => 3800, 1.5, 'bp');
  const out = new Float32Array(src.length);
  let gate = 0, next = 0;
  for (let i = 0; i < src.length; i++) {
    if (i >= next) { gate = 0.4 + Math.abs(r()) * 0.6; next = i + Math.floor((0.04 + Math.abs(r()) * 0.09) * SR); }
    const x = i / SR;
    out[i] = src[i] * gate * (0.6 + 0.4 * Math.sin(x * 70)) * Math.min(1, x / 0.1, (dur - x) / 0.2);
  }
  return out;
}

/** 金币：两声清脆金属音 */
export function coin({ f = 2400 } = {}) {
  const one = (ff) => mix(...[[ff, 1, 0.18], [ff * 1.5, 0.6, 0.12], [ff * 2.7, 0.3, 0.08]].map(([fq, g, d]) => [tone(0.5, () => fq, (t) => expEnv(t, d) * Math.min(1, t * 4000)), g * 0.5]));
  return mix([one(f), 1], [one(f * 1.33), 0.9, 0.07]);
}

/** 心跳：低沉的"咚-咚" */
export function heartbeat() {
  const beat = (f) => tone(0.3, (t) => f * (1 + 0.6 * Math.exp(-t * 30)), (t) => expEnv(t, 0.07) * Math.min(1, t * 600));
  return mix([beat(52), 1], [beat(46), 0.75, 0.24]);
}

/** 电流嗡鸣（数据中心、电流麦） */
export function hum({ dur = 4, seed = 117 } = {}) {
  const n = noiseGen(seed);
  const b = buf(dur);
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    const saw = ((t * 100) % 1) * 2 - 1;
    b[i] = (saw * 0.35 + Math.sin(2 * Math.PI * 200 * t) * 0.25) * Math.min(1, t / 0.6, (dur - t) / 0.8);
  }
  const zap = svf(buf(dur).map(() => (Math.abs(n()) > 0.985 ? n() : 0)), () => 3000, 1, 'hp');
  return mix([svf(b, () => 900, 0.7, 'lp'), 1], [zap, 0.6]);
}

/** 节点连接"滴" */
export function blip({ f = 1760 } = {}) {
  return tone(0.18, () => f, (t) => expEnv(t, 0.04) * Math.min(1, t * 2000));
}

/** 警报（触发阈值） */
export function alarm() {
  const b = buf(0.9);
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    const f = t % 0.3 < 0.15 ? 880 : 660;
    b[i] = Math.sin(2 * Math.PI * f * t) * Math.min(1, t * 50, (0.9 - t) * 20) * 0.6;
  }
  return b;
}

/** 温暖铺底（融化、升华时的和弦渐起） */
export function swell({ dur = 4, f = 220 } = {}) {
  return mix(...[1, 1.25, 1.5, 2].map((m, k) => [tone(dur, (t) => f * m * (1 + 0.003 * Math.sin(t * (3 + k))), (t) => Math.sin(Math.PI * Math.min(1, t / dur)) ** 1.5), 0.25]));
}

/** 键盘敲击（逐字出现的大字） */
export function key({ seed = 121 } = {}) {
  const n = noiseGen(seed);
  return mix([svf(buf(0.06).map(() => n()), () => 2200, 2, 'bp').map((v, i) => v * expEnv(i / SR, 0.012)), 1], [thud(), 0.15]);
}

export const SFX = { whoosh, boom, punch, stamp: stampHit, pop, tick, ding, bell, shimmer, riser, sweep, crackle, wind, snip, lock: lockClick, clang, buzz, drum, ratchet, fall, thud, paper, gear, glassHit, shatter, spray, scribble, coin, heartbeat, hum, blip, alarm, swell, key };
export { pad };
