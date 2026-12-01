// Global season switcher, rebuilt from 21st.dev "Segmented Control" (halaska-studio, MIT).
// One season is shared by every page: it's saved in the browser and kept in the URL
// (?season=2025), so it survives page changes and links can be shared.
//
// Pages put <div data-season-switcher></div> in their header and listen for:
//   window.addEventListener('seasonchange', (e) => e.detail.season)
// The current value is always available as Season.get().

(() => {
const SEASONS = [2024, 2025, 2026];
const CURRENT_SEASON = 2026;
const STORAGE_KEY = 'season';

const label = (s) => `${s}/${String(s + 1).slice(2)}`;

function readSeason() {
  const fromUrl = Number(new URLSearchParams(location.search).get('season'));
  if (SEASONS.includes(fromUrl)) return fromUrl;
  let saved = null;
  try { saved = Number(localStorage.getItem(STORAGE_KEY)); } catch {}
  return SEASONS.includes(saved) ? saved : CURRENT_SEASON;
}

let season = readSeason();

function setSeason(next) {
  if (!SEASONS.includes(next) || next === season) return;
  season = next;
  try { localStorage.setItem(STORAGE_KEY, String(next)); } catch {}
  const url = new URL(location.href);
  url.searchParams.set('season', next);
  history.replaceState(null, '', url);
  document.querySelectorAll('[data-season-switcher]').forEach(sync);
  window.dispatchEvent(new CustomEvent('seasonchange', { detail: { season } }));
}

window.Season = { get: () => season, set: setSeason, label, SEASONS, CURRENT_SEASON };

// ---------- The segmented control ----------

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const spring = { type: 'spring', bounce: 0, duration: 0.4 };

function build(host) {
  host.classList.add('flex', 'w-full', 'flex-wrap', 'items-center', 'justify-end', 'gap-3', 'sm:w-auto');
  host.innerHTML = `
    <span class="season-progress" aria-live="polite"></span>
    <div role="radiogroup" aria-label="Season"
         class="season-control relative flex w-full items-center sm:w-auto rounded-2xl bg-inner p-[3px]">
      <div class="season-thumb absolute top-[3px] left-0 h-[calc(100%-6px)] rounded-[13px]" aria-hidden="true"></div>
      ${SEASONS.map((s) => `
        <button type="button" role="radio" data-season="${s}"
                class="season-option relative z-10 flex-1 whitespace-nowrap rounded-[13px] px-2 py-2 text-[12px] tabular-nums sm:px-4 sm:text-[13px] transition-colors duration-200">
          ${label(s)}
        </button>`).join('')}
    </div>`;

  const group = host.querySelector('[role=radiogroup]');

  group.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-season]');
    if (btn) setSeason(Number(btn.dataset.season));
  });

  // Arrow keys / Home / End move between seasons and select them (like the original).
  group.addEventListener('keydown', (e) => {
    const items = [...group.querySelectorAll('[data-season]')];
    const i = items.indexOf(document.activeElement);
    let target = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') target = items[(i + 1) % items.length];
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') target = items[(i - 1 + items.length) % items.length];
    else if (e.key === 'Home') target = items[0];
    else if (e.key === 'End') target = items[items.length - 1];
    if (!target) return;
    e.preventDefault();
    target.focus();
    setSeason(Number(target.dataset.season));
  });

  // Keep the thumb in place if sizes change (fonts loading, window resizing).
  new ResizeObserver(() => sync(host, { instant: true })).observe(group);
  sync(host, { instant: true });
}

function sync(host, { instant = false } = {}) {
  const group = host.querySelector('[role=radiogroup]');
  const thumb = group.querySelector('.season-thumb');
  const active = group.querySelector(`[data-season="${season}"]`);

  group.querySelectorAll('[data-season]').forEach((btn) => {
    const on = btn === active;
    btn.setAttribute('aria-checked', String(on));
    btn.tabIndex = on ? 0 : -1;
  });

  const x = active.offsetLeft;
  const width = active.offsetWidth;

  // Interruptible: a new click stops the old slide and continues from where the thumb is.
  thumb._anim?.stop();
  if (instant || reduceMotion.matches || !window.Motion) {
    thumb.style.transform = `translateX(${x}px)`;
    thumb.style.width = `${width}px`;
  } else {
    thumb._anim = Motion.animate(thumb, { x, width: `${width}px` }, spring);
  }
}

// ---------- Partial-season note ----------
// Shows "Matchday 8 of 38" with a live dot beside the switcher while the chosen season is unfinished.
let played = null;

let freshness = null; // { [season]: { lastResult: Date, overdue: number } }

async function loadProgress() {
  if (played) return played;
  const [standings, matches] = await Promise.all([
    fetch('/data/clean/standings.json').then((r) => r.json()),
    fetch('/data/clean/matches.json').then((r) => r.json()),
  ]);
  played = {};
  standings.filter((r) => r.type === 'total').forEach((r) => { played[r.season] = Math.max(played[r.season] || 0, r.played); });
  // Matches that kicked off over 3 hours ago but have no result mean the data needs `npm run update`.
  freshness = {};
  const cutoff = Date.now() - 3 * 3600 * 1000;
  matches.forEach((m) => {
    const f = (freshness[m.season] ||= { lastResult: null, overdue: 0 });
    const t = new Date(m.date);
    if (m.finished) { if (!f.lastResult || t > f.lastResult) f.lastResult = t; }
    else if (t.getTime() < cutoff) f.overdue += 1;
  });
  return played;
}

const dayFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'Europe/London' });

async function syncProgress() {
  const p = await loadProgress().catch(() => null);
  if (!p) return;
  document.querySelectorAll('[data-season-switcher] .season-progress').forEach((el) => {
    const md = p[season];
    // When results are missing, the same pill turns red (one pill, so long page titles still fit beside it).
    const f = freshness?.[season];
    const stale = f?.overdue && f.lastResult;
    el.innerHTML = md && md < 38 && window.Badge
      ? (stale
        ? `<span data-tooltip="Results only go to ${dayFmt.format(f.lastResult)} (matchday ${md})" data-tooltip-description="${f.overdue} ${f.overdue === 1 ? 'match has' : 'matches have'} kicked off since with no result here. Run npm run update to fetch the latest.">${Badge.pill('Out of date', { tone: 'loss', dot: true })}</span>`
        : Badge.status(`Matchday ${md} of 38`, { tone: 'silver' }))
      : '';
  });
}

document.querySelectorAll('[data-season-switcher]').forEach(build);
syncProgress();
addEventListener('seasonchange', syncProgress);
})();
