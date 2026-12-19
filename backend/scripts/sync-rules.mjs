// Copies assessment-rules.json into the theme, after checking that every rule points at a real question and answer.
import fs from 'node:fs';
import { read } from './catalogue.mjs';
const dir = new URL('..', import.meta.url);
const rules = JSON.parse(fs.readFileSync(new URL('assessment-rules.json', dir), 'utf8'));
const answers = new Map(rules.modules.flatMap((m) => m.questions).map((q) => [q.id, new Set(q.options.map((o) => o.value))]));
const problems = [];
for (const r of [...rules.pauses, ...rules.suggestions]) {
  for (const [q, values] of Object.entries(r.when)) {
    if (!answers.has(q)) problems.push(`${r.id}: unknown question "${q}"`);
    else for (const v of values) if (!answers.get(q).has(v)) problems.push(`${r.id}: "${v}" is not an answer to "${q}"`);
  }
}
for (const g of answers.get('goal')) if (!rules.products.goal_reasons[g]) problems.push(`no goal_reasons text for "${g}"`);
for (const d of answers.get('diet')) if (!rules.products.diet_accepts[d]) problems.push(`no diet_accepts list for "${d}"`);
// Every safety answer except "none" must pause products.
const paused = new Set(rules.pauses.flatMap((p) => p.when.safety || []));
for (const s of answers.get('safety')) if (s !== 'none' && !paused.has(s)) problems.push(`safety answer "${s}" does not pause products`);
// The rules must cover exactly the products in the catalogue, and every product must carry the full safety screen.
const range = new Map(read('catalogue/products.json').map((p) => [p.handle, p])), items = rules.products.items;
for (const h of range.keys()) if (!items[h]) problems.push(`no product rule for "${h}"`);
for (const [h, r] of Object.entries(items)) {
  const p = range.get(h);
  if (!p) { problems.push(`product rule "${h}" is not in the catalogue`); continue; }
  if (r.type !== p.type.toLowerCase()) problems.push(`${h}: type "${r.type}" does not match the catalogue`);
  for (const g of r.goals) if (!answers.get('goal').has(g)) problems.push(`${h}: unknown goal "${g}"`);
  for (const a of r.exclude.allergies) if (!answers.get('allergies').has(a)) problems.push(`${h}: unknown allergy "${a}"`);
  for (const s of answers.get('safety')) if (s !== 'none' && !r.exclude.safety.includes(s)) problems.push(`${h}: safety answer "${s}" does not exclude it`);
  if (!r.exclude.age.includes('under18')) problems.push(`${h}: under 18 does not exclude it`);
  if (/daisy family/i.test(p.check_first) && !r.exclude.allergies.includes('daisy')) problems.push(`${h}: belongs to the daisy family but does not exclude that allergy`);
  const c = p.to_confirm;
  if (r.label_checked && !(c.allergens?.length && c.diet_tags?.length && c.label_warnings)) problems.push(`${h}: label_checked is true, but the catalogue has no allergens, diet mark or warnings`);
}
if (problems.length) { console.error('Rules not copied:\n- ' + problems.join('\n- ')); process.exit(1); }
const { how_to_edit, ...live } = rules;
const body = JSON.stringify(live).replace(/</g, '\\u003c');
if (/\{[{%]/.test(body)) { console.error('Rules not copied: text contains Liquid tags.'); process.exit(1); }
fs.writeFileSync(new URL('../snippets/sl-assessment-rules.liquid', dir), `{%- comment -%}Generated from backend/assessment-rules.json by npm run sync-rules. Do not edit.{%- endcomment -%}\n${body}\n`);
console.log(`Copied rules ${rules.version} (${rules.status}).`);
