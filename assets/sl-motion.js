/* Reveals sections as they scroll into view. Only content that is still below the screen is ever hidden,
   so nothing is lost if this file is slow, blocked, or the visitor prefers less motion. */
(() => {
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const io = new IntersectionObserver((list) => list.forEach((e) => {
    if (!e.isIntersecting) return;
    e.target.classList.remove('sl-wait');
    io.unobserve(e.target);
  }), { rootMargin: '0px 0px -10% 0px', threshold: 0.05 });
  const scan = (root) => root.querySelectorAll('[data-sl-reveal]').forEach((el) => {
    if (el.getBoundingClientRect().top < innerHeight * 0.92) return;
    el.classList.add('sl-wait');
    io.observe(el);
  });
  const passed = new IntersectionObserver((list) => list.forEach((e) => {
    e.target.classList.toggle('is-on', e.isIntersecting || e.boundingClientRect.top < 0);
  }), { rootMargin: '0px 0px -38% 0px' });
  const lines = (root) => root.querySelectorAll('[data-sl-line]').forEach((line) => {
    line.classList.add('is-live');
    [...line.children].forEach((step) => passed.observe(step));
  });
  scan(document);
  lines(document);
  document.addEventListener('shopify:section:load', (e) => { scan(e.target); lines(e.target); });
  document.addEventListener('focusin', (e) => e.target.closest('.sl-wait')?.classList.remove('sl-wait'));
})();

/* Your own videos, shown in place of a photo: muted, on a loop, only while on screen.
   They never start by themselves when the visitor prefers less motion; the button pauses and plays them. */
(() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const all = new Set();
  const sync = (v) => {
    const run = v.slSeen && !v.slStopped && !document.hidden;
    if (run && v.paused) v.play().catch(() => {});
    if (!run && !v.paused) v.pause();
    const b = v.slBtn;
    if (!b) return;
    b.classList.toggle('is-paused', Boolean(v.slStopped));
    b.setAttribute('aria-label', v.slStopped ? b.dataset.play : b.dataset.pause);
  };
  const io = 'IntersectionObserver' in window
    ? new IntersectionObserver((list) => list.forEach((e) => { e.target.slSeen = e.isIntersecting; sync(e.target); }), { rootMargin: '80px' })
    : null;
  const setUp = (root) => root.querySelectorAll('video.sl-vid').forEach((v) => {
    if (all.has(v)) return;
    all.add(v);
    v.muted = true;
    v.slStopped = still.matches;
    const b = v.nextElementSibling?.matches('[data-sl-vid-btn]') ? v.nextElementSibling : null;
    if (b) {
      v.slBtn = b;
      b.hidden = false;
      // A picture laid behind the words would hide its button, so the button moves up beside it.
      const back = v.parentElement;
      if (back && Number.parseInt(getComputedStyle(back).zIndex, 10) < 0 && back.parentElement) {
        back.parentElement.append(b);
        b.classList.add('sl-vid__btn--lifted');
      }
      b.addEventListener('click', () => { v.slStopped = !v.slStopped; sync(v); });
    }
    if (io) io.observe(v); else { v.slSeen = true; }
    sync(v);
  });
  setUp(document);
  document.addEventListener('visibilitychange', () => all.forEach(sync));
  document.addEventListener('shopify:section:load', (e) => setUp(e.target));
})();
