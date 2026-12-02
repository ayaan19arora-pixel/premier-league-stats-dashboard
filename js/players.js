// Players page.
// No ?player= in the URL: a paged, sortable table of everyone who played in the chosen season,
// with position, club and name filters.
// With ?player=fplCode: the player's header, a match-by-match chart, season numbers with league rank,
// a match log and their career across the three seasons. One long page, redrawn on season change.
(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ø/gi, 'o').toLowerCase();
  const ordinal = (n) => {
    const s = ['th', 'st', 'nd', 'rd'];
    const v = n % 100;
    return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
  };
  const TZ = 'Europe/London';
  const dayMonth = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: 'numeric', month: 'short' });
  const POSITIONS = ['GK', 'DEF', 'MID', 'FWD'];
  const POSITION_NAMES = { GK: 'Goalkeeper', DEF: 'Defender', MID: 'Midfielder', FWD: 'Forward' };

  const code = Number(new URLSearchParams(location.search).get('player')) || null;
  let d = null;
  const matchFiles = {};

  async function getData() {
    if (d) return d;
    const [teams, players, seasons, stats, standings, matches] = await Promise.all([
      getJson('data/clean/teams.json'),
      getJson('data/clean/players.json'),
      getJson('data/clean/player_seasons.json'),
      getJson('data/clean/player_stats.json'),
      getJson('data/clean/standings.json'),
      getJson('data/clean/matches.json'),
    ]);
    d = {
      teams: Object.fromEntries(teams.map((t) => [t.id, t])),
      players: Object.fromEntries(players.map((p) => [p.fplCode, p])),
      seasons, stats, standings,
      matchById: Object.fromEntries(matches.map((m) => [m.id, m])),
    };
    return d;
  }
  const playerMatches = (season) => (matchFiles[season] ??= getJson(`data/clean/player_matches_${season}.json`));

  const team = (id) => d.teams[id] || { shortName: 'Unknown', crest: null };
  const crest = (id, size) => Avatar.crest({ src: team(id).crest, name: team(id).shortName, size });
  const seasonFinished = (season) => Object.values(d.matchById).filter((m) => m.season === season).every((m) => m.finished);

  // ======================================================================
  // All players
  // ======================================================================
  let paged = null;
  let narrowMode = false;
  let clubPick = null;
  const PAGE_SIZE = 50;
  const PAGE_PHONE = 20;
  const DEFAULT_SORT = { columnId: 'fpl', direction: 'desc' };
  const listCardsQ = matchMedia('(max-width: 960px)');
  let phoneShown = PAGE_PHONE;
  // The phone list keeps the same sort state as the table; the select picks a column,
  // the arrow flips it. These mirror the table's columns so DataTable.sortRows can sort it.
  const PHONE_SORTS = [['fpl', 'FPL points'], ['goals', 'Goals'], ['assists', 'Assists'], ['mins', 'Minutes'], ['xg', 'xG'], ['apps', 'Apps'], ['player', 'Name'], ['club', 'Club'], ['pos', 'Position']];
  const PHONE_SORT_COLUMNS = [
    { id: 'player', value: (r) => r.displayName || r.name },
    { id: 'club', value: (r) => r.team.shortName },
    { id: 'pos', value: (r) => POSITIONS.indexOf(r.positionGroup) },
    { id: 'apps', value: (r) => r.appearances },
    { id: 'mins', value: (r) => r.minutes },
    { id: 'goals', value: (r) => r.goals },
    { id: 'assists', value: (r) => r.assists },
    { id: 'xg', value: (r) => r.xG },
    { id: 'fpl', value: (r) => r.fplPoints },
  ];

  // The list view is kept in the address (?sort=goals&dir=desc&page=2&pos=FWD&club=65&q=haa),
  // so going back from a player, or the "All players" link, returns to the same sort, filters and page.
  const url = new URLSearchParams(location.search);
  const filters = {
    pos: POSITIONS.includes(url.get('pos')) ? url.get('pos') : 'all',
    club: Number(url.get('club')) || 0,
    q: url.get('q') || '',
  };
  filters.name = norm(filters.q.trim());
  const SORTABLE = ['player', 'club', 'pos', 'apps', 'mins', 'goals', 'assists', 'xg', 'fpl'];
  let sort = SORTABLE.includes(url.get('sort')) ? { columnId: url.get('sort'), direction: url.get('dir') === 'asc' ? 'asc' : 'desc' } : null;
  let page = Math.max(1, Number(url.get('page')) || 1);
  let restoring = !code; // the first draw keeps the page from the address

  function saveView() {
    const next = new URL(location.href);
    const set = (k, v) => (v ? next.searchParams.set(k, v) : next.searchParams.delete(k));
    const s = listCardsQ.matches ? sort : (paged?.sort || sort);
    const custom = s && (s.columnId !== DEFAULT_SORT.columnId || s.direction !== DEFAULT_SORT.direction);
    set('sort', custom ? s.columnId : '');
    set('dir', custom ? s.direction : '');
    set('page', page > 1 ? page : '');
    set('pos', filters.pos !== 'all' ? filters.pos : '');
    set('club', filters.club || '');
    set('q', filters.q.trim());
    history.replaceState(null, '', next);
    try { sessionStorage.setItem('players-list', next.search); } catch {}
  }

  // Link back to the list as the user left it (season follows the current one).
  function listHref(season) {
    let saved = '';
    try { saved = sessionStorage.getItem('players-list') || ''; } catch {}
    const back = new URLSearchParams(saved);
    back.delete('player');
    back.set('season', season);
    return `players.html?${back}`;
  }

  function setupFilters() {
    const options = [['all', 'All'], ...POSITIONS.map((p) => [p, p])];
    $('pos-filter').innerHTML = options.map(([v, label]) => `
      <button type="button" role="radio" class="pos-option" data-value="${v}" aria-checked="${v === filters.pos}"
        ${v === 'all' ? '' : `data-tooltip="${POSITION_NAMES[v]}s" data-tooltip-delay="300"`}>${label}</button>`).join('');
    $('pos-filter').addEventListener('click', (e) => {
      const b = e.target.closest('.pos-option');
      if (!b) return;
      setPos(b.dataset.value);
    });
    // Arrow keys move between the position buttons, like the season switcher.
    $('pos-filter').addEventListener('keydown', (e) => {
      const i = options.findIndex(([v]) => v === filters.pos);
      const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      setPos(options[(i + step + options.length) % options.length][0]);
      $('pos-filter').querySelector('[aria-checked="true"]').focus();
    });
    syncPos();

    let timer = null;
    $('name-filter').addEventListener('input', (e) => {
      clearTimeout(timer);
      timer = setTimeout(() => { filters.q = e.target.value; filters.name = norm(filters.q.trim()); phoneShown = PAGE_PHONE; applyFilters(); }, 120);
    });
    $('name-filter').value = filters.q;
    Badge.icons($('list-view'));
  }

  function setPos(v) {
    if (filters.pos === v) return;
    filters.pos = v;
    phoneShown = PAGE_PHONE;
    syncPos();
    applyFilters();
  }
  function syncPos() {
    $('pos-filter').querySelectorAll('.pos-option').forEach((b) => {
      const on = b.dataset.value === filters.pos;
      b.setAttribute('aria-checked', on);
      b.tabIndex = on ? 0 : -1;
    });
  }

  let allRows = [];

  function showList(season) {
    $('list-view').hidden = false;
    $('player-view').hidden = true;
    document.title = 'Players · Premier League Stats';
    phoneShown = PAGE_PHONE;

    allRows = d.seasons
      .filter((p) => p.season === season && p.minutes > 0)
      .map((p) => ({ ...p, photo: d.players[p.fplCode], team: team(p.lastTeamId) }));
    $('list-intro').textContent = `${allRows.length} players have played in the league in ${Season.label(season)}${seasonFinished(season) ? '' : ' so far'}.`;

    // Club dropdown: the season's clubs, plus "All clubs".
    const clubs = [...new Set(d.standings.filter((s) => s.season === season && s.type === 'total').map((s) => s.teamId))]
      .map((id) => team(id))
      .sort((a, b) => a.shortName.localeCompare(b.shortName));
    const clubOptions = [{ value: 0, label: 'All clubs' }, ...clubs.map((t) => ({ value: t.id, label: t.shortName, crest: t.crest }))];
    if (!clubs.some((t) => t.id === filters.club)) filters.club = 0;
    if (!restoring) page = 1; // a new season starts on page 1
    if (!clubPick) {
      clubPick = Combobox.create($('club-filter'), {
        label: 'Club', placeholder: 'All clubs', options: clubOptions, value: filters.club,
        onChange: (value) => { filters.club = Number(value) || 0; phoneShown = PAGE_PHONE; applyFilters(); },
      });
    } else {
      clubPick.setOptions(clubOptions);
      clubPick.setValue(filters.club);
    }
    applyFilters();
  }

  function filteredRows() {
    return allRows.filter((r) => (filters.pos === 'all' || r.positionGroup === filters.pos)
      && (!filters.club || r.teamIds.includes(filters.club))
      && (!filters.name || norm(`${r.name} ${r.displayName}`).includes(filters.name)));
  }

  // Phone list: one card per player, the FPL haul on the right, sort and "show more" below the filters.
  function renderPhone(rows) {
    const host = $('players-phone');
    const s = sort || DEFAULT_SORT;
    const sorted = DataTable.sortRows(rows, PHONE_SORT_COLUMNS, s);
    const shown = sorted.slice(0, phoneShown);
    const left = sorted.length - shown.length;
    const cards = shown.map((r) => {
      const name = r.displayName || r.name;
      return `<li class="phone-player">
        <a class="phone-player-link" href="players.html?player=${r.fplCode}&season=${Season.get()}">
          <span class="phone-player-top">
            ${Avatar.player({ name, photos: [r.photo?.photoUrl, r.photo?.photoUrlFallback], size: 40, tooltip: false })}
            <span class="phone-player-id">
              <span class="phone-player-name">${esc(name)}</span>
              <span class="phone-player-sub">${crest(r.lastTeamId, 14)}${esc(r.team.shortName)}<span class="phone-dot">·</span>${r.positionGroup}${r.teamIds.length > 1 ? `<span class="phone-dot">·</span>+${r.teamIds.length - 1}` : ''}</span>
            </span>
            <span class="phone-player-fpl"><span class="phone-player-fpl-n">${r.fplPoints}</span><span class="phone-player-fpl-l">FPL</span></span>
          </span>
          <span class="phone-player-meta"><span><b>${r.appearances}</b> apps</span><span><b>${r.goals}</b> G</span><span><b>${r.assists}</b> A</span><span><b>${r.xG.toFixed(1)}</b> xG</span></span>
        </a>
      </li>`;
    }).join('');

    host.innerHTML = `
      <div class="phone-list-bar">
        <label class="phone-list-label" for="phone-sort">Sort</label>
        <select id="phone-sort" class="phone-sort">
          ${PHONE_SORTS.map(([v, label]) => `<option value="${v}"${v === s.columnId ? ' selected' : ''}>${label}</option>`).join('')}
        </select>
        <button type="button" id="phone-dir" class="phone-dir" aria-label="Reverse sort order, currently ${s.direction === 'asc' ? 'low to high' : 'high to low'}" data-tooltip="Reverse order">${s.direction === 'asc' ? '↑' : '↓'}</button>
      </div>
      <ul class="phone-players">${cards}</ul>
      <div class="phone-list-foot">
        <span role="status" aria-live="polite">Showing <b>${shown.length}</b> of <b>${sorted.length}</b></span>
        ${left ? `<button type="button" id="phone-more" class="phone-more">Show ${Math.min(PAGE_PHONE, left)} more</button>` : ''}
      </div>`;
  }

  function setupPhone() {
    const host = $('players-phone');
    host.addEventListener('change', (e) => {
      if (e.target.id !== 'phone-sort') return;
      const columnId = e.target.value;
      sort = { columnId, direction: ['player', 'club', 'pos'].includes(columnId) ? 'asc' : 'desc' };
      phoneShown = PAGE_PHONE;
      saveView();
      renderPhone(filteredRows());
      document.getElementById('phone-sort')?.focus({ preventScroll: true });
    });
    host.addEventListener('click', (e) => {
      if (e.target.closest('#phone-dir')) {
        const s = sort || DEFAULT_SORT;
        sort = { ...s, direction: s.direction === 'asc' ? 'desc' : 'asc' };
        phoneShown = PAGE_PHONE;
        saveView();
        renderPhone(filteredRows());
        document.getElementById('phone-dir')?.focus({ preventScroll: true });
        return;
      }
      if (e.target.closest('#phone-more')) {
        phoneShown += PAGE_PHONE;
        renderPhone(filteredRows());
        document.getElementById('phone-more')?.focus({ preventScroll: true });
      }
    });
  }

  function applyFilters() {
    const rows = filteredRows();

    if (!restoring) page = 1; // new filters start on page 1
    const startPage = page;
    restoring = false;

    $('players-empty').hidden = rows.length > 0;
    if (!rows.length) {
      $('players-table').hidden = true;
      $('players-phone').hidden = true;
      EmptyState.render($('players-empty'), { title: 'No players match', description: 'Try another position or club, or clear the name box.', icon: 'users' });
      saveView();
      return;
    }
    if (listCardsQ.matches) {
      $('players-table').hidden = true;
      $('players-phone').hidden = false;
      renderPhone(rows);
      saveView();
      return;
    }
    $('players-phone').hidden = true;
    $('players-table').hidden = false;
    // Choose the 8-column, 10-row table when the card is too narrow for the full one
    // (the 1000px laptop, even with the rail expanded); otherwise the 50-row desktop table.
    const host = $('players-table');
    const narrow = host.clientWidth > 0 && host.clientWidth < 860;
    host.classList.toggle('dt-narrow', narrow);
    narrowMode = narrow;
    if (paged) { paged.setRows(rows, { page: startPage }); saveView(); return; }
    if (narrow && sort?.columnId === 'mins') sort = { ...DEFAULT_SORT };
    const colW = (wide, tight) => (narrow ? tight : wide);
    paged = Pagination.table($('players-table'), {
      label: 'All players', noun: 'players', rows,
      pageSize: narrow ? 10 : PAGE_SIZE, page: startPage,
      getRowId: (r) => r.fplCode, rowHeight: 56, minWidth: narrow ? 700 : 760,
      // The narrow laptop shows 10 whole rows and lets the page scroll; the wide desktop
      // keeps 50 rows in a window-height box.
      ...(narrow ? {} : { maxHeight: 'max(300px, calc(100dvh - 300px))' }),
      defaultSort: DEFAULT_SORT,
      sort: sort || DEFAULT_SORT,
      onSortChange: (next) => { sort = next; },
      onPageChange: (p) => {
        const moved = p !== page;
        page = p;
        saveView();
        // A new page starts at the top of the table, not wherever the old one was scrolled to.
        if (moved && $('players-table').getBoundingClientRect().top < 0) $('players-table').scrollIntoView({ block: 'start' });
      },
      columns: [
        {
          id: 'player', header: 'Player', width: colW('minmax(190px, 2.4fr)', 'minmax(150px, 2.4fr)'), value: (r) => r.displayName || r.name,
          cell: (r) => `<a class="squad-player-link" href="players.html?player=${r.fplCode}&season=${Season.get()}">${DataTable.person({ name: r.displayName || r.name, sub: esc(r.name !== r.displayName ? r.name : ''), photos: [r.photo?.photoUrl, r.photo?.photoUrlFallback] })}</a>`,
        },
        {
          id: 'club', header: 'Club', width: colW('minmax(130px, 1.2fr)', 'minmax(132px, 1.2fr)'), value: (r) => r.team.shortName,
          cell: (r) => `<span class="flex min-w-0 items-center gap-2">${crest(r.lastTeamId, 20)}<span class="truncate">${esc(r.team.shortName)}</span>${r.teamIds.length > 1 ? `<span class="text-xs text-muted" data-tooltip="Played for ${r.teamIds.length} clubs this season" data-tooltip-description="${esc(r.teamIds.map((id) => team(id).shortName).join(', '))}">+${r.teamIds.length - 1}</span>` : ''}</span>`,
        },
        { id: 'pos', header: 'Pos', width: colW('64px', '56px'), value: (r) => POSITIONS.indexOf(r.positionGroup), cell: (r) => DataTable.badge(r.positionGroup, 'muted') },
        { id: 'apps', header: 'Apps', width: colW('60px', '58px'), align: 'end', numeric: true, value: (r) => r.appearances },
        ...(narrow ? [] : [{ id: 'mins', header: 'Mins', width: '72px', align: 'end', numeric: true, value: (r) => r.minutes, cell: (r) => r.minutes.toLocaleString('en-GB') }]),
        { id: 'goals', header: 'Goals', width: colW('64px', '64px'), align: 'end', numeric: true, value: (r) => r.goals },
        { id: 'assists', header: 'Assists', width: colW('70px', '68px'), align: 'end', numeric: true, value: (r) => r.assists },
        { id: 'xg', header: 'xG', width: colW('60px', '56px'), align: 'end', numeric: true, value: (r) => r.xG, cell: (r) => r.xG.toFixed(1) },
        { id: 'fpl', header: 'FPL pts', width: colW('76px', '70px'), align: 'end', numeric: true, value: (r) => r.fplPoints },
      ],
    });
    saveView();
  }

  // ======================================================================
  // One player
  // ======================================================================
  let chart = null;
  let log = null;

  async function showPlayer(season) {
    $('list-view').hidden = true;
    $('player-view').hidden = false;
    $('back-link').href = listHref(season);
    const person = d.players[code];
    if (!person) return missing({ title: 'Player not found', description: 'This link points to a player who isn\'t in the data. Find them in the full list.', icon: 'users', action: { label: 'All players', href: listHref(season) } });
    document.title = `${person.displayName || person.name} · Players · Premier League Stats`;

    const ps = d.seasons.find((p) => p.season === season && p.fplCode === code && p.minutes > 0);
    if (!ps) {
      const played = d.seasons.filter((p) => p.fplCode === code && p.minutes > 0).map((p) => p.season).sort();
      const latest = played[played.length - 1];
      showProfile(person, null, season);
      return missing(played.length ? {
        title: `${person.displayName || person.name} didn't play in the league in ${Season.label(season)}`,
        description: `They played in ${played.map(Season.label).join(' and ')}. Switch season to see those numbers.`,
        icon: 'users',
        action: { label: `Show ${Season.label(latest)}`, href: `players.html?player=${code}&season=${latest}` },
        secondary: { label: 'All players', href: listHref(season) },
      } : {
        title: `${person.displayName || person.name} hasn't played a league minute yet`,
        description: 'They\'re in a squad but haven\'t played in these three seasons.',
        icon: 'users',
        action: { label: 'All players', href: listHref(season) },
      }, true);
    }

    $('player-missing').hidden = true;
    [...$('player-content').children].forEach((c) => { c.hidden = false; });
    showProfile(person, ps, season);
    numbers(ps, season);
    career(person);
    const matches = (await playerMatches(season)).filter((m) => m.fplCode === code).sort((a, b) => a.date.localeCompare(b.date));
    if (season !== Season.get()) return;
    matchChart(matches);
    matchLog(matches, season);
  }

  // keepProfile: show the header but hide the rest (player exists, but not this season).
  function missing(o, keepProfile = false) {
    [...$('player-content').children].forEach((c, i) => { c.hidden = !(keepProfile && i === 0); });
    if (!keepProfile) $('player-content').querySelector('#player-profile').hidden = true;
    $('player-missing').hidden = false;
    $('player-missing').innerHTML = '<div class="card"><div class="player-empty"></div></div>';
    EmptyState.render($('player-missing').querySelector('.player-empty'), o);
  }

  function age(dob) {
    if (!dob) return null;
    const b = new Date(dob);
    const n = new Date();
    return n.getFullYear() - b.getFullYear() - (n < new Date(n.getFullYear(), b.getMonth(), b.getDate()) ? 1 : 0);
  }

  function showProfile(person, ps, season) {
    const name = person.name;
    const parts = name.split(' ');
    const lines = parts.length > 1 ? [parts.slice(0, -1).join(' '), parts[parts.length - 1]] : [name];
    // Long first names (e.g. "Rúben dos Santos Gato Alves") read better as the short display name on line 2.
    if (person.displayName && !name.endsWith(person.displayName)) lines.splice(0, lines.length, parts[0], person.displayName);
    const clubId = ps?.lastTeamId ?? person.currentTeamId ?? person.lastMatchTeamId;
    const club = d.teams[clubId];
    const years = age(person.dateOfBirth);
    const finished = seasonFinished(season);
    Profile.render($('player-profile'), {
      lines,
      name,
      photos: [person.photoUrl, person.photoUrlFallback],
      watermark: club?.crest,
      meta: [
        club ? `<a href="teams.html?team=${club.id}&season=${season}" class="inline-flex items-center gap-2 rounded-full px-2 py-1 text-sm font-medium text-accent hover:bg-white/5">${Avatar.crest({ src: club.crest, name: club.shortName, size: 20 })}${esc(club.shortName)}</a>` : '',
        person.positionGroup ? Badge.pill(POSITION_NAMES[person.positionGroup] || person.positionGroup) : '',
        years ? Badge.pill(`Age ${years}`) : '',
        ps && !finished ? Badge.pill('Partial season', { tone: 'silver', icon: 'hourglass' }) : '',
      ].join(''),
      stats: ps ? (person.positionGroup === 'GK'
        ? [{ label: 'Apps', value: ps.appearances }, { label: 'Clean sheets', value: ps.cleanSheets }, { label: 'Saves', value: ps.saves }, { label: 'FPL points', value: ps.fplPoints }]
        : [{ label: 'Goals', value: ps.goals }, { label: 'Assists', value: ps.assists }, { label: 'Apps', value: ps.appearances }, { label: 'FPL points', value: ps.fplPoints }])
        : [],
    });
    Badge.icons($('player-profile'));
  }

  // ---------- Match chart: FPL points per match, with goal and assist markers ----------
  function matchChart(matches) {
    const cats = matches.map((m) => `MD${m.matchday}`);
    const annotations = [];
    matches.forEach((m, i) => {
      let lift = -6;
      if (m.goals) { annotations.push(marker(cats[i], m.fplPoints, `${m.goals > 1 ? m.goals : ''}G`, 'goal', lift)); lift -= 24; }
      if (m.assists) annotations.push(marker(cats[i], m.fplPoints, `${m.assists > 1 ? m.assists : ''}A`, 'assist', lift));
    });
    const goals = matches.reduce((a, m) => a + m.goals, 0);
    const assists = matches.reduce((a, m) => a + m.assists, 0);
    $('match-chart').setAttribute('aria-label', `FPL points in each of ${matches.length} matches. ${goals} goals and ${assists} assists in total.`);

    const options = {
      chart: { type: 'bar', height: 280, background: 'transparent', fontFamily: 'Manrope, sans-serif', toolbar: { show: false }, zoom: { enabled: false }, animations: { enabled: !matchMedia('(prefers-reduced-motion: reduce)').matches } },
      theme: { mode: 'dark' },
      series: [{ name: 'FPL points', data: matches.map((m) => m.fplPoints) }],
      colors: ['#86B1EA'],
      fill: { opacity: 1 },
      plotOptions: { bar: { columnWidth: matches.length > 20 ? '70%' : '48%', borderRadius: 5, borderRadiusApplication: 'end' } },
      dataLabels: { enabled: false },
      grid: { borderColor: '#2A2F37', strokeDashArray: 3, xaxis: { lines: { show: false } }, padding: { top: 20 } },
      xaxis: {
        categories: cats,
        labels: { style: { colors: '#8D94A0' }, rotate: 0, hideOverlappingLabels: true },
        axisBorder: { show: false }, axisTicks: { show: false }, tooltip: { enabled: false },
      },
      yaxis: { min: Math.min(0, ...matches.map((m) => m.fplPoints)), forceNiceScale: true, labels: { style: { colors: '#8D94A0' } } },
      annotations: { points: annotations },
      states: { hover: { filter: { type: 'lighten', value: 0.1 } } },
      tooltip: {
        theme: 'dark',
        custom: ({ dataPointIndex }) => tooltip(matches[dataPointIndex]),
      },
    };
    if (chart) chart.destroy();
    chart = new ApexCharts($('match-chart'), options);
    chart.render();
  }

  function marker(x, y, text, kind, offsetY) {
    return {
      x, y,
      marker: { size: 0 },
      label: {
        text, offsetY, borderWidth: 0, borderRadius: 999,
        style: { background: kind === 'goal' ? '#86B1EA' : '#C9CED6', color: '#0F1216', fontSize: '11px', fontWeight: 700, padding: { left: 6, right: 6, top: 2, bottom: 2 } },
      },
    };
  }

  function score(m) {
    const match = d.matchById[m.matchId];
    if (!match) return { text: '', result: null };
    const gf = m.home ? match.homeGoals : match.awayGoals;
    const ga = m.home ? match.awayGoals : match.homeGoals;
    return { text: `${gf}–${ga}`, result: gf > ga ? 'W' : gf < ga ? 'L' : 'D', gf, ga };
  }

  function tooltip(m) {
    const s = score(m);
    const bits = [`${m.minutes} min`, m.goals ? `${m.goals} goal${m.goals > 1 ? 's' : ''}` : '', m.assists ? `${m.assists} assist${m.assists > 1 ? 's' : ''}` : ''].filter(Boolean).join(', ');
    return `<div class="chart-tip">
      <div class="flex items-center gap-2">${crest(m.opponentId, 18)}<span class="font-semibold">${m.home ? 'v' : 'at'} ${esc(team(m.opponentId).shortName)}</span>${s.result ? Badge.form(s.result) : ''}<span class="tabular-nums">${s.text}</span></div>
      <div class="mt-1 text-xs text-muted">Matchday ${m.matchday}, ${dayMonth.format(new Date(m.date))}</div>
      <div class="mt-2 text-sm"><span class="font-semibold tabular-nums">${m.fplPoints}</span> FPL points <span class="text-muted">· ${bits}</span></div>
    </div>`;
  }

  // ---------- Season numbers with league rank ----------
  function rank(season, pick) {
    const all = d.seasons.filter((p) => p.season === season && p.minutes > 0);
    const me = pick(all.find((p) => p.fplCode === code));
    const better = all.filter((p) => pick(p) > me).length;
    const tied = all.filter((p) => pick(p) === me).length > 1;
    const place = better + 1;
    if (me === 0) return 'None yet';
    const text = place === 1 ? 'Most in the league' : `${ordinal(place)} most in the league`;
    return tied ? `Joint ${text[0].toLowerCase()}${text.slice(1)}` : text;
  }

  function numbers(ps, season) {
    const gk = ps.positionGroup === 'GK';
    // The header already shows goals, assists, apps and FPL points (or clean sheets and saves for keepers),
    // so this card leads with what it doesn't: expected numbers, minutes and bonus.
    const vsExpected = (actual, expected, noun) => {
      const diff = actual - expected;
      const gap = Math.abs(diff).toFixed(1);
      return `${actual} ${noun}${actual === 1 ? '' : 's'}, ${gap === '0.0' ? 'as expected' : `${gap} ${diff > 0 ? 'more' : 'fewer'} than expected`}`;
    };
    const minutes = ['Minutes', ps.minutes, `${ps.starts} starts in ${ps.appearances} apps`, rank(season, (p) => p.minutes), null];
    const bonus = ['Bonus points', ps.bonus, `Part of ${ps.fplPoints} FPL points`, rank(season, (p) => p.bonus), 'Extra FPL points (up to 3 a game) for the best performers in each match.'];
    const items = gk ? [
      ['Goals conceded per game', ps.appearances ? (ps.goalsConceded / ps.appearances).toFixed(1) : '0', `xGC ${ps.xGC.toFixed(1)}`, '', 'Expected goals conceded (xGC): how many goals the chances against them would usually produce.'],
      ['Penalties saved', ps.penaltiesSaved, `${ps.goalsConceded} conceded in all`, '', null],
      minutes,
      bonus,
    ] : [
      ['xG', ps.xG.toFixed(1), vsExpected(ps.goals, ps.xG, 'goal'), rank(season, (p) => p.xG), 'Expected goals (xG): how many goals their chances would usually produce.'],
      ['xA', ps.xA.toFixed(1), vsExpected(ps.assists, ps.xA, 'assist'), rank(season, (p) => p.xA), 'Expected assists (xA): how many assists their passes would usually produce.'],
      minutes,
      ps.positionGroup === 'DEF'
        ? ['Clean sheets', ps.cleanSheets, `${ps.goalsConceded} conceded while on`, rank(season, (p) => (p.positionGroup === 'DEF' ? p.cleanSheets : -1)).replace('in the league', 'among defenders'), 'Games where they played 60+ minutes and the team conceded none.']
        : bonus,
    ];
    $('player-numbers').innerHTML = `
      <h2 class="font-display text-3xl font-bold">Season numbers</h2>
      <p class="mt-1 text-sm text-muted">${Season.label(season)}${seasonFinished(season) ? '' : ' so far'}, with their rank among the ${d.seasons.filter((p) => p.season === season && p.minutes > 0).length} players who've played</p>
      <dl class="rank-grid mt-6">${items.map(([label, value, sub, r, help]) => `
        <div>
          <dt class="text-sm text-muted" ${help ? `data-tooltip="${esc(label)}" data-tooltip-description="${esc(help)}"` : ''}>${label}</dt>
          <dd class="mt-1">
            <span class="block font-display text-6xl font-bold leading-none tabular-nums">${typeof value === 'number' ? value.toLocaleString('en-GB') : value}</span>
            <span class="mt-2 block text-sm">${esc(sub)}</span>
            ${r ? `<span class="block text-xs ${/^(joint )?(most|2nd|3rd)/i.test(r) ? 'text-silver' : 'text-muted'}">${esc(r)}</span>` : ''}
          </dd>
        </div>`).join('')}
      </dl>`;
  }

  // ---------- Match log ----------
  function matchLog(matches, season) {
    $('log-sub').textContent = `${matches.length} league game${matches.length === 1 ? '' : 's'} in ${Season.label(season)}, newest first`;
    const rows = matches.map((m) => ({ ...m, score: score(m) }));
    const cards = (r) => [
      r.yellowCards ? `<span class="card-chip is-yellow" data-tooltip="Yellow card"></span>` : '',
      r.redCards ? `<span class="card-chip is-red" data-tooltip="Red card"></span>` : '',
    ].join('') || '<span class="text-muted">–</span>';

    // Phone: one compact card per game (the table needs nine columns).
    $('match-log-phone').innerHTML = [...rows].sort((a, b) => b.date.localeCompare(a.date)).map((r) => {
      const res = r.score.result;
      return `<div class="log-item">
        <div class="log-top">
          <span class="log-date">${dayMonth.format(new Date(r.date))}</span>
          <a class="log-opp" href="teams.html?team=${r.opponentId}&season=${season}"><span class="log-ha">${r.home ? 'H' : 'A'}</span>${crest(r.opponentId, 20)}<span class="log-opp-name">${esc(team(r.opponentId).shortName)}</span></a>
          <span class="log-result">${res ? Badge.form(res) : ''}<span>${r.score.text}</span></span>
        </div>
        <div class="log-meta">
          <span>${r.minutes} mins</span><span><b>${r.goals}</b> G</span><span><b>${r.assists}</b> A</span><span class="log-cards">${cards(r)}</span>
          <span class="log-fpl"><b>${r.fplPoints}</b><span>FPL</span></span>
        </div>
      </div>`;
    }).join('');

    const columns = [
      { id: 'date', header: 'Date', width: '88px', value: (r) => r.date, cell: (r) => `<span class="tabular-nums">${dayMonth.format(new Date(r.date))}</span>` },
      {
        id: 'opp', header: 'Opponent', width: 'minmax(170px, 2fr)', value: (r) => team(r.opponentId).shortName,
        cell: (r) => `<a href="teams.html?team=${r.opponentId}&season=${season}" class="opp-link"><span class="w-5 shrink-0 text-xs text-muted">${r.home ? 'H' : 'A'}</span>${crest(r.opponentId, 22)}<span class="truncate">${esc(team(r.opponentId).shortName)}</span></a>`,
      },
      { id: 'result', header: 'Result', width: '92px', value: (r) => (r.score.result === 'W' ? 3 : r.score.result === 'D' ? 1 : 0), cell: (r) => (r.score.result ? `<span class="flex items-center gap-2">${Badge.form(r.score.result)}<span class="tabular-nums">${r.score.text}</span></span>` : '') },
      { id: 'mins', header: 'Mins', width: '60px', align: 'end', numeric: true, value: (r) => r.minutes },
      { id: 'goals', header: 'Goals', width: '62px', align: 'end', numeric: true, value: (r) => r.goals },
      { id: 'assists', header: 'Assists', width: '70px', align: 'end', numeric: true, value: (r) => r.assists },
      { id: 'cards', header: 'Cards', width: '64px', align: 'end', value: (r) => r.redCards * 2 + r.yellowCards, cell: cards },
      { id: 'fpl', header: 'FPL pts', width: '74px', align: 'end', numeric: true, value: (r) => r.fplPoints },
    ];
    if (log) return log.setRows(rows);
    log = DataTable.create($('match-log'), {
      label: 'Match log', rows, columns, getRowId: (r) => r.matchId, rowHeight: 52, visibleRows: 8, minWidth: 660,
      defaultSort: { columnId: 'date', direction: 'desc' },
    });
  }

  // ---------- Career: one column per season, club by club ----------
  function career(person) {
    $('career').innerHTML = Season.SEASONS.map((season) => {
      const clubs = d.stats.filter((s) => s.fplCode === code && s.season === season && s.minutes > 0)
        .sort((a, b) => (a.firstMatchDate || '').localeCompare(b.firstMatchDate || ''));
      const current = season === Season.get();
      const body = clubs.length ? clubs.map((s) => `
        <a href="teams.html?team=${s.teamId}&season=${season}" class="career-club">
          <span class="flex items-center gap-2">${crest(s.teamId, 24)}<span class="truncate font-semibold">${esc(team(s.teamId).shortName)}</span></span>
          <span class="career-stats">
            <span><b class="tabular-nums">${s.appearances}</b> apps</span>
            <span><b class="tabular-nums">${s.goals}</b> goal${s.goals === 1 ? '' : 's'}</span>
            <span><b class="tabular-nums">${s.assists}</b> assist${s.assists === 1 ? '' : 's'}</span>
            <span><b class="tabular-nums">${s.minutes.toLocaleString('en-GB')}</b> mins</span>
          </span>
          ${s.transferredIn && s.joinedFromTeamId ? `<span class="text-xs text-muted">Joined from ${esc(team(s.joinedFromTeamId).shortName)}</span>` : ''}
          ${s.transferredOut && s.transferredOutToTeamId ? `<span class="text-xs text-muted">Left for ${esc(team(s.transferredOutToTeamId).shortName)}</span>` : ''}
        </a>`).join('') : '<p class="text-sm text-muted">Didn\'t play in the league.</p>';
      return `<section class="career-season${current ? ' is-current' : ''}" aria-label="${Season.label(season)}">
        <h3 class="flex items-center gap-2 font-display text-2xl font-bold">${Season.label(season)}${current ? '<span class="text-xs font-sans font-semibold text-accent">Showing</span>' : ''}</h3>
        <div class="mt-3 flex flex-col gap-3">${body}</div>
      </section>`;
    }).join('');
  }

  // ======================================================================
  async function render() {
    const season = Season.get();
    await getData();
    if (season !== Season.get()) return;
    if (code) showPlayer(season); else showList(season);
  }

  Badge.icons($('back-link'));
  if (!code) {
    setupFilters();
    setupPhone();
    // Crossing the breakpoint swaps the table for the card list (or back); the table is rebuilt
    // so it picks up any sort made on the phone.
    listCardsQ.addEventListener('change', () => {
      phoneShown = PAGE_PHONE;
      if (paged) { $('players-table').innerHTML = ''; paged = null; }
      if (allRows.length) applyFilters();
    });
    // Rebuild the table when its card changes width (window resize or the rail) and the
    // full table no longer fits: 50 rows → 10 rows, and back.
    new ResizeObserver(() => {
      if (listCardsQ.matches || !allRows.length) return;
      const host = $('players-table');
      const want = host.clientWidth > 0 && host.clientWidth < 860;
      if (want === narrowMode) return;
      if (paged) { host.innerHTML = ''; paged = null; }
      restoring = true; applyFilters();
    }).observe($('players-table'));
  }
  render();
  addEventListener('seasonchange', render);
})();
