// Writes snippets/sl-range-data.liquid from the catalogue. The theme uses it to show the range while the products are still drafts.
import fs from 'node:fs';
import { products } from './catalogue.mjs';
const bad = [];
const rows = products().map((p) => {
  const row = [p.handle, p.title, Math.round(Number(p.price) * 100), p.type, p.net_quantity, p.picture, p.picture_alt, p.short_description, p.fields.servings_per_pack || 0];
  for (const v of row) if (/[|~<>{}%]/.test(String(v))) bad.push(`${p.handle}: "${v}" has a character the theme file cannot hold`);
  for (const w of [400, 800, 1400]) if (!fs.existsSync(new URL(`../../assets/sl-img-${p.picture}-${w}.webp`, import.meta.url))) bad.push(`${p.handle}: no ${w}px picture called ${p.picture}`);
  return `~${row.join('|')}`;
});
if (bad.length) { console.error('Range not copied:\n- ' + bad.join('\n- ')); process.exit(1); }
fs.writeFileSync(new URL('../../snippets/sl-range-data.liquid', import.meta.url), `{%- comment -%}Generated from backend/catalogue/products.json by npm run sync-range. Do not edit. Order: handle, name, price in paise, type, net quantity, picture, picture description, short description, servings per pack.{%- endcomment -%}\n${rows.join('\n')}\n`);
console.log(`Copied ${rows.length} products to the theme.`);
