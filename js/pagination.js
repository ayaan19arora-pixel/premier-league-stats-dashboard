// Pagination, rebuilt from 21st.dev "Pagination" (ddoemonn): a thumb that slides to the current page,
// page numbers that roll in from the direction you moved, and "1 … 4 5 6 … 42" for long ranges.
// Plus a "Showing 1–10 of 412 players" line (from anubra266's "Pagination with info").
//
// Just the control:
//   const p = Pagination.create(el, { count: 42, page: 1, label: 'Players pages', onChange: (page) => {} });
//   p.setPage(3); p.setCount(12); p.page
//
// A paged data table (sorts the full list, then shows one page; sorting jumps back to page 1):
//   const t = Pagination.table(el, { ...DataTable options, rows, pageSize: 10, noun: 'players' });
//   t.setRows(allRows)   // e.g. on season change (back to page 1); setRows(rows, { page: 3 }) keeps a page
// Optional: page (start page), onSortChange(sort) and onPageChange(page) to remember the view; t.sort, t.page.
// ← → move between pages while the control has focus.

(() => {
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const canAnimate = () => window.Motion && !reduceMotion.matches;
const THUMB = { type: 'spring', stiffness: 520, damping: 34, mass: 0.45 };
const ROLL = { duration: 0.18, ease: [0.23, 1, 0.32, 1] };
const GAP = 4;
const slotFor = (digits) => Math.max(34, 18 + digits * 8);
const chevron = (flip) => `<svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" ${flip ? 'style="transform:scaleX(-1)"' : ''}><path d="M4.75 2.75 8 6l-3.25 3.25" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

// Which page numbers to show, with gaps: always the first and last, and the pages either side of the current one.
function paginate(page, count, siblings = 1, boundaries = 1) {
  const total = 2 * boundaries + 2 * siblings + 3;
  if (count <= total) return range(1, count);
  if (page < boundaries + siblings + 2) return [...range(1, 2 * siblings + boundaries + 2), 'gap-r', ...range(count - boundaries + 1, count)];
  if (page > count - boundaries - siblings - 1) return [...range(1, boundaries), 'gap-l', ...range(count - 2 * siblings - boundaries - 1, count)];
  return [...range(1, boundaries), 'gap-l', ...range(page - siblings, page + siblings), 'gap-r', ...range(count - boundaries + 1, count)];
}

function create(host, { count = 1, page = 1, label = 'Pagination', onChange } = {}) {
  let n = Math.max(1, count);
  let cur = Math.min(Math.max(1, page), n);
  let last = cur;
  let shown = [];
  let thumbX = 0;

  host.innerHTML = `<nav class="pager" aria-label="${label}">
    <button type="button" class="pager-arrow" data-go="prev" aria-label="Previous page">${chevron(true)}</button>
    <div class="pager-track"><span class="pager-thumb" aria-hidden="true"></span><ol class="pager-list"></ol></div>
    <button type="button" class="pager-arrow" data-go="next" aria-label="Next page">${chevron(false)}</button>
    <span class="sr-only" role="status"></span>
  </nav>`;
  const nav = host.querySelector('.pager');
  const list = host.querySelector('.pager-list');
  const thumb = host.querySelector('.pager-thumb');
  const status = host.querySelector('[role=status]');
  let speak = null;

  function render(animate) {
    const items = paginate(cur, n);
    const slot = slotFor(String(n).length);
    const dir = cur >= last ? 1 : -1;
    list.style.gap = `${GAP}px`;
    list.innerHTML = items.map((it) => typeof it === 'number'
      ? `<li style="width:${slot}px"><button type="button" class="pager-page" data-page="${it}" aria-label="Page ${it}" ${it === cur ? 'aria-current="page"' : ''}><span>${it}</span></button></li>`
      : `<li style="width:${slot}px" class="pager-gap" aria-hidden="true">…</li>`).join('');

    // Numbers that changed in a slot roll in from the side you moved towards.
    if (animate && canAnimate()) {
      [...list.children].forEach((li, i) => {
        if (items[i] !== shown[i] && typeof items[i] === 'number') {
          Motion.animate(li.querySelector('span'), { opacity: [0, 1], x: [8 * dir, 0] }, ROLL);
        }
      });
    }
    shown = items;

    // The thumb slides to the current page's slot.
    const x = items.indexOf(cur) * (slot + GAP);
    thumb.style.width = `${slot}px`;
    // One writer for the thumb: animate a number and set the transform ourselves.
    thumb._anim?.stop();
    const paint = (v) => { thumbX = v; thumb.style.transform = `translateX(${v}px)`; };
    if (animate && canAnimate()) thumb._anim = Motion.animate(thumbX, x, { ...THUMB, onUpdate: paint });
    else paint(x);

    nav.querySelector('[data-go=prev]').setAttribute('aria-disabled', String(cur <= 1));
    nav.querySelector('[data-go=next]').setAttribute('aria-disabled', String(cur >= n));
    nav.hidden = n <= 1;

    clearTimeout(speak);
    speak = setTimeout(() => { status.textContent = `Page ${cur} of ${n}`; }, 500);
  }

  function go(p, { silent = false } = {}) {
    const next = Math.min(Math.max(1, p), n);
    if (next === cur) return;
    last = cur;
    cur = next;
    render(true);
    if (!silent) onChange?.(cur);
  }

  nav.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.getAttribute('aria-disabled') === 'true') return;
    if (b.dataset.go === 'prev') go(cur - 1);
    else if (b.dataset.go === 'next') go(cur + 1);
    else if (b.dataset.page) go(Number(b.dataset.page));
    // Keep focus on the button now showing the current page, so ← → keep working.
    nav.querySelector(`[data-page="${cur}"]`)?.focus({ preventScroll: true });
  });
  nav.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    go(cur + (e.key === 'ArrowRight' ? 1 : -1));
    nav.querySelector(`[data-page="${cur}"]`)?.focus({ preventScroll: true });
  });

  render(false);

  return {
    get page() { return cur; },
    setPage: (p) => go(p, { silent: true }),
    setCount(c, p = cur) {
      n = Math.max(1, c);
      last = cur;
      cur = Math.min(Math.max(1, p), n);
      render(false);
    },
  };
}

// ---------- A data table with pages ----------
function table(host, { rows = [], pageSize = 10, noun = 'rows', page: startPage = 1, onSortChange, onPageChange, ...tableOpts } = {}) {
  host.innerHTML = '<div class="pager-table"></div><div class="pager-footer"><p class="pager-info" aria-live="polite"></p><div class="pager-control"></div></div>';
  const info = host.querySelector('.pager-info');
  let all = rows;
  let sort = tableOpts.sort || tableOpts.defaultSort || null;
  let sorted = [];

  const pageRows = (p) => sorted.slice((p - 1) * pageSize, p * pageSize);
  const pages = () => Math.max(1, Math.ceil(sorted.length / pageSize));
  const fmt = (x) => x.toLocaleString('en-GB');

  function showInfo(p) {
    if (!sorted.length) { info.textContent = `No ${noun} to show`; return; }
    const from = (p - 1) * pageSize + 1;
    const to = Math.min(p * pageSize, sorted.length);
    const span = from === to ? fmt(from) : `${fmt(from)}–${fmt(to)}`;
    info.innerHTML = `Showing <strong>${span}</strong> of <strong>${fmt(sorted.length)}</strong> ${noun}`;
  }

  function show(p) {
    dt.setRows(pageRows(p));
    showInfo(p);
    onPageChange?.(p);
  }

  sorted = DataTable.sortRows(all, tableOpts.columns, sort);
  const first = Math.min(Math.max(1, startPage), pages());
  const dt = DataTable.create(host.querySelector('.pager-table'), {
    visibleRows: pageSize,
    ...tableOpts,
    rows: pageRows(first),
    onSortChange(next) {
      sort = next;
      sorted = DataTable.sortRows(all, tableOpts.columns, sort);
      onSortChange?.(sort);
      pager.setCount(pages(), 1);
      show(1);
    },
  });
  const pager = create(host.querySelector('.pager-control'), {
    count: pages(),
    page: first,
    label: `${tableOpts.label || 'Table'} pages`,
    onChange: show,
  });
  showInfo(first);

  return {
    setRows(next, { page = 1 } = {}) {
      all = next;
      sorted = DataTable.sortRows(all, tableOpts.columns, sort);
      const p = Math.min(Math.max(1, page), pages());
      pager.setCount(pages(), p);
      show(p);
    },
    get page() { return pager.page; },
    get sort() { return sort; },
  };
}

window.Pagination = { create, table, paginate };
})();
