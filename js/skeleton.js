// Loading placeholders, rebuilt from 21st.dev "Skeleton Swap" (ddoemonn).
// Grey shapes hold the space while data loads, then cross-fade into the real content
// with no layout jump.
//
// Markup:
//   <div data-skeleton data-shape="rows" data-count="5" data-label="League table"></div>
// Shapes: "lines" (text bars, default), "rows" (circle + two bars, for tables and lists),
//         "block" (one big rounded block, for charts and images).
// Options (data-*): count, line-height (px), reserve (px height, or "auto" to fit content).
//
// Then, once the data is ready:
//   Skeleton.fill(el, '<p>…</p>')   // HTML string or a DOM node
//   Skeleton.reset(el)              // back to loading (e.g. when the season changes)

(() => {
  const DELAY = 120;        // wait before showing placeholders, so fast loads never flicker
  const MIN_VISIBLE = 380;  // once shown, keep them up long enough not to flash
  const SPRING = { type: 'spring', stiffness: 260, damping: 34, mass: 0.8 };
  const WIDTHS = [100, 93, 97, 88, 95, 91];
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const state = new WeakMap();

  const widthFor = (i, total) => (total > 1 && i === total - 1 ? 62 : WIDTHS[(i * 7 + 3) % WIDTHS.length]);

  function shapes(el) {
    const shape = el.dataset.shape || 'lines';
    const count = Number(el.dataset.count || 3);
    const lineHeight = Number(el.dataset.lineHeight || (shape === 'rows' ? 52 : 21));

    if (shape === 'block') {
      return '<div class="skeleton-bar h-full min-h-24 w-full rounded-2xl"></div>';
    }
    if (shape === 'rows') {
      return Array.from({ length: count }, (_, i) => `
        <div class="flex items-center gap-3" style="height:${lineHeight}px">
          <div class="skeleton-bar size-8 shrink-0 rounded-full"></div>
          <div class="skeleton-bar h-[10px] rounded-[5px]" style="width:${widthFor(i, count) * 0.45}%"></div>
          <div class="skeleton-bar ml-auto h-[10px] w-10 rounded-[5px]"></div>
        </div>`).join('');
    }
    return Array.from({ length: count }, (_, i) => `
      <div class="flex items-center" style="height:${lineHeight}px">
        <div class="skeleton-bar h-[9px] rounded-[5px]" style="width:${widthFor(i, count)}%"></div>
      </div>`).join('');
  }

  function reservedHeight(el) {
    if (el.dataset.reserve === 'auto') return null;
    if (el.dataset.reserve) return Number(el.dataset.reserve);
    const shape = el.dataset.shape || 'lines';
    if (shape === 'block') return 240;
    const count = Number(el.dataset.count || 3);
    const lineHeight = Number(el.dataset.lineHeight || (shape === 'rows' ? 52 : 21));
    return count * lineHeight;
  }

  function setup(el) {
    el.classList.add('relative', 'grid');
    el.setAttribute('aria-busy', 'true');
    const h = reservedHeight(el);
    if (h != null) {
      el.style.height = `${h}px`;
      el.classList.add('overflow-y-auto', 'overscroll-contain');
    }
    el.innerHTML = `
      <div class="skeleton-content col-start-1 row-start-1 min-w-0" style="opacity:0;transform-origin:top left;pointer-events:none"></div>
      <div class="skeleton-shapes pointer-events-none col-start-1 row-start-1 w-full self-start" aria-hidden="true" style="opacity:0"></div>
      ${el.dataset.label ? '<span role="status" class="sr-only"></span>' : ''}`;

    const s = { content: el.children[0], skel: el.children[1], status: el.querySelector('[role=status]'), shownAt: 0, timer: null, visible: false };
    state.set(el, s);
    showLater(el);

    // Let keyboard users scroll a reserved box if its content is taller than it.
    new ResizeObserver(() => {
      el.tabIndex = el.scrollHeight - el.clientHeight > 1 ? 0 : -1;
      if (el.tabIndex === -1) el.removeAttribute('tabindex');
    }).observe(el);
  }

  function animate(node, keyframes, options) {
    if (reduceMotion.matches || !window.Motion) {
      Object.entries(keyframes).forEach(([k, v]) => {
        const val = Array.isArray(v) ? v[v.length - 1] : v;
        if (k === 'opacity') node.style.opacity = val;
      });
      return Promise.resolve();
    }
    return Motion.animate(node, keyframes, options).finished;
  }

  function showLater(el) {
    const s = state.get(el);
    clearTimeout(s.timer);
    s.timer = setTimeout(() => {
      s.visible = true;
      s.shownAt = performance.now();
      s.skel.innerHTML = shapes(el);
      animate(s.skel, { opacity: [0, 1] }, SPRING);
      animate(s.content, { opacity: 0, scale: 0.99, filter: 'blur(4px)' }, SPRING);
      s.content.style.pointerEvents = 'none';
    }, DELAY);
  }

  function fill(el, html) {
    const s = state.get(el);
    if (!s) return;
    clearTimeout(s.timer);

    if (typeof html === 'string') s.content.innerHTML = html;
    else s.content.replaceChildren(html);

    const reveal = () => {
      el.setAttribute('aria-busy', 'false');
      if (s.status) s.status.textContent = `${el.dataset.label} loaded`;
      s.content.style.pointerEvents = '';
      animate(s.content, { opacity: 1, scale: 1, filter: 'blur(0px)' }, SPRING);
      if (s.visible) {
        s.visible = false;
        animate(s.skel, { opacity: 0, filter: 'blur(3px)' }, SPRING).then(() => {
          if (!s.visible) s.skel.innerHTML = '';
          s.skel.style.filter = '';
        });
      }
    };

    if (!s.visible) return reveal(); // data beat the delay: no placeholders at all
    const rest = Math.max(0, MIN_VISIBLE - (performance.now() - s.shownAt));
    s.timer = setTimeout(reveal, rest);
  }

  function reset(el) {
    const s = state.get(el);
    if (!s) return;
    el.setAttribute('aria-busy', 'true');
    if (s.status) s.status.textContent = '';
    showLater(el);
  }

  document.querySelectorAll('[data-skeleton]').forEach(setup);
  window.Skeleton = { fill, reset, setup };
})();
