// Sends the products, collections, pages, guides and menus to the store. Shows the plan; add --apply to make the changes.
// New products are drafts and new guides are hidden. This script never changes a product's status, never shows a hidden guide and never deletes anything.
import { gql, mutate } from './shopify.mjs';
import { products, read } from './catalogue.mjs';
const apply = process.argv.includes('--apply');
const list = products(), collections = read('catalogue/collections.json'), explainers = read('catalogue/explainers.json'), content = read('content/content.json');
const types = Object.fromEntries(read('definitions/product-metafields.json').map((f) => [f.key, f.type]));
const now = gql(`{products(first:250){nodes{id handle status variants(first:2){nodes{id}}}} collections(first:100){nodes{id handle}} pages(first:100){nodes{id handle}}
  blogs(first:50){nodes{id handle articles(first:100){nodes{id handle}}}} menus(first:50){nodes{id handle}} publications(first:20){nodes{id name}}}`);
const map = (l) => new Map(l.nodes.map((n) => [n.handle, n]));
const have = { product: map(now.products), collection: map(now.collections), page: map(now.pages), menu: map(now.menus), blog: map(now.blogs) };
const online = now.publications.nodes.find((p) => p.name === 'Online Store').id;
const ids = { product: {}, collection: {}, page: {}, blog: {} };
const call = (values, name, vars, pick, args) => mutate(`mutation(${vars}){${name}(${args}){${pick} userErrors{field message}}}`, values);
const run = (what, ...a) => { console.log(`${apply ? '' : 'would '}${what}`); return apply ? call(...a) : null; };
const publish = (id) => call({ id, p: [{ publicationId: online }] }, 'publishablePublish', '$id:ID!,$p:[PublicationInput!]!', '', 'id:$id,input:$p');

