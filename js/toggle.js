// On/off switch with a label, rebuilt from 21st.dev "Switch" (halaska-studio, Spring switch demo).
// The knob stretches while pressed, towards the side it will move to, then springs across.
//
// Markup:  <div data-toggle data-label="Split home and away" data-description="…" data-checked></div>
//          (data-checked starts it on; data-disabled turns it off; both optional)
// Listen:  el.addEventListener('togglechange', (e) => e.detail.checked)
// Or:      const t = Toggle.create(el, { label, description, checked, disabled, onChange })
//          t.checked, t.set(true), t.setDisabled(true)

(() => {
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const spring = { type: 'spring', bounce: 0, duration: 0.35 };
const TRACK = 44, PAD = 2, KNOB = 20, STRETCH = 24;
let uid = 0;

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function create(host, { label = '', description = '', checked = false, disabled = false, onChange } = {}) {
  if (host._toggle) return host._toggle;
  const id = `toggle-${++uid}`;
  host.innerHTML = `
    <label class="toggle">
      <button type="button" role="switch" class="toggle-track" id="${id}"
              ${label ? '' : 'aria-label="Toggle"'} ${description ? `aria-describedby="${id}-d"` : ''}>
        <span class="toggle-knob" aria-hidden="true"></span>
      </button>
      ${label || description ? `<span class="toggle-text">
        ${label ? `<span class="toggle-label">${esc(label)}</span>` : ''}
        ${description ? `<span class="toggle-description" id="${id}-d">${esc(description)}</span>` : ''}
      </span>` : ''}
    </label>`;

  const wrap = host.querySelector('.toggle');
  const btn = host.querySelector('.toggle-track');
  const knob = host.querySelector('.toggle-knob');
  let on = !!checked;
  let pressed = false;

  function place(instant) {
    const width = pressed ? STRETCH : KNOB;
    const x = on ? TRACK - PAD * 2 - width : 0;
    btn.setAttribute('aria-checked', String(on));
    knob._anim?.stop();
    if (instant || reduceMotion.matches || !window.Motion) {
      knob.style.transform = `translateX(${x}px)`;
      knob.style.width = `${width}px`;
    } else {
      knob._anim = Motion.animate(knob, { x, width: `${width}px` }, spring);
    }
  }

  function set(next, { silent = false } = {}) {
    next = !!next;
    if (next === on) return;
    on = next;
    place();
    if (silent) return;
    onChange?.(on);
    host.dispatchEvent(new CustomEvent('togglechange', { detail: { checked: on }, bubbles: true }));
  }

  function setDisabled(value) {
    btn.disabled = !!value;
    wrap.classList.toggle('is-disabled', !!value);
  }

  // Feedback starts on press, the change happens on release (click).
  const press = (v) => { if (pressed !== v && !btn.disabled) { pressed = v; place(); } };
  btn.addEventListener('pointerdown', () => press(true));
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((e) => btn.addEventListener(e, () => press(false)));
  btn.addEventListener('click', () => { pressed = false; set(!on); });

  setDisabled(disabled);
  place(true);

  host._toggle = { get checked() { return on; }, set: (v) => set(v, { silent: true }), setDisabled };
  return host._toggle;
}

window.Toggle = { create };

document.querySelectorAll('[data-toggle]').forEach((el) => create(el, {
  label: el.dataset.label,
  description: el.dataset.description,
  checked: el.hasAttribute('data-checked'),
  disabled: el.hasAttribute('data-disabled'),
}));
})();
