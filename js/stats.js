// Scorers and stats page, three tabs:
//   Players: leaderboards (leader big with a cut-out photo, then places 2–10).
//   Clubs: streaks, top-5 club boards and a form table.
//   Records: the season in numbers next to the other seasons, biggest wins, highest-scoring games.
// Tabs are drawn when first opened and redrawn on season change.
(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const getJson = (path) => fetch(path).then((r) => r.json());
  const signed1 = (n) => (n > 0 ? `+${n.toFixed(1)}` : n < 0 ? `−${Math.abs(n).toFixed(1)}` : '0.0');
  const TZ = 'Europe/London';
  const dayFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: 'numeric', month: 'short' });

  let d = null;
  let season = null;
  const drawn = new Set();

  async function getData() {
    if (d) return d;
    const [teams, players, seasons, stats, streaks, form, records, matches] = await Promise.all([
      getJson('/data/clean/teams.json'),
      getJson('/data/clean/players.json'),
      getJson('/data/clean/player_seasons.json'),
      getJson('/data/computed/team_season_stats.json'),
      getJson('/data/computed/streaks.json'),
      getJson('/data/computed/form.json'),
      getJson('/data/computed/records.json'),
      getJson('/data/clean/matches.json'),
    ]);
    d = {
      teams: Object.fromEntries(teams.map((t) => [t.id, t])),
      players: Object.fromEntries(players.map((p) => [p.fplCode, p])),
      seasons, stats, streaks, form, records,
      matchById: Object.fromEntries(matches.map((m) => [m.id, m])),
      matches,
    };
    return d;
  }
  const team = (id) => d.teams[id] || { shortName: 'Unknown', crest: null };
  const crest = (id, size) => Avatar.crest({ src: team(id).crest, name: team(id).shortName, size });
  const finished = () => d.matches.filter((m) => m.season === season).every((m) => m.finished);

  // Shared places for ties: 1, 2, 2, 4 …
  function ranked(list, value) {
    let last = null;
    let place = 0;
    return list.map((x, i) => {
      const v = value(x);
      if (v !== last) { place = i + 1; last = v; }
      return { ...x, place, tied: false, v };
    }).map((x, i, all) => ({ ...x, tied: all.some((y, j) => j !== i && y.place === x.place) }));
  }

  // ======================================================================
  // Players: leaderboards
  // ======================================================================
  const bigPhoto = (url) => (url && url.includes('/110x140/') ? url.replace('/110x140/', '/500x500/') : null);

  const BOARDS = [
    { id: 'goals', title: 'Goals', value: (p) => p.goals, show: (p) => p.goals, unit: 'goals' },
    { id: 'assists', title: 'Assists', value: (p) => p.assists, show: (p) => p.assists, unit: 'assists' },
    { id: 'ga', title: 'Goals + assists', value: (p) => p.goals + p.assists, show: (p) => p.goals + p.assists, unit: 'involvements', sub: (p) => `${p.goals} goal${p.goals === 1 ? '' : 's'}, ${p.assists} assist${p.assists === 1 ? '' : 's'}` },
    {
      id: 'xg-over', title: 'Beating their xG', help: 'Goals minus expected goals (xG). Above zero means they score more than their chances usually produce.',
      value: (p) => p.goals - p.xG, show: (p) => signed1(p.goals - p.xG), unit: 'above xG', sub: (p) => `${p.goals} goal${p.goals === 1 ? '' : 's'} from ${p.xG.toFixed(1)} xG`, keep: (p) => p.goals - p.xG > 0,
    },
    {
      id: 'xg-under', title: 'Below their xG', help: 'Expected goals (xG) minus goals: chances that would usually have gone in but haven\'t.',
      value: (p) => p.xG - p.goals, show: (p) => signed1(p.goals - p.xG), unit: 'below xG', sub: (p) => `${p.goals} goal${p.goals === 1 ? '' : 's'} from ${p.xG.toFixed(1)} xG`, keep: (p) => p.xG - p.goals > 0,
    },
    { id: 'clean', title: 'Clean sheets', value: (p) => p.cleanSheets, show: (p) => p.cleanSheets, unit: 'clean sheets', keep: (p) => p.positionGroup === 'GK', note: 'Keepers' },
    { id: 'saves', title: 'Saves', value: (p) => p.saves, show: (p) => p.saves, unit: 'saves', keep: (p) => p.positionGroup === 'GK', note: 'Keepers' },
    {
      id: 'cards', title: 'Cards', help: 'Yellow and red cards together; more reds wins a tie.',
      value: (p) => p.yellowCards + p.redCards + p.redCards / 100, show: (p) => p.yellowCards + p.redCards, unit: 'cards',
      sub: (p) => `${p.yellowCards} yellow${p.redCards ? `, ${p.redCards} red` : ''}`, keep: (p) => p.yellowCards + p.redCards > 0,
    },
    { id: 'fpl', title: 'FPL points', help: 'Fantasy Premier League points: one score for everything a player did.', value: (p) => p.fplPoints, show: (p) => p.fplPoints, unit: 'points' },
  ];

  function drawPlayers() {
    const pool = d.seasons.filter((p) => p.season === season && p.minutes > 0);
    BOARDS.forEach((b) => {
      const list = pool.filter((p) => (b.keep ? b.keep(p) : b.value(p) > 0))
        .sort((x, y) => b.value(y) - b.value(x) || x.minutes - y.minutes);
      const top = ranked(list.slice(0, 10), b.value);
      $(`b-${b.id}`).innerHTML = board(b, top);
    });
  }

  const placeText = (r) => `${r.tied ? '=' : ''}${r.place}`;

  function board(b, rows) {
    const head = `
      <div class="flex items-baseline justify-between gap-2">
        <h2 class="font-display text-3xl font-bold" ${b.help ? `data-tooltip="${esc(b.title)}" data-tooltip-description="${esc(b.help)}"` : ''}>${b.title}</h2>
        ${b.note ? `<span class="text-xs text-muted">${b.note}</span>` : ''}
      </div>`;
    if (!rows.length) return `${head}<p class="mt-3 text-sm text-muted">Nobody yet this season.</p>`;
    const [lead, ...rest] = rows;
    const p = d.players[lead.fplCode];
    const photos = [bigPhoto(p?.photoUrl), p?.photoUrl, p?.photoUrlFallback].filter(Boolean);
    const sub = (r) => (b.sub ? b.sub(r) : team(r.lastTeamId).shortName);
    return `${head}
      <a class="board-lead" href="/players.html?player=${lead.fplCode}&season=${season}">
        <span class="relative z-10 flex min-w-0 flex-col">
          <span class="text-xs text-muted">${lead.tied ? 'Joint leader' : 'Leader'}</span>
          <span class="mt-1 truncate font-display text-2xl font-bold leading-tight">${esc(lead.displayName || lead.name)}</span>
          <span class="mt-1 flex items-center gap-1.5 text-xs text-muted">${crest(lead.lastTeamId, 14)}<span class="truncate">${esc(team(lead.lastTeamId).shortName)}</span></span>
          <span class="mt-auto pt-4">
            <span class="text-metal block font-display text-6xl font-extrabold leading-none tabular-nums">${b.show(lead)}</span>
            <span class="text-xs text-muted">${b.sub ? esc(sub(lead)) : b.unit}</span>
          </span>
        </span>
        <span class="board-photo" aria-hidden="true">${photos.length ? `<img src="${esc(photos[0])}" data-fallbacks="${esc(photos.slice(1).join('|'))}" alt="" onerror="Stats._photo(this)">` : ''}</span>
      </a>
      <ol class="board-list">${rest.map((r) => {
        const rp = d.players[r.fplCode];
        // One line per player; the detail (club, or e.g. "4 goals from 6.1 xG") shows on hover.
        return `<li><a class="board-row is-compact" href="/players.html?player=${r.fplCode}&season=${season}" data-tooltip="${esc(r.name)}" data-tooltip-description="${esc(b.sub ? `${team(r.lastTeamId).shortName}, ${sub(r)}` : sub(r))}" data-tooltip-delay="250">
          <span class="w-6 shrink-0 text-right text-xs text-muted tabular-nums">${placeText(r)}</span>
          ${Avatar.player({ name: r.name, photos: [rp?.photoUrl, rp?.photoUrlFallback], size: 26, tooltip: false })}
          <span class="min-w-0 flex-1 truncate text-sm font-medium">${esc(r.displayName || r.name)}</span>
          ${crest(r.lastTeamId, 16)}
          <span class="w-9 shrink-0 text-right font-semibold tabular-nums">${b.show(r)}</span>
        </a></li>`;
      }).join('')}</ol>`;
  }

  // Cut-out photos: try the 500px version, then the smaller ones, then hide.
  function photoFallback(img) {
    const rest = (img.dataset.fallbacks || '').split('|').filter(Boolean);
    if (rest.length) { img.dataset.fallbacks = rest.slice(1).join('|'); img.src = rest[0]; } else img.remove();
  }

  // ======================================================================
  // Clubs: streaks, top-5 boards, form table
  // ======================================================================
  const STREAKS = [
    ['win', 'Wins in a row', 'accent'], ['unbeaten', 'Unbeaten run', 'accent'], ['cleanSheet', 'Clean sheets in a row', 'accent'],
    ['scored', 'Scoring in every game', 'accent'], ['loss', 'Defeats in a row', 'loss'], ['winless', 'Games without a win', 'loss'],
  ];

  function drawClubs() {
    const rows = d.streaks.filter((s) => s.season === season);
    const holders = (key, field) => {
      const best = Math.max(0, ...rows.map((r) => r[key]?.[field] || 0));
      return { best, clubs: best ? rows.filter((r) => r[key]?.[field] === best) : [] };
    };
    const names = (list) => (list.length ? `${crest(list[0].teamId, 18)}<span class="truncate">${esc(team(list[0].teamId).shortName)}</span>${list.length > 1 ? `<span class="shrink-0 text-xs text-muted" data-tooltip="Shared with ${esc(list.slice(1).map((r) => team(r.teamId).shortName).join(', '))}">+${list.length - 1}</span>` : ''}` : '<span class="text-muted">Nobody</span>');
    const span = (r, key) => {
      const a = d.matchById[r[key].longestFromMatchId];
      const b = d.matchById[r[key].longestToMatchId];
      return a && b ? `Matchdays ${a.matchday}–${b.matchday}` : '';
    };
    $('streaks').innerHTML = `
      <h2 class="font-display text-3xl font-bold">Streaks</h2>
      <p class="mt-1 text-sm text-muted">The longest runs of ${Season.label(season)}${finished() ? '' : ' so far'}, and the longest still going</p>
      <div class="streak-grid mt-6">${STREAKS.map(([key, label, tone]) => {
        const long = holders(key, 'longest');
        const now = holders(key, 'current');
        return `<div class="streak-tile">
          <p class="text-sm text-muted">${label}</p>
          <p class="mt-2 font-display text-6xl font-bold leading-none tabular-nums streak-num" data-tone="${tone}">${long.best}</p>
          <p class="mt-2 flex min-w-0 items-center gap-2 text-sm font-medium">${names(long.clubs)}</p>
          <p class="text-xs text-muted">${long.clubs.length === 1 ? span(long.clubs[0], key) : ''}</p>
          <p class="mt-3 flex min-w-0 items-center gap-2 border-t border-line pt-3 text-xs text-muted">
            ${now.best >= 2 ? `<span class="shrink-0">Now:</span><span class="font-semibold text-ink tabular-nums">${now.best}</span>${names(now.clubs)}` : '<span>Nobody on a run of two or more now</span>'}
          </p>
        </div>`;
      }).join('')}</div>`;
    Badge.icons($('streaks'));

    const st = d.stats.filter((s) => s.season === season);
    const clubBoard = (id, title, value, fmt, sub, asc = false, note = '') => {
      const list = [...st].sort((a, b) => (asc ? value(a) - value(b) : value(b) - value(a)) || b.points - a.points);
      const top = ranked(list.slice(0, 5), value);
      $(id).innerHTML = `
        <h2 class="font-display text-2xl font-bold">${title}</h2>
        ${note ? `<p class="mt-1 text-xs text-muted">${esc(note)}</p>` : ''}
        <ol class="mt-3 flex flex-col">${top.map((r, i) => `
          <li><a class="board-row${i === 0 ? ' is-first' : ''}" href="/teams.html?team=${r.teamId}&season=${season}">
            <span class="w-6 text-right text-xs text-muted tabular-nums">${placeText(r)}</span>
            ${crest(r.teamId, i === 0 ? 30 : 24)}
            <span class="min-w-0 flex-1">
              <span class="block truncate text-sm font-medium">${esc(team(r.teamId).shortName)}</span>
              ${sub && sub(r) ? `<span class="block truncate text-xs text-muted">${esc(sub(r))}</span>` : ''}
            </span>
            <span class="${i === 0 ? 'font-display text-3xl font-bold' : 'font-semibold'} tabular-nums">${fmt(r)}</span>
          </a></li>`).join('')}
        </ol>`;
    };
    clubBoard('c-goals', 'Most goals', (r) => r.gf, (r) => r.gf, (r) => `${r.goalsForPerGame.toFixed(1)} a game`);
    clubBoard('c-conceded', 'Fewest conceded', (r) => r.ga, (r) => r.ga, (r) => `${r.goalsAgainstPerGame.toFixed(1)} a game`, true);
    const mostPlayed = Math.max(0, ...st.map((r) => r.played));
    clubBoard('c-clean', 'Most clean sheets', (r) => r.cleanSheets, (r) => r.cleanSheets, (r) => (r.played < mostPlayed ? `in ${r.played} games` : ''), false, `Games without conceding, out of ${mostPlayed}`);
    clubBoard('c-home', 'Best at home', (r) => r.home.points, (r) => r.home.points, (r) => `${r.home.won}–${r.home.drawn}–${r.home.lost} in ${r.home.played}`);
    clubBoard('c-away', 'Best away', (r) => r.away.points, (r) => r.away.points, (r) => `${r.away.won}–${r.away.drawn}–${r.away.lost} in ${r.away.played}`);
    clubBoard('c-behind', 'Points from behind', (r) => r.pointsFromTrailingAtHalfTime, (r) => r.pointsFromTrailingAtHalfTime, (r) => `behind in ${r.atHalfTime.trailing} ${r.atHalfTime.trailing === 1 ? 'game' : 'games'}`, false, 'Won after trailing at half-time');

    // Form table: last five games, ranked by points from them.
    const form = d.form.filter((f) => f.season === season && f.type === 'total')
      .sort((a, b) => b.points - a.points || team(a.teamId).shortName.localeCompare(team(b.teamId).shortName));
    const rankedForm = ranked(form, (f) => f.points);
    $('form-table').innerHTML = `
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <h2 class="font-display text-3xl font-bold">Form table</h2>
        <p class="text-sm text-muted">Points from each club's last five games${finished() ? ' of the season' : ''}, newest on the right</p>
      </div>
      <ol class="form-table mt-4">${rankedForm.map((f) => `
        <li><a class="form-table-row" href="/teams.html?team=${f.teamId}&season=${season}">
          <span class="text-right text-sm text-muted tabular-nums">${placeText(f)}</span>
          ${crest(f.teamId, 22)}
          <span class="truncate text-sm font-medium">${esc(team(f.teamId).shortName)}</span>
          <span>${Badge.formRow(f.form)}</span>
          <span class="text-right font-semibold tabular-nums">${f.points}<span class="text-xs font-normal text-muted"> / 15</span></span>
        </a></li>`).join('')}
      </ol>`;
  }

  // ======================================================================
  // Records
  // ======================================================================
  function drawRecords() {
    const rec = d.records.find((r) => r.season === season);
    if (!rec) return;
    const others = d.records.filter((r) => r.season !== season).sort((a, b) => a.season - b.season);
    const pct = (n) => `${Math.round(n)}%`;
    const all = [...d.records].sort((a, b) => a.season - b.season);
    const mark = (r) => (r.season === season ? ' is-current' : '');

    // Results split: one stacked bar per season, home / draw / away.
    const seg = (v, tone, label) => `<span class="rv-seg" data-tone="${tone}" style="flex:${v}" title="${label} ${pct(v)}">${v >= 14 ? pct(v) : ''}</span>`;
    const split = all.map((r) => `
      <div class="rv-split-row${mark(r)}">
        <span class="rv-season">${Season.label(r.season)}</span>
        <span class="rv-split-bar" role="img" aria-label="${Season.label(r.season)}: ${pct(r.homeWinPercent)} home wins, ${pct(r.drawPercent)} draws, ${pct(r.awayWinPercent)} away wins">
          ${seg(r.homeWinPercent, 'accent', 'Home wins')}${seg(r.drawPercent, 'draw', 'Draws')}${seg(r.awayWinPercent, 'silver', 'Away wins')}
        </span>
      </div>`).join('');

    // Goals per game: a small column per season, scaled from a floor so differences show.
    const gMax = Math.max(...all.map((r) => r.goalsPerMatch));
    const floor = Math.max(0, Math.floor(Math.min(...all.map((r) => r.goalsPerMatch)) - 1));
    const cols = all.map((r) => `
      <div class="rv-col${mark(r)}">
        <span class="rv-col-value tabular-nums">${r.goalsPerMatch.toFixed(2)}</span>
        <span class="rv-col-track"><span class="rv-col-bar" style="height:${((r.goalsPerMatch - floor) / (gMax - floor)) * 100}%"></span></span>
        <span class="rv-season">${Season.label(r.season)}</span>
      </div>`).join('');

    // Percentages: a ring for the chosen season, small bars for every season beside it.
    const rings = [
      ['bts', 'Both teams scored', (r) => r.bothTeamsScoredPercent, 'Games where both sides scored at least once.'],
      ['over', 'Over 2.5 goals', (r) => r.over2_5GoalsPercent, 'Games with three or more goals.'],
      ['nil', 'Goalless draws', (r) => (r.goallessDraws / r.matchesPlayed) * 100, `${rec.goallessDraws} of ${rec.matchesPlayed} games this season ended 0–0.`],
    ];
    const ringMax = (fn) => Math.max(...all.map(fn));

    $('season-numbers').innerHTML = `
      <h2 class="font-display text-3xl font-bold">${Season.label(season)} in numbers</h2>
      <p class="mt-1 text-sm text-muted">${rec.matchesPlayed} games, ${rec.goals.toLocaleString('en-GB')} goals${finished() ? '' : ' so far'}, next to the other seasons</p>
      <div class="rv-top mt-6">
        <div class="rv-panel">
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <h3 class="text-sm font-semibold">How games ended</h3>
            <span class="flex flex-wrap gap-3 text-xs text-muted">
              <span class="flex items-center gap-1.5"><span class="summary-dot" data-tone="accent"></span>Home win</span>
              <span class="flex items-center gap-1.5"><span class="summary-dot" data-tone="draw"></span>Draw</span>
              <span class="flex items-center gap-1.5"><span class="summary-dot" data-tone="silver"></span>Away win</span>
            </span>
          </div>
          <div class="mt-4 flex flex-col gap-3">${split}</div>
        </div>
        <div class="rv-panel">
          <h3 class="text-sm font-semibold">Goals per game</h3>
          <div class="rv-cols mt-3">${cols}</div>
        </div>
      </div>
      <div class="rv-rings mt-4">${rings.map(([id, label, fn, help]) => `
        <div class="rv-panel rv-ring-panel">
          <div id="ring-${id}" class="shrink-0"></div>
          <h3 class="text-sm font-semibold" data-tooltip="${esc(label)}" data-tooltip-description="${esc(help)}">${label}</h3>
          <div class="rv-ring-bars">
            <div class="flex flex-col gap-2">${all.map((r) => `
              <div class="rv-mini${mark(r)}">
                <span class="rv-season">${Season.label(r.season)}</span>
                <span class="rv-mini-track"><span style="width:${(fn(r) / ringMax(fn)) * 100}%"></span></span>
                <span class="w-8 text-right tabular-nums">${pct(fn(r))}</span>
              </div>`).join('')}
            </div>
          </div>
        </div>`).join('')}
      </div>`;
    rings.forEach(([id, label, fn]) => ProgressBar.ring($(`ring-${id}`), { value: fn(rec), max: 100, size: 72, format: (v) => `${Math.round(v)}%`, tone: id === 'nil' ? 'muted' : 'accent' }));
    rings.forEach(([id, label]) => $(`ring-${id}`).querySelector('.progress-ring')?.setAttribute('aria-label', `${label}, ${Season.label(season)}`));

    const gameList = (id, title, sub, games) => {
      $(id).innerHTML = `
        <h2 class="font-display text-3xl font-bold">${title}</h2>
        <p class="mt-1 text-sm text-muted">${sub}</p>
        <ol class="mt-4 flex flex-col gap-2">${games.map((g) => {
          const m = d.matchById[g.matchId];
          return `<li class="record-game">
            <span class="text-xs text-muted">${m ? `${dayFmt.format(new Date(m.date))}, matchday ${m.matchday}` : ''}</span>
            <span class="record-score">
              <a href="/teams.html?team=${g.homeTeamId}&season=${season}" class="record-team justify-end"><span class="truncate">${esc(team(g.homeTeamId).shortName)}</span>${crest(g.homeTeamId, 26)}</a>
              <span class="font-display text-3xl font-bold tabular-nums">${g.homeGoals}–${g.awayGoals}</span>
              <a href="/teams.html?team=${g.awayTeamId}&season=${season}" class="record-team">${crest(g.awayTeamId, 26)}<span class="truncate">${esc(team(g.awayTeamId).shortName)}</span></a>
            </span>
          </li>`;
        }).join('')}</ol>`;
    };
    gameList('r-biggest', 'Biggest wins', 'The largest winning margins', rec.biggestWins);
    gameList('r-highest', 'Highest-scoring games', 'The most goals in one game', rec.highestScoring);
  }

  // ======================================================================
  const drawers = { players: drawPlayers, clubs: drawClubs, records: drawRecords };
  function drawTab(id) {
    if (!season || drawn.has(id) || !drawers[id]) return;
    drawn.add(id);
    drawers[id]();
  }
  $('stats-tabs').addEventListener('tabchange', (e) => drawTab(e.detail.id));

  async function render() {
    const s = Season.get();
    await getData();
    if (s !== Season.get()) return;
    season = s;
    drawn.clear();
    $('stats-intro').textContent = finished()
      ? `Leaderboards, streaks and records from ${Season.label(season)}.`
      : `Leaderboards, streaks and records from ${Season.label(season)} so far.`;
    drawTab(Tabs.get($('stats-tabs')));
  }

  window.Stats = { _photo: photoFallback };
  render();
  addEventListener('seasonchange', render);
})();
