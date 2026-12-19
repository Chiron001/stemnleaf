/* Batch lookup. Reads ?code=, loads the server-rendered report page for that batch and shows it in place. */
customElements.get('sl-batch-lookup') || customElements.define('sl-batch-lookup', class extends HTMLElement {
  connectedCallback() {
    this.form = this.querySelector('form');
    this.input = this.form.elements.code;
    this.form.addEventListener('submit', (e) => { e.preventDefault(); this.lookup(this.input.value, true); });
    const code = new URLSearchParams(location.search).get('code');
    if (code) { this.input.value = code.slice(0, 60); this.lookup(code, false); }
  }
  part(name) { return this.querySelector(`[data-${name}]`); }
  show(name, code) {
    const node = this.querySelector(`template[data-tpl="${name}"]`).content.cloneNode(true);
    const text = node.querySelector('[data-text]');
    if (text) text.textContent = this.dataset.missing.replace('[code]', code);
    this.part('result').replaceChildren(node);
  }
  async lookup(raw, focus) {
    const code = raw.trim().toUpperCase().replace(/[\s_\u2010-\u2015]+/g, '-');
    const ok = /^[A-Z0-9][A-Z0-9-]{2,59}$/.test(code);
    this.input.setAttribute('aria-invalid', String(!ok));
    this.part('error').textContent = ok ? '' : this.dataset.invalid;
    if (!ok) {
      this.part('result').replaceChildren();
      this.part('status').textContent = '';
      if (focus) this.input.focus();
      return;
    }
    this.abort?.abort();
    this.abort = new AbortController();
    this.part('status').textContent = this.dataset.checking;
    this.setAttribute('aria-busy', 'true');
    const url = new URL(location.href);
    url.searchParams.set('code', code);
    history.replaceState({}, '', url);
    try {
      const root = this.dataset.root.replace(/\/$/, '');
      const res = await fetch(`${root}/pages/batch-report/${code.toLowerCase()}`, { signal: this.abort.signal });
      if (!res.ok && res.status !== 404) throw new Error(String(res.status));
      const report = res.ok
        ? new DOMParser().parseFromString(await res.text(), 'text/html').querySelector('[data-sl-report]')
        : null;
      if (report) {
        this.part('result').replaceChildren(document.importNode(report, true));
        window.SLQR?.scan(this);
        this.part('status').textContent = this.dataset.found.replace('[code]', code);
      } else {
        this.show('missing', code);
        this.part('status').textContent = '';
      }
    } catch (e) {
      if (e.name === 'AbortError') return;
      this.show('error', code);
      this.part('status').textContent = '';
    }
    this.removeAttribute('aria-busy');
    if (focus) this.querySelector('[data-sl-report-heading]')?.focus();
  }
});
