// Adds sample products, one sample batch report, need pages, pages, menus and draft articles.
// Safe to run again: anything with the same handle is left alone. It never deletes or overwrites.
import { gql, mutate, read } from './shopify.mjs';
const products = read('sample-data/products.json'), batches = read('sample-data/batches.json'), needs = read('sample-data/needs.json'), content = read('sample-data/content.json');
const now = gql(`{products(first:100,query:"handle:sample-*"){nodes{id handle}} pages(first:100){nodes{id handle}} blogs(first:50){nodes{id handle articles(first:50){nodes{handle}}}} menus(first:50){nodes{handle}} publications(first:20){nodes{id catalog{title} name}}
  needs:metaobjects(type:"need_category",first:100){nodes{id handle}} batches:metaobjects(type:"batch_report",first:100){nodes{id handle}}}`);
const map = (list) => new Map(list.nodes.map((n) => [n.handle, n.id]));
const log = (made, what) => console.log(`${made ? 'created' : 'exists '} ${what}`);
const online = now.publications.nodes.find((p) => p.name === 'Online Store');
const entry = (type, handle, fields, page) => mutate(`mutation($m:MetaobjectCreateInput!){metaobjectCreate(metaobject:$m){metaobject{id} userErrors{field message code}}}`, {
  m: { type, handle, fields: Object.entries(fields).map(([key, value]) => ({ key, value: typeof value === 'string' ? value : JSON.stringify(value) })), capabilities: { publishable: { status: 'ACTIVE' }, ...(page && { onlineStore: { templateSuffix: '' } }) } },
}).metaobject.id;

const pid = map(now.products), bid = map(now.batches), nid = map(now.needs), pageId = map(now.pages);
for (const p of products) {
  if (pid.has(p.handle)) { log(false, p.handle); continue; }
  const types = Object.fromEntries(read('definitions/product-metafields.json').map((f) => [f.key, f.type]));
  const metafields = Object.entries({ ...p.fields, is_sample: true }).filter(([, v]) => !(Array.isArray(v) && !v.length)).map(([key, v]) => ({ namespace: 'stem_leaf', key, type: types[key], value: typeof v === 'string' ? v : JSON.stringify(v) }));
  metafields.push({ namespace: 'seo', key: 'hidden', type: 'number_integer', value: '1' });
  const id = mutate(`mutation($i:ProductSetInput!){productSet(input:$i,synchronous:true){product{id} userErrors{field message code}}}`, { i: {
    title: p.title, handle: p.handle, descriptionHtml: p.description, productType: p.type, vendor: 'STEM & LEAF', status: 'ACTIVE', tags: ['sample'],
    productOptions: [{ name: 'Title', values: [{ name: 'Default Title' }] }], variants: [{ optionValues: [{ optionName: 'Title', name: 'Default Title' }], price: p.price, inventoryItem: { tracked: false } }], metafields } }).product.id;
  mutate(`mutation($id:ID!,$p:[PublicationInput!]!){publishablePublish(id:$id,input:$p){userErrors{field message}}}`, { id, p: [{ publicationId: online.id }] });
  pid.set(p.handle, id); log(true, p.handle);
}
for (const b of batches) {
  if (bid.has(b.handle)) { log(false, b.handle); continue; }
  const { handle, tests, product, ...rest } = b;
  const testIds = tests.map((t, i) => entry('batch_test', `${handle}-${i + 1}`, t));
  bid.set(handle, entry('batch_report', handle, { ...rest, product: pid.get(product), tests: testIds, is_sample: true }, true));
  log(true, handle);
  for (const p of products.filter((x) => x.batch === handle)) mutate(`mutation($m:[MetafieldsSetInput!]!){metafieldsSet(metafields:$m){userErrors{field message}}}`, { m: [{ ownerId: pid.get(p.handle), namespace: 'stem_leaf', key: 'latest_batch', type: 'metaobject_reference', value: bid.get(handle) }] });
}
for (const n of needs) {
  if (!nid.has(n.handle)) entry('need_category', n.handle, { title: n.title, explainer: n.explainer, evidence_note: n.evidence_note, ...(n.products.length && { related_products: n.products.map((h) => pid.get(h)) }) }, true);
  log(!nid.has(n.handle), n.handle);
}
for (const p of content.pages) {
  if (!pageId.has(p.handle)) pageId.set(p.handle, mutate(`mutation($p:PageCreateInput!){pageCreate(page:$p){page{id} userErrors{field message}}}`, { p: { title: p.title, handle: p.handle, templateSuffix: p.template, isPublished: true } }).page.id), log(true, p.handle);
  else log(false, p.handle);
}
let blog = now.blogs.nodes.find((b) => b.handle === content.blog.handle);
if (!blog) { blog = { ...mutate(`mutation($b:BlogCreateInput!){blogCreate(blog:$b){blog{id} userErrors{field message}}}`, { b: { ...content.blog, commentPolicy: 'CLOSED' } }).blog, articles: { nodes: [] } }; log(true, 'blog learn'); }
for (const a of content.articles) {
  const has = blog.articles.nodes.some((x) => x.handle === a.handle);
  if (!has) mutate(`mutation($a:ArticleCreateInput!){articleCreate(article:$a){article{id} userErrors{field message}}}`, { a: { blogId: blog.id, ...a, author: { name: 'STEM & LEAF' }, isPublished: false } });
  log(!has, `${a.handle} (draft)`);
}
for (const m of content.menus) {
  const has = now.menus.nodes.some((x) => x.handle === m.handle);
  const items = m.items.map(([title, to]) => {
    const [kind, handle] = to.split(':');
    if (kind === 'catalog') return { title, type: 'CATALOG', url: '/collections/all' };
    const resourceId = kind === 'blog' ? blog.id : pageId.get(handle);
    if (!resourceId) throw new Error(`Menu ${m.handle}: no ${kind} called ${handle}`);
    return { title, type: kind.toUpperCase(), resourceId };
  });
  if (!has) mutate(`mutation($t:String!,$h:String!,$i:[MenuItemCreateInput!]!){menuCreate(title:$t,handle:$h,items:$i){menu{id} userErrors{field message}}}`, { t: m.title, h: m.handle, i: items });
  log(!has, `menu ${m.handle}`);
}
