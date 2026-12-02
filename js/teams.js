// Teams page.
// No ?team= in the URL: a grid of every club in the chosen season, in table order.
// With ?team=ID: the club's header, a league position chart, and five tabs
// (Overview, Matches, Squad, Stats, Transfers). Tabs are drawn when first opened,
// and redrawn when the season changes.
(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0');
  const ordinal = (n) => {
    const s = ['th', 'st', 'nd', 'rd'];
    const v = n % 100;
    return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
  };
  const TZ = 'Europe/London';
  const shortDate = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' });
  const longDate = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: 'numeric', month: 'long', year: 'numeric' });
  const clock = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });

  const teamId = Number(new URLSearchParams(location.search).get('team')) || null;
  let d = null;

  async function getData() {
    if (d) return d;
    const files = {
      teams: 'data/clean/teams.json',
      standings: 'data/clean/standings.json',
      matches: 'data/clean/matches.json',
      players: 'data/clean/players.json',
      playerStats: 'data/clean/player_stats.json',
      coaches: 'data/clean/coaches.json',
      referees: 'data/clean/referees.json',
      difficulty: 'data/clean/fixture_difficulty.json',
      transfers: 'data/clean/transfers.json',
      form: 'data/computed/form.json',
      stats: 'data/computed/team_season_stats.json',
      streaks: 'data/computed/streaks.json',
      positions: 'data/computed/position_by_matchday.json',
      fixtureRun: 'data/computed/fixture_run.json',
    };
    const loaded = await Promise.all(Object.values(files).map(getJson));
    d = Object.fromEntries(Object.keys(files).map((k, i) => [k, loaded[i]]));
    d.teamById = Object.fromEntries(d.teams.map((t) => [t.id, t]));
    d.playerByCode = Object.fromEntries(d.players.map((p) => [p.fplCode, p]));
    d.matchById = Object.fromEntries(d.matches.map((m) => [m.id, m]));
    d.refById = Object.fromEntries(d.referees.map((r) => [r.id, r]));
    d.diffByMatch = Object.fromEntries(d.difficulty.map((f) => [f.matchId, f]));
    return d;
  }

  const team = (id) => d.teamById[id] || { shortName: 'Unknown', tla: '?', crest: null };
  const crest = (id, size) => Avatar.crest({ src: team(id).crest, name: team(id).shortName, size });
  const table = (season) => d.standings.filter((s) => s.season === season && s.type === 'total').sort((a, b) => a.position - b.position);
  const seasonFinished = (season) => d.matches.filter((m) => m.season === season).every((m) => m.finished);

  // ======================================================================
  // All clubs
  // ======================================================================
  function showClubs(season) {
    $('clubs-view').hidden = false;
    $('team-view').hidden = true;
    document.title = 'Teams · Premier League Stats';
    const rows = table(season);
    $('clubs-intro').textContent = seasonFinished(season)
      ? `The ${rows.length} clubs of ${Season.label(season)}, in final table order. Pick one to see its season.`
      : `The ${rows.length} clubs of ${Season.label(season)}, in table order so far. Pick one to see its season.`;
    $('club-grid').innerHTML = rows.map((s) => {
      const t = team(s.teamId);
      return `<a class="card club-tile" href="teams.html?team=${t.id}&season=${season}">
        <span class="club-tile-pos tabular-nums">${s.position}</span>
        <img src="${esc(t.crest)}" alt="" class="club-tile-crest" loading="lazy">
        <span class="mt-auto block">
          <span class="block truncate font-display text-2xl font-bold leading-tight">${esc(t.shortName)}</span>
          <span class="text-sm text-muted tabular-nums">${s.points} pts · ${signed(s.goalDifference)} GD</span>
        </span>
      </a>`;
    }).join('');
  }

  // ======================================================================
  // One club
  // ======================================================================
  let ctx = null;           // { season, t, st, finished }
  const drawn = new Set();  // tabs drawn for the current ctx
  let posChart = null;
  let halvesChart = null;
  let lists = null;
  let squadTable = null;

  function showTeam(season) {
    $('clubs-view').hidden = true;
    $('team-view').hidden = false;
    $('back-link').href = `teams.html?season=${season}`;
    const t = d.teamById[teamId];

    if (!t) return missing({ title: 'Club not found', description: 'This link points to a club that isn\'t in the data. Pick one from the full list.', icon: 'shield', action: { label: 'All clubs', href: `teams.html?season=${season}` } });
    document.title = `${t.shortName} · Teams · Premier League Stats`;

    const st = table(season).find((s) => s.teamId === teamId);
    if (!st) {
      const played = d.standings.filter((s) => s.teamId === teamId && s.type === 'total').map((s) => s.season).sort();
      const latest = played[played.length - 1];
      return missing({
        title: `${t.shortName} weren't in the league in ${Season.label(season)}`,
        description: `They played in ${played.map(Season.label).join(' and ')}. Switch season to see them.`,
        icon: 'shield',
        action: { label: `Show ${Season.label(latest)}`, href: `teams.html?team=${teamId}&season=${latest}` },
        secondary: { label: 'All clubs', href: `teams.html?season=${season}` },
      });
    }

    $('team-missing').hidden = true;
    $('team-content').hidden = false;
    ctx = { season, t, st, finished: seasonFinished(season) };
    drawn.clear();
    showProfile();
    showPositionChart();
    drawTab(Tabs.get($('team-tabs')));
  }

  function missing(o) {
    $('team-content').hidden = true;
    $('team-missing').hidden = false;
    $('team-missing').innerHTML = '<div class="card"><div class="team-empty"></div></div>';
    EmptyState.render($('team-missing').querySelector('.team-empty'), o);
  }

  // ---------- Header ----------
  function showProfile() {
    const { season, t, st, finished } = ctx;
    const coach = d.coaches.find((c) => c.season === season && c.teamId === t.id);
    const pills = [
      finished ? '' : Badge.pill('Partial season', { tone: 'silver', icon: 'hourglass' }),
      finished && st.position === 1 ? Badge.tier('Champions', { tier: 'silver', size: 'sm' }) : '',
      finished && st.position >= 18 ? Badge.tier('Relegated', { tier: 'loss', size: 'sm' }) : '',
      Badge.pill(t.venue, { icon: 'map-pin' }),
      coach ? Badge.pill(coach.name, { icon: 'user-round' }) : '',
    ].join('');
    Profile.render($('team-profile'), {
      lines: t.shortName.split(' '),
      name: t.name,
      crest: t.crest,
      watermark: t.crest,
      meta: pills,
      stats: [
        { label: finished ? 'Final position' : 'Position', value: st.position },
        { label: 'Points', value: st.points },
        { label: 'Goal difference', value: st.goalDifference },
        { label: 'Played', value: st.played },
      ],
    });
    Badge.icons($('team-profile'));
  }

  // ---------- League position chart ----------
  function showPositionChart() {
    const { season, t } = ctx;
    const rows = d.positions.filter((r) => r.season === season && r.teamId === t.id).sort((a, b) => a.matchday - b.matchday);
    const data = rows.map((r) => ({ x: r.matchday, y: r.position }));
    $('pos-sub').textContent = `After every matchday of ${Season.label(season)}`;
    const now = rows[rows.length - 1];
    $('pos-chart').setAttribute('aria-label', `League position after every matchday. Now ${now ? ordinal(now.position) : 'unknown'}.`);

    const options = {
      chart: { type: 'line', height: 260, background: 'transparent', fontFamily: 'Manrope, sans-serif', toolbar: { show: false }, zoom: { enabled: false }, animations: { enabled: !matchMedia('(prefers-reduced-motion: reduce)').matches } },
      theme: { mode: 'dark' },
      series: [{ name: 'Position', data }],
      colors: ['#86B1EA'],
      stroke: { width: 3, curve: 'straight' },
      markers: { size: 4, strokeWidth: 0, hover: { size: 6 } },
      grid: { borderColor: '#2A2F37', strokeDashArray: 3, xaxis: { lines: { show: false } } },
      xaxis: {
        type: 'numeric', min: 1, max: Math.max(rows.length, 1), tickAmount: Math.min(Math.max(rows.length - 1, 1), 12),
        labels: { style: { colors: '#8D94A0' }, formatter: (v) => `${Math.round(v)}` },
        axisBorder: { show: false }, axisTicks: { show: false },
        title: { text: 'Matchday', style: { color: '#8D94A0', fontWeight: 500 } },
        tooltip: { enabled: false },
      },
      yaxis: {
        reversed: true, min: 1, max: 20, tickAmount: 19,
        labels: { style: { colors: '#8D94A0' }, formatter: (v) => ([1, 5, 10, 15, 20].includes(Math.round(v)) ? `${Math.round(v)}` : '') },
      },
      tooltip: {
        theme: 'dark',
        x: { formatter: (v) => `Matchday ${v}` },
        y: { formatter: (v) => ordinal(v), title: { formatter: () => '' } },
      },
    };
    if (!posChart) {
      posChart = new ApexCharts($('pos-chart'), options);
      posChart.render();
    } else {
      posChart.updateOptions({ xaxis: options.xaxis, series: options.series });
    }
  }

  // ---------- Tabs ----------
  const drawers = { overview: drawOverview, matches: drawMatches, squad: drawSquad, stats: drawStats, transfers: drawTransfers };
  function drawTab(id) {
    if (!ctx || drawn.has(id) || !drawers[id]) return;
    drawn.add(id);
    drawers[id]();
  }
  $('team-tabs').addEventListener('tabchange', (e) => drawTab(e.detail.id));

  // ======================================================================
  // Overview
  // ======================================================================
  function drawOverview() {
    if (ctx.finished) seasonSummary(); else nextFixtures();
    formCard();
    homeAway();
    streaksCard();
    biggest('ov-win', 'Biggest win', 'biggestWin', 'No wins yet this season.');
    biggest('ov-loss', 'Biggest defeat', 'biggestDefeat', 'No defeats yet this season.');
  }

  const toneFor = (n) => (n <= 2 ? 'win' : n >= 4 ? 'loss' : 'draw');

  function nextFixtures() {
    const run = d.fixtureRun.find((r) => r.season === ctx.season && r.teamId === ctx.t.id);
    const next = run?.next || [];
    const el = $('ov-top');
    el.innerHTML = `
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <h2 class="font-display text-3xl font-bold">Next ${next.length || ''} fixtures</h2>
        ${run ? `<p class="text-sm text-muted">Average difficulty <span class="font-semibold text-ink tabular-nums">${run.averageDifficultyNext5.toFixed(1)}</span> of 5</p>` : ''}
      </div>
      <div class="fixture-tiles mt-5">${next.map((f, i) => `
        <div class="fixture-tile">
          <div class="flex items-center justify-between gap-2">
            ${Badge.pill(f.home ? 'Home' : 'Away', { tone: f.home ? 'accent' : 'muted', size: 'sm' })}
            <span class="text-xs text-muted">MD ${f.gameweek}</span>
          </div>
          <a href="teams.html?team=${f.opponentId}&season=${ctx.season}" class="fixture-tile-team">
            ${crest(f.opponentId, 48)}
            <span class="truncate font-semibold">${esc(team(f.opponentId).shortName)}</span>
          </a>
          <p class="text-xs text-muted">${shortDate.format(new Date(f.date))}, ${clock.format(new Date(f.date))}</p>
          <div id="fx-diff-${i}" class="mt-3" data-tooltip="FPL difficulty ${f.difficulty} of 5" data-tooltip-description="1 is the easiest game, 5 the hardest."></div>
        </div>`).join('')}
      </div>`;
    if (!next.length) {
      el.querySelector('.fixture-tiles').innerHTML = '<div class="team-empty"></div>';
      EmptyState.render(el.querySelector('.team-empty'), { title: 'No fixtures left', description: 'Every match this season has been played.', icon: 'calendar' });
    }
    next.forEach((f, i) => ProgressBar.segments($(`fx-diff-${i}`), { value: f.difficulty, tone: toneFor(f.difficulty), format: (x) => `${Math.round(x)}`, label: '' }));
  }

  function seasonSummary() {
    const { season, t, st } = ctx;
    const prev = table(season - 1).find((s) => s.teamId === t.id);
    const hasPrevSeason = table(season - 1).length > 0;
    let compare;
    if (prev) {
      const move = prev.position - st.position;
      const pts = st.points - prev.points;
      compare = `${move > 0 ? `Up ${move} place${move > 1 ? 's' : ''}` : move < 0 ? `Down ${-move} place${move < -1 ? 's' : ''}` : 'Same position'} from ${ordinal(prev.position)} in ${Season.label(season - 1)}, ${pts >= 0 ? `${pts} points more` : `${-pts} points fewer`} (${prev.points}).`;
    } else {
      compare = hasPrevSeason ? `Promoted: ${Season.label(season)} was their first season back in the league.` : `${Season.label(season)} is the first season in the data, so there's nothing to compare with.`;
    }
    $('ov-top').innerHTML = `
      <h2 class="font-display text-3xl font-bold">How ${Season.label(season)} ended</h2>
      <div class="mt-5 flex flex-wrap items-end gap-x-12 gap-y-5">
        <div><p class="text-xs text-muted">Finished</p><p class="text-metal font-display text-7xl font-extrabold leading-none">${ordinal(st.position)}</p></div>
        <div><p class="text-xs text-muted">Points</p><p class="font-display text-5xl font-bold leading-none tabular-nums">${st.points}</p></div>
        <div><p class="text-xs text-muted">Won, drawn, lost</p><p class="font-display text-5xl font-bold leading-none tabular-nums">${st.won}–${st.drawn}–${st.lost}</p></div>
        ${prev ? `<div><p class="text-xs text-muted">Places vs ${Season.label(season - 1)}</p><p class="mt-1">${Badge.delta(prev.position - st.position)}</p></div>` : ''}
      </div>
      <p class="mt-5 max-w-prose text-sm text-muted">${esc(compare)}</p>`;
  }

  function formCard() {
    const f = d.form.find((x) => x.season === ctx.season && x.teamId === ctx.t.id && x.type === 'total');
    const el = $('ov-form');
    const list = f?.form || [];
    const ids = f?.matchIds || [];
    el.innerHTML = `
      <h2 class="font-display text-3xl font-bold">Form</h2>
      <p class="mt-1 text-sm text-muted">${ctx.finished ? 'Last five games of the season' : 'Last five games'}, oldest to newest</p>
      <ul class="mt-4 flex flex-col">${[...ids].reverse().map((id) => {
        const m = d.matchById[id];
        if (!m) return '';
        const home = m.homeTeamId === ctx.t.id;
        const opp = home ? m.awayTeamId : m.homeTeamId;
        const gf = home ? m.homeGoals : m.awayGoals;
        const ga = home ? m.awayGoals : m.homeGoals;
        const r = gf > ga ? 'W' : gf < ga ? 'L' : 'D';
        return `<li class="form-line">
          ${Badge.form(r)}
          ${crest(opp, 20)}
          <span class="min-w-0 flex-1 truncate text-sm">${home ? 'v' : 'at'} ${esc(team(opp).shortName)}</span>
          <span class="font-semibold tabular-nums">${gf}–${ga}</span>
        </li>`;
      }).join('')}</ul>`;
    if (!list.length) {
      el.querySelector('ul').innerHTML = '<li class="text-sm text-muted">No games played yet.</li>';
    }
  }

  // Club colour names from teams.json, tuned to read on the dark cards.
  const CLUB_COLOURS = {
    red: '#E5484D', black: '#7D8592', white: '#E3E6EB', claret: '#B8456E', 'sky blue': '#7CC4F0',
    blue: '#3E7BFA', 'royal blue': '#4F74FF', 'navy blue': '#6079D6', orange: '#F28C28', gold: '#F5C542',
  };
  function clubColours(t) {
    const list = (t.colors || []).map((c) => CLUB_COLOURS[c.toLowerCase()]).filter(Boolean);
    return { home: list[0] || '#86B1EA', away: list[1] || list[0] || '#C9CED6' };
  }

  function homeAway() {
    const s = d.stats.find((x) => x.season === ctx.season && x.teamId === ctx.t.id);
    const el = $('ov-homeaway');
    if (!s) { el.innerHTML = ''; return; }
    const c = clubColours(ctx.t);
    const rows = [
      ['Won', s.home.won, s.away.won],
      ['Drawn', s.home.drawn, s.away.drawn],
      ['Lost', s.home.lost, s.away.lost],
      ['Scored', s.home.gf, s.away.gf],
      ['Conceded', s.home.ga, s.away.ga],
      ['Points', s.home.points, s.away.points],
    ];
    el.innerHTML = `
      <h2 class="font-display text-3xl font-bold">Home and away</h2>
      <div class="mt-3 flex items-center justify-between text-sm font-semibold">
        <span class="flex items-center gap-2"><span class="size-2.5 rounded-full" style="background:${c.home}"></span>Home <span class="font-normal text-muted">${s.home.played} ${s.home.played === 1 ? 'game' : 'games'}</span></span>
        <span class="flex items-center gap-2"><span class="font-normal text-muted">${s.away.played} ${s.away.played === 1 ? 'game' : 'games'}</span>Away<span class="size-2.5 rounded-full" style="background:${c.away}"></span></span>
      </div>
      <dl class="mirror mt-3">${rows.map(([label, h, a]) => {
        const max = Math.max(h, a, 1);
        return `<div class="mirror-row">
          <span class="mirror-val tabular-nums">${h}</span>
          <span class="mirror-bar is-home"><span style="width:${(h / max) * 100}%;background:${c.home}"></span></span>
          <dt class="mirror-label">${label}</dt>
          <span class="mirror-bar"><span style="width:${(a / max) * 100}%;background:${c.away}"></span></span>
          <span class="mirror-val tabular-nums">${a}</span>
        </div>`;
      }).join('')}</dl>`;
  }

  function streaksCard() {
    const s = d.streaks.find((x) => x.season === ctx.season && x.teamId === ctx.t.id);
    const names = [
      ['win', 'wins in a row', 'win'], ['unbeaten', 'games unbeaten', 'win'], ['scored', 'games in a row with a goal', 'accent'],
      ['cleanSheet', 'clean sheets in a row', 'accent'], ['loss', 'defeats in a row', 'loss'],
      ['winless', 'games without a win', 'loss'], ['failedToScore', 'games without scoring', 'loss'],
    ];
    const runs = s ? names.filter(([k]) => s[k]?.current >= 2).map(([k, text, tone]) => ({ n: s[k].current, text, tone })) : [];
    // The good runs' longest this season, so the card says something even with no run going.
    const bests = s ? names.slice(0, 4).filter(([k]) => s[k]?.longest >= 2).map(([k, text]) => ({ n: s[k].longest, text })) : [];
    $('ov-streaks').innerHTML = `
      <h2 class="font-display text-3xl font-bold">${ctx.finished ? 'Runs at the end' : 'Current runs'}</h2>
      <p class="mt-1 text-sm text-muted">${ctx.finished ? 'Going into the summer' : 'Still going'}, two games or more</p>
      <ul class="mt-4 flex flex-col gap-3">${runs.length ? runs.map((r) => `
        <li class="flex items-center gap-4">
          <span class="streak-num font-display text-4xl font-bold leading-none tabular-nums" data-tone="${r.tone}">${r.n}</span>
          <span class="text-sm">${r.text}</span>
        </li>`).join('') : '<li class="text-sm text-muted">No runs of two or more right now.</li>'}
      </ul>
      ${bests.length ? `<h3 class="mt-6 text-xs font-semibold text-muted">Season bests</h3>
      <ul class="mt-2 flex flex-col gap-1.5">${bests.map((b) => `
        <li class="flex items-baseline gap-3 text-sm"><span class="w-6 text-right font-semibold tabular-nums">${b.n}</span><span class="text-muted">${b.text}</span></li>`).join('')}
      </ul>` : ''}`;
  }

  function biggest(id, title, key, none) {
    const s = d.stats.find((x) => x.season === ctx.season && x.teamId === ctx.t.id);
    const b = s?.[key];
    const el = $(id);
    if (!b) {
      el.innerHTML = `<h2 class="font-display text-3xl font-bold">${title}</h2><p class="mt-3 text-sm text-muted">${none}</p>`;
      return;
    }
    const m = d.matchById[b.matchId];
    const tone = key === 'biggestWin' ? 'win' : 'loss';
    el.innerHTML = `
      <div class="flex items-baseline justify-between gap-3">
        <h2 class="font-display text-3xl font-bold">${title}</h2>
        ${m ? `<p class="text-sm text-muted">${longDate.format(new Date(m.date))}</p>` : ''}
      </div>
      <div class="biggest mt-6">
        <span class="biggest-side">${crest(ctx.t.id, 56)}<span class="truncate text-sm font-semibold">${esc(ctx.t.shortName)}</span></span>
        <span class="biggest-score font-display font-extrabold tabular-nums" data-tone="${tone}">${b.gf}–${b.ga}</span>
        <span class="biggest-side">${crest(b.opponentId, 56)}<span class="truncate text-sm font-semibold">${esc(team(b.opponentId).shortName)}</span></span>
      </div>
      <p class="mt-4 text-center text-sm text-muted">${b.home ? 'At home' : 'Away'}${m ? `, matchday ${m.matchday}` : ''}</p>`;
  }

  // ======================================================================
  // Matches
  // ======================================================================
  function drawMatches() {
    const { season, t, finished } = ctx;
    const mine = d.matches.filter((m) => m.season === season && (m.homeTeamId === t.id || m.awayTeamId === t.id));
    const results = mine.filter((m) => m.finished);
    const fixtures = mine.filter((m) => !m.finished);
    $('m-fixtures-card').hidden = finished;
    $('m-results-card').classList.toggle('md:col-span-6', finished);
    $('m-results-card').classList.toggle('md:col-span-3', !finished);
    $('m-results-sub').textContent = `${results.length} played, newest first`;
    const common = { teams: d.teamById, referees: d.refById, difficulty: d.diffByMatch, teamId: t.id };
    const emptyResults = { title: 'No results yet', description: 'Results appear here after the first matchday.', icon: 'calendar' };
    const emptyFixtures = { title: 'No fixtures left', description: 'Every match this season has been played.', icon: 'calendar' };
    if (!lists) {
      lists = {
        results: MatchList.create($('m-results'), { ...common, label: `${t.shortName} results`, matches: results, order: 'newest', empty: emptyResults }),
        fixtures: MatchList.create($('m-fixtures'), { ...common, label: `${t.shortName} fixtures`, matches: fixtures, order: 'oldest', empty: emptyFixtures }),
      };
    } else {
      lists.results.setMatches(results, { teamId: t.id, empty: emptyResults });
      lists.fixtures.setMatches(fixtures, { teamId: t.id, empty: emptyFixtures });
    }
  }

  // ======================================================================
  // Squad
  // ======================================================================
  const bigPhoto = (url) => (url && url.includes('/110x140/') ? url.replace('/110x140/', '/500x500/') : null);

  function squadRows() {
    return d.playerStats
      .filter((p) => p.season === ctx.season && p.teamId === ctx.t.id && p.minutes > 0)
      .map((p) => ({ ...p, photo: d.playerByCode[p.fplCode] }));
  }

  function drawSquad() {
    const rows = squadRows();
    $('sq-sub').textContent = `${rows.length} players who played in the league this season`;

    // Top 3 by goals plus assists, then minutes.
    const stars = [...rows].sort((a, b) => (b.goals + b.assists) - (a.goals + a.assists) || b.minutes - a.minutes).slice(0, 3);
    [0, 1, 2].forEach((i) => {
      const el = $(`sq-star-${i}`);
      const p = stars[i];
      if (!p) { el.innerHTML = ''; return; }
      const photos = [bigPhoto(p.photo?.photoUrl), p.photo?.photoUrl, p.photo?.photoUrlFallback].filter(Boolean);
      el.innerHTML = `
        <a href="players.html?player=${p.fplCode}&season=${ctx.season}" class="squad-star-link">
          <span class="relative z-10 flex flex-col">
            <span class="text-sm text-muted">${i === 0 ? 'Most goals and assists' : `${ordinal(i + 1)} most involved`}</span>
            <span class="mt-1 font-display text-3xl font-bold leading-tight">${esc(p.displayName || p.name)}</span>
            <span class="mt-auto flex gap-6 pt-6">
              <span><span class="block font-display text-5xl font-bold leading-none tabular-nums">${p.goals}</span><span class="text-xs text-muted">Goals</span></span>
              <span><span class="block font-display text-5xl font-bold leading-none tabular-nums">${p.assists}</span><span class="text-xs text-muted">Assists</span></span>
            </span>
          </span>
          <span class="squad-star-photo" aria-hidden="true">
            ${photos.length ? `<img src="${esc(photos[0])}" data-fallbacks="${esc(photos.slice(1).join('|'))}" alt="" onerror="this.dataset.fallbacks ? (this.src = this.dataset.fallbacks.split('|')[0], this.dataset.fallbacks = this.dataset.fallbacks.split('|').slice(1).join('|')) : this.remove()">` : ''}
          </span>
        </a>`;
    });

    // Same naming as the Players list: the usual short name, with the full name under it.
    const shortName = (r) => r.displayName || r.photo?.displayName || r.name;
    const columns = [
      {
        id: 'player', header: 'Player', width: 'minmax(200px, 2.4fr)', value: (r) => r.name,
        cell: (r) => `<a href="players.html?player=${r.fplCode}&season=${Season.get()}" class="squad-player-link">${DataTable.person({ name: shortName(r), sub: esc(shortName(r) !== r.name ? r.name : ''), photos: [r.photo?.photoUrl, r.photo?.photoUrlFallback] })}</a>`,
      },
      { id: 'pos', header: 'Pos', width: '64px', value: (r) => ['GK', 'DEF', 'MID', 'FWD'].indexOf(r.positionGroup), cell: (r) => DataTable.badge(r.positionGroup || '?', 'muted') },
      { id: 'apps', header: 'Apps', width: '64px', align: 'end', numeric: true, value: (r) => r.appearances },
      { id: 'mins', header: 'Mins', width: '76px', align: 'end', numeric: true, value: (r) => r.minutes, cell: (r) => r.minutes.toLocaleString('en-GB') },
      { id: 'goals', header: 'Goals', width: '68px', align: 'end', numeric: true, value: (r) => r.goals },
      { id: 'assists', header: 'Assists', width: '72px', align: 'end', numeric: true, value: (r) => r.assists },
    ];
    $('sq-phone').innerHTML = `<ul class="squad-phone-list">${DataTable.sortRows(rows, columns, { columnId: 'mins', direction: 'desc' }).map((r) => {
      const name = shortName(r);
      return `<li><a class="squad-phone-card" href="players.html?player=${r.fplCode}&season=${Season.get()}">
        ${Avatar.player({ name, photos: [r.photo?.photoUrl, r.photo?.photoUrlFallback], size: 38, tooltip: false })}
        <span class="sq-main">
          <span class="sq-name">${esc(name)}</span>
          ${r.name !== name ? `<span class="sq-sub">${esc(r.name)}</span>` : ''}
        </span>
        <span class="sq-pos">${DataTable.badge(r.positionGroup || '?', 'muted')}</span>
        <span class="sq-meta"><span><b>${r.appearances}</b> apps</span><span><b>${r.minutes.toLocaleString('en-GB')}</b> mins</span><span><b>${r.goals}</b> G</span><span><b>${r.assists}</b> A</span></span>
      </a></li>`;
    }).join('')}</ul>`;
    if (squadTable) return squadTable.setRows(rows);
    squadTable = DataTable.create($('sq-table'), {
      label: `${ctx.t.shortName} squad`, rows, columns,
      getRowId: (r) => r.fplCode, rowHeight: 56, visibleRows: 10, minWidth: 560,
      defaultSort: { columnId: 'mins', direction: 'desc' },
    });
  }

  // ======================================================================
  // Stats
  // ======================================================================
  // Rank among the season's clubs, sharing places on ties. most = true ranks the biggest value first.
  function rank(season, pick, most = true) {
    const all = d.stats.filter((s) => s.season === season);
    const mine = pick(all.find((s) => s.teamId === ctx.t.id));
    const better = all.filter((s) => (most ? pick(s) > mine : pick(s) < mine)).length;
    const tied = all.filter((s) => pick(s) === mine).length > 1;
    return { place: better + 1, of: all.length, tied, word: most ? 'most' : 'fewest' };
  }
  // "Most", "Joint fewest", "3rd most", "Joint 2nd most"
  function rankText({ place, tied, word }) {
    const text = place === 1 ? word : `${ordinal(place)} ${word}`;
    const full = tied ? `joint ${text}` : text;
    return full[0].toUpperCase() + full.slice(1);
  }

  function drawStats() {
    const { season, t, finished } = ctx;
    const s = d.stats.find((x) => x.season === season && x.teamId === t.id);
    const rows = d.positions.filter((r) => r.season === season && r.teamId === t.id).sort((a, b) => a.matchday - b.matchday);
    const series = (key) => rows.map((r) => ({ label: `MD${r.matchday}`, value: r[key] }));
    const so = finished ? '' : ' so far';

    const pts = rank(season, (x) => x.points);
    KpiCard.render($('st-points'), {
      title: 'Points', description: `${rankText(pts)} in the league${so}`,
      data: series('points'), aggregate: 'last', delta: 'change', deltaStyle: 'sign', deltaLabel: (prev, last) => `in ${last.label.replace('MD', 'matchday ')}`,
    });
    const gf = rank(season, (x) => x.gf);
    KpiCard.render($('st-gf'), {
      title: 'Goals scored', description: `${rankText(gf)} in the league${so}`,
      data: series('gf'), aggregate: 'last', delta: 'change', deltaStyle: 'sign', deltaLabel: (prev, last) => `in ${last.label.replace('MD', 'matchday ')}`,
    });
    const ga = rank(season, (x) => x.ga, false);
    KpiCard.render($('st-ga'), {
      title: 'Goals conceded', description: `${rankText(ga)} in the league${so}`,
      data: series('ga'), aggregate: 'last', delta: 'change', deltaStyle: 'sign', deltaLabel: (prev, last) => `in ${last.label.replace('MD', 'matchday ')}`, upIsGood: false,
    });

    const items = [
      ['Clean sheets', s.cleanSheets, rank(season, (x) => x.cleanSheets), 'Games where they conceded no goals.'],
      ['Both teams scored', s.bothTeamsScored, rank(season, (x) => x.bothTeamsScored), 'Games where both sides scored at least once.'],
      ['Over 2.5 goals', s.over2_5Goals, rank(season, (x) => x.over2_5Goals), 'Games with three or more goals in total.'],
      ['Failed to score', s.failedToScore, rank(season, (x) => x.failedToScore, false), 'Games where they didn\'t score.'],
    ];
    $('st-ranks').innerHTML = `
      <h2 class="font-display text-3xl font-bold">Game by game</h2>
      <p class="mt-1 text-sm text-muted">Out of ${s.played} games, with their rank among the ${pts.of} clubs</p>
      <dl class="rank-grid mt-6">${items.map(([label, value, r, help]) => `
        <div>
          <dt class="text-sm text-muted" data-tooltip="${esc(label)}" data-tooltip-description="${esc(help)}">${label}</dt>
          <dd class="mt-1 flex items-baseline gap-3">
            <span class="font-display text-6xl font-bold leading-none tabular-nums">${value}</span>
            <span class="text-sm ${r.place <= 3 ? 'text-silver' : 'text-muted'}">${rankText(r)}</span>
          </dd>
        </div>`).join('')}
      </dl>`;

    halves(s);
    halfTime(s);
  }

  function halves(s) {
    const options = {
      chart: { type: 'bar', height: 240, background: 'transparent', fontFamily: 'Manrope, sans-serif', toolbar: { show: false }, animations: { enabled: !matchMedia('(prefers-reduced-motion: reduce)').matches } },
      theme: { mode: 'dark' },
      series: [
        { name: 'Scored', data: [s.firstHalf.gf, s.secondHalf.gf] },
        { name: 'Conceded', data: [s.firstHalf.ga, s.secondHalf.ga] },
      ],
      colors: ['#86B1EA', '#8D94A0'],
      stroke: { show: true, width: 4, colors: ['transparent'] },
      fill: { opacity: 1 },
      plotOptions: { bar: { columnWidth: '52%', borderRadius: 6, borderRadiusApplication: 'end', dataLabels: { position: 'top' } } },
      dataLabels: { enabled: true, offsetY: -22, style: { colors: ['#EDEFF2'], fontWeight: 600, fontSize: '13px' } },
      xaxis: { categories: ['First half', 'Second half'], labels: { style: { colors: '#8D94A0' } }, axisBorder: { show: false }, axisTicks: { show: false } },
      yaxis: { show: false },
      grid: { show: false, padding: { top: 10 } },
      legend: { position: 'top', horizontalAlign: 'left', labels: { colors: '#EDEFF2' }, markers: { size: 6 } },
      tooltip: { theme: 'dark' },
      states: { hover: { filter: { type: 'lighten' } } },
    };
    $('st-halves').setAttribute('aria-label', `First half: scored ${s.firstHalf.gf}, conceded ${s.firstHalf.ga}. Second half: scored ${s.secondHalf.gf}, conceded ${s.secondHalf.ga}.`);
    if (!halvesChart) {
      halvesChart = new ApexCharts($('st-halves'), options);
      halvesChart.render();
    } else {
      halvesChart.updateSeries(options.series);
    }
  }

  function halfTime(s) {
    // Worked out from the match scores, so every half-time state has won, drawn and lost.
    const count = { Leading: [0, 0, 0], Level: [0, 0, 0], Behind: [0, 0, 0] };
    d.matches.forEach((m) => {
      if (m.season !== ctx.season || !m.finished || m.halfTimeHome == null) return;
      const home = m.homeTeamId === ctx.t.id;
      if (!home && m.awayTeamId !== ctx.t.id) return;
      const ht = home ? m.halfTimeHome - m.halfTimeAway : m.halfTimeAway - m.halfTimeHome;
      const ft = home ? m.homeGoals - m.awayGoals : m.awayGoals - m.homeGoals;
      count[ht > 0 ? 'Leading' : ht < 0 ? 'Behind' : 'Level'][ft > 0 ? 0 : ft === 0 ? 1 : 2] += 1;
    });
    const rows = Object.entries(count).map(([label, [w, dr, l]]) => [label, w + dr + l, w, dr, l]);
    $('st-ht').innerHTML = `
      <h2 class="font-display text-3xl font-bold">At half-time</h2>
      <p class="mt-1 text-sm text-muted">How games ended from each half-time score</p>
      <div class="mt-5 flex flex-col gap-5">${rows.map(([label, n, w, dr, l]) => `
        <div>
          <div class="flex items-baseline justify-between gap-3 text-sm">
            <span><span class="font-semibold">${label}</span> <span class="text-muted">in ${n} game${n === 1 ? '' : 's'}</span></span>
            <span class="text-muted tabular-nums">${w} won, ${dr} drawn, ${l} lost</span>
          </div>
          <div class="ht-bar mt-2" aria-hidden="true">
            ${n ? `<span style="flex:${w}" data-tone="win"></span><span style="flex:${dr}" data-tone="draw"></span><span style="flex:${l}" data-tone="loss"></span>` : ''}
          </div>
        </div>`).join('')}
      </div>
      <div class="mt-6 flex flex-wrap gap-x-10 gap-y-4">
        <div><p class="font-display text-4xl font-bold leading-none tabular-nums">${s.pointsFromTrailingAtHalfTime}</p><p class="mt-1 text-xs text-muted">Points won from behind</p></div>
        <div><p class="font-display text-4xl font-bold leading-none tabular-nums">${s.pointsDroppedFromLeadingAtHalfTime}</p><p class="mt-1 text-xs text-muted">Points dropped from ahead</p></div>
      </div>`;
  }

  // ======================================================================
  // Transfers
  // ======================================================================
  // A move belongs to the season the player first played for the new club; a player who left
  // the league belongs to the season after their last one (the summer they left).
  function moveSeason(x) {
    if (x.type === 'left_premier_league') return x.lastSeasonWithOldClub != null ? Math.min(x.lastSeasonWithOldClub + 1, Season.CURRENT_SEASON) : null;
    if (x.firstSeasonWithNewClub != null) return x.firstSeasonWithNewClub;
    return x.lastSeasonWithOldClub != null ? x.lastSeasonWithOldClub + 1 : null;
  }

  function drawTransfers() {
    const { season, t } = ctx;
    const moves = d.transfers.filter((x) => moveSeason(x) === season);
    const arrivals = moves.filter((x) => x.toTeamId === t.id && x.type !== 'left_premier_league');
    const departures = moves.filter((x) => x.fromTeamId === t.id);
    const first = season === Season.SEASONS[0];

    $('tr-note').textContent = `Moves in the summer before and during ${Season.label(season)}, worked out from who played for which club. Loans look like transfers, and players who joined from outside the Premier League without playing for another league club aren't listed.${first ? ' This is the first season in the data, so only moves during the season show.' : ''}`;

    const person = (x, otherId, other) => {
      const p = d.playerByCode[x.fplCode];
      const when = x.window === 'same_season' ? 'During the season' : x.window === 'between_seasons' ? 'In the summer' : '';
      return `<li>
        <a href="players.html?player=${x.fplCode}&season=${ctx.season}" class="transfer-row">
          ${Avatar.player({ name: x.name, photos: [p?.photoUrl, p?.photoUrlFallback], size: 44, tooltip: false })}
          <span class="min-w-0 flex-1">
            <span class="block truncate font-semibold">${esc(p?.displayName || x.name)}</span>
            <span class="block truncate text-xs text-muted">${when}${p?.positionGroup ? `${when ? ', ' : ''}${p.positionGroup}` : ''}</span>
          </span>
          <span class="flex min-w-0 items-center gap-2 text-sm">${otherId ? crest(otherId, 22) : ''}<span class="truncate">${esc(other)}</span></span>
        </a>
      </li>`;
    };

    const list = (items, render, emptyText) => (items.length
      ? `<ul class="flex flex-col">${items.map(render).join('')}</ul>`
      : `<p class="text-sm text-muted">${emptyText}</p>`);

    $('tr-in').innerHTML = list(arrivals, (x) => (x.type === 'returned_to_premier_league'
      ? person(x, null, 'Back in the league')
      : person(x, x.fromTeamId, `From ${team(x.fromTeamId).shortName}`)), 'No arrivals from other league clubs.');
    $('tr-out').innerHTML = list(departures, (x) => (x.type === 'left_premier_league'
      ? person(x, null, 'Left the league')
      : person(x, x.toTeamId, `To ${team(x.toTeamId).shortName}`)), 'No departures found.');
  }

  // ======================================================================
  async function render() {
    const season = Season.get();
    await getData();
    if (season !== Season.get()) return;
    if (teamId) showTeam(season); else showClubs(season);
  }

  Badge.icons($('back-link'));
  render();
  addEventListener('seasonchange', render);
})();
