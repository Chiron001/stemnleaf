/* Product page helpers. The page works without them: the pictures still scroll, and the main button stays where it is. */
(() => {
  const gallery = (root) => {
    const list = root.querySelector('.sl-gal__list');
    const bar = root.querySelector('.sl-gal__bar span');
    let queued = false;
    const draw = () => {
      queued = false;
      const swipes = list.scrollWidth - list.clientWidth > 4;
      list.toggleAttribute('tabindex', swipes);
      if (swipes) list.tabIndex = 0;
      bar.style.width = `${(list.clientWidth / list.scrollWidth) * 100}%`;
      bar.style.transform = `translateX(${(list.scrollLeft / list.clientWidth) * 100}%)`;
    };
    const queue = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(draw);
    };
    list.addEventListener('scroll', queue, { passive: true });
    new ResizeObserver(queue).observe(list);
  };

  const buybar = (bar) => {
    const main = document.getElementById(bar.dataset.slBuybar);
    if (!main) return;
    const button = bar.querySelector('button');
    const text = button.querySelector('span');
    const sync = () => {
      const label = main.querySelector('span')?.textContent.trim();
      if (label && text.textContent !== label) text.textContent = label;
      button.disabled = main.disabled;
      button.setAttribute('aria-busy', main.classList.contains('loading'));
    };
    new MutationObserver(sync).observe(main, { attributes: true, childList: true, characterData: true, subtree: true });
    sync();
    let queued = false;
    const place = () => {
      queued = false;
      const on = main.getBoundingClientRect().bottom < 0;
      if (on !== bar.inert) return;
      bar.classList.toggle('is-on', on);
      bar.inert = !on;
    };
    const queue = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(place);
    };
    addEventListener('scroll', queue, { passive: true });
    addEventListener('resize', queue, { passive: true });
    queue();
  };

  const scan = (root) => {
    root.querySelectorAll('[data-sl-gallery]').forEach(gallery);
    root.querySelectorAll('[data-sl-buybar]').forEach(buybar);
  };
  scan(document);
  document.addEventListener('shopify:section:load', (event) => scan(event.target));
})();
