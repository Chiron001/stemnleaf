// Creates the pages and menus in backend/content/content.json that the store does not have yet. Shows the plan; add --apply to make the changes.
// A new page is published, uses its own template and gets its search description (content.json "description"), so it appears in
// Google with that text. This script never changes or deletes a page or menu that is already there: those are edited in Shopify admin.
import { gql, mutate } from './shopify.mjs';
import { read } from './catalogue.mjs';
const apply = process.argv.includes('--apply');
const content = read('content/content.json');
const now = gql('{pages(first:250){nodes{id handle}} menus(first:50){nodes{handle}}}');
const pages = new Map(now.pages.nodes.map((p) => [p.handle, p.id]));
const menus = new Set(now.menus.nodes.map((m) => m.handle));
const say = (line) => console.log(`${apply ? '' : 'would '}${line}`);

for (const p of content.pages) {
  if (pages.has(p.handle) || p.was) continue;
  say(`create page /pages/${p.handle} "${p.title}" with template page.${p.template}${p.description ? `, search description (${p.description.length} characters)` : ''}`);
  if (!apply) continue;
  const metafields = p.description ? [{ namespace: 'global', key: 'description_tag', type: 'single_line_text_field', value: p.description }] : [];
  const r = mutate('mutation($p:PageCreateInput!){pageCreate(page:$p){page{id handle} userErrors{field message}}}', { p: { title: p.title, handle: p.handle, templateSuffix: p.template, isPublished: true, metafields } });
  pages.set(p.handle, r.page.id);
}
for (const m of content.menus) {
  if (menus.has(m.handle)) continue;
  say(`create menu ${m.handle}: ${m.items.map((i) => i[0]).join(', ')}`);
  if (!apply) continue;
  const items = m.items.map(([title, to]) => {
    const [kind, handle] = to.split(':');
    if (kind !== 'page') throw new Error(`Menu ${m.handle}: this script links pages only, not ${to}`);
    if (!pages.has(handle)) throw new Error(`Menu ${m.handle}: no page called ${handle}`);
    return { title, type: 'PAGE', resourceId: pages.get(handle) };
  });
  mutate('mutation($t:String!,$h:String!,$i:[MenuItemCreateInput!]!){menuCreate(title:$t,handle:$h,items:$i){menu{id} userErrors{field message}}}', { t: m.title, h: m.handle, i: items });
}
if (!apply) console.log('\nNothing was changed. Run again with --apply to make these changes.');
