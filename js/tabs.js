// Sub-page tabs. Combines two 21st.dev components:
//   "Animated Tabs" (educalvolpz): underline tabs with a sliding indicator and arrow-key navigation.
//   "Animated Tabs" (kuratlielia): arrows and faded edges when tabs don't fit, and panels that
//   slide in from the side while the box smoothly changes height.
//
// Markup (the tab bar is built from the panels):
//   <div data-tabs data-label="Team sections" data-param="tab">
//     <section data-tab="overview" data-tab-label="Overview" data-tab-icon="layout-grid">…</section>
//     <section data-tab="squad" data-tab-label="Squad">…</section>
//   </div>
// Optional: data-value="squad" picks the first tab; data-param="tab" keeps the tab in the URL (?tab=squad).
// Listen with el.addEventListener('tabchange', (e) => e.detail.id). Also Tabs.set(el, id), Tabs.get(el).

(() => {
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const slide = { type: 'spring', bounce: 0, duration: 0.3 };   // indicator
const morph = { type: 'spring', bounce: 0, duration: 0.4 };   // panel height and slide-in
let uid = 0;

const chevron = (d) => `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;

function init(host) {
  if (host._tabs) return host._tabs;
  const id = `tabs-${++uid}`;
  const panels = [...host.querySelectorAll(':scope > [data-tab]')];
  if (!panels.length) return null;
  panels.forEach((p) => { p.id ||= `${id}-panel-${p.dataset.tab}`; });

  host.classList.add('tabs');
  host.innerHTML = '';
  host.insertAdjacentHTML('afterbegin', `
    <div class="tabs-shell">
      <button type="button" class="tabs-scroll tabs-scroll-left" aria-label="Scroll tabs left" tabindex="-1">${chevron('m15 18-6-6 6-6')}</button>
      <div class="tabs-viewport">
        <div class="tabs-list" role="tablist" aria-label="${host.dataset.label || 'Sections'}">
          ${panels.map((p) => `
            <button type="button" role="tab" class="tabs-tab" id="${id}-tab-${p.dataset.tab}"
                    data-tab-id="${p.dataset.tab}" aria-controls="${p.id}">
              ${p.dataset.tabIcon ? `<i data-lucide="${p.dataset.tabIcon}" class="size-4" aria-hidden="true"></i>` : ''}
              <span>${p.dataset.tabLabel || p.dataset.tab}</span>
            </button>`).join('')}
          <span class="tabs-indicator" aria-hidden="true"></span>
        </div>
      </div>
      <button type="button" class="tabs-scroll tabs-scroll-right" aria-label="Scroll tabs right" tabindex="-1">${chevron('m9 18 6-6-6-6')}</button>
    </div>
    <div class="tabs-panels"></div>`);

  const shell = host.querySelector('.tabs-shell');
  const viewport = host.querySelector('.tabs-viewport');
  const list = host.querySelector('.tabs-list');
  const indicator = host.querySelector('.tabs-indicator');
  const box = host.querySelector('.tabs-panels');
  const tabs = [...list.querySelectorAll('[role=tab]')];

  panels.forEach((p) => {
    p.setAttribute('role', 'tabpanel');
    p.setAttribute('aria-labelledby', `${id}-tab-${p.dataset.tab}`);
    p.tabIndex = 0;
    p.classList.add('tabs-panel');
    box.append(p);
  });
  if (window.lucide) lucide.createIcons({ icons: lucide.icons, root: list });

  const ids = panels.map((p) => p.dataset.tab);
  const param = host.dataset.param;
  const fromUrl = param && new URLSearchParams(location.search).get(param);
  let active = ids.includes(fromUrl) ? fromUrl : ids.includes(host.dataset.value) ? host.dataset.value : ids[0];
  let running = [];

  // ---------- Indicator ----------
  function moveIndicator(instant) {
    const tab = tabs[ids.indexOf(active)];
    const x = tab.offsetLeft;
    const width = tab.offsetWidth;
    indicator._anim?.stop();
    if (instant || reduceMotion.matches || !window.Motion) {
      indicator.style.transform = `translateX(${x}px)`;
      indicator.style.width = `${width}px`;
    } else {
      indicator._anim = Motion.animate(indicator, { x, width: `${width}px` }, slide);
    }
  }

  // ---------- Overflow arrows and faded edges ----------
  function updateEdges() {
    const max = viewport.scrollWidth - viewport.clientWidth;
    shell.dataset.overflow = String(max > 1);
    shell.dataset.left = String(viewport.scrollLeft > 1);
    shell.dataset.right = String(viewport.scrollLeft < max - 1);
  }

  function reveal(tab) {
    const frame = viewport.getBoundingClientRect();
    const item = tab.getBoundingClientRect();
    const pad = shell.dataset.overflow === 'true' ? 36 : 0; // keep it clear of the arrows
    const delta = item.left < frame.left + pad ? item.left - frame.left - pad
      : item.right > frame.right - pad ? item.right - frame.right + pad : 0;
    if (delta) viewport.scrollBy({ left: delta, behavior: reduceMotion.matches ? 'instant' : 'smooth' });
  }

  host.querySelector('.tabs-scroll-left').addEventListener('click', () =>
    viewport.scrollBy({ left: -viewport.clientWidth * 0.75, behavior: 'smooth' }));
  host.querySelector('.tabs-scroll-right').addEventListener('click', () =>
    viewport.scrollBy({ left: viewport.clientWidth * 0.75, behavior: 'smooth' }));
  viewport.addEventListener('scroll', updateEdges, { passive: true });

  // ---------- Switching ----------
  function finish() {
    running.forEach((a) => a.stop?.());
    running = [];
    box.style.height = '';
    box.style.overflow = '';
    panels.forEach((p) => { p.style.opacity = ''; p.style.transform = ''; });
  }

  function syncState() {
    tabs.forEach((t, i) => {
      const on = ids[i] === active;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
    });
    panels.forEach((p) => { p.hidden = p.dataset.tab !== active; });
  }

  function select(next, { focus = false } = {}) {
    if (!ids.includes(next) || next === active) return;
    const previous = active;
    const direction = ids.indexOf(next) > ids.indexOf(previous) ? 1 : -1;
    const from = box.offsetHeight; // live height, so a switch mid-animation carries on smoothly
    finish();

    active = next;
    syncState();
    moveIndicator();
    const tab = tabs[ids.indexOf(next)];
    if (focus) tab.focus();
    reveal(tab);

    if (param) {
      const url = new URL(location.href);
      url.searchParams.set(param, next);
      history.replaceState(null, '', url);
    }

    const panel = panels[ids.indexOf(next)];
    if (window.Motion && !reduceMotion.matches) {
      const to = box.offsetHeight;
      if (Math.abs(to - from) > 1) {
        box.style.overflow = 'clip';
        const h = Motion.animate(box, { height: [`${from}px`, `${to}px`] }, morph);
        h.then?.(() => { box.style.height = ''; box.style.overflow = ''; });
        running.push(h);
      }
      running.push(
        Motion.animate(panel, { opacity: [0, 1] }, { duration: 0.2, ease: [0.25, 0.1, 0.25, 1] }),
        Motion.animate(panel, { x: [direction * 8, 0] }, morph),
      );
    } else if (window.Motion) {
      running.push(Motion.animate(panel, { opacity: [0, 1] }, { duration: 0.15 })); // reduced motion: a short fade
    }

    host.dispatchEvent(new CustomEvent('tabchange', { detail: { id: next, previous }, bubbles: true }));
  }

  list.addEventListener('click', (e) => {
    const tab = e.target.closest('[role=tab]');
    if (tab) select(tab.dataset.tabId);
  });

  list.addEventListener('keydown', (e) => {
    const i = ids.indexOf(active);
    let n = null;
    if (e.key === 'ArrowRight') n = (i + 1) % ids.length;
    else if (e.key === 'ArrowLeft') n = (i - 1 + ids.length) % ids.length;
    else if (e.key === 'Home') n = 0;
    else if (e.key === 'End') n = ids.length - 1;
    if (n === null) return;
    e.preventDefault();
    select(ids[n], { focus: true });
  });

  // Keep the indicator and arrows right when sizes change (fonts loading, window resizing).
  new ResizeObserver(() => { moveIndicator(true); updateEdges(); }).observe(viewport);

  syncState();
  moveIndicator(true);
  updateEdges();
  requestAnimationFrame(() => reveal(tabs[ids.indexOf(active)]));

  host._tabs = { get: () => active, set: (next) => select(next) };
  return host._tabs;
}

window.Tabs = {
  init,
  get: (el) => el._tabs?.get(),
  set: (el, id) => el._tabs?.set(id),
};

document.querySelectorAll('[data-tabs]').forEach(init);
})();
