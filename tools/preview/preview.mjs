// Local preview of the theme with the catalogue in backend/catalogue. An approximation of Shopify's renderer, for layout checks only.
// By default it shows the shop as it will look once the products and guides are approved. Add ?drafts to any address to see it as it is today.
import { Liquid } from 'liquidjs'; import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http';
import { products as catalogue } from '../../backend/scripts/catalogue.mjs';
const R = path.resolve(import.meta.dirname, '../..'); const rd = (p) => fs.readFileSync(path.join(R, p), 'utf8'); const js = (p) => JSON.parse(rd(p).replace(/^\s*\/\*[\s\S]*?\*\//, ''));
const missing = new Set();
const strip = (s) => s.replace(/\{%-?\s*(schema|doc|javascript|stylesheet)\s*-?%\}[\s\S]*?\{%-?\s*end\1\s*-?%\}/g, '');
const schemaOf = (s) => { const m = s.match(/\{%-?\s*schema\s*-?%\}([\s\S]*?)\{%-?\s*endschema\s*-?%\}/); return m ? JSON.parse(m[1]) : {}; };
const loader = { exists: async () => true, existsSync: () => true, resolve: (r, f) => f.replace(/\.liquid$/, ''), contains: () => true, sep: '/', dirname: () => '',
  readFileSync: (f) => strip(rd(`snippets/${f}.liquid`)), readFile: async (f) => loader.readFileSync(f) };
const eng = new Liquid({ fs: loader, root: ['.'], relativeReference: false, extname: '', dynamicPartials: true, strictFilters: false, ownPropertyOnly: false, jsTruthy: false });
const loc = js('locales/en.default.json'); const schemaLoc = fs.existsSync(path.join(R, 'locales/en.default.schema.json')) ? js('locales/en.default.schema.json') : {};
const get = (o, k) => k.split('.').reduce((a, b) => a?.[b], o);
const named = (a) => Object.fromEntries(a.filter(Array.isArray));
const pos = (a) => a.filter((x) => !Array.isArray(x));
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const F = (n, f) => eng.registerFilter(n, f);
F('t', (k, ...a) => { const n = named(a); let v = get(loc, k); if (v && typeof v === 'object') v = n.count == 1 ? v.one : v.other; if (v == null) { missing.add('text ' + k); return k; } return v.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, x) => n[x] ?? ''); });
const money = (c) => '₹' + (Number(c) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
for (const m of ['money', 'money_with_currency', 'money_without_currency']) F(m, money);
F('money_without_trailing_zeros', (c) => money(c).replace(/\.00$/, ''));
F('asset_url', (f) => `/assets/${f}`); F('shopify_asset_url', (f) => `/vendor/${path.basename(f)}`); F('stylesheet_tag', (u) => `<link rel="stylesheet" href="${u}">`); F('script_tag', (u) => `<script src="${u}"></script>`);
F('inline_asset_content', (f) => { try { return rd('assets/' + f); } catch { missing.add('asset ' + f); return ''; } });
F('image_url', () => ''); F('image_tag', () => ''); F('placeholder_svg_tag', (n, c) => `<svg class="${c || ''}" viewBox="0 0 10 10"></svg>`); F('font_modify', (f) => f); F('font_face', () => ''); F('font_url', () => ''); F('preload_tag', () => '');
F('json', (v) => JSON.stringify(v === undefined ? null : v)); F('structured_data', () => '{}'); F('link_to', (t, u) => `<a href="${u}">${t}</a>`); F('handle', (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-')); F('handleize', (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-'));
F('color_to_rgb', (c) => c); F('color_brightness', () => 200); F('payment_button', () => ''); F('payment_terms', () => ''); F('payment_type_svg_tag', () => ''); F('default_errors', () => ''); F('hmac_sha256', () => ''); F('md5', (s) => 'x'); F('within', (u) => u); F('time_tag', (d) => d); F('login_button', () => ''); F('customer_login_link', (x) => x); F('item_count_for_variant', () => 0); F('camelcase', (s) => s); F('avatar', () => ''); F('unit_price_with_measurement', money); F('metafield_tag', (x) => x); F('external_video_tag', () => ''); F('weight_with_unit', (x) => x); F('color_modify', (c) => c); F('global_asset_url', (f) => '/assets/' + f);
const block = (name, open, close, hook) => eng.registerTag(name, {
  parse(tok, rest) { this.args = tok.args; this.tpls = []; const s = this.liquid.parser.parseStream(rest); s.on(`tag:end${name}`, () => s.stop()).on('template', (t) => this.tpls.push(t)).on('end', () => { throw new Error(name + ' not closed'); }); s.start(); },
  *render(ctx, em) { em.write(yield open.call(this, ctx)); yield this.liquid.renderer.renderTemplates(this.tpls, ctx, em); em.write(close); } });
block('style', () => '<style>', '</style>');
block('form', function (ctx) { const type = this.args.match(/^\s*'([^']+)'/)?.[1]; const at = []; for (const m of this.args.matchAll(/([\w-]+):\s*('([^']*)'|[\w.\[\]]+)/g)) at.push(`${m[1] === 'class' || m[1] === 'id' ? m[1] : m[1]}="${m[3] ?? ctx.getSync(m[2].split('.')) ?? ''}"`); ctx.push({ form: { errors: null, 'posted_successfully?': posted } }); return `<form method="post" action="#${type}" ${at.join(' ')}>`; }, '</form>');
block('paginate', (ctx) => { ctx.push({ paginate: { pages: 1, current_page: 1, parts: [], items: 4 } }); return ''; }, '');
eng.registerTag('layout', { parse() {}, render() {} });
eng.registerTag('sections', { parse(t) { this.n = t.args.trim().replace(/'/g, ''); }, *render(ctx, em) { const g = js(`sections/${this.n}.json`); for (const id of g.order) if (!g.sections[id].disabled) em.write((yield section(g.sections[id].type, id, g.sections[id], ctx.globals)).replace('class="shopify-section', `class="shopify-section shopify-section-group-${this.n}`)); } });
eng.registerTag('section', { parse(t) { this.n = t.args.trim().replace(/'/g, ''); }, *render(ctx, em) { em.write(yield section(this.n, this.n, {}, ctx.globals)); } });

// Data
const rows = (p) => JSON.parse(rd('backend/' + p));
const mf = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { value: v }]));
const products = catalogue().map((p, i) => {
  const price = Math.round(Number(p.price) * 100); const v = { id: 100 + i, title: 'Default Title', price, compare_at_price: null, available: true, options: ['Default Title'], option1: 'Default Title', metafields: { stem_leaf: {} }, inventory_management: null, inventory_policy: 'deny', quantity_rule: { min: 1, max: null, increment: 1 }, quantity_price_breaks: [], url: `/products/${p.handle}`, requires_shipping: true };
  return { id: i + 1, title: p.title, handle: p.handle, url: `/products/${p.handle}`, description: p.descriptionHtml, content: p.descriptionHtml, type: p.type, vendor: p.vendor, price, price_min: price, price_max: price, price_varies: false, compare_at_price: null, compare_at_price_max: null, available: true, media: [], images: [], featured_media: null, featured_image: null, tags: [], variants: [v], variants_count: 1, selected_or_first_available_variant: v, selected_variant: null, first_available_variant: v, has_only_default_variant: true, options: ['Title'], options_with_values: [], options_by_name: {}, metafields: { stem_leaf: mf(p.fields), reviews: {} }, quantity_price_breaks_configured: false, selling_plan_groups: [], collections: [], _in: p.collections, _seo: [p.seo_title, p.seo_description] };
});
const byH = (h) => products.find((p) => p.handle === h);
const fixture = rows('test/fixtures/batch.json');
const batches = { [fixture.handle]: { system: { handle: fixture.handle, url: `/pages/batch-report/${fixture.handle}` }, ...mf({ ...fixture, is_sample: true, product: null, tests: fixture.tests.map(mf) }) } };
const needs = { 'test-need': { system: { handle: 'test-need', url: '/pages/need/test-need' }, ...mf({ title: 'Test need', explainer: 'Made-up text for the preview.', evidence_note: 'Made-up text for the preview.', related_products: null }) } };
const content = rows('content/content.json');
const link = ([title, to]) => { const [k, h] = to.split(':'); return { title, url: k === 'catalog' ? '/collections/all' : k === 'collection' ? `/collections/${h}` : k === 'blog' ? `/blogs/${h}` : `/pages/${h}`, links: [], active: false, child_active: false, current: false, handle: h, levels: 0 }; };
const menus = Object.fromEntries(content.menus.map((m) => [m.handle, { title: m.title, handle: m.handle, links: m.items.map(link), levels: 1 }]));
const group = (c, list) => ({ ...c, url: `/collections/${c.handle}`, products: list, all_products_count: list.length, products_count: list.length, filters: [], sort_options: [{ value: 'manual', name: 'Featured' }], sort_by: '', default_sort_by: 'manual', description: `<p>${c.description}</p>`, all_types: [], metafields: {} });
const groups = (list) => Object.fromEntries(rows('catalogue/collections.json').map((c) => [c.handle, group(c, list.filter((p) => p._in.includes(c.handle)))]));
const shown = { live: groups(products), drafts: groups([]) };
const articles = rows('catalogue/explainers.json').map((e) => ({ id: e.handle, title: e.title, handle: e.handle, url: `/blogs/learn/${e.handle}`, excerpt: e.summary, excerpt_or_content: e.summary, content: e.sections.map(([h, x]) => `<h2>${h}</h2><p>${x}</p>`).join(''), image: null, author: 'STEM & LEAF', published_at: '2026-12-19', comments_count: 0, comments: [], tags: [] }));
const blogOf = (list) => ({ articles: list, articles_count: list.length, title: 'Learn', url: '/blogs/learn', handle: 'learn', comments_enabled: false, all_tags: [], tags: [] });
const learn = { live: blogOf(articles), drafts: blogOf([]) };
let state = 'live'; let posted = false; let queue = Promise.resolve();
const hex = (h) => { if (!/^#[0-9a-f]{6}$/i.test(h || '')) return h; const n = parseInt(h.slice(1), 16); const o = { red: n >> 16, green: (n >> 8) & 255, blue: n & 255, rgb: `${n >> 16} ${(n >> 8) & 255} ${n & 255}`, alpha: 1 }; o.toString = () => h; return o; };
const sd = js('config/settings_data.json'); const cur = typeof sd.current === 'string' ? sd.presets[sd.current] : sd.current;
const defs = {}; for (const g of js('config/settings_schema.json')) for (const s of g.settings || []) if (s.id && s.default !== undefined) defs[s.id] = s.default;
const settings = { ...defs, ...cur };
settings.color_schemes = Object.entries(cur.color_schemes).map(([id, s]) => ({ id, settings: Object.fromEntries(Object.entries(s.settings).map(([k, v]) => [k, hex(v)])) }));
const port = Number(process.env.PORT) || 4599;
const base = (over) => ({ settings, theme: { role: process.env.SL_THEME_ROLE || 'development' }, products, collections: Object.assign(Object.values(shown[state]), shown[state]), blogs: { learn: learn[state] }, linklists: menus, shop: { name: 'Stem & Leaf', url: 'https://shop.example', policies: [], money_format: '₹{{amount}}', customer_accounts_enabled: true, brand: {}, enabled_payment_types: [], permanent_domain: 'shop.example', metaobjects: {} }, cart: { equals: () => true, gt: () => false, geq: () => false, lt: () => false, leq: () => false, item_count: 0, items: [], currency: { iso_code: 'INR' }, attributes: {}, total_price: 0, cart_level_discount_applications: [], taxes_included: true, note: '' }, customer: null, request: { locale: { iso_code: 'en' }, page_type: 'index', origin: 'https://shop.example', path: '/', design_mode: false }, routes: { root_url: '/', all_products_collection_url: '/collections/all', collections_url: '/collections', account_url: '/account', account_login_url: '/account/login', storefront_login_url: '/login', cart_url: '/cart', cart_add_url: '/cart/add', cart_change_url: '/cart/change', cart_update_url: '/cart/update', search_url: '/search', predictive_search_url: '/search/suggest' }, localization: { available_countries: [], available_languages: [], country: { iso_code: 'IN', name: 'India', currency: { iso_code: 'INR', symbol: '₹' } }, language: { iso_code: 'en', endonym_name: 'English' } }, metaobjects: { need_category: { values: [] }, batch_report: Object.assign({ values: Object.values(batches) }, batches), supplier: { values: [] } }, content_for_header: "<script>window.Shopify={designMode:false,routes:{root:'/'},currency:{active:'INR'},formatMoney:(c)=>c,bind:(f,s)=>()=>f.apply(s,arguments)}</script>", canonical_url: 'https://shop.example/', page_title: 'Preview', page_description: '', template: { name: 'index', suffix: null }, scheme: null, predictive_search: null, ...over });
const pick = (type, v) => type === 'link_list' ? menus[v] : type === 'collection' ? shown[state][v] : type === 'blog' ? (v ? learn[state] : undefined) : type === 'product' ? byH(v) : type === 'color' ? hex(v) : v;
const resolve = (defsList = [], vals = {}) => Object.fromEntries(defsList.filter((s) => s.id).map((s) => [s.id, pick(s.type, vals[s.id] ?? s.default)]));
async function section(type, id, conf, globals) {
  const src = rd(`sections/${type}.liquid`); const sc = schemaOf(src); const bdefs = Object.fromEntries((sc.blocks || []).map((b) => [b.type, b.settings]));
  const order = conf.block_order || Object.keys(conf.blocks || {});
  const blocks = order.filter((b) => conf.blocks[b] && !conf.blocks[b].disabled).map((b) => ({ id: b, type: conf.blocks[b].type, settings: resolve(bdefs[conf.blocks[b].type], conf.blocks[b].settings), shopify_attributes: '' }));
  const tpl = eng.parse(strip(src));
  const g = { ...globals, section: { id, settings: resolve(sc.settings, conf.settings), blocks, index: 1, location: 'template' } };
  const html = await eng.render(tpl, g, { globals: g });
  return `<${sc.tag || 'div'} id="shopify-section-${id}" class="shopify-section ${sc.class || ''}">${html}</${sc.tag || 'div'}>`;
}
async function page(template, over) {
  const g = base(over); const t = js(`templates/${template}.json`); let out = '';
  for (const id of t.order) if (!t.sections[id].disabled) out += await section(t.sections[id].type, id, t.sections[id], g);
  const lay = eng.parse(strip(rd('layout/theme.liquid')));
  const gl = { ...g, content_for_layout: out };
  return (await eng.render(lay, gl, { globals: gl })).replace('</head>', '<script src="/__section.js" defer></script></head>');
}
const route = (u) => { const p = u.pathname; let m; const cust = u.searchParams.has('customer') ? { customer: { id: 1, first_name: 'Asha' } } : {};
  if (p === '/') return ['index', { ...cust }]; if ((m = p.match(/^\/collections\/(.+)/)) && shown[state][m[1]]) return ['collection', { collection: shown[state][m[1]], template: { name: 'collection' } }];
  if (p === '/collections') return ['list-collections', { collections: Object.values(shown[state]), template: { name: 'list-collections' } }];
  if (p === '/blogs/learn') return ['blog', { blog: learn[state], template: { name: 'blog' } }];
  if ((m = p.match(/^\/blogs\/learn\/(.+)/))) { const a = articles.find((x) => x.handle === m[1]); return a ? ['article', { article: a, blog: learn[state], template: { name: 'article' } }] : null; }
  if (p === '/search') return ['search', { search: { performed: u.searchParams.has('q'), terms: u.searchParams.get('q') || '', results: [], results_count: 0, filters: [], sort_options: [] }, template: { name: 'search' } }];
  if ((m = p.match(/^\/products\/(.+)/)) && byH(m[1])) return ['product', { product: byH(m[1]), page_title: byH(m[1])._seo[0], page_description: byH(m[1])._seo[1], template: { name: 'product' }, request: { ...base().request, page_type: 'product' } }];
  if ((m = p.match(/^\/pages\/batch-report\/(.+)/))) return batches[m[1]] ? ['metaobject/batch_report', { metaobject: batches[m[1]], template: { name: 'metaobject' } }] : null;
  if ((m = p.match(/^\/pages\/need\/(.+)/)) && needs[m[1]]) return ['metaobject/need_category', { metaobject: needs[m[1]], template: { name: 'metaobject' } }];
  if ((m = p.match(/^\/pages\/(.+)/))) { const c = content.pages.find((x) => x.handle === m[1]); if (c) return [`page.${c.template}`, { page: { title: c.title, content: '', handle: c.handle }, template: { name: 'page', suffix: c.template }, ...cust }]; }
  if (p === '/cart') return ['cart', { template: { name: 'cart' } }]; return null; };
const types = { '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
http.createServer(async (q, s) => { const u = new URL(q.url, 'http://x'); try {
  if (u.pathname.startsWith('/assets/')) { const f = path.join(R, u.pathname); if (!fs.existsSync(f)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); return s.end(fs.readFileSync(f)); }
  if (u.pathname.startsWith('/vendor/')) { const f = path.join(import.meta.dirname, 'vendor', path.basename(u.pathname)); s.writeHead(fs.existsSync(f) ? 200 : 404, { 'content-type': 'text/javascript' }); return s.end(fs.existsSync(f) ? fs.readFileSync(f) : ''); }
  if (u.pathname === '/__section.js') { s.writeHead(200, { 'content-type': 'text/javascript' }); return s.end(['sections', 'snippets'].flatMap((d) => fs.readdirSync(path.join(R, d)).filter((f) => f.endsWith('.liquid')).map((f) => rd(`${d}/${f}`).match(/\{%-?\s*javascript\s*-?%\}([\s\S]*?)\{%-?\s*endjavascript/)?.[1]).filter(Boolean)).map((x) => `(() => {${x}})();`).join('\n')); }
  if (u.pathname === '/__missing') return s.end([...missing].join('\n'));
  // One page at a time, so that two tabs in different states never mix.
  const turn = queue; let done; queue = new Promise((r) => { done = r; }); await turn;
  try {
  state = u.searchParams.has('drafts') ? 'drafts' : 'live'; posted = u.searchParams.has('posted');
  const r = route(u); if (!r) { s.writeHead(404, { 'content-type': 'text/html' }); return s.end(await page('404', { template: { name: '404' } })); }
  const h = await page(...r); s.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); s.end(h);
  } finally { done(); }
} catch (e) { console.error(u.pathname, e.stack?.slice(0, 900)); s.writeHead(500); s.end('ERR ' + e.message); } }).listen(port, '127.0.0.1', () => console.log(`Preview: http://localhost:${port}`));
