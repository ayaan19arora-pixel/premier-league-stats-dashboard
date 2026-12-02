// Home page: the chosen season at a glance.
// League leader (hero), top of the table, latest results, top scorers and next fixtures.
// Everything is redrawn when the season switcher changes.
(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0');

  let data = null;
  let lists = null;

  async function getData() {
    if (data) return data;
    const [teams, standings, form, matches, scorers, players, referees, difficulty] = await Promise.all([
      getJson('data/clean/teams.json'),
      getJson('data/clean/standings.json'),
      getJson('data/computed/form.json'),
      getJson('data/clean/matches.json'),
      getJson('data/clean/top_scorers.json'),
      getJson('data/clean/players.json'),
      getJson('data/clean/referees.json'),
      getJson('data/clean/fixture_difficulty.json'),
    ]);
    data = {
      teams: Object.fromEntries(teams.map((t) => [t.id, t])),
      standings, form, matches, scorers,
      players: Object.fromEntries(players.map((p) => [p.fplCode, p])),
      referees: Object.fromEntries(referees.map((r) => [r.id, r])),
      difficulty: Object.fromEntries(difficulty.map((d) => [d.matchId, d])),
    };
    return data;
  }

  async function render() {
    const season = Season.get();
    Skeleton.reset($('home-table'));
    Skeleton.reset($('home-scorers'));

    const d = await getData();
    if (season !== Season.get()) return; // switched again while loading

    const table = d.standings
      .filter((s) => s.season === season && s.type === 'total')
      .sort((a, b) => a.position - b.position);
    const seasonMatches = d.matches.filter((m) => m.season === season);
    const played = seasonMatches.filter((m) => m.finished);
    const finished = played.length === seasonMatches.length;

    $('home-intro').textContent = finished
      ? `How ${Season.label(season)} finished.`
      : `${Season.label(season)} so far.`;

    showLeader(d, table, finished, season);
    showTable(d, table, season);
    showScorers(d, season);
    showMatches(d, seasonMatches, played, finished, season);
  }

  // ---------- League leader ----------
  function showLeader(d, table, finished, season) {
    const [top, second] = table;
    const t = d.teams[top.teamId];
    const gap = top.points - (second?.points ?? top.points);
    const form = d.form.find((f) => f.season === season && f.teamId === top.teamId && f.type === 'total')?.form || [];

    $('leader-kicker').textContent = finished ? Season.label(season) : 'League leader';
    $('leader-tags').innerHTML = finished
      ? Badge.tier('Champions', { tier: 'silver', size: 'sm' })
      : Badge.pill('Partial season', { tone: 'silver', icon: 'hourglass' });
    Badge.icons($('leader-tags'));

    $('leader-name').textContent = t.shortName;
    fitName();
    $('leader-crest').src = t.crest;
    $('leader-crest').alt = '';
    const link = $('leader-link');
    link.href = `teams.html?team=${t.id}`;
    link.setAttribute('aria-label', `${t.shortName} team page`);

    CountUp.to($('leader-points'), top.points);
    const rival = second ? d.teams[second.teamId].shortName : '2nd';
    const gapLabel = $('leader-gap-label');
    if (second && gap === 0) {
      // Level on points: show the goal difference that puts them top.
      gapLabel.textContent = `Ahead of ${rival} on GD`;
      gapLabel.dataset.short = 'GD lead';
      $('leader-gap').textContent = signed(top.goalDifference - second.goalDifference);
    } else {
      gapLabel.textContent = `Points ahead of ${rival}`;
      gapLabel.dataset.short = 'Pts lead';
      $('leader-gap').textContent = signed(gap);
    }
    $('leader-record').textContent = `${top.won}–${top.drawn}–${top.lost}`;
    $('leader-form').innerHTML = form.length ? Badge.formRow(form) : '<span class="text-sm text-muted">No games yet</span>';
  }

  // Long club names (Nottingham Forest) shrink to stay on one line. On phones the name
  // sits in its own grid column beside the crest, so use the element's own width.
  function fitName() {
    const el = $('leader-name');
    el.style.fontSize = '';
    let size = parseFloat(getComputedStyle(el).fontSize);
    while (el.scrollWidth > el.clientWidth && size > 24) {
      size -= 2;
      el.style.fontSize = `${size}px`;
    }
  }

  // ---------- Top of the table ----------
  function showTable(d, table, season) {
    $('table-link').href = `standings.html?season=${season}`;
    const rows = table.slice(0, 6).map((s) => {
      const t = d.teams[s.teamId];
      return `<a class="home-table-row" href="teams.html?team=${t.id}">
        <span class="text-muted tabular-nums">${s.position}</span>
        ${Avatar.crest({ src: t.crest, name: t.shortName, size: 24 })}
        <span class="truncate font-medium"><span class="home-name-full">${esc(t.shortName)}</span><span class="home-name-short">${esc(t.tla)}</span></span>
        <span class="home-col-p text-right text-muted tabular-nums">${s.played}</span>
        <span class="text-right text-muted tabular-nums">${signed(s.goalDifference)}</span>
        <span class="text-right font-semibold tabular-nums">${s.points}</span>
      </a>`;
    }).join('');
    Skeleton.fill($('home-table'), `<div class="flex flex-col">${rows}</div>`);
  }

  // ---------- Top scorers ----------
  function showScorers(d, season) {
    const all = d.scorers.filter((s) => s.season === season);
    const top = [...all].sort((a, b) => a.rank - b.rank).slice(0, 5);
    if (!top.length) {
      Skeleton.fill($('home-scorers'), '<div class="home-empty"></div>');
      EmptyState.render($('home-scorers').querySelector('.home-empty'), {
        title: 'No goals yet', description: 'Scorers appear here after the first matchday.', icon: 'trophy',
      });
      return;
    }
    // Players level on goals share a place, shown as "=3".
    const place = (s) => {
      const above = all.filter((o) => o.goals > s.goals).length + 1;
      return all.some((o) => o !== s && o.goals === s.goals) ? `=${above}` : above;
    };
    const rows = top.map((s) => {
      const p = d.players[s.fplCode];
      const t = d.teams[s.teamId];
      return `<a class="home-scorer" href="players.html?player=${s.fplCode}&season=${season}">
        <span class="w-6 text-sm text-muted tabular-nums">${place(s)}</span>
        ${Avatar.player({ name: s.name, photos: [p?.photoUrl, p?.photoUrlFallback], size: 44, tooltip: false })}
        <span class="min-w-0 flex-1">
          <span class="block truncate font-semibold">${esc(s.displayName || s.name)}</span>
          <span class="flex items-center gap-1.5 text-xs text-muted">
            ${Avatar.crest({ src: t?.crest, name: t?.shortName, size: 14 })}
            <span class="truncate">${esc(t?.shortName)}</span>
          </span>
        </span>
        <span class="font-display text-4xl font-bold leading-none tabular-nums">${s.goals}</span>
      </a>`;
    }).join('');
    Skeleton.fill($('home-scorers'), `<div class="flex flex-col">${rows}</div>`);
  }

  // ---------- Latest results and next fixtures ----------
  function showMatches(d, all, played, finished, season) {
    const lastMd = Math.max(0, ...played.map((m) => m.matchday));
    const results = played.filter((m) => m.matchday === lastMd);
    const upcoming = all.filter((m) => !m.finished);
    const nextMd = upcoming.length ? Math.min(...upcoming.map((m) => m.matchday)) : null;
    const fixtures = upcoming.filter((m) => m.matchday === nextMd);

    $('results-title').textContent = lastMd ? `Matchday ${lastMd}` : 'Latest results';
    $('results-sub').textContent = finished && lastMd === 38 ? 'The final day' : 'Latest results';
    $('fixtures-title').textContent = nextMd ? `Matchday ${nextMd}` : 'Next fixtures';
    $('fixtures-sub').textContent = nextMd ? 'Coming up. FPL difficulty for each club, 1 easy to 5 hard.' : 'Coming up';

    const emptyFixtures = {
      title: 'No fixtures left',
      description: `${Season.label(season)} is finished. Switch to ${Season.label(Season.CURRENT_SEASON)} to see upcoming games.`,
      icon: 'calendar',
    };
    const emptyResults = { title: 'No results yet', description: 'Results appear here after the first matchday.', icon: 'calendar' };
    const common = { teams: d.teams, referees: d.referees, difficulty: d.difficulty, maxHeight: 440 };

    if (!lists) {
      lists = {
        results: MatchList.create($('home-results'), { ...common, label: 'Latest results', matches: results, order: 'newest', empty: emptyResults }),
        fixtures: MatchList.create($('home-fixtures'), { ...common, label: 'Next fixtures', matches: fixtures, empty: emptyFixtures, showDifficulty: true }),
      };
    } else {
      lists.results.setMatches(results, { empty: emptyResults });
      lists.fixtures.setMatches(fixtures, { empty: emptyFixtures });
    }
  }

  render();
  addEventListener('seasonchange', render);
  addEventListener('resize', () => { if ($('leader-name').textContent) fitName(); });
})();
