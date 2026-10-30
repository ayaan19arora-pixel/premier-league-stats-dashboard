// Collapsible sidebar, rebuilt from 21st.dev "expandable tabs" as a vertical menu.
// Two states: icons only ("collapsed") and icons with labels ("expanded").
// The labels slide in with a spring, like the original component.

(() => {
const NAV = [
  { title: 'Home', href: '/', icon: 'house' },
  { title: 'Standings', href: '/standings.html', icon: 'list-ordered' },
  { type: 'separator' },
  { title: 'Teams', href: '/teams.html', icon: 'shield' },
  { title: 'Players', href: '/players.html', icon: 'user-round' },
  { title: 'Matches', href: '/matches.html', icon: 'calendar-days' },
  { type: 'separator' },
  { title: 'Head-to-head', href: '/head-to-head.html', icon: 'swords' },
  { title: 'Scorers and stats', href: '/stats.html', icon: 'chart-column' },
  { title: 'Season comparison', href: '/seasons.html', icon: 'git-compare-arrows' },
];

const STORAGE_KEY = 'sidebar';
const root = document.documentElement;
const aside = document.getElementById('sidebar');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const isPhone = matchMedia('(max-width: 767px)');

// Same spring as the original component: no bounce, 0.6s response.
const spring = { type: 'spring', bounce: 0, duration: 0.6 };

function currentPath() {
  const p = location.pathname;
  return p === '/index.html' ? '/' : p;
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

aside.querySelector('.sidebar-toggle').addEventListener('click', () => {
  setState(isExpanded() ? 'collapsed' : 'expanded');
});

// On phones the open sidebar floats over the page, so a tap outside closes it
// (same as the original component's click-outside behaviour).
document.addEventListener('pointerdown', (e) => {
  if (isPhone.matches && isExpanded() && !aside.contains(e.target)) setState('collapsed');
});
})();
