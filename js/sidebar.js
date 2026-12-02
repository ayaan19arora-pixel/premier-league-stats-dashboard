// Collapsible sidebar, rebuilt from 21st.dev "expandable tabs" as a vertical menu.
// Two states: icons only ("collapsed") and icons with labels ("expanded").
// The labels slide in with a spring, like the original component.

(() => {
const NAV = [
  { title: 'Home', href: 'index.html', icon: 'house' },
  { title: 'Standings', href: 'standings.html', icon: 'list-ordered' },
  { type: 'separator' },
  { title: 'Teams', href: 'teams.html', icon: 'shield' },
  { title: 'Players', href: 'players.html', icon: 'user-round' },
  { title: 'Matches', href: 'matches.html', icon: 'calendar-days' },
  { type: 'separator' },
  { title: 'Head-to-head', href: 'head-to-head.html', icon: 'swords' },
  { title: 'Scorers and stats', href: 'stats.html', icon: 'chart-column' },
  { title: 'Season comparison', href: 'seasons.html', icon: 'git-compare-arrows' },
];

const STORAGE_KEY = 'sidebar';
const root = document.documentElement;
const aside = document.getElementById('sidebar');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const isPhone = matchMedia('(max-width: 767px)');

// Same spring as the original component: no bounce, 0.6s response.
const spring = { type: 'spring', bounce: 0, duration: 0.6 };

function currentPath() {
  // File name only, so it works on localhost, file:// and under a GitHub Pages sub-path.
  return location.pathname.split('/').pop() || 'index.html';
}

function render() {
  const here = currentPath();
  const items = NAV.map((item) => {
    if (item.type === 'separator') {
      return '<li aria-hidden="true" class="nav-divider my-2 h-px bg-line"></li>';
    }
    const active = item.href === here;
    return `<li>
      <a href="${item.href}" class="nav-item flex h-12 items-center overflow-hidden rounded-2xl px-[15px] text-[15px] font-medium text-muted transition-colors duration-200 hover:bg-inner hover:text-ink"
         ${active ? 'aria-current="page"' : ''} data-title="${item.title}">
        <i data-lucide="${item.icon}" class="size-[22px] shrink-0" aria-hidden="true"></i>
        <span class="nav-label overflow-hidden whitespace-nowrap">${item.title}</span>
      </a>
    </li>`;
  }).join('');

  aside.innerHTML = `
    <div class="flex h-full flex-col rounded-[28px] bg-card p-2">
      <button type="button" class="sidebar-toggle flex h-12 w-full items-center overflow-hidden rounded-2xl px-[15px] text-muted transition-colors duration-200 hover:bg-inner hover:text-ink"
              aria-controls="sidebar-nav">
        <i data-lucide="chevrons-right" class="size-[22px] shrink-0" aria-hidden="true"></i>
        <span class="nav-label overflow-hidden whitespace-nowrap text-[15px] font-medium">Collapse</span>
      </button>
      <button type="button" data-search-trigger data-title="Search" data-tooltip-shortcut="${window.Search?.shortcut || '⌘K'}"
              class="nav-item mt-1 flex h-12 w-full items-center overflow-hidden rounded-2xl px-[15px] text-[15px] font-medium text-muted transition-colors duration-200 hover:bg-inner hover:text-ink"
              aria-label="Search (${window.Search?.shortcut || '⌘K'})">
        <i data-lucide="search" class="size-[22px] shrink-0" aria-hidden="true"></i>
        <span class="nav-label flex flex-1 items-center justify-between overflow-hidden whitespace-nowrap">Search
          <kbd class="ml-3 rounded-md bg-white/5 px-1.5 py-0.5 text-[11px] font-semibold text-muted">${window.Search?.shortcut || '⌘K'}</kbd></span>
      </button>
      <nav id="sidebar-nav" aria-label="Main" class="mt-2">
        <ul class="flex flex-col gap-1">${items}</ul>
      </nav>
    </div>`;

  lucide.createIcons({ icons: lucide.icons, root: aside });
}

function isExpanded() {
  return root.dataset.sidebar === 'expanded';
}

// Keep labels readable by screen readers and give links a name when collapsed.
function syncA11y() {
  const open = isExpanded();
  const toggle = aside.querySelector('.sidebar-toggle');
  toggle.setAttribute('aria-expanded', String(open));
  toggle.setAttribute('aria-label', open ? 'Collapse sidebar' : 'Expand sidebar');
  // When collapsed, show each page name in a tooltip to the right of its icon.
  const items = [...aside.querySelectorAll('.nav-item'), toggle];
  items.forEach((el) => {
    const text = el === toggle ? 'Expand sidebar' : el.dataset.title;
    if (open) {
      el.removeAttribute('data-tooltip');
    } else {
      el.dataset.tooltip = text;
      el.dataset.tooltipPlacement = 'right';
      el.dataset.tooltipDelay = '100';
    }
  });
  window.Tooltip?.hide();
}

let running = [];

function setState(next) {
  if (next === (isExpanded() ? 'expanded' : 'collapsed')) return;

  // Interruptible: stop any animation in flight and carry on from where it is now.
  running.forEach((a) => a.stop());
  running = [];

  const labels = aside.querySelectorAll('.nav-label');
  const from = aside.getBoundingClientRect().width;
  root.dataset.sidebar = next;
  if (!isPhone.matches) {
    try { localStorage.setItem(STORAGE_KEY, next); } catch {}
  }
  syncA11y();

  if (reduceMotion.matches || !window.Motion) return;

  const opening = next === 'expanded';
  const to = parseFloat(getComputedStyle(root).getPropertyValue(opening ? '--sidebar-expanded' : '--sidebar-collapsed'));

  const width = Motion.animate(aside, { width: [`${from}px`, `${to}px`] }, spring);
  const text = Motion.animate(
    labels,
    opening ? { opacity: [0, 1], maxWidth: ['0px', '160px'], marginLeft: ['0px', '12px'] } : { opacity: 0, maxWidth: '0px', marginLeft: '0px' },
    opening ? { ...spring, delay: 0.1 } : { duration: 0.15 },
  );
  running = [width, text];

  // When done, hand control back to the CSS so the state stays the source of truth.
  Promise.all([width.finished, text.finished]).then(() => {
    aside.style.width = '';
    labels.forEach((l) => { l.style.opacity = ''; l.style.maxWidth = ''; l.style.marginLeft = ''; });
  }).catch(() => {});
}

render();
syncA11y();

// ---------- Phone navigation ----------
// Below 768px the rail is hidden. The five main pages move to a bottom bar;
// search and the three extra pages live in the More sheet.
const PRIMARY_PATHS = ['index.html', 'standings.html', 'teams.html', 'players.html', 'matches.html'];
const primaryItems = NAV.filter((i) => i.title && PRIMARY_PATHS.includes(i.href));
const moreItems = NAV.filter((i) => i.title && !PRIMARY_PATHS.includes(i.href));

function buildPhoneNav() {
  const here = currentPath();
  const moreActive = moreItems.some((i) => i.href === here);

  const nav = document.createElement('nav');
  nav.id = 'bottom-nav';
  nav.setAttribute('aria-label', 'Phone navigation');
  nav.innerHTML = `<div class="bottom-nav-bar">
    ${primaryItems.map((item) => `
      <a href="${item.href}" class="bottom-nav-item" ${item.href === here ? 'aria-current="page"' : ''} aria-label="${item.title}">
        <i data-lucide="${item.icon}" aria-hidden="true"></i><span>${item.title}</span>
      </a>`).join('')}
    <button type="button" id="bottom-more" class="bottom-nav-item" ${moreActive ? 'data-active="true"' : ''}
            aria-expanded="false" aria-controls="more-sheet" aria-haspopup="dialog">
      <i data-lucide="ellipsis" aria-hidden="true"></i><span>More</span>
    </button>
  </div>`;

  const sheet = document.createElement('div');
  sheet.id = 'more-sheet';
  sheet.hidden = true;
  sheet.innerHTML = `
    <div class="more-backdrop" data-more-close></div>
    <div class="more-panel" role="dialog" aria-modal="true" aria-label="More pages">
      <div class="more-grabber" aria-hidden="true"></div>
      <div class="more-head">
        <p class="text-xs font-semibold text-muted">More</p>
        <button type="button" class="more-close" data-more-close aria-label="Close"><i data-lucide="x" aria-hidden="true"></i></button>
      </div>
      <nav class="more-list" aria-label="More pages">
        <button type="button" id="more-search" class="more-row">
          <i data-lucide="search" aria-hidden="true"></i><span>Search</span>
        </button>
        ${moreItems.map((item) => `
          <a href="${item.href}" class="more-row" ${item.href === here ? 'aria-current="page"' : ''}>
            <i data-lucide="${item.icon}" aria-hidden="true"></i><span>${item.title}</span>
          </a>`).join('')}
      </nav>
    </div>`;

  document.body.append(nav, sheet);
  lucide.createIcons({ icons: lucide.icons, root: nav });
  lucide.createIcons({ icons: lucide.icons, root: sheet });

  const moreBtn = nav.querySelector('#bottom-more');
  const searchRow = sheet.querySelector('#more-search');
  const desktop = matchMedia('(min-width: 768px)');
  let sheetOpen = false;
  let hideTimer = 0;

  function setSheet(open, { restoreFocus = true } = {}) {
    if (open === sheetOpen) return;
    sheetOpen = open;
    clearTimeout(hideTimer);
    moreBtn.setAttribute('aria-expanded', String(open));

    if (open) {
      sheet.hidden = false;
      root.classList.add('more-open');
      requestAnimationFrame(() => sheet.classList.add('is-open'));
      sheet.querySelector('.more-close').focus();
    } else {
      sheet.classList.remove('is-open');
      root.classList.remove('more-open');
      if (restoreFocus) moreBtn.focus();
      hideTimer = setTimeout(() => { if (!sheetOpen) sheet.hidden = true; }, reduceMotion.matches ? 0 : 300);
    }
  }

  moreBtn.addEventListener('click', () => setSheet(!sheetOpen));
  sheet.addEventListener('click', (e) => {
    if (e.target.closest('[data-more-close]')) setSheet(false);
  });
  searchRow.addEventListener('click', () => {
    setSheet(false, { restoreFocus: false });
    window.Search?.open(moreBtn);
  });
  sheet.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); setSheet(false); return; }
    if (e.key !== 'Tab') return;
    const focusable = [...sheet.querySelectorAll('a[href], button')].filter((el) => el.offsetParent !== null);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  desktop.addEventListener('change', (e) => { if (e.matches) setSheet(false); });
}

buildPhoneNav();

aside.querySelector('.sidebar-toggle').addEventListener('click', () => {
  setState(isExpanded() ? 'collapsed' : 'expanded');
});
})();
