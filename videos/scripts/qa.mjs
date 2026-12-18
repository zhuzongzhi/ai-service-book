// 自动质检：在无头浏览器里按时间 seek 合成页面，用客观指标检查成片质量（不需要"看图"）
// 用法：node scripts/qa.mjs <项目目录> [--json]
// 检查项：节奏总时长 / 写死的时间 / 空镜（某句字幕期间没有画面变化）/ 画面稀疏 / 文字过小·越界·互相遮挡·压字幕 /
//         四角有内容 / 换镜头时是否有视觉锚点（元素连续变形或同位交接）/ 音效密度
// 退出码：有 FAIL 时为 1
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const project = process.argv[2];
if (!project) { console.error('用法：node scripts/qa.mjs <项目目录>'); process.exit(2); }
const asJson = process.argv.includes('--json');
const cfg = JSON.parse(readFileSync(resolve(root, project, 'project.json'), 'utf8'));
const timelineSrc = readFileSync(resolve(root, project, 'assets/timeline.js'), 'utf8');

// ---------- 阈值（用三部已认可成片校准） ----------
const T = {
  minFont: 24, // 画面文字最小字号（px），低于给 WARN
  minPawn: 110, // 普通小人渲染高度下限（px），低于给 WARN（.mini 群像除外）
  bigText: 60, // 大字字号：压在半透明残留图形（opacity 0.12–0.6）上给 WARN
  corner: { w: 300, h: 160, area: 6000 }, // 四角禁区与允许的最大侵入面积
  subTop: 930, // 字幕区上沿
  sparseArea: 0.08, // 句中画面：可见内容面积 / 安全区面积 低于此值 FAIL（认可成片最低约 0.13）
  sparseWarn: 0.12, // 低于此值 WARN
  maxGap: 4.0, // 两次画面变化之间的最长间隔（秒）
  textOverlap: 0.25, // 两段文字重叠面积 / 较小者面积 超过即判遮挡
  cutJaccard: 0.35, // 前后画面元素集合相似度低于此值视为"换镜头"
  anchorMove: 60, // 锚点元素中心位移阈值（px）
  anchorScale: 0.2, // 锚点元素尺寸变化阈值
};

const issues = [];
const add = (level, cat, msg, t) => issues.push({ level, cat, msg, t: t === undefined ? undefined : +t.toFixed(2) });

