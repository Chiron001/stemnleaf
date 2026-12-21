/* Tabs: click, or use the arrow, Home and End keys. */
customElements.get('sl-tabs') || customElements.define('sl-tabs', class extends HTMLElement {
  connectedCallback() {
    this.tabs = [...this.querySelectorAll('[role="tab"]')];
    this.addEventListener('click', (e) => { const tab = e.target.closest('[role="tab"]'); if (tab) this.open(tab); });
    this.addEventListener('keydown', (e) => {
      const at = this.tabs.indexOf(e.target); if (at < 0) return;
      const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: this.tabs.length - 1 }[e.key]; if (to === undefined) return;
      e.preventDefault();
      const tab = this.tabs[(to + this.tabs.length) % this.tabs.length]; this.open(tab); tab.focus();
    });
    this.addEventListener('shopify:block:select', (e) => { const tab = this.tabs.find((t) => t.getAttribute('aria-controls') === e.target.id); if (tab) this.open(tab); });
  }
  open(tab) {
    for (const t of this.tabs) {
      const on = t === tab; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
    }
  }
});
