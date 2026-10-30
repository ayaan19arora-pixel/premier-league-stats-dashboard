// Data table that combines three 21st.dev components:
//   1. "Sortable Table" (ddoemonn): click headers to sort; rows glide to their new place.
//   2. "Table" (micka_design): a soft highlight slides to the row nearest the mouse.
//   3. "Animate Table Motion" (tailwind-admin): rows rise in one by one on first show; photo and badge cells.
// Plus: the table scrolls inside its own box (headers stay put), the sorted column is highlighted,
// and a clicked row can be moved with the arrow keys (Home / End jump to the ends).
//
// Usage:
//   const t = DataTable.create(el, {
//     label: 'Top scorers',
//     rows,                              // array of plain objects
//     getRowId: (r) => r.fplCode,
//     columns: [
//       { id: 'player', header: 'Player', width: 'minmax(180px, 2fr)', value: (r) => r.name,
//         cell: (r) => DataTable.person({ name: r.name, sub: 'Man City', photos: [r.photoUrl, r.photoUrlFallback] }) },
//       { id: 'goals', header: 'Goals', width: '72px', align: 'end', numeric: true, value: (r) => r.goals },
//     ],
//     defaultSort: { columnId: 'goals', direction: 'desc' },
//     sort: { columnId: 'mins', direction: 'asc' },   // optional: start sorted differently (e.g. a remembered sort)
//     rowHeight: 56,
//     visibleRows: 8,                    // height of the scroll window, in rows
//     maxHeight: 'max(300px, calc(100dvh - 300px))',  // optional CSS height instead (e.g. to fit the window)
//     minWidth: 560,                     // below this width the table scrolls sideways
//   });
//   t.setRows(newRows);                  // e.g. when the season changes (rows re-reveal)
//   onSortChange: (sort) => {}           // optional: you sort and page the rows yourself (see js/pagination.js)
//   DataTable.sortRows(rows, columns, sort) sorts exactly like the table does.

