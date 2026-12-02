// Standings page: the full league table for the chosen season, after any matchday.
// Worked out from the match results, so the Total, Home and Away tables and the form all follow
// the slider. Rows spring to their new places when the matchday or view changes.
// The view and matchday are kept in the address (?view=home&md=12).
(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0');
  const ROW = 52;
  const SPRING = { type: 'spring', bounce: 0, duration: 0.5 };
  const canAnimate = () => window.Motion && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const VIEWS = [['total', 'Total'], ['home', 'Home'], ['away', 'Away']];
  const compactQ = matchMedia('(max-width: 960px)');

  const url = new URLSearchParams(location.search);
  let view = VIEWS.some(([v]) => v === url.get('view')) ? url.get('view') : 'total';
  let wantedMd = Number(url.get('md')) || null; // only for the first draw
  let d = null;
  let slider = null;
  let season = null;
  let matches = [];      // this season's finished matches
  let lastMd = 0;
  let md = 0;
  const rowEls = new Map();

  async function getData() {
    if (d) return d;
    const [teams, all] = await Promise.all([
      getJson('data/clean/teams.json'),
      getJson('data/clean/matches.json'),
    ]);
    d = { teams: Object.fromEntries(teams.map((t) => [t.id, t])), matches: all };
    return d;
  }

  // ---------- The table after a matchday ----------
  function tableAt(upTo, type) {
    const rows = new Map();
    const row = (id) => {
      if (!rows.has(id)) rows.set(id, { teamId: id, p: 0, w: 0, dr: 0, l: 0, gf: 0, ga: 0, pts: 0, results: [] });
      return rows.get(id);
    };
    // Every club of the season appears, even before its first game in this view.
    matches.forEach((m) => { row(m.homeTeamId); row(m.awayTeamId); });
    matches
      .filter((m) => m.matchday <= upTo)
      .sort((a, b) => a.date.localeCompare(b.date))
      .forEach((m) => {
        const sides = [];
        if (type !== 'away') sides.push([m.homeTeamId, m.homeGoals, m.awayGoals]);
        if (type !== 'home') sides.push([m.awayTeamId, m.awayGoals, m.homeGoals]);
        sides.forEach(([id, f, a]) => {
          const r = row(id);
          r.p += 1; r.gf += f; r.ga += a;
          const res = f > a ? 'W' : f < a ? 'L' : 'D';
          if (res === 'W') { r.w += 1; r.pts += 3; } else if (res === 'D') { r.dr += 1; r.pts += 1; } else r.l += 1;
          r.results.push(res);
        });
      });
    const list = [...rows.values()];
    list.forEach((r) => { r.gd = r.gf - r.ga; r.form = r.results.slice(-5).reverse(); });
    // Ranked by points, goal difference, goals scored (same as the data pipeline), then name.
    list.sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf
      || d.teams[a.teamId].shortName.localeCompare(d.teams[b.teamId].shortName));
    list.forEach((r, i) => { r.pos = i + 1; });
    return list;
  }

  // ---------- Drawing ----------
  function setupShell() {
    $('standings').innerHTML = `
      <div class="standings-scroll" role="region" aria-label="League table" tabindex="0">
        <div class="standings-inner">
          <div class="standings-head standings-grid" aria-hidden="true">
            <span class="text-right">#</span><span></span><span>Club</span>
            <span class="text-right">P</span><span class="text-right">W</span><span class="text-right">D</span><span class="text-right">L</span>
            <span class="text-right">GF</span><span class="text-right">GA</span><span class="text-right">GD</span>
            <span class="text-right">Pts</span><span class="pl-2">Form</span>
          </div>
          <ol class="standings-rows" aria-label="Clubs in table order"></ol>
          <ol class="standings-phone" aria-label="Clubs in table order"></ol>
        </div>
      </div>`;
  }

  function draw({ animate = true } = {}) {
    const now = tableAt(md, view);
    const before = md > 1 ? tableAt(md - 1, view) : null;
    const prevPos = new Map((before || []).map((r) => [r.teamId, r.pos]));
    const box = $('standings').querySelector('.standings-rows');
    const phoneBox = $('standings').querySelector('.standings-phone');
    box.style.height = `${now.length * ROW}px`;
    box.classList.toggle('show-zones', view === 'total');
    box.style.setProperty('--bottom-line', `${(now.length - 3) * ROW}px`);
    phoneBox.classList.toggle('show-zones', view === 'total');

    // Drop rows for clubs not in this season.
    const ids = new Set(now.map((r) => r.teamId));
    [...rowEls.keys()].forEach((id) => { if (!ids.has(id)) { rowEls.get(id).remove(); rowEls.delete(id); } });

    if (compactQ.matches) {
      // Phone and tablet: one two-line card per club, so the table needs no sideways scrolling.
      phoneBox.innerHTML = now.map((r) => {
        const t = d.teams[r.teamId];
        const change = before && prevPos.has(r.teamId) ? prevPos.get(r.teamId) - r.pos : 0;
        const tip = change ? `data-tooltip="${change > 0 ? 'Up' : 'Down'} ${Math.abs(change)} ${Math.abs(change) === 1 ? 'place' : 'places'} since matchday ${md - 1}"` : '';
        return `<li>
          <a class="standings-card" href="teams.html?team=${t.id}&season=${season}" aria-label="${r.pos}. ${esc(t.shortName)}, ${r.pts} points from ${r.p} games, goal difference ${signed(r.gd)}. Form, newest first: ${r.form.map((x) => ({ W: 'win', D: 'draw', L: 'loss' }[x])).join(', ') || 'none'}">
            <span class="standings-card-top">
              <span class="standings-card-pos">${r.pos}</span>
              <span class="standings-card-change" ${tip}>${change ? Badge.delta(change) : ''}</span>
              <span class="standings-club">${Avatar.crest({ src: t.crest, name: t.shortName, size: 22 })}<span class="truncate font-medium">${esc(t.shortName)}</span></span>
              <span class="standings-card-pts">${r.pts}<span>pts</span></span>
            </span>
            <span class="standings-card-meta">
              <span><b>${r.p}</b> P</span>
              <span>GD <b>${signed(r.gd)}</b></span>
              <span class="standings-card-form">${r.form.length ? Badge.formRow(r.form) : ''}</span>
            </span>
          </a>
        </li>`;
      }).join('');
      Badge.icons(phoneBox);
    } else {
      phoneBox.innerHTML = '';
      now.forEach((r) => {
        const t = d.teams[r.teamId];
        let el = rowEls.get(r.teamId);
        const fresh = !el;
        if (fresh) {
          el = document.createElement('li');
          el.className = 'standings-row standings-grid';
          box.append(el);
          rowEls.set(r.teamId, el);
        }
        const change = before && prevPos.has(r.teamId) ? prevPos.get(r.teamId) - r.pos : 0;
        el.setAttribute('aria-label', `${r.pos}. ${t.shortName}, ${r.pts} points from ${r.p} games`);
        el.innerHTML = `
          <span class="text-right tabular-nums text-muted">${r.pos}</span>
          <span class="flex justify-center" ${change ? `data-tooltip="${change > 0 ? 'Up' : 'Down'} ${Math.abs(change)} ${Math.abs(change) === 1 ? 'place' : 'places'} since matchday ${md - 1}"` : ''}>${change ? Badge.delta(change) : ''}</span>
          <a class="standings-club" href="teams.html?team=${t.id}&season=${season}">
            ${Avatar.crest({ src: t.crest, name: t.shortName, size: 24 })}<span class="truncate font-medium">${esc(t.shortName)}</span>
          </a>
          <span class="text-right tabular-nums">${r.p}</span>
          <span class="text-right tabular-nums">${r.w}</span>
          <span class="text-right tabular-nums">${r.dr}</span>
          <span class="text-right tabular-nums">${r.l}</span>
          <span class="text-right tabular-nums text-muted">${r.gf}</span>
          <span class="text-right tabular-nums text-muted">${r.ga}</span>
          <span class="text-right tabular-nums">${signed(r.gd)}</span>
          <span class="text-right font-semibold tabular-nums">${r.pts}</span>
          <span class="pl-2">${r.form.length ? Badge.formRow(r.form) : ''}</span>`;
        const y = (r.pos - 1) * ROW;
        // Keep the DOM order the same as the table order, so screen readers and Tab follow it.
        box.append(el);
        if (fresh || !animate || !canAnimate()) {
          el._anim?.stop();
          el.style.transform = `translateY(${y}px)`;
          el._y = y;
        } else if (el._y !== y) {
          el._anim?.stop();
          el._anim = Motion.animate(el, { y: [el._y ?? y, y] }, SPRING);
          el._y = y;
        }
      });
      Badge.icons(box);
    }
    $('st-intro').textContent = md === lastMd
      ? (seasonDone() ? `How ${Season.label(season)} finished.` : `${Season.label(season)} so far, after matchday ${md}.`)
      : `${Season.label(season)} as it stood after matchday ${md}.`;
    document.querySelector('.standings-key').classList.toggle('hide-zones', view !== 'total');
  }

  const seasonDone = () => d.matches.filter((m) => m.season === season).every((m) => m.finished);

  // Cap the scroll box to a whole number of rows (plus the 40px header), so a row is never cut.
  function fitScroll() {
    const scroller = $('standings').querySelector('.standings-scroll');
    if (!scroller) return;
    if (compactQ.matches) { scroller.style.maxHeight = ''; return; }
    const avail = Math.max(320, innerHeight - 230);
    const rows = Math.max(6, Math.floor((avail - 40) / ROW));
    scroller.style.maxHeight = `${40 + rows * ROW}px`;
  }

  function saveView() {
    const next = new URL(location.href);
    view === 'total' ? next.searchParams.delete('view') : next.searchParams.set('view', view);
    md === lastMd ? next.searchParams.delete('md') : next.searchParams.set('md', md);
    history.replaceState(null, '', next);
  }

  // ---------- Controls ----------
  function setupViews() {
    $('view-filter').innerHTML = VIEWS.map(([v, label]) => `<button type="button" role="radio" class="pos-option" data-value="${v}">${label}</button>`).join('');
    const sync = () => $('view-filter').querySelectorAll('.pos-option').forEach((b) => {
      const on = b.dataset.value === view;
      b.setAttribute('aria-checked', on);
      b.tabIndex = on ? 0 : -1;
    });
    const set = (v) => { if (v === view) return; view = v; sync(); draw(); saveView(); };
    $('view-filter').addEventListener('click', (e) => { const b = e.target.closest('.pos-option'); if (b) set(b.dataset.value); });
    $('view-filter').addEventListener('keydown', (e) => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      const i = VIEWS.findIndex(([v]) => v === view);
      set(VIEWS[(i + step + VIEWS.length) % VIEWS.length][0]);
      $('view-filter').querySelector('[aria-checked="true"]').focus();
    });
    sync();
  }

  async function render() {
    const s = Season.get();
    await getData();
    if (s !== Season.get()) return;
    const seasonChanged = season !== s;
    season = s;
    matches = d.matches.filter((m) => m.season === season && m.finished);
    lastMd = Math.max(0, ...matches.map((m) => m.matchday));

    const empty = lastMd === 0;
    $('standings').hidden = empty;
    $('md-slider').hidden = empty;
    $('standings-empty').hidden = !empty;
    if (empty) {
      EmptyState.render($('standings-empty'), { title: 'No games played yet', description: 'The table appears after the first matchday.', icon: 'list-ordered' });
      return;
    }

    md = wantedMd && wantedMd >= 1 && wantedMd <= lastMd ? wantedMd : lastMd;
    wantedMd = null;
    if (!slider) {
      slider = Slider.create($('md-slider'), {
        label: 'Table after', min: 1, max: lastMd, value: md, showSteps: true,
        format: (v) => `Matchday ${v}${v === lastMd && !seasonDone() ? ' (latest)' : ''}`,
        onChange: (v) => { md = v; draw(); saveView(); },
      });
    } else {
      slider.setBounds({ min: 1, max: lastMd, value: md });
    }
    if (seasonChanged) { rowEls.forEach((el) => el.remove()); rowEls.clear(); }
    draw({ animate: !seasonChanged });
    fitScroll();
    saveView();
  }

  setupShell();
  setupViews();
  render();
  addEventListener('seasonchange', render);
  addEventListener('resize', fitScroll);
  compactQ.addEventListener('change', () => { if (season) draw({ animate: false }); fitScroll(); });
})();
