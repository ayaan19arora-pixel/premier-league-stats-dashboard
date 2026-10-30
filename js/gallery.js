// Demo data for the component gallery page (components.html).
(() => {
  const table = document.getElementById('demo-table');
  let data = null;

  async function getData() {
    if (data) return data;
    const [teams, standings] = await Promise.all([
      fetch('/data/clean/teams.json').then((r) => r.json()),
      fetch('/data/clean/standings.json').then((r) => r.json()),
    ]);
    data = { teams: Object.fromEntries(teams.map((t) => [t.id, t])), standings };
    return data;
  }

  async function load() {
    Skeleton.reset(table);
    const { teams, standings } = await getData();
    await new Promise((r) => setTimeout(r, 1200)); // pretend the data is slow
    const rows = standings
      .filter((s) => s.season === Season.get() && s.type === 'total')
      .sort((a, b) => a.position - b.position)
      .slice(0, 5)
      .map((s) => {
        const t = teams[s.teamId];
        return `<div class="flex h-[52px] items-center gap-3">
          <img src="${t.crest}" alt="" class="size-8 shrink-0 object-contain">
          <span class="w-5 text-sm text-muted tabular-nums">${s.position}</span>
          <span class="font-medium">${t.shortName}</span>
          <span class="ml-auto font-semibold tabular-nums">${s.points}</span>
        </div>`;
      })
      .join('');
    Skeleton.fill(table, rows);
    showLeader(teams, standings);
  }

  // Special (shine border) card: the leader of the selected season.
  function showLeader(teams, standings) {
    const top = standings.find((s) => s.season === Season.get() && s.type === 'total' && s.position === 1);
    const t = teams[top.teamId];
    document.getElementById('leader-season').textContent = Season.label(Season.get());
    document.getElementById('leader-crest').src = t.crest;
    document.getElementById('leader-name').textContent = t.shortName;
    CountUp.to(document.getElementById('leader-points'), top.points); // rolls to the new total
    showKpis(teams, standings, top).then(() => showBadges(teams, standings));
  }

  // ---------- KPI cards: built from the table after every matchday ----------
  let byMatchday = null;

  async function showKpis(teams, standings, leader) {
    byMatchday ??= await fetch('/data/computed/position_by_matchday.json').then((r) => r.json());
    const season = Season.get();
    const rows = byMatchday.filter((r) => r.season === season);
    const matchdays = [...new Set(rows.map((r) => r.matchday))].sort((a, b) => a - b);
    const team = teams[leader.teamId];

    const points = matchdays.map((md) => ({ label: `MD${md}`, value: rows.find((r) => r.matchday === md && r.teamId === leader.teamId)?.points ?? 0 }));
    const lastChampion = standings.find((s) => s.season === season - 1 && s.type === 'total' && s.position === 1);
    KpiCard.render(document.getElementById('kpi-points'), {
      title: `${team.shortName} points`,
      description: 'League leader, by matchday',
      data: points,
      aggregate: 'last',
      delta: 'change',
      deltaLabel: (prev) => `since ${prev.label}`,
      goal: lastChampion?.points,
      goalLabel: 'of last season\'s title-winning total',
    });

    const totalGoals = matchdays.map((md) => ({ label: `MD${md}`, value: rows.filter((r) => r.matchday === md).reduce((a, r) => a + r.gf, 0) }));
    KpiCard.render(document.getElementById('kpi-goals'), {
      title: 'League goals',
      description: 'Running total, all teams',
      data: totalGoals,
      aggregate: 'last',
      delta: 'change',
      deltaLabel: (prev) => `since ${prev.label}`,
    });

    const perMatchday = totalGoals.map((d, i) => ({ label: d.label, value: d.value - (totalGoals[i - 1]?.value ?? 0) }));
    KpiCard.render(document.getElementById('kpi-avg'), {
      title: 'Goals per matchday',
      description: 'Average across the season',
      data: perMatchday,
      aggregate: 'average',
      decimals: 1,
      delta: 'change',
      deltaLabel: () => 'last matchday vs the one before',
      sparkline: 'bars',
    });
  }

  // ---------- Badges demo ----------
  let formData = null;

  async function showBadges(teams, standings) {
    formData ??= await fetch('/data/computed/form.json').then((r) => r.json());
    const season = Season.get();

    document.getElementById('badge-everyday').innerHTML = [
      Badge.pill('FWD'),
      Badge.pill('Top scorer', { tone: 'accent', icon: 'trophy' }),
      Badge.status('Live', { tone: 'win' }),
      Badge.pill('vs Arsenal', { status: 'Won', statusTone: 'win' }),
      Badge.pill('Clean sheet', { tone: 'silver', icon: 'shield' }),
      Badge.pill('Red card', { tone: 'loss', dot: true }),
    ].join('');

    const rows = byMatchday.filter((r) => r.season === season);
    const lastMd = Math.max(...rows.map((r) => r.matchday));
    const table = standings.filter((s) => s.season === season && s.type === 'total').sort((a, b) => a.position - b.position).slice(0, 5);
    document.getElementById('badge-form').innerHTML = table.map((s) => {
      const t = teams[s.teamId];
      const before = rows.find((r) => r.matchday === lastMd - 1 && r.teamId === s.teamId)?.position;
      const form = formData.find((f) => f.season === season && f.teamId === s.teamId && f.type === 'total')?.form || [];
      return `<div class="flex items-center gap-3">
        <span class="w-4 text-sm tabular-nums text-muted">${s.position}</span>
        <img src="${t.crest}" alt="" class="size-5 object-contain">
        <span class="w-24 truncate text-sm font-medium">${t.shortName}</span>
        ${Badge.formRow(form)}
        <span class="ml-auto">${before ? Badge.delta(before - s.position) : ''}</span>
      </div>`;
    }).join('');

    const last = standings.filter((s) => s.season === season - 1 && s.type === 'total');
    document.getElementById('badge-tier').innerHTML = last.length ? [
      Badge.tier('Champions', { tier: 'silver' }),
      Badge.tier('Europe', { tier: 'accent', size: 'sm' }),
      Badge.tier('Relegated', { tier: 'loss', size: 'sm' }),
    ].join('') + `<p class="w-full text-xs text-muted">${Season.label(season - 1)} champions: ${teams[last.find((s) => s.position === 1).teamId].shortName}</p>`
      : `<p class="text-xs text-muted">No earlier season in the data.</p>`;

    Badge.icons(document.getElementById('badge-everyday'));
    Badge.icons(document.getElementById('badge-form'));
  }

  // ---------- Avatars demo ----------
  function showAvatars(rows, teams) {
    const top = rows[0];
    const photos = (r) => [r.photo?.photoUrl, r.photo?.photoUrlFallback];
    document.getElementById('avatar-sizes').innerHTML =
      [24, 40, 64].map((size) => Avatar.player({ name: top.name, photos: photos(top), size })).join('') +
      Avatar.player({ name: 'Missing Photo', photos: [], size: 40 });
    document.getElementById('avatar-crests').innerHTML =
      rows.slice(0, 4).map((r) => Avatar.crest({ src: r.team.crest, name: r.team.shortName, size: 32 })).join('');
    const top7 = rows.slice(0, 7);
    document.getElementById('avatar-group').innerHTML = Avatar.group(top7.map((r) => ({ name: r.name, photos: photos(r) })), { max: 4, size: 32 });
    document.getElementById('avatar-group-label').textContent = 'Top 7 scorers';
  }

  // ---------- Data table demo: top scorers ----------
  let scorersTable = null;
  let extra = null;

  async function loadScorers() {
    const { teams } = await getData();
    if (!extra) {
      const [scorers, players] = await Promise.all([
        fetch('/data/clean/top_scorers.json').then((r) => r.json()),
        fetch('/data/clean/players.json').then((r) => r.json()),
      ]);
      extra = { scorers, players: Object.fromEntries(players.map((p) => [p.fplCode, p])) };
    }
    const rows = extra.scorers
      .filter((s) => s.season === Season.get())
      .sort((a, b) => a.rank - b.rank)
      .slice(0, 20)
      .map((s) => ({ ...s, photo: extra.players[s.fplCode], team: teams[s.teamId] }));

    showAvatars(rows, teams);
    if (scorersTable) return scorersTable.setRows(rows);
    scorersTable = DataTable.create(document.getElementById('demo-scorers'), {
      label: 'Top scorers',
      rows,
      getRowId: (r) => r.fplCode,
      rowHeight: 56,
      visibleRows: 8,
      minWidth: 620,
      defaultSort: { columnId: 'goals', direction: 'desc' },
      columns: [
        {
          id: 'player', header: 'Player', width: 'minmax(200px, 2.4fr)', value: (r) => r.name,
          cell: (r) => DataTable.person({
            name: r.name,
            sub: `<img src="${r.team.crest}" alt="" class="mr-1 inline size-3.5 align-[-2px] object-contain">${r.team.shortName}`,
            photos: [r.photo?.photoUrl, r.photo?.photoUrlFallback],
          }),
        },
        { id: 'pos', header: 'Pos', width: '64px', sortable: false, value: (r) => r.photo?.positionGroup,
          cell: (r) => DataTable.badge(r.photo?.positionGroup || '?', 'muted') },
        { id: 'apps', header: 'Apps', width: '64px', align: 'end', numeric: true, value: (r) => r.appearances },
        { id: 'mins', header: 'Mins', width: '72px', align: 'end', numeric: true, value: (r) => r.minutes,
          cell: (r) => r.minutes.toLocaleString('en-GB') },
        { id: 'goals', header: 'Goals', width: '68px', align: 'end', numeric: true, value: (r) => r.goals },
        { id: 'assists', header: 'Assists', width: '72px', align: 'end', numeric: true, value: (r) => r.assists },
        { id: 'xg', header: 'xG', width: '64px', align: 'end', numeric: true, value: (r) => r.xG,
          cell: (r) => r.xG.toFixed(1) },
      ],
    });
  }

  // ---------- Sub-page tabs demo: the league leader's sections, and stat leaders ----------
  let tabData = null;
  const ukDate = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'short' });

  async function showTabs() {
    const { teams, standings } = await getData();
    tabData ??= await Promise.all([
      fetch('/data/computed/team_season_stats.json').then((r) => r.json()),
      fetch('/data/clean/player_seasons.json').then((r) => r.json()),
      fetch('/data/clean/matches.json').then((r) => r.json()),
      fetch('/data/computed/fixture_run.json').then((r) => r.json()),
      fetch('/data/clean/players.json').then((r) => r.json()),
    ]).then(([stats, seasons, matches, runs, players]) =>
      ({ stats, seasons, matches, runs, players: Object.fromEntries(players.map((p) => [p.fplCode, p])) }));
    const { stats, seasons, matches, runs, players } = tabData;
    const season = Season.get();
    const teamId = standings.find((s) => s.season === season && s.type === 'total' && s.position === 1).teamId;
    const photos = (code) => [players[code]?.photoUrl, players[code]?.photoUrlFallback];

    // Overview: four headline numbers (short panel)
    const st = stats.find((s) => s.season === season && s.teamId === teamId);
    const tile = (label, value) => `<div class="rounded-2xl bg-card p-4">
      <p class="text-xs text-muted">${label}</p>
      <p class="mt-1 font-display text-4xl font-bold leading-none tabular-nums">${value}</p></div>`;
    document.getElementById('tab-overview').innerHTML = `<div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
      ${tile('Points', st.points)}${tile('Won · drawn · lost', `${st.won}–${st.drawn}–${st.lost}`)}
      ${tile('Goals for · against', `${st.gf}–${st.ga}`)}${tile('Clean sheets', st.cleanSheets)}</div>`;

    // Squad: most minutes (tall panel)
    const squad = seasons.filter((p) => p.season === season && p.lastTeamId === teamId && p.minutes > 0)
      .sort((a, b) => b.minutes - a.minutes).slice(0, 8);
    document.getElementById('tab-squad').innerHTML = `<ul class="grid gap-x-6 sm:grid-cols-2">${squad.map((p) => `
      <li class="flex h-12 items-center gap-3">
        ${Avatar.player({ name: p.displayName || p.name, photos: photos(p.fplCode), size: 32, tooltip: false })}
        <span class="truncate text-sm font-medium">${p.displayName || p.name}</span>
        ${Badge.pill(p.positionGroup, { size: 'sm' })}
        <span class="ml-auto text-sm tabular-nums text-muted">${p.minutes.toLocaleString('en-GB')} min</span>
      </li>`).join('')}</ul>`;

    // Results: last 5 (medium panel)
    const played = matches.filter((m) => m.season === season && m.finished && (m.homeTeamId === teamId || m.awayTeamId === teamId))
      .sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
    document.getElementById('tab-results').innerHTML = `<ul class="grid gap-1">${played.map((m) => {
      const home = m.homeTeamId === teamId;
      const opp = teams[home ? m.awayTeamId : m.homeTeamId];
      const res = m.result === 'D' ? 'D' : (m.result === 'H') === home ? 'W' : 'L';
      return `<li class="flex h-11 items-center gap-3 text-sm">
        ${Badge.form(res)}
        <span class="w-14 text-muted">${ukDate.format(new Date(m.date))}</span>
        ${Avatar.crest({ src: opp.crest, name: opp.shortName, size: 22 })}
        <span class="truncate font-medium">${home ? '' : '@ '}${opp.shortName}</span>
        <span class="ml-auto font-semibold tabular-nums">${home ? `${m.homeGoals}–${m.awayGoals}` : `${m.awayGoals}–${m.homeGoals}`}</span>
      </li>`;
    }).join('')}</ul>`;

    // Fixtures: next 5 (current season only, otherwise an empty state)
    const run = runs.find((r) => r.season === season && r.teamId === teamId);
    const fixtures = document.getElementById('tab-fixtures');
    if (run) {
      fixtures.innerHTML = `<ul class="grid gap-1">${run.next.map((f) => {
        const opp = teams[f.opponentId];
        return `<li class="flex h-11 items-center gap-3 text-sm">
          <span class="w-14 text-muted">${ukDate.format(new Date(f.date))}</span>
          ${Avatar.crest({ src: opp.crest, name: opp.shortName, size: 22 })}
          <span class="truncate font-medium">${f.home ? '' : '@ '}${opp.shortName}</span>
          <span class="ml-auto">${Badge.pill(`Difficulty ${f.difficulty}`, { tone: f.difficulty >= 4 ? 'silver' : 'muted', size: 'sm' })}</span>
        </li>`;
      }).join('')}</ul>`;
    } else {
      EmptyState.render(fixtures, {
        title: 'No fixtures left',
        description: `The ${Season.label(season)} season is finished. Switch to ${Season.label(Season.CURRENT_SEASON)} to see upcoming games.`,
        icon: 'calendar',
      });
    }

    // Stat leaders: one panel per stat, top 5
    const shown = seasons.filter((p) => p.season === season && p.minutes > 0);
    document.querySelectorAll('#stat-tabs [data-tab]').forEach((panel) => {
      const key = panel.dataset.tab;
      const top = [...shown].sort((a, b) => b[key] - a[key]).slice(0, 5);
      const fmt = (v) => key === 'xG' ? v.toFixed(1) : v.toLocaleString('en-GB');
      panel.innerHTML = `<ol class="grid gap-1">${top.map((p, i) => `
        <li class="flex h-11 items-center gap-3 text-sm">
          <span class="w-4 tabular-nums text-muted">${i + 1}</span>
          ${Avatar.player({ name: p.displayName || p.name, photos: photos(p.fplCode), size: 28, tooltip: false })}
          <span class="truncate font-medium">${p.displayName || p.name}</span>
          <span class="ml-auto font-semibold tabular-nums">${fmt(p[key])}</span>
        </li>`).join('')}</ol>`;
    });
  }
  showTabs();
  addEventListener('seasonchange', showTabs);

  // ---------- Toggle demo: the leader's record, split home/away and per game ----------
  async function showRecord() {
    const { teams, standings } = await getData();
    if (!tabData) await showTabs();
    const season = Season.get();
    const teamId = standings.find((s) => s.season === season && s.type === 'total' && s.position === 1).teamId;
    const st = tabData.stats.find((s) => s.season === season && s.teamId === teamId);
    const split = document.getElementById('toggle-split')._toggle.checked;
    const perGame = document.getElementById('toggle-pergame')._toggle.checked;

    const rows = split
      ? [{ name: 'Home', ...st.home }, { name: 'Away', ...st.away }]
      : [{ name: 'All games', played: st.played, won: st.won, drawn: st.drawn, lost: st.lost, gf: st.gf, ga: st.ga, points: st.points }];
    const val = (r, k) => perGame ? (r[k] / r.played).toFixed(2) : r[k];
    const cols = [['Played', 'played'], ['Won', 'won'], ['Drawn', 'drawn'], ['Lost', 'lost'], ['Scored', 'gf'], ['Conceded', 'ga'], ['Points', 'points']]
      .filter(([, k]) => !(perGame && k === 'played'));
    const t = teams[teamId];

    document.getElementById('toggle-record').innerHTML = `
      <div class="flex items-center gap-3">
        ${Avatar.crest({ src: t.crest, name: t.shortName, size: 28 })}
        <span class="font-semibold">${t.shortName}</span>
        <span class="text-sm text-muted">${Season.label(season)}${perGame ? ' · per game' : ''}</span>
      </div>
      <div class="mt-4 overflow-x-auto">
        <table class="w-full min-w-[520px] text-sm tabular-nums">
          <thead><tr class="text-xs text-muted">
            <th class="py-2 text-left font-medium"></th>
            ${cols.map(([h]) => `<th class="py-2 text-right font-medium">${h}</th>`).join('')}
          </tr></thead>
          <tbody>${rows.map((r) => `<tr class="border-t border-line">
            <td class="py-3 font-medium">${r.name}</td>
            ${cols.map(([, k]) => `<td class="py-3 text-right ${k === 'points' ? 'font-semibold' : ''}">${val(r, k)}</td>`).join('')}
          </tr>`).join('')}</tbody>
        </table>
      </div>`;
  }
  // ---------- Profile headers: the season's top scorer and the league leader ----------
  async function showProfiles() {
    const { teams, standings } = await getData();
    if (!tabData) await showTabs();
    const season = Season.get();
    const scorers = await fetch('/data/clean/top_scorers.json').then((r) => r.json());
    const top = scorers.filter((s) => s.season === season).sort((a, b) => a.rank - b.rank)[0];
    const p = tabData.players[top.fplCode];
    const ps = tabData.seasons.find((r) => r.season === season && r.fplCode === top.fplCode);
    const club = teams[top.teamId];
    const age = Math.floor((Date.now() - new Date(p.dateOfBirth)) / 31557600000);
    const [first, ...rest] = p.name.split(' ');
    const clubLink = `<a href="/teams.html?team=${club.id}" class="inline-flex items-center gap-2 rounded-full px-2 py-1 text-sm font-medium text-accent hover:bg-white/5">
      ${Avatar.crest({ src: club.crest, name: club.shortName, size: 20 })}${club.shortName}</a>`;

    Profile.render(document.getElementById('profile-player'), {
      lines: rest.length ? [first, rest.join(' ')] : [first],
      name: p.name,
      photos: [p.photoUrl, p.photoUrlFallback],
      watermark: club.crest,
      meta: `${clubLink}${Badge.pill(p.positionGroup)}${Badge.pill(`Age ${age}`)}${Badge.pill(`Top scorer ${Season.label(season)}`, { tone: 'silver', icon: 'trophy' })}`,
      stats: [
        { label: 'Goals', value: ps.goals },
        { label: 'Assists', value: ps.assists },
        { label: 'Apps', value: ps.appearances },
        { label: 'xG', value: ps.xG, decimals: 1 },
      ],
    });

    const lead = standings.find((s) => s.season === season && s.type === 'total' && s.position === 1);
    const t = teams[lead.teamId];
    const st = tabData.stats.find((s) => s.season === season && s.teamId === t.id);
    Profile.render(document.getElementById('profile-team'), {
      lines: t.shortName.split(' '),
      name: t.name,
      crest: t.crest,
      meta: `${Badge.pill('1st', { tone: 'accent' })}${Badge.pill(t.venue, { icon: 'map-pin' })}${Badge.pill(`Founded ${t.founded}`)}`,
      stats: [
        { label: 'Points', value: st.points },
        { label: 'Won', value: st.won },
        { label: 'Goal difference', value: st.gd },
        { label: 'Clean sheets', value: st.cleanSheets },
      ],
    });
  }
  showProfiles();
  addEventListener('seasonchange', showProfiles);

  // ---------- Match list demo: latest results, next fixtures, and the leader's season ----------
  let matchLists = null;
  let refs = null;

  async function showMatchLists() {
    const { teams, standings } = await getData();
    if (!tabData) await showTabs();
    refs ??= await Promise.all([
      fetch('/data/clean/referees.json').then((r) => r.json()),
      fetch('/data/clean/fixture_difficulty.json').then((r) => r.json()),
    ]).then(([referees, fd]) => ({
      referees: Object.fromEntries(referees.map((r) => [r.id, r])),
      difficulty: Object.fromEntries(fd.map((f) => [f.matchId, f])),
    }));
    const season = Season.get();
    const all = tabData.matches.filter((m) => m.season === season);
    const played = all.filter((m) => m.finished);
    const lastMd = Math.max(0, ...played.map((m) => m.matchday));
    const nextMd = Math.min(...all.filter((m) => !m.finished).map((m) => m.matchday));
    const results = played.filter((m) => m.matchday === lastMd);
    const fixtures = all.filter((m) => !m.finished && m.matchday === nextMd);
    const leader = standings.find((s) => s.season === season && s.type === 'total' && s.position === 1).teamId;
    const mine = played.filter((m) => m.homeTeamId === leader || m.awayTeamId === leader);
    document.getElementById('ml-team-label').textContent = `${teams[leader].shortName}'s results, with W, D or L on the line.`;

    const common = { teams, ...refs };
    if (!matchLists) {
      matchLists = {
        results: MatchList.create(document.getElementById('ml-results'), { ...common, label: 'Latest results', matches: results, order: 'newest', maxHeight: 520 }),
        fixtures: MatchList.create(document.getElementById('ml-fixtures'), {
          ...common, label: 'Next fixtures', matches: fixtures, maxHeight: 520,
          empty: { title: 'No fixtures left', description: `The ${Season.label(season)} season is finished. Switch to ${Season.label(Season.CURRENT_SEASON)} to see upcoming games.`, icon: 'calendar' },
        }),
        team: MatchList.create(document.getElementById('ml-team'), { ...common, label: 'Leader results', matches: mine, teamId: leader, order: 'newest', maxHeight: 520 }),
      };
    } else {
      matchLists.results.setMatches(results);
      matchLists.fixtures.setMatches(fixtures, {
        empty: { title: 'No fixtures left', description: `The ${Season.label(season)} season is finished. Switch to ${Season.label(Season.CURRENT_SEASON)} to see upcoming games.`, icon: 'calendar' },
      });
      matchLists.team.setMatches(mine, { teamId: leader });
    }
  }
  showMatchLists();
  addEventListener('seasonchange', showMatchLists);

  // ---------- Progress demo ----------
  let pg = null;

  async function showProgress() {
    const { teams, standings } = await getData();
    if (!tabData) await showTabs();
    const season = Season.get();
    const scorers = await fetch('/data/clean/top_scorers.json').then((r) => r.json());
    const top = scorers.filter((s) => s.season === season).sort((a, b) => a.rank - b.rank)[0];
    const ps = tabData.seasons.find((r) => r.season === season && r.fplCode === top.fplCode);
    const club = teams[top.teamId];
    const clubStats = tabData.stats.find((s) => s.season === season && s.teamId === top.teamId);
    const lead = standings.find((s) => s.season === season && s.type === 'total' && s.position === 1);
    const leader = teams[lead.teamId];
    const lastChamp = standings.find((s) => s.season === season - 1 && s.type === 'total' && s.position === 1);
    const played = Math.max(...standings.filter((s) => s.season === season && s.type === 'total').map((s) => s.played));
    const possibleMins = clubStats.played * 90;

    document.getElementById('pg-bars-title').textContent = `${ps.displayName || ps.name}, ${Season.label(season)}`;
    const v = {
      minutes: [ps.minutes, possibleMins],
      share: [ps.goals, clubStats.gf],
      title: [lead.points, lastChamp?.points ?? 0],
      points: [lead.points, lead.played * 3],
      season: [played, 38],
    };

    // Difficulty: next 5 fixtures in the current season, otherwise the last 5 played.
    const run = tabData.runs.find((r) => r.season === season && r.teamId === leader.id);
    let fixtures;
    if (run) {
      fixtures = run.next.map((f) => ({ opp: teams[f.opponentId], home: f.home, d: f.difficulty }));
      document.getElementById('pg-diff-title').textContent = `${leader.shortName}'s next 5, FPL difficulty`;
    } else {
      const fd = Object.values((await (async () => {
        const rows = await fetch('/data/clean/fixture_difficulty.json').then((r) => r.json());
        return rows.filter((r) => r.season === season && (r.homeTeamId === leader.id || r.awayTeamId === leader.id));
      })())).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5).reverse();
      fixtures = fd.map((f) => {
        const home = f.homeTeamId === leader.id;
        return { opp: teams[home ? f.awayTeamId : f.homeTeamId], home, d: home ? f.homeDifficulty : f.awayDifficulty };
      });
      document.getElementById('pg-diff-title').textContent = `${leader.shortName}'s last 5, FPL difficulty`;
    }
    const toneFor = (d) => (d <= 2 ? 'win' : d >= 4 ? 'loss' : 'accent');

    if (!pg) {
      pg = {
        minutes: ProgressBar.bar(document.getElementById('pg-minutes'), {
          label: 'Minutes played', helper: `Out of ${possibleMins.toLocaleString('en-GB')} possible`,
          value: v.minutes[0], max: v.minutes[1] }),
        share: ProgressBar.bar(document.getElementById('pg-share'), {
          label: `Share of ${club.shortName}'s goals`, value: v.share[0], max: v.share[1],
          format: (x, p, m) => `${Math.round(x)} of ${m} · ${Math.round(p)}%` }),
        title: ProgressBar.bar(document.getElementById('pg-title'), {
          label: `${leader.shortName} vs last title-winning total`, value: v.title[0], max: v.title[1], tone: 'silver', size: 'sm',
          format: (x, p, m) => `${Math.round(x)} of ${m} pts` }),
        points: ProgressBar.ring(document.getElementById('pg-ring-points'), { label: `${leader.shortName}: points won`, value: v.points[0], max: v.points[1] }),
        season: ProgressBar.ring(document.getElementById('pg-ring-season'), {
          label: 'Season played', value: v.season[0], max: 38, tone: 'silver', format: (x) => `${Math.round(x)}` }),
        diff: [],
      };
    } else {
      pg.minutes.set(v.minutes[0], { max: v.minutes[1], helper: `Out of ${possibleMins.toLocaleString('en-GB')} possible` });
      pg.share.set(v.share[0], { max: v.share[1], label: `Share of ${club.shortName}'s goals` });
      pg.title.set(v.title[0], { max: v.title[1], label: `${leader.shortName} vs last title-winning total` });
      pg.points.set(v.points[0], { max: v.points[1], label: `${leader.shortName}: points won` });
      pg.season.set(v.season[0]);
    }
    const box = document.getElementById('pg-diff');
    if (pg.diff.length !== fixtures.length) {
      box.innerHTML = fixtures.map((_, i) => `<div class="flex items-center gap-3"><span class="pg-opp flex w-28 shrink-0 items-center gap-2 text-sm font-medium"></span><div class="min-w-0 flex-1" id="pg-d${i}"></div></div>`).join('');
      pg.diff = fixtures.map((f, i) => ProgressBar.segments(document.getElementById(`pg-d${i}`), { value: f.d, tone: toneFor(f.d), format: (x) => `${Math.round(x)}`, label: '' }));
    } else {
      fixtures.forEach((f, i) => pg.diff[i].set(f.d, { tone: toneFor(f.d) }));
    }
    [...box.querySelectorAll('.pg-opp')].forEach((el, i) => {
      const f = fixtures[i];
      el.innerHTML = `${Avatar.crest({ src: f.opp.crest, name: f.opp.shortName, size: 20 })}<span class="truncate">${f.home ? '' : '@ '}${f.opp.shortName}</span>`;
    });
  }
  showProgress();
  addEventListener('seasonchange', showProgress);

  // ---------- Pagination demo: every player with minutes, 10 per page ----------
  let paged = null;

  async function showPaged() {
    const { teams } = await getData();
    if (!tabData) await showTabs();
    const season = Season.get();
    const rows = tabData.seasons.filter((p) => p.season === season && p.minutes > 0)
      .map((p) => ({ ...p, photo: tabData.players[p.fplCode], team: teams[p.lastTeamId] }));
    if (paged) return paged.setRows(rows);
    paged = Pagination.table(document.getElementById('demo-paged'), {
      label: 'All players',
      noun: 'players',
      rows,
      pageSize: 10,
      getRowId: (r) => r.fplCode,
      rowHeight: 56,
      minWidth: 680,
      defaultSort: { columnId: 'mins', direction: 'desc' },
      columns: [
        {
          id: 'player', header: 'Player', width: 'minmax(200px, 2.4fr)', value: (r) => r.displayName || r.name,
          cell: (r) => DataTable.person({
            name: r.displayName || r.name,
            sub: r.team ? `<img src="${r.team.crest}" alt="" class="mr-1 inline size-3.5 align-[-2px] object-contain">${r.team.shortName}` : '',
            photos: [r.photo?.photoUrl, r.photo?.photoUrlFallback],
          }),
        },
        { id: 'pos', header: 'Pos', width: '64px', sortable: false, value: (r) => r.positionGroup, cell: (r) => DataTable.badge(r.positionGroup, 'muted') },
        { id: 'apps', header: 'Apps', width: '64px', align: 'end', numeric: true, value: (r) => r.appearances },
        { id: 'mins', header: 'Mins', width: '76px', align: 'end', numeric: true, value: (r) => r.minutes, cell: (r) => r.minutes.toLocaleString('en-GB') },
        { id: 'goals', header: 'Goals', width: '68px', align: 'end', numeric: true, value: (r) => r.goals },
        { id: 'assists', header: 'Assists', width: '72px', align: 'end', numeric: true, value: (r) => r.assists },
        { id: 'xg', header: 'xG', width: '64px', align: 'end', numeric: true, value: (r) => r.xG, cell: (r) => r.xG.toFixed(1) },
        { id: 'fpl', header: 'FPL pts', width: '76px', align: 'end', numeric: true, value: (r) => r.fplPoints },
      ],
    });
  }
  showPaged();
  addEventListener('seasonchange', showPaged);

  document.getElementById('toggle-split').addEventListener('togglechange', showRecord);
  document.getElementById('toggle-pergame').addEventListener('togglechange', showRecord);
  addEventListener('seasonchange', showRecord);
  showRecord();

  // ---------- Select demo ----------
  async function showCombos() {
    const { teams } = await getData();
    const opts = Object.values(teams).filter((t) => t.seasons.includes(2026))
      .sort((a, b) => a.shortName.localeCompare(b.shortName))
      .map((t) => ({ value: t.id, label: t.shortName, crest: t.crest, sub: t.venue }));
    const result = document.getElementById('combo-result');
    const say = () => {
      const a = opts.find((x) => x.value === teamA.value)?.label;
      const b = opts.find((x) => x.value === teamB.value)?.label;
      result.textContent = a && b ? `Comparing ${a} and ${b}.` : 'Pick two teams to compare.';
      teamA.setDisabled([teamB.value]);
      teamB.setDisabled([teamA.value]);
    };
    const teamA = Combobox.create(document.getElementById('combo-a'), { label: 'Team A', placeholder: 'Pick a team', options: opts, value: 57, onChange: say });
    const teamB = Combobox.create(document.getElementById('combo-b'), { label: 'Team B', placeholder: 'Pick a team', options: opts, value: 61, onChange: say });
    Combobox.create(document.getElementById('combo-pos'), {
      label: 'Position', value: 'all',
      options: [{ value: 'all', label: 'All positions' }, { value: 'GK', label: 'Goalkeepers' }, { value: 'DEF', label: 'Defenders' }, { value: 'MID', label: 'Midfielders' }, { value: 'FWD', label: 'Forwards' }],
    });
    say();
  }
  showCombos();

  document.getElementById('replay').addEventListener('click', load);
  addEventListener('seasonchange', loadScorers);
  loadScorers();
  addEventListener('seasonchange', load);
  load();
  // ---------- Slider demo: the leader after any matchday ----------
  let slider = null;
  let sliderRows = null;

  async function showSlider() {
    const { teams } = await getData();
    sliderRows ??= await fetch('/data/computed/position_by_matchday.json').then((r) => r.json());
    const season = Season.get();
    const rows = sliderRows.filter((r) => r.season === season);
    const last = Math.max(1, ...rows.map((r) => r.matchday));
    const leaderAt = (md) => {
      const top = rows.find((r) => r.matchday === md && r.position === 1);
      const t = top && teams[top.teamId];
      document.getElementById('demo-slider-leader').innerHTML = t
        ? `${Avatar.crest({ src: t.crest, name: t.shortName, size: 40 })}<span><span class="block text-xs text-muted">Top after matchday ${md}</span><span class="font-display text-2xl font-bold">${t.shortName}</span> <span class="text-sm text-muted tabular-nums">${top.points} pts</span></span>`
        : '';
    };
    if (!slider) {
      slider = Slider.create(document.getElementById('demo-slider'), {
        label: 'Table after', min: 1, max: last, value: last, showSteps: true,
        format: (v) => `Matchday ${v}`, onChange: leaderAt,
      });
    } else {
      slider.setBounds({ min: 1, max: last, value: last });
    }
    leaderAt(last);
  }
  showSlider();
  addEventListener('seasonchange', showSlider);
  // ---------- Bump chart demo: club positions across the three seasons ----------
  (async () => {
    const { teams, standings } = await getData();
    const colourOf = { red: '#E5484D', black: '#7D8592', white: '#E3E6EB', claret: '#B8456E', 'sky blue': '#7CC4F0', blue: '#3E7BFA', 'royal blue': '#4F74FF', 'navy blue': '#6079D6', orange: '#F28C28', gold: '#F5C542' };
    const seasons = Season.SEASONS;
    const last = seasons[seasons.length - 1];
    const ids = standings.filter((s) => s.season === last && s.type === 'total').sort((a, b) => a.position - b.position).map((s) => s.teamId);
    const series = ids.map((id) => {
      const t = teams[id];
      return {
        id, name: t.shortName, icon: t.crest,
        color: (t.colors || []).map((c) => colourOf[c.toLowerCase()]).find(Boolean) || '#86B1EA',
        ranks: seasons.map((s) => standings.find((x) => x.season === s && x.type === 'total' && x.teamId === id)?.position ?? null),
      };
    });
    BumpChart.create(document.getElementById('demo-bump'), {
      label: 'Club positions by season', periods: seasons.map(Season.label), series, maxRank: 20, visible: ids.slice(0, 5),
    });
  })();
})();
