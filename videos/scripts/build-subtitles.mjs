// 读取分镜表 CSV，按句切分文案，并按"阅读速度 + 画面留白"重新排时间轴（不再死守分镜表时长）：
// 1. 将字幕 DOM 注入 <项目>/index.html 的 SUBS 标记区域，同时改写各场景/根合成的 data-start/data-duration
// 2. 输出 <项目>/assets/schedule.js，动画与音效都以字幕时间为锚点排布
// 3. 输出 output/<成片名>.srt 作为外挂字幕
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// 用法：node scripts/build-subtitles.mjs <项目目录，默认 video>；各项目参数见 <项目>/project.json
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const project = process.argv[2] || 'video';
const cfg = JSON.parse(readFileSync(resolve(root, project, 'project.json'), 'utf8'));
const csvPath = resolve(root, cfg.csv);
const htmlPath = resolve(root, project, 'index.html');
const schedulePath = resolve(root, project, 'assets/schedule.js');
const srtPath = resolve(root, 'output', `${cfg.output}.srt`);

const MAX_LINE = cfg.maxLine ?? 20; // 单条字幕最大字数
let READ_BASE = cfg.readBase ?? 0.9; // 每条字幕基础时长（秒）
let READ_PER_CHAR = cfg.readPerChar ?? 0.24; // 每字阅读时长（秒）
const MIN_CUE = cfg.minCue ?? 2.6;
const CUE_GAP = 0.25; // 同场景内字幕间隔
const SCENE_GAP = 1.0; // 场景转场时长
const FIRST_START = 0.6;
const TAIL_HOLD = cfg.tailHold ?? 1.2; // 片尾黑场
let SCENES = cfg.scenes; // 场景 = 字幕编号分组
const HOLD = cfg.hold ?? {}; // 动画较多的镜头额外留白（秒）
const GAP_BEFORE = cfg.gapBefore ?? {}; // 场景内部切换画面前的额外间隔
const HIDE = new Set(cfg.hideSubs ?? []);
const SECTION_PAD = cfg.sectionPad ?? 1.2; // section 显隐窗口相对场景区间的左右余量（容纳跨场景变形） // 画面上已用大字呈现、不再显示字幕的条目

/** 解析标准 CSV（支持双引号转义与字段内换行） */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') {
        quoted = false;
      } else {
        field += c;
      }
    } else if (c === '"') {
      quoted = true;
    } else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += c;
    }
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f.trim()));
}

/** v2 切句：短引导语强制并入下一句；只在逗号/冒号后合并；超长句在"、，"或中点处拆开 */
function splitLinesV2(text) {
  let parts = (text.match(/[^，。！？；：]+[，。！？；：]?/g) ?? [text]).map((s) => s.trim()).filter(Boolean);
  const forced = [];
  for (const p of parts) {
    const last = forced[forced.length - 1];
    if (last && last.length <= 5 && /[，：]$/.test(last)) forced[forced.length - 1] = last + p;
    else forced.push(p);
  }
  const merged = [];
  for (const p of forced) {
    const last = merged[merged.length - 1];
    if (last && /[，：]$/.test(last) && (last + p).length <= MAX_LINE) merged[merged.length - 1] = last + p;
    else merged.push(p);
  }
  const lines = [];
  for (const l of merged) {
    const body = l.replace(/[，。；：]$/, '');
    if (body.length <= MAX_LINE) { lines.push(l); continue; }
    const mid = body.length / 2;
    let cut = -1;
    [...body].forEach((ch, i) => { if ('、，'.includes(ch) && (cut < 0 || Math.abs(i - mid) < Math.abs(cut - mid))) cut = i; });
    if (cut < 0) cut = Math.floor(mid) - 1;
    lines.push(body.slice(0, cut + 1), body.slice(cut + 1));
  }
  return lines.map((l) => l.replace(/[，。；：、]$/, ''));
}

/** 视觉宽度：汉字记 1，ASCII 记 0.55（英文产品名不会被误判为超长） */
const vw = (str) => [...str].reduce((w, ch) => w + (ch.charCodeAt(0) < 128 ? 0.55 : 1), 0);

