// Search (⌘K / Ctrl K), based on 21st.dev "Expanding Search Dock" (moumensoliman):
// a search button that expands into a full search bar with the page blurred behind it.
// Our additions:
//   - The bar grows out of the button that opened it (a circle that stretches into the bar)
//     and shrinks back into it on close (apple-design: anchor to the source, same path out).
//   - The page behind blurs, dims and steps back slightly, like an iOS sheet.
//   - A slate-blue border beam with a silver tail draws one fast lap as the bar lands, then loops slowly.
//   - Results (pages, teams, players) drop in one after another; typo- and accent-tolerant matching.
//
// Open from code with Search.open(triggerElement). Any element with [data-search-trigger] opens it.

(() => {
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
  const SHORTCUT = isMac ? '⌘K' : 'Ctrl K';
  const BAR_H = 56;
  const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canAnimate = () => !reduceMotion() && window.Motion;
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ø/gi, 'o').replace(/ß/g, 'ss').toLowerCase();

  const PAGES = [
    { name: 'Home', href: '/', icon: 'house' },
    { name: 'Standings', href: '/standings.html', icon: 'list-ordered' },
    { name: 'Teams', href: '/teams.html', icon: 'shield' },
    { name: 'Players', href: '/players.html', icon: 'user-round' },
    { name: 'Matches', href: '/matches.html', icon: 'calendar-days' },
    { name: 'Head-to-head', href: '/head-to-head.html', icon: 'swords' },
    { name: 'Scorers and stats', href: '/stats.html', icon: 'chart-column' },
    { name: 'Season comparison', href: '/seasons.html', icon: 'git-compare-arrows' },
  ];

  // ---------- Markup ----------
  const root = document.createElement('div');
  root.id = 'search';
  root.hidden = true;
  root.innerHTML = `
    <div class="search-backdrop fixed inset-0 z-50"></div>
    <div class="search-dialog fixed inset-0 z-50 pointer-events-none" role="dialog" aria-modal="true" aria-label="Search">
      <div class="search-bar pointer-events-auto absolute overflow-hidden">
        <div class="search-beam" aria-hidden="true"></div>
        <div class="search-inner relative flex h-full items-center gap-3 px-[18px]">
          <i data-lucide="search" class="search-icon size-5 shrink-0 text-muted" aria-hidden="true"></i>
          <input class="search-input h-full min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-muted"
                 type="text" placeholder="Search teams, players or pages" autocomplete="off" spellcheck="false"
                 role="combobox" aria-expanded="true" aria-controls="search-list" aria-autocomplete="list">
          <kbd class="search-kbd shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-muted">Esc</kbd>
        </div>
      </div>
      <div class="search-results pointer-events-auto absolute overflow-y-auto overscroll-contain rounded-3xl p-2" id="search-list" role="listbox" aria-label="Results"></div>
      <div class="sr-only" role="status" aria-live="polite"></div>
    </div>`;
  document.body.append(root);

  const backdrop = root.querySelector('.search-backdrop');
  const bar = root.querySelector('.search-bar');
  const inner = root.querySelector('.search-inner');
  const input = root.querySelector('.search-input');
  const list = root.querySelector('.search-results');
  const status = root.querySelector('[role=status]');
  const page = () => document.querySelectorAll('body > .flex > aside, body > .flex > main');
  if (window.lucide) lucide.createIcons({ icons: lucide.icons, root });

  // ---------- Data (loaded on first open) ----------
  let data = null;
  async function load() {
    if (data) return data;
    const [teams, players] = await Promise.all([
      fetch('/data/clean/teams.json').then((r) => r.json()),
      fetch('/data/clean/players.json').then((r) => r.json()),
    ]);
    const byId = Object.fromEntries(teams.map((t) => [t.id, t]));
    data = {
      teams: teams.map((t) => ({ kind: 'team', name: t.name, short: t.shortName, crest: t.crest, href: `/teams.html?team=${t.id}`, key: norm(`${t.name} ${t.shortName} ${t.tla}`) })),
      players: players.filter((p) => p.seasonsPlayed?.length).map((p) => ({
        kind: 'player', name: p.name, team: byId[p.currentTeamId ?? p.lastMatchTeamId]?.shortName || '', pos: p.positionGroup,
        photos: [p.photoUrl, p.photoUrlFallback], href: `/players.html?player=${p.fplCode}`,
        key: norm(`${p.name} ${p.displayName}`), current: p.inPremierLeague, minutes: p.minutes || 0,
      })),
    };
    return data;
  }

  // Score a result: whole-word starts beat "contains", which beats letters-in-order (forgives typos like "hland").
  function score(key, q) {
    if (!q) return 0;
    const words = key.split(/\s+/);
    if (key.startsWith(q)) return 100;
    if (words.some((w) => w.startsWith(q))) return 80;
    if (key.includes(q)) return 60;
    // Letters in order inside one word, e.g. "hland" → Haaland. Needs 3+ letters and a shared first letter.
    if (q.length < 3) return -1;
    const inOrder = (w) => { let i = 0; for (const ch of w) if (ch === q[i]) i++; return i === q.length; };
    return words.some((w) => w[0] === q[0] && inOrder(w)) ? 20 : -1;
  }

  function search(qRaw) {
    const q = norm(qRaw).trim();
    if (!q) {
      return [
        { title: 'Pages', items: PAGES.map((p) => ({ kind: 'page', ...p })) },
      ];
    }
    let best = {};
    const rank = (arr, extra = () => 0, limit, group) => {
      const hits = arr
        .map((x) => ({ x, s: score(x.key, q) }))
        .filter((r) => r.s >= 0)
        .sort((a, b) => b.s + extra(b.x) - (a.s + extra(a.x)))
        .slice(0, limit);
      best[group] = hits[0]?.s ?? -1;
      return hits.map((r) => r.x);
    };
    const pages = rank(PAGES.map((p) => ({ kind: 'page', ...p, key: norm(p.name) })), () => 0, 3, 'Pages');
    const teams = rank(data.teams, () => 0, 4, 'Teams');
    // Current Premier League players and those with more minutes rank a little higher.
    const players = rank(data.players, (p) => (p.current ? 10 : 0) + Math.min(10, p.minutes / 600), 7, 'Players');
    // The group with the strongest match comes first (ties: teams, players, pages).
    return [
      { title: 'Teams', items: teams },
      { title: 'Players', items: players },
      { title: 'Pages', items: pages },
    ].filter((g) => g.items.length).sort((a, b) => best[b.title] - best[a.title]);
  }

  // ---------- Results ----------
  let flat = [];
  let active = 0;

  function icon(it) {
    if (it.kind === 'team') return window.Avatar ? Avatar.crest({ src: it.crest, name: it.name, size: 28 }) : '';
    if (it.kind === 'player') return window.Avatar ? Avatar.player({ name: it.name, photos: it.photos, size: 32, tooltip: false }) : '';
    return `<span class="grid size-8 place-items-center rounded-xl bg-white/5 text-muted"><i data-lucide="${it.icon}" class="size-4" aria-hidden="true"></i></span>`;
  }

  function sub(it) {
    if (it.kind === 'team') return it.short !== it.name ? it.short : 'Team';
    if (it.kind === 'player') return [it.team, it.pos].filter(Boolean).join(' · ') + (it.current ? '' : ' · left the league');
    return 'Page';
  }

  function renderResults({ animate = false } = {}) {
    const groups = search(input.value);
    flat = groups.flatMap((g) => g.items);
    active = Math.min(active, Math.max(0, flat.length - 1));
    let n = 0;
    list.innerHTML = flat.length ? groups.map((g) => `
      <div class="search-group" role="group" aria-label="${g.title}">
        <p class="px-3 pb-1 pt-2 text-xs font-semibold text-muted">${g.title}</p>
        ${g.items.map((it) => {
          const i = n++;
          return `<a href="${esc(it.href)}" id="search-opt-${i}" role="option" data-i="${i}" aria-selected="${i === active}"
                     class="search-option flex items-center gap-3 rounded-2xl px-3 py-2">
            ${icon(it)}
            <span class="flex min-w-0 flex-1 flex-col">
              <span class="truncate text-[15px] font-medium text-ink">${esc(it.name)}</span>
              <span class="truncate text-xs text-muted">${esc(sub(it))}</span>
            </span>
            <kbd class="search-enter shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-muted">↵</kbd>
          </a>`;
        }).join('')}
      </div>`).join('')
      : `<p class="px-4 py-6 text-sm text-muted">No teams, players or pages match “${esc(input.value)}”. Try a surname or a club name.</p>`;
    input.setAttribute('aria-activedescendant', flat.length ? `search-opt-${active}` : '');
    status.textContent = flat.length ? `${flat.length} results` : 'No results';
    if (window.lucide) lucide.createIcons({ icons: lucide.icons, root: list });

    // Results drop in one after another (only on open, not on every keystroke).
    if (animate && canAnimate()) {
      list.querySelectorAll('.search-option, .search-group > p').forEach((el, i) => {
        Motion.animate(el, { opacity: [0, 1], y: [-8, 0] }, { type: 'spring', bounce: 0, duration: 0.35, delay: 0.05 + Math.min(i, 10) * 0.03 });
      });
    }
  }

  function setActive(i) {
    if (!flat.length) return;
    active = (i + flat.length) % flat.length;
    list.querySelectorAll('.search-option').forEach((el) => el.setAttribute('aria-selected', String(Number(el.dataset.i) === active)));
    input.setAttribute('aria-activedescendant', `search-opt-${active}`);
    list.querySelector(`#search-opt-${active}`)?.scrollIntoView({ block: 'nearest' });
  }

  // ---------- Geometry ----------
  function target() {
    const w = Math.min(640, innerWidth - 32);
    return { left: (innerWidth - w) / 2, top: Math.round(innerHeight * (innerWidth < 768 ? 0.08 : 0.16)), width: w, height: BAR_H };
  }

  function from(trigger) {
    const r = trigger?.getBoundingClientRect();
    if (r && r.width) {
      const size = Math.min(r.width, r.height, BAR_H);
      return { left: r.left + (r.width - size) / 2, top: r.top + (r.height - size) / 2, width: size, height: size };
    }
    const t = target();
    return { left: innerWidth / 2 - 22, top: t.top + 6, width: 44, height: 44 };
  }

  const px = (o) => ({ left: `${o.left}px`, top: `${o.top}px`, width: `${o.width}px`, height: `${o.height}px` });

  function placeResults() {
    const t = target();
    Object.assign(list.style, { left: `${t.left}px`, top: `${t.top + BAR_H + 10}px`, width: `${t.width}px`, maxHeight: `min(420px, ${innerHeight - t.top - BAR_H - 40}px)` });
  }

  // ---------- Open / close ----------
  let isOpen = false;
  let trigger = null;
  let running = [];
  const stopAll = () => { running.forEach((a) => a.stop?.()); running = []; };
  const run = (el, kf, opt) => { const a = Motion.animate(el, kf, opt); running.push(a); return a; };

  async function open(fromEl) {
    if (isOpen) return;
    isOpen = true;
    trigger = fromEl || document.querySelector('[data-search-trigger]');
    window.Tooltip?.hide();
    await load();
    stopAll();
    root.hidden = false;
    document.documentElement.classList.add('search-open');
    input.value = '';
    active = 0;
    placeResults();
    renderResults({ animate: true });
    const start = from(trigger);
    const end = target();
    bar.style.opacity = '1';
    bar.classList.remove('is-looping');
    bar.classList.add('is-drawing');

    if (!canAnimate()) {
      Object.assign(bar.style, px(end), { borderRadius: '28px' });
      backdrop.style.opacity = '1';
      inner.style.opacity = '1';
      list.style.opacity = '1';
      bar.classList.replace('is-drawing', 'is-looping');
      input.focus();
      return;
    }

    // 1. The button's circle lifts off and stretches into the bar (spring, no bounce: it just appeared).
    Object.assign(bar.style, px(start), { borderRadius: `${start.height / 2}px` });
    inner.style.opacity = '0';
    list.style.opacity = '0';
    run(backdrop, { opacity: [0, 1] }, { duration: 0.3 });
    page().forEach((el) => run(el, { scale: [1, 0.985], filter: ['blur(0px)', 'blur(2px)'] }, { duration: 0.4, ease: [0.22, 1, 0.36, 1] }));
    const grow = run(bar, { ...px(end), borderRadius: `${BAR_H / 2}px` }, { type: 'spring', bounce: 0.12, duration: 0.55 });
    // 2. Contents fade in as it widens; results follow once it has landed.
    run(inner, { opacity: [0, 1], x: [-10, 0] }, { duration: 0.25, delay: 0.18 });
    run(list, { opacity: [0, 1], y: [-6, 0] }, { duration: 0.25, delay: 0.3 });
    input.focus();
    // 3. The beam's fast first lap runs in CSS (.is-drawing); then it settles into a slow loop.
    grow.finished.then(() => { if (isOpen) bar.classList.replace('is-drawing', 'is-looping'); }).catch(() => {});
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    stopAll();
    const done = () => {
      if (isOpen) return;
      root.hidden = true;
      document.documentElement.classList.remove('search-open');
      bar.classList.remove('is-drawing', 'is-looping');
      page().forEach((el) => { el.style.transform = ''; el.style.filter = ''; });
      trigger?.focus?.({ preventScroll: true });
    };
    if (!canAnimate()) return done();
    // Same path out: contents fade, then the bar shrinks back into the button it came from.
    run(list, { opacity: 0, y: -6 }, { duration: 0.12 });
    run(inner, { opacity: 0 }, { duration: 0.1 });
    run(backdrop, { opacity: 0 }, { duration: 0.3, delay: 0.05 });
    page().forEach((el) => run(el, { scale: 1, filter: 'blur(0px)' }, { duration: 0.35, ease: [0.22, 1, 0.36, 1] }));
    const end = from(trigger);
    run(bar, { ...px(end), borderRadius: `${end.height / 2}px`, opacity: [1, 1, 0] }, { type: 'spring', bounce: 0, duration: 0.4 })
      .finished.then(done).catch(() => {});
  }

  // ---------- Events ----------
  input.addEventListener('input', () => { active = 0; renderResults(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(active + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
    else if (e.key === 'Enter' && flat[active]) { e.preventDefault(); location.href = flat[active].href; }
  });
  list.addEventListener('pointermove', (e) => {
    const opt = e.target.closest('.search-option');
    if (opt && Number(opt.dataset.i) !== active) setActive(Number(opt.dataset.i));
  });
  backdrop.addEventListener('click', close);
  root.querySelector('.search-dialog').addEventListener('pointerdown', (e) => { if (e.target.classList.contains('search-dialog')) close(); });
  root.querySelector('.search-kbd').addEventListener('click', close);

  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      isOpen ? close() : open();
    } else if (e.key === 'Escape' && isOpen) {
      e.preventDefault();
      close();
    } else if (e.key === 'Tab' && isOpen) {
      e.preventDefault(); // keep focus in the search box while it's open
      input.focus();
    }
  });
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-search-trigger]');
    if (t) { e.preventDefault(); open(t); }
  });
  addEventListener('resize', () => {
    if (!isOpen) return;
    Object.assign(bar.style, px(target()));
    placeResults();
  });

  window.Search = { open, close, shortcut: SHORTCUT };
})();
