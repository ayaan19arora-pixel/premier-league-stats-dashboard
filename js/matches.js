// Match and fixture list, rebuilt from 21st.dev "Timeline" (kuratlielia): rows grouped by day under
// pinned headings, a connecting line that draws itself down as rows come into view, and rows that
// open in place for details. Plus the staggered slide-in from "Animated List" (rmahammad) when the
// matches change (season switch, filters).
//
// const list = MatchList.create(el, {
//   label: 'Results',                 // accessible name
//   matches,                          // rows from data/clean/matches.json
//   teams,                            // { [teamId]: team } from teams.json
//   referees,                         // optional { [id]: referee } for the details
//   difficulty,                       // optional { [matchId]: fixture_difficulty row } for the details
//   showDifficulty: true,             // optional: FPL difficulty chip (1–5) beside each club on upcoming matches
//   showMatchday: false,              // optional: drop the "MD 9" label on upcoming rows (when the list is one matchday)
//   teamId,                           // optional: one team's view (W/D/L markers, their name in bold)
//   order: 'newest' | 'oldest',       // results newest first, fixtures oldest first (default)
//   maxHeight: 480,                   // optional: scroll inside the box
//   empty: { title, description, icon },   // shown when there are no matches
// });
// list.setMatches(newMatches)  // e.g. on season change; rows slide in again
// Times are shown in UK time. Arrow keys move between rows; Enter or Space opens one.

