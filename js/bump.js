// Bump chart, rebuilt from 21st.dev "Bump Chart" by starc007 (beui.dev): how items swap rank across
// periods, drawn as curved paths between rank dots, with hover tooltips and a legend that picks
// which items are shown. (The download only had the wrapper, so the plot, legend and tooltip are
// rebuilt from the component's description and demo.) Only the items switched on in the legend
// are drawn, so the chart stays calm; paths draw themselves in when they appear.
//
//   const chart = BumpChart.create(el, {
//     label: 'Club positions by season',
//     periods: ['2024/25', '2025/26', '2026/27'],
//     series: [{ id: 57, name: 'Arsenal', ranks: [2, 1, 2], color: '#E5484D', icon: crestUrl, href }],
//     maxRank: 20,                       // bottom of the scale
//     fit: true,                         // optional: scale to the shown items' ranks (min 8 rows)
//     height: 300,                       // optional with fit: plot height in px (rows share it)
//     visible: [57, 64],                 // ids switched on (default: the first five)
//     onChange: (visibleIds) => {},      // after the legend changes
//   });
//   chart.update({ periods, series, visible })   // e.g. different seasons picked
//   chart.setVisible(ids)
// A rank can be null (the item wasn't there that period): its path breaks there.

(() => {
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const canAnimate = () => window.Motion && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ordinal = (n) => {
    const s = ['th', 'st', 'nd', 'rd'];
    const v = n % 100;
    return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
  };
  const ROW = 19;
  const MIN_ROWS = 8;
  const PAD_TOP = 34;
  const PAD_LEFT = 34;
  const PAD_RIGHT = 132;   // room for the end labels
  const DOT = 10;

  function create(host, opts = {}) {
    let o = { label: '', periods: [], series: [], maxRank: 20, visible: null, onChange: null, ...opts };
    let visible = new Set(o.visible || o.series.slice(0, 5).map((s) => s.id));
    let focus = null;   // id lit by hover/focus
    const drawnBefore = new Set();

    host.classList.add('bump');
    host.innerHTML = `
      <div class="bump-plot-scroll"><div class="bump-plot" role="img"></div></div>
      <div class="bump-tip" role="status" aria-live="polite" hidden></div>
      <div class="bump-legend" role="group" aria-label="Choose what to show"></div>`;
    const plot = host.querySelector('.bump-plot');
    const tip = host.querySelector('.bump-tip');
    const legend = host.querySelector('.bump-legend');

    // ---------- Plot ----------
    function draw() {
      const width = Math.max(260, plot.clientWidth);
      const narrow = width < 520;
      const right = narrow ? 34 : PAD_RIGHT;
      const n = o.periods.length;
      const xs = o.periods.map((_, i) => PAD_LEFT + (n > 1 ? (i * (width - PAD_LEFT - right)) / (n - 1) : 0));
      const shown = o.series.filter((s) => visible.has(s.id));
      // Fit mode: the scale runs from 1 to the lowest shown rank, so a few clubs fill the space.
      const bottom = o.fit ? Math.min(o.maxRank, Math.max(MIN_ROWS, ...shown.flatMap((s) => s.ranks.filter((r) => r != null)))) : o.maxRank;
      const row = o.fit && o.height ? (o.height - PAD_TOP - 18) / (bottom - 1) : ROW;
      const y = (r) => PAD_TOP + (r - 1) * row;
      const height = PAD_TOP + (bottom - 1) * row + 18;
      const every = row < 13 ? 2 : 1;   // label every other rank when rows are tight

      const grid = Array.from({ length: bottom }, (_, i) => i + 1).map((r) => `
        ${r % every === 0 || r === 1 ? `<text class="bump-rank" x="${PAD_LEFT - 18}" y="${y(r)}" text-anchor="end" dominant-baseline="central">${r}</text>` : ''}
        <line class="bump-grid" x1="${PAD_LEFT - 6}" x2="${width - right + 6}" y1="${y(r)}" y2="${y(r)}" />`).join('');
      // On phone-width plots the first and last labels hug the edges and shrink, so "2026/27 so far" isn't clipped.
      const tiny = width < 380;
      const heads = o.periods.map((p, i) => {
        const edge = tiny && n > 1 ? (i === 0 ? 'start' : i === n - 1 ? 'end' : '') : '';
        const x = edge === 'start' ? Math.max(2, xs[i] - 16) : edge === 'end' ? Math.min(width - 2, xs[i] + 16) : xs[i];
        return `<text class="bump-period" x="${x}" y="14" text-anchor="${edge || 'middle'}"${tiny ? ' style="font-size:11px"' : ''}>${esc(p)}</text>`;
      }).join('');

      const lines = shown.map((s) => {
        const pts = s.ranks.map((r, i) => (r == null ? null : { x: xs[i], y: y(r), r, i }));
        // Curved segments between neighbouring periods; a null breaks the path.
        let d = '';
        for (let i = 1; i < pts.length; i += 1) {
          const a = pts[i - 1];
          const b = pts[i];
          if (!a || !b) continue;
          const mid = (b.x - a.x) / 2;
          d += `M${a.x},${a.y} C${a.x + mid},${a.y} ${b.x - mid},${b.y} ${b.x},${b.y} `;
        }
        const last = [...pts].reverse().find(Boolean);
        return `<g class="bump-series" data-id="${esc(s.id)}" style="--c:${s.color}">
          ${d ? `<path class="bump-path" d="${d.trim()}" />` : ''}
          ${pts.filter(Boolean).map((p) => `
            <g class="bump-point" data-id="${esc(s.id)}" data-i="${p.i}">
              <circle class="bump-dot" cx="${p.x}" cy="${p.y}" r="${DOT}" />
              <text class="bump-dot-text" x="${p.x}" y="${p.y}" text-anchor="middle" dominant-baseline="central">${p.r}</text>
            </g>`).join('')}
          ${last && !narrow ? `<g class="bump-end">
            ${s.icon ? `<image href="${esc(s.icon)}" x="${last.x + 16}" y="${last.y - 8}" width="16" height="16" preserveAspectRatio="xMidYMid meet" />` : ''}
            <text class="bump-end-name" x="${last.x + (s.icon ? 38 : 16)}" y="${last.y}" dominant-baseline="central">${esc(s.name)}</text>
          </g>` : ''}
        </g>`;
      }).join('');

      const hint = shown.length ? '' : `<text class="bump-hint" x="${(PAD_LEFT + width - right) / 2}" y="${height / 2}" text-anchor="middle">Pick clubs below to add them to the chart</text>`;
      plot.innerHTML = `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${heads}${grid}${lines}${hint}</svg>`;
      plot.setAttribute('aria-label', `${o.label}. ${shown.map((s) => `${s.name}: ${s.ranks.map((r, i) => `${o.periods[i]} ${r == null ? 'not there' : ordinal(r)}`).join(', ')}`).join('. ')}`);

      // New paths draw themselves in; ones already shown just appear.
      plot.querySelectorAll('.bump-series').forEach((g) => {
        const path = g.querySelector('.bump-path');
        const id = g.dataset.id;
        if (path && canAnimate() && !drawnBefore.has(id)) {
          const len = path.getTotalLength();
          path.style.strokeDasharray = `${len}`;
          path.style.strokeDashoffset = `${len}`;
          Motion.animate(path, { strokeDashoffset: [len, 0] }, { duration: 0.7, ease: [0.22, 1, 0.36, 1] })
            .then(() => { path.style.strokeDasharray = ''; path.style.strokeDashoffset = ''; });
          g.querySelectorAll('.bump-point').forEach((p, k) => Motion.animate(p, { opacity: [0, 1], scale: [0.6, 1] }, { type: 'spring', bounce: 0.2, duration: 0.4, delay: 0.1 + k * 0.12 }));
        }
        drawnBefore.add(id);
      });
      // Forget items that were switched off, so they draw in again when switched back on.
      const on = new Set([...visible].map(String));
      [...drawnBefore].forEach((id) => { if (!on.has(id)) drawnBefore.delete(id); });
      applyFocus();
    }

    function applyFocus() {
      plot.classList.toggle('has-focus', focus != null);
      plot.querySelectorAll('.bump-series').forEach((g) => {
        const on = String(g.dataset.id) === String(focus);
        g.classList.toggle('is-focus', on);
        if (on) g.parentNode.append(g); // in front
      });
      legend.querySelectorAll('.bump-chip').forEach((c) => c.classList.toggle('is-focus', String(c.dataset.id) === String(focus)));
    }

    // ---------- Tooltip ----------
    function showTip(point) {
      const s = o.series.find((x) => String(x.id) === point.dataset.id);
      const i = Number(point.dataset.i);
      if (!s) return;
      const prev = s.ranks[i - 1];
      const now = s.ranks[i];
      const move = prev != null && now != null ? prev - now : null;
      tip.innerHTML = `
        <span class="flex items-center gap-2 font-semibold">${s.icon ? `<img src="${esc(s.icon)}" alt="" class="size-4 object-contain">` : ''}${esc(s.name)}</span>
        <span class="block text-xs text-muted">${esc(o.periods[i])}: <b class="text-ink">${ordinal(now)}</b>${move ? `, ${move > 0 ? `up ${move}` : `down ${-move}`} from ${ordinal(prev)}` : ''}</span>`;
      tip.hidden = false;
      const hr = host.getBoundingClientRect();
      const pr = point.getBoundingClientRect();
      const left = Math.min(Math.max(8, pr.left - hr.left + pr.width / 2 - tip.offsetWidth / 2), hr.width - tip.offsetWidth - 8);
      tip.style.transform = `translate(${left}px, ${pr.top - hr.top - tip.offsetHeight - 10}px)`;
    }

    plot.addEventListener('pointerover', (e) => {
      const g = e.target.closest('.bump-series');
      if (g) { focus = g.dataset.id; applyFocus(); }
      const p = e.target.closest('.bump-point');
      if (p) showTip(p); else tip.hidden = true;
    });
    plot.addEventListener('pointerleave', () => { focus = null; tip.hidden = true; applyFocus(); });

    // ---------- Legend: one chip per item; click to show or hide ----------
    function buildLegend() {
      legend.innerHTML = o.series.map((s) => `
        <button type="button" class="bump-chip" data-id="${esc(s.id)}" aria-pressed="${visible.has(s.id)}" style="--c:${s.color}">
          <span class="bump-chip-swatch" aria-hidden="true"></span>
          ${s.icon ? `<img src="${esc(s.icon)}" alt="" class="size-4 object-contain" loading="lazy">` : ''}
          <span>${esc(s.name)}</span>
        </button>`).join('');
    }
    legend.addEventListener('click', (e) => {
      const c = e.target.closest('.bump-chip');
      if (!c) return;
      const s = o.series.find((x) => String(x.id) === c.dataset.id);
      if (visible.has(s.id)) visible.delete(s.id); else visible.add(s.id);
      c.setAttribute('aria-pressed', visible.has(s.id));
      focus = visible.has(s.id) ? s.id : null;
      draw();
      o.onChange?.([...visible]);
    });
    legend.addEventListener('pointerover', (e) => {
      const c = e.target.closest('.bump-chip');
      focus = c && visible.has(o.series.find((x) => String(x.id) === c.dataset.id)?.id) ? c.dataset.id : null;
      applyFocus();
    });
    legend.addEventListener('pointerleave', () => { focus = null; applyFocus(); });
    legend.addEventListener('focusin', (e) => { const c = e.target.closest('.bump-chip'); if (c) { focus = c.dataset.id; applyFocus(); } });
    legend.addEventListener('focusout', () => { focus = null; applyFocus(); });

    let lastWidth = 0;
    new ResizeObserver(() => {
      const w = plot.clientWidth;
      if (Math.abs(w - lastWidth) > 4) { lastWidth = w; draw(); }
    }).observe(plot);

    buildLegend();
    draw();

    return {
      update(next) {
        o = { ...o, ...next };
        if (next.visible) visible = new Set(next.visible);
        if (next.periods) drawnBefore.clear(); // a recolour alone doesn't replay the lines
        buildLegend();
        draw();
      },
      setVisible(ids) {
        visible = new Set(ids);
        buildLegend();
        draw();
        o.onChange?.([...visible]);
      },
      get visible() { return [...visible]; },
    };
  }

  window.BumpChart = { create };
})();