/** v3 切句：在 v2 基础上按视觉宽度判断，超长句优先在"——/……/、/，"处断开（不拆英文名），并递归拆分 */
function splitLinesV3(text) {
  const parts = (text.match(/[^，。！？；：]+[，。！？；：]?/g) ?? [text]).map((s) => s.trim()).filter(Boolean);
  const forced = [];
  for (const p of parts) {
    const last = forced[forced.length - 1];
    if (last && vw(last) <= 6.5 && /[，：]$/.test(last)) forced[forced.length - 1] = last + p;
    else forced.push(p);
  }
  const merged = [];
  for (const p of forced) {
    const last = merged[merged.length - 1];
    if (last && /[，：]$/.test(last) && vw(last + p) <= MAX_LINE) merged[merged.length - 1] = last + p;
    else merged.push(p);
  }
  const strip = (l) => l.replace(/(——|[，。；：、])$/, '');
  const breakLong = (l) => {
    const body = strip(l);
    if (vw(body) <= MAX_LINE) return [l];
    const chars = [...body];
    const mid = vw(body) / 2;
    let best = -1, bestDist = Infinity, acc = 0;
    chars.forEach((ch, i) => {
      acc += vw(ch);
      const next = chars[i + 1];
      const ok = ('、，'.includes(ch)) || (ch === '—' && next !== '—') || (ch === '…' && next !== '…');
      if (ok && i < chars.length - 1 && Math.abs(acc - mid) < bestDist) { best = i; bestDist = Math.abs(acc - mid); }
    });
    if (best < 0) return [l];
    return [...breakLong(chars.slice(0, best + 1).join('')), ...breakLong(chars.slice(best + 1).join(''))];
  };
  return merged.flatMap(breakLong).map((l) => strip(l.trim()));
}

/** 按标点切句，再把短句合并到不超过 MAX_LINE 字 */
function splitLines(text) {
  if (cfg.split === 'v2') return splitLinesV2(text);
  if (cfg.split === 'v3') return splitLinesV3(text);
  const parts = text.match(/[^，。！？；]+[，。！？；]?/g) ?? [text];
  const lines = [];
  for (const p of parts.map((s) => s.trim()).filter(Boolean)) {
    const last = lines[lines.length - 1];
    if (last && /[，；]$/.test(last) && (last + p).length <= MAX_LINE) {
      lines[lines.length - 1] = last + p;
    } else {
      lines.push(p);
    }
  }
  // 字幕惯例：去掉行尾逗号/句号，保留感叹号与问号
  return lines.map((l) => l.replace(/[，。；]$/, ''));
}

const table = parseCsv(readFileSync(csvPath, 'utf8').replace(/^\uFEFF/, ''));
const voCol = table[0].findIndex((h) => /旁白|配音|字幕/.test(h));
if (voCol < 0) throw new Error('分镜表中找不到旁白/配音/字幕列');
const lines = [];
const rowOf = []; // 每条字幕来自分镜表第几行（用于自动分组）
for (const [rowIdx, narration] of table.slice(1).map((r, k) => [k, r[voCol]])) {
  // 去掉文案外层引号，单引号替换为中文引号
  const text = narration
    .trim()
    .replace(/^"+|"+$/g, '')
    .replace(/'([^']+)'/g, '“$1”');
  const parts = splitLines(text);
  lines.push(...parts);
  parts.forEach(() => rowOf.push(rowIdx));
}
// scenes 未填或仍是模板默认 [[0]]：按分镜表"每一行 = 一个段落"自动分组
if (!Array.isArray(SCENES) || (SCENES.length === 1 && SCENES[0].length === 1 && lines.length > 1)) {
  const auto = [];
  rowOf.forEach((r, i) => { if (!auto.length || rowOf[i - 1] !== r) auto.push([]); auto[auto.length - 1].push(i); });
  SCENES = auto;
  console.log(`scenes 未填写，已按分镜表每行一个段落自动分组：${JSON.stringify(auto)}（可在 project.json 中改写）`);
}
if (cfg.preview) { console.log('编号  视觉宽度(汉字=1,英文=0.55)  字幕'); lines.forEach((l, i) => console.log(i, vw(l).toFixed(1), l)); process.exit(0); }
// 目标时长：<300 字按每秒 2.42 字；≥300 字按 85 + 0.128×字数（拟合三部认可成片：297字→123s、474字→145s、748字→180s）
const targetSeconds = (n) => (n < 300 ? n / 2.42 : 85 + 0.128 * n);
// "pacing": "auto"：按旁白总字数在三部认可成片的参数之间插值（≤300 字最舒缓，≥745 字最紧凑）
// 目标时长与 auto 插值统一用视觉宽度（汉字 1、ASCII 0.55），qa.mjs 同口径
const totalChars = lines.reduce((n, l) => n + vw(l), 0);
if (cfg.pacing === 'auto') {
  const k = Math.min(1, Math.max(0, (totalChars - 300) / (745 - 300)));
  READ_BASE = +(0.9 - k * 0.45).toFixed(3);
  READ_PER_CHAR = +(0.24 - k * 0.07).toFixed(3);
}
const sceneOf = (i) => SCENES.findIndex((g) => g.includes(i));
const layout = (extra = 0) => {
  const out = [];
  let t = FIRST_START;
  lines.forEach((text, i) => {
    if (i > 0) t += sceneOf(i) !== sceneOf(i - 1) ? SCENE_GAP + CUE_GAP : CUE_GAP + (GAP_BEFORE[i] || 0);
    const len = cfg.split === 'v3' ? vw(text) : text.length;
    const d = Math.max(MIN_CUE, READ_BASE + READ_PER_CHAR * len) + (HOLD[i] || 0) + extra;
    out.push({ start: +t.toFixed(2), end: +(t + d).toFixed(2), text });
    t += d;
  });
  return out;
};
let cues = layout();
// auto 模式：总时长低于目标 95% 时，把差额均摊到每句（每句最多 +1.2s），给动画留出空间
if (cfg.pacing === 'auto') {
  const goal = targetSeconds(totalChars);
  const now = cues[cues.length - 1].end + TAIL_HOLD;
  if (now < goal * 0.95) {
    const extra = Math.min(1.2, (goal * 0.97 - now) / lines.length);
    cues = layout(+extra.toFixed(2));
    console.log(`auto：每句额外留白 +${extra.toFixed(2)}s（请在这些时间里安排画面动作，qa.mjs 会检查空镜）`);
  }
}
{
  const flat = SCENES.flat().sort((x, y) => x - y);
  const ok = flat.length === lines.length && flat.every((v, i) => v === i);
  if (!ok) {
    console.error(`✗ scenes 分组有误：字幕共 ${lines.length} 条（编号 0–${lines.length - 1}），scenes 必须把这些编号不重不漏、按顺序分组。`);
    console.error(`  当前 scenes：${JSON.stringify(SCENES)}`);
    console.error(`  可删掉 scenes 让脚本按分镜行自动分组，或先设 "preview": true 查看编号。`);
    process.exit(1);
  }
}
const total = +(cues[cues.length - 1].end + TAIL_HOLD).toFixed(2);
// 场景区间：首条字幕前 0.6s 开始，末条字幕结束为止；section 显隐窗口左右各放宽 1.2s 以容纳转场
const scenes = SCENES.map((g, k) => ({
  start: k === 0 ? 0 : +(cues[g[0]].start - 0.6).toFixed(2),
  end: k === SCENES.length - 1 ? total : cues[g[g.length - 1]].end,
}));

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// 关键词高亮（金色强调 g / 红色警示 r），按项目配置
const HIGHLIGHTS = cfg.highlights ?? [];
const highlight = (text) => {
  let html = esc(text);
  for (const [k, c] of HIGHLIGHTS) {
    const ek = esc(k);
    if (html.includes(ek)) html = html.replace(ek, `<em class="${c}">${ek}</em>`);
  }
  return html;
};
const subsHtml = cues
  .map(
    (c, i) =>
      `      <div id="sub-${i}" class="clip sub${HIDE.has(i) ? ' hidden' : ''}" data-start="${c.start}" data-duration="${(c.end - c.start).toFixed(2)}" data-track-index="9"><span>${highlight(c.text)}</span></div>`,
  )
  .join('\n');

