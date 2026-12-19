/* My account page. Everything here reads and writes through the app proxy, for the signed-in customer only. */
customElements.get('sl-account') || customElements.define('sl-account', class extends HTMLElement {
  connectedCallback() {
    this.live = this.dataset.backend === 'true';
    this.s = JSON.parse(this.querySelector('[data-strings]').textContent);
    this.addEventListener('submit', (e) => { e.preventDefault(); this.run(e.target.dataset.form, e.target); });
    this.addEventListener('click', (e) => { const b = e.target.closest('[data-do]'); if (b) this.run(b.dataset.do, b); });
    this.state = { saved_products: window.SLSaved.read(), log: [], consent: {}, assessment: null };
    this.live ? this.load() : this.paint();
  }
  el(n) { return this.querySelector(`[data-${n}]`); }
  say(text) { const s = this.el('status'); s.textContent = ''; requestAnimationFrame(() => { s.textContent = text; }); }
  async api(path, method = 'GET', body) {
    const res = await fetch(`${this.dataset.proxy}/${path}`, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) });
    if (!res.ok) throw new Error(String(res.status));
    return res.json();
  }
  async load() {
    try {
      const me = await this.api('me');
      const merged = new Map([...me.saved_products, ...this.state.saved_products].map((p) => [p.handle, p]));
      this.state = { ...me, saved_products: [...merged.values()] };
      if (merged.size !== me.saved_products.length) await this.api('saved', 'POST', { products: this.state.saved_products });
    } catch { this.say(this.s.error); }
    this.paint();
  }
  row(text, action, label, data) {
    const li = document.createElement('li'); li.append(text);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'sl-textbtn'; b.dataset.do = action; b.dataset.id = data; b.textContent = label;
    b.setAttribute('aria-label', `${label}: ${typeof text === 'string' ? text : text.textContent}`);
    li.append(b); return li;
  }
  fillList(name, rows, empty) { const ul = this.el(name); ul.replaceChildren(...(rows.length ? rows : [Object.assign(document.createElement('li'), { textContent: empty })])); }
  paint() {
    const st = this.state;
    this.fillList('saved', st.saved_products.map((p) => { const a = Object.assign(document.createElement('a'), { href: `${this.dataset.root.replace(/\/$/, '')}/products/${encodeURIComponent(p.handle)}`, className: 'sl-link', textContent: p.title }); return this.row(a, 'unsave', this.s.remove, p.handle); }), this.s.saved_none);
    if (!this.live) return;
    for (const k of ['profile', 'sensitive', 'sharing', 'marketing']) this.querySelector(`input[name="${k}"]`).checked = !!st.consent[k];
    const fmt = new Intl.DateTimeFormat(document.documentElement.lang, { dateStyle: 'medium', timeStyle: 'short' });
    this.fillList('log', st.log.map((l) => this.row(`${l.product}, ${l.servings}, ${fmt.format(new Date(l.at))}`, 'unlog', this.s.log_delete, l.id)), this.s.log_none);
    const a = this.el('assessment'); const has = !!st.assessment;
    a.textContent = has ? st.assessment.result.suggestions.join('. ') + '.' : this.s.assessment_none;
    this.querySelector('[data-do="forget"]').hidden = !has;
  }
  async run(what, el) {
    try {
      if (what === 'unsave') {
        this.state.saved_products = this.state.saved_products.filter((p) => p.handle !== el.dataset.id);
        window.SLSaved.write(window.SLSaved.read().filter((p) => p.handle !== el.dataset.id));
        if (this.live) await this.api('saved', 'POST', { products: this.state.saved_products });
      } else if (what === 'consent') {
        const consent = Object.fromEntries(['profile', 'sensitive', 'sharing', 'marketing'].map((k) => [k, el.elements[k].checked]));
        this.state = { ...this.state, ...(await this.api('consent', 'POST', { consent })) };
        this.say(this.s.consent_saved);
      } else if (what === 'log') {
        const { log } = await this.api('log', 'POST', { product: el.elements.product.value, servings: Number(el.elements.servings.value), at: new Date(el.elements.at.value).toISOString() });
        this.state.log = log; el.reset();
      } else if (what === 'unlog') {
        this.state.log = (await this.api('log/delete', 'POST', { id: el.dataset.id })).log;
      } else if (what === 'forget') {
        await this.api('assessment/delete', 'POST', {}); this.state.assessment = null;
      } else if (what === 'export') {
        const blob = new Blob([JSON.stringify(await this.api('export'), null, 2)], { type: 'application/json' });
        const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'stem-and-leaf-my-data.json' });
        a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); return;
      } else if (what === 'wipe') {
        if (!window.confirm(this.s.data_confirm)) return;
        await this.api('delete-all', 'POST', {}); window.SLSaved.write([]);
        this.state = { saved_products: [], log: [], consent: {}, assessment: null }; this.say(this.s.data_deleted);
      } else if (what === 'request') {
        await this.api('deletion-request', 'POST', {}); this.say(this.s.data_requested); return;
      }
      this.paint();
    } catch { this.say(this.s.error); }
  }
});
