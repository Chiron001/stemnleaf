/*
 * Rules engine for the assessment. No network calls, no generative AI, no storage.
 * evaluate(rules, answers, products) returns a plain result object. Tested in backend/test/engine.test.mjs.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SLEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const list = (v) => (v == null || v === '' ? [] : Array.isArray(v) ? v : [v]);
  const matches = (when, answers) =>
    Object.entries(when || {}).every(([q, values]) => list(answers[q]).some((a) => values.includes(a)));

  function checkProduct(p, answers, rules) {
    const r = rules.products;
    const rule = r.items[p.handle];
    if (!rule) return 'unlisted';
    const not = rule.exclude;
    // A second check. These answers already stop every product before this point.
    if (list(answers.safety).some((s) => not.safety.includes(s)) || not.age.includes(answers.age)) return 'safety';
    if (list(answers.allergies).some((a) => not.allergies.includes(a))) return 'allergy';
    const allergens = list(p.allergens);
    const diet = list(p.diet);
    const wanted = list(answers.format).filter((f) => f !== 'any');
    // Missing data is never treated as safe.
    if (!rule.label_checked || !allergens.length || !diet.length) return 'unknown';
    if (list(answers.allergies).some((a) => a !== 'none' && allergens.includes(a))) return 'allergy';
    if (!diet.some((d) => (r.diet_accepts[answers.diet] || []).includes(d))) return 'diet';
    if (!p.available) return 'stock';
    if (!rule.goals.includes(answers.goal)) return 'goal';
    if (list(answers.current).includes(rule.type)) return 'current';
    if (wanted.length && !wanted.includes(rule.type)) return 'format';
    if (answers.budget && answers.budget !== 'any') {
      if (!p.costPerServing) return 'unknown';
      if (monthlyCost(p, rules) > Number(answers.budget) * 100) return 'budget';
    }
    return null;
  }
  const monthlyCost = (p, rules) => (p.costPerServing ? p.costPerServing * (p.servingsPerDay || 1) * rules.products.days_per_month : null);

  function evaluate(rules, answers, products) {
    const goal = rules.modules.flatMap((m) => m.questions).find((q) => q.id === 'goal').options.find((o) => o.value === answers.goal);
    const { min, max } = rules.suggestion_limits;
    const sorted = [...rules.suggestions].sort((a, b) => b.priority - a.priority).filter((s) => matches(s.when, answers));
    const specific = sorted.filter((s) => Object.keys(s.when).length).slice(0, max);
    const general = sorted.filter((s) => !Object.keys(s.when).length).slice(0, Math.max(0, min - specific.length));
    const pauses = rules.pauses.filter((p) => matches(p.when, answers));
    // The safety questions must be answered. No answer is treated the same as a pause.
    const unanswered = !list(answers.safety).length || !answers.age;
    const result = {
      version: rules.version,
      goal: answers.goal,
      goalSummary: goal ? goal.summary : '',
      suggestions: [...specific, ...general],
      status: 'ok', pauses: [], products: [], leftOut: [], noProductReason: null,
    };
    if (pauses.length || unanswered) {
      result.status = 'paused';
      result.pauses = pauses.length ? pauses : rules.pauses.filter((p) => p.id === 'undisclosed');
      return result;
    }
    if (answers.wants_products !== 'yes') { result.noProductReason = 'declined'; return result; }
    if (list(answers.allergies).includes('other') || !list(answers.allergies).length) { result.noProductReason = 'allergy'; return result; }
    const fit = [];
    for (const p of products || []) {
      const reason = checkProduct(p, answers, rules);
      if (reason) result.leftOut.push({ handle: p.handle, title: p.title, reason });
      else fit.push(p);
    }
    fit.sort((a, b) => (monthlyCost(a, rules) ?? Infinity) - (monthlyCost(b, rules) ?? Infinity));
    const notes = [rules.products.always_note];
    if (answers.age === '65plus') notes.unshift(rules.products.older_adult_note);
    result.products = fit.slice(0, rules.products.max).map((p) => ({ ...p, why: rules.products.goal_reasons[answers.goal], notes, monthlyCost: monthlyCost(p, rules) }));
    // Say so when nothing could be checked, instead of claiming that nothing fits.
    if (!result.products.length) result.noProductReason = result.leftOut.every((p) => ['unknown', 'unlisted'].includes(p.reason)) ? 'unknown' : 'fit';
    return result;
  }

  // What may be saved, given the consent choices. Safety answers are never included.
  function savable(answers, consent) {
    if (!consent.profile) return null;
    const keep = ['goal', 'meals', 'work', 'activity', 'produce', 'current', 'wants_products', 'budget', 'format'];
    if (consent.sensitive) keep.push('diet', 'allergies');
    return Object.fromEntries(keep.filter((k) => answers[k] != null && answers[k] !== '').map((k) => [k, answers[k]]));
  }

  // The customer tags the details form sends to Shopify: name and email go in their own fields, these carry the rest.
  // Only age, gender, diet and goal. Never the safety, allergy or habit answers. Nothing for anyone under 18.
  function detailTags(rules, answers, form) {
    const d = rules.details;
    const age = Number(form.age);
    if (answers.age === 'under18' || !form.consent) return null;
    if (!Number.isInteger(age) || age < 18 || age > 120) return null;
    if (!d.genders.includes(form.gender) || !d.diet_saved[form.diet]) return null;
    const questions = rules.modules.flatMap((m) => m.questions);
    const goal = questions.find((q) => q.id === 'goal').options.find((o) => o.value === answers.goal);
    // A comma would split a tag in two: 1,500 becomes 1500, any other comma a space.
    const tag = (k, v) => `sl-${k}:${String(v).replace(/(\d),(?=\d)/g, '$1').replace(/,/g, ' ').replace(/\s+/g, ' ').trim()}`;
    // The everyday answers listed in rules.details.answers_saved, one tag per chosen option, as its label. Allergy and safety answers never.
    const saved = Object.entries(d.answers_saved || {}).flatMap(([id, key]) => {
      const q = questions.find((x) => x.id === id);
      if (!q || answers[id] == null) return [];
      return [].concat(answers[id]).map((v) => q.options.find((o) => o.value === v)).filter(Boolean).map((o) => tag(key, o.label));
    });
    return ['assessment', tag('gender', form.gender), tag('age', age), tag('diet', d.diet_saved[form.diet]), ...(goal ? [tag('main_goal', goal.label)] : []), ...saved].join(', ');
  }
  return { evaluate, savable, matches, detailTags };
});
