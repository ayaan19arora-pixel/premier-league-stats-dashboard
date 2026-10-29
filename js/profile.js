// Big team and player headers, rebuilt from 21st.dev "Portfolio Hero" (waleedkibhen):
// a giant name whose letters blur in once, a big cut-out photo (or crest), and key numbers that count up.
// Reworked as an editorial layout: name and numbers left, the photo standing on the card's bottom edge
// on the right (so the photo's flat bottom cut is hidden), the club crest as a faint watermark behind.
//
// Profile.render(el, {
//   lines: ['Erling', 'Haaland'],            // the giant name, one or two lines (auto-fits the width)
//   name: 'Erling Haaland',                  // full name for screen readers and initials
//   photos: [photoUrl, photoUrlFallback],    // player: cut-out photo (a 500px version is tried first)
//   crest: 'https://…png',                   // team: crest instead of a photo
//   meta: '<html>',                          // pills/links shown top left (e.g. Badge.pill, crest + club)
//   watermark: crestUrl,                     // optional: club crest shown huge and faint behind
//   stats: [{ label: 'Goals', value: 9, decimals: 0 }, …],   // up to 4, count up on change
// })
// Call it again with new data on season change: the name only re-animates if it changed.
// Put it in an element with class "card profile" (it sets that up itself).

(() => {
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Premier League photos come as 110x140; most also exist at 500x500, which stays sharp at header size.
const big = (url) => (url && url.includes('/110x140/') ? url.replace('/110x140/', '/500x500/') : null);

function nextPhoto(img) {
  const rest = (img.dataset.fallbacks || '').split('|').filter(Boolean);
  if (rest.length) {
    img.dataset.fallbacks = rest.slice(1).join('|');
    img.src = rest[0];
  } else {
    img.closest('.profile-figure').classList.add('is-initials');
    img.remove();
  }
}

// Shrink each line so the longest fits the card (keeps "Junqueira de Jesus" on one line).
function fit(el) {
  const name = el.querySelector('.profile-name');
  if (!name) return;
  name.style.fontSize = '';
  const max = parseFloat(getComputedStyle(name).fontSize);
  const room = name.clientWidth;
  const widest = Math.max(...[...name.querySelectorAll('.profile-line')].map((l) => l.scrollWidth));
  if (widest > room) name.style.fontSize = `${Math.floor(max * (room / widest))}px`;
}

function animateIn(el) {
  if (reduceMotion.matches || !window.Motion) return;
  const letters = el.querySelectorAll('.profile-letter');
  Motion.animate(letters, { opacity: [0, 1], y: [-20, 0], filter: ['blur(10px)', 'blur(0px)'] },
    { duration: 0.5, ease: 'easeOut', delay: Motion.stagger(0.04) });
  const fig = el.querySelector('.profile-figure');
  if (fig) Motion.animate(fig, { opacity: [0, 1], y: [48, 0] }, { type: 'spring', bounce: 0, duration: 0.8, delay: 0.1 }); // rises out of the bottom edge
}

function render(el, { lines = [], name = '', photos = [], crest = '', watermark = '', meta = '', stats = [] } = {}) {
  el.classList.add('profile');
  const key = lines.join('|') + (crest || photos[0] || '');
  const fresh = el.dataset.profileKey !== key;

  if (fresh) {
    el.dataset.profileKey = key;
    const list = [big(photos[0]), ...photos].filter(Boolean);
    const initials = (name || lines.join(' ')).split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
    const figure = crest
      ? `<div class="profile-figure profile-figure-crest"><img src="${esc(crest)}" alt=""></div>`
      : `<div class="profile-figure" data-initials="${esc(initials)}">
           ${list.length ? `<img src="${esc(list[0])}" data-fallbacks="${esc(list.slice(1).join('|'))}" alt="" onerror="Profile._next(this)">` : ''}
         </div>`;

    el.innerHTML = `
      ${watermark || crest ? `<img class="profile-watermark" src="${esc(watermark || crest)}" alt="" aria-hidden="true">` : ''}
      <div class="profile-meta">${meta}</div>
      <h2 class="profile-name ${lines.length > 1 ? 'has-two' : ''}" aria-label="${esc(name || lines.join(' '))}">
        ${lines.map((line) => `<span class="profile-line" aria-hidden="true">${[...line].map((ch) =>
          `<span class="profile-letter">${ch === ' ' ? '&nbsp;' : esc(ch)}</span>`).join('')}</span>`).join('')}
      </h2>
      <dl class="profile-stats"></dl>
      ${figure}`;
    if (!crest && !list.length) el.querySelector('.profile-figure').classList.add('is-initials');
    fit(el);
    animateIn(el);
    if (!el._fitObserver) {
      el._fitObserver = new ResizeObserver(() => fit(el));
      el._fitObserver.observe(el);
    }
    document.fonts?.ready.then(() => fit(el));
  } else {
    el.querySelector('.profile-meta').innerHTML = meta;
  }
  if (window.Badge) Badge.icons(el.querySelector('.profile-meta'));

  // Stats: keep the same boxes so numbers roll from their old values.
  const dl = el.querySelector('.profile-stats');
  if (dl.children.length !== stats.length) {
    dl.innerHTML = stats.map(() => `<div class="profile-stat"><dt></dt><dd><span class="profile-value">0</span></dd></div>`).join('');
  }
  stats.slice(0, 4).forEach((s, i) => {
    const box = dl.children[i];
    box.querySelector('dt').textContent = s.label;
    const value = box.querySelector('.profile-value');
    if (window.CountUp && typeof s.value === 'number') CountUp.to(value, s.value, { decimals: s.decimals || 0 });
    else value.textContent = s.value;
  });
}

window.Profile = { render, _next: nextPhoto };
})();
