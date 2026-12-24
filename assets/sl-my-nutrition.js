/* My nutrition page: adds up the nutrition in the packs the signed-in customer has bought, from their own orders.
   Liquid prints one page of orders, as Shopify gives at most 20 at a time. This script loads the other pages of the same section from this
   store, and shows totals only once every page has arrived, never a partial total. Nothing is stored, sent anywhere else or written to the console.
   Values are per 100 g. A line supplies: value × pack weight in grams ÷ 100 × quantity. Sums are exact (whole numbers of billionths, as BigInt);
   only the shown figure is rounded, to 1 decimal place. An empty value is unknown, never 0. */
(() => {
  const KEYS = ['energy_kcal', 'protein_g', 'carbohydrate_g', 'total_sugars_g', 'added_sugars_g', 'dietary_fibre_g', 'total_fat_g', 'saturated_fat_g', 'trans_fat_g', 'sodium_mg'];
  // Paid orders count; a partly refunded order counts in full, with a note, as Shopify does not give the refunded quantity of each line here.
  const COUNTED = ['paid', 'partially_refunded'];
  const ONE = 10n ** 9n; // one unit, in billionths
  const TENTH = 10n ** 19n; // a tenth of a unit in a sum: value (billionths) × grams (billionths) × quantity ÷ 100
  const HALF = TENTH / 2n;

  // '57.47' or 57.47 -> 57470000000n. null for anything that is not a plain number of zero or more.
  const exact = (v) => {
    if (v === null || v === undefined || v === '' || typeof v === 'boolean') return null;
    let s = String(v).trim();
    if (/e/i.test(s)) { const n = Number(s); if (!Number.isFinite(n) || n < 0) return null; s = n.toFixed(9); }
    const m = s.match(/^(\d+)(?:\.(\d+))?$/);
    if (!m) return null;
    return BigInt(m[1]) * ONE + BigInt((m[2] || '').slice(0, 9).padEnd(9, '0'));
  };

  // The pack weight in grams, as billionths, from text such as '100 g', '100g' or '1.5 kg'. null when it cannot be read safely,
  // for example '250 ml' (the values are per 100 g) or '2 x 50 g'.
  const UNITS = { g: 1n, gm: 1n, gms: 1n, gram: 1n, grams: 1n, kg: 1000n, kgs: 1000n };
  const packGrams = (text) => {
    const m = String(text ?? '').trim().toLowerCase().match(/^(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?\s*([a-z]+)/);
    if (!m || !UNITS[m[3]]) return null;
    const g = exact(m[1].replace(/,/g, '') + (m[2] || ''));
    return g && g > 0n ? g * UNITS[m[3]] : null;
  };

  // orders: [{ id, status, cancelled, lines: [{ product, title, qty, pack, values: { key: value or null } }] }]
  function tally(orders) {
    const totals = Object.fromEntries(KEYS.map((k) => [k, { sum: 0n, known: 0, gaps: 0 }]));
    const products = new Map(), missing = new Map(), seen = new Set();
    let counted = 0, skipped = 0, packs = 0, partial = false;
    const miss = (key, title, reason, q, keys = []) => {
      const id = `${key}|${reason}`; const m = missing.get(id) || { title, reason, packs: 0, keys };
      m.packs += q; missing.set(id, m);
    };
    for (const o of orders) {
      if (seen.has(o.id)) continue; // the same order on two pages, if a new order arrived while the pages loaded
      seen.add(o.id);
      if (o.cancelled === true || !COUNTED.includes(o.status)) { skipped++; continue; }
      counted++;
      if (o.status === 'partially_refunded') partial = true;
      for (const l of o.lines || []) {
        const q = Number(l.qty);
        if (!Number.isInteger(q) || q <= 0) continue;
        const gone = l.product === null || l.product === undefined;
        const key = gone ? `gone:${l.title}` : String(l.product);
        const grams = gone ? null : packGrams(l.pack);
        const values = KEYS.map((k) => (gone ? null : exact(l.values?.[k])));
        if (gone) { miss(key, l.title, 'gone', q); continue; }
        if (grams === null) { miss(key, l.title, 'pack', q); continue; }
        if (values.every((v) => v === null)) { miss(key, l.title, 'values', q); continue; }
        packs += q;
        const p = products.get(key) || { title: l.title, packs: 0, protein: 0n, proteinKnown: true };
        p.packs += q;
        KEYS.forEach((k, i) => {
          if (values[i] === null) { totals[k].gaps++; if (k === 'protein_g') p.proteinKnown = false; return; }
          const add = values[i] * grams * BigInt(q);
          totals[k].sum += add; totals[k].known++;
          if (k === 'protein_g') p.protein += add;
        });
        products.set(key, p);
        const gaps = KEYS.filter((k, i) => values[i] === null);
        if (gaps.length) miss(key, l.title, 'some', q, gaps);
      }
    }
    return { totals, products: [...products.values()].sort((a, b) => b.packs - a.packs || a.title.localeCompare(b.title)), missing: [...missing.values()], counted, skipped, packs, partial };
  }

  // A sum, rounded half up to 1 decimal place, as text: 11167000000000000000000n -> '111.7'. 1088 shows as '1,088'.
  const format = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 });
  const show = (sum) => format.format(Number((sum + HALF) / TENTH) / 10);
  const unitOf = (key) => key.split('_').pop();

  class SlMyNutrition extends HTMLElement {
    static tally = tally;
    static show = show;
    static packGrams = packGrams;
    run = 0;

    connectedCallback() {
      this.t = JSON.parse(this.querySelector('[data-sl-text]').textContent);
      this.addEventListener('click', (e) => { if (e.target.closest('[data-retry]')) this.load(); });
      this.load();
    }
    el(n) { return this.querySelector(`[data-${n}]`); }
    say(text) { this.el('status').textContent = text; }
    word(name, count, extra = {}) {
      const s = this.t[`${name}_${count === 1 ? 'one' : 'other'}`] || this.t[name];
      return Object.entries({ count: format.format(count), ...extra }).reduce((a, [k, v]) => a.replaceAll(`{${k}}`, v), s);
    }

    // One page of orders, from the JSON the section prints.
    read(root) { return JSON.parse(root.querySelector('[data-sl-orders]').textContent); }
    async page(n) {
      const url = new URL(location.href);
      url.hash = '';
      url.searchParams.set('section_id', this.dataset.section);
      url.searchParams.set('page', n);
      const r = await fetch(url, { credentials: 'same-origin', headers: { Accept: 'text/html' } });
      if (!r.ok) throw new Error('page');
      const d = this.read(new DOMParser().parseFromString(await r.text(), 'text/html'));
      if (d.page !== n) throw new Error('page');
      return d;
    }
    async all(first) {
      const pages = [first], todo = [];
      for (let n = 1; n <= first.pages; n++) if (n !== first.page) todo.push(n);
      const worker = async () => { while (todo.length) pages.push(await this.page(todo.shift())); };
      await Promise.all(Array.from({ length: Math.min(4, todo.length) }, worker));
      return pages;
    }
    async load() {
      const busy = ++this.run;
      ['result', 'error', 'none', 'skipped'].forEach((n) => { this.el(n).hidden = true; });
      this.say(this.t.loading);
      try {
        let pages = await this.all(this.read(this));
        // Orders placed while the pages loaded move the others along: start again once, from page 1.
        if (new Set(pages.map((p) => p.count)).size > 1) pages = await this.all(await this.page(1));
        if (new Set(pages.map((p) => p.count)).size > 1) throw new Error('changed');
        if (busy === this.run) this.paint(tally(pages.flatMap((p) => p.orders)));
      } catch {
        if (busy !== this.run) return;
        this.say(this.t.error);
        this.el('error').hidden = false;
      }
    }

    // Writes "111.7 g" into a cell, or "Not known yet" when no pack has the value.
    fill(cell, total, key) {
      if (!total.known) { cell.textContent = this.t.not_known; cell.classList.add('sl-mynutri__nk'); return; }
      cell.classList.remove('sl-mynutri__nk');
      const unit = document.createElement('span');
      unit.className = 'sl-mynutri__unit';
      unit.textContent = ` ${unitOf(key)}`; // a space that keeps the unit with its number
      cell.replaceChildren(show(total.sum), unit);
      if (total.gaps) cell.append(Object.assign(document.createElement('span'), { className: 'sl-mynutri__mark', textContent: '*' }));
    }
    paint(r) {
      if (r.skipped) { this.el('skipped').textContent = this.word('skipped', r.skipped); this.el('skipped').hidden = false; }
      if (!r.counted) { this.say(this.t.none); this.el('none').hidden = false; return; }
      this.say(r.packs ? this.t.summary.replace('{orders}', this.word('orders', r.counted)).replace('{packs}', this.word('packs', r.packs)) : this.t.nothing);
      this.el('totals').hidden = !r.packs;
      this.querySelectorAll('[data-total]').forEach((cell) => this.fill(cell, r.totals[cell.dataset.total], cell.dataset.total));
      this.el('gap-note').hidden = !KEYS.some((k) => r.totals[k].known && r.totals[k].gaps);
      this.el('refund').hidden = !r.partial;
      this.el('products').replaceChildren(...r.products.map((p) => {
        const tr = document.createElement('tr'), th = document.createElement('th'), packsCell = document.createElement('td'), protein = document.createElement('td');
        th.scope = 'row'; th.textContent = p.title; packsCell.textContent = format.format(p.packs);
        this.fill(protein, { sum: p.protein, known: p.proteinKnown ? 1 : 0, gaps: 0 }, 'protein_g');
        tr.append(th, packsCell, protein);
        return tr;
      }));
      this.el('missing').hidden = !r.missing.length;
      this.el('missing-list').replaceChildren(...r.missing.map((m) => {
        const li = document.createElement('li'), name = document.createElement('strong');
        name.textContent = m.title;
        const why = m.reason === 'some' ? this.t.reason_some.replace('{list}', m.keys.map((k) => this.t.labels[k]).join(', ')) : this.t[`reason_${m.reason}`];
        li.append(name, `: ${this.word('packs', m.packs)}. ${why}`);
        return li;
      }));
      this.el('result').hidden = false;
    }
  }
  if (!customElements.get('sl-my-nutrition')) customElements.define('sl-my-nutrition', SlMyNutrition);
})();
