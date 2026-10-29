// Empty state, rebuilt from 21st.dev "Empty State with Marquee" (shadcnui-blocks).
// Faded placeholder rows scroll slowly behind a short message and optional buttons.
//
// Markup:
//   <div data-empty
//        data-title="No matches yet"
//        data-description="Liverpool haven't played at home this season."
//        data-icon="shield"                       lucide icon on each scrolling row (default: shield)
//        data-action-label="View fixtures" data-action-href="/matches.html"
//        data-secondary-label="Change season" data-secondary-href="#"></div>
//
// Or from code: EmptyState.render(el, { title, description, icon, action: {label, href}, secondary: {label, href} })

(() => {
  const ROWS = 5; // distinct rows in one loop; the loop is doubled for a seamless repeat

  const escape = (s = '') => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function row(icon, i) {
    const widths = [72, 58, 66, 50, 62];
    return `
      <div class="empty-row flex items-center gap-3 rounded-2xl border border-line px-4 py-3">
        <i data-lucide="${icon}" class="size-5 shrink-0 text-muted/60" aria-hidden="true"></i>
        <div class="skeleton-bar h-4 rounded-lg" style="width:${widths[i % widths.length]}%"></div>
        <div class="skeleton-bar ms-auto size-6 shrink-0 rounded-full"></div>
      </div>`;
  }

  function button(cfg, primary) {
    if (!cfg?.label) return '';
    const cls = primary
      ? 'bg-accent text-on-color hover:brightness-110'
      : 'border border-line text-ink hover:bg-white/5';
    const tag = cfg.href ? 'a' : 'button';
    const attrs = cfg.href ? `href="${escape(cfg.href)}"` : 'type="button"';
    return `<${tag} ${attrs} class="empty-btn inline-flex h-10 items-center rounded-full px-5 text-sm font-semibold transition ${cls}">${escape(cfg.label)}</${tag}>`;
  }

  function render(el, opts) {
    const icon = opts.icon || 'shield';
    const loop = Array.from({ length: ROWS * 2 }, (_, i) => row(icon, i)).join('');
    el.innerHTML = `
      <div class="mx-auto flex max-w-sm flex-col items-center px-2 py-8 text-center">
        <div class="empty-marquee mb-6 h-56 w-full max-w-xs overflow-hidden" aria-hidden="true">
          <div class="empty-track" style="--rows:${ROWS}">${loop}</div>
        </div>
        <h3 class="font-display text-3xl font-bold leading-tight text-ink">${escape(opts.title)}</h3>
        ${opts.description ? `<p class="mt-2 text-sm leading-relaxed text-muted">${escape(opts.description)}</p>` : ''}
        ${opts.action?.label || opts.secondary?.label ? `
          <div class="mt-6 flex flex-wrap justify-center gap-2">
            ${button(opts.action, true)}${button(opts.secondary, false)}
          </div>` : ''}
      </div>`;
    if (window.lucide) lucide.createIcons({ icons: lucide.icons, root: el });
  }

  function fromData(el) {
    const d = el.dataset;
    render(el, {
      title: d.title,
      description: d.description,
      icon: d.icon,
      action: d.actionLabel ? { label: d.actionLabel, href: d.actionHref } : null,
      secondary: d.secondaryLabel ? { label: d.secondaryLabel, href: d.secondaryHref } : null,
    });
  }

  document.querySelectorAll('[data-empty]').forEach(fromData);
  window.EmptyState = { render };
})();
