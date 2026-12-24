/* Questionnaire screen. Answers live in memory only and are gone when the tab closes.
   The one exception: while the optional details form is sent to Shopify, the answers wait in this tab's sessionStorage,
   so that the result can be shown again when the page comes back. They are removed as soon as it is shown. */
customElements.get('sl-assessment') || customElements.define('sl-assessment', class extends HTMLElement {
  connectedCallback() {
    this.rules = JSON.parse(this.querySelector('[data-rules]').textContent);
    this.products = JSON.parse(this.querySelector('[data-products]').textContent);
    this.ctx = JSON.parse(this.querySelector('[data-context]').textContent);
    this.t = this.rules.text;
    this.stage = this.querySelector('[data-stage]');
    this.status = this.querySelector('[data-status]');
    this.tpl = this.rules.details && this.querySelector('template[data-details]');
    const saved = this.takeSaved();
    if (saved?.posted === 'ok') { this.answers = saved.answers; this.finish({ thanks: saved.values.name }); }
    else if (saved?.posted === 'error') { this.answers = saved.answers; this.renderDetails(saved.values, this.t.d_error); }
    else this.reset(false);
  }
  reset(focus = true) { this.answers = {}; this.step = 0; this.renderStep(focus); }
  // The answers kept while the details form was sent, only when the page came back from that form.
  takeSaved() {
    let saved = null;
    try { saved = JSON.parse(sessionStorage.getItem('sl-assessment') || 'null'); } catch {}
    const posted = this.tpl?.content.querySelector('[data-posted]')?.value;
    if (!saved || location.hash !== '#AssessDetails' || !posted) { try { sessionStorage.removeItem('sl-assessment'); } catch {} return null; }
    if (posted === 'ok') try { sessionStorage.removeItem('sl-assessment'); } catch {}
    return { ...saved, posted };
  }
  get total() { return this.rules.modules.length + (this.tpl ? 1 : 0); }
  mark(stage) { this.dataset.stage = stage; this.toggleAttribute('data-started', stage !== '1'); }
  esc(v) { const d = document.createElement('div'); d.textContent = v ?? ''; return d.innerHTML.replace(/"/g, '&quot;'); }
  fill(s, map) { return s.replace(/\[(\w+)\]/g, (_, k) => map[k] ?? ''); }

  renderStep(focus) {
    const m = this.rules.modules[this.step];
    const total = this.total;
    const e = (v) => this.esc(v);
    this.mark(String(this.step + 1));
    const option = (q, o) => {
      const on = [].concat(this.answers[q.id] ?? []).includes(o.value);
      return `<label class="sl-opt"><input type="${q.type === 'multi' ? 'checkbox' : 'radio'}" name="${e(q.id)}" value="${e(o.value)}"${o.exclusive ? ' data-exclusive' : ''}${on ? ' checked' : ''}><span>${e(o.label)}${o.help ? `<small>${e(o.help)}</small>` : ''}</span></label>`;
    };
    // Short answers sit side by side as chips on phones; answers with a note keep a full row.
    const chips = (q) => q.options.filter((o) => !o.help).every((o) => o.label.length <= 24);
    const question = (q) => `<fieldset class="sl-field" data-q="${e(q.id)}" aria-describedby="h-${e(q.id)} e-${e(q.id)}"><legend>${e(q.label)}</legend>
      <p class="sl-small" id="h-${e(q.id)}">${e(q.help || (q.required ? '' : this.t.skip))}</p>
      <div class="sl-opts sl-opts--two${chips(q) ? ' sl-opts--chips' : ''}">${q.options.map((o) => option(q, o)).join('')}</div><p class="sl-error" id="e-${e(q.id)}"></p></fieldset>`;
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
    form.addEventListener('submit', (ev) => {
      ev.preventDefault(); this.collect(form, m);
      if (!this.valid(form, m)) return;
      if (this.step + 1 < this.rules.modules.length) { this.step++; this.renderStep(true); }
      // Nobody under 18 is asked for their details.
      else if (this.tpl && this.answers.age !== 'under18') this.renderDetails();
      else this.finish();
    });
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

  // The optional last step: name, email, age, gender and diet, sent with Shopify's customer form (see sections/sl-assessment.liquid).
  renderDetails(values = {}, error = '') {
    const { t } = this; const d = this.rules.details; const e = (v) => this.esc(v);
    const total = this.total;
    this.mark('details');
    const diets = this.rules.modules.flatMap((m) => m.questions).find((q) => q.id === 'diet').options;
    const v = { diet: this.answers.diet, ...values };
    const field = (id, label, input, help = '') => `<div class="sl-field" data-q="${id}"><label for="AssessDetails-${id}">${e(label)}</label>${help ? `<p class="sl-small" id="h-${id}">${e(help)}</p>` : ''}${input}<p class="sl-error" id="e-${id}"></p></div>`;
    const text = (id, attrs, cls = '') => `<input class="sl-input${cls}" id="AssessDetails-${id}" ${attrs} value="${e(v[id] || '')}" aria-describedby="${id === 'age' ? 'h-age ' : ''}e-${id}">`;
    const pick = (id, label, opts, help = '') => `<fieldset class="sl-field" data-q="${id}" aria-describedby="${help ? `h-${id} ` : ''}e-${id}"><legend>${e(label)}</legend>${help ? `<p class="sl-small" id="h-${id}">${e(help)}</p>` : ''}
      <div class="sl-opts sl-opts--two sl-opts--chips">${opts.map(([val, lab]) => `<label class="sl-opt"><input type="radio" name="sl_${id}" value="${e(val)}"${v[id] === val ? ' checked' : ''}><span>${e(lab)}</span></label>`).join('')}</div><p class="sl-error" id="e-${id}"></p></fieldset>`;
    const form = this.tpl.content.querySelector('form').cloneNode(true);
    form.noValidate = true;
    form.querySelector('[data-posted]')?.remove();
    form.insertAdjacentHTML('beforeend', `
      <div class="sl-progress"><span>${e(this.fill(t.step, { n: total, total }))} · ${e(t.details_step)}</span><div class="sl-progress__bar" aria-hidden="true"><span style="width:100%"></span></div></div>
      <div><h2 class="sl-h2" tabindex="-1" data-focus>${e(t.details_title)}</h2><p>${e(t.details_intro)}</p></div>
      ${error ? `<p class="sl-error sl-details__error" role="alert">${e(error)}</p>` : ''}
      <div class="sl-inline">${field('name', t.d_name, text('name', 'type="text" name="contact[first_name]" autocomplete="name" maxlength="80"'))}${field('email', t.d_email, text('email', 'type="email" name="contact[email]" autocomplete="email" spellcheck="false" autocapitalize="off"'))}</div>
      ${field('age', t.d_age, text('age', 'type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" autocomplete="off"', ' sl-input--age'), t.d_age_help)}
      ${pick('gender', t.d_gender, d.genders.map((g) => [g, g]))}
      ${pick('diet', t.d_diet, diets.map((o) => [o.value, o.label]), this.answers.diet ? t.d_diet_help : '')}
      <div class="sl-field" data-q="consent"><label class="sl-opt sl-opt--consent"><input type="checkbox" name="sl_consent" aria-describedby="e-consent"${v.consent ? ' checked' : ''}><span>${e(t.d_consent)}</span></label><p class="sl-error" id="e-consent"></p>
        <p class="sl-small">${e(t.d_never)}${this.ctx.privacy ? ` <a href="${e(this.ctx.privacy)}">${e(t.d_privacy)}</a>` : ''}</p></div>
      <div class="sl-actions sl-actions--details"><button type="submit" class="button">${e(t.d_save)}</button><button type="button" class="button button--secondary" data-back>${e(t.back)}</button><button type="button" class="button button--secondary" data-skip>${e(t.d_skip)}</button></div>`);
    this.stage.replaceChildren(form);
    form.addEventListener('input', (ev) => { const box = ev.target.closest('[data-q]'); if (box) box.querySelector('.sl-error').textContent = ''; });
    form.addEventListener('change', (ev) => { const box = ev.target.closest('[data-q]'); if (box) box.querySelector('.sl-error').textContent = ''; });
    form.querySelector('[data-back]').addEventListener('click', () => { this.step = this.rules.modules.length - 1; this.renderStep(true); });
    form.querySelector('[data-skip]').addEventListener('click', () => this.finish());
    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const val = { name: form.elements['contact[first_name]'].value.trim(), email: form.elements['contact[email]'].value.trim(), age: form.querySelector('#AssessDetails-age').value.trim(),
        gender: form.querySelector('[name="sl_gender"]:checked')?.value, diet: form.querySelector('[name="sl_diet"]:checked')?.value, consent: form.elements.sl_consent.checked };
      const bad = {
        name: !val.name && t.d_need,
        email: !val.email ? t.d_need : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.email) && t.d_email_bad,
        age: !val.age ? t.d_need : !/^\d+$/.test(val.age) || +val.age < 18 || +val.age > 120 ? t.d_age_range : '',
        gender: !val.gender && t.d_need, diet: !val.diet && t.d_need, consent: !val.consent && t.d_need_consent };
      let first = null;
      for (const [k, msg] of Object.entries(bad)) {
        const box = form.querySelector(`[data-q="${k}"]`); box.querySelector('.sl-error').textContent = msg || '';
        const input = box.querySelector('input'); if (input.type !== 'radio') input.toggleAttribute('aria-invalid', !!msg);
        if (msg && !first) first = input;
      }
      const tags = !first && window.SLEngine.detailTags(this.rules, this.answers, val);
      if (!tags) { first?.focus(); this.say(Object.values(bad).find(Boolean) || t.d_need); return; }
      form.elements['contact[tags]'].value = tags;
      try { sessionStorage.setItem('sl-assessment', JSON.stringify({ answers: this.answers, values: val })); } catch {}
      form.querySelector('button[type=submit]').disabled = true;
      HTMLFormElement.prototype.submit.call(form);
    });
    this.focusHeading();
  }

  finish({ thanks = '' } = {}) {
    this.mark('result');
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
      ${thanks ? `<p class="sl-note sl-details__done" role="status">${e(this.fill(t.d_saved, { name: thanks }))}</p>` : ''}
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