// ---------- 静态检查：写死的时间（只看每个调用的"时间参数"位置） ----------
{
  // 各工具函数的时间参数下标；tl.to/fromTo/from/set 取最后一个参数
  const POS = { pop: 1, rise: 1, stamp: 1, out: 1, show: 1, draw: 1, loop: 1, cycle: 1, spin: 1, gather: 1, scatter: 1, typeIn: 1, sfx: 1, focusSlot: 2, count: 3 };
  const src = timelineSrc;
  const lineOf = (idx) => src.slice(0, idx).split('\n').length;
  const splitArgs = (from) => {
    // 从 '(' 之后开始，按顶层逗号切参数，返回 [args, endIndex]
    const args = []; let depth = 0, cur = '', q = null;
    for (let i = from; i < src.length; i++) {
      const ch = src[i];
      if (q) { cur += ch; if (ch === q && src[i - 1] !== '\\') q = null; continue; }
      if (ch === "'" || ch === '"' || ch === '`') { q = ch; cur += ch; continue; }
      if ('([{'.includes(ch)) depth++;
      if (')]}'.includes(ch)) { if (depth === 0) { args.push(cur.trim()); return args; } depth--; }
      if (ch === ',' && depth === 0) { args.push(cur.trim()); cur = ''; continue; }
      cur += ch;
    }
    return args;
  };
  const isHard = (expr) => {
    if (!expr) return false;
    const e = expr.replace(/\s+/g, '');
    const num = e.match(/^\(?(\d+(?:\.\d+)?)\)?$/) || e.match(/^[A-Za-z_$][\w$]*\((\d+(?:\.\d+)?)\)$/); // 42.25 或 B(42.25)
    return num && parseFloat(num[1]) >= 3 && !/^(c|e)\(/.test(e) ? parseFloat(num[1]) : false;
  };
  const re = /\b(pop|rise|stamp|out|show|draw|loop|cycle|spin|count|gather|scatter|typeIn|sfx|focusSlot)\s*\(|\btl\.(to|fromTo|from|set)\s*\(/g;
  let m, hard = 0;
  while ((m = re.exec(src))) {
    const before = src.slice(Math.max(0, m.index - 30), m.index);
    if (/(const|function)\s+$/.test(before) || /=>\s*$/.test(before) && false) continue;
    if (/const\s+\w+\s*=\s*\(?[^)]*\)?\s*=>\s*$/.test(src.slice(Math.max(0, m.index - 60), m.index))) continue;
    const args = splitArgs(m.index + m[0].length);
    const expr = m[1] ? args[POS[m[1]]] : args[args.length - 1];
    const v = isHard(expr);
    if (v !== false) { hard++; if (hard <= 8) add('FAIL', '写死时间', `timeline.js:${lineOf(m.index)} 时间参数是固定数字 ${v}，应写成 c(i)/e(i)±偏移`); }
  }
  if (hard > 8) add('FAIL', '写死时间', `……共 ${hard} 处时间参数写成固定数字`);
}

// ---------- 动态检查 ----------
const browser = await puppeteer.launch({
  executablePath: process.env.HYPERFRAMES_BROWSER_PATH,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--allow-file-access-from-files'],
});
let report;
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(pathToFileURL(resolve(root, project, 'index.html')).href, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__mainTimeline && window.SCHEDULE, { timeout: 15000 });
  await page.evaluate(() => document.fonts && document.fonts.ready);
  if (errors.length) add('FAIL', '脚本错误', errors.join(' | '));

  report = await page.evaluate((T) => {
    const S = window.SCHEDULE;
    const tl = window.__mainTimeline;
    const sections = [...document.querySelectorAll('section')].map((s) => ({
      el: s, a: parseFloat(s.dataset.start), b: parseFloat(s.dataset.start) + parseFloat(s.dataset.duration),
    }));
    const isContent = (el) => !!el.closest('section');
    const label = (el) => el.id ? '#' + el.id : (el.closest('[id]') ? el.closest('[id]').id + '>' : '') + el.tagName.toLowerCase() + (el.classList[0] ? '.' + el.classList[0] : '');
    // 有效不透明度（含祖先）+ section 时间窗口
    const effOpacity = (el, t) => {
      const sec = sections.find((s) => s.el.contains(el));
      if (sec && (t < sec.a || t > sec.b)) return 0;
      let o = 1;
      for (let n = el; n && n !== document.body; n = n.parentElement) {
        const cs = getComputedStyle(n);
        if (cs.display === 'none' || cs.visibility === 'hidden') return 0;
        o *= parseFloat(cs.opacity);
        if (o < 0.02) return 0;
      }
      return o;
    };
    const clip = (r) => {
      const x1 = Math.max(0, r.left), y1 = Math.max(0, r.top), x2 = Math.min(1920, r.right), y2 = Math.min(1080, r.bottom);
      return x2 > x1 && y2 > y1 ? { x1, y1, x2, y2, w: x2 - x1, h: y2 - y1 } : null;
    };
    const inter = (a, b) => {
      const w = Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1), h = Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1);
      return w > 0 && h > 0 ? w * h : 0;
    };
    const hasOwnText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    // 祖先 overflow 裁剪后的可见矩形
    const clipByAncestors = (r, el) => {
      let x1 = r.left, y1 = r.top, x2 = r.right, y2 = r.bottom;
      for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
        const cs = getComputedStyle(n);
        if (cs.overflow !== 'visible' || cs.clipPath !== 'none' || cs.maskImage && cs.maskImage !== 'none' || cs.webkitMaskImage && cs.webkitMaskImage !== 'none') {
          const p = n.getBoundingClientRect();
          x1 = Math.max(x1, p.left); y1 = Math.max(y1, p.top); x2 = Math.min(x2, p.right); y2 = Math.min(y2, p.bottom);
        }
      }
      return x2 > x1 && y2 > y1 ? { left: x1, top: y1, right: x2, bottom: y2, width: x2 - x1, height: y2 - y1 } : null;
    };
    // 文字实际字形区域（不是元素盒子）
    const textRect = (el) => {
      let x1 = 1e9, y1 = 1e9, x2 = -1e9, y2 = -1e9;
      for (const n of el.childNodes) {
        if (n.nodeType !== 3 || !n.textContent.trim()) continue;
        const rg = document.createRange(); rg.selectNodeContents(n);
        const fs = parseFloat(getComputedStyle(el).fontSize) || 16;
        for (const q of rg.getClientRects()) {
          if (q.width < 1) continue;
          const pad = Math.max(0, (q.height - fs) / 2); // 行盒比字形高，按字号收紧
          x1 = Math.min(x1, q.left); y1 = Math.min(y1, q.top + pad); x2 = Math.max(x2, q.right); y2 = Math.max(y2, q.bottom - pad);
        }
      }
      if (x2 <= x1) return null;
      return clipByAncestors({ left: x1, top: y1, right: x2, bottom: y2, width: x2 - x1, height: y2 - y1 }, el);
    };
    const all = [...document.querySelectorAll('section *')].filter((el) => !['TEMPLATE', 'SCRIPT', 'STYLE'].includes(el.tagName) && !el.closest('template'));
    // 视觉"对象"：有 id 的元素、section 直接子元素、图标、小人、文字元素
    const objects = all.filter((el) => el.id || el.parentElement.tagName === 'SECTION' || el.matches('.ico,.pawn,.frame,.stamp,.chip') || hasOwnText(el));
    // 装饰性文字（代码雨、粒子、标注 data-qa="decor" 的元素）不参与文字检查
    const isDecor = (el) => !!el.closest('.rain,.particles,[data-qa~="decor"]');
    const texts = all.filter((el) => hasOwnText(el) && !el.closest('svg') && !isDecor(el));
    const top = [...document.querySelectorAll('section > *')];

    const snap = (t) => {
      tl.seek(t, false);
      const vis = [];
      for (const el of objects) {
        const o = effOpacity(el, t);
        if (o < 0.3) continue;
        const raw = el.getBoundingClientRect();
        if (raw.width < 2 || raw.height < 2) continue;
        const r = clipByAncestors(raw, el);
        if (!r) continue;
        vis.push({ el, o, r, c: clip(r) });
      }
      return vis;
    };

    const out = { cues: [], frames: [], texts: [], corners: [], cuts: [], gaps: [] };

    // 1) 每句中点：稀疏度 + 文字问题 + 四角
    const safe = { x1: 160, y1: 100, x2: 1760, y2: 880 };
    const safeArea = (safe.x2 - safe.x1) * (safe.y2 - safe.y1);
    const seenText = new Set(), seenCorner = new Set();
    S.cues.forEach((cue, i) => {
      for (const t of [cue.start + (cue.end - cue.start) * 0.5, cue.end - 0.15]) {
        const vis = snap(t);
        // 稀疏：所有可见对象（排除全屏层、装饰层）在安全区内的覆盖面积，按 30px 网格累加
        const grid = new Uint8Array(64 * 36);
        let cnt = 0;
        for (const v of vis) {
          if (!v.c || v.c.w * v.c.h > 1920 * 1080 * 0.6) continue;
          if (v.el.closest('.gridwrap,.rays,.particles,.floor')) continue;
          cnt++;
          for (let gx = Math.floor(v.c.x1 / 30); gx < Math.ceil(v.c.x2 / 30); gx++)
            for (let gy = Math.floor(v.c.y1 / 30); gy < Math.ceil(v.c.y2 / 30); gy++) if (gx < 64 && gy < 36) grid[gy * 64 + gx] = 1;
        }
        let cells = 0;
        for (let gx = 5; gx < 59; gx++) for (let gy = 3; gy < 30; gy++) cells += grid[gy * 64 + gx];
        const ratio = (cells * 900) / safeArea;
        out.frames.push({ cue: i, t, ratio: +ratio.toFixed(3), cnt });

        // 文字
        const vt = texts.map((el) => {
          const o = effOpacity(el, t);
          if (o < 0.5) return null;
          const r = textRect(el);
          return r ? { el, r, c: clip(r), fs: parseFloat(getComputedStyle(el).fontSize) } : null;
        }).filter(Boolean);
        for (const v of vt) {
          const k = label(v.el);
          if (v.fs < T.minFont && !seenText.has('f' + k)) { seenText.add('f' + k); out.texts.push({ t, kind: '字号过小', el: k, v: Math.round(v.fs) }); }
          if ((v.r.left < -2 || v.r.right > 1922 || v.r.top < -2 || v.r.bottom > 1082) && !seenText.has('o' + k)) { seenText.add('o' + k); out.texts.push({ t, kind: '文字越出画面', el: k }); }
          if (v.c && v.c.y2 > T.subTop && v.c.x2 > 300 && v.c.x1 < 1620 && !v.el.closest('.stamp') && !seenText.has('s' + k)) { seenText.add('s' + k); out.texts.push({ t, kind: '文字压到字幕区', el: k }); }
        }
        for (let a = 0; a < vt.length; a++) for (let b = a + 1; b < vt.length; b++) {
          const A = vt[a], B = vt[b];
          if (!A.c || !B.c || A.el.contains(B.el) || B.el.contains(A.el)) continue;
          if (A.el.closest('.stamp') || B.el.closest('.stamp')) continue;
          const ov = inter(A.c, B.c);
          const small = Math.min(A.c.w * A.c.h, B.c.w * B.c.h);
          const key = 'x' + label(A.el) + label(B.el);
          if (small && ov / small > T.textOverlap && !seenText.has(key)) { seenText.add(key); out.texts.push({ t, kind: '文字互相遮挡', el: label(A.el) + ' × ' + label(B.el) }); }
        }
        // 角色太小
        for (const v of vis) {
          if (!v.el.matches('.pawn') || v.el.matches('.mini')) continue;
          const k = 'p' + label(v.el);
          if (v.r.height < T.minPawn && !seenText.has(k)) { seenText.add(k); out.texts.push({ t, kind: '角色太小', el: label(v.el), v: Math.round(v.r.height) }); }
        }
        // 大字压在"没清场"的半透明残留元素上（印章、完全可见的有意排版不算）
        const dims = [...document.querySelectorAll('.dimlayer')].map((el) => ({ el, o: effOpacity(el, t) })).filter((d) => d.o > 0.05);
        for (const v of vt) {
          if (v.fs < T.bigText || !v.c || v.el.closest('.stamp')) continue;
          for (const el of objects) {
            if (el === v.el || el.contains(v.el) || v.el.contains(el) || hasOwnText(el) || isDecor(el)) continue;
            if (el.closest('.gridwrap,.floor,.rays,.particles,.dimlayer,.halo,.swirl,.aura,.spectrum,.orb,.spark-glow') || el.matches('.dimlayer,section')) continue; // 发光装饰可被大字叠住
            // 被其后的黑色遮罩（.dimlayer）盖住时，按 自身透明度 ×（1−遮罩透明度）计算实际可见度
            let o = effOpacity(el, t);
            for (const d of dims) if (el.compareDocumentPosition(d.el) & Node.DOCUMENT_POSITION_FOLLOWING) o *= 1 - d.o;
            if (o < 0.12 || o > 0.6) continue;
            const raw = el.getBoundingClientRect();
            if (raw.width * raw.height > 1920 * 1080 * 0.5 || raw.width < 8 || raw.height < 8) continue;
            const r2 = clipByAncestors(raw, el); const c2 = r2 && clip(r2);
            if (!c2) continue;
            const ov = inter(v.c, c2);
            const k = 'b' + label(v.el) + label(el);
            if (ov > 0.15 * Math.min(v.c.w * v.c.h, c2.w * c2.h) && !seenText.has(k)) { seenText.add(k); out.texts.push({ t, kind: '大字压在图形上', el: label(v.el) + ' × ' + label(el) }); }
          }
        }
        // 四角
        const zones = [[0, 0], [1920 - T.corner.w, 0], [0, 1080 - T.corner.h], [1920 - T.corner.w, 1080 - T.corner.h]].map(([x, y]) => ({ x1: x, y1: y, x2: x + T.corner.w, y2: y + T.corner.h }));
        for (const v of vis) {
          if (!v.c || v.el.closest('.gridwrap,.floor,.rays,.particles,.overlay,.shards') || isDecor(v.el)) continue;
          if (v.c.w * v.c.h > 1920 * 1080 * 0.5) continue; // 全屏层
          const rr = hasOwnText(v.el) ? textRect(v.el) : v.r;
          const cc = rr && clip(rr);
          if (!cc) continue;
          const ov = zones.reduce((s, z) => s + inter(cc, z), 0);
          const k = label(v.el);
          if (ov > T.corner.area && !seenCorner.has(k)) { seenCorner.add(k); out.corners.push({ t, el: k, area: Math.round(ov) }); }
        }
      }
    });

    // 2) 空镜：收集所有"内容动画"的起始时间（排除散景、字幕、全局层）
    const starts = [];
    for (const tw of tl.getChildren(true, true, false)) {
      const targets = tw.targets ? tw.targets() : [];
      const contentTarget = targets.some((x) => x && x.nodeType === 1 && isContent(x));
      if (!contentTarget || tw.duration() === 0) continue;
      const st = tw.startTime();
      starts.push(st);
      // 循环动画在持续期内也算"有变化"
      if (tw.repeat && tw.repeat() > 0) for (let k = 1; k <= Math.min(tw.repeat(), 40); k++) starts.push(st + k * tw.duration());
    }
    starts.sort((a, b) => a - b);
    S.cues.forEach((cue, i) => {
      const n = starts.filter((x) => x >= cue.start - 0.8 && x <= cue.end).length;
      out.cues.push({ cue: i, start: cue.start, end: cue.end, beats: n });
    });
    for (let k = 1; k < starts.length; k++) if (starts[k] - starts[k - 1] > T.maxGap && starts[k - 1] < S.total - 2) out.gaps.push({ from: +starts[k - 1].toFixed(2), to: +starts[k].toFixed(2) });

    // 3) 换镜头与锚点：比较每句结束前与下一句开始后的画面
    const keyOf = (v) => v.el;
    const objSet = (vis) => new Set(vis.filter((v) => v.c && v.c.w * v.c.h < 1920 * 1080 * 0.6 && !v.el.closest('.gridwrap,.floor,.rays,.particles')).map(keyOf));
    for (let i = 0; i < S.cues.length - 1; i++) {
      const tA = S.cues[i].end - 0.25, tB = S.cues[i + 1].start + 0.6;
      const A = objSet(snap(tA)), B = objSet(snap(tB));
      const uni = new Set([...A, ...B]).size;
      const both = [...A].filter((x) => B.has(x)).length;
      const jac = uni ? both / uni : 1;
      if (jac >= T.cutJaccard) continue;
      const w0 = S.cues[i].end - 0.7, w1 = S.cues[i + 1].start + 0.9;
      const mid = (S.cues[i].end + S.cues[i + 1].start) / 2;
      const samples = [];
      for (let t = w0; t <= w1 + 1e-6; t += 0.1) samples.push({ t, vis: snap(t).filter((v) => v.c && v.c.w * v.c.h < 1920 * 1080 * 0.6 && !v.el.closest('.gridwrap,.floor,.rays,.particles')) });
      const centre = (c) => [(c.x1 + c.x2) / 2, (c.y1 + c.y2) / 2, Math.sqrt(c.w * c.h)];
      const anchors = new Set();
      const tracks = new Map();
      for (const s of samples) for (const v of s.vis) { if (!tracks.has(v.el)) tracks.set(v.el, []); tracks.get(v.el).push({ t: s.t, c: v.c }); }
      const inside = (pt, c, pad = 40) => pt[0] >= c.x1 - pad && pt[0] <= c.x2 + pad && pt[1] >= c.y1 - pad && pt[1] <= c.y2 + pad;
      for (const [el, tr] of tracks) {
        const first = tr[0], last = tr[tr.length - 1];
        // (a) 跨过交界仍可见（视线可以一直跟着它）
        if (first.t <= mid - 0.3 && last.t >= mid + 0.3) anchors.add('持续:' + label(el));
        // (c) 镜头推进/拉远：明显缩放
        const sz = tr.map((p) => centre(p.c)[2]);
        if (last.t - first.t >= 0.3 && Math.max(...sz) / Math.min(...sz) > 1.4) anchors.add('缩放:' + label(el));
      }
      // (b) 交接：A 消失后 0.8s 内 B 在 A 的位置出现（中心点落在对方区域内）
      const ends = [...tracks].map(([el, tr]) => ({ el, t: tr[tr.length - 1].t, c: tr[tr.length - 1].c })).filter((x) => x.t < w1 - 0.05);
      const begins = [...tracks].map(([el, tr]) => ({ el, t: tr[0].t, c: tr[0].c })).filter((x) => x.t > w0 + 0.05);
      for (const A of ends) for (const B of begins) {
        if (A.el === B.el || A.el.contains(B.el) || B.el.contains(A.el)) continue;
        const dt = B.t - A.t;
        if (dt < -0.2 || dt > 0.8) continue;
        const ca = centre(A.c), cb = centre(B.c);
        if (inside(ca, B.c) || inside(cb, A.c)) anchors.add('交接:' + label(A.el) + '→' + label(B.el));
        if (anchors.size > 6) break;
      }
      out.cuts.push({ after: i, t: +S.cues[i].end.toFixed(2), jac: +jac.toFixed(2), anchors: [...anchors].slice(0, 4) });
    }
    out.total = S.total;
    out.sfx = (window.__SFX || []).length;
    return out;
  }, T);
} finally {
  await browser.close();
}

