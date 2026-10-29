// Animated tooltip, rebuilt from 21st.dev "Animated Tooltip" (dev.shejanmahamud).
// One shared tooltip element serves the whole page. Add attributes to any element:
//
//   data-tooltip="Expected goals"              text (required)
//   data-tooltip-description="How many goals…"  optional second line (the "rich" style)
//   data-tooltip-shortcut="S"                   optional key hint
//   data-tooltip-placement="top"                top | bottom | left | right, plus -start / -end
//   data-tooltip-animation="spring"             spring (default) | fade | scale | slide
//   data-tooltip-delay="200"                    ms before showing (default 150)
//   data-tooltip-arrow="false"                  hide the arrow
//
// Shows on mouse hover and keyboard focus, hides on leave, blur, Escape or scroll.

(() => {
  const OFFSET = 8;
  const EDGE = 8;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

  const tip = document.createElement('div');
  tip.id = 'tooltip';
  tip.setAttribute('role', 'tooltip');
  tip.className = 'tooltip';
  tip.hidden = true;
  tip.innerHTML = '<div class="tooltip-body"></div><span class="tooltip-arrow" aria-hidden="true"></span>';
  document.body.append(tip);
  const body = tip.firstElementChild;
  const arrow = tip.lastElementChild;

  let trigger = null;
  let showTimer = null;
  let anim = null;

  const escape = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function fill(el) {
    const text = el.dataset.tooltip;
    const desc = el.dataset.tooltipDescription;
    const key = el.dataset.tooltipShortcut;
    tip.classList.toggle('is-rich', Boolean(desc));
    body.innerHTML = desc
      ? `<p class="tooltip-title">${escape(text)}</p><p class="tooltip-desc">${escape(desc)}</p>`
      : `<span>${escape(text)}</span>${key ? `<kbd>${escape(key)}</kbd>` : ''}`;
    arrow.hidden = el.dataset.tooltipArrow === 'false';
  }

  // Same placement maths as the original, plus the arrow follows the trigger
  // even when the tooltip is nudged to stay on screen.
  function place(el) {
    const placement = el.dataset.tooltipPlacement || 'top';
    let [side, align] = placement.split('-');
    const t = el.getBoundingClientRect();
    const r = tip.getBoundingClientRect();

    // Flip to the opposite side when there isn't room on the chosen one.
    const room = {
      top: t.top - OFFSET - EDGE,
      bottom: innerHeight - t.bottom - OFFSET - EDGE,
      left: t.left - OFFSET - EDGE,
      right: innerWidth - t.right - OFFSET - EDGE,
    };
    const opposite = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };
    const need = side === 'top' || side === 'bottom' ? r.height : r.width;
    if (room[side] < need && room[opposite[side]] > room[side]) side = opposite[side];
    let x;
    let y;

    if (side === 'top' || side === 'bottom') {
      y = side === 'top' ? t.top - r.height - OFFSET : t.bottom + OFFSET;
      x = align === 'start' ? t.left : align === 'end' ? t.right - r.width : t.left + t.width / 2 - r.width / 2;
    } else {
      x = side === 'left' ? t.left - r.width - OFFSET : t.right + OFFSET;
      y = t.top + t.height / 2 - r.height / 2;
    }

    x = Math.max(EDGE, Math.min(x, innerWidth - r.width - EDGE));
    y = Math.max(EDGE, Math.min(y, innerHeight - r.height - EDGE));
    tip.style.left = `${x}px`;
    tip.style.top = `${y}px`;
    tip.dataset.side = side;

    // Grow out of the side that faces the trigger (apple-design: anchor to the source).
    const origins = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };
    if (side === 'top' || side === 'bottom') {
      const ax = Math.max(12, Math.min(t.left + t.width / 2 - x, r.width - 12));
      arrow.style.left = `${ax}px`;
      arrow.style.top = '';
      tip.style.transformOrigin = `${ax}px ${origins[side]}`;
    } else {
      const ay = Math.max(10, Math.min(t.top + t.height / 2 - y, r.height - 10));
      arrow.style.top = `${ay}px`;
      arrow.style.left = '';
      tip.style.transformOrigin = `${origins[side]} ${ay}px`;
    }
    return side;
  }

  function entrance(kind, side) {
    const shift = { top: [0, 6], bottom: [0, -6], left: [6, 0], right: [-6, 0] }[side];
    switch (kind) {
      case 'fade': return [{ opacity: [0, 1] }, { duration: 0.15 }];
      case 'scale': return [{ opacity: [0, 1], scale: [0.9, 1] }, { duration: 0.15 }];
      case 'slide': return [{ opacity: [0, 1], x: [shift[0], 0], y: [shift[1], 0] }, { duration: 0.18 }];
      // Spring without overshoot: something that simply appears shouldn't bounce (apple-design).
      default: return [{ opacity: [0, 1], scale: [0.92, 1], x: [shift[0], 0], y: [shift[1], 0] }, { type: 'spring', bounce: 0, duration: 0.3 }];
    }
  }

  function show(el) {
    clearTimeout(showTimer);
    trigger = el;
    fill(el);
    tip.hidden = false;
    const side = place(el);
    if (el.dataset.tooltip !== el.textContent.trim()) el.setAttribute('aria-describedby', 'tooltip');

    anim?.stop();
    if (reduceMotion.matches || !window.Motion) {
      tip.style.opacity = '1';
      return;
    }
    const [keyframes, options] = entrance(el.dataset.tooltipAnimation, side);
    anim = Motion.animate(tip, keyframes, options);
  }

  function hide() {
    clearTimeout(showTimer);
    if (!trigger) return;
    trigger.removeAttribute('aria-describedby');
    trigger = null;
    anim?.stop();
    if (reduceMotion.matches || !window.Motion) {
      tip.hidden = true;
      return;
    }
    const closing = Motion.animate(tip, { opacity: 0 }, { duration: 0.1 });
    anim = closing;
    closing.finished.then(() => { if (!trigger) tip.hidden = true; }).catch(() => {});
  }

  function schedule(el) {
    if (el === trigger) return;
    clearTimeout(showTimer);
    const delay = Number(el.dataset.tooltipDelay ?? 150);
    // Moving straight from one tooltip to the next feels instant, like native toolbars.
    if (trigger || delay === 0) show(el);
    else showTimer = setTimeout(() => show(el), delay);
  }

  const target = (e) => e.target.closest?.('[data-tooltip]');

  document.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch') return;
    const el = target(e);
    if (el) schedule(el);
  });
  document.addEventListener('pointerout', (e) => {
    const el = target(e);
    if (el && !el.contains(e.relatedTarget)) hide();
  });
  document.addEventListener('focusin', (e) => {
    const el = target(e);
    if (el && el.matches(':focus-visible')) schedule(el);
  });
  document.addEventListener('focusout', (e) => { if (target(e)) hide(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
  document.addEventListener('pointerdown', hide);
  addEventListener('scroll', hide, true);
  addEventListener('resize', hide);

  window.Tooltip = { hide };
})();
