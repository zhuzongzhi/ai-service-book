// 将网易云 .ncm 文件解码为原始音频（mp3/flac），用于本地视频 BGM
// 用法：node scripts/ncm-decode.mjs <输入.ncm> <输出目录>
import { readFileSync, writeFileSync } from 'node:fs';
import { createDecipheriv } from 'node:crypto';
import { basename, join } from 'node:path';

const CORE_KEY = Buffer.from('687A4852416D736F356B496E62617857', 'hex');
const META_KEY = Buffer.from('2331346C6A6B5F215C5D2630553C2728', 'hex');
const aesEcb = (key, data) => {
  const d = createDecipheriv('aes-128-ecb', key, null);
  return Buffer.concat([d.update(data), d.final()]);
};

const [input, outDir = '.'] = process.argv.slice(2);
const buf = readFileSync(input);
if (buf.subarray(0, 8).toString() !== 'CTENFDAM') throw new Error('不是有效的 NCM 文件');
let p = 10;

// RC4 密钥
const keyLen = buf.readUInt32LE(p); p += 4;
const keyData = Buffer.from(buf.subarray(p, p + keyLen).map((b) => b ^ 0x64)); p += keyLen;
const key = aesEcb(CORE_KEY, keyData).subarray(17);
const box = Array.from({ length: 256 }, (_, i) => i);
for (let i = 0, last = 0, off = 0; i < 256; i++) {
  const swap = box[i];
  const c = (swap + last + key[off]) & 0xff;
  off = (off + 1) % key.length;
  box[i] = box[c];
  box[c] = swap;
  last = c;
}

// 元数据（含音频格式）
const metaLen = buf.readUInt32LE(p); p += 4;
let meta = { format: 'mp3' };
if (metaLen) {
  const raw = Buffer.from(buf.subarray(p, p + metaLen).map((b) => b ^ 0x63)).subarray(22).toString();
  meta = JSON.parse(aesEcb(META_KEY, Buffer.from(raw, 'base64')).toString().slice(6));
}
p += metaLen + 4 + 5; // 跳过 CRC 与空隙

// 封面：兼容新旧两种布局，用解码后的文件头校验
const decode = (start) => {
  const out = Buffer.from(buf.subarray(start));
  for (let i = 0; i < out.length; i++) {
    const j = (i + 1) & 0xff;
    out[i] ^= box[(box[j] + box[(box[j] + j) & 0xff]) & 0xff];
  }
  return out;
};
const looksOk = (b) => ['ID3', 'fLa'].includes(b.subarray(0, 3).toString()) || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0);
const candidates = [
  p + 4 + buf.readUInt32LE(p), // 旧版：imageSize + image
  p + 8 + buf.readUInt32LE(p), // 新版：coverFrameLen + imageSize + 帧
];
let audio;
for (const c of candidates) {
  const head = decode(c).subarray(0, 4);
  if (looksOk(head)) { audio = decode(c); break; }
}
if (!audio) throw new Error('无法定位音频数据');
const ext = looksOk(audio) && audio.subarray(0, 3).toString() === 'fLa' ? 'flac' : meta.format || 'mp3';
const out = join(outDir, basename(input, '.ncm') + '.' + ext);
writeFileSync(out, audio);
console.log(`${meta.musicName ?? ''} - ${(meta.artist ?? []).map((a) => a[0]).join('/')} → ${out}`);
