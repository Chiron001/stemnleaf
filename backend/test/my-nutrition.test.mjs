// The sums on the My nutrition page (assets/sl-my-nutrition.js), with the products' values as they are in Shopify (fixtures/my-nutrition.json).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../', import.meta.url));
const data = JSON.parse(fs.readFileSync(new URL('./fixtures/my-nutrition.json', import.meta.url), 'utf8'));

// Load the page script as the browser does, and take the class it defines.
let Page;
vm.runInThisContext(`(function (HTMLElement, customElements) {${fs.readFileSync(root + 'assets/sl-my-nutrition.js', 'utf8')}
})`)(class {}, { get: () => undefined, define: (_, c) => { Page = c; } });
const { tally, show, packGrams } = Page;

// An order as the section prints it: each line carries its product's pack weight and values, or product null when it was deleted.
const KEYS = ['energy_kcal', 'protein_g', 'carbohydrate_g', 'total_sugars_g', 'added_sugars_g', 'dietary_fibre_g', 'total_fat_g', 'saturated_fat_g', 'trans_fat_g', 'sodium_mg'];
const handles = Object.keys(data.products);
const line = ([h, qty, title], over = {}) => {
  if (!h) return { product: null, title, qty, pack: null, values: {} };
  const f = { ...data.products[h], ...over };
  return { product: handles.indexOf(h) + 1, title: h, qty, pack: f.net_quantity, values: Object.fromEntries(KEYS.map((k) => [k, f[k] ?? null])) };
};
const order = (o) => ({ id: o.id, status: o.financial_status, cancelled: o.cancelled, lines: o.lines.map((l) => line(l)) });
const of = (name) => data.customers[name].orders.map(order);
const shown = (r) => Object.fromEntries(KEYS.map((k) => [k, r.totals[k].known ? show(r.totals[k].sum) : null]));

test('2 Moringa + 1 Spirulina: 111.7 g protein, 930 kcal, 1,088 mg sodium', () => {
  const s = shown(tally(of('pair')));
  assert.equal(s.protein_g, '111.7');
  assert.equal(s.energy_kcal, '930');
  assert.equal(s.sodium_mg, '1,088');
  assert.equal(s.dietary_fibre_g, '42'); // 2 × 19.2 + 3.6 = 42.0
  assert.equal(s.total_fat_g, '12.3'); // 2 × 2.3 + 7.72 = 12.32
  assert.equal(s.trans_fat_g, '0'); // 0 is a value, not unknown
});

test('only paid orders count; cancelled, refunded and unpaid ones are left out; a part refund is flagged', () => {
  const r = tally(of('mixed'));
  assert.equal(r.counted, 4); // 2001, 2005 (part refunded), 2006 (deleted product), 2007 (teas)
  assert.equal(r.skipped, 3); // 2002 cancelled, 2003 refunded, 2004 pending
  assert.equal(r.partial, true);
  const s = shown(r);
  assert.equal(s.protein_g, '115.7'); // 111.67 + ashwagandha 4.0
  assert.equal(s.energy_kcal, '1,175'); // 930 + 245
  assert.equal(r.packs, 4); // 2 moringa, 1 spirulina, 1 ashwagandha: the teas and the deleted product are not counted
});

test('empty values are not counted as zero, and the products are listed as not counted yet', () => {
  const r = tally(of('teas'));
  assert.equal(r.counted, 1);
  assert.equal(r.packs, 0);
  assert.ok(KEYS.every((k) => r.totals[k].known === 0));
  assert.deepEqual(r.missing.map((m) => [m.title, m.reason, m.packs]), [['butterfly-pea-flower-tea', 'values', 1], ['chamomile-tea', 'values', 1]]);
  const mixed = tally(of('mixed')).missing.map((m) => [m.title, m.reason, m.packs]);
  assert.deepEqual(mixed, [['butterfly-pea-flower-tea', 'values', 1], ['chamomile-tea', 'values', 2], ['Tulsi Leaf Powder', 'gone', 1]]);
});

test('a product with some values counts those, and lists the missing ones', () => {
  const r = tally([{ id: 1, status: 'paid', cancelled: false, lines: [line(['moringa-powder', 1], { sodium_mg: null }), line(['spirulina', 1])] }]);
  assert.equal(show(r.totals.sodium_mg.sum), '1,048');
  assert.equal(r.totals.sodium_mg.gaps, 1);
  assert.equal(show(r.totals.protein_g.sum), '84.6'); // 27.1 + 57.47 = 84.57
  assert.deepEqual(r.missing.map((m) => [m.title, m.reason, m.keys]), [['moringa-powder', 'some', ['sodium_mg']]]);
});

test('no orders that count: nothing is added up', () => {
  const r = tally(of('skipped'));
  assert.equal(r.counted, 0);
  assert.equal(r.skipped, 2);
  assert.equal(tally([]).counted, 0);
});

test('more than 20 orders: every page is added, and an order seen twice counts once', () => {
  const many = Array.from({ length: data.many.count }, (_, i) => ({ id: 5000 + i, financial_status: 'paid', cancelled: false, lines: [data.many.every_order, ...((i + 1) % 5 === 0 ? [data.many.every_fifth_order_also] : [])] })).map(order);
  const r = tally([...many, many[19]]); // order 20 again, as if it moved from page 1 to page 2 while the pages loaded
  assert.equal(r.counted, 45);
  assert.equal(r.packs, 54); // 45 moringa + 9 spirulina
  const s = shown(r);
  assert.equal(s.protein_g, '1,736.7'); // 45 × 27.1 + 9 × 57.47 = 1,736.73
  assert.equal(s.energy_kcal, '17,010');
  assert.equal(s.sodium_mg, '10,332'); // 45 × 20 + 9 × 1,048
});

test('pack weights: grams and kilograms are read, anything unclear is not', () => {
  const g = (t) => { const v = packGrams(t); return v === null ? null : Number(v / 10n ** 9n); };
  assert.equal(g('100 g'), 100);
  assert.equal(g('30g'), 30);
  assert.equal(g('1 kg'), 1000);
  assert.equal(g('1,000 g'), 1000);
  assert.equal(g('250 ml'), null);
  assert.equal(g('2 x 50 g'), null);
  assert.equal(g(''), null);
  assert.equal(g(null), null);
  const r = tally([{ id: 1, status: 'paid', cancelled: false, lines: [line(['moringa-powder', 1], { net_quantity: 'one pack' })] }]);
  assert.deepEqual(r.missing.map((m) => m.reason), ['pack']);
  assert.equal(r.packs, 0);
});

test('full precision until the end, then rounded half up to 1 decimal place', () => {
  // One 100 g pack at 0.15 and 0.05 per 100 g: exactly 0.15 and 0.05, so they round up to 0.2 and 0.1.
  const r = tally([{ id: 1, status: 'paid', cancelled: false, lines: [line(['moringa-powder', 1], { protein_g: '0.15', energy_kcal: '0.05', net_quantity: '100 g' })] }]);
  assert.equal(show(r.totals.protein_g.sum), '0.2');
  assert.equal(show(r.totals.energy_kcal.sum), '0.1');
  const third = tally([{ id: 1, status: 'paid', cancelled: false, lines: [line(['moringa-powder', 3], { protein_g: '0.1', net_quantity: '33.3333 g' })] }]);
  assert.equal(show(third.totals.protein_g.sum), '0.1'); // 0.0999999, not 0
});
