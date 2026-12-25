// Limits that Shopify checks on upload. A theme file that breaks one is refused.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../', import.meta.url));
const json = (s) => JSON.parse(s.replace(/^\s*\/\*[\s\S]*?\*\//, ''));
const schemas = new Map(fs.readdirSync(root + 'sections').filter((f) => f.endsWith('.liquid')).map((f) => [f.replace('.liquid', ''), json(fs.readFileSync(`${root}sections/${f}`, 'utf8').match(/\{%-?\s*schema\s*-?%\}([\s\S]*?)\{%-?\s*endschema/)?.[1] || '{}')]));

test('option labels have at most 50 characters and every select default is an option', () => {
  for (const [name, schema] of schemas) for (const group of [schema, ...(schema.blocks || [])]) for (const s of group.settings || []) {
    for (const o of s.options || []) assert.ok(o.label.startsWith('t:') || o.label.length <= 50, `${name} ${s.id}: "${o.label}"`);
    if (s.type === 'select' && s.default !== undefined) assert.ok(s.options.some((o) => o.value === s.default), `${name} ${s.id}`);
  }
});
test('every block on a page exists in its section, and no section holds too many', () => {
  const files = ['sections', 'templates', 'templates/metaobject'].flatMap((d) => fs.readdirSync(root + d).filter((f) => f.endsWith('.json')).map((f) => `${d}/${f}`));
  for (const f of files) for (const [id, s] of Object.entries(json(fs.readFileSync(root + f, 'utf8')).sections)) {
    const schema = schemas.get(s.type), blocks = Object.entries(s.blocks || {});
    assert.ok(schema, `${f}: no section called ${s.type}`);
    assert.ok(blocks.length <= (schema.max_blocks || 50), `${f} ${id}: ${blocks.length} blocks`);
    assert.deepEqual([...(s.block_order || [])].sort(), blocks.map(([b]) => b).sort(), `${f} ${id}: block order`);
    for (const [b, x] of blocks) {
      // An app's block (shopify://apps/...) is allowed where the section takes @app blocks; the app owns its settings.
      if (x.type.startsWith('shopify://apps/')) { assert.ok((schema.blocks || []).some((d) => d.type === '@app'), `${f} ${id}: app block ${b} in a section without @app`); continue; }
      const def = (schema.blocks || []).find((d) => d.type === x.type);
      assert.ok(def, `${f} ${id}: block ${b} has the unknown type ${x.type}`);
      for (const set of def.settings || []) if (set.type === 'select' && x.settings?.[set.id] !== undefined) assert.ok(set.options.some((o) => o.value === x.settings[set.id]), `${f} ${b}: ${set.id}`);
    }
  }
});
test('every routine tag on a product has a tab on the home page, and every tab has a product', () => {
  const data = json(fs.readFileSync(root + 'backend/catalogue/products.json', 'utf8'));
  const used = new Set((Array.isArray(data) ? data : data.products).flatMap((p) => p.tags || []).filter((t) => t.startsWith('routine-')));
  const tabs = Object.values(json(fs.readFileSync(root + 'templates/index.json', 'utf8')).sections).filter((s) => s.type === 'sl-routine').flatMap((s) => Object.values(s.blocks).map((b) => b.settings.tag));
  assert.deepEqual([...used].sort(), [...tabs].sort());
});
