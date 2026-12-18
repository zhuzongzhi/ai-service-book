// 图形生成器（通用模板）：金线图标、散景、星空、碎片、代码之眼、代码雨等（纯确定性逻辑，加载即同步执行）
(function () {
  // 确定性伪随机（mulberry32）
  const rng = (seed) => () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // ---------- 金线图标（viewBox 0 0 200 200，描边取 currentColor） ----------
  const ICONS = {
    treadmill:
      '<rect x="18" y="150" width="164" height="20" rx="10"/><path d="M34 160 H166" stroke-dasharray="10 12"/>' +
      '<path d="M150 150 L168 62"/><rect x="128" y="34" width="62" height="34" rx="7"/><path d="M160 74 L108 96"/>' +
      '<path d="M26 170 V184 M174 170 V184"/>',
    dumbbell:
      '<rect x="18" y="72" width="18" height="56" rx="6"/><rect x="40" y="54" width="22" height="92" rx="6"/>' +
      '<path d="M62 100 H138" stroke-width="12"/><rect x="138" y="54" width="22" height="92" rx="6"/><rect x="164" y="72" width="18" height="56" rx="6"/>',
    factory:
      '<path d="M22 172 V100 L60 122 V100 L98 122 V100 L136 122 V172 Z"/><rect x="136" y="46" width="28" height="126"/>' +
      '<rect x="40" y="138" width="20" height="20"/><rect x="82" y="138" width="20" height="20"/><path d="M14 172 H186"/>',
    warehouse:
      '<path d="M22 92 L100 42 L178 92 V172 H22 Z"/><rect x="70" y="112" width="60" height="60"/><path d="M70 132 H130 M70 152 H130"/>',
    flame:
      '<path d="M100 22 C128 66 160 88 152 134 C144 170 114 182 100 182 C78 182 50 168 48 134 C46 104 70 94 78 66 C92 82 96 98 100 110 C112 88 110 56 100 22 Z"/>',
    scissors:
      '<g class="bl-a"><circle cx="56" cy="152" r="20"/><path d="M70 138 L156 30"/></g>' +
      '<g class="bl-b"><circle cx="144" cy="152" r="20"/><path d="M130 138 L44 30"/></g><circle cx="100" cy="94" r="4"/>',
    lock: '<path class="shackle" d="M68 96 V66 A32 32 0 0 1 132 66 V96"/><rect x="46" y="96" width="108" height="84" rx="12"/><path d="M100 128 V150"/>',
    shield: '<path d="M100 18 L170 44 V100 C170 146 140 170 100 186 C60 170 30 146 30 100 V44 Z"/><path d="M68 104 L92 128 L136 80"/>',
    sofa:
      '<rect x="34" y="62" width="132" height="62" rx="16"/><rect x="22" y="116" width="156" height="42" rx="12"/>' +
      '<rect x="8" y="92" width="28" height="72" rx="12"/><rect x="164" y="92" width="28" height="72" rx="12"/><path d="M36 164 V182 M164 164 V182"/>',
    bell: '<path d="M60 132 C60 82 70 52 100 52 C130 52 140 82 140 132 Z"/><path d="M46 132 H154"/><circle cx="100" cy="148" r="9"/><path d="M100 52 V34"/>',
    runner: '<circle cx="118" cy="38" r="16"/><path d="M110 64 L92 112 L120 140 L112 184 M92 112 L60 150 M108 70 L140 96 L166 84 M106 70 L72 84 L58 112"/>',
    arrow: '<path d="M20 100 H176 M140 64 L176 100 L140 136"/>',
    chip:
      '<rect x="50" y="50" width="100" height="100" rx="14"/><path d="M72 50V28 M100 50V28 M128 50V28 M72 150V172 M100 150V172 M128 150V172 M50 72H28 M50 100H28 M50 128H28 M150 72H172 M150 100H172 M150 128H172"/>' +
      '<text x="100" y="114" text-anchor="middle" font-size="40" font-weight="700" fill="currentColor" stroke="none" font-family="Noto Serif Latin, serif">AI</text>',
    gear: '<circle cx="100" cy="100" r="46"/><circle cx="100" cy="100" r="16"/><path stroke-width="18" d="M148.0 100.0 L166.0 100.0 M133.9 133.9 L146.7 146.7 M100.0 148.0 L100.0 166.0 M66.1 133.9 L53.3 146.7 M52.0 100.0 L34.0 100.0 M66.1 66.1 L53.3 53.3 M100.0 52.0 L100.0 34.0 M133.9 66.1 L146.7 53.3"/>',
    spray: '<rect x="66" y="84" width="64" height="100" rx="12"/><rect x="80" y="58" width="36" height="26" rx="5"/><path d="M116 66 H136 M150 52 L164 44 M152 66 H170 M150 80 L164 88"/>',
    cube: '<path d="M100 28 L168 64 L168 140 L100 176 L32 140 L32 64 Z" fill="#060608"/><path d="M32 64 L100 100 L168 64 M100 100 V176"/>',
    bank: '<path d="M18 72 L100 28 L182 72 Z"/><path d="M30 172 H170 M22 188 H178"/><path d="M50 86 V158 M84 86 V158 M116 86 V158 M150 86 V158"/>',
    server:
      '<rect x="40" y="8" width="120" height="184" rx="10"/><path d="M40 52 H160 M40 96 H160 M40 140 H160"/>' +
      '<circle cx="62" cy="30" r="5"/><circle cx="62" cy="74" r="5"/><circle cx="62" cy="118" r="5"/><circle cx="62" cy="162" r="5"/><path d="M90 30 H140 M90 74 H140 M90 118 H140 M90 162 H140"/>',
    drop: '<path d="M100 22 C130 70 156 100 156 132 A56 56 0 0 1 44 132 C44 100 70 70 100 22 Z"/>',
    bolt: '<path d="M116 16 L50 112 H100 L84 184 L152 86 H102 Z"/>',
    sprout: '<path d="M100 188 V92"/><path d="M100 124 C60 124 38 98 38 62 C76 62 100 86 100 124 Z"/><path d="M100 100 C140 100 162 74 162 38 C124 38 100 62 100 100 Z"/>',
    anchor:
      '<circle cx="100" cy="36" r="16"/><path d="M100 52 V180 M62 82 H138 M34 126 C38 160 68 180 100 180 C132 180 162 160 166 126 M34 126 L22 144 M34 126 L52 138 M166 126 L178 144 M166 126 L148 138"/>',
    paper: '<path d="M46 20 H130 L158 48 V182 H46 Z"/><path d="M130 20 V48 H158"/>',
    monitor: '<rect x="20" y="34" width="160" height="104" rx="10"/><path d="M84 138 L76 166 M116 138 L124 166 M58 168 H142"/>',
    laptop: '<rect x="40" y="46" width="120" height="82" rx="8"/><path d="M16 150 H184 L170 134 H30 Z"/>',
    lobster:
      '<ellipse cx="100" cy="114" rx="24" ry="38"/><path d="M100 152 L86 182 M100 152 L114 182 M100 152 V186"/><path d="M82 92 C58 82 48 60 56 40 M118 92 C142 82 152 60 144 40"/>' +
      '<path d="M56 40 C42 32 32 44 40 56 C48 64 60 58 56 40 Z M144 40 C158 32 168 44 160 56 C152 64 140 58 144 40 Z"/><path d="M92 78 L84 52 M108 78 L116 52 M78 108 H58 M78 124 H60 M122 108 H142 M122 124 H140"/>',
    tag: '<path d="M28 42 H112 L170 100 L112 158 H28 Z"/><circle cx="58" cy="100" r="10"/>',
    phone: '<rect x="62" y="20" width="76" height="160" rx="14"/><path d="M90 162 H110 M86 34 H114"/>',
    mail: '<rect x="24" y="52" width="152" height="100" rx="10"/><path d="M28 58 L100 112 L172 58"/>',
    calendar: '<rect x="30" y="44" width="140" height="124" rx="10"/><path d="M30 80 H170 M66 30 V58 M134 30 V58 M60 106 H76 M92 106 H108 M124 106 H140 M60 136 H76 M92 136 H108"/>',
    chat: '<path d="M30 50 H170 V138 H92 L60 168 V138 H30 Z"/><path d="M62 86 H138 M62 108 H116"/>',
    doc: '<path d="M50 20 H128 L156 48 V182 H50 Z"/><path d="M128 20 V48 H156 M72 88 H134 M72 112 H134 M72 136 H116"/>',
    contacts: '<circle cx="100" cy="76" r="30"/><path d="M44 172 C50 128 150 128 156 172"/>',
    mic: '<rect x="76" y="24" width="48" height="96" rx="24"/><path d="M50 98 C50 160 150 160 150 98 M100 146 V178 M72 178 H128"/>',
    robot: '<rect x="44" y="64" width="112" height="90" rx="20"/><circle cx="78" cy="106" r="10"/><circle cx="122" cy="106" r="10"/><path d="M82 134 H118 M100 64 V42 M44 104 H28 M156 104 H172"/><circle cx="100" cy="34" r="8"/>',
    cloud: '<path d="M56 150 H148 C172 150 186 132 184 112 C182 92 164 80 146 84 C140 58 116 44 92 50 C70 56 58 74 60 94 C38 94 22 110 24 126 C26 142 40 150 56 150 Z"/>',
    plane: '<path d="M20 112 L180 58 L148 152 L108 122 L90 160 L84 118 Z"/><path d="M84 118 L180 58"/>',
    coffee: '<path d="M40 78 H140 V132 C140 160 120 174 90 174 C60 174 40 160 40 132 Z"/><path d="M140 92 C170 92 170 132 140 132 M70 26 C60 40 80 50 70 64 M100 26 C90 40 110 50 100 64"/>',
    moon: '<path d="M130 30 C80 40 60 100 90 140 C110 166 150 170 176 150 C120 160 92 100 130 30 Z"/>',
    sun: '<circle cx="100" cy="100" r="34"/><path d="M100 30 V46 M100 154 V170 M30 100 H46 M154 100 H170 M50 50 L62 62 M138 138 L150 150 M50 150 L62 138 M138 62 L150 50"/>',
    check: '<circle cx="100" cy="100" r="70"/><path d="M66 102 L90 126 L136 78"/>',
    heart: '<path d="M100 170 C40 126 20 96 30 70 C40 44 76 38 100 66 C124 38 160 44 170 70 C180 96 160 126 100 170 Z"/>',
    plus: '<circle cx="100" cy="100" r="70"/><path d="M100 66 V134 M66 100 H134"/>',
    macmini: '<rect x="30" y="80" width="140" height="56" rx="16"/><path d="M60 146 H140"/><circle cx="150" cy="108" r="4"/>',
    idcard: '<rect x="24" y="48" width="152" height="104" rx="12"/><circle cx="70" cy="94" r="18"/><path d="M46 132 C50 116 90 116 94 132 M112 84 H156 M112 104 H156 M112 124 H140"/>',
    clock: '<circle cx="100" cy="100" r="70"/><path d="M100 56 V100 L132 118"/>',
    video: '<rect x="24" y="58" width="112" height="84" rx="12"/><path d="M136 88 L176 66 V134 L136 112 Z"/>',
    cart: '<path d="M24 40 H52 L72 132 H158 L176 70 H60"/><circle cx="84" cy="160" r="10"/><circle cx="148" cy="160" r="10"/>',
    graph:
      '<path class="edges" d="M88 92 L50 66 M112 92 L150 60 M90 110 L54 142 M110 110 L148 144 M100 86 V40 M50 66 L100 32 M150 60 L148 144"/>' +
      '<circle cx="100" cy="100" r="14"/><circle cx="44" cy="62" r="10"/><circle cx="156" cy="56" r="10"/><circle cx="48" cy="150" r="10"/><circle cx="154" cy="152" r="10"/><circle cx="100" cy="30" r="8"/>',
  };
  document.querySelectorAll('.ico[data-icon]').forEach((el) => {
    const sw = el.dataset.sw || 6;
    el.innerHTML = `<svg viewBox="0 0 200 200" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${ICONS[el.dataset.icon]}</svg>`;
  });
  // 大字/打字机：.typer 逐字拆分
  document.querySelectorAll('.typer').forEach((el) => {
    el.innerHTML = [...el.textContent].map((ch) => `<i class="ch">${ch}</i>`).join('');
  });

  // ---------- 仪表盘 ----------
  document.querySelectorAll('.gauge').forEach((el) => {
    let ticks = '';
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * (1 - i / 10);
      const x1 = 150 + Math.cos(a) * 112, y1 = 170 - Math.sin(a) * 112;
      const x2 = 150 + Math.cos(a) * (i % 5 ? 98 : 90), y2 = 170 - Math.sin(a) * (i % 5 ? 98 : 90);
      ticks += `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}"/>`;
    }
    el.innerHTML =
      `<svg viewBox="0 0 300 200" fill="none" stroke-linecap="round"><path d="M30 170 A120 120 0 0 1 270 170" stroke="rgba(226,189,120,.35)" stroke-width="10"/>` +
      `<path d="M30 170 A120 120 0 0 1 90 66" stroke="#d9583f" stroke-width="10"/><path d="M210 66 A120 120 0 0 1 270 170" stroke="#e2bd78" stroke-width="10"/>` +
      `<g stroke="rgba(243,234,216,.6)" stroke-width="3">${ticks}</g></svg><div class="needle"></div><div class="hub"></div>`;
  });

  // ---------- 全局散景光斑 ----------
  const bokeh = document.getElementById('bokeh');
  if (bokeh) {
    const r = rng(7);
    const palette = ['217,154,74', '240,192,112', '201,120,60', '120,140,200', '240,200,140'];
    let html = '';
    for (let i = 0; i < 26; i++) {
      const size = 70 + r() * 230;
      const c = palette[Math.floor(r() * palette.length)];
      const a = (0.06 + r() * 0.22).toFixed(2);
      html += `<i style="left:${(r() * 1920 - size / 2).toFixed(0)}px;top:${(r() * 1080 - size / 2).toFixed(0)}px;width:${size.toFixed(0)}px;height:${size.toFixed(0)}px;background:radial-gradient(circle,rgba(${c},${a}) 0%,rgba(${c},${(a * 0.6).toFixed(2)}) 45%,rgba(${c},0) 70%)"></i>`;
    }
    bokeh.innerHTML = html;
  }

  // ---------- 金色粒子（标题聚合用）：data-n 数量，data-w/h 目标区域 ----------
  document.querySelectorAll('.particles').forEach((el, k) => {
    const r = rng(100 + k);
    const n = +el.dataset.n || 60, w = +el.dataset.w || 800, h = +el.dataset.h || 200;
    let html = '';
    for (let i = 0; i < n; i++) {
      const s = 2 + r() * 5;
      html += `<i style="left:${(r() * w).toFixed(0)}px;top:${(r() * h).toFixed(0)}px;width:${s.toFixed(1)}px;height:${s.toFixed(1)}px" data-dx="${((r() - 0.5) * 1400).toFixed(0)}" data-dy="${((r() - 0.5) * 900).toFixed(0)}"></i>`;
    }
    el.innerHTML = html;
  });

  // ---------- 阵列：data-grid="列,行,间距X,间距Y"，data-item 为单元格 HTML 模板 ----------
  document.querySelectorAll('[data-grid]').forEach((el) => {
    const [cols, rows, gx, gy] = el.dataset.grid.split(',').map(Number);
    const tpl = el.querySelector('template').innerHTML;
    const extraFrom = +(el.dataset.extraFrom || Infinity);
    let html = '';
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        html += `<div class="cell${i >= extraFrom ? ' extra' : ''}" style="left:${x * gx}px;top:${y * gy}px">${tpl}</div>`;
      }
    el.innerHTML = html;
  });
  // 阵列里也可能有图标
  document.querySelectorAll('.cell .ico[data-icon]').forEach((el) => {
    el.innerHTML = `<svg viewBox="0 0 200 200" fill="none" stroke="currentColor" stroke-width="${el.dataset.sw || 8}" stroke-linecap="round" stroke-linejoin="round">${ICONS[el.dataset.icon]}</svg>`;
  });


  // ---------- 全局星空（只在画面中部，四角渐隐由 CSS 遮罩处理） ----------
  const stars = document.getElementById('stars');
  if (stars) {
    const r = rng(21);
    let html = '';
    for (let i = 0; i < 170; i++) {
      const s = 1 + r() * 2.6;
      html += `<i style="left:${(r() * 1920).toFixed(0)}px;top:${(r() * 900).toFixed(0)}px;width:${s.toFixed(1)}px;height:${s.toFixed(1)}px;opacity:${(0.3 + r() * 0.7).toFixed(2)}"></i>`;
    }
    stars.innerHTML = html;
  }

  // ---------- 玻璃/镜面碎片：按网格切成三角形，记录飞散方向 ----------
  document.querySelectorAll('.shards').forEach((el, k) => {
    const r = rng(300 + k);
    const w = +el.dataset.w || el.offsetWidth, h = +el.dataset.h || el.offsetHeight;
    const cols = +el.dataset.cols || 5, rows = +el.dataset.rows || 4;
    const pts = [];
    for (let y = 0; y <= rows; y++)
      for (let x = 0; x <= cols; x++) {
        const edge = x === 0 || y === 0 || x === cols || y === rows;
        pts.push([(x / cols) * w + (edge ? 0 : (r() - 0.5) * (w / cols) * 0.6), (y / rows) * h + (edge ? 0 : (r() - 0.5) * (h / rows) * 0.6)]);
      }
    const P = (x, y) => pts[y * (cols + 1) + x];
    let html = '';
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const tri = (r() > 0.5) ? [[P(x, y), P(x + 1, y), P(x + 1, y + 1)], [P(x, y), P(x + 1, y + 1), P(x, y + 1)]] : [[P(x, y), P(x + 1, y), P(x, y + 1)], [P(x + 1, y), P(x + 1, y + 1), P(x, y + 1)]];
        tri.forEach((t) => {
          const cx = (t[0][0] + t[1][0] + t[2][0]) / 3, cy = (t[0][1] + t[1][1] + t[2][1]) / 3;
          const dx = (cx - w / 2) * (1.2 + r() * 1.4), dy = (cy - h / 2) * (1.2 + r() * 1.4) - 120 * r();
          html += `<i class="shard" style="clip-path:polygon(${t.map((p) => `${p[0].toFixed(0)}px ${p[1].toFixed(0)}px`).join(',')});transform-origin:${cx.toFixed(0)}px ${cy.toFixed(0)}px" data-dx="${dx.toFixed(0)}" data-dy="${dy.toFixed(0)}" data-rot="${((r() - 0.5) * 120).toFixed(0)}"></i>`;
        });
      }
    el.innerHTML = html;
  });

  // ---------- 代码之眼：三圈旋转的字符 ----------
  document.querySelectorAll('.eye-rings').forEach((el, k) => {
    const r = rng(500 + k);
    const glyphs = '01{}<>/=;#$%&*+λΣΔ∞∂∫≠01010110';
    let html = '';
    [[150, 30], [205, 40], [258, 52]].forEach(([rad, n], ring) => {
      let ringHtml = '';
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 360;
        const ch = glyphs[Math.floor(r() * glyphs.length)];
        ringHtml += `<b style="transform:rotate(${a.toFixed(1)}deg) translateY(-${rad}px)">${ch}</b>`;
      }
      html += `<div class="ring r${ring}">${ringHtml}</div>`;
    });
    el.innerHTML = html;
  });

  // ---------- 代码雨 ----------
  document.querySelectorAll('.rain').forEach((el, k) => {
    const r = rng(700 + k);
    const glyphs = '01<>{}=+;λΣ#';
    const cols = +el.dataset.cols || 20;
    let html = '';
    for (let c = 0; c < cols; c++) {
      let txt = '';
      for (let i = 0; i < 18; i++) txt += glyphs[Math.floor(r() * glyphs.length)];
      html += `<span style="left:${((c + 0.5) / cols * 100).toFixed(1)}%;top:${(-r() * 300).toFixed(0)}px;opacity:${(0.25 + r() * 0.5).toFixed(2)}">${txt}</span>`;
    }
    el.innerHTML = html;
  });


  // ---------- 像素碎屑：data-n 个小方块，随机分布在 data-w × data-h 区域内 ----------
  document.querySelectorAll('.pixels').forEach((el, k) => {
    const r = rng(900 + k);
    const n = +el.dataset.n || 10, w = +el.dataset.w || 100, h = +el.dataset.h || 120;
    let html = '';
    for (let i = 0; i < n; i++) {
      const s = 8 + r() * 10;
      html += `<i style="left:${(r() * w).toFixed(0)}px;top:${(r() * h).toFixed(0)}px;width:${s.toFixed(0)}px;height:${s.toFixed(0)}px" data-dx="${((r() - 0.5) * 120).toFixed(0)}" data-dy="${(40 + r() * 90).toFixed(0)}"></i>`;
    }
    el.innerHTML = html;
  });

  // ---------- 字幕：逐字拆分，供打字机效果使用 ----------
  document.querySelectorAll('#subs .sub span').forEach((span) => {
    const walk = (node) => {
      [...node.childNodes].forEach((c) => {
        if (c.nodeType === 3) {
          const frag = document.createDocumentFragment();
          [...c.textContent].forEach((ch) => {
            const s = document.createElement('i');
            s.className = 'ch';
            s.textContent = ch;
            frag.appendChild(s);
          });
          node.replaceChild(frag, c);
        } else walk(c);
      });
    };
    walk(span);
  });
})();
