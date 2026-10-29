// Cards.
// 1. Everyday card: rebuilt from 21st.dev "Spotlight Card" (preetsuthar17).
//    Add class="card" to any element. A soft slate-blue light follows the mouse while it's over the card.
// 2. Special card: rebuilt from 21st.dev "Shine Border Stats Card" (shadcnspace).
//    <div class="card-shine"><div class="card-shine-body">…</div></div>
//    A silver beam runs around the edge. Pure CSS (see input.css); use it rarely.

(() => {
  // One listener for the whole page: move the light to the pointer inside whichever card it's over.
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const card = e.target.closest?.('.card');
    if (!card) return;
    const r = card.getBoundingClientRect();
    card.style.setProperty('--spot-x', `${e.clientX - r.left}px`);
    card.style.setProperty('--spot-y', `${e.clientY - r.top}px`);
  }, { passive: true });
})();
