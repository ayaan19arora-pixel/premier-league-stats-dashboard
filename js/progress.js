// Progress bars, rebuilt from two 21st.dev components:
//   "Progress" (edwinvakayil): a bar that springs to its value with a label, helper text and a value
//   that counts along, plus a circular ring with a gap between the fill and the track.
//   "Progress Bar" (jatin-yadav05): a segmented bar whose blocks fill one by one and swell near the mouse.
//
// ProgressBar.bar(el, { label, helper, value, max = 100, format, tone, size })      'sm' | 'md' | 'lg'
// ProgressBar.ring(el, { label, value, max = 100, format, tone, size = 120 })        size in px
// ProgressBar.segments(el, { label, value, segments = 5, format, tone })            e.g. difficulty 1–5
// Each returns { set(value, { max, tone, label, helper }) } and animates from where it is now.
// format(value, percent, max) returns the text shown (default: "62%"). Tones: accent (default), silver,
// win, loss, draw, muted. Use win/loss only when the number is truly good or bad.
// Markup works too: <div data-progress="bar|ring|segments" data-value="7" data-max="10" data-label="…"></div>

(() => {
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const fill = { type: 'spring', bounce: 0, duration: 0.9 };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pct = (v, max) => (max > 0 ? Math.min(100, Math.max(0, (v / max) * 100)) : 0);
const defaultFormat = (v, p) => `${Math.round(p)}%`;
const canAnimate = () => window.Motion && !reduceMotion.matches;
let uid = 0;

// Count the shown value along with the fill.
function countText(el, from, to, max, format) {
  el._count?.stop();
  if (!canAnimate()) { el.textContent = format(to, pct(to, max), max); return; }
  el._count = Motion.animate(from, to, { ...fill, onUpdate: (v) => { el.textContent = format(v, pct(v, max), max); } });
}

function header(id, label, helper, showValue) {
  if (!label && !helper && !showValue) return '';
  return `<div class="progress-head">
    <div>${label ? `<span class="progress-label" id="${id}-l">${esc(label)}</span>` : ''}
      ${helper ? `<p class="progress-helper" id="${id}-h">${esc(helper)}</p>` : ''}</div>
    ${showValue ? '<span class="progress-value" aria-hidden="true"></span>' : ''}
  </div>`;
}

function aria(root, value, max, format, label) {
  root.setAttribute('aria-valuenow', String(value));
  root.setAttribute('aria-valuemax', String(max));
  root.setAttribute('aria-valuetext', format(value, pct(value, max), max));
  if (!root.hasAttribute('aria-labelledby') && label) root.setAttribute('aria-label', label);
}

// Update the label/helper text in place (e.g. on season change).
function relabel(el, opts) {
  if (opts.label !== undefined) { const l = el.querySelector('.progress-label'); if (l) l.textContent = opts.label; }
  if (opts.helper !== undefined) { const h = el.querySelector('.progress-helper'); if (h) h.textContent = opts.helper; }
}

// ---------- Bar ----------
function bar(el, { label = '', helper = '', value = 0, max = 100, format = defaultFormat, tone = 'accent', size = 'md', showValue = true } = {}) {
  const id = `progress-${++uid}`;
  el.innerHTML = `<div class="progress" data-tone="${tone}">
    ${header(id, label, helper, showValue)}
    <div class="progress-track is-${size}" role="progressbar" aria-valuemin="0"
         ${label ? `aria-labelledby="${id}-l"` : ''} ${helper ? `aria-describedby="${id}-h"` : ''}>
      <div class="progress-fill"></div>
    </div>
  </div>`;
  const root = el.querySelector('.progress');
  const track = el.querySelector('.progress-track');
  const bar = el.querySelector('.progress-fill');
  const text = el.querySelector('.progress-value');
  let cur = 0;
  let shown = 0;
  let m = max;

  function set(v, opts = {}) {
    if (opts.max !== undefined) m = opts.max;
    if (opts.tone) root.dataset.tone = opts.tone;
    relabel(el, opts);
    const to = Math.max(0, v);
    const target = pct(to, m) / 100;
    // One writer for the fill: we animate a number and set the transform ourselves on every step.
    bar._anim?.stop();
    const paint = (x) => { shown = x; bar.style.transform = `scaleX(${x})`; };
    if (canAnimate()) bar._anim = Motion.animate(shown, target, { ...fill, onUpdate: paint });
    else paint(target);
    if (text) countText(text, cur, to, m, format);
    aria(track, to, m, format, label);
    cur = to;
  }
  bar.style.transform = 'scaleX(0)';
  set(value);
  return { set };
}

// ---------- Ring ----------
const R = 45;
const C = 2 * Math.PI * R;
const GAP = 5; // percent of the circle left empty between the fill and the track, on each side

function ring(el, { label = '', value = 0, max = 100, format = defaultFormat, tone = 'accent', size = 120 } = {}) {
  el.innerHTML = `<div class="progress progress-ring-wrap" data-tone="${tone}">
    <div class="progress-ring" role="progressbar" aria-valuemin="0" style="width:${size}px;height:${size}px">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle class="progress-ring-track" cx="50" cy="50" r="${R}" />
        <circle class="progress-ring-fill" cx="50" cy="50" r="${R}" />
      </svg>
      <span class="progress-ring-value" style="font-size:${Math.round(size * 0.27)}px" aria-hidden="true"></span>
    </div>
    ${label ? `<span class="progress-label">${esc(label)}</span>` : ''}
  </div>`;
  const root = el.querySelector('.progress');
  const box = el.querySelector('.progress-ring');
  const arc = el.querySelector('.progress-ring-fill');
  const rest = el.querySelector('.progress-ring-track');
  const text = el.querySelector('.progress-ring-value');
  let cur = 0;
  let m = max;

  // Draw both arcs for a percent p: the fill from the top clockwise, the track for what's left, with gaps.
  function draw(p) {
    const filled = Math.max(0, p);
    const gap = filled > 0 && filled < 100 ? GAP : 0;
    arc.style.strokeDasharray = `${(filled / 100) * C} ${C}`;
    const left = Math.max(0, 100 - filled - gap * 2);
    rest.style.strokeDasharray = `${(left / 100) * C} ${C}`;
    rest.style.strokeDashoffset = `${-((filled + gap) / 100) * C}`;
  }

  function set(v, opts = {}) {
    if (opts.max !== undefined) m = opts.max;
    if (opts.tone) root.dataset.tone = opts.tone;
    relabel(el, opts);
    const to = Math.max(0, v);
    box._anim?.stop();
    if (canAnimate()) {
      const from = pct(cur, m);
      box._anim = Motion.animate(from, pct(to, m), { ...fill, onUpdate: draw });
    } else draw(pct(to, m));
    countText(text, cur, to, m, format);
    aria(box, to, m, format, label);
    cur = to;
  }
  draw(0);
  set(value);
  return { set };
}

// ---------- Segments ----------
function segments(el, { label = '', value = 0, segments: count = 5, format = (v) => `${Math.round(v)} of ${count}`, tone = 'accent', showValue = true } = {}) {
  const id = `progress-${++uid}`;
  const strip = `<div class="progress-segments" role="progressbar" aria-valuemin="0" ${label ? `aria-labelledby="${id}-l"` : ''}>
      ${Array.from({ length: count }, (_, i) => `<span class="progress-segment" data-i="${i}"></span>`).join('')}
    </div>`;
  // With a label the value sits in the header; without one it sits right beside the blocks.
  el.innerHTML = label
    ? `<div class="progress" data-tone="${tone}">${header(id, label, '', showValue)}${strip}</div>`
    : `<div class="progress progress-inline" data-tone="${tone}">${strip}${showValue ? '<span class="progress-value" aria-hidden="true"></span>' : ''}</div>`;
  const root = el.querySelector('.progress');
  const bar = el.querySelector('.progress-segments');
  const blocks = [...bar.children];
  const text = el.querySelector('.progress-value');
  let cur = 0;

  function set(v, opts = {}) {
    if (opts.tone) root.dataset.tone = opts.tone;
    relabel(el, opts);
    const to = Math.max(0, Math.min(count, v));
    const n = Math.round(to);
    const rising = n >= Math.round(cur);
    blocks.forEach((b, i) => {
      // Blocks switch on one after another (and off in reverse), like the original's staggered fill.
      const order = rising ? i - Math.round(cur) : Math.round(cur) - 1 - i;
      b.style.transitionDelay = canAnimate() ? `${Math.max(0, order) * 45}ms` : '0ms';
      b.classList.toggle('is-on', i < n);
    });
    if (text) countText(text, cur, to, count, format);
    aria(bar, to, count, format, label);
    cur = to;
  }

  // Blocks near the mouse swell a little (falls off over 2 neighbours).
  bar.addEventListener('pointermove', (e) => {
    const hit = e.target.closest('.progress-segment');
    if (!hit) return;
    const h = Number(hit.dataset.i);
    blocks.forEach((b, i) => {
      const d = Math.abs(i - h);
      const s = d === 0 ? 1.35 : d <= 2 ? 1 + 0.18 * Math.cos((d / 2) * (Math.PI / 2)) : 1;
      b.style.transitionDelay = '0ms';
      b.style.transform = `scaleY(${s})`;
    });
  });
  bar.addEventListener('pointerleave', () => blocks.forEach((b) => { b.style.transform = ''; }));

  requestAnimationFrame(() => set(value));
  if (!canAnimate()) set(value);
  return { set };
}

window.ProgressBar = { bar, ring, segments };

document.querySelectorAll('[data-progress]').forEach((el) => {
  const kind = el.dataset.progress || 'bar';
  const make = { bar, ring, segments }[kind] || bar;
  const opts = { label: el.dataset.label, helper: el.dataset.helper, value: Number(el.dataset.value || 0), tone: el.dataset.tone || 'accent' };
  if (el.dataset.max) opts.max = Number(el.dataset.max);
  if (el.dataset.segments) opts.segments = Number(el.dataset.segments);
  make(el, opts);
});
})();
