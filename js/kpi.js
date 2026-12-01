// Stat / KPI cards and count-up numbers, rebuilt from 21st.dev "Tweenly Chart KPI" (mirukullacode, MIT).
//
// 1. Count-up number (works on its own anywhere):
//      <span data-count-up="21"></span>          counts up from 0 the first time it's on screen
//      data-decimals="1"                         optional
//      CountUp.to(el, 24)                        later changes roll from the current number
//
// 2. KPI card:
//      KpiCard.render(el, {
//        title: 'Points', description: 'Arsenal · by matchday',
//        data: [{ label: 'MD1', value: 3 }, …],   oldest first
//        aggregate: 'last',                        'last' (running totals) | 'sum' | 'average'
//        delta: 'change',                          'change' (vs previous point) | 'percent' | a number | false
//        deltaLabel: (prev, last) => `since ${prev.label}`,
//        deltaStyle: 'arrow',                      'arrow' (▲2) | 'sign' (+2, for counts that only add up, like goals)
//        goal: 84, goalLabel: 'of last season's title-winning total',
//        sparkline: 'area',                        'area' | 'line' | 'bars'
//        trend: 'accent',                          'accent' | 'semantic' (green up, red down)
//        upIsGood: true,                           set false for stats like goals conceded
//        decimals: 0,
//      });
//    Re-render with new data (e.g. season change): call render again on the same element.

