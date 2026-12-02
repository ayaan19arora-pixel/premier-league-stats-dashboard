// Season comparison: how every club changed between two or three seasons.
// Season chips pick the seasons (at least two stay on; kept in the address as ?s=2024,2026).
// A bump chart shows a few clubs' positions across the chosen seasons (pick clubs in its legend). Then risers and fallers, clubs that came up or went down, and points per game.
(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ordinal = (n) => {
    const s = ['th', 'st', 'nd', 'rd'];
    const v = n % 100;
    return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
  };
  // Club colour names, tuned for the dark cards (same values as the Teams and Head-to-head pages).
  const CLUB_COLOURS = {
    red: '#E5484D', black: '#7D8592', white: '#E3E6EB', claret: '#B8456E', 'sky blue': '#7CC4F0',
    blue: '#3E7BFA', 'royal blue': '#4F74FF', 'navy blue': '#6079D6', orange: '#F28C28', gold: '#F5C542',
  };
  const clubColours = (t) => (t.colors || []).map((c) => c.toLowerCase()).filter((c) => CLUB_COLOURS[c]);
  // Shades that look alike on the chart count as one colour.
  const FAMILY = { 'royal blue': 'blue', 'navy blue': 'blue' };
  // Spares for when every colour a club has is already on the chart (9 clubs are red and white).
  const SPARES = ['#2DD4BF', '#F5C542', '#F28C28', '#A78BFA', '#F472B6', '#A3E635'];

  // Each club on the chart keeps its colour while it stays on; a club switched on takes its first colour
  // no other shown club has, then its second, then a spare.
  const assigned = new Map();   // teamId -> hex, for the clubs on the chart
  function colourFor(id, taken) {
    const own = clubColours(team(id));
    const name = own.find((c) => !taken.has(FAMILY[c] || c));
    if (name) return { hex: CLUB_COLOURS[name], key: FAMILY[name] || name };
    const spare = SPARES.find((c) => !taken.has(c));
    return spare ? { hex: spare, key: spare } : { hex: CLUB_COLOURS[own[0]] || '#86B1EA', key: null };
  }
  function recolour(series, visibleIds) {
    const on = new Set(visibleIds);
    [...assigned.keys()].forEach((id) => { if (!on.has(id)) assigned.delete(id); });
    const keyOf = (hex) => Object.keys(CLUB_COLOURS).find((n) => CLUB_COLOURS[n] === hex);
    const taken = new Set([...assigned.values()].map((hex) => { const n = keyOf(hex); return n ? (FAMILY[n] || n) : hex; }));
    series.filter((s) => on.has(s.id) && !assigned.has(s.id)).forEach((s) => {
      const c = colourFor(s.id, taken);
      assigned.set(s.id, c.hex);
      if (c.key) taken.add(c.key);
    });
    // Clubs not on the chart show the colour they'd get if switched on next.
    return series.map((s) => ({ ...s, color: assigned.get(s.id) || colourFor(s.id, taken).hex }));
  }

  const ALL = Season.SEASONS;
  const isPhone = matchMedia('(max-width: 767px)');
  const fromUrl = (new URLSearchParams(location.search).get('s') || '').split(',').map(Number).filter((s) => ALL.includes(s));
  let chosen = fromUrl.length >= 2 ? [...new Set(fromUrl)].sort() : [...ALL];
  let d = null;

  async function getData() {
    if (d) return d;
    const [teams, standings, matches] = await Promise.all([
      getJson('data/clean/teams.json'),
      getJson('data/clean/standings.json'),
      getJson('data/clean/matches.json'),
    ]);
    d = { teams: Object.fromEntries(teams.map((t) => [t.id, t])), standings, matches };
    d.finished = Object.fromEntries(ALL.map((s) => [s, matches.filter((m) => m.season === s).every((m) => m.finished)]));
    return d;
  }
  const team = (id) => d.teams[id] || { shortName: 'Unknown', crest: null };
  const label = (s) => `${Season.label(s)}${d.finished[s] ? '' : ' so far'}`;
  const table = (s) => d.standings.filter((x) => x.season === s && x.type === 'total');
  const posIn = (s, id) => table(s).find((x) => x.teamId === id);

  // ---------- Season chips ----------
  function chips() {
    $('season-chips').innerHTML = ALL.map((s) => {
      const on = chosen.includes(s);
      const locked = on && chosen.length <= 2;
      return `<button type="button" class="season-chip" role="checkbox" aria-checked="${on}" data-s="${s}" ${locked ? 'aria-disabled="true" data-tooltip="Keep at least two seasons" data-tooltip-delay="200"' : ''}>
        <span class="season-chip-box" aria-hidden="true"></span>${Season.label(s)}${d.finished[s] ? '' : '<span class="text-xs text-muted">so far</span>'}
      </button>`;
    }).join('');
  }
  $('season-chips').addEventListener('click', (e) => {
    const b = e.target.closest('.season-chip');
    if (!b || b.getAttribute('aria-disabled') === 'true') return;
    const s = Number(b.dataset.s);
    chosen = chosen.includes(s) ? chosen.filter((x) => x !== s) : [...chosen, s].sort();
    const next = new URL(location.href);
    chosen.length === ALL.length ? next.searchParams.delete('s') : next.searchParams.set('s', chosen.join(','));
    history.replaceState(null, '', next);
    draw();
    $('season-chips').querySelector(`[data-s="${s}"]`)?.focus();
  });

  // ---------- Bump chart: positions across the chosen seasons ----------
  // Only a few clubs are drawn at once (starts with the top six); the legend and the
  // quick picks add or remove clubs.
  let bump = null;
  let shownIds = null;   // kept when the seasons change

  function bumpSeries() {
    const last = chosen[chosen.length - 1];
    const ids = [...new Set(chosen.flatMap((s) => table(s).map((x) => x.teamId)))];
    // Legend order: the latest chosen season's table, then clubs not in it.
    const order = (id) => posIn(last, id)?.position ?? 100 + (chosen.map((s) => posIn(s, id)?.position).find((p) => p != null) ?? 0);
    return ids.sort((x, y) => order(x) - order(y)).map((id) => ({
      id, name: team(id).shortName, icon: team(id).crest,
      ranks: chosen.map((s) => posIn(s, id)?.position ?? null),
    }));
  }
  const topSix = () => table(chosen[chosen.length - 1]).sort((p, q) => p.position - q.position).slice(0, 6).map((x) => x.teamId);
  function biggestMovers() {
    const a = chosen[0];
    const b = chosen[chosen.length - 1];
    return table(b).filter((x) => posIn(a, x.teamId))
      .map((x) => ({ id: x.teamId, move: Math.abs(posIn(a, x.teamId).position - x.position) }))
      .sort((p, q) => q.move - p.move).slice(0, 5).map((x) => x.id);
  }

  function drawBump() {
    const plain = bumpSeries();
    const available = new Set(plain.map((x) => x.id));
    const visible = (shownIds || topSix()).filter((id) => available.has(id));
    const series = recolour(plain, visible);
    const onChange = (ids) => {
      shownIds = ids;
      bump.update({ series: recolour(plain, ids), visible: ids });
    };
    const opts = { label: 'Club positions by season', periods: chosen.map(label), series, maxRank: 20, fit: true, height: 300, visible, onChange };
    if (!bump) bump = BumpChart.create($('bump'), opts);
    else bump.update(opts);
    shownIds = visible;
  }
  $('bump-presets').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-preset]');
    if (!btn || !bump) return;
    const ids = btn.dataset.preset === 'top' ? topSix() : btn.dataset.preset === 'movers' ? biggestMovers() : [];
    bump.setVisible(ids);
  });

  // ---------- Risers and fallers ----------
  function movers() {
    const a = chosen[0];
    const b = chosen[chosen.length - 1];
    const both = table(b).filter((x) => posIn(a, x.teamId)).map((x) => ({ id: x.teamId, from: posIn(a, x.teamId).position, to: x.position, change: posIn(a, x.teamId).position - x.position }));
    const up = both.filter((x) => x.change > 0).sort((p, q) => q.change - p.change).slice(0, 4);
    const down = both.filter((x) => x.change < 0).sort((p, q) => p.change - q.change).slice(0, 4);
    const row = (x) => `<li><a class="board-row is-compact" href="teams.html?team=${x.id}&season=${b}">
      ${Avatar.crest({ src: team(x.id).crest, name: team(x.id).shortName, size: 26 })}
      <span class="min-w-0 flex-1">
        <span class="block truncate text-sm font-medium">${esc(team(x.id).shortName)}</span>
        <span class="block text-xs text-muted tabular-nums">${ordinal(x.from)} to ${ordinal(x.to)}</span>
      </span>
      ${Badge.delta(x.change)}
    </a></li>`;
    $('movers').innerHTML = `
      <h2 class="font-display text-3xl font-bold">Risers and fallers</h2>
      <p class="mt-1 text-sm text-muted">Places gained or lost from ${Season.label(a)} to ${esc(label(b))}</p>
      <div class="movers-grid mt-4">
        <div><h3 class="text-xs font-semibold text-muted">Climbed most</h3><ol class="mt-2 flex flex-col">${up.map(row).join('') || '<li class="text-sm text-muted">Nobody climbed.</li>'}</ol></div>
        <div><h3 class="text-xs font-semibold text-muted">Dropped most</h3><ol class="mt-2 flex flex-col">${down.map(row).join('') || '<li class="text-sm text-muted">Nobody dropped.</li>'}</ol></div>
      </div>`;
    Badge.icons($('movers'));
  }

  // ---------- Came up and went down, between each pair of chosen seasons next to each other ----------
  function insOuts() {
    const steps = chosen.slice(1).map((s, i) => [chosen[i], s]);
    const ids = (s) => new Set(table(s).map((x) => x.teamId));
    const chip = (id, s) => `<a class="io-club" href="teams.html?team=${id}&season=${s}">${Avatar.crest({ src: team(id).crest, name: team(id).shortName, size: 22 })}<span class="truncate">${esc(team(id).shortName)}</span></a>`;
    $('ins-outs').innerHTML = `
      <h2 class="font-display text-3xl font-bold">Ins and outs</h2>
      <p class="mt-1 text-sm text-muted">Clubs that came up into the league or went down</p>
      <div class="mt-4 flex flex-col gap-4">${steps.map(([a, b]) => {
        const A = ids(a);
        const B = ids(b);
        const ins = [...B].filter((id) => !A.has(id));
        const outs = [...A].filter((id) => !B.has(id)).sort((x, y) => posIn(a, x).position - posIn(a, y).position);
        const gap = b - a > 1 ? ' (with a season between)' : '';
        return `<div class="io-step">
          <p class="text-sm font-semibold">${Season.label(a)} to ${Season.label(b)}<span class="font-normal text-muted">${gap}</span></p>
          <div class="io-cols mt-3">
            <div><p class="flex items-center gap-1.5 text-xs text-muted"><span class="summary-dot" data-tone="accent"></span>Came up</p><div class="mt-2 flex flex-col gap-1.5">${ins.map((id) => chip(id, b)).join('') || '<span class="text-sm text-muted">None</span>'}</div></div>
            <div><p class="flex items-center gap-1.5 text-xs text-muted"><span class="io-down-dot"></span>Went down</p><div class="mt-2 flex flex-col gap-1.5">${outs.map((id) => chip(id, a)).join('') || '<span class="text-sm text-muted">None</span>'}</div></div>
          </div>
        </div>`;
      }).join('')}</div>`;
  }

  // ---------- Points per game ----------
  function ppg() {
    const clubs = [...new Set(chosen.flatMap((s) => table(s).map((x) => x.teamId)))];
    const val = (s, id) => { const r = posIn(s, id); return r && r.played ? r.points / r.played : null; };
    const first = chosen[0];
    const last = chosen[chosen.length - 1];
    const rows = clubs.map((id) => ({ id, vals: chosen.map((s) => val(s, id)) }))
      .sort((p, q) => (q.vals[q.vals.length - 1] ?? -1) - (p.vals[p.vals.length - 1] ?? -1)
        || (q.vals.find((v) => v != null) ?? 0) - (p.vals.find((v) => v != null) ?? 0));
    const cols = `minmax(150px, 1.6fr) repeat(${chosen.length}, minmax(80px, 1fr)) 84px`;
    const max = 3;
    const head = `
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <h2 class="font-display text-3xl font-bold">Points per game</h2>
        <p class="text-sm text-muted">Per game, so the part-played season compares fairly. Change is ${Season.label(first)} to ${Season.label(last)}.</p>
      </div>`;

    if (isPhone.matches) {
      // Phone: one card per club with the seasons side by side, instead of a table that scrolls sideways.
      $('ppg').innerHTML = `${head}
        <div class="ppg-cards">
          ${rows.map((r) => {
            const a = r.vals[0];
            const b = r.vals[r.vals.length - 1];
            const change = a != null && b != null ? b - a : null;
            const tone = change == null || Math.abs(change) <= 0.05 ? 'is-flat' : change > 0 ? 'is-up' : 'is-down';
            const changeText = change == null ? '–' : `${change > 0 ? '+' : change < 0 ? '−' : ''}${Math.abs(change).toFixed(2)}`;
            return `<a class="ppg-card" href="teams.html?team=${r.id}&season=${last}">
              <span class="ppg-card-head">
                <span class="ppg-card-club">${Avatar.crest({ src: team(r.id).crest, name: team(r.id).shortName, size: 20 })}<span class="truncate">${esc(team(r.id).shortName)}</span></span>
                <span class="ppg-card-change ${tone}">${changeText}</span>
              </span>
              <span class="ppg-card-vals">
                ${r.vals.map((v, i) => `<span class="ppg-card-val${i === r.vals.length - 1 ? ' is-last' : ''}">
                  <span class="ppg-card-season">${Season.label(chosen[i])}</span>
                  <span class="ppg-card-n${v == null ? ' is-missing' : ''}">${v == null ? '–' : v.toFixed(2)}${v == null ? '<span class="sr-only"> Not in the league</span>' : ''}</span>
                </span>`).join('')}
              </span>
            </a>`;
          }).join('')}
        </div>`;
      return;
    }

    $('ppg').innerHTML = `${head}
      <div class="ppg-scroll mt-4" tabindex="0" role="region" aria-label="Points per game by season">
        <div class="ppg-inner" style="--cols:${cols}">
          <div class="ppg-row ppg-head"><span>Club</span>${chosen.map((s) => `<span class="text-right">${esc(label(s))}</span>`).join('')}<span class="text-right">Change</span></div>
          ${rows.map((r) => {
            const a = r.vals[0];
            const b = r.vals[r.vals.length - 1];
            const change = a != null && b != null ? b - a : null;
            return `<a class="ppg-row" href="teams.html?team=${r.id}&season=${last}">
              <span class="flex min-w-0 items-center gap-2">${Avatar.crest({ src: team(r.id).crest, name: team(r.id).shortName, size: 22 })}<span class="truncate text-sm font-medium">${esc(team(r.id).shortName)}</span></span>
              ${r.vals.map((v, i) => `<span class="ppg-cell${i === r.vals.length - 1 ? ' is-last' : ''}">${v == null ? '<span class="text-xs text-muted">Not in league</span>' : `<span class="ppg-bar"><span style="width:${(v / max) * 100}%"></span></span><span class="tabular-nums">${v.toFixed(2)}</span>`}</span>`).join('')}
              <span class="text-right tabular-nums text-sm ${change == null ? 'text-muted' : change > 0.05 ? 'text-win' : change < -0.05 ? 'text-loss' : 'text-muted'}">${change == null ? '–' : `${change > 0 ? '+' : change < 0 ? '−' : ''}${Math.abs(change).toFixed(2)}`}</span>
            </a>`;
          }).join('')}
        </div>
      </div>`;
    // Fade the bottom edge while more clubs are hidden below.
    const box = $('ppg').querySelector('.ppg-scroll');
    const more = () => box.toggleAttribute('data-more', box.scrollHeight - box.clientHeight - box.scrollTop > 2);
    box.addEventListener('scroll', more, { passive: true });
    more();
  }

  // ======================================================================
  function draw() {
    chips();
    drawBump();
    movers();
    insOuts();
    ppg();
  }

  getData().then(draw);
  isPhone.addEventListener('change', () => { if (d && chosen.length) { ppg(); drawBump(); } });
})();
