// Combobox (a dropdown you can type into), rebuilt from 21st.dev "Combobox" (halaska-studio),
// the same kit as the season switcher. Added: a crest or photo beside each option, accent-tolerant
// filtering, options that can be switched off (e.g. the team already picked on the other side),
// and the panel floats above the page so cards don't clip it.
//
//   const pick = Combobox.create(el, {
//     label: 'Team A',
//     placeholder: 'Pick a team',
//     options: [{ value: 57, label: 'Arsenal', crest: 'https://…' }, { value: 1, label: 'Saka', photos: [...] , sub: 'Arsenal' }],
//     value: 57,
//     onChange: (value, option) => {},
//   });
//   pick.setValue(64); pick.setDisabled([57]); pick.value

(() => {
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ø/gi, 'o').toLowerCase();
  const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const CHEVRON = '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="4,6 8,10 12,6"/></svg>';
  let uid = 0;

  function image(o, size) {
    if (o.crest) return window.Avatar ? Avatar.crest({ src: o.crest, name: o.label, size }) : '';
    if (o.photos) return window.Avatar ? Avatar.player({ name: o.label, photos: o.photos, size, tooltip: false }) : '';
    return '';
  }

  function create(host, opts) {
    const id = `combo-${++uid}`;
    const o = { placeholder: 'Select…', options: [], ...opts };
    let value = o.value ?? null;
    let disabled = new Set();
    let open = false;
    let query = '';
    let idx = 0;
    let filtered = [];

    host.innerHTML = `
      ${o.label ? `<label class="mb-1.5 block text-xs font-semibold text-muted" for="${id}">${esc(o.label)}</label>` : ''}
      <button type="button" id="${id}" class="combo-trigger flex h-12 w-full items-center gap-3 rounded-2xl px-4 text-left text-[15px]"
              role="combobox" aria-haspopup="listbox" aria-expanded="false" aria-controls="${id}-list">
        <span class="combo-value flex min-w-0 flex-1 items-center gap-3"></span>
        <span class="combo-chevron text-muted">${CHEVRON}</span>
      </button>`;
    const trigger = host.querySelector('.combo-trigger');
    const valueEl = host.querySelector('.combo-value');

    const pop = document.createElement('div');
    pop.className = 'combo-pop fixed z-[55] overflow-hidden rounded-2xl';
    pop.hidden = true;
    pop.innerHTML = `
      <div class="flex items-center gap-2 border-b border-line px-4">
        <i data-lucide="search" class="size-4 shrink-0 text-muted" aria-hidden="true"></i>
        <input class="combo-filter h-11 min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-muted"
               placeholder="Type to filter" aria-label="Filter ${esc(o.label || 'options')}" aria-controls="${id}-list" autocomplete="off" spellcheck="false">
      </div>
      <div id="${id}-list" class="combo-list max-h-64 overflow-y-auto overscroll-contain p-1.5" role="listbox" aria-label="${esc(o.label || 'Options')}"></div>`;
    document.body.append(pop);
    if (window.lucide) lucide.createIcons({ icons: lucide.icons, root: pop });
    const filter = pop.querySelector('.combo-filter');
    const list = pop.querySelector('.combo-list');

    function renderValue() {
      const sel = o.options.find((x) => x.value === value);
      valueEl.innerHTML = sel
        ? `${image(sel, 26)}<span class="truncate font-medium text-ink">${esc(sel.label)}</span>`
        : `<span class="text-muted">${esc(o.placeholder)}</span>`;
    }

    function renderList() {
      const q = norm(query).trim();
      filtered = o.options.filter((x) => !q || norm(`${x.label} ${x.sub || ''}`).includes(q));
      idx = Math.max(0, Math.min(idx, filtered.length - 1));
      // Skip past switched-off options when landing on one.
      if (filtered[idx] && disabled.has(filtered[idx].value)) idx = filtered.findIndex((x) => !disabled.has(x.value));
      list.innerHTML = filtered.length ? filtered.map((x, i) => {
        const off = disabled.has(x.value);
        return `<button type="button" id="${id}-opt-${i}" role="option" data-i="${i}" tabindex="-1"
                        aria-selected="${x.value === value}" ${off ? 'aria-disabled="true"' : ''}
                        class="combo-option flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm ${i === idx ? 'is-active' : ''}">
          ${image(x, 24)}
          <span class="flex min-w-0 flex-1 flex-col">
            <span class="truncate font-medium">${esc(x.label)}</span>
            ${x.sub || off ? `<span class="truncate text-xs text-muted">${off ? 'Already picked' : esc(x.sub)}</span>` : ''}
          </span>
          ${x.value === value ? '<span class="text-accent" aria-hidden="true">✓</span>' : ''}
        </button>`;
      }).join('') : `<p class="px-3 py-4 text-center text-sm text-muted">Nothing matches “${esc(query)}”.</p>`;
      filter.setAttribute('aria-activedescendant', filtered[idx] ? `${id}-opt-${idx}` : '');
    }

    function setActive(i, dir = 1) {
      if (!filtered.length) return;
      let n = Math.max(0, Math.min(filtered.length - 1, i));
      while (disabled.has(filtered[n]?.value) && n + dir >= 0 && n + dir < filtered.length) n += dir;
      if (disabled.has(filtered[n]?.value)) return;
      idx = n;
      list.querySelectorAll('.combo-option').forEach((b) => b.classList.toggle('is-active', Number(b.dataset.i) === idx));
      filter.setAttribute('aria-activedescendant', `${id}-opt-${idx}`);
      list.querySelector(`#${id}-opt-${idx}`)?.scrollIntoView({ block: 'nearest' });
    }

    function place() {
      const r = trigger.getBoundingClientRect();
      const below = innerHeight - r.bottom;
      const up = below < 300 && r.top > below;
      pop.style.left = `${r.left}px`;
      pop.style.width = `${Math.max(r.width, 240)}px`;
      pop.style.top = up ? '' : `${r.bottom + 6}px`;
      pop.style.bottom = up ? `${innerHeight - r.top + 6}px` : '';
      pop.style.transformOrigin = up ? 'bottom center' : 'top center';
    }

    function show() {
      if (open) return;
      open = true;
      query = '';
      filter.value = '';
      idx = Math.max(0, o.options.findIndex((x) => x.value === value));
      renderList();
      pop.hidden = false;
      place();
      trigger.setAttribute('aria-expanded', 'true');
      trigger.classList.add('is-open');
      // Scale in from the trigger (apple-design: grow from the source).
      if (!reduceMotion() && window.Motion) Motion.animate(pop, { opacity: [0, 1], scale: [0.96, 1], y: [-4, 0] }, { type: 'spring', bounce: 0, duration: 0.25 });
      filter.focus();
      setActive(idx);
    }

    function hide({ focusTrigger = true } = {}) {
      if (!open) return;
      open = false;
      trigger.setAttribute('aria-expanded', 'false');
      trigger.classList.remove('is-open');
      pop.hidden = true;
      if (focusTrigger) trigger.focus();
    }

    function choose(i) {
      const x = filtered[i];
      if (!x || disabled.has(x.value)) return;
      value = x.value;
      renderValue();
      hide();
      o.onChange?.(value, x);
    }

    trigger.addEventListener('click', () => (open ? hide() : show()));
    trigger.addEventListener('keydown', (e) => {
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !open) { e.preventDefault(); show(); }
    });
    filter.addEventListener('input', () => { query = filter.value; idx = 0; renderList(); });
    filter.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); setActive(idx + 1, 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(idx - 1, -1); }
      else if (e.key === 'Enter') { e.preventDefault(); choose(idx); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); hide(); }
      else if (e.key === 'Tab') hide({ focusTrigger: false });
    });
    list.addEventListener('click', (e) => { const b = e.target.closest('.combo-option'); if (b) choose(Number(b.dataset.i)); });
    list.addEventListener('pointermove', (e) => { const b = e.target.closest('.combo-option'); if (b && Number(b.dataset.i) !== idx) setActive(Number(b.dataset.i)); });
    document.addEventListener('pointerdown', (e) => { if (open && !pop.contains(e.target) && !trigger.contains(e.target)) hide({ focusTrigger: false }); });
    addEventListener('resize', () => open && place());
    addEventListener('scroll', (e) => { if (open && !pop.contains(e.target)) place(); }, true);

    renderValue();

    return {
      get value() { return value; },
      setValue(v) { value = v; renderValue(); },
      setDisabled(values) { disabled = new Set(values); if (open) renderList(); },
      setOptions(options) { o.options = options; renderValue(); if (open) renderList(); },
    };
  }

  window.Combobox = { create };
})();
