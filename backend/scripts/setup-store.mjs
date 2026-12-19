// Adds the data definitions. Safe to run again: anything that already exists is left alone.
import { gql, mutate, read } from './shopify.mjs';
const NS = 'stem_leaf';
const refs = (f, ids) => [
  ...(f.choices ? [{ name: 'choices', value: JSON.stringify(f.choices) }] : []),
  ...(f.references ? [{ name: 'metaobject_definition_id', value: ids[f.references] }] : []),
];
const now = gql(`query($ns:String!){metaobjectDefinitions(first:100){nodes{id type}} metafieldDefinitions(first:100,ownerType:PRODUCT,namespace:$ns){nodes{key}}}`, { ns: NS });
const ids = Object.fromEntries(now.metaobjectDefinitions.nodes.map((d) => [d.type, d.id]));
for (const d of read('definitions/metaobjects.json')) {
  if (ids[d.type]) { console.log(`exists  ${d.type}`); continue; }
  const definition = {
    type: d.type, name: d.name, description: d.description, displayNameKey: d.displayNameKey, access: { storefront: 'PUBLIC_READ' },
    capabilities: { publishable: { enabled: true }, ...(d.page && { onlineStore: { enabled: true, data: { urlHandle: d.page.urlHandle } }, renderable: { enabled: true, data: { metaTitleKey: d.page.title, metaDescriptionKey: d.page.description } } }) },
    fieldDefinitions: d.fields.map((f) => ({ key: f.key, name: f.name, type: f.type, required: !!f.required, validations: refs(f, ids) })),
  };
  ids[d.type] = mutate(`mutation($definition:MetaobjectDefinitionCreateInput!){metaobjectDefinitionCreate(definition:$definition){metaobjectDefinition{id} userErrors{field message code}}}`, { definition }).metaobjectDefinition.id;
  console.log(`created ${d.type}`);
}
const have = new Set(now.metafieldDefinitions.nodes.map((m) => m.key));
const todo = read('definitions/product-metafields.json').filter((f) => !have.has(f.key));
if (todo.length) {
  // One request for all fields: each gets its own alias.
  const vars = Object.fromEntries(todo.map((f, i) => [`d${i}`, { namespace: NS, key: f.key, name: f.name, description: f.description, type: f.type, ownerType: 'PRODUCT', access: { storefront: 'PUBLIC_READ' }, validations: refs(f, ids), ...(f.filter && { capabilities: { adminFilterable: { enabled: true } } }) }]));
  const out = gql(`mutation(${todo.map((_, i) => `$d${i}:MetafieldDefinitionInput!`).join(',')}){${todo.map((_, i) => `m${i}:metafieldDefinitionCreate(definition:$d${i}){createdDefinition{key} userErrors{field message code}}`).join('\n')}}`, vars);
  const bad = Object.entries(out).filter(([, r]) => r.userErrors.length);
  console.log(`created ${todo.length - bad.length} product fields`);
  if (bad.length) { console.error(bad.map(([k, r]) => `${todo[k.slice(1)].key}: ${r.userErrors.map((e) => e.message).join('; ')}`).join('\n')); process.exit(1); }
} else console.log('exists  product fields');
