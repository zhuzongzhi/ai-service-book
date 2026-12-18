// 生成原创氛围 BGM（确定性合成，无版权素材）：48s 立体声 44.1kHz，随后由 ffmpeg 转 mp3
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sr = 44100, dur = 48, n = sr * dur;
const L = new Float32Array(n), R = new Float32Array(n);
const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);
// 和弦进行（每 4 秒）：C - Am - F - G
const chords = [
  [48, 55, 60, 64, 67],
  [45, 52, 57, 60, 64],
  [41, 53, 57, 60, 64],
  [43, 50, 55, 59, 62],
];
for (let i = 0; i < n; i++) {
  const t = i / sr;
  const chord = chords[Math.floor(t / 4) % chords.length];
  const ct = t % 4;
  const env = Math.min(1, ct / 1.2) * Math.min(1, (4 - ct) / 1.0);
  let l = 0, r = 0;
  chord.forEach((m, k) => {
    const f = midi(m);
    const amp = (k === 0 ? 0.16 : 0.09) * env;
    l += amp * Math.sin(2 * Math.PI * f * t + k);
    r += amp * Math.sin(2 * Math.PI * f * 1.002 * t + k * 0.7);
  });
  // 柔和琶音（每 0.5s 一个音）
  const step = Math.floor(t / 0.5);
  const notes = [chord[2] + 12, chord[3] + 12, chord[4] + 12, chord[3] + 12, chord[1] + 24, chord[4] + 12];
  const fm = midi(notes[step % notes.length]);
  const dt = t - step * 0.5;
  const penv = Math.exp(-dt * 3.2) * 0.08;
  const pl = penv * Math.sin(2 * Math.PI * fm * t);
  // 轻微空气噪声
  const noise = Math.sin(t * 1234.5) * Math.sin(t * 23.1) * 0.004;
  L[i] = Math.tanh((l + pl * 0.9 + noise) * 1.1);
  R[i] = Math.tanh((r + pl * 0.7 + noise) * 1.1);
}
// 首尾 1.5s 淡入淡出保证可循环
const fade = Math.floor(sr * 1.5);
for (let i = 0; i < fade; i++) {
  const g = i / fade;
  L[i] *= g; R[i] *= g;
  L[n - 1 - i] *= g; R[n - 1 - i] *= g;
}
const buf = Buffer.alloc(44 + n * 4);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVE', 8);
buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
for (let i = 0; i < n; i++) {
  buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(L[i] * 32767))), 44 + i * 4);
  buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(R[i] * 32767))), 46 + i * 4);
}
mkdirSync(resolve(root, 'data'), { recursive: true });
writeFileSync(resolve(root, 'data', 'bgm-original.wav'), buf);
console.log('written data/bgm-original.wav', dur + 's');