(() => {
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const TZ = 'Europe/London';
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const chevron = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

const dayKeyFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const headingFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' });
const yearFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric' });
const clockFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
const fullFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const dayKey = (t) => dayKeyFmt.format(t);

function dayLabel(t) {
  const now = Date.now();
  const k = dayKey(t);
  if (k === dayKey(now)) return 'Today';
  if (k === dayKey(now + 864e5)) return 'Tomorrow';
  if (k === dayKey(now - 864e5)) return 'Yesterday';
  const label = headingFmt.format(t);
  return yearFmt.format(t) === yearFmt.format(now) ? label : `${label} ${yearFmt.format(t)}`;
}

function create(host, opts = {}) {
  let o = { order: 'oldest', referees: {}, difficulty: {}, ...opts };
  let uid = 0;
  const open = new Set();

  host.classList.add('matchlist');
  host.innerHTML = `<div class="matchlist-scroller" role="region" aria-label="${esc(o.label || 'Matches')}"
      ${o.maxHeight ? `data-scrolls style="--matchlist-height:${typeof o.maxHeight === 'number' ? `${o.maxHeight}px` : o.maxHeight}"` : ''}></div>`;
  const scroller = host.firstElementChild;

  // ---------- Row ----------
  function team(id) { return o.teams[id] || { shortName: '?', crest: '' }; }

  function marker(m) {
    if (o.teamId && m.finished) {
      const home = m.homeTeamId === o.teamId;
      const r = m.result === 'D' ? 'D' : (m.result === 'H') === home ? 'W' : 'L';
      return `<span class="matchlist-marker is-result" data-result="${r}">${r}</span>`;
    }
    return `<span class="matchlist-marker ${m.finished ? 'is-played' : 'is-upcoming'}"></span>`;
  }

  function side(id, align, fd) {
    const t = team(id);
    const chip = fd ? `<span class="matchlist-fd" data-fd="${fd}" data-tooltip="FPL difficulty for ${esc(t.shortName)}: ${fd} of 5">${fd}</span>` : '';
    const crest = Avatar.crest({ src: t.crest, name: t.shortName, size: 24 });
    const name = `<span class="matchlist-team ${o.teamId === id ? 'is-focus' : ''}"><span class="matchlist-name">${esc(t.shortName)}</span><span class="matchlist-tla" aria-hidden="true">${esc(t.tla || t.shortName.slice(0, 3).toUpperCase())}</span></span>`;
    return `<span class="matchlist-side is-${align}">${align === 'home' ? chip + name + crest : crest + name + chip}</span>`;
  }

  function detail(m) {
    const ref = o.referees[m.refereeId];
    const fd = o.difficulty[m.id];
    const bits = [];
    if (m.finished && m.halfTimeHome !== null) bits.push(['Half-time', `${m.halfTimeHome}–${m.halfTimeAway}`]);
    bits.push(['Matchday', `${m.matchday} of 38`]);
    bits.push(['Kick-off', fullFmt.format(new Date(m.date))]);
    if (ref) bits.push(['Referee', esc(ref.name)]);
    if (fd) bits.push(['FPL difficulty', `${team(m.homeTeamId).shortName} ${fd.homeDifficulty} · ${team(m.awayTeamId).shortName} ${fd.awayDifficulty}`]);
    return `<dl class="matchlist-facts">${bits.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
  }

  function fdFor(m, where) {
    const fd = o.showDifficulty && !m.finished && o.difficulty[m.id];
    return fd ? fd[`${where}Difficulty`] : null;
  }

  function row(m, last) {
    const id = `${host.id || 'ml'}-${++uid}`;
    const t = new Date(m.date);
    const centre = m.finished
      ? `<span class="matchlist-score">${m.homeGoals}<span class="matchlist-dash">–</span>${m.awayGoals}</span>`
      : `<span class="matchlist-kickoff">${clockFmt.format(t)}</span>`;
    // Very narrow boxes: two stacked team lines and one score/time block on the right.
    const compactSide = (tid, fd) => {
      const tm = team(tid);
      const chip = fd ? `<span class="matchlist-fd" data-fd="${fd}" data-tooltip="FPL difficulty for ${esc(tm.shortName)}: ${fd} of 5">${fd}</span>` : '';
      return `<span class="matchlist-compact-team${o.teamId === tid ? ' is-focus' : ''}">${Avatar.crest({ src: tm.crest, name: tm.shortName, size: 20 })}<span class="matchlist-compact-name">${esc(tm.shortName)}</span>${chip}</span>`;
    };
    const compact = `<span class="matchlist-compact">
      <span class="matchlist-compact-teams">${compactSide(m.homeTeamId, fdFor(m, 'home'))}${compactSide(m.awayTeamId, fdFor(m, 'away'))}</span>
      ${m.finished
        ? `<span class="matchlist-compact-nums"><span>${m.homeGoals}</span><span>${m.awayGoals}</span></span>`
        : `<span class="matchlist-compact-time">${clockFmt.format(t)}</span>`}
    </span>`;
    const label = `${team(m.homeTeamId).shortName} ${m.finished ? `${m.homeGoals}, ${team(m.awayTeamId).shortName} ${m.awayGoals}` : `against ${team(m.awayTeamId).shortName}, kick-off ${clockFmt.format(t)}`}`;
    return `<li class="matchlist-item" data-match="${m.id}">
      ${marker(m)}
      ${last ? '' : '<span class="matchlist-segment" aria-hidden="true"></span>'}
      <div class="matchlist-content">
        <button type="button" class="matchlist-trigger" aria-expanded="${open.has(m.id)}" aria-controls="${id}" aria-label="${esc(label)}">
          ${side(m.homeTeamId, 'home', fdFor(m, 'home'))}${centre}${side(m.awayTeamId, 'away', fdFor(m, 'away'))}
          <span class="matchlist-status">${m.finished ? 'FT' : o.showMatchday === false ? '' : `MD ${m.matchday}`}</span>
          <span class="matchlist-chevron">${chevron}</span>
          ${compact}
        </button>
        <div class="matchlist-detail" id="${id}" ${open.has(m.id) ? '' : 'hidden'}><div class="matchlist-detail-inner">${detail(m)}</div></div>
      </div>
    </li>`;
  }

  // ---------- Render ----------
  function render({ animate = false } = {}) {
    const list = [...(o.matches || [])].sort((a, b) =>
      o.order === 'newest' ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date));

    if (!list.length) {
      scroller.innerHTML = '<div class="matchlist-empty"></div>';
      if (window.EmptyState) EmptyState.render(scroller.firstElementChild, o.empty || { title: 'No matches', description: 'There are no matches to show here.', icon: 'calendar' });
      return;
    }

    const days = new Map();
    list.forEach((m) => {
      const k = dayKey(new Date(m.date));
      if (!days.has(k)) days.set(k, []);
      days.get(k).push(m);
    });

    scroller.innerHTML = `<div class="matchlist-track">${[...days].map(([k, ms]) => `
      <section class="matchlist-day" aria-labelledby="${host.id || 'ml'}-d-${k}">
        <h3 class="matchlist-heading" id="${host.id || 'ml'}-d-${k}">
          <span>${dayLabel(new Date(ms[0].date))}</span>
          <span class="matchlist-count">${ms.length} ${ms.length === 1 ? 'match' : 'matches'}</span>
        </h3>
        <ol class="matchlist-rows">${ms.map((m) => row(m, m === list[list.length - 1])).join('')}</ol>
      </section>`).join('')}</div>`;

    linkUp();
    reveal(animate);
    updateMore();
  }

  // Each row's line reaches down to the next marker, also across days (passing behind the day heading).
  function linkUp() {
    const items = [...scroller.querySelectorAll('.matchlist-item')];
    items.forEach((li, i) => {
      const seg = li.querySelector('.matchlist-segment');
      if (!seg || !items[i + 1]) return;
      const gap = items[i + 1].getBoundingClientRect().top - li.getBoundingClientRect().bottom;
      seg.style.bottom = `${-(gap + 16)}px`;
    });
  }
  // Re-measure when sizes change (fonts loading, a hidden tab becoming visible).
  new ResizeObserver(() => linkUp()).observe(scroller);

  // The marker pops and its line draws down once each row comes into view, a beat apart.
  let io = null;
  let next = 0;
  function reveal(slideIn) {
    io?.disconnect();
    const items = [...scroller.querySelectorAll('.matchlist-item')];
    if (!window.Motion || reduceMotion.matches || !('IntersectionObserver' in window)) return;

    if (slideIn) {
      Motion.animate(items.slice(0, 14), { opacity: [0, 1], y: [10, 0] },
        { type: 'spring', bounce: 0, duration: 0.45, delay: Motion.stagger(0.035) });
    }
    items.forEach((li) => li.classList.add('is-pending'));
    io = new IntersectionObserver((entries) => {
      const nowS = performance.now() / 1000;
      entries.filter((e) => e.isIntersecting).forEach((e) => {
        const li = e.target;
        io.unobserve(li);
        const start = Math.min(Math.max(nowS, next), nowS + 0.45);
        next = start + 0.07;
        const delay = start - nowS;
        li.classList.remove('is-pending');
        Motion.animate(li.querySelector('.matchlist-marker'), { scale: [0.4, 1], opacity: [0, 1] },
          { type: 'spring', bounce: 0.3, duration: 0.4, delay });
        const seg = li.querySelector('.matchlist-segment');
        if (seg) Motion.animate(seg, { scaleY: [0, 1] }, { type: 'spring', bounce: 0, duration: 0.4, delay: delay + 0.1 });
      });
    }, { root: o.maxHeight ? scroller : null, threshold: 0.2 });
    items.forEach((li) => io.observe(li));
  }

  // Bottom edge feathers while more matches wait below.
  function updateMore() {
    if (!o.maxHeight) return;
    scroller.toggleAttribute('data-more', scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop > 2);
  }
  scroller.addEventListener('scroll', updateMore, { passive: true });

  // ---------- Open / close ----------
  function toggle(btn) {
    const li = btn.closest('.matchlist-item');
    const id = Number(li.dataset.match);
    const panel = li.querySelector('.matchlist-detail');
    const opening = !open.has(id);
    opening ? open.add(id) : open.delete(id);
    btn.setAttribute('aria-expanded', String(opening));
    panel._anim?.stop();

    if (!window.Motion || reduceMotion.matches) { panel.hidden = !opening; updateMore(); return; }
    const from = panel.hidden ? 0 : panel.offsetHeight;
    panel.hidden = false;
    const to = opening ? panel.scrollHeight : 0;
    panel.style.overflow = 'hidden';
    panel._anim = Motion.animate(panel, { height: [`${from}px`, `${to}px`] }, { type: 'spring', bounce: 0, duration: 0.35 });
    if (opening) Motion.animate(panel.firstElementChild, { opacity: [0, 1], y: [-4, 0] }, { duration: 0.22, delay: 0.05 });
    panel._anim.then?.(() => {
      panel.style.height = '';
      panel.style.overflow = '';
      if (!open.has(id)) panel.hidden = true;
      updateMore();
    });
  }

  scroller.addEventListener('click', (e) => {
    const btn = e.target.closest('.matchlist-trigger');
    if (btn) toggle(btn);
  });

  scroller.addEventListener('keydown', (e) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    const all = [...scroller.querySelectorAll('.matchlist-trigger')];
    const i = all.indexOf(document.activeElement);
    if (i < 0) return;
    e.preventDefault();
    const n = e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1
      : Math.min(Math.max(i + (e.key === 'ArrowDown' ? 1 : -1), 0), all.length - 1);
    all[n].focus();
    all[n].scrollIntoView({ block: 'nearest' });
  });

  render();

  return {
    setMatches(matches, extra = {}) {
      o = { ...o, ...extra, matches };
      open.clear();
      scroller.scrollTop = 0;
      render({ animate: true });
    },
  };
}

window.MatchList = { create };
})();
