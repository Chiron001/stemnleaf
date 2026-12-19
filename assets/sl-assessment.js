/* Questionnaire screen. Answers live in memory only and are gone when the tab closes. */
customElements.get('sl-assessment') || customElements.define('sl-assessment', class extends HTMLElement {
  connectedCallback() {
    this.rules = JSON.parse(this.querySelector('[data-rules]').textContent);
    this.products = JSON.parse(this.querySelector('[data-products]').textContent);
    this.ctx = JSON.parse(this.querySelector('[data-context]').textContent);
    this.t = this.rules.text;
    this.stage = this.querySelector('[data-stage]');
    this.status = this.querySelector('[data-status]');
    this.reset(false);
  }
  reset(focus = true) { this.answers = {}; this.step = 0; this.renderStep(focus); }
  esc(v) { const d = document.createElement('div'); d.textContent = v ?? ''; return d.innerHTML.replace(/"/g, '&quot;'); }
  fill(s, map) { return s.replace(/\[(\w+)\]/g, (_, k) => map[k] ?? ''); }

  renderStep(focus) {
    const m = this.rules.modules[this.step];
    const total = this.rules.modules.length;
    const e = (v) => this.esc(v);
    const option = (q, o) => {
      const on = [].concat(this.answers[q.id] ?? []).includes(o.value);
      return `<label class="sl-opt"><input type="${q.type === 'multi' ? 'checkbox' : 'radio'}" name="${e(q.id)}" value="${e(o.value)}"${o.exclusive ? ' data-exclusive' : ''}${on ? ' checked' : ''}><span>${e(o.label)}${o.help ? `<small>${e(o.help)}</small>` : ''}</span></label>`;
    };
    const question = (q) => `<fieldset class="sl-field" data-q="${e(q.id)}" aria-describedby="h-${e(q.id)} e-${e(q.id)}"><legend>${e(q.label)}</legend>
      <p class="sl-small" id="h-${e(q.id)}">${e(q.help || (q.required ? '' : this.t.skip))}</p>
      <div class="sl-opts sl-opts--two">${q.options.map((o) => option(q, o)).join('')}</div><p class="sl-error" id="e-${e(q.id)}"></p></fieldset>`;
    this.stage.innerHTML = `<form class="sl-form" novalidate>
      <div class="sl-progress"><span>${e(this.fill(this.t.step, { n: this.step + 1, total }))}</span><div class="sl-progress__bar" aria-hidden="true"><span style="width:${((this.step + 1) / total) * 100}%"></span></div></div>
      <div><h2 class="sl-h2" tabindex="-1" data-focus>${e(m.title)}</h2>${m.intro ? `<p>${e(m.intro)}</p>` : ''}</div>
      ${m.notice ? `<p class="sl-note"><strong>${e(m.notice)}</strong></p>` : ''}
      ${m.questions.map(question).join('')}
      <div class="sl-actions">${this.step ? `<button type="button" class="button button--secondary" data-back>${e(this.t.back)}</button>` : ''}<button type="submit" class="button">${e(this.step + 1 === total ? this.t.finish : this.t.next)}</button></div></form>`;
    const form = this.stage.querySelector('form');
    form.addEventListener('change', (ev) => {
      const i = ev.target;
      if (i.type === 'checkbox' && i.checked) {
        form.querySelectorAll(`input[name="${i.name}"]`).forEach((x) => { if (x !== i && ('exclusive' in i.dataset || 'exclusive' in x.dataset)) x.checked = false; });
      }
      form.querySelector(`[data-q="${i.name}"] .sl-error`).textContent = '';
    });
    form.addEventListener('submit', (ev) => { ev.preventDefault(); this.collect(form, m); if (this.valid(form, m)) this.step + 1 === total ? this.finish() : (this.step++, this.renderStep(true)); });
    form.querySelector('[data-back]')?.addEventListener('click', () => { this.collect(form, m); this.step--; this.renderStep(true); });
    if (focus) this.focusHeading();
  }
  collect(form, m) {
    const data = new FormData(form);
    for (const q of m.questions) {
      const v = data.getAll(q.id);
      if (!v.length) delete this.answers[q.id];
      else this.answers[q.id] = q.type === 'multi' ? v : v[0];
    }
  }
  valid(form, m) {
    let first;
    for (const q of m.questions) {
      const bad = q.required && this.answers[q.id] == null;
      const box = form.querySelector(`[data-q="${q.id}"]`);
      box.querySelector('.sl-error').textContent = bad ? this.t.required : '';
      if (bad && !first) first = box;
    }
    first?.querySelector('input').focus();
    if (first) this.say(this.t.required);
    return !first;
  }
  focusHeading() { const h = this.stage.querySelector('[data-focus]'); h?.focus({ preventScroll: true }); this.scrollIntoView({ block: 'start' }); }
  say(text) { this.status.textContent = ''; requestAnimationFrame(() => { this.status.textContent = text; }); }
  money(paise) { return new Intl.NumberFormat(this.ctx.locale, { style: 'currency', currency: this.ctx.currency, maximumFractionDigits: 0 }).format(paise / 100); }

  finish() {
    this.result = window.SLEngine.evaluate(this.rules, this.answers, this.products);
    const { t, result: r } = this;
    const e = (v) => this.esc(v);
    const pick = (p) => `<article class="sl-pick"><h3>${e(p.title)}</h3>${p.sample ? `<p><span class="sl-sample">${e(this.ctx.sampleLabel)}</span></p>` : ''}
      <p><strong>${e(t.why)}:</strong> ${e(p.why)}</p>
      <p><strong>${e(t.know)}:</strong> ${p.notes.map(e).join(' ')} ${e(p.evidence)}</p>
      ${p.serving ? `<p><strong>${e(t.serving)}:</strong> ${e(p.serving)}</p>` : ''}${p.warnings ? `<p><strong>${e(t.warnings)}:</strong> ${e(p.warnings)}</p>` : ''}
      ${p.monthlyCost ? `<p>${e(this.fill(t.cost, { cost: this.money(p.monthlyCost) }))}</p>` : ''}<p><a class="button button--secondary" href="${e(p.url)}">${e(t.view)}</a></p></article>`;
    const none = { declined: t.none_declined, allergy: t.none_allergy, unknown: t.none_unknown, fit: t.none_fit }[r.noProductReason];
    const consent = (k) => `<label class="sl-opt"><input type="checkbox" name="${k}"><span>${e(t['c_' + k])}<small>${e(t[`c_${k}_help`])}</small></span></label>`;
    const keep = !this.ctx.signedIn ? `<p>${e(t.keep_signed_out)}</p>` : !this.ctx.backend ? `<p>${e(t.keep_unavailable)}</p>`
      : `<form class="sl-form" data-save><fieldset class="sl-field"><legend>${e(t.consent_title)}</legend><p>${e(t.consent_intro)}</p><div class="sl-opts">${['profile', 'sensitive', 'sharing', 'marketing'].map(consent).join('')}</div></fieldset><p class="sl-error" data-save-error></p><div><button class="button" type="submit">${e(t.save)}</button></div></form>`;
    this.stage.innerHTML = `<div class="sl-results">
      <section><h2 class="sl-h2" tabindex="-1" data-focus>${e(t.result_title)}</h2><p class="sl-lede">${e(this.fill(t.goal_line, { goal: r.goalSummary }))}</p>${this.rules.status === 'draft' ? `<p><span class="sl-sample">${e(t.draft)}</span></p>` : ''}</section>
      ${r.status === 'paused' ? `<section class="sl-note"><h2 class="h3">${e(t.paused_title)}</h2><p>${e(r.pauses.length > 1 ? t.paused_intro_many : t.paused_intro)}</p><ul>${r.pauses.map((p) => `<li>${e(p.text)}</li>`).join('')}</ul></section>` : ''}
      <section><h2 class="h3">${e(t.ideas_title)}</h2><div class="sl-cols sl-cols--3">${r.suggestions.map((s) => `<div class="sl-col"><h3>${e(s.title)}</h3><p>${e(s.text)}</p></div>`).join('')}</div></section>
      ${r.status === 'paused' ? '' : `<section><h2 class="h3">${e(r.products.length ? t.products_title : t.none_title)}</h2>${r.products.length ? r.products.map(pick).join('') : `<p>${e(none)}</p>`}
        ${r.leftOut.length ? `<div class="sl-faq"><details><summary>${e(t.left_out)}</summary><div><ul>${r.leftOut.map((p) => `<li><strong>${e(p.title)}</strong> ${e(t['r_' + p.reason])}.</li>`).join('')}</ul></div></details></div>` : ''}</section>`}
      <section><h2 class="h3">${e(t.expert_title)}</h2><p>${e(t.expert_text)}</p></section>
      <section class="sl-noprint"><h2 class="h3">${e(t.keep_title)}</h2><p>${e(t.keep_text)}</p>${keep}
        <div class="sl-actions"><button type="button" class="button button--secondary" data-clear>${e(t.clear)}</button><button type="button" class="sl-textbtn" data-print>${e(t.print)}</button></div></section></div>`;
    this.stage.querySelector('[data-clear]').addEventListener('click', () => this.reset());
    this.stage.querySelector('[data-print]').addEventListener('click', () => window.print());
    this.stage.querySelector('[data-save]')?.addEventListener('submit', (ev) => { ev.preventDefault(); this.save(ev.target); });
    this.focusHeading();
  }
  async save(form) {
    const err = form.querySelector('[data-save-error]');
    const consent = Object.fromEntries(['profile', 'sensitive', 'sharing', 'marketing'].map((k) => [k, form.elements[k].checked]));
    const answers = window.SLEngine.savable(this.answers, consent);
    err.textContent = answers ? '' : this.t.save_need_consent;
    if (!answers) return form.elements.profile.focus();
    const btn = form.querySelector('button');
    btn.disabled = true;
    try {
      const res = await fetch(`${this.ctx.proxy}/assessment`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        consent, answers, rules_version: this.rules.version,
        result: { status: this.result.status === 'paused' ? 'no_products' : 'ok', suggestions: this.result.suggestions.map((s) => s.title), products: this.result.products.map((p) => p.handle) } }) });
      if (!res.ok) throw new Error(String(res.status));
      form.replaceWith(Object.assign(document.createElement('p'), { textContent: this.t.saved }));
      this.say(this.t.saved);
    } catch { btn.disabled = false; err.textContent = this.t.error; }
  }
});
