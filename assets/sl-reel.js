/* Wide picture row: the two arrows and the name of the picture in the middle. Without this file the row still scrolls by hand. */
(() => {
  const start = (root) => {
    const list = root.querySelector('.sl-reel__list');
    const bar = root.querySelector('.sl-reel__bar');
    if (!list || !bar || root.dataset.slReady) return;
    root.dataset.slReady = 'true';
    const items = [...list.children];
    const name = bar.querySelector('.sl-reel__name');
    const count = bar.querySelector('.sl-reel__count');
    const [back, next] = bar.querySelectorAll('button');
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    let now = -1;
    let queued = false;

    const middle = (item) => item.offsetLeft + item.offsetWidth / 2 - list.clientWidth / 2;
    const go = (index, smooth) => list.scrollTo({ left: middle(items[index]), behavior: smooth && !still.matches ? 'smooth' : 'instant' });
    const draw = () => {
      queued = false;
      const far = items.map((item) => Math.abs(middle(item) - list.scrollLeft));
      const at = far.indexOf(Math.min(...far));
      if (at === now) return;
      now = at;
      items.forEach((item, index) => item.classList.toggle('is-now', index === at));
      name.textContent = items[at].dataset.slName;
      count.textContent = `${at + 1}/${items.length}`;
      back.setAttribute('aria-disabled', at === 0);
      next.setAttribute('aria-disabled', at === items.length - 1);
    };

    bar.hidden = false;
    bar.addEventListener('click', (event) => {
      const button = event.target.closest('button');
      if (!button) return;
      go(Math.max(0, Math.min(items.length - 1, now + Number(button.dataset.slGo))), true);
    });
    list.addEventListener('scroll', () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(draw);
    }, { passive: true });
    new ResizeObserver(() => { if (now > -1) go(now); }).observe(list);
    /* On a wide screen start at the second picture, so there is one on each side. */
    if (items.length > 2 && matchMedia('(min-width: 750px)').matches) go(1);
    draw();
  };

  const scan = (root) => root.querySelectorAll('[data-sl-reel]').forEach(start);
  scan(document);
  document.addEventListener('shopify:section:load', (event) => scan(event.target));
  document.addEventListener('shopify:block:select', (event) => event.target.closest('.sl-reel__item')?.scrollIntoView({ inline: 'center', block: 'nearest' }));
})();
