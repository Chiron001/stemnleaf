import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
const load = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
const plain = (v) => JSON.parse(JSON.stringify(v));
const mod = { exports: {} };
vm.runInNewContext(load('../../assets/sl-assessment-engine.js'), { module: mod, self: undefined });
const { evaluate, savable, detailTags } = mod.exports;
const real = JSON.parse(load('../assessment-rules.json'));
const handles = Object.keys(real.products.items);
// The real rules, as they will be once every label has been checked.
const rules = plain(real);
for (const i of Object.values(rules.products.items)) i.label_checked = true;
const base = { goal: 'variety', diet: 'vegetarian', allergies: ['none'], age: '18to64', safety: ['none'], wants_products: 'yes', budget: 'any', format: ['any'], current: ['none'] };
const prod = (o = {}) => ({ handle: 'moringa-powder', title: 'A', available: true, diet: ['vegan'], allergens: ['none'], costPerServing: 1000, servingsPerDay: 1, ...o });
const run = (a, p = [prod()], r = rules) => plain(evaluate(r, { ...base, ...a }, p));
const range = () => handles.map((handle) => prod({ handle, title: handle }));

test('a clean profile gets a product with a reason and limits', () => {
  const r = run({});
  assert.equal(r.products.length, 1);
  assert.ok(r.products[0].why && r.products[0].notes.length);
  assert.equal(r.products[0].monthlyCost, 30000);
});
for (const s of ['pregnant', 'medicine', 'condition', 'child', 'unwell', 'undisclosed']) {
  test(`safety answer "${s}" pauses products`, () => { const r = run({ safety: [s] }); assert.equal(r.status, 'paused'); assert.equal(r.products.length, 0); assert.ok(r.pauses.length); });
}
test('under 18 pauses products', () => assert.equal(run({ age: 'under18' }).status, 'paused'));
test('missing safety answers pause products', () => { assert.equal(run({ safety: undefined }).status, 'paused'); assert.equal(run({ age: undefined }).status, 'paused'); });
test('several safety answers list every reason', () => assert.equal(run({ safety: ['pregnant', 'medicine'] }).pauses.length, 2));
test('65 or over adds a note', () => assert.equal(run({ age: '65plus' }).products[0].notes.length, 2));
test('a declared allergy excludes the product', () => { const r = run({ allergies: ['nuts'] }, [prod({ allergens: ['nuts'] })]); assert.equal(r.products.length, 0); assert.equal(r.leftOut[0].reason, 'allergy'); assert.equal(r.noProductReason, 'fit'); });
test('an unknown allergy suggests nothing', () => assert.equal(run({ allergies: ['other', 'nuts'] }).noProductReason, 'allergy'));
test('missing allergen or diet data is never treated as safe', () => { for (const p of [prod({ allergens: null }), prod({ allergens: [] }), prod({ diet: null })]) assert.equal(run({}, [p]).leftOut[0].reason, 'unknown'); });
test('diet is respected', () => { assert.equal(run({ diet: 'vegan' }, [prod({ diet: ['vegetarian'] })]).leftOut[0].reason, 'diet'); assert.equal(run({ diet: 'eggetarian' }, [prod({ diet: ['contains_egg'] })]).products.length, 1); });
test('saying no to products gives none', () => assert.equal(run({ wants_products: 'no' }).noProductReason, 'declined'));
test('budget, format, current intake and stock are respected', () => {
  assert.equal(run({ budget: '300' }, [prod({ costPerServing: 1100 })]).leftOut[0].reason, 'budget');
  assert.equal(run({ budget: '300' }, [prod({ costPerServing: 0 })]).leftOut[0].reason, 'unknown');
  assert.equal(run({ format: ['tea'] }).leftOut[0].reason, 'format');
  assert.equal(run({ current: ['powder'] }).leftOut[0].reason, 'current');
  assert.equal(run({}, [prod({ available: false })]).leftOut[0].reason, 'stock');
});
test('never more than the product limit', () => assert.equal(run({}, range()).products.length, rules.products.max));
test('every combination gives two or three ideas', () => {
  const q = (id) => rules.modules.flatMap((m) => m.questions).find((x) => x.id === id).options.map((o) => o.value);
  for (const goal of q('goal')) for (const meals of [undefined, ...q('meals')]) for (const work of [undefined, ...q('work')]) for (const produce of [undefined, ...q('produce')]) for (const activity of [undefined, ...q('activity')]) {
    const n = run({ goal, meals, work, produce, activity }).suggestions.length;
    assert.ok(n >= 2 && n <= 3, `${n} ideas`);
  }
});
test('safety answers are never saved, and diet needs its own consent', () => {
  const a = { ...base, safety: ['pregnant'] };
  assert.equal(savable(a, { profile: false, sensitive: true }), null);
  const p = plain(savable(a, { profile: true })); assert.ok(!('safety' in p) && !('age' in p) && !('diet' in p) && !('allergies' in p));
  assert.ok('allergies' in plain(savable(a, { profile: true, sensitive: true })));
});

