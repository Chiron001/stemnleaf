/* A row of cards that scrolls sideways (<sl-slider>, see snippets/sl-slider-nav.liquid).
   The arrows show only while the row is wider than its space, and each press moves one card.
   Without this file the row still scrolls by swiping or with a trackpad. */
customElements.get('sl-slider') || customElements.define('sl-slider', class extends HTMLElement {
  connectedCallback() {
    this.track = this.querySelector('.sl-slider__track');
    this.nav = this.querySelector('.sl-slider__nav');
    if (!this.track || !this.nav || this.seen) return;
    this.buttons = [...this.nav.querySelectorAll('button')];
    this.still = matchMedia('(prefers-reduced-motion: reduce)');
    this.queued = false;
    this.draw = this.draw.bind(this);
    this.nav.addEventListener('click', (event) => {
      const button = event.target.closest('button');
      if (!button || button.getAttribute('aria-disabled') === 'true') return;
      const [first, second] = this.track.children;
      const step = second ? second.offsetLeft - first.offsetLeft : this.track.clientWidth;
      this.track.scrollBy({ left: Number(button.dataset.slStep) * step, behavior: this.still.matches ? 'instant' : 'smooth' });
    });
    this.track.addEventListener('scroll', () => {
      if (this.queued) return;
      this.queued = true;
      requestAnimationFrame(this.draw);
    }, { passive: true });
    // A row inside a closed tab has no size. It is measured again once the tab opens.
    this.seen = new ResizeObserver(this.draw);
    this.seen.observe(this.track);
    this.draw();
  }

  disconnectedCallback() {
    this.seen?.disconnect();
    this.seen = null;
  }

  draw() {
    this.queued = false;
    const room = this.track.scrollWidth - this.track.clientWidth;
    const scrolls = room > 2;
    this.nav.hidden = !scrolls;
    this.toggleAttribute('data-scrolls', scrolls);
    this.buttons[0]?.setAttribute('aria-disabled', String(this.track.scrollLeft < 2));
    this.buttons[1]?.setAttribute('aria-disabled', String(this.track.scrollLeft > room - 2));
  }
});