(() => {
  const EASE = [0.22, 1, 0.36, 1];
  const DURATION = 1.2;
  const COLORS = { accent: '#86B1EA', win: '#30D158', loss: '#FF453A', muted: '#8D94A0', track: 'rgb(255 255 255 / 0.08)', bg: '#1F2329' };
  const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canAnimate = () => !reduceMotion() && window.Motion;
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = (n, decimals = 0) => Number(n).toLocaleString('en-GB', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

  // Run fn once, the first time el is on screen.
  function whenVisible(el, fn) {
    const r = el.getBoundingClientRect();
    if (r.bottom > 0 && r.top < innerHeight && r.width > 0) { fn(); return; } // already on screen
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { io.disconnect(); fn(); }
    }, { threshold: 0.2 });
    io.observe(el);
  }

  // ---------- Count-up ----------

  function countTo(el, target, { decimals = Number(el.dataset.decimals || 0), duration = DURATION, delay = 0 } = {}) {
    const from = el._value ?? 0;
    el._anim?.stop();
    el._value = target;
    if (!canAnimate() || from === target) { el.textContent = fmt(target, decimals); return; }
    el._anim = Motion.animate(from, target, {
      duration, delay, ease: EASE,
      onUpdate: (v) => { el.textContent = fmt(v, decimals); },
    });
  }

  function setupCountUp(el) {
    const target = Number(el.dataset.countUp);
    el.textContent = fmt(0, Number(el.dataset.decimals || 0));
    el.setAttribute('aria-label', fmt(target, Number(el.dataset.decimals || 0)));
    whenVisible(el, () => countTo(el, target));
  }

  // ---------- Sparkline maths (the original's chart kit wasn't included, so this is ours) ----------

  // Smooth line through points that never overshoots (monotone cubic), so totals never look like they dip.
  function smoothPath(pts) {
    if (pts.length < 2) return pts.length ? `M${pts[0][0]},${pts[0][1]}` : '';
    const n = pts.length;
    const dx = []; const m = [];
    for (let i = 0; i < n - 1; i++) {
      dx[i] = pts[i + 1][0] - pts[i][0];
      m[i] = (pts[i + 1][1] - pts[i][1]) / dx[i];
    }
    const t = [m[0]];
    for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
    t[n - 1] = m[n - 2];
    let d = `M${pts[0][0]},${pts[0][1]}`;
    for (let i = 0; i < n - 1; i++) {
      const [x0, y0] = pts[i]; const [x1, y1] = pts[i + 1];
      const h = dx[i] / 3;
      d += `C${x0 + h},${y0 + t[i] * h} ${x1 - h},${y1 - t[i + 1] * h} ${x1},${y1}`;
    }
    return d;
  }

  let uid = 0;

  function render(host, opts) {
    const o = { aggregate: 'last', delta: 'change', sparkline: 'area', trend: 'accent', upIsGood: true, decimals: 0, sparkHeight: 72, ...opts };
    const values = o.data.map((d) => Number(d.value) || 0);
    const labels = o.data.map((d) => d.label);
    const n = values.length;
    const headline = !n ? 0 : o.aggregate === 'last' ? values[n - 1]
      : o.aggregate === 'average' ? values.reduce((a, b) => a + b, 0) / n
      : values.reduce((a, b) => a + b, 0);

    // Change pill
    let change = null; let changeText = '';
    if (typeof o.delta === 'number') change = o.delta;
    else if (o.delta === 'percent' && n > 1 && values[0]) change = ((values[n - 1] - values[0]) / Math.abs(values[0])) * 100;
    else if (o.delta === 'change' && n > 1) change = values[n - 1] - values[n - 2];
    if (change !== null) changeText = o.delta === 'percent' ? `${Math.abs(change).toFixed(1)}%` : fmt(Math.abs(change), o.decimals);
    const up = (change ?? 0) >= 0;
    const good = o.upIsGood ? up : !up;
    const lineColor = o.trend === 'semantic' ? (good ? COLORS.win : COLORS.loss) : COLORS.accent;
    const pillColor = o.trend === 'semantic' ? lineColor : change === 0 ? COLORS.muted : good ? COLORS.accent : COLORS.muted;
    const deltaLabel = o.deltaLabel && n > 1 ? o.deltaLabel(o.data[n - 2], o.data[n - 1]) : '';
    const id = `kpi${++uid}`;

    host.classList.add('kpi');
    host.innerHTML = `
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <h3 class="text-sm font-semibold text-ink">${esc(o.title)}</h3>
          ${o.description ? `<p class="mt-0.5 truncate text-xs text-muted">${esc(o.description)}</p>` : ''}
        </div>
        <span class="text-muted" aria-hidden="true"><svg viewBox="0 0 16 16" class="size-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 11.5 6 7.5l2.5 2.5L14 4.5M10 4.5h4v4"/></svg></span>
      </div>
      <div class="mt-4">
        <span class="kpi-value block font-display text-6xl font-extrabold leading-none tabular-nums text-ink" data-value="${headline}">${fmt(0, o.decimals)}</span>
        ${change !== null ? `
          <div class="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            <span class="kpi-pill inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums"
                  style="color:${pillColor};background:color-mix(in oklab, ${pillColor} 15%, transparent)">
              ${change === 0 ? 'No change' : o.deltaStyle === 'sign' ? `${up ? '+' : '−'}${changeText}` : `<svg viewBox="0 0 10 10" class="size-2.5 ${up ? '' : 'rotate-180'}" fill="currentColor" aria-hidden="true"><path d="M5 1.5 9 7.5H1z"/></svg>
              <span class="sr-only">${up ? 'up' : 'down'}</span>${changeText}`}
            </span>
            ${deltaLabel ? `<span class="text-muted">${esc(deltaLabel)}</span>` : ''}
          </div>` : ''}
      </div>
      <div class="kpi-spark relative mt-5 w-full" style="height:${o.sparkHeight}px"></div>
      ${n > 1 ? `<div class="mt-2 flex justify-between text-[11px] text-muted"><span>${esc(labels[0])}</span><span>${esc(labels[n - 1])}</span></div>` : ''}
      ${o.goal ? `
        <div class="mt-5">
          <div class="mb-2 flex items-baseline justify-between gap-3 text-xs text-muted">
            <span><span class="font-semibold tabular-nums text-ink">${Math.round((headline / o.goal) * 100)}%</span> ${esc(o.goalLabel || 'of goal')}</span>
            <span class="tabular-nums">${fmt(o.goal, o.decimals)}</span>
          </div>
          <div class="h-1.5 overflow-hidden rounded-full" style="background:${COLORS.track}">
            <div class="kpi-goal h-full w-0 rounded-full" style="background:${lineColor}" data-share="${Math.min(1, headline / o.goal)}"></div>
          </div>
        </div>` : ''}`;

    const valueEl = host.querySelector('.kpi-value');
    const spark = host.querySelector('.kpi-spark');
    const pill = host.querySelector('.kpi-pill');
    const goalBar = host.querySelector('.kpi-goal');

    // Draw the sparkline once we know its width.
    const draw = () => {
      const w = spark.clientWidth;
      if (!w || spark._w === w) return;
      spark._w = w;
      drawSpark(spark, { values, labels, w, h: o.sparkHeight, mode: o.sparkline, color: lineColor, id, decimals: o.decimals, title: o.title, still: host._shown });
    };
    draw();
    new ResizeObserver(draw).observe(spark);

    const reveal = () => {
      host._shown = true;
      // Keep the number continuous on re-render: roll from what's shown now.
      valueEl._value = host._lastValue ?? 0;
      countTo(valueEl, headline, { decimals: o.decimals });
      host._lastValue = headline;
      // The change pill pops in just after the number lands.
      if (pill && canAnimate()) {
        Motion.animate(pill, { opacity: [0, 1], scale: [0.6, 1], y: [4, 0] }, { type: 'spring', stiffness: 520, damping: 22, delay: DURATION * 0.55 });
      }
      if (goalBar) {
        const to = `${Number(goalBar.dataset.share) * 100}%`;
        if (canAnimate()) Motion.animate(goalBar, { width: ['0%', to] }, { duration: DURATION, delay: 0.1, ease: EASE });
        else goalBar.style.width = to;
      }
      spark._reveal?.();
    };

    if (host._shown) reveal();
    else whenVisible(host, reveal);
  }

  function drawSpark(box, { values, labels, w, h, mode, color, id, decimals, title, still }) {
    const n = values.length;
    if (!n) { box.innerHTML = ''; return; }
    const bars = mode === 'bars';
    let lo = Math.min(...values); let hi = Math.max(...values);
    if (bars) lo = Math.min(0, lo);
    else { const span = hi - lo || Math.abs(hi) || 1; lo -= span * 0.12; hi += span * 0.08; }
    if (hi === lo) hi = lo + 1;
    const padX = bars ? 0 : 4; const top = 5; const slot = w / n;
    const x = (i) => (bars ? slot * (i + 0.5) : n > 1 ? padX + (i / (n - 1)) * (w - padX * 2) : w / 2);
    const y = (v) => top + (1 - (v - lo) / (hi - lo)) * (h - top - (bars ? 0 : 2));
    const pts = values.map((v, i) => [x(i), y(v)]);
    const line = smoothPath(pts);
    const area = `${line}L${pts[n - 1][0]},${h}L${pts[0][0]},${h}Z`;

    const barsSvg = bars ? values.map((v, i) => {
      const bw = Math.max(2, slot * 0.62); const by = y(Math.max(v, lo)); const bh = Math.max(1.5, y(lo) - by);
      return `<rect class="kpi-bar" data-i="${i}" x="${x(i) - bw / 2}" y="${by}" width="${bw}" height="${bh}" rx="${Math.min(3, bw / 2)}"
                fill="${i === n - 1 ? color : `color-mix(in oklab, ${color} 42%, ${COLORS.track})`}" style="transform-box:fill-box;transform-origin:bottom"/>`;
    }).join('') : '';

    box.innerHTML = `
      <svg width="${w}" height="${h}" class="block overflow-visible" role="img" aria-label="${esc(title)}: ${labels.map((l, i) => `${l} ${fmt(values[i], decimals)}`).join(', ')}">
        <defs>
          <pattern id="${id}-dots" width="4" height="4" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" fill="${color}"/></pattern>
          <clipPath id="${id}-reveal"><rect class="kpi-clip" x="-8" y="-8" height="${h + 16}" width="${still ? w + 16 : 0}"/></clipPath>
        </defs>
        ${bars ? barsSvg : `
          <g clip-path="url(#${id}-reveal)">
            ${mode === 'area' ? `<g opacity="0.55"><path d="${area}" fill="${color}" opacity="0.1"/><path d="${area}" fill="url(#${id}-dots)" opacity="0.85"/></g>` : ''}
            <path d="${line}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          </g>
          <line class="kpi-guide" x1="0" x2="0" y1="0" y2="${h}" stroke="${COLORS.muted}" stroke-opacity="0.4" stroke-dasharray="2 3" visibility="hidden"/>
          <circle class="kpi-dot" cx="${pts[n - 1][0]}" cy="${pts[n - 1][1]}" r="3.5" fill="${color}" stroke="${COLORS.bg}" stroke-width="2" style="transform-box:fill-box;transform-origin:center;${still ? '' : 'transform:scale(0)'}"/>`}
      </svg>
      <div class="kpi-tip pointer-events-none absolute z-10 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs" hidden></div>`;

    const clip = box.querySelector('.kpi-clip');
    const dot = box.querySelector('.kpi-dot');
    const guide = box.querySelector('.kpi-guide');
    const tip = box.querySelector('.kpi-tip');

    // Reveal: the line draws left to right, then the end dot pops; bars grow up one by one.
    box._reveal = () => {
      if (!canAnimate()) {
        clip?.setAttribute('width', w + 16);
        if (dot) dot.style.transform = 'none';
        return;
      }
      if (bars) {
        box.querySelectorAll('.kpi-bar').forEach((b, i) => Motion.animate(b, { scaleY: [0, 1] }, { type: 'spring', stiffness: 260, damping: 26, delay: (i / n) * DURATION * 0.5 }));
        return;
      }
      Motion.animate(0, w + 16, { duration: DURATION * 0.9, ease: EASE, onUpdate: (v) => clip.setAttribute('width', v) });
      Motion.animate(dot, { scale: [0, 1] }, { type: 'spring', stiffness: 500, damping: 20, delay: DURATION * 0.85 });
    };
    if (still) box._reveal();

    // Scrub: hover (or arrow keys when focused) to see each point.
    box.tabIndex = 0;
    box.setAttribute('aria-label', `${title} by point. Use left and right arrow keys to read values.`);
    let cur = null;
    const show = (i) => {
      cur = i;
      if (i === null) {
        tip.hidden = true;
        guide?.setAttribute('visibility', 'hidden');
        dot?.setAttribute('cx', pts[n - 1][0]); dot?.setAttribute('cy', pts[n - 1][1]);
        box.querySelectorAll('.kpi-bar').forEach((b, bi) => b.setAttribute('fill', bi === n - 1 ? color : `color-mix(in oklab, ${color} 42%, ${COLORS.track})`));
        return;
      }
      const [px, py] = pts[i];
      if (bars) box.querySelectorAll('.kpi-bar').forEach((b, bi) => b.setAttribute('fill', bi === i ? color : `color-mix(in oklab, ${color} 42%, ${COLORS.track})`));
      else {
        guide.setAttribute('x1', px); guide.setAttribute('x2', px); guide.setAttribute('visibility', 'visible');
        dot.setAttribute('cx', px); dot.setAttribute('cy', py);
      }
      tip.innerHTML = `<span class="text-muted">${esc(labels[i])}</span> <span class="ml-1 font-semibold tabular-nums text-ink">${fmt(values[i], decimals)}</span>`;
      tip.hidden = false;
      const tw = tip.offsetWidth;
      tip.style.left = `${Math.max(0, Math.min(w - tw, px - tw / 2))}px`;
      tip.style.top = `${Math.max(-34, py - 40)}px`;
    };
    box.onpointermove = (e) => {
      const r = box.getBoundingClientRect(); const px = e.clientX - r.left;
      const i = bars ? Math.floor(px / slot) : Math.round(((px - padX) / Math.max(1, w - padX * 2)) * (n - 1));
      show(Math.max(0, Math.min(n - 1, i)));
    };
    box.onpointerleave = () => show(null);
    box.onblur = () => show(null);
    box.onkeydown = (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      const start = cur ?? n - 1;
      show(Math.max(0, Math.min(n - 1, start + (e.key === 'ArrowRight' ? 1 : -1))));
    };
  }

  document.querySelectorAll('[data-count-up]').forEach(setupCountUp);
  window.CountUp = { to: countTo, setup: setupCountUp };
  window.KpiCard = { render };
})();
