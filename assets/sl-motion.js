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
