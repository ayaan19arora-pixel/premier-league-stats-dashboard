// Matches page: one matchday at a time, with arrows and a dropdown to jump between rounds, plus a
// club filter. Picking a club shows that club's whole season instead; picking a matchday goes back.
// Beside the list, a summary of the round: goals, home/draw/away split, biggest win, top scorer.
// The matchday and club are kept in the address (?md=9&club=65).
(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const getJson = (path) => fetch(path).then((r) => r.json());
  const TZ = 'Europe/London';
  const dayFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: 'numeric', month: 'short' });
  const dayOnly = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: 'numeric' });
  const monthOnly = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, month: 'short' });
  const longDay = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' });
  const shortDay = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' });
  const clockFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });

  const url = new URLSearchParams(location.search);
  let wantedMd = Number(url.get('md')) || null;
  let club = Number(url.get('club')) || 0;
  let d = null;
  let season = null;
  let md = 1;
  let rounds = [];         // [{ md, matches }]
  let list = null;
  let positions = null;    // position_by_matchday.json, loaded for the first round preview
  let mdPick = null;
  let clubPick = null;
  const playerFiles = {};

  async function getData() {
    if (d) return d;
    const [teams, matches, referees, difficulty, players] = await Promise.all([
      getJson('/data/clean/teams.json'),
      getJson('/data/clean/matches.json'),
      getJson('/data/clean/referees.json'),
      getJson('/data/clean/fixture_difficulty.json'),
      getJson('/data/clean/players.json'),
    ]);
    d = {
      teams: Object.fromEntries(teams.map((t) => [t.id, t])),
      matches,
      referees: Object.fromEntries(referees.map((r) => [r.id, r])),
      difficulty: Object.fromEntries(difficulty.map((f) => [f.matchId, f])),
      players: Object.fromEntries(players.map((p) => [p.fplCode, p])),
    };
    return d;
  }
  const playerMatches = (s) => (playerFiles[s] ??= getJson(`/data/clean/player_matches_${s}.json`));
  const team = (id) => d.teams[id] || { shortName: 'Unknown', crest: null };
  const crest = (id, size) => Avatar.crest({ src: team(id).crest, name: team(id).shortName, size });

  // "24–26 Oct", or "31 Oct – 2 Nov" across months.
  function dateRange(ms) {
    if (!ms.length) return '';
    const times = ms.map((m) => new Date(m.date)).sort((a, b) => a - b);
    const a = times[0];
    const b = times[times.length - 1];
    if (dayFmt.format(a) === dayFmt.format(b)) return dayFmt.format(a);
    if (monthOnly.format(a) === monthOnly.format(b)) return `${dayOnly.format(a)}–${dayFmt.format(b)}`;
    return `${dayFmt.format(a)} – ${dayFmt.format(b)}`;
  }

  // Open on the latest round with results, or the next one if it starts within three days.
  function openingMatchday() {
    const played = rounds.filter((r) => r.matches.some((m) => m.finished));
    const latest = played[played.length - 1];
    if (!latest) return rounds[0]?.md ?? 1;
    const next = rounds.find((r) => r.md > latest.md && !r.matches.some((m) => m.finished));
    const latestDone = latest.matches.every((m) => m.finished);
    if (next && latestDone) {
      const start = Math.min(...next.matches.map((m) => new Date(m.date).getTime()));
      if (start - Date.now() < 3 * 864e5) return next.md;
    }
    return latest.md;
  }

  function saveView() {
    const next = new URL(location.href);
    next.searchParams.set('md', md);
    club ? next.searchParams.set('club', club) : next.searchParams.delete('club');
    history.replaceState(null, '', next);
  }

  // ======================================================================
  async function render() {
    const s = Season.get();
    await getData();
    if (s !== Season.get()) return;
    season = s;
    const all = d.matches.filter((m) => m.season === season);
    rounds = [...new Set(all.map((m) => m.matchday))].sort((a, b) => a - b)
      .map((n) => ({ md: n, matches: all.filter((m) => m.matchday === n) }));
    md = wantedMd && rounds.some((r) => r.md === wantedMd) ? wantedMd : openingMatchday();
    wantedMd = null;

    const mdOptions = rounds.map((r) => {
      const done = r.matches.filter((m) => m.finished).length;
      const state = done === r.matches.length ? '' : done ? `, ${done} of ${r.matches.length} played` : ', to play';
      return { value: r.md, label: `Matchday ${r.md}`, sub: `${dateRange(r.matches)}${state}` };
    });
    if (!mdPick) {
      mdPick = Combobox.create($('md-pick'), { label: 'Matchday', placeholder: 'Pick a matchday', options: mdOptions, value: md, onChange: (v) => go(Number(v)) });
    } else {
      mdPick.setOptions(mdOptions);
      mdPick.setValue(md);
    }

    const clubs = [...new Set(all.flatMap((m) => [m.homeTeamId, m.awayTeamId]))].map(team).sort((a, b) => a.shortName.localeCompare(b.shortName));
    if (!clubs.some((t) => t.id === club)) club = 0;
    const clubOptions = [{ value: 0, label: 'All clubs' }, ...clubs.map((t) => ({ value: t.id, label: t.shortName, crest: t.crest }))];
    if (!clubPick) {
      clubPick = Combobox.create($('club-pick'), {
        label: 'Club', placeholder: 'All clubs', options: clubOptions, value: club,
        onChange: (v) => { club = Number(v) || 0; draw(); },
      });
    } else {
      clubPick.setOptions(clubOptions);
      clubPick.setValue(club);
    }
    draw();
  }

  // Moving to a matchday also leaves the club view.
  function go(n) {
    if (!rounds.some((r) => r.md === n) || (n === md && !club)) return;
    md = n;
    mdPick.setValue(md);
    if (club) { club = 0; clubPick.setValue(0); }
    draw();
  }
  $('md-prev').addEventListener('click', () => go(md - 1));
  $('md-next').addEventListener('click', () => go(md + 1));

  // ---------- List ----------
  function draw() {
    const round = rounds.find((r) => r.md === md);
    const first = rounds[0]?.md;
    const last = rounds[rounds.length - 1]?.md;
    $('md-prev').disabled = md === first;
    $('md-next').disabled = md === last;

    // maxHeight turns on scrolling inside the card; the CSS caps it to the window (100dvh - 300px).
    const common = { teams: d.teams, referees: d.referees, difficulty: d.difficulty, maxHeight: 2000 };
    let matches;
    let extra;
    if (club) {
      // A club's whole season: results and fixtures in date order, with W/D/L markers.
      matches = d.matches.filter((m) => m.season === season && (m.homeTeamId === club || m.awayTeamId === club));
      extra = { teamId: club, order: 'oldest', label: `${team(club).shortName} matches`, showDifficulty: false, showMatchday: true };
      const played = matches.filter((m) => m.finished).length;
      $('list-title').textContent = team(club).shortName;
      $('list-sub').textContent = `${played} played, ${matches.length - played} to play`;
      $('md-intro').textContent = `${team(club).shortName}'s ${Season.label(season)} season. Pick a matchday or "All clubs" to go back to one round at a time.`;
    } else {
      matches = round ? round.matches : [];
      extra = { teamId: null, order: 'oldest', label: `Matchday ${md}`, showDifficulty: true, showMatchday: false };
      const done = matches.filter((m) => m.finished).length;
      $('list-title').textContent = `Matchday ${md}`;
      $('list-sub').textContent = round ? `${dateRange(matches)}${done === matches.length ? '' : done ? `, ${done} of ${matches.length} played` : ', to play'}` : '';
      $('md-intro').textContent = 'Results and fixtures, one matchday at a time. Open a match for half-time, referee and difficulty.';
    }
    $('list-card').classList.toggle('md:col-span-4', !club);
    $('list-card').classList.toggle('md:col-span-6', !!club);
    $('summary-card').hidden = !!club;

    const empty = { title: 'No matches', description: 'There are no matches in this round.', icon: 'calendar' };
    if (!list) list = MatchList.create($('md-list'), { ...common, ...extra, matches, empty });
    else list.setMatches(matches, { ...extra, empty });

    if (!club) summary(round);
    saveView();
  }

  // ---------- Round preview (nothing played yet) ----------
  // The biggest game is the one between the two highest-placed clubs, using the table before this round.
  const ordinalOf = (n) => `${n}${['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) || n % 10 > 3 ? 0 : n % 10]}`;
  async function preview(round) {
    positions ??= await getJson('/data/computed/position_by_matchday.json');
    const before = positions.filter((p) => p.season === season && p.matchday < md);
    const lastMd = Math.max(0, ...before.map((p) => p.matchday));
    const pos = Object.fromEntries(before.filter((p) => p.matchday === lastMd).map((p) => [p.teamId, p.position]));
    const days = new Map();
    [...round.matches].sort((a, b) => a.date.localeCompare(b.date)).forEach((m) => { const k = shortDay.format(new Date(m.date)); days.set(k, (days.get(k) || 0) + 1); });
    const big = lastMd ? [...round.matches].sort((a, b) => (pos[a.homeTeamId] + pos[a.awayTeamId]) - (pos[b.homeTeamId] + pos[b.awayTeamId]))[0] : null;
    const side = (id) => `<span class="flex min-w-0 flex-col items-center gap-1.5 text-center">
        ${Avatar.crest({ src: team(id).crest, name: team(id).shortName, size: 36 })}
        <span class="truncate text-sm font-semibold">${esc(team(id).shortName)}</span>
        <span class="text-xs text-muted">${ordinalOf(pos[id])}</span>
      </span>`;
    return `
      ${big ? `<p class="mt-6 text-xs text-muted">Biggest game</p>
      <div class="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-2xl bg-card p-4">
        ${side(big.homeTeamId)}<span class="font-display text-lg font-bold text-muted">v</span>${side(big.awayTeamId)}
      </div>
      <p class="mt-2 text-xs text-muted">${esc(longDay.format(new Date(big.date)))}, ${clockFmt.format(new Date(big.date))}</p>` : ''}
      <p class="mt-6 text-xs text-muted">Games by day</p>
      <ul class="mt-2 flex flex-col gap-1.5 text-sm">${[...days].map(([day, n]) => `
        <li class="flex justify-between"><span>${esc(day)}</span><span class="tabular-nums text-muted">${n} ${n === 1 ? 'game' : 'games'}</span></li>`).join('')}
      </ul>`;
  }

  // ---------- Round summary ----------
  async function summary(round) {
    const el = $('summary-card');
    const played = round ? round.matches.filter((m) => m.finished) : [];
    if (!round || !played.length) {
      const start = round && round.matches.length ? new Date(Math.min(...round.matches.map((m) => new Date(m.date).getTime()))) : null;
      el.innerHTML = `
        <h2 class="font-display text-3xl font-bold">Round summary</h2>
        <p class="mt-1 text-sm text-muted">${start ? `Starts ${longDay.format(start)}. Results fill in here as they come.` : 'Nothing played yet.'}</p>
        ${round && round.matches.length ? await preview(round) : ''}`;
      return;
    }
    const goals = played.reduce((a, m) => a + m.homeGoals + m.awayGoals, 0);
    const split = { H: 0, D: 0, A: 0 };
    played.forEach((m) => { split[m.homeGoals > m.awayGoals ? 'H' : m.homeGoals < m.awayGoals ? 'A' : 'D'] += 1; });
    const biggest = [...played].sort((a, b) => Math.abs(b.homeGoals - b.awayGoals) - Math.abs(a.homeGoals - a.awayGoals)
      || (b.homeGoals + b.awayGoals) - (a.homeGoals + a.awayGoals))[0];
    const partial = played.length < round.matches.length;
    const n = played.length;

    const seg = (count, tone) => (count ? `<span data-tone="${tone}" style="flex:${count}"></span>` : '');
    const key = (count, label, tone) => `<span class="flex items-center gap-1.5"><span class="summary-dot" data-tone="${tone}"></span><span class="tabular-nums font-semibold">${count}</span> ${label}</span>`;

    const margin = Math.abs(biggest.homeGoals - biggest.awayGoals);
    el.innerHTML = `
      <h2 class="font-display text-3xl font-bold">Round summary</h2>
      <p class="mt-1 text-sm text-muted">${partial ? `${n} of ${round.matches.length} games played so far` : `All ${n} games`}</p>

      <div class="mt-4 flex items-end gap-6">
        <div><p class="text-xs text-muted">Goals</p><p class="text-metal font-display text-6xl font-extrabold leading-none tabular-nums">${goals}</p></div>
        <div><p class="text-xs text-muted">Per game</p><p class="font-display text-4xl font-bold leading-none tabular-nums">${(goals / n).toFixed(1)}</p></div>
      </div>

      <div class="mt-5">
        <div class="summary-split" role="img" aria-label="${split.H} home wins, ${split.D} draws, ${split.A} away wins">${seg(split.H, 'accent')}${seg(split.D, 'draw')}${seg(split.A, 'silver')}</div>
        <div class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">${key(split.H, 'home', 'accent')}${key(split.D, 'drawn', 'draw')}${key(split.A, 'away', 'silver')}</div>
      </div>

      <div class="mt-5">
        <p class="text-xs text-muted">${margin ? 'Biggest win' : 'Every game was a draw'}</p>
        <div class="summary-match mt-2">
          ${crest(biggest.homeTeamId, 22)}<span class="truncate text-sm font-medium" title="${esc(team(biggest.homeTeamId).shortName)}">${esc(team(biggest.homeTeamId).tla || team(biggest.homeTeamId).shortName)}</span>
          <span class="font-display text-2xl font-bold tabular-nums">${biggest.homeGoals}–${biggest.awayGoals}</span>
          <span class="truncate text-right text-sm font-medium" title="${esc(team(biggest.awayTeamId).shortName)}">${esc(team(biggest.awayTeamId).tla || team(biggest.awayTeamId).shortName)}</span>${crest(biggest.awayTeamId, 22)}
        </div>
      </div>

      <div class="mt-5">
        <p class="text-xs text-muted">Top scorer this round</p>
        <div id="round-scorer" class="mt-2 min-h-[44px]"></div>
      </div>`;

    // Top scorer(s) of the round, from the per-match player file.
    const forMd = md;
    const rows = (await playerMatches(season)).filter((p) => p.matchday === forMd && p.goals > 0);
    if (forMd !== md || club || !$('round-scorer')) return;
    const best = Math.max(0, ...rows.map((p) => p.goals));
    const top = rows.filter((p) => p.goals === best).slice(0, 3);
    $('round-scorer').innerHTML = top.length ? top.map((p) => {
      const pl = d.players[p.fplCode];
      return `<a href="/players.html?player=${p.fplCode}&season=${season}" class="summary-scorer">
        ${Avatar.player({ name: pl?.name || '', photos: [pl?.photoUrl, pl?.photoUrlFallback], size: 40, tooltip: false })}
        <span class="min-w-0 flex-1">
          <span class="block truncate font-semibold">${esc(pl?.displayName || pl?.name || 'Unknown')}</span>
          <span class="block truncate text-xs text-muted">${p.home ? 'v' : 'at'} ${esc(team(p.opponentId).shortName)}</span>
        </span>
        <span class="font-display text-3xl font-bold tabular-nums">${p.goals}</span>
      </a>`;
    }).join('') + (rows.filter((p) => p.goals === best).length > 3 ? `<p class="mt-1 text-xs text-muted">and ${rows.filter((p) => p.goals === best).length - 3} more with ${best}</p>` : '')
      : '<p class="text-sm text-muted">No goals from players this round.</p>';
  }

  Badge.icons(document.querySelector('.matchday-picker'));
  render();
  addEventListener('seasonchange', render);
})();
