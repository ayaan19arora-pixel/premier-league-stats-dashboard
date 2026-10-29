// Avatars for players and clubs. Based on 21st.dev "Reshaped Avatar" (sizes, round/square shapes,
// initials that scale with size, faded colour backgrounds) and "Astryx Avatar" (groups with "+N").
// Both are wrappers around their own packages, so this is our own small version of the same ideas.
// Every function returns an HTML string.
//
//   Avatar.player({ name, photos: [photoUrl, photoUrlFallback], size: 36 })   round, falls back to initials;
//                                     hover shows the name in a tooltip (tooltip: false to turn off)
//   Avatar.crest({ src, name, size: 32 })                                    not cropped, no background
//   Avatar.group([{ name, photos }, …], { max: 4, size: 28 })                 overlapping, with "+3"

(() => {
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const initials = (name = '') => name.replace(/^(Dr|Mr|Mrs|Ms)\.?\s+/i, '').split(/\s+/).filter(Boolean)
    .map((w) => w[0]).filter((_, i, a) => i === 0 || i === a.length - 1).join('').toUpperCase();

  // Try each photo in turn, then show initials.
  function fallback(img) {
    const rest = (img.dataset.fallbacks || '').split('|').filter(Boolean);
    if (rest.length) {
      img.dataset.fallbacks = rest.slice(1).join('|');
      img.src = rest[0];
    } else {
      const box = img.parentElement;
      box.classList.add('avatar-initials');
      box.textContent = box.dataset.initials;
    }
  }

  function player({ name, photos = [], size = 36, ring = false, tooltip = true } = {}) {
    const list = photos.filter(Boolean);
    const text = Math.max(10, Math.round(size * 0.4));
    const img = list.length
      ? `<img src="${esc(list[0])}" data-fallbacks="${esc(list.slice(1).join('|'))}" alt="" loading="lazy"
             class="size-full object-cover object-top" onerror="Avatar._fallback(this)">`
      : esc(initials(name));
    return `<span class="avatar ${list.length ? '' : 'avatar-initials'} ${ring ? 'avatar-ring' : ''} relative grid shrink-0 place-items-center overflow-hidden rounded-full font-semibold"
                  style="width:${size}px;height:${size}px;font-size:${text}px" data-initials="${esc(initials(name))}"
                  ${tooltip ? `data-tooltip="${esc(name)}" data-tooltip-delay="80"` : ''} role="img" aria-label="${esc(name)}">${img}</span>`;
  }

  function crest({ src, name = '', size = 32 } = {}) {
    return src
      ? `<img src="${esc(src)}" alt="${esc(name)}" class="shrink-0 object-contain" style="width:${size}px;height:${size}px" loading="lazy">`
      : `<span class="avatar grid shrink-0 place-items-center rounded-lg font-semibold" style="width:${size}px;height:${size}px;font-size:${Math.max(10, Math.round(size * 0.34))}px">${esc(initials(name))}</span>`;
  }

  function group(people, { max = 4, size = 28 } = {}) {
    const shown = people.slice(0, max);
    const extra = people.length - shown.length;
    const overlap = Math.round(size * 0.28);
    return `<span class="inline-flex items-center" aria-label="${esc(people.map((p) => p.name).join(', '))}">
      ${shown.map((p, i) => `<span style="margin-left:${i ? -overlap : 0}px">${player({ ...p, size, ring: true })}</span>`).join('')}
      ${extra > 0 ? `<span class="avatar avatar-ring grid shrink-0 place-items-center rounded-full text-[11px] font-semibold"
                           style="width:${size}px;height:${size}px;margin-left:${-overlap}px" data-tooltip="${extra} more"
                           data-tooltip-description="${esc(people.slice(max).map((p) => p.name).join(', '))}" data-tooltip-delay="80">+${extra}</span>` : ''}
    </span>`;
  }

  window.Avatar = { player, crest, group, initials, _fallback: fallback };
})();
