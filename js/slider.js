// Slider, rebuilt from 21st.dev "Slider" by micka_design (Steps demo): a pill track whose fill
// follows a springy thumb, step dots that swell while hovered, a thumb that grows under the
// pointer, and a hover preview (a bubble with the value you'd land on, plus a faint fill to it).
// Single value only (the original's two-thumb range mode isn't needed here).
//
//   const s = Slider.create(el, {
//     label: 'Matchday',                      // accessible name, shown above the track
//     min: 1, max: 38, step: 1, value: 8,
//     showSteps: true,                        // a dot for every step
//     format: (v) => `Matchday ${v}`,         // the value text and the hover bubble
//     onChange: (v) => {},                    // while dragging, on click and on keys
//   });
//   s.set(12)                  // springs to a new value (no onChange)
//   s.setBounds({ min, max })  // e.g. a new season with fewer matchdays
//   s.value
// Keys: ← → ↑ ↓ one step, Page Up / Page Down five steps, Home / End to the ends.

(() => {
  const THUMB = 18;          // thumb size while hovered or held
  const THUMB_REST = 14;
  const TRACK = 6;
  const TRACK_HOVER = 8;
  const DOT = 4;
  const SPRING = { type: 'spring', duration: 0.16, bounce: 0.15 }; // "moderate" in the original
  const FAST = { type: 'spring', duration: 0.08, bounce: 0 };
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const canAnimate = () => window.Motion && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let uid = 0;

  function create(host, opts = {}) {
    const o = { label: '', min: 0, max: 100, step: 1, value: 0, showSteps: false, format: String, onChange: null, ...opts };
    const id = `slider-${++uid}`;
    let value = clamp(o.value);
    let x = 0;              // thumb position in px (left edge)
    let anim = null;
    let dragging = false;

    host.classList.add('slider');
    host.innerHTML = `
      <div class="slider-head">
        <span class="slider-label" id="${id}-label">${esc(o.label)}</span>
        <span class="slider-value tabular-nums" aria-hidden="true"></span>
      </div>
      <div class="slider-area">
        <div class="slider-bubble" aria-hidden="true"><span></span></div>
        <div class="slider-track-box">
          <div class="slider-track">
            <div class="slider-preview"></div>
            <div class="slider-fill"></div>
          </div>
          <div class="slider-dots" aria-hidden="true"></div>
          <div class="slider-thumb" role="slider" tabindex="0" aria-labelledby="${id}-label">
            <span class="slider-knob"></span>
          </div>
        </div>
      </div>`;
    const area = host.querySelector('.slider-area');
    const box = host.querySelector('.slider-track-box');
    const fill = host.querySelector('.slider-fill');
    const preview = host.querySelector('.slider-preview');
    const dots = host.querySelector('.slider-dots');
    const thumb = host.querySelector('.slider-thumb');
    const bubble = host.querySelector('.slider-bubble');
    const valueText = host.querySelector('.slider-value');

    function clamp(v) {
      const snapped = Math.round((v - o.min) / o.step) * o.step + o.min;
      return Math.max(o.min, Math.min(o.max, snapped));
    }
    const usable = () => Math.max(0, box.clientWidth - THUMB);
    const toPx = (v) => (o.max === o.min ? 0 : ((v - o.min) / (o.max - o.min)) * usable());
    const toValue = (px) => clamp((px / (usable() || 1)) * (o.max - o.min) + o.min);

    // Draw the thumb and fill at px.
    function paint(px) {
      x = px;
      thumb.style.transform = `translateX(${px}px)`;
      fill.style.width = `${px + THUMB / 2}px`;
      paintDots();
    }
    function moveTo(v, { spring = true } = {}) {
      anim?.stop();
      const to = toPx(v);
      if (!spring || !canAnimate()) return paint(to);
      anim = Motion.animate(x, to, { ...SPRING, onUpdate: paint });
    }

    function buildDots() {
      const n = o.showSteps ? Math.round((o.max - o.min) / o.step) + 1 : 0;
      dots.innerHTML = Array.from({ length: n }, (_, i) => {
        const p = n > 1 ? i / (n - 1) : 0;
        return `<span class="slider-dot" style="left:calc(${THUMB / 2}px + ${p} * (100% - ${THUMB}px))" data-v="${o.min + i * o.step}"></span>`;
      }).join('');
    }
    function paintDots() {
      dots.querySelectorAll('.slider-dot').forEach((d) => d.classList.toggle('is-filled', Number(d.dataset.v) <= value));
    }

    function sync() {
      valueText.textContent = o.format(value);
      thumb.setAttribute('aria-valuemin', o.min);
      thumb.setAttribute('aria-valuemax', o.max);
      thumb.setAttribute('aria-valuenow', value);
      thumb.setAttribute('aria-valuetext', o.format(value));
      paintDots();
    }

    function commit(v) {
      v = clamp(v);
      if (v === value) return;
      value = v;
      sync();
      o.onChange?.(value);
    }

    // ---------- Pointer: press anywhere on the track to jump, then drag ----------
    const localX = (e) => {
      const r = box.getBoundingClientRect();
      return Math.max(0, Math.min(r.width - THUMB, e.clientX - r.left - THUMB / 2));
    };
    area.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      dragging = true;
      host.classList.add('is-pressed');
      hidePreview();
      area.setPointerCapture(e.pointerId);
      const v = toValue(localX(e));
      commit(v);
      moveTo(v);
      thumb.focus({ preventScroll: true });
    });
    area.addEventListener('pointermove', (e) => {
      if (dragging) {
        // Follow the pointer, snapped to steps (the original snaps while dragging too).
        const v = toValue(localX(e));
        anim?.stop();
        paint(toPx(v));
        commit(v);
        return;
      }
      if (e.pointerType !== 'touch') showPreview(e);
    });
    const end = () => {
      if (!dragging) return;
      dragging = false;
      host.classList.remove('is-pressed');
      moveTo(value);
    };
    area.addEventListener('pointerup', end);
    area.addEventListener('pointercancel', end);
    area.addEventListener('pointerleave', () => { if (!dragging) hidePreview(); });

    // ---------- Hover preview: bubble with the value you'd land on, faint fill up to it ----------
    function showPreview(e) {
      const v = toValue(localX(e));
      const px = toPx(v) + THUMB / 2;
      const cur = x + THUMB / 2;
      bubble.firstElementChild.textContent = o.format(v);
      bubble.style.left = `${px}px`;
      host.classList.add('is-previewing');
      host.classList.toggle('is-near-thumb', Math.abs(px - cur) < THUMB);
      preview.style.left = `${Math.min(px, cur)}px`;
      preview.style.width = `${Math.abs(px - cur)}px`;
      preview.classList.toggle('is-inside', px < cur);
    }
    function hidePreview() { host.classList.remove('is-previewing', 'is-near-thumb'); }

    // ---------- Keyboard ----------
    thumb.addEventListener('keydown', (e) => {
      const big = Math.max(o.step, Math.round((o.max - o.min) / 8) || o.step) ;
      const next = {
        ArrowRight: value + o.step, ArrowUp: value + o.step,
        ArrowLeft: value - o.step, ArrowDown: value - o.step,
        PageUp: value + Math.min(big, 5 * o.step), PageDown: value - Math.min(big, 5 * o.step),
        Home: o.min, End: o.max,
      }[e.key];
      if (next === undefined) return;
      e.preventDefault();
      commit(next);
      moveTo(value);
    });

    // Keep the thumb in place when the card changes width.
    new ResizeObserver(() => { if (!dragging) { anim?.stop(); paint(toPx(value)); } }).observe(box);

    buildDots();
    sync();
    paint(toPx(value));

    return {
      get value() { return value; },
      set(v) { value = clamp(v); sync(); moveTo(value); },
      setBounds({ min = o.min, max = o.max, value: v = value } = {}) {
        o.min = min; o.max = max;
        value = clamp(v);
        buildDots();
        sync();
        moveTo(value);
      },
    };
  }

  window.Slider = { create };
})();
