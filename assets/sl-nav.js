/* The navbar with picture panels (snippets/sl-nav.liquid).
   Computer: a panel opens on hover or click. Phone: the menu button opens the bar as tabs, with the first panel showing. */
(() => {
  if (customElements.get('sl-nav')) return;
  const wide = matchMedia('(min-width: 750px)');

  class SlNav extends HTMLElement {
    connectedCallback() {
      this.off = new AbortController();
      const on = (el, type, fn) => el.addEventListener(type, fn, { signal: this.off.signal });
      this.bar = this.closest('.header-wrapper');
      this.toggle = this.querySelector('[data-nav-toggle]');
      this.word = this.toggle.getAttribute('aria-label');
      this.items = [...this.querySelectorAll('.sl-nav__item')].filter((el) => el.querySelector('.sl-nav__panel'))
        .map((el) => ({ el, tab: el.querySelector('.sl-nav__tab'), panel: el.querySelector('.sl-nav__panel') }));

      for (const item of this.items) {
        on(item.tab, 'click', (e) => this.press(item, e));
        on(item.el, 'pointerenter', (e) => this.hover(e, () => this.show(item, 'hover'), 90));
        on(item.el, 'pointerleave', (e) => this.hover(e, () => this.kept || this.close(), 260));
      }
      on(this.toggle, 'click', () => (this.open ? this.close() : this.show(this.items[0], 'press')));
      on(this, 'click', (e) => e.target.closest('a') && this.close());
      on(this, 'keydown', (e) => {
        if (e.key !== 'Escape' || !this.open) return;
        const back = wide.matches ? this.now?.tab : this.toggle;
        this.close();
        back?.focus();
      });
      // Tabbing past the end of a panel closes it. On a phone the whole bar counts as one menu.
      on(this, 'focusout', (e) => {
        if (e.relatedTarget && !(wide.matches && this.now ? this.now.el : this).contains(e.relatedTarget)) this.close();
      });
      on(document, 'pointerdown', (e) => this.open && !this.contains(e.target) && this.close());
      on(wide, 'change', () => this.close());
      // In the theme editor, choosing a menu or one of its rows opens the right panel.
      on(document, 'shopify:block:select', (e) => {
        const item = this.items.find(({ el }) => el.contains(e.target));
        if (item) this.show(item, 'press');
      });
      on(document, 'shopify:block:deselect', () => this.close());
    }

    disconnectedCallback() {
      this.close();
      this.off.abort();
    }

    hover(event, run, wait) {
      if (event.pointerType !== 'mouse' || !wide.matches) return;
      clearTimeout(this.timer);
      this.timer = setTimeout(run, wait);
    }

    press(item, event) {
      clearTimeout(this.timer);
      const showing = this.now === item;
      // On a phone a tab never closes the menu. With a mouse, the first click keeps a panel that hover opened.
      if (showing && !wide.matches) return;
      if (showing && event.detail > 0 && !this.kept) this.kept = true;
      else if (showing) this.close();
      else this.show(item, 'press');
    }

    show(item, how) {
      clearTimeout(this.timer);
      if (how === 'press') this.kept = true;
      if (this.open && this.now === item) return;
      this.toggleAttribute('data-switch', this.open === true);
      this.now = item;
      for (const one of this.items) {
        one.panel.hidden = one !== item;
        one.tab.setAttribute('aria-expanded', one === item);
      }
      this.set(true);
      item?.panel.querySelector('.sl-nav__scroll').scrollTo(0, 0);
    }

    close() {
      clearTimeout(this.timer);
      if (!this.open) return;
      this.kept = false;
      this.now = null;
      for (const one of this.items) {
        one.panel.hidden = true;
        one.tab.setAttribute('aria-expanded', false);
      }
      this.set(false);
    }

    set(open) {
      this.open = open;
      this.classList.toggle('is-open', open);
      this.bar?.classList.toggle('sl-nav-open', open);
      this.toggle.setAttribute('aria-expanded', open);
      this.toggle.setAttribute('aria-label', open ? this.toggle.dataset.close : this.word);
      document.body.classList.toggle('overflow-hidden-mobile', open && !wide.matches);
      if (open) this.style.setProperty('--sl-nav-top', `${Math.round(this.bar.getBoundingClientRect().bottom)}px`);
    }
  }
  customElements.define('sl-nav', SlNav);

  // At the very top of the page the header sits on the page with no glass. Once the page scrolls, the pills appear (sl-scrolled, see sl.css).
  // The header steps out of the way once the footer fills the lower part of the screen.
  // It stays on short pages that show the footer straight away, and keyboard focus brings it back (see sl.css).
  const header = document.querySelector('.section-header');
  const foot = document.querySelector('.shopify-section-group-footer-group');
  if (header) {
    let near = false;
    // On a computer each header pill takes the tone of what is behind it, checked at three points along it.
    // Light glass only where all three are a plain light background. Over a dark background or any picture it turns dark,
    // because the dark glass keeps white words readable even over a white photo.
    const wideHeader = matchMedia('(min-width: 990px)');
    const pills = [...header.querySelectorAll('.sl-nav__left, .sl-nav__side')];
    const kindAt = (x, y) => {
      const under = document.elementsFromPoint(x, y).find((el) => !header.contains(el));
      for (let el = under; el && el !== document.documentElement; el = el.parentElement) {
        // A picture counts; a small icon does not.
        if (el.matches('img, picture, video, svg')) {
          const box = el.getBoundingClientRect();
          if (box.width >= 64 && box.height >= 64) return 'dark';
          continue;
        }
        const style = getComputedStyle(el);
        if (style.backgroundImage.includes('url(')) return 'dark';
        const c = style.backgroundColor.match(/[\d.]+/g);
        if (c && (c[3] === undefined || +c[3] > 0.5)) return (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255 < 0.5 ? 'dark' : 'light';
      }
      return 'light';
    };
    const toneAt = (pill) => {
      const r = pill.getBoundingClientRect();
      if (!r.width) return null;
      const y = r.top + r.height / 2;
      return [0.12, 0.5, 0.88].every((f) => kindAt(r.left + r.width * f, y) === 'light') ? 'light' : 'dark';
    };
    let frame = 0;
    const tone = () => {
      frame = 0;
      if (!wideHeader.matches) return;
      for (const pill of pills) {
        const t = toneAt(pill);
        if (t && pill.dataset.tone !== t) pill.dataset.tone = t;
      }
    };
    const update = () => {
      if (!frame) frame = requestAnimationFrame(tone);
      const y = window.scrollY;
      header.classList.toggle('sl-scrolled', y > 4);
      const away = near && y > header.offsetHeight * 2;
      if (away === header.classList.contains('sl-nav-away')) return;
      header.classList.toggle('sl-nav-away', away);
      if (away) header.querySelector('sl-nav')?.close();
    };
    if (foot && 'IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => { near = entry.isIntersecting; update(); }, { rootMargin: '0px 0px -35% 0px' }).observe(foot);
    }
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    window.addEventListener('load', update);
    update();
  }
})();
