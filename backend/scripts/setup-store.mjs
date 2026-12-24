// Adds the data definitions. Safe to run again: anything that already exists is left alone.
import { gql, mutate, read } from './shopify.mjs';
const NS = 'stem_leaf';
const refs = (f, ids) => [
  ...(f.choices ? [{ name: 'choices', value: JSON.stringify(f.choices) }] : []),
  ...(f.references ? [{ name: 'metaobject_definition_id', value: ids[f.references] }] : []),
  ...(f.files ? [{ name: 'file_type_options', value: JSON.stringify(f.files) }] : []),
  ...(f.min != null ? [{ name: 'min', value: String(f.min) }] : []),
  ...(f.max != null ? [{ name: 'max', value: String(f.max) }] : []),
];
const now = gql(`query($ns:String!){metaobjectDefinitions(first:100){nodes{id type}} PRODUCT:metafieldDefinitions(first:100,ownerType:PRODUCT,namespace:$ns){nodes{key}} COLLECTION:metafieldDefinitions(first:100,ownerType:COLLECTION,namespace:$ns){nodes{key}} PAGE:metafieldDefinitions(first:100,ownerType:PAGE,namespace:$ns){nodes{key}} ARTICLE:metafieldDefinitions(first:100,ownerType:ARTICLE,namespace:$ns){nodes{key}} CUSTOMER:metafieldDefinitions(first:100,ownerType:CUSTOMER,namespace:$ns){nodes{key}}}`, { ns: NS });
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
// Fields on products, collections, pages, articles and customers. Pinned fields show first on that item's page in Shopify admin.
// Customer fields ("private") stay out of the storefront; adding them needs the write_customers scope in the CLI sign-in.
for (const [owner, file, word] of [['PRODUCT', 'product-metafields', 'product'], ['COLLECTION', 'collection-metafields', 'collection'], ['PAGE', 'page-metafields', 'page'], ['ARTICLE', 'article-metafields', 'article'], ['CUSTOMER', 'customer-metafields', 'customer']]) {
  const have = new Set(now[owner].nodes.map((m) => m.key));
  const todo = read(`definitions/${file}.json`).filter((f) => !have.has(f.key));
  if (todo.length) {
    // One request for all fields: each gets its own alias.
    const vars = Object.fromEntries(todo.map((f, i) => [`d${i}`, { namespace: NS, key: f.key, name: f.name, description: f.description, type: f.type, ownerType: owner, ...(!f.private && { access: { storefront: 'PUBLIC_READ' } }), validations: refs(f, ids), ...(f.pin && { pin: true }), ...(f.filter && { capabilities: { adminFilterable: { enabled: true } } }) }]));
    const out = gql(`mutation(${todo.map((_, i) => `$d${i}:MetafieldDefinitionInput!`).join(',')}){${todo.map((_, i) => `m${i}:metafieldDefinitionCreate(definition:$d${i}){createdDefinition{key} userErrors{field message code}}`).join('\n')}}`, vars);
    const bad = Object.entries(out).filter(([, r]) => r.userErrors.length);
    console.log(`created ${todo.length - bad.length} ${word} fields`);
    if (bad.length) { console.error(bad.map(([k, r]) => `${todo[k.slice(1)].key}: ${r.userErrors.map((e) => e.message).join('; ')}`).join('\n')); process.exit(1); }
  } else console.log(`exists  ${word} fields`);
}
