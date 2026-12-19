import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { costPerServing, openFacts, products, read } from '../scripts/catalogue.mjs';
const root = fileURLToPath(new URL('../../', import.meta.url));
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
  assert.ok(p.fields.nutrition_note, 'says where the nutrition values come from');
  assert.ok(!('latest_batch' in p.fields));
  for (const w of ['pregnant', 'breastfeeding', 'child', 'medicine', 'health condition', 'qualified professional']) assert.ok(p.fields.warnings.includes(w), w);
});
test('search titles and descriptions are all different', () => { for (const k of ['seo_title', 'seo_description']) assert.equal(new Set(list.map((p) => p[k])).size, 6); });
// Pack, serving, servings in a pack and cost per serving, as supplied on 20 December 2026.
const supplied = { 'ashwagandha-powder': ['100 g', '½ teaspoon (1.5 g)', 66, '9.38'], 'butterfly-pea-flower-tea': ['30 g', '5 to 6 flowers (1 g)', 30, '20.30'], 'chamomile-tea': ['30 g', '1 teaspoon (1.5 g)', 20, '30.00'], 'milk-thistle': ['100 g', '1 teaspoon (3 g)', 33, '46.21'], 'moringa-powder': ['100 g', '1 teaspoon (3 g)', 33, '16.18'], spirulina: ['100 g', '1 teaspoon (3 g)', 33, '37.12'] };
test('pack sizes, servings and cost per serving match the supplied table', () => {
  assert.deepEqual(Object.fromEntries(list.map((p) => [p.handle, [p.net_quantity, p.fields.serving_size, p.fields.servings_per_pack, p.fields.cost_per_serving.amount]])), supplied);
  for (const p of list) { // The words and the servings must agree with the pack size.
    for (const k of ['description', 'faq_what', 'seo_title', 'seo_description']) for (const size of p[k].match(/\d+ g\b/g) || []) assert.equal(size, p.net_quantity, `${p.handle} ${k}`);
    assert.equal(p.fields.servings_per_pack, Math.floor(parseFloat(p.net_quantity) / Number(p.fields.serving_size.match(/([\d.]+) g\)/)[1])));
  }
});
test('no placeholder is left in a product, a guide or the theme text', () => {
  for (const p of list) assert.deepEqual(openFacts(p), [], p.handle);
  const files = ['backend/content/content.json', 'backend/catalogue/explainers.json', 'backend/catalogue/products.json', 'backend/assessment-rules.json', 'snippets/sl-range-data.liquid', 'locales/en.default.json', ...fs.readdirSync(root + 'templates').filter((f) => f.endsWith('.json')).map((f) => 'templates/' + f)];
  for (const f of files) assert.ok(!/PLACEHOLDER|MISSING:|TO BE VERIFIED|REPORT PENDING/.test(fs.readFileSync(root + f, 'utf8')), f);
});
test('cost per serving stays empty until the servings are known', () => { assert.equal(costPerServing('619.00', null), null); assert.equal(costPerServing('619.00', 0), null); });
test('test values for the legal facts stay off a live theme', () => {
  const now = JSON.parse(fs.readFileSync(root + 'config/settings_data.json', 'utf8').replace(/^\s*\/\*[\s\S]*?\*\//, '')).current;
  if (now.sl_care_phone === '+91 00000 00000' || now.sl_grievance_name === 'Test Officer' || now.sl_fssai === '1220012536889') assert.equal(now.sl_test_facts, true, 'tick "These are test values"');
  if (now.sl_test_facts !== true) assert.match(now.sl_fssai || '', /^\d{14}$/, 'an FSSAI licence number has 14 digits');
});
for (const e of read('catalogue/explainers.json')) test(`guide ${e.handle}: 120 to 160 words, four parts`, () => {
  const n = words(e.sections.map((s) => s[1]).join(' '));
  assert.ok(n >= 120 && n <= 160, `${n} words`);
  assert.deepEqual(e.sections.map((s) => s[0]), ['What it is', 'How it is commonly used', 'A preparation tip', 'A safety note']);
  assert.ok(range[e.product]);
});