// ---------- 汇总 ----------
const narration = report.cues.length;
const chars = (() => {
  const html = readFileSync(resolve(root, project, 'index.html'), 'utf8');
  const txt = [...html.matchAll(/class="clip sub[^"]*"[^>]*><span>(.*?)<\/span>/g)].map((m) => m[1].replace(/<[^>]+>/g, '').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&')).join('');
  // 与 build-subtitles 同一口径：视觉宽度（汉字 1，ASCII 0.55）
  return Math.round([...txt].reduce((w, ch) => w + (ch.charCodeAt(0) < 128 ? 0.55 : 1), 0));
})();
const target = chars < 300 ? chars / 2.42 : 85 + 0.128 * chars; // 与 build-subtitles 的 targetSeconds 一致
const ratio = report.total / target;
if (ratio < 0.85) add('FAIL', '节奏', `总时长 ${report.total}s 偏短（视觉宽度 ${chars} 字，建议约 ${target.toFixed(0)}s）。调大 readBase/readPerChar 或用 "pacing":"auto"，并给动画多的句子加 hold`);
else if (ratio > 1.25) add('WARN', '节奏', `总时长 ${report.total}s 偏长（视觉宽度 ${chars} 字，建议约 ${target.toFixed(0)}s）`);
else add('PASS', '节奏', `总时长 ${report.total}s（视觉宽度 ${chars} 字，建议约 ${target.toFixed(0)}s）`);

const dead = report.cues.filter((c) => c.beats === 0);
dead.forEach((c) => add('FAIL', '空镜', `第 ${c.cue} 句（${c.start}–${c.end}s）期间没有任何画面动画`, c.start));
report.cues.filter((c) => c.beats > 0 && c.beats < 2 && c.end - c.start > 3.5).forEach((c) => add('WARN', '空镜', `第 ${c.cue} 句只有 ${c.beats} 个画面变化，时长 ${(c.end - c.start).toFixed(1)}s`, c.start));
report.gaps.forEach((g) => add('WARN', '空镜', `${g.from}s → ${g.to}s 之间 ${(g.to - g.from).toFixed(1)}s 没有画面变化`, g.from));

const sparse = report.frames.filter((f) => f.ratio < T.sparseArea);
const sparseCues = [...new Set(sparse.map((f) => f.cue))];
sparseCues.forEach((i) => { const f = sparse.find((x) => x.cue === i); add('FAIL', '画面稀疏', `第 ${i} 句画面内容只占安全区 ${(f.ratio * 100).toFixed(1)}%（可见对象 ${f.cnt} 个）：主体放大到 300px 以上，或补充图表/标注`, f.t); });
const thin = report.frames.filter((f) => f.ratio >= T.sparseArea && f.ratio < T.sparseWarn && !sparseCues.includes(f.cue));
[...new Set(thin.map((f) => f.cue))].forEach((i) => { const f = thin.find((x) => x.cue === i); add('WARN', '画面稀疏', `第 ${i} 句画面偏空（${(f.ratio * 100).toFixed(1)}%）`, f.t); });

report.texts.forEach((x) => add(['字号过小', '角色太小', '大字压在图形上'].includes(x.kind) ? 'WARN' : 'FAIL', x.kind === '角色太小' ? '构图' : '文字', `${x.kind}：${x.el}${x.v ? `（${x.v}px）` : ''}${x.kind === '大字压在图形上' ? '：大字出现前把背景元素清场（opacity 0）' : ''}${x.kind === '角色太小' ? '：小人建议保持 220×280，最少 .pawn.sm（100×128）' : ''}`, x.t));
report.corners.forEach((x) => add('FAIL', '四角', `${x.el} 侵入四角禁区 ${x.area}px²`, x.t));

const noAnchor = report.cuts.filter((c) => c.anchors.length === 0);
noAnchor.forEach((c) => add('FAIL', '转场锚点', `第 ${c.after}→${c.after + 1} 句换镜头（相似度 ${c.jac}），但没有元素连续变形或同位交接`, c.t));
report.cuts.filter((c) => c.anchors.length).forEach((c) => add('PASS', '转场锚点', `第 ${c.after}→${c.after + 1} 句：${c.anchors.join('、')}`, c.t));

const perMin = report.sfx / (report.total / 60);
if (perMin < 25) add('WARN', '音效', `音效 ${report.sfx} 个（每分钟 ${perMin.toFixed(0)} 个），偏少`);
else add('PASS', '音效', `音效 ${report.sfx} 个（每分钟 ${perMin.toFixed(0)} 个）`);

const order = { FAIL: 0, WARN: 1, PASS: 2 };
issues.sort((a, b) => order[a.level] - order[b.level] || (a.t ?? 0) - (b.t ?? 0));
const fails = issues.filter((x) => x.level === 'FAIL').length, warns = issues.filter((x) => x.level === 'WARN').length;
const tmp = resolve(root, 'output/.tmp', project);
mkdirSync(tmp, { recursive: true });
writeFileSync(resolve(tmp, 'qa.json'), JSON.stringify({ issues, report }, null, 1));
if (asJson) console.log(JSON.stringify(issues, null, 1));
else {
  for (const x of issues) if (x.level !== 'PASS' || x.cat === '节奏' || x.cat === '音效') console.log(`[${x.level}] ${x.cat}${x.t !== undefined ? ` @${x.t}s` : ''}：${x.msg}`);
  const cutsOk = report.cuts.length - noAnchor.length;
  console.log(`\n换镜头 ${report.cuts.length} 处，有锚点 ${cutsOk} 处；FAIL ${fails} 项，WARN ${warns} 项（详情 output/.tmp/${project}/qa.json）`);
}
process.exit(fails ? 1 : 0);
