// 主时间轴：所有节拍以字幕时间（window.SCHEDULE）为锚点；音效用 sfx() 与动画写在一起，渲染前自动提取
(function () {
  const S = window.SCHEDULE;
  const c = (i) => S.cues[i].start; // 第 i 条字幕开始
  const e = (i) => S.cues[i].end; // 第 i 条字幕结束
  const tl = gsap.timeline({ paused: true });
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];

  // ---------- 音效登记（scripts/extract-sfx.mjs 从 window.__SFX 读取） ----------
  const SFX = [];
  const sfx = (name, t, gain = 1, opts = {}, pan = 0) => SFX.push({ t: +t.toFixed(3), name, gain, opts, pan });

  // ---------- 动画工具 ----------
  const pop = (sel, t, vars = {}) =>
    tl.fromTo(sel, { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 0.5, ease: 'back.out(1.6)', ...vars }, t);
  const rise = (sel, t, x = 0, y = 30, vars = {}) =>
    tl.fromTo(sel, { opacity: 0, x, y }, { opacity: 1, x: 0, y: 0, duration: 0.6, ease: 'power3.out', ...vars }, t);
  const stamp = (sel, t, rot = -12) =>
    tl.fromTo(sel, { opacity: 0, scale: 2.4, rotation: rot - 8 }, { opacity: 1, scale: 1, rotation: rot, duration: 0.26, ease: 'power4.in' }, t);
  const out = (sel, t, d = 0.35, vars = {}) => tl.to(sel, { opacity: 0, duration: d, ease: 'power1.in', ...vars }, t);
  /** 父容器整体显隐（子元素各自做入场时用） */
  const show = (sel, t, d = 0.35) => tl.fromTo(sel, { opacity: 0 }, { opacity: 1, duration: d, immediateRender: false }, t);
  /** SVG 描边绘制：path 需 pathLength="1" 且带 class="draw" */
  const draw = (sel, t, d = 1, ease = 'power1.inOut') => tl.fromTo(sel, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: d, ease }, t);
  /** 往返循环：偶数次往返，结束时回到初始状态，方便后续变形 */
  const loop = (sel, t, dur, period, from, to, ease = 'sine.inOut') => {
    const n = Math.max(2, 2 * Math.floor(dur / period));
    tl.fromTo(sel, from, { ...to, duration: period / 2, ease, repeat: n - 1, yoyo: true, immediateRender: false }, t);
  };
  /** 单向重复（汗滴、烟雾、脉冲） */
  const cycle = (sel, t, dur, period, from, to, ease = 'power1.in') => {
    const n = Math.max(1, Math.floor(dur / period));
    tl.fromTo(sel, from, { ...to, duration: period, ease, repeat: n - 1, immediateRender: false }, t);
  };
  const spin = (sel, t, dur, degPerSec) =>
    tl.fromTo(sel, { rotation: 0 }, { rotation: degPerSec * dur, duration: dur, ease: 'none', immediateRender: false }, t);
  /** 数字滚动；decimals 为小数位（如 4.5 用 1） */
  const count = (sel, from, to, t, d, ease = 'none', decimals = 0) => {
    const el = $(sel);
    const o = { v: from };
    el.textContent = from.toFixed(decimals);
    tl.to(o, { v: to, duration: d, ease, onUpdate: () => (el.textContent = o.v.toFixed(decimals)) }, t);
  };
  /** 元素在画布上的盒子（按 CSS 的 left/top/width/height 逐级累加，不受动画与显隐影响）。 */
  const box = (sel) => {
    const el = typeof sel === 'string' ? $(sel) : sel;
    const cs = getComputedStyle(el);
    const w = parseFloat(cs.width) || el.offsetWidth, h = parseFloat(cs.height) || el.offsetHeight;
    let x = 0, y = 0;
    for (let n = el; n && n.tagName !== 'SECTION' && n.id !== 'root'; n = n.parentElement) {
      const c = getComputedStyle(n);
      if (c.position === 'absolute' || c.position === 'relative') { x += parseFloat(c.left) || 0; y += parseFloat(c.top) || 0; }
    }
    return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
  };
  /** 锚点飞位：把 src 的中心移到 dst 的中心并缩放到 dst 的宽度，结束时同一刻交接显隐。 */
  const flyTo = (src, dst, t, opts = {}) => {
    const a = box(src), b = box(dst);
    const d = opts.duration ?? 0.8;
    if (opts.swap !== false) tl.set(dst, { opacity: 0 }, 0);
    const srcEl = typeof src === 'string' ? $(src) : src;
    let topEl = srcEl;
    while (topEl.parentElement && topEl.parentElement.tagName !== 'SECTION') topEl = topEl.parentElement;
    const sec = topEl.parentElement;
    if (sec) { tl.set(sec, { zIndex: 5 }, t); tl.set(sec, { zIndex: 'auto' }, t + d + 0.05); }
    tl.to(src, { x: b.cx - a.cx, y: b.cy - a.cy, scale: opts.scale ?? b.w / a.w, transformOrigin: '50% 50%', duration: d, ease: opts.ease ?? 'power3.inOut', ...(opts.vars || {}) }, t);
    if (opts.swap !== false) { tl.set(src, { opacity: 0 }, t + d); tl.set(dst, { opacity: 1 }, t + d); }
    return t + d;
  };
  /** 金色粒子聚合 / 散开（.particles 由 figures.js 生成） */
  const gather = (sel, t, d = 1.4) =>
    $$(`${sel} i`).forEach((el, i) =>
      tl.fromTo(el, { x: +el.dataset.dx, y: +el.dataset.dy, opacity: 0 }, { x: 0, y: 0, opacity: 1, duration: d, ease: 'power3.out' }, t + (i % 10) * 0.02),
    );
  const scatter = (sel, t, d = 0.6) =>
    $$(`${sel} i`).forEach((el) => tl.to(el, { x: -el.dataset.dx * 0.4, y: -el.dataset.dy * 0.4, opacity: 0, duration: d, ease: 'power2.in' }, t));
  /** 大字逐字出现（元素加 class="typer"），附键盘音 */
  const typeIn = (sel, t, per = 0.06, keyGain = 0.25) => {
    const chars = $$(`${sel} .ch`);
    tl.fromTo(chars, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.2, stagger: per }, t);
    chars.forEach((_, i) => i % 2 === 0 && sfx('key', t + i * per, keyGain, { seed: 300 + (i % 9) }));
  };
  /** 标签行聚焦：当前高亮，其余变暗 */
  const focusSlot = (prefix, k, t, n = 3) => {
    for (let i = 1; i <= n; i++)
      tl.to(`#${prefix}${i}`, { opacity: i === k ? 1 : 0.4, scale: i === k ? 1.06 : 1, color: i === k ? '#f6dca4' : 'rgba(243,234,216,.55)', duration: 0.3 }, t);
  };

  // 所有场景元素默认隐藏，由入场动画负责显示
  tl.set('section > *', { opacity: 0 }, 0);

  // 全局：散景漂移
  $$('#bokeh i').forEach((el, i) => {
    const p = 7 + (i % 5) * 1.7;
    loop(el, 0, S.total, p, { x: 0, y: 0, opacity: 0.75 }, { x: (i % 2 ? 1 : -1) * (20 + (i % 4) * 12), y: (i % 3 ? -1 : 1) * (18 + (i % 5) * 8), opacity: 1 });
  });
  // 字幕：打字机逐字出现
  $$('#subs .sub').forEach((el) => {
    const chars = el.querySelectorAll('.ch');
    tl.fromTo(chars, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.16, stagger: Math.min(0.045, 0.7 / chars.length), ease: 'power2.out' }, parseFloat(el.dataset.start));
  });

  // =================== 段落 1：标题卡 → 三枚图标链路 ===================
  tl.fromTo('#s1-rays', { opacity: 0 }, { opacity: 1, duration: 1.0 }, c(0) + 0.1);
  spin('#s1-rays', c(0) + 0.1, 8, 5);
  gather('#s1-pt', c(0) + 0.2);
  tl.fromTo('#s1-title', { opacity: 0, scale: 1.18 }, { opacity: 1, scale: 1, duration: 1.0, ease: 'power2.out' }, c(0) + 0.3);
  tl.fromTo('#s1-line', { opacity: 0, scaleX: 0 }, { opacity: 1, scaleX: 1, duration: 0.7, ease: 'power2.out' }, c(0) + 0.9);
  rise('#s1-l1', c(0) + 1.1, 0, 26);
  rise('#s1-l2', c(0) + 1.25, 0, 26);
  rise('#s1-l3', c(0) + 1.4, 0, 26);
  sfx('boom', c(0) + 0.35, 0.8);
  sfx('shimmer', c(0) + 0.9, 0.4);
  sfx('pop', c(0) + 1.1, 0.35, { f: 520 });
  sfx('pop', c(0) + 1.25, 0.35, { f: 600 });
  sfx('pop', c(0) + 1.4, 0.35, { f: 680 });

  // 句 1：三词收起，三枚图标滑入串成链路（标题常驻作锚点）
  out(['#s1-l1', '#s1-l2', '#s1-l3'], c(1) + 0.02, 0.25, { y: 20 });
  out('#s1-line', c(1) + 0.02, 0.3);
  rise('#s1-i1', c(1) + 0.25, -80, 40);
  rise('#s1-i2', c(1) + 0.38, 0, 50);
  rise('#s1-i3', c(1) + 0.51, 80, 40);
  tl.fromTo('#s1-ar1', { opacity: 0, scaleX: 0 }, { opacity: 1, scaleX: 1, duration: 0.35, transformOrigin: '0 50%' }, c(1) + 0.46);
  tl.fromTo('#s1-ar2', { opacity: 0, scaleX: 0 }, { opacity: 1, scaleX: 1, duration: 0.35, transformOrigin: '0 50%' }, c(1) + 0.59);
  loop('#s1-i1', c(1) + 0.85, 1.3, 0.65, { y: 0 }, { y: -10 });
  loop('#s1-i2', c(1) + 0.93, 1.3, 0.65, { y: 0 }, { y: -10 });
  loop('#s1-i3', c(1) + 1.01, 1.3, 0.65, { y: 0 }, { y: -10 });
  sfx('whoosh', c(1) + 0.02, 0.35, { dur: 0.6, seed: 11 });
  sfx('pop', c(1) + 0.3, 0.4, { f: 560 });
  sfx('pop', c(1) + 0.43, 0.4, { f: 620 });
  sfx('pop', c(1) + 0.56, 0.4, { f: 680 });
  sfx('whoosh', c(1) + 0.55, 0.3, { dur: 0.5, seed: 12 });

  // 转场 S1 → S2：三枚图标飞进提示注入流程面板
  const tB1 = e(1);
  out(['#s1-title', '#s1-rays', '#s1-ar1', '#s1-ar2'], tB1, 0.35);
  scatter('#s1-pt', tB1);
  tl.fromTo('#floor', { opacity: 0 }, { opacity: 1, duration: 0.8 }, tB1 + 0.1);
  flyTo('#s1-i1', '#s2-gate', tB1, { duration: 0.85 });
  flyTo('#s1-i2', '#s2-tool', tB1, { duration: 0.85 });
  flyTo('#s1-i3', '#s2-model', tB1, { duration: 0.85 });
  sfx('whoosh', tB1, 0.45, { dur: 0.9, seed: 13 });

  // =================== 段落 2：提示注入 流程面板 ===================
  tl.set(['#s2-doc', '#s2-c1', '#s2-inj', '#s2-ar1', '#s2-cm', '#s2-ar2', '#s2-ct', '#s2-ar3', '#s2-cg'], { opacity: 0 }, 0);
  tl.set(['#s2-ar1', '#s2-ar2', '#s2-ar3'], { scaleX: 0 }, 0);
  show('#s2-panel', tB1 + 0.15, 0.45);
  rise('#s2-sl1', tB1 + 0.55, 0, 24);
  rise('#s2-sl2', tB1 + 0.67, 0, 24);
  rise('#s2-sl3', tB1 + 0.79, 0, 24);
  sfx('pop', tB1 + 0.58, 0.3, { f: 500 });
  sfx('pop', tB1 + 0.7, 0.3, { f: 560 });
  sfx('pop', tB1 + 0.82, 0.3, { f: 620 });

  // 句 2：外部资料 → 夹带指令纸条混进来
  focusSlot('s2-sl', 1, c(2) + 0.05, 3);
  rise('#s2-doc', c(2) + 0.15, 0, 24);
  rise('#s2-c1', c(2) + 0.3, 0, 18);
  loop('#s2-doc', c(2) + 0.5, 1.4, 0.7, { scale: 1 }, { scale: 1.06 });
  tl.fromTo('#s2-ar1', { opacity: 0, scaleX: 0 }, { opacity: 1, scaleX: 1, duration: 0.3, transformOrigin: '0 50%' }, c(2) + 0.65);
  stamp('#s2-inj', c(2) + 0.85, -4);
  sfx('pop', c(2) + 0.18, 0.38, { f: 520 });
  sfx('tick', c(2) + 0.35, 0.3);
  sfx('whoosh', c(2) + 0.65, 0.28, { dur: 0.4, seed: 41 });
  sfx('stamp', c(2) + 0.87, 0.5);
  sfx('tick', c(2) + 1.45, 0.28);

  // 句 3：纸条滑进模型 → 模型照做 → 工具与数据 → 拦在外面
  focusSlot('s2-sl', 2, c(3) + 0.05, 3);
  tl.to('#s2-inj', { x: 230, duration: 0.8, ease: 'power2.inOut' }, c(3) + 0.1);
  loop('#s2-model', c(3) + 0.55, 1.6, 0.8, { scale: 1 }, { scale: 1.06 });
  pop('#s2-cm', c(3) + 0.55);
  tl.fromTo('#s2-ar2', { opacity: 0, scaleX: 0 }, { opacity: 1, scaleX: 1, duration: 0.3, transformOrigin: '0 50%' }, c(3) + 0.8);
  pop('#s2-ct', c(3) + 0.95);
  tl.fromTo('#s2-ar3', { opacity: 0, scaleX: 0 }, { opacity: 1, scaleX: 1, duration: 0.3, transformOrigin: '0 50%' }, c(3) + 1.05);
  pop('#s2-cg', c(3) + 1.15);
  loop('#s2-gate', c(3) + 1.1, 1.2, 0.6, { scale: 1 }, { scale: 1.06 });
  sfx('whoosh', c(3) + 0.1, 0.32, { dur: 0.6, seed: 42 });
  sfx('pop', c(3) + 0.58, 0.4, { f: 560 });
  sfx('pop', c(3) + 0.98, 0.4, { f: 620 });
  sfx('tick', c(3) + 1.0, 0.3);
  sfx('pop', c(3) + 1.18, 0.4, { f: 700 });
  sfx('tick', c(3) + 1.6, 0.3);
  sfx('blip', c(3) + 1.9, 0.28, { f: 880 });

  // 转场 S2 → S3：盾牌图标飞进防线控制台
  const tB2 = e(3);
  out(['#s2-panel', '#s2-model', '#s2-sl1', '#s2-sl2', '#s2-sl3'], tB2 - 0.05, 0.4);
  show('#s3-panel', tB2 + 0.15, 0.5);
  flyTo('#s2-gate', '#s3-icon', tB2, { duration: 0.85 });
  sfx('whoosh', tB2, 0.45, { dur: 0.9, seed: 16 });

  // =================== 段落 3：安全防线 控制台 ===================
  tl.set(['#s3-d1', '#s3-a1', '#s3-d2', '#s3-a2', '#s3-d3', '#s3-a3', '#s3-d4', '#s3-raw', '#s3-ar1', '#s3-mask', '#s3-ar2', '#s3-out', '#s3-audit'], { opacity: 0 }, 0);
  tl.set(['#s3-a1', '#s3-a2', '#s3-a3', '#s3-ar1', '#s3-ar2'], { scaleX: 0 }, 0);

  // 句 4：四道防线依次点亮：入口检测 → 提示护栏 → 输出审核 → 工具白名单
  tl.fromTo('#s3-glow', { opacity: 0, scale: 0.7 }, { opacity: 0.85, scale: 1, duration: 0.7, ease: 'power2.out' }, c(4) + 0.1);
  loop('#s3-glow', c(4) + 0.9, 2.0, 0.8, { scale: 1 }, { scale: 1.08 });
  loop('#s3-icon', c(4) + 0.25, 1.2, 0.6, { scale: 1 }, { scale: 1.06 });
  pop('#s3-d1', c(4) + 0.1);
  tl.fromTo('#s3-a1', { opacity: 0, scaleX: 0 }, { opacity: 1, scaleX: 1, duration: 0.25, transformOrigin: '0 50%' }, c(4) + 0.27);
  pop('#s3-d2', c(4) + 0.42);
  tl.fromTo('#s3-a2', { opacity: 0, scaleX: 0 }, { opacity: 1, scaleX: 1, duration: 0.25, transformOrigin: '0 50%' }, c(4) + 0.59);
  pop('#s3-d3', c(4) + 0.74);
  tl.fromTo('#s3-a3', { opacity: 0, scaleX: 0 }, { opacity: 1, scaleX: 1, duration: 0.25, transformOrigin: '0 50%' }, c(4) + 0.91);
  pop('#s3-d4', c(4) + 1.06);
  loop('#s3-icon', c(4) + 1.55, 1.0, 0.5, { scale: 1 }, { scale: 1.06 });
  loop('#s3-d4', c(4) + 1.5, 1.0, 0.5, { scale: 1 }, { scale: 1.06 });
  sfx('whoosh', c(4) + 0.05, 0.35, { dur: 0.6, seed: 51 });
  sfx('pop', c(4) + 0.13, 0.4, { f: 520 });
  sfx('tick', c(4) + 0.29, 0.3);
  sfx('pop', c(4) + 0.45, 0.4, { f: 580 });
  sfx('tick', c(4) + 0.61, 0.3);
  sfx('pop', c(4) + 0.77, 0.4, { f: 640 });
  sfx('tick', c(4) + 0.93, 0.3);
  sfx('pop', c(4) + 1.09, 0.4, { f: 700 });
  sfx('blip', c(4) + 1.52, 0.28, { f: 920 });

  // 句 5：敏感原文 → 已脱敏 → 可以出门；全程留痕可审计
  pop('#s3-raw', c(5) + 0.15);
  tl.fromTo('#s3-ar1', { opacity: 0, scaleX: 0 }, { opacity: 1, scaleX: 1, duration: 0.25, transformOrigin: '0 50%' }, c(5) + 0.32);
  pop('#s3-mask', c(5) + 0.5);
  tl.fromTo('#s3-ar2', { opacity: 0, scaleX: 0 }, { opacity: 1, scaleX: 1, duration: 0.25, transformOrigin: '0 50%' }, c(5) + 0.68);
  pop('#s3-out', c(5) + 0.86);
  loop('#s3-mask', c(5) + 1.1, 1.0, 0.5, { scale: 1 }, { scale: 1.06 });
  pop('#s3-audit', c(5) + 1.4);
  loop('#s3-audit', c(5) + 1.9, 1.0, 0.5, { scale: 1 }, { scale: 1.06 });
  sfx('pop', c(5) + 0.18, 0.38, { f: 480 });
  sfx('whoosh', c(5) + 0.32, 0.28, { dur: 0.35, seed: 53 });
  sfx('pop', c(5) + 0.53, 0.4, { f: 560 });
  sfx('tick', c(5) + 0.55, 0.3);
  sfx('whoosh', c(5) + 0.68, 0.28, { dur: 0.35, seed: 54 });
  sfx('pop', c(5) + 0.89, 0.4, { f: 680 });
  sfx('ding', c(5) + 1.1, 0.3);
  sfx('pop', c(5) + 1.43, 0.4, { f: 520 });
  sfx('tick', c(5) + 1.92, 0.28);

  // 转场 S3 → S4：盾牌图标飞到段落 4 顶部
  const tB3 = e(5);
  out(['#s3-panel', '#s3-glow'], tB3 - 0.05, 0.4);
  flyTo('#s3-icon', '#s4-icon', tB3, { duration: 0.85 });
  sfx('whoosh', tB3, 0.45, { dur: 0.9, seed: 17 });

  // =================== 段落 4：三张卡片 → 逐字大字 ===================
  // 句 6：三张大卡片依次弹出
  pop('#s4-c1', c(6) + 0.25);
  pop('#s4-c2', c(6) + 0.9);
  pop('#s4-c3', c(6) + 1.55);
  loop('#s4-c1 .ico', c(6) + 0.8, 1.6, 0.8, { y: 0 }, { y: -10 });
  loop('#s4-c2 .ico', c(6) + 1.45, 1.6, 0.8, { y: 0 }, { y: -10 });
  loop('#s4-c3 .ico', c(6) + 2.1, 1.6, 0.8, { y: 0 }, { y: -10 });
  sfx('pop', c(6) + 0.28, 0.45, { f: 540 });
  sfx('pop', c(6) + 0.93, 0.45, { f: 620 });
  sfx('pop', c(6) + 1.58, 0.45, { f: 700 });
  sfx('shimmer', c(6) + 0.4, 0.35);

  // 句 7：清场三卡 → 黑幕压暗 → 逐字大字
  out(['#s4-c1', '#s4-c2', '#s4-c3'], c(7) + 0.02, 0.38);
  tl.to('#s4-dim', { opacity: 1, duration: 0.45, ease: 'power1.inOut' }, c(7) + 0.15);
  loop('#s4-icon', c(7) + 0.1, 4.4, 1.1, { y: 0 }, { y: -10 });
  show('#s4-q', c(7) + 0.5, 0.08);
  typeIn('#s4-q', c(7) + 0.55, 0.13, 0.32);
  sfx('whoosh', c(7) + 0.02, 0.35, { dur: 0.6, seed: 18 });
  sfx('swell', c(7) + 1.9, 0.5);
  sfx('heartbeat', c(7) + 2.4, 0.55);

  tl.fromTo('#blackout', { opacity: 0 }, { opacity: 1, duration: 1.0, ease: 'power1.in' }, S.total - 1.05);

  window.__mainTimeline = tl;
  window.__SFX = SFX.sort((a, b) => a.t - b.t);
})();