test('the rules cover exactly the six products', () => assert.deepEqual(handles.sort(), ['ashwagandha-powder', 'butterfly-pea-flower-tea', 'chamomile-tea', 'milk-thistle', 'moringa-powder', 'spirulina']));
test('today nothing is suggested, because no label has been checked', () => {
  assert.ok(Object.values(real.products.items).every((i) => i.label_checked === false));
  for (const goal of ['general', 'variety', 'convenience', 'active']) { const r = run({ goal }, range(), real); assert.equal(r.products.length, 0); assert.equal(r.noProductReason, 'unknown'); assert.ok(r.suggestions.length >= 2); }
  assert.equal(run({}, [], real).noProductReason, 'unknown');
});
test('a product without a rule is never suggested', () => assert.equal(run({}, [prod({ handle: 'something-new' })]).leftOut[0].reason, 'unlisted'));
for (const handle of handles) {
  test(`${handle}: every safety answer and under 18 stop it, even without the pause`, () => {
    const open = { ...rules, pauses: [] };
    for (const s of ['pregnant', 'medicine', 'condition', 'child', 'unwell', 'undisclosed']) assert.equal(run({ safety: [s] }, [prod({ handle })], open).leftOut[0].reason, 'safety');
    assert.equal(run({ age: 'under18' }, [prod({ handle })], open).leftOut[0].reason, 'safety');
    assert.equal(run({ goal: 'general' }, [prod({ handle })]).products.length, 1);
  });
}
test('the daisy family allergy leaves out chamomile and milk thistle only', () => {
  const r = run({ goal: 'general', allergies: ['daisy'] }, range());
  assert.deepEqual(r.leftOut.filter((p) => p.reason === 'allergy').map((p) => p.handle).sort(), ['chamomile-tea', 'milk-thistle']);
});
test('no product is offered for exercise', () => assert.equal(run({ goal: 'active' }, range()).noProductReason, 'fit'));

// The details form at the end of the assessment.
const form = { consent: true, age: '34', gender: 'Female', diet: 'eggetarian' };
test('the details form sends age, gender, diet, goal and the everyday answers as tags, never allergy or safety answers', () => {
  const tags = detailTags(real, { ...base, goal: 'general', allergies: ['milk'], safety: ['medicine'] }, form);
  assert.equal(tags, 'assessment, sl-gender:Female, sl-age:34, sl-diet:Vegetarian with eggs, sl-main_goal:Eat a bit better overall, sl-already_takes:None of these, sl-wants_products:Yes if something fits, sl-monthly_budget:No fixed limit, sl-formats:No preference');
  assert.ok(!/milk|medicine|safety|allerg|pregnan|condition/i.test(tags));
  const more = detailTags(real, { ...base, meals: 'late', work: 'shifts', activity: 'high', produce: 'low', current: ['tea', 'vitamins'], budget: '1500', format: ['powder', 'tea'] }, form).split(', ');
  for (const t of ['sl-meals:Late or unplanned', 'sl-work_day:Shifts or nights', 'sl-activity:Exercise or physical work most days', 'sl-fruit_veg:0 or 1 serving', 'sl-already_takes:Herbal tea most days', 'sl-already_takes:Vitamins or minerals', 'sl-monthly_budget:₹1500', 'sl-formats:Powder', 'sl-formats:Tea']) assert.ok(more.includes(t), t);
  assert.ok(!detailTags(real, { ...base, meals: undefined }, form).includes('sl-meals'), 'a skipped question sends no tag');
});
test('the details form sends nothing without consent, for under 18s, or with an unknown answer', () => {
  assert.equal(detailTags(real, base, { ...form, consent: false }), null);
  assert.equal(detailTags(real, { ...base, age: 'under18' }, form), null);
  for (const age of ['17', '121', '30.5', '', 'abc']) assert.equal(detailTags(real, base, { ...form, age }), null, age);
  assert.equal(detailTags(real, base, { ...form, gender: 'Other' }), null);
  assert.equal(detailTags(real, base, { ...form, diet: 'paleo' }), null);
});
test('every details answer matches a choice of the customer fields in Shopify, and no tag holds a comma', () => {
  const defs = Object.fromEntries(JSON.parse(load('../definitions/customer-metafields.json')).map((d) => [d.key, d]));
  assert.deepEqual(real.details.genders, defs.gender.choices);
  assert.deepEqual(Object.values(real.details.diet_saved).sort(), [...defs.diet.choices].sort());
  assert.deepEqual(Object.keys(real.details.diet_saved).sort(), real.modules.flatMap((m) => m.questions).find((q) => q.id === 'diet').options.map((o) => o.value).sort());
  const goals = real.modules.flatMap((m) => m.questions).find((q) => q.id === 'goal').options;
  assert.deepEqual(goals.map((o) => o.label), defs.main_goal.choices);
  for (const g of goals) for (const v of real.details.genders) for (const d of Object.keys(real.details.diet_saved)) {
    const tags = detailTags(real, { ...base, goal: g.value }, { consent: true, age: '40', gender: v, diet: d });
    assert.equal(tags.split(', ').length, 9, tags);
  }
});
test('every saved answer is a choice of its customer field, and no health question is saved', () => {
  const defs = Object.fromEntries(JSON.parse(load('../definitions/customer-metafields.json')).map((d) => [d.key, d]));
  const questions = real.modules.flatMap((m) => m.questions);
  for (const [id, key] of Object.entries(real.details.answers_saved)) {
    const q = questions.find((x) => x.id === id);
    assert.ok(q && defs[key], id);
    assert.equal(defs[key].type, q.type === 'multi' ? 'list.single_line_text_field' : 'single_line_text_field', key);
    assert.ok(defs[key].private, key + ' stays out of the storefront');
    for (const o of q.options) {
      const t = detailTags(real, { ...base, [id]: q.type === 'multi' ? [o.value] : o.value }, form).split(', ').find((x) => x.startsWith('sl-' + key + ':'));
      assert.ok(defs[key].choices.includes(t.slice(key.length + 4)), t);
    }
  }
  for (const id of ['allergies', 'safety', 'age']) assert.ok(!(id in real.details.answers_saved), id);
});
