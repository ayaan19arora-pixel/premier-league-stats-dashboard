// Bento page layout, rebuilt from 21st.dev "bento grid 01" (avanishverma4).
//
// Markup:
//   <div class="bento">
//     <article class="card md:col-span-2 md:row-span-2">…</article>
//     <a href="…" class="card md:col-span-4">…</a>          clickable cells get a gentle press/hover
//   </div>
// Layout: 1 column on phones, 6 columns from tablet up, rows at least 200px (cells grow to fit).
// Entrance: cells fade and rise in sequence the first time the grid is on screen, once per page.

(() => {
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const reveal = (cells) => cells.forEach((c) => { c.style.opacity = '1'; c.style.transform = 'none'; });

  function enter(grid) {
    const cells = [...grid.children];
    if (reduceMotion.matches || !window.Motion) return reveal(cells);
    cells.forEach((cell, i) => {
      Motion.animate(
        cell,
        { opacity: [0, 1], y: [30, 0] },
        { type: 'spring', bounce: 0, duration: 0.6, delay: i * 0.08 },
      );
    });
  }

  const seen = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      seen.unobserve(e.target);
      enter(e.target);
    });
  }, { threshold: 0.1 });

  document.querySelectorAll('.bento').forEach((grid) => seen.observe(grid));
})();
