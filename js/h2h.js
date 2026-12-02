// Head-to-head page: pick two clubs and see their league record against each other across the
// three seasons. A face-off banner (crests, record, a bar in the clubs' colours), every meeting,
// their seasons side by side, who scored in these games, and the next meeting this season.
// No season switcher here. The pair is kept in the address (?a=57&b=64).
(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ordinal = (n) => {
    const s = ['th', 'st', 'nd', 'rd'];
    const v = n % 100;
    return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
  };
  const TZ = 'Europe/London';
  const dateFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric' });
  const kickoffFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

  // Club colour names from teams.json, tuned to read on the dark cards (same values as the Teams page).
  const CLUB_COLOURS = {
    red: '#E5484D', black: '#7D8592', white: '#E3E6EB', claret: '#B8456E', 'sky blue': '#7CC4F0',
    blue: '#3E7BFA', 'royal blue': '#4F74FF', 'navy blue': '#6079D6', orange: '#F28C28', gold: '#F5C542',
  };
  const coloursOf = (t) => (t.colors || []).map((c) => CLUB_COLOURS[c.toLowerCase()]).filter(Boolean);

  const url = new URLSearchParams(location.search);
  let a = Number(url.get('a')) || 0;
  let b = Number(url.get('b')) || 0;
  let d = null;
  let pickA = null;
  let pickB = null;
  const playerFiles = {};

  async function getData() {
    if (d) return d;
    const [teams, h2h, standings, stats, matches, players, difficulty] = await Promise.all([
      getJson('data/clean/teams.json'),
      getJson('data/computed/head_to_head.json'),
      getJson('data/clean/standings.json'),
      getJson('data/computed/team_season_stats.json'),
      getJson('data/clean/matches.json'),
      getJson('data/clean/players.json'),
      getJson('data/clean/fixture_difficulty.json'),
    ]);
    d = {
      teams: Object.fromEntries(teams.map((t) => [t.id, t])),
      h2h, standings, stats, matches,
      players: Object.fromEntries(players.map((p) => [p.fplCode, p])),
      difficulty: Object.fromEntries(difficulty.map((f) => [f.matchId, f])),
    };
    return d;
  }
  const playerMatches = (s) => (playerFiles[s] ??= getJson(`data/clean/player_matches_${s}.json`));
  const team = (id) => d.teams[id] || { shortName: 'Unknown', crest: null };
  const crest = (id, size) => Avatar.crest({ src: team(id).crest, name: team(id).shortName, size });

  // A's colour is its first; B's is its first unless that matches A's, then its second (or silver).
  function colours() {
    const ca = coloursOf(team(a));
    const cb = coloursOf(team(b));
    const colA = ca[0] || '#86B1EA';
    let colB = cb[0] || '#C9CED6';
    if (colB === colA) colB = cb.find((c) => c !== colA) || '#C9CED6';
    return { colA, colB };
  }

  // ---------- Pickers ----------
  async function setup() {
    await getData();
    const options = Object.values(d.teams)
      .filter((t) => (t.seasons || []).length)
      .sort((x, y) => x.shortName.localeCompare(y.shortName))
      .map((t) => ({ value: t.id, label: t.shortName, crest: t.crest }));
    if (!options.some((o) => o.value === a)) a = 0;
    if (!options.some((o) => o.value === b) || b === a) b = 0;
    pickA = Combobox.create($('pick-a'), { label: 'First club', placeholder: 'Pick a club', options, value: a || null, onChange: (v) => { a = Number(v) || 0; sync(); } });
    pickB = Combobox.create($('pick-b'), { label: 'Second club', placeholder: 'Pick a club', options, value: b || null, onChange: (v) => { b = Number(v) || 0; sync(); } });
    sync();
  }

  function sync() {
    pickA.setDisabled(b ? [b] : []);
    pickB.setDisabled(a ? [a] : []);
    const next = new URL(location.href);
    a ? next.searchParams.set('a', a) : next.searchParams.delete('a');
    b ? next.searchParams.set('b', b) : next.searchParams.delete('b');
    history.replaceState(null, '', next);
    draw();
  }

  // ---------- Page ----------
  // A quiet empty state: two crest slots either side of a vs, then the copy. No fake rows.
  function renderEmpty({ title, description }) {
    const el = $('h2h-empty');
    el.innerHTML = `
      <div class="h2h-empty">
        <div class="h2h-empty-mark" aria-hidden="true">
          <span class="h2h-empty-slot"><i data-lucide="shield"></i></span>
          <span class="h2h-empty-vs">v</span>
          <span class="h2h-empty-slot"><i data-lucide="shield"></i></span>
        </div>
        <h3 class="font-display text-3xl font-bold leading-tight text-ink">${esc(title)}</h3>
        <p class="mt-2 max-w-md text-sm leading-relaxed text-muted">${esc(description)}</p>
      </div>`;
    if (window.lucide) lucide.createIcons({ icons: lucide.icons, root: el });
  }

  function draw() {
    const ready = a && b && a !== b;
    const pair = ready ? d.h2h.find((p) => (p.teamAId === Math.min(a, b) && p.teamBId === Math.max(a, b))) : null;
    const meetings = pair ? pair.meetings : [];
    const showEmpty = !ready || !meetings.length;
    $('h2h-content').hidden = showEmpty;
    $('h2h-empty').hidden = !showEmpty;
    document.title = ready ? `${team(a).shortName} v ${team(b).shortName} · Head-to-head · Premier League Stats` : 'Head-to-head · Premier League Stats';

    if (!ready) {
      renderEmpty({ title: 'Pick two clubs', description: 'Choose a club in each box to see every league meeting between them since 2024/25.' });
      quickPicks();
      return;
    }
    if (!meetings.length) {
      const sa = (team(a).seasons || []).map(Season.label).join(', ');
      const sb = (team(b).seasons || []).map(Season.label).join(', ');
      renderEmpty({
        title: `${team(a).shortName} and ${team(b).shortName} haven't met yet`,
        description: `They haven't played each other in the league since 2024/25. ${team(a).shortName} played in ${sa}; ${team(b).shortName} in ${sb}.`,
      });
      nextMeeting(); // they may still be due to meet this season
      if (findNext()) { $('h2h-content').hidden = false; ['h2h-banner', 'h2h-meetings', 'h2h-stats', 'h2h-scorers'].forEach((id) => { $(id).hidden = true; }); }
      return;
    }
    ['h2h-banner', 'h2h-meetings', 'h2h-stats', 'h2h-scorers', 'h2h-next'].forEach((id) => { $(id).hidden = false; });

    // Record from A's side (the data keys the pair by the lower id).
    const flip = pair.teamAId !== a;
    const rec = {
      played: pair.played,
      winsA: flip ? pair.teamBWins : pair.teamAWins,
      draws: pair.draws,
      winsB: flip ? pair.teamAWins : pair.teamBWins,
      goalsA: flip ? pair.teamBGoals : pair.teamAGoals,
      goalsB: flip ? pair.teamAGoals : pair.teamBGoals,
    };
    banner(rec);
    meetingList(meetings);
    sideBySide();
    scorers(meetings);
    nextMeeting();
  }

  // One-click pairings on the empty page: this season's top two, and the most even record (3+ meetings).
  function quickPicks() {
    const table = d.standings.filter((x) => x.season === Season.CURRENT_SEASON && x.type === 'total').sort((x, y) => x.position - y.position);
    const picks = [];
    if (table.length > 1) picks.push({ x: table[0].teamId, y: table[1].teamId, note: 'Top two this season' });
    const even = d.h2h
      .filter((p) => p.played >= 3 && !picks.some((q) => [q.x, q.y].includes(p.teamAId) && [q.x, q.y].includes(p.teamBId)))
      .sort((p, q) => Math.abs(p.teamAWins - p.teamBWins) - Math.abs(q.teamAWins - q.teamBWins) || q.played - p.played
        || (q.teamAGoals + q.teamBGoals) - (p.teamAGoals + p.teamBGoals))[0];
    if (even) picks.push({ x: even.teamAId, y: even.teamBId, note: `Closest record: ${even.teamAWins}–${even.draws}–${even.teamBWins}` });
    if (!picks.length) return;
    const box = document.createElement('div');
    box.className = 'h2h-quick';
    box.innerHTML = `<p class="text-xs text-muted">Or try</p>${picks.map((p) => `
      <button type="button" class="h2h-quick-pick" data-a="${p.x}" data-b="${p.y}">
        ${crest(p.x, 22)}<span class="font-semibold">${esc(team(p.x).shortName)}</span><span class="text-muted">v</span>
        ${crest(p.y, 22)}<span class="font-semibold">${esc(team(p.y).shortName)}</span>
        <span class="text-xs text-muted">${esc(p.note)}</span>
      </button>`).join('')}`;
    box.addEventListener('click', (e) => {
      const btn = e.target.closest('.h2h-quick-pick');
      if (!btn) return;
      a = Number(btn.dataset.a); b = Number(btn.dataset.b);
      pickA.setValue(a); pickB.setValue(b);
      sync();
    });
    $('h2h-empty').append(box);
  }

  function banner(rec) {
    const { colA, colB } = colours();
    const side = (id, align) => `
      <a class="h2h-side ${align}" href="teams.html?team=${id}">
        <span class="h2h-crest">${crest(id, 112)}</span>
        <span class="font-display text-3xl font-bold leading-tight md:text-4xl">${esc(team(id).shortName)}</span>
      </a>`;
    const seg = (n, col, label) => (n ? `<span style="flex:${n};background:${col}" title="${label}: ${n}"></span>` : '');
    $('h2h-banner').innerHTML = `
      <div class="h2h-face">
        ${side(a, 'is-left')}
        <div class="h2h-record" role="group" aria-label="${team(a).shortName} ${rec.winsA} wins, ${rec.draws} draws, ${team(b).shortName} ${rec.winsB} wins">
          <p class="text-xs text-muted">${rec.played} league meeting${rec.played === 1 ? '' : 's'} since 2024/25</p>
          <div class="h2h-numbers">
            <div><span class="h2h-big" style="color:${colA}">${rec.winsA}</span><span class="h2h-cap">${esc(team(a).shortName)} wins</span></div>
            <div><span class="h2h-big text-muted">${rec.draws}</span><span class="h2h-cap">Draws</span></div>
            <div><span class="h2h-big" style="color:${colB}">${rec.winsB}</span><span class="h2h-cap">${esc(team(b).shortName)} wins</span></div>
          </div>
          <div class="h2h-bar" aria-hidden="true">${seg(rec.winsA, colA, `${team(a).shortName} wins`)}${seg(rec.draws, 'var(--color-draw)', 'Draws')}${seg(rec.winsB, colB, `${team(b).shortName} wins`)}</div>
          <p class="mt-3 text-sm text-muted">Goals <span class="font-semibold text-ink tabular-nums">${rec.goalsA}–${rec.goalsB}</span></p>
        </div>
        ${side(b, 'is-right')}
      </div>`;
  }

  function meetingList(meetings) {
    const list = [...meetings].sort((x, y) => y.date.localeCompare(x.date));
    $('h2h-meetings').innerHTML = `
      <h2 class="font-display text-3xl font-bold">Every meeting</h2>
      <p class="mt-1 text-sm text-muted">League games since 2024/25, newest first</p>
      <ol class="mt-4 flex flex-col gap-2">${list.map((m) => {
        const away = m.homeTeamId === a ? b : a;
        const homeWon = m.homeGoals > m.awayGoals;
        const awayWon = m.awayGoals > m.homeGoals;
        const winner = homeWon ? m.homeTeamId : awayWon ? away : null;
        return `<li class="record-game">
          <span class="flex items-center justify-between gap-2 text-xs text-muted">
            <span>${dateFmt.format(new Date(m.date))}</span>
            <span>${winner ? `${esc(team(winner).shortName)} won` : 'Draw'}</span>
          </span>
          <span class="record-score">
            <span class="record-team justify-end ${homeWon ? '' : 'text-muted'}"><span class="truncate">${esc(team(m.homeTeamId).shortName)}</span>${crest(m.homeTeamId, 24)}</span>
            <span class="font-display text-3xl font-bold tabular-nums">${m.homeGoals}–${m.awayGoals}</span>
            <span class="record-team ${awayWon ? '' : 'text-muted'}">${crest(away, 24)}<span class="truncate">${esc(team(away).shortName)}</span></span>
          </span>
        </li>`;
      }).join('')}</ol>`;
  }

  function sideBySide() {
    const both = Season.SEASONS.filter((s) => d.standings.some((x) => x.season === s && x.type === 'total' && x.teamId === a)
      && d.standings.some((x) => x.season === s && x.type === 'total' && x.teamId === b));
    const season = both[both.length - 1];
    if (!season) { $('h2h-stats').innerHTML = '<h2 class="font-display text-3xl font-bold">Side by side</h2><p class="mt-3 text-sm text-muted">They haven\'t played a season in the league together.</p>'; return; }
    const st = (id) => d.stats.find((x) => x.season === season && x.teamId === id);
    const pos = (id) => d.standings.find((x) => x.season === season && x.type === 'total' && x.teamId === id).position;
    const A = st(a);
    const B = st(b);
    const { colA, colB } = colours();
    const finished = d.matches.filter((m) => m.season === season).every((m) => m.finished);
    const rows = [
      ['Position', pos(a), pos(b), (v) => 21 - v, ordinal],
      ['Points', A.points, B.points],
      ['Scored', A.gf, B.gf],
      ['Conceded', A.ga, B.ga, (v) => (Math.min(A.ga, B.ga) + 1) / (v + 1)], // fewer is better, so fewer gets the longer bar
      ['Clean sheets', A.cleanSheets, B.cleanSheets],
      ['Won', A.won, B.won],
    ];
    $('h2h-stats').innerHTML = `
      <h2 class="font-display text-3xl font-bold">Side by side</h2>
      <p class="mt-1 text-sm text-muted">Their ${Season.label(season)} seasons${finished ? '' : ' so far'}. The longer bar is the better number.</p>
      <div class="mt-5 flex items-center justify-between text-sm font-semibold">
        <span class="flex min-w-0 items-center gap-2"><span class="size-2.5 shrink-0 rounded-full" style="background:${colA}"></span><span class="truncate">${esc(team(a).shortName)}</span></span>
        <span class="flex min-w-0 items-center gap-2"><span class="truncate">${esc(team(b).shortName)}</span><span class="size-2.5 shrink-0 rounded-full" style="background:${colB}"></span></span>
      </div>
      <dl class="mirror mt-3">${rows.map(([label, va, vb, size = (v) => v, fmt = (v) => v]) => {
        const max = Math.max(size(va), size(vb), 1);
        return `<div class="mirror-row h2h-mirror">
          <span class="mirror-val tabular-nums">${fmt(va)}</span>
          <span class="mirror-bar is-home"><span style="width:${(size(va) / max) * 100}%;background:${colA}"></span></span>
          <dt class="mirror-label">${label}</dt>
          <span class="mirror-bar"><span style="width:${(size(vb) / max) * 100}%;background:${colB}"></span></span>
          <span class="mirror-val tabular-nums">${fmt(vb)}</span>
        </div>`;
      }).join('')}</dl>`;
  }

  async function scorers(meetings) {
    const el = $('h2h-scorers');
    el.innerHTML = `
      <h2 class="font-display text-3xl font-bold">Scorers in these games</h2>
      <p class="mt-1 text-sm text-muted">League goals in their meetings</p>
      <div id="h2h-scorer-list" class="mt-4"></div>`;
    const pairKey = `${a}-${b}`;
    const ids = new Set(meetings.map((m) => m.matchId));
    const seasons = [...new Set(meetings.map((m) => m.season))];
    const rows = (await Promise.all(seasons.map(playerMatches))).flat().filter((p) => ids.has(p.matchId) && p.goals > 0);
    if (`${a}-${b}` !== pairKey || !$('h2h-scorer-list')) return;
    const by = new Map();
    rows.forEach((p) => {
      const cur = by.get(p.fplCode) || { fplCode: p.fplCode, teamId: p.teamId, goals: 0, games: 0 };
      cur.goals += p.goals; cur.games += 1; cur.teamId = p.teamId;
      by.set(p.fplCode, cur);
    });
    const list = [...by.values()].sort((x, y) => y.goals - x.goals || x.games - y.games);
    const { colA, colB } = colours();
    $('h2h-scorer-list').innerHTML = list.length ? `<ol class="h2h-scorers">${list.map((s) => {
      const p = d.players[s.fplCode];
      const col = s.teamId === a ? colA : s.teamId === b ? colB : 'var(--color-line)';
      return `<li><a class="board-row" href="players.html?player=${s.fplCode}">
        <span class="h2h-scorer-side" style="background:${col}" aria-hidden="true"></span>
        ${Avatar.player({ name: p?.name || '', photos: [p?.photoUrl, p?.photoUrlFallback], size: 34, tooltip: false })}
        <span class="min-w-0 flex-1">
          <span class="block truncate text-sm font-medium">${esc(p?.displayName || p?.name || 'Unknown')}</span>
          <span class="flex items-center gap-1.5 text-xs text-muted">${crest(s.teamId, 12)}<span class="truncate">${esc(team(s.teamId).shortName)}</span></span>
        </span>
        <span class="font-display text-2xl font-bold tabular-nums">${s.goals}</span>
      </a></li>`;
    }).join('')}</ol>` : '<p class="text-sm text-muted">No goals from players in these games (only own goals or goalless draws).</p>';
    // Fade the bottom edge while more scorers are hidden below, like the match lists.
    const ol = $('h2h-scorer-list').querySelector('.h2h-scorers');
    if (ol) {
      const more = () => ol.toggleAttribute('data-more', ol.scrollHeight - ol.clientHeight - ol.scrollTop > 2);
      ol.addEventListener('scroll', more, { passive: true });
      more();
    }
  }

  function findNext() {
    return d.matches
      .filter((m) => m.season === Season.CURRENT_SEASON && !m.finished
        && ((m.homeTeamId === a && m.awayTeamId === b) || (m.homeTeamId === b && m.awayTeamId === a)))
      .sort((x, y) => x.date.localeCompare(y.date))[0];
  }

  function nextMeeting() {
    const el = $('h2h-next');
    el.hidden = false;
    const m = findNext();
    if (!m) {
      const both = [a, b].every((id) => d.standings.some((x) => x.season === Season.CURRENT_SEASON && x.teamId === id));
      el.innerHTML = `
        <h2 class="font-display text-3xl font-bold">Next meeting</h2>
        <p class="mt-3 text-sm text-muted">${both ? `They've already played both league games in ${Season.label(Season.CURRENT_SEASON)}.` : `They aren't both in the league in ${Season.label(Season.CURRENT_SEASON)}.`}</p>`;
      return;
    }
    const f = d.difficulty[m.id];
    const tone = (n) => (n <= 2 ? 'win' : n >= 4 ? 'loss' : 'draw');
    const diff = (id) => (f ? (id === m.homeTeamId ? f.homeDifficulty : f.awayDifficulty) : null);
    el.innerHTML = `
      <h2 class="font-display text-3xl font-bold">Next meeting</h2>
      <p class="mt-1 text-sm text-muted">${kickoffFmt.format(new Date(m.date))}, matchday ${m.matchday}</p>
      <div class="record-score mt-5">
        <span class="record-team justify-end"><span class="truncate font-semibold">${esc(team(m.homeTeamId).shortName)}</span>${crest(m.homeTeamId, 40)}</span>
        <span class="font-display text-2xl font-bold text-muted">v</span>
        <span class="record-team">${crest(m.awayTeamId, 40)}<span class="truncate font-semibold">${esc(team(m.awayTeamId).shortName)}</span></span>
      </div>
      <p class="mt-1 text-center text-xs text-muted">At ${esc(team(m.homeTeamId).venue || 'home')}</p>
      ${f ? `<div class="mt-6 grid grid-cols-2 gap-6">
        ${[m.homeTeamId, m.awayTeamId].map((id, i) => `<div>
          <p class="text-xs text-muted" data-tooltip="FPL difficulty" data-tooltip-description="How hard this game is for ${esc(team(id).shortName)}: 1 easiest, 5 hardest.">How hard for ${esc(team(id).shortName)}</p>
          <div id="h2h-diff-${i}" class="mt-2"></div>
        </div>`).join('')}
      </div>` : ''}`;
    if (f) [m.homeTeamId, m.awayTeamId].forEach((id, i) => ProgressBar.segments($(`h2h-diff-${i}`), { value: diff(id), tone: tone(diff(id)), format: (x) => `${Math.round(x)}`, label: '' }));
  }

  setup();
})();