const html = readFileSync(htmlPath, 'utf8');
const marker = /(<!-- SUBS:BEGIN -->)[\s\S]*?(\s*<!-- SUBS:END -->)/;
if (!marker.test(html)) throw new Error('index.html 缺少 SUBS 标记');
let out = html.replace(marker, `$1\n${subsHtml}$2`);
out = out.replace(/(data-composition-id="main" data-start="0" data-duration=")[\d.]+/, `$1${total}`);
scenes.forEach((sc, k) => {
  const a = Math.max(0, sc.start - SECTION_PAD);
  const b = Math.min(total, sc.end + SECTION_PAD);
  out = out.replace(new RegExp(`(<section id="s${k + 1}"[^>]*?data-start=")[\\d.]+(" data-duration=")[\\d.]+`), `$1${a.toFixed(2)}$2${(b - a).toFixed(2)}`);
});
writeFileSync(htmlPath, out);
writeFileSync(
  schedulePath,
  `// 由 scripts/build-subtitles.mjs 自动生成，请勿手改\nwindow.SCHEDULE = ${JSON.stringify({ total, scenes, cues: cues.map(({ start, end }) => ({ start, end })) })};\n`,
);

const fmt = (s) => {
  const ms = Math.round(s * 1000);
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
};
mkdirSync(dirname(srtPath), { recursive: true });
writeFileSync(srtPath, cues.map((c, i) => `${i + 1}\n${fmt(c.start)} --> ${fmt(c.end)}\n${c.text}\n`).join('\n'));

for (const c of cues) console.log(`${c.start.toFixed(1).padStart(6)} → ${c.end.toFixed(1).padStart(6)}  ${c.text}`);
console.log(`共 ${cues.length} 条字幕，视觉宽度 ${totalChars.toFixed(0)} 字，总时长 ${total}s（目标约 ${targetSeconds(totalChars).toFixed(0)}s；readBase ${READ_BASE} / readPerChar ${READ_PER_CHAR}）`);
// 时长预警（目标秒数由认可成片拟合，见 targetSeconds）
const target = targetSeconds(totalChars);
if (total < target * 0.85) console.log(`⚠ 总时长偏短：视觉宽度 ${totalChars.toFixed(0)} 字，建议约 ${target.toFixed(0)}s。用 "pacing":"auto" 或调大 readBase/readPerChar，并给动画多的句子加 hold`);
else if (total > target * 1.25) console.log(`⚠ 总时长偏长：视觉宽度 ${totalChars.toFixed(0)} 字，建议约 ${target.toFixed(0)}s`);
