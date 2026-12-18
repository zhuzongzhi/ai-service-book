// 混音：BGM（ffmpeg 解码）+ 程序化音效（按 sfx-cues 时间轴）→ output/.tmp/<项目>/mix.wav
// 用法：node scripts/mix-audio.mjs <项目目录，默认 video>
// 处理链：音效加轻混响 → BGM 随音效轻微闪避（ducking）→ 淡入淡出 → 软限幅
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SFX, SR } from './sfx.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const project = process.argv[2] || 'video';
const cfg = JSON.parse(readFileSync(resolve(root, project, 'project.json'), 'utf8'));
const tmp = resolve(root, 'output/.tmp', project);
// 音效时间轴由 scripts/extract-sfx.mjs 从合成页面中提取
const { total, cues } = JSON.parse(readFileSync(resolve(tmp, 'sfx-cues.json'), 'utf8'));
const DURATION = total;
const BGM_GAIN = cfg.bgmGain ?? 0.5;
const SFX_GAIN = 0.95;
const N = Math.ceil(DURATION * SR);
const ffmpeg = resolve(root, 'bin/ffmpeg');

// ---------- 1. 解码 BGM 为 44.1k 立体声 float ----------
const raw = execFileSync(ffmpeg, ['-v', 'error', '-i', resolve(root, project, cfg.bgm), '-f', 'f32le', '-ac', '2', '-ar', String(SR), '-'], {
  maxBuffer: 1 << 30,
});
const bgm = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);

// ---------- 1.5 BGM 闪避/静音段（cue 名为 duck：opts.dur 持续秒数，opts.depth 压低比例） ----------
const bgmEnv = new Float32Array(N).fill(1);
for (const { t, opts } of cues.filter((q) => q.name === 'duck')) {
  const { dur = 1, depth = 1, fadeIn = 0.15, fadeOut = 0.6 } = opts;
  const i0 = Math.round(t * SR), i1 = Math.round((t + dur) * SR);
  for (let i = Math.max(0, i0 - fadeIn * SR); i < Math.min(N, i1 + fadeOut * SR); i++) {
    let k = 1;
    if (i < i0) k = 1 - (i0 - i) / (fadeIn * SR);
    else if (i > i1) k = 1 - (i - i1) / (fadeOut * SR);
    bgmEnv[i] = Math.min(bgmEnv[i], 1 - depth * k);
  }
}

// ---------- 2. 渲染音效轨 ----------
const sfxL = new Float32Array(N);
const sfxR = new Float32Array(N);
const cache = new Map();
for (const { t, name, gain, opts, pan } of cues.filter((q) => q.name !== 'duck')) {
  const key = name + JSON.stringify(opts);
  if (!cache.has(key)) {
    if (!SFX[name]) throw new Error(`未知音效：${name}`);
    // 每个音色先归一化到统一峰值，cue 中的增益才有可比性
    const snd = SFX[name](opts);
    let pk = 0;
    for (const v of snd) pk = Math.max(pk, Math.abs(v));
    cache.set(key, pk > 0 ? snd.map((v) => (v / pk) * 0.5) : snd);
  }
  const s = cache.get(key);
  // 等功率声像
  const a = ((pan + 1) * Math.PI) / 4;
  const gl = Math.cos(a) * Math.SQRT2 * gain * SFX_GAIN;
  const gr = Math.sin(a) * Math.SQRT2 * gain * SFX_GAIN;
  const o = Math.round(t * SR);
  for (let i = 0; i < s.length && o + i < N; i++) {
    sfxL[o + i] += s[i] * gl;
    sfxR[o + i] += s[i] * gr;
  }
}

// ---------- 3. 轻混响（Schroeder：4 梳状 + 2 全通），让合成音效更有空间感 ----------
function reverb(x, seedOffset) {
  const out = new Float32Array(x.length);
  const combs = [1557, 1617, 1491, 1422].map((d) => ({ d: d + seedOffset, b: new Float32Array(d + seedOffset), i: 0 }));
  for (let n = 0; n < x.length; n++) {
    let acc = 0;
    for (const c of combs) {
      const y = c.b[c.i];
      c.b[c.i] = x[n] + y * 0.78;
      c.i = (c.i + 1) % c.d;
      acc += y;
    }
    out[n] = acc * 0.25;
  }
  for (const d of [225, 556]) {
    const b = new Float32Array(d);
    let i = 0;
    for (let n = 0; n < out.length; n++) {
      const y = b[i];
      const v = out[n] + y * -0.5;
      b[i] = v;
      out[n] = y + v * 0.5;
      i = (i + 1) % d;
    }
  }
  return out;
}
const wetL = reverb(sfxL, 0);
const wetR = reverb(sfxR, 23);

// ---------- 4. 混合 ----------
const L = new Float32Array(N);
const R = new Float32Array(N);
let env = 0;
const att = Math.exp(-1 / (0.005 * SR));
const rel = Math.exp(-1 / (0.35 * SR));
for (let n = 0; n < N; n++) {
  const t = n / SR;
  const sl = sfxL[n] + wetL[n] * 0.22;
  const sr = sfxR[n] + wetR[n] * 0.22;
  // 音效包络 → BGM 闪避
  const lvl = Math.max(Math.abs(sfxL[n]), Math.abs(sfxR[n]));
  env = lvl > env ? att * env + (1 - att) * lvl : rel * env + (1 - rel) * lvl;
  const duck = 1 - 0.35 * Math.min(1, env * 1.8);
  // 淡入 1.5s；BGM 在结尾前 3s 开始淡出，与画面黑场同步收尾
  const fade = Math.min(1, t / 1.5, Math.max(0, (DURATION - t) / 3));
  const bl = (bgm[2 * n] || 0) * BGM_GAIN * duck * bgmEnv[n];
  const br = (bgm[2 * n + 1] || 0) * BGM_GAIN * duck * bgmEnv[n];
  L[n] = (bl + sl) * fade;
  R[n] = (br + sr) * fade;
}

// ---------- 5. 软限幅并写出 16bit WAV ----------
const soft = (v) => (Math.abs(v) < 0.8 ? v : Math.sign(v) * (0.8 + 0.2 * Math.tanh((Math.abs(v) - 0.8) / 0.2)));
const pcm = Buffer.alloc(44 + N * 4);
pcm.write('RIFF', 0); pcm.writeUInt32LE(36 + N * 4, 4); pcm.write('WAVE', 8);
pcm.write('fmt ', 12); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(2, 22);
pcm.writeUInt32LE(SR, 24); pcm.writeUInt32LE(SR * 4, 28); pcm.writeUInt16LE(4, 32); pcm.writeUInt16LE(16, 34);
pcm.write('data', 36); pcm.writeUInt32LE(N * 4, 40);
let peak = 0;
const hot = [];
for (let n = 0; n < N; n++) {
  const l = soft(L[n]), r = soft(R[n]);
  peak = Math.max(peak, Math.abs(l), Math.abs(r));
  if (Math.max(Math.abs(L[n]), Math.abs(R[n])) > 0.85 && (!hot.length || n / SR - hot[hot.length - 1] > 0.5)) hot.push(+(n / SR).toFixed(2));
  pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, l)) * 32767), 44 + n * 4);
  pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, r)) * 32767), 46 + n * 4);
}
const out = resolve(tmp, 'mix.wav');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, pcm);
if (hot.length) console.log('接近限幅的时间点：', hot.join(', '));
console.log(`混音完成：${cues.length} 个音效，${cache.size} 种合成音色，峰值 ${(20 * Math.log10(peak)).toFixed(1)} dBFS → ${out}`);
