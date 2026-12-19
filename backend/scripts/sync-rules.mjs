// Copies assessment-rules.json into the theme, after checking that every rule points at a real question and answer.
import fs from 'node:fs';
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
if (problems.length) { console.error('Rules not copied:\n- ' + problems.join('\n- ')); process.exit(1); }
const { how_to_edit, ...live } = rules;
const body = JSON.stringify(live).replace(/</g, '\\u003c');
if (/\{[{%]/.test(body)) { console.error('Rules not copied: text contains Liquid tags.'); process.exit(1); }
fs.writeFileSync(new URL('../snippets/sl-assessment-rules.liquid', dir), `{%- comment -%}Generated from backend/assessment-rules.json by npm run sync-rules. Do not edit.{%- endcomment -%}\n${body}\n`);
console.log(`Copied rules ${rules.version} (${rules.status}).`);