for (const p of list) {
  const old = have.product.get(p.handle);
  const metafields = Object.entries(p.fields).map(([key, v]) => ({ namespace: 'stem_leaf', key, type: types[key], value: typeof v === 'string' ? v : JSON.stringify(v) }));
  const body = { title: p.title, handle: p.handle, descriptionHtml: p.descriptionHtml, productType: p.type, vendor: p.vendor, seo: { title: p.seo_title, description: p.seo_description }, metafields };
  if (!old) {
    const r = run(`create product ${p.handle} as a draft, ${p.price}`, { i: { ...body, status: 'DRAFT', tags: p.tags, productOptions: [{ name: 'Title', values: [{ name: 'Default Title' }] }], variants: [{ optionValues: [{ optionName: 'Title', name: 'Default Title' }], price: p.price, inventoryItem: { tracked: false } }] } }, 'productSet', '$i:ProductSetInput!', 'product{id}', 'input:$i,synchronous:true');
    if (r) publish(ids.product[p.handle] = r.product.id);
  } else {
    ids.product[p.handle] = old.id;
    run(`update product ${p.handle} (stays ${old.status.toLowerCase()})`, { p: { id: old.id, ...body } }, 'productUpdate', '$p:ProductUpdateInput!', 'product{id}', 'product:$p');
    run(`set price of ${p.handle} to ${p.price}`, { id: old.id, v: [{ id: old.variants.nodes[0].id, price: p.price, compareAtPrice: null }] }, 'productVariantsBulkUpdate', '$id:ID!,$v:[ProductVariantsBulkInput!]!', 'product{id}', 'productId:$id,variants:$v');
    if (p.tags?.length) run(`add tags to ${p.handle}: ${p.tags.join(', ')} (its other tags stay)`, { id: old.id, t: p.tags }, 'tagsAdd', '$id:ID!,$t:[String!]!', 'node{id}', 'id:$id,tags:$t');
  }
}
for (const c of collections) {
  const old = have.collection.get(c.handle), inside = list.filter((p) => p.collections.includes(c.handle));
  const body = { title: c.title, handle: c.handle, descriptionHtml: `<p>${c.description}</p>`, seo: { title: c.seo_title, description: c.seo_description } };
  if (!old) {
    const r = run(`create collection ${c.handle}: ${inside.map((p) => p.title).join(', ')}`, { c: { ...body, sortOrder: 'MANUAL', sources: [{ source: { title: c.title, targetType: 'PRODUCTS', inclusion: { selections: inside.map((p) => ({ productId: ids.product[p.handle] })) } } }] } }, 'collectionCreate', '$c:CollectionCreateInput!', 'collection{id}', 'collection:$c');
    if (r) publish(ids.collection[c.handle] = r.collection.id);
  } else {
    ids.collection[c.handle] = old.id;
    run(`update the words of collection ${c.handle}`, { c: { id: old.id, ...body } }, 'collectionUpdate', '$c:CollectionUpdateInput!', 'collection{id}', 'collection:$c');
  }
}
for (const p of have.page.values()) ids.page[p.handle] = p.id;
for (const p of content.pages) {
  if (have.page.has(p.handle)) continue;
  const was = have.page.get(p.was);
  const r = was
    ? run(`rename page ${p.was} to ${p.handle}, with a redirect`, { id: was.id, p: { title: p.title, handle: p.handle, templateSuffix: p.template, redirectNewHandle: true } }, 'pageUpdate', '$id:ID!,$p:PageUpdateInput!', 'page{id}', 'id:$id,page:$p')
    : run(`create page ${p.handle}`, { p: { title: p.title, handle: p.handle, templateSuffix: p.template, isPublished: true } }, 'pageCreate', '$p:PageCreateInput!', 'page{id}', 'page:$p');
  if (r) ids.page[p.handle] = r.page.id;
}
let blog = have.blog.get(content.blog.handle);
if (!blog) {
  const r = run(`create blog ${content.blog.handle}`, { b: { ...content.blog, commentPolicy: 'CLOSED' } }, 'blogCreate', '$b:BlogCreateInput!', 'blog{id}', 'blog:$b');
  blog = { id: r?.blog.id, articles: { nodes: [] } };
}
ids.blog[content.blog.handle] = blog.id;
const byline = `<p><strong>${read('catalogue/shared.json').guide_byline.replace('&', '&amp;')}</strong></p>`;
const guides = [...content.guides.map((g) => ({ ...g, body: byline + g.body })), ...explainers.map((e) => ({ handle: e.handle, title: e.title, summary: e.summary, tags: e.tags, body: byline + e.sections.map(([h, t]) => `<h2>${h}</h2><p>${t}</p>`).join('') }))];
for (const g of guides) {
  const there = blog.articles.nodes.find((a) => a.handle === g.handle);
  if (there) run(`update the words of guide ${g.handle}`, { id: there.id, a: { title: g.title, summary: g.summary, body: g.body, ...(g.tags && { tags: g.tags }) } }, 'articleUpdate', '$id:ID!,$a:ArticleUpdateInput!', 'article{id}', 'id:$id,article:$a');
  else run(`create guide ${g.handle}, hidden until it is reviewed`, { a: { blogId: blog.id, ...g, author: { name: 'STEM & LEAF' }, isPublished: false, tags: g.tags || [] } }, 'articleCreate', '$a:ArticleCreateInput!', 'article{id}', 'article:$a');
}
for (const m of content.menus) {
  const items = m.items.map(([title, to]) => {
    const [kind, handle] = to.split(':');
    if (kind === 'catalog') return { title, type: 'CATALOG', url: '/collections/all' };
    const resourceId = ids[kind][handle];
    if (apply && !resourceId) throw new Error(`Menu ${m.handle}: no ${kind} called ${handle}`);
    return { title, type: kind.toUpperCase(), resourceId };
  });
  const old = have.menu.get(m.handle);
  if (old) run(`set menu ${m.handle}: ${m.items.map((i) => i[0]).join(', ')}`, { id: old.id, t: m.title, h: m.handle, i: items }, 'menuUpdate', '$id:ID!,$t:String!,$h:String!,$i:[MenuItemUpdateInput!]!', 'menu{id}', 'id:$id,title:$t,handle:$h,items:$i');
  else run(`create menu ${m.handle}`, { t: m.title, h: m.handle, i: items }, 'menuCreate', '$t:String!,$h:String!,$i:[MenuItemCreateInput!]!', 'menu{id}', 'title:$t,handle:$h,items:$i');
}
if (!apply) console.log('\nNothing was changed. Run again with -- --apply to make these changes.');