(() => {
  const ROW_SPRING = { type: 'spring', stiffness: 520, damping: 34, mass: 0.45 };
  const STEP = 0.018;       // delay between rows when re-sorting
  const STEP_CAP = 8;
  const REVEAL_STEP = 0.04; // delay between rows on first reveal (the original used 0.25s)
  const REVEAL_CAP = 12;
  const SETTLE_MS = 380;
  const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canAnimate = () => !reduceMotion() && window.Motion;
  const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const ARROW = '<svg width="9" height="9" viewBox="0 0 10 10" fill="none" aria-hidden="true"><path d="M5 8.6V1.6M5 1.6 2.2 4.4M5 1.6l2.8 2.8" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  // ---------- Cell helpers (from "Animate Table Motion") ----------

  const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

  // Photo with fallbacks: each photo URL in turn, then initials.
  // Player cell: avatar (photo, then second photo, then initials) + name + subtitle.
  function person({ name, sub = '', photos = [] }) {
    return `<div class="flex min-w-0 items-center gap-3">
      ${window.Avatar ? Avatar.player({ name, photos, size: 36, tooltip: false }) : ''}
      <span class="flex min-w-0 flex-col">
        <span class="dt-strong truncate font-medium">${esc(name)}</span>
        ${sub ? `<span class="truncate text-xs text-muted">${sub}</span>` : ''}
      </span>
    </div>`;
  }

  // Small coloured pill. tone: 'accent' | 'silver' | 'win' | 'loss' | 'draw' | 'muted'
  function badge(text, tone = 'muted') {
    return window.Badge ? Badge.pill(text, { tone, size: 'sm' })
      : `<span class="inline-flex rounded-full px-2 py-0.5 text-[11px]">${esc(text)}</span>`;
  }

  // Sort rows the way the table does (empty values last, ties keep their original order).
  // Shared so pagination can sort the full list before slicing a page.
  function sortRows(rows, columns, sort) {
    const base = rows.map((row, i) => ({ row, i }));
    if (sort) {
      const col = columns.find((x) => x.id === sort.columnId);
      const value = (row) => (col?.value ? col.value(row) : null);
      const dir = sort.direction === 'asc' ? 1 : -1;
      base.sort((x, y) => {
        const a = value(x.row);
        const b = value(y.row);
        const ea = a === null || a === undefined || a === '';
        const eb = b === null || b === undefined || b === '';
        if (ea || eb) return ea && eb ? x.i - y.i : ea ? 1 : -1;
        const d = typeof a === 'number' && typeof b === 'number' ? a - b : collator.compare(String(a), String(b));
        return d === 0 ? x.i - y.i : d * dir;
      });
    }
    return base.map((x) => x.row);
  }

  // ---------- The table ----------

  function create(host, opts) {
    const o = { rowHeight: 52, visibleRows: 8, defaultSort: null, minWidth: 0, ...opts };
    const state = { rows: o.rows || [], sort: o.sort || o.defaultSort, active: null, selected: null, settle: null };
    const template = o.columns.map((c) => c.width || 'minmax(0, 1fr)').join(' ');
    const sortable = (c) => c.sortable !== false;

    host.innerHTML = `
      <div class="dt overflow-x-auto">
        <div role="table" aria-label="${esc(o.label)}" style="min-width:${o.minWidth}px">
          <div role="rowgroup">
            <div role="row" class="dt-head grid h-10 items-center gap-x-2 border-b border-line px-2" style="grid-template-columns:${template}">
              ${o.columns.map((c) => `
                <div role="columnheader" class="min-w-0" data-col="${c.id}">
                  ${sortable(c)
                    ? `<button type="button" class="dt-sort group flex h-8 w-full items-center gap-1.5 rounded-lg px-1.5 ${c.align === 'end' ? 'flex-row-reverse' : ''}" data-col="${c.id}">
                         <span class="truncate text-xs font-semibold">${esc(c.header)}</span>
                         <span class="dt-arrow shrink-0">${ARROW}</span>
                       </button>`
                    : `<span class="block truncate px-1.5 text-xs font-semibold text-muted ${c.align === 'end' ? 'text-right' : ''}">${esc(c.header)}</span>`}
                </div>`).join('')}
            </div>
          </div>
          <div role="rowgroup" class="dt-body relative overflow-y-auto overscroll-contain" tabindex="-1">
            <div class="dt-inner relative">
              <div class="dt-hover pointer-events-none absolute inset-x-0 top-0 rounded-xl" style="height:${o.rowHeight}px;opacity:0"></div>
              <div class="dt-lines pointer-events-none absolute inset-0"></div>
              <div class="dt-rows"></div>
            </div>
          </div>
        </div>
        <div role="status" aria-live="polite" class="sr-only"></div>
      </div>`;

    const body = host.querySelector('.dt-body');
    const inner = host.querySelector('.dt-inner');
    const rowsBox = host.querySelector('.dt-rows');
    const lines = host.querySelector('.dt-lines');
    const hover = host.querySelector('.dt-hover');
    const status = host.querySelector('[role=status]');
    const rowEls = new Map();
    let order = [];

    function computeOrder() {
      order = sortRows(state.rows, o.columns, state.sort).map((row) => String(o.getRowId(row)));
    }

    function rowHtml(row) {
      return o.columns.map((c, ci) => {
        const raw = c.value?.(row);
        const content = c.cell ? c.cell(row) : raw === null || raw === undefined || raw === '' ? '—' : esc(raw);
        return `<div role="cell" data-col="${c.id}" class="dt-cell min-w-0 truncate px-1.5 text-[14px] ${c.align === 'end' ? 'text-right' : ''} ${c.numeric ? 'tabular-nums' : ''} ${ci === 0 ? 'dt-first' : ''}">${content}</div>`;
      }).join('');
    }

    // Build or rebuild all rows (new data). Then place them, revealing on first show.
    function renderRows() {
      rowsBox.innerHTML = '';
      rowEls.clear();
      state.rows.forEach((row) => {
        const id = String(o.getRowId(row));
        const el = document.createElement('div');
        el.setAttribute('role', 'row');
        el.tabIndex = -1;
        el.className = 'dt-row absolute inset-x-0 top-0 grid items-center gap-x-2 px-2';
        el.style.height = `${o.rowHeight}px`;
        el.style.gridTemplateColumns = template;
        el.dataset.id = id;
        el.innerHTML = rowHtml(row);
        rowsBox.append(el);
        rowEls.set(id, el);
      });
      const n = state.rows.length || 1;
      inner.style.height = `${n * o.rowHeight}px`;
      body.style.maxHeight = o.maxHeight || `${o.visibleRows * o.rowHeight}px`;
      body.scrollTop = 0;
      lines.innerHTML = Array.from({ length: Math.max(0, state.rows.length - 1) }, (_, i) =>
        `<div class="absolute inset-x-2 border-t border-line" style="top:${(i + 1) * o.rowHeight}px"></div>`).join('');
      if (!rowEls.has(state.selected)) state.selected = null;
      computeOrder();
      place({ reveal: true });
      syncHeader();
      syncSelection();
    }

    // Put every row at its sorted position. Sorting glides; first show rises in.
    function place({ reveal = false } = {}) {
      order.forEach((id, index) => {
        const el = rowEls.get(id);
        const y = index * o.rowHeight;
        el.setAttribute('aria-rowindex', index + 2);
        el._anim?.stop();
        if (!canAnimate()) {
          el.style.transform = `translateY(${y}px)`;
          el.style.opacity = '1';
        } else if (reveal) {
          el.style.opacity = '0';
          el._anim = Motion.animate(el, { y: [y + 20, y], opacity: [0, 1] },
            { duration: 0.5, ease: 'easeOut', delay: Math.min(index, REVEAL_CAP) * REVEAL_STEP });
        } else {
          el._anim = Motion.animate(el, { y }, { ...ROW_SPRING, delay: Math.min(index, STEP_CAP) * STEP });
        }
      });
    }

    // Header arrow plus the bright, bold column for whatever is sorted.
    function syncHeader() {
      const sortedCol = state.sort?.columnId;
      host.querySelectorAll('[role=columnheader][data-col]').forEach((h) => {
        const col = h.dataset.col;
        const on = sortedCol === col;
        const dir = on ? (state.sort.direction === 'asc' ? 'ascending' : 'descending') : 'none';
        if (sortable(o.columns.find((c) => c.id === col))) h.setAttribute('aria-sort', dir);
        const btn = h.querySelector('.dt-sort');
        if (!btn) return;
        btn.classList.toggle('is-active', on);
        const arrow = btn.querySelector('.dt-arrow');
        const target = { rotate: dir === 'descending' ? 180 : 0, opacity: on ? 1 : 0, scale: on ? 1 : 0.72 };
        if (canAnimate()) Motion.animate(arrow, target, { type: 'spring', stiffness: 700, damping: 46, mass: 0.5 });
        else arrow.style.cssText = `opacity:${target.opacity};transform:rotate(${target.rotate}deg)`;
      });
      rowsBox.querySelectorAll('.dt-cell').forEach((cell) => {
        cell.classList.toggle('is-sorted', cell.dataset.col === sortedCol);
      });
    }

    function toggle(colId) {
      const c = o.columns.find((x) => x.id === colId);
      const first = c.numeric ? 'desc' : 'asc'; // stats: biggest first
      const second = first === 'desc' ? 'asc' : 'desc';
      const s = state.sort;
      state.sort = !s || s.columnId !== colId ? { columnId: colId, direction: first }
        : s.direction === first ? { columnId: colId, direction: second }
        : o.defaultSort && o.defaultSort.columnId !== colId ? o.defaultSort : null;

      // Paged tables: the owner sorts the full list and hands back the new page.
      if (o.onSortChange) {
        syncHeader();
        o.onSortChange(state.sort);
        return;
      }

      // Hide the divider lines while rows are moving, like the original.
      if (canAnimate()) {
        Motion.animate(lines, { opacity: 0 }, { duration: 0.12 });
        clearTimeout(state.settle);
        state.settle = setTimeout(() => Motion.animate(lines, { opacity: 1 }, { duration: 0.25 }), SETTLE_MS);
      }
      computeOrder();
      place();
      syncHeader();
      if (state.selected) keepInView(order.indexOf(state.selected));
      const h = o.columns.find((x) => x.id === state.sort?.columnId)?.header;
      status.textContent = state.sort ? `Sorted by ${h}, ${state.sort.direction === 'asc' ? 'ascending' : 'descending'}. ${state.rows.length} rows.`
        : `Original order restored. ${state.rows.length} rows.`;
    }

    // ---------- Selected row + arrow keys ----------

    function syncSelection() {
      rowEls.forEach((el, id) => {
        const on = id === state.selected;
        el.classList.toggle('is-selected', on);
        el.setAttribute('aria-selected', String(on));
        el.tabIndex = on ? 0 : -1;
      });
      // With nothing selected, Tab lands on the first row.
      if (!state.selected && order.length) rowEls.get(order[0]).tabIndex = 0;
    }

    // Scroll the table's own box (not the page) just enough to show the row.
    function keepInView(index) {
      const top = index * o.rowHeight;
      const bottom = top + o.rowHeight;
      let next = body.scrollTop;
      if (top < body.scrollTop) next = top;
      else if (bottom > body.scrollTop + body.clientHeight) next = bottom - body.clientHeight;
      if (next !== body.scrollTop) body.scrollTo({ top: next, behavior: reduceMotion() ? 'auto' : 'smooth' });
    }

    function select(id, { focus = true } = {}) {
      state.selected = id;
      syncSelection();
      const el = rowEls.get(id);
      if (focus) el.focus({ preventScroll: true });
      keepInView(order.indexOf(id));
    }

    rowsBox.addEventListener('click', (e) => {
      const row = e.target.closest('.dt-row');
      if (row) select(row.dataset.id);
    });

    body.addEventListener('keydown', (e) => {
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key) || !order.length) return;
      e.preventDefault();
      const i = state.selected ? order.indexOf(state.selected) : -1;
      const next = e.key === 'Home' ? 0
        : e.key === 'End' ? order.length - 1
        : e.key === 'ArrowDown' ? Math.min(order.length - 1, i + 1)
        : Math.max(0, i - 1);
      select(order[next]);
    });

    host.addEventListener('click', (e) => {
      const sortBtn = e.target.closest('.dt-sort');
      if (sortBtn) toggle(sortBtn.dataset.col);
    });

    // ---------- Proximity hover (from micka_design "Table") ----------
    let raf = null;
    body.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      const y = e.clientY;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = inner.getBoundingClientRect();
        const idx = Math.max(0, Math.min(state.rows.length - 1, Math.floor((y - r.top) / o.rowHeight)));
        if (idx === state.active) return;
        const first = state.active === null;
        state.active = idx;
        const id = order[idx];
        rowEls.forEach((el, rid) => el.classList.toggle('is-active', rid === id));
        const top = idx * o.rowHeight;
        if (!canAnimate()) {
          hover.style.transform = `translateY(${top}px)`;
          hover.style.opacity = '1';
        } else if (first) {
          // Appear in place (no slide from the top) when the mouse first enters.
          Motion.animate(hover, { y: [top, top], opacity: [0, 1] }, { duration: 0.08 });
        } else {
          Motion.animate(hover, { y: top, opacity: 1 }, { type: 'spring', duration: 0.08, bounce: 0 });
        }
      });
    });
    body.addEventListener('pointerleave', () => {
      cancelAnimationFrame(raf);
      state.active = null;
      rowEls.forEach((el) => el.classList.remove('is-active'));
      if (canAnimate()) Motion.animate(hover, { opacity: 0 }, { duration: 0.06 });
      else hover.style.opacity = '0';
    });

    renderRows();

    return {
      setRows(rows) {
        state.rows = rows;
        renderRows();
      },
    };
  }

  window.DataTable = { create, person, badge, sortRows };
})();
