// Looks for wording this brand must never use, and for leftover dummy products. Checks the whole repository, or the store with --store.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
const root = new URL('../../', import.meta.url);
const not = (s) => new RegExp(s, 'i');
const rules = {
  organic: not('\\borganic(ally)?\\b'), 'clinically proven': not('clinical(ly)?[\\s-]+proven'), 'science-backed': not('(science|scientifically)[\\s-]+(backed|proven)|backed by science'),
  detox: not('\\bdetox'), cleanse: not('\\bcleans(e|es|ed|ing)\\b'), immunity: not('\\bimmun(e|ity)\\b'), liver: not('\\blivers?\\b'), stress: not('stress[\\s-]+(relief|reliever|buster|free)|\\brelieves? stress|reduces? stress'),
  sleep: not('sleep[\\s-]+aid|better sleep|\\b(aids|improves) sleep'), 'weight loss': not('weight[\\s-]+loss|lose weight|slimming'), 'fat burn': not('fat[\\s-]+burn|burns? fat'), energy: not('energy[\\s-]+boost|boosts? energy'),
  'anti-ageing': not('anti[\\s-]?ag(e?)ing'), 'doctor recommended': not('doctor[\\s-]+recommended|recommended by doctors'), Himalayan: not('himalaya'), cure: not('\\b(cures?|treats|heals?|prevents?) (disease|illness|diabetes|cancer|infection|anxiety|inflammation)'),
  'dummy product': not('sample[:\\s-]+(hero|everyday|discovery|routine|botanical|leaf)|hero[\\s-]botanical|everyday[\\s-]nutrition[\\s-]tea|discovery[\\s-]trial|routine[\\s-]bundle|trial[\\s-]pack|\\bSL-HBP'),
  Nepal: not('\\bnepal'),
};
// Dawn's own files use "energy" and the like in no claim. Only these files may name the words, because they list or forbid them.
const allowed = new Set(['backend/scripts/check-claims.mjs']);
// The user's brief of 21 December 2026 chose this tagline and the word "superfood". On 22 December the user put "backed by science." among the
// home hero's turning words (heading_flip in templates/index.json). "Backed by science" stays banned everywhere else.
const approved = /superfoods(,| ·) backed by science|(?<="heading_flip": "[^"]*)backed by science/gi;
const hits = [];
const look = (where, raw) => { const text = raw.replace(approved, 'the approved tagline'); for (const [name, re] of Object.entries(rules)) { const m = re.exec(text); if (m) hits.push(`${where}: ${name}: "${text.slice(Math.max(0, m.index - 30), m.index + 50).replace(/\s+/g, ' ')}"`); } };
if (process.argv.includes('--store')) {
  const { gql } = await import('./shopify.mjs');
  const d = gql(`{products(first:250){nodes{handle title descriptionHtml productType tags seo{title description} metafields(first:50){nodes{key value}}}} collections(first:100){nodes{handle title descriptionHtml seo{title description}}}
    pages(first:100){nodes{handle title body}} articles(first:100){nodes{handle title body summary}} menus(first:50){nodes{handle title items{title url}}} metaobjects:metaobjectDefinitions(first:50){nodes{type name description metaobjects(first:100){nodes{handle capabilities{publishable{status}} fields{key value}}}}}
    metafieldDefinitions(first:100,ownerType:PRODUCT,namespace:"stem_leaf"){nodes{key name description validations{name value}}}}`);
  for (const [kind, { nodes }] of Object.entries(d)) for (const n of nodes) {
    if (kind === 'metaobjects') { const { metaobjects, ...def } = n; look(`store ${n.type}`, JSON.stringify(def)); for (const m of metaobjects.nodes) if (m.capabilities.publishable?.status !== 'DRAFT') look(`store ${n.type} ${m.handle}`, JSON.stringify(m)); continue; }
    look(`store ${kind} ${n.handle || n.key}`, JSON.stringify(n));
  }
  console.log(`Checked the store: ${Object.entries(d).map(([k, v]) => `${v.nodes.length} ${k}`).join(', ')}.`);
} else {
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' }).split('\n').filter((f) => f && !allowed.has(f) && !/\.(webp|png|jpe?g|ico|woff2?)$|package-lock|^tools\/preview\/vendor/.test(f) && fs.existsSync(new URL(f, root)));
  for (const f of files) { look(f, f); fs.readFileSync(new URL(f, root), 'utf8').split('\n').forEach((l, i) => look(`${f}:${i + 1}`, l)); }
  console.log(`Checked ${files.length} files.`);
}
console.log(hits.length ? `${hits.length} to fix:\n${hits.join('\n')}` : 'No banned wording and no dummy products.');
process.exitCode = hits.length ? 1 : 0;
