import test from 'node:test';
import assert from 'node:assert/strict';
import { costPerServing, openFacts, products, read } from '../scripts/catalogue.mjs';
const list = products(), words = (s) => s.trim().split(/\s+/).length;
const range = { 'ashwagandha-powder': ['Ashwagandha Powder', 619, 'Powder'], 'butterfly-pea-flower-tea': ['Butterfly Pea Flower Tea', 609, 'Tea'], 'chamomile-tea': ['Chamomile Tea', 600, 'Tea'], 'milk-thistle': ['Milk Thistle', 1525, 'Powder'], 'moringa-powder': ['Moringa Powder', 534, 'Powder'], spirulina: ['Spirulina', 1225, 'Powder'] };

test('names, prices and types match the approved list', () => assert.deepEqual(Object.fromEntries(list.map((p) => [p.handle, [p.title, Number(p.price), p.type]])), range));
test('collections hold the right products', () => {
  const inside = (c) => list.filter((p) => p.collections.includes(c)).map((p) => p.handle);
  assert.equal(inside('all').length, 6);
  assert.deepEqual(inside('teas'), ['butterfly-pea-flower-tea', 'chamomile-tea']);
  assert.deepEqual(inside('daily-powders'), ['ashwagandha-powder', 'milk-thistle', 'moringa-powder', 'spirulina']);
  assert.deepEqual(read('catalogue/collections.json').map((c) => c.handle), ['all', 'teas', 'daily-powders']);
});
for (const p of list) test(`${p.handle}: lengths, standard line, questions and required fields`, () => {
  assert.ok(words(p.short_description) <= 20);
  assert.ok(words(p.description) >= 60 && words(p.description) <= 90, `${words(p.description)} words`);
  assert.ok(p.seo_title.length <= 60 && p.seo_description.length <= 155);
  assert.ok(p.descriptionHtml.endsWith('<p>Food supplement. Not a substitute for a balanced diet or medical advice.</p>'));
  assert.equal(p.fields.faq.length, 4);
  for (const k of ['serving_size', 'storage', 'shelf_life', 'allergen_statement', 'warnings', 'origin_note', 'evidence_note', 'ingredient_identity']) assert.ok(p.fields[k], k);
  assert.equal(p.fields.origin_note, '{{TO BE VERIFIED}}');
  assert.ok(!('latest_batch' in p.fields));
  for (const w of ['pregnant', 'breastfeeding', 'child', 'medicine', 'health condition', 'qualified professional']) assert.ok(p.fields.warnings.includes(w), w);
});
test('search titles and descriptions are all different', () => { for (const k of ['seo_title', 'seo_description']) assert.equal(new Set(list.map((p) => p[k])).size, 6); });
test('cost per serving is price divided by servings, and stays empty until the servings are known', () => {
  assert.equal(costPerServing('619.00', 25), '24.76'); assert.equal(costPerServing('1225.00', 36), '34.03'); assert.equal(costPerServing('619.00', null), null);
  assert.ok(list.every((p) => !p.fields.cost_per_serving && openFacts(p).includes('{{MISSING: servings per pack}}')));
  const [p] = products([{ ...read('catalogue/products.json')[0], to_confirm: { servings_per_pack: 25, storage: 'Keep dry.' } }]);
  assert.deepEqual(p.fields.cost_per_serving, { amount: '24.76', currency_code: 'INR' });
  assert.equal(p.fields.faq[2].answer, 'Keep dry.');
});
for (const e of read('catalogue/explainers.json')) test(`guide ${e.handle}: 120 to 160 words, four parts`, () => {
  const n = words(e.sections.map((s) => s[1]).join(' '));
  assert.ok(n >= 120 && n <= 160, `${n} words`);
  assert.deepEqual(e.sections.map((s) => s[0]), ['What it is', 'How it is commonly used', 'A preparation tip', 'A safety note']);
  assert.ok(range[e.product]);
});
