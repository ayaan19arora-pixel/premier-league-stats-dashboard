// Badges. Everyday pills combine 21st.dev "Pill" (haydenbleasel) and "Status" (diceui);
// the special glowing pill is 21st.dev "Tier Badge" (abushaidislam7), recoloured to our palette.
// Every function returns an HTML string, so it drops into templates and table cells.
//
//   Badge.pill('FWD')                                   plain muted pill
//   Badge.pill('Top scorer', { tone: 'accent', icon: 'trophy' })
//   Badge.pill('Live', { tone: 'win', dot: true, pulse: true })
//   Badge.pill('Approval', { status: 'Passed', statusTone: 'win' })   status section + label
//   Badge.status('Matchday 8 of 38', { tone: 'silver' }) pulsing dot pill for live things
//   Badge.delta(2)  /  Badge.delta(-1)  /  Badge.delta(0)   position change ▲2 ▼1 –
//   Badge.form('W')                                     solid W / D / L square
//   Badge.formRow(['W','L','D','W','W'])                newest first in, shown oldest → newest (newest on the right)
//   Badge.tier('Champions', { tier: 'silver', size: 'md' })   special glowing pill, use rarely
//
// Tones: muted (default), accent, silver, win, loss, draw.

(() => {
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const icon = (name, cls = 'size-3') => `<i data-lucide="${esc(name)}" class="${cls} shrink-0" aria-hidden="true"></i>`;

  // After inserting badges with icons, call Badge.icons(container) so lucide draws them.
  function icons(root = document) {
    if (window.lucide) lucide.createIcons({ icons: lucide.icons, root });
  }

  function dot(tone, pulse) {
    return `<span class="badge-dot badge-tone-${tone} relative flex size-2 shrink-0" aria-hidden="true">
      ${pulse ? '<span class="badge-ping absolute inset-0 rounded-full"></span>' : ''}
      <span class="relative inline-flex size-2 rounded-full"></span>
    </span>`;
  }

  function pill(text, o = {}) {
    const tone = o.tone || 'muted';
    const parts = [];
    if (o.avatar) parts.push(`<img src="${esc(o.avatar)}" alt="" class="-ml-1 size-4 rounded-full object-cover">`);
    if (o.status) {
      parts.push(`<span class="badge-status flex items-center gap-1.5 pr-2 font-semibold">
        ${dot(o.statusTone || 'win', false)}${esc(o.status)}</span>`);
    }
    if (o.dot) parts.push(dot(tone, o.pulse));
    if (o.icon) parts.push(icon(o.icon));
    parts.push(`<span class="leading-none">${esc(text)}</span>`);
    const size = o.size === 'sm' ? 'gap-1.5 px-2 py-0.5 text-[11px]' : 'gap-2 px-3 py-1.5 text-xs';
    return `<span class="badge badge-tone-${tone} inline-flex w-fit shrink-0 items-center whitespace-nowrap rounded-full border font-medium ${size}">${parts.join('')}</span>`;
  }

  function status(text, o = {}) {
    return pill(text, { tone: o.tone || 'win', dot: true, pulse: o.pulse !== false, size: o.size });
  }

  function delta(n, o = {}) {
    const v = Number(n) || 0;
    const tone = v > 0 ? 'win' : v < 0 ? 'loss' : 'muted';
    const glyph = v > 0 ? 'chevron-up' : v < 0 ? 'chevron-down' : 'minus';
    const label = v > 0 ? `Up ${v}` : v < 0 ? `Down ${-v}` : 'No change';
    return `<span class="badge badge-tone-${tone} inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-[11px] font-semibold tabular-nums" aria-label="${o.label || label}">
      ${icon(glyph)}${v === 0 ? '' : Math.abs(v)}</span>`;
  }

  const FORM = { W: ['win', 'Win'], D: ['draw', 'Draw'], L: ['loss', 'Loss'] };

  function form(r) {
    const [tone, word] = FORM[r] || ['muted', r];
    return `<span class="badge-form badge-solid-${tone} inline-grid size-5 place-items-center rounded-md text-[11px] font-bold" title="${word}">${esc(r)}<span class="sr-only"> (${word})</span></span>`;
  }

  // Data lists form newest first; show it oldest → newest so the latest result sits on the right.
  function formRow(list) {
    const shown = [...list].reverse();
    return `<span class="inline-flex gap-1" aria-label="Form, oldest to newest: ${shown.map((r) => FORM[r]?.[1] || r).join(', ')}">${shown.map(form).join('')}</span>`;
  }

  // ---------- Special glowing pill (Tier Badge) ----------
  const TIERS = {
    silver: { border: 'linear-gradient(135deg, #F2F4F7 0%, #C9CED6 50%, #8D94A0 100%)', vignette: '#8D94A0', mask: '#121418', curve: 'radial-gradient(ellipse at bottom, #F2F4F7 0%, #C9CED6 45%, transparent 75%)', highlight: 'radial-gradient(circle, #FFFFFF 0%, #DDE1E7 50%, transparent 80%)', text: '#F5F6F8' },
    accent: { border: 'linear-gradient(135deg, #B9D2F4 0%, #86B1EA 50%, #5F8FD0 100%)', vignette: '#4E7FC4', mask: '#101319', curve: 'radial-gradient(ellipse at bottom, #B9D2F4 0%, #86B1EA 45%, transparent 75%)', highlight: 'radial-gradient(circle, #DCE8FA 0%, #A5C5F0 50%, transparent 80%)', text: '#F1F5FB' },
    win: { border: 'linear-gradient(135deg, #7BE59A 0%, #30D158 50%, #1F9E41 100%)', vignette: '#1F9E41', mask: '#0C1310', curve: 'radial-gradient(ellipse at bottom, #9FF0B6 0%, #30D158 45%, transparent 75%)', highlight: 'radial-gradient(circle, #CFF8DB 0%, #6FE38F 50%, transparent 80%)', text: '#F0FBF3' },
    loss: { border: 'linear-gradient(135deg, #FF8A82 0%, #FF453A 50%, #C2271E 100%)', vignette: '#C2271E', mask: '#160D0D', curve: 'radial-gradient(ellipse at bottom, #FFB0AA 0%, #FF453A 45%, transparent 75%)', highlight: 'radial-gradient(circle, #FFD9D6 0%, #FF7B72 50%, transparent 80%)', text: '#FFF3F2' },
  };
  const TIER_SIZES = {
    sm: { box: 'h-9 px-5', text: 'text-base', curve: 'w-16 h-8', hl: 'w-10 h-4' },
    md: { box: 'h-12 px-6', text: 'text-xl', curve: 'w-20 h-10', hl: 'w-12 h-5' },
    lg: { box: 'h-16 px-8', text: 'text-3xl', curve: 'w-28 h-14', hl: 'w-16 h-7' },
  };

  function tier(label, o = {}) {
    const t = TIERS[o.tier] || TIERS.silver;
    const s = TIER_SIZES[o.size] || TIER_SIZES.md;
    return `<span class="badge-tier relative inline-flex rounded-full p-[1.5px] shadow-md shadow-black/50" style="background:${t.border}">
      <span class="relative flex ${s.box} items-center justify-center overflow-hidden rounded-full bg-[#0a0c10]">
        <span class="pointer-events-none absolute inset-0 rounded-full" style="box-shadow:inset 0 0 16px 4px ${t.vignette}"></span>
        <span class="pointer-events-none absolute inset-2 rounded-full blur-[2px]" style="background:${t.mask}"></span>
        <span class="badge-tier-curve pointer-events-none absolute -bottom-4 left-1/2 ${s.curve} rounded-[100%]" style="background:${t.curve};filter:blur(4px)"></span>
        <span class="badge-tier-hl pointer-events-none absolute -bottom-2 left-1/2 ${s.hl} rounded-[100%]" style="background:${t.highlight};filter:blur(2px)"></span>
        <span class="relative z-10 font-display font-bold tracking-wide ${s.text}" style="color:${t.text};text-shadow:0 1px 2px rgba(0,0,0,0.5)">${esc(label)}</span>
      </span>
    </span>`;
  }

  window.Badge = { pill, status, delta, form, formRow, tier, icons };
})();
