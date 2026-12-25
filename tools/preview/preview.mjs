// Local preview of the theme with the catalogue in backend/catalogue. An approximation of Shopify's renderer, for layout checks only.
// By default it shows the shop as it will look once the products and guides are approved. Add ?drafts to any address to see it as it is today.
// Add ?media to see made-up product photos, a test video and filled-in collection and page fields.
// The cart works: it lives in a cookie of this preview only. Add ?cart to any address to start with two products in it. Made-up codes: TEST10 (10% off) and TESTDEL (delivery).
import { Liquid } from 'liquidjs'; import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http';
import { products as catalogue } from '../../backend/scripts/catalogue.mjs';
const R = path.resolve(import.meta.dirname, '../..'); const rd = (p) => fs.readFileSync(path.join(R, p), 'utf8'); const js = (p) => JSON.parse(rd(p).replace(/^\s*\/\*[\s\S]*?\*\//, ''));
const missing = new Set();
const strip = (s) => s.replace(/\{%-?\s*(schema|doc|javascript|stylesheet)\s*-?%\}[\s\S]*?\{%-?\s*end\1\s*-?%\}/g, '');
const schemaOf = (s) => { const m = s.match(/\{%-?\s*schema\s*-?%\}([\s\S]*?)\{%-?\s*endschema\s*-?%\}/); return m ? JSON.parse(m[1]) : {}; };
// {% render block %} on an app's block (Judge.me and so on) draws a labelled stand-in box: apps only run on Shopify.
const APP = '__app_block';
const loader = { exists: async () => true, existsSync: () => true, resolve: (r, f) => (typeof f === 'string' ? f.replace(/\.liquid$/, '') : APP), contains: () => true, sep: '/', dirname: () => '',
  readFileSync: (f) => (f === APP ? '<div class="sl-app-stand-in" style="padding:2.4rem;border:0.1rem dashed rgba(16,41,31,0.4);border-radius:1.6rem;font-size:1.4rem">App block: the app draws it here on Shopify. Not shown in the local preview.</div>' : strip(rd(`snippets/${f}.liquid`))), readFile: async (f) => loader.readFileSync(f) };
const eng = new Liquid({ fs: loader, root: ['.'], relativeReference: false, extname: '', dynamicPartials: true, strictFilters: false, ownPropertyOnly: false, jsTruthy: false });
const loc = js('locales/en.default.json'); const schemaLoc = fs.existsSync(path.join(R, 'locales/en.default.schema.json')) ? js('locales/en.default.schema.json') : {};
const get = (o, k) => k.split('.').reduce((a, b) => a?.[b], o);
const named = (a) => Object.fromEntries(a.filter(Array.isArray));
const pos = (a) => a.filter((x) => !Array.isArray(x));
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const F = (n, f) => eng.registerFilter(n, f);
F('unit_price_with_measurement', (p, m) => money(p) + '/' + (m?.reference_value === 1 ? '' : m?.reference_value) + (m?.reference_unit || ''));
F('t', (k, ...a) => { const n = named(a); let v = get(loc, k); if (v && typeof v === 'object') v = n.count == 1 ? v.one : v.other; if (v == null) { missing.add('text ' + k); return k; } return v.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, x) => n[x] ?? ''); });
const money = (c) => (process.env.SL_MONEY || '₹') + (Number(c) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
for (const m of ['money', 'money_with_currency', 'money_without_currency']) F(m, money);
F('money_without_trailing_zeros', (c) => money(c).replace(/\.00$/, ''));
F('asset_url', (f) => `/assets/${f}`); F('shopify_asset_url', (f) => `/vendor/${path.basename(f)}`); F('stylesheet_tag', (u) => `<link rel="stylesheet" href="${u}">`); F('script_tag', (u) => `<script src="${u}"></script>`);
F('inline_asset_content', (f) => { try { return rd('assets/' + f); } catch { missing.add('asset ' + f); return ''; } });
F('image_url', (o) => o?._src || ''); F('image_tag', (u, ...a) => { if (!u) return ''; const n = named(a); return `<img src="${u}" class="${n.class || ''}" alt="${esc(n.alt ?? '')}" loading="${n.loading || 'lazy'}" sizes="${n.sizes || ''}"${n.fetchpriority ? ` fetchpriority="${n.fetchpriority}"` : ''}>`; });
F('video_tag', (v, ...a) => { if (!v) return ''; const n = named(a); return `<video class="${n.class || ''}" playsinline${n.muted ? ' muted' : ''}${n.loop ? ' loop' : ''} preload="${n.preload || 'metadata'}" poster="${v.preview_image?._src || ''}"><source src="${v._src}" type="video/webm"></video>`; }); F('placeholder_svg_tag', (n, c) => `<svg class="${c || ''}" viewBox="0 0 10 10"></svg>`); F('font_modify', (f) => f); F('font_face', () => ''); F('font_url', () => ''); F('preload_tag', () => '');
F('standard_event_data', () => '{}'); F('json', (v) => JSON.stringify(v === undefined ? null : v)); F('structured_data', () => '{}'); F('link_to', (t, u) => `<a href="${u}">${t}</a>`); F('handle', (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-')); F('handleize', (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-'));
F('color_to_rgb', (c) => c); F('color_brightness', () => 200); F('payment_button', () => ''); F('payment_terms', () => ''); F('payment_type_svg_tag', () => ''); F('default_errors', () => ''); F('hmac_sha256', () => ''); F('md5', (s) => 'x'); F('within', (u) => u); F('time_tag', (d) => d); F('login_button', () => ''); F('customer_login_link', (x) => x); F('item_count_for_variant', () => 0); F('camelcase', (s) => s); F('avatar', () => ''); F('metafield_tag', (x) => x); F('external_video_tag', () => ''); F('weight_with_unit', (x) => x); F('color_modify', (c) => c); F('global_asset_url', (f) => '/assets/' + f);
const block = (name, open, close, hook) => eng.registerTag(name, {
  parse(tok, rest) { this.args = tok.args; this.tpls = []; const s = this.liquid.parser.parseStream(rest); s.on(`tag:end${name}`, () => s.stop()).on('template', (t) => this.tpls.push(t)).on('end', () => { throw new Error(name + ' not closed'); }); s.start(); },
  *render(ctx, em) { em.write(yield open.call(this, ctx)); yield this.liquid.renderer.renderTemplates(this.tpls, ctx, em); em.write(close); } });
block('style', () => '<style>', '</style>');
block('form', function (ctx) { const type = this.args.match(/^\s*'([^']+)'/)?.[1]; const at = []; for (const m of this.args.matchAll(/([\w-]+):\s*('([^']*)'|[\w.\[\]]+)/g)) at.push(`${m[1] === 'class' || m[1] === 'id' ? m[1] : m[1]}="${m[3] ?? ctx.getSync(m[2].split('.')) ?? ''}"`); ctx.push({ form: { errors: postErr ? { translated_fields: { email: 'Email' }, messages: { email: 'is invalid' } } : null, 'posted_successfully?': posted && !postErr } }); return `<form method="post" action="#${type}" ${at.join(' ')}>`; }, '</form>');
// Paging: customer.orders is cut into pages of the given size, the page from ?page=, as Shopify does. Other lists are drawn whole, on one page.
let pageNo = 1;
block('paginate', function (ctx) {
  const m = this.args.match(/^\s*customer\.orders\s+by\s+(\d+)/); const owner = m && ctx.getSync(['customer']);
  if (!owner) { ctx.push({ paginate: { pages: 1, current_page: 1, parts: [], items: 4 } }); return ''; }
  const all = owner.orders || [], size = Number(m[1]), pages = Math.max(1, Math.ceil(all.length / size)), cur = Math.min(Math.max(1, pageNo), pages);
  ctx.push({ customer: { ...owner, orders: all.slice((cur - 1) * size, cur * size) }, paginate: { pages, current_page: cur, parts: [], items: all.length, page_size: size } }); return '';
}, '');
eng.registerTag('layout', { parse() {}, render() {} });
eng.registerTag('sections', { parse(t) { this.n = t.args.trim().replace(/'/g, ''); }, *render(ctx, em) { const g = js(`sections/${this.n}.json`); for (const id of g.order) if (!g.sections[id].disabled) em.write((yield section(g.sections[id].type, id, g.sections[id], ctx.globals)).replace('class="shopify-section', `class="shopify-section shopify-section-group-${this.n}`)); } });
eng.registerTag('section', { parse(t) { this.n = t.args.trim().replace(/'/g, ''); }, *render(ctx, em) { em.write(yield section(this.n, this.n, {}, ctx.globals)); } });

// Data
const rows = (p) => JSON.parse(rd('backend/' + p));
const mf = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { value: v }]));
const products = catalogue().map((p, i) => {
  const price = Math.round(Number(p.price) * 100); const v = { id: 100 + i, title: 'Default Title', price, compare_at_price: null, available: true, options: ['Default Title'], option1: 'Default Title', metafields: { stem_leaf: {} }, inventory_management: null, inventory_policy: 'deny', quantity_rule: { min: 1, max: null, increment: 1 }, quantity_price_breaks: [], url: `/products/${p.handle}`, requires_shipping: true };
  return { id: i + 1, title: p.title, handle: p.handle, url: `/products/${p.handle}`, description: p.descriptionHtml, content: p.descriptionHtml, type: p.type, vendor: p.vendor, price, price_min: price, price_max: price, price_varies: false, compare_at_price: null, compare_at_price_max: null, available: true, media: [], images: [], featured_media: null, featured_image: null, tags: p.tags || [], variants: [v], variants_count: 1, selected_or_first_available_variant: v, selected_variant: null, first_available_variant: v, has_only_default_variant: true, options: ['Title'], options_with_values: [], options_by_name: {}, metafields: { stem_leaf: mf(p.fields), reviews: {} }, quantity_price_breaks_configured: false, selling_plan_groups: [], collections: [], _in: p.collections, _seo: [p.seo_title, p.seo_description] };
});
const byH = (h) => products.find((p) => p.handle === h);
// The My nutrition test data: the products' nutrition fields as they are in Shopify, and made-up customers with orders. ?customer=<name> signs one in:
// new (no orders), pair (2 Moringa + 1 Spirulina), mixed (cancelled, refunded, unpaid, part-refunded, the teas, a deleted product), skipped, teas, many (45 orders, 3 pages).
// Plain ?customer is a signed-in customer with no orders.
const nutri = rows('test/fixtures/my-nutrition.json');
for (const p of products) if (nutri.products[p.handle]) p.metafields.stem_leaf = { ...p.metafields.stem_leaf, ...mf(nutri.products[p.handle]) };
const orderOf = (o) => ({ id: o.id, financial_status: o.financial_status, cancelled: o.cancelled, line_items: o.lines.map(([h, quantity, title]) => { const product = (h && byH(h)) || null; return { product, quantity, title: product ? product.title : title }; }) });
const manyOrders = () => Array.from({ length: nutri.many.count }, (_, i) => ({ id: 5000 + nutri.many.count - i, financial_status: 'paid', cancelled: false, lines: [nutri.many.every_order, ...((i + 1) % 5 === 0 ? [nutri.many.every_fifth_order_also] : [])] }));
const customerOf = (name) => { const list = name === 'many' ? manyOrders() : nutri.customers[name]?.orders; const orders = (list || []).map(orderOf); return { id: list ? 2 : 1, first_name: list ? 'Test' : 'Asha', orders, orders_count: orders.length }; };
// ?soldout=<handle>: that product is sold out, to check the Notify me form.
const setSold = (h) => products.forEach((p) => { p.available = p.handle !== h; p.variants[0].available = p.available; });
// ?unitprice: the price per 100 g line Shopify prints under the price once a product has a unit price (as on the live store).
const setUnit = (on) => products.forEach((p) => { const v = p.variants[0]; const g = parseFloat(p.metafields.stem_leaf.net_quantity?.value); if (!on || !g) { v.unit_price_measurement = null; return; } v.unit_price = Math.round((v.price * 100) / g); v.unit_price_measurement = { reference_value: 100, reference_unit: 'g' }; });
// ?media: made-up photos and a test video in the fields a merchant fills in, to check the layouts that use them.
let mid = 9000; const pic = (name, w) => { const o = { _src: `/assets/sl-img-${name}-${w}.webp`, media_type: 'image', alt: '', id: ++mid, src: name, width: w, height: w }; o.preview_image = o; return o; };
const clip = (name, w) => ({ _src: '/__media/test.webm', media_type: 'video', alt: 'Test video', id: ++mid, preview_image: pic(name, w) });
const own = { 'moringa-powder': [pic('ing-moringa', 1400), pic('pack', 600), pic('shelf', 1400), clip('leaf', 1600)], 'chamomile-tea': [pic('ing-chamomile', 1400)] };
const extra = { 'moringa-powder': { band_media: clip('stir', 1400), pack_image: pic('pack', 600), details_media: pic('stages', 1400), first_pack_media_2: clip('leaf', 1600) } };
const plain = new Map();
function setMedia(on) {
  for (const p of products) {
    if (!plain.has(p)) plain.set(p, { media: p.media, featured_media: p.featured_media, stem_leaf: p.metafields.stem_leaf });
    const was = plain.get(p); const m = on ? own[p.handle] || [] : was.media;
    Object.assign(p, { media: m, images: m.filter((x) => x.media_type === 'image'), featured_media: m[0] || null, featured_image: m[0] || null });
    p.metafields.stem_leaf = on && extra[p.handle] ? { ...was.stem_leaf, ...mf(extra[p.handle]) } : was.stem_leaf;
  }
  for (const st of Object.values(shown)) { const t = st.teas; if (t) t.metafields = on ? { stem_leaf: mf({ banner_media: pic('ing-chamomile', 1400), banner_media_mobile: clip('pour', 900), banner_heading: 'Teas, banner heading from the collection field', banner_text: 'Text from the collection field.\nSecond line.', card_media: pic('breakfast', 1400) }) } : {}; }
}
const pageFields = () => ({ stem_leaf: mf({ banner_media: pic('vials', 1400), banner_media_mobile: clip('spoon', 1400), banner_heading: 'Heading from the page field', banner_text: 'Text from the page field.' }) });
const fixture = rows('test/fixtures/batch.json');
const batches = { [fixture.handle]: { system: { handle: fixture.handle, url: `/pages/batch-report/${fixture.handle}` }, ...mf({ ...fixture, is_sample: true, product: null, tests: fixture.tests.map(mf) }) } };
const needs = { 'test-need': { system: { handle: 'test-need', url: '/pages/need/test-need' }, ...mf({ title: 'Test need', explainer: 'Made-up text for the preview.', evidence_note: 'Made-up text for the preview.', related_products: null }) } };
const content = rows('content/content.json');
const link = ([title, to]) => { const [k, h] = to.split(':'); return { title, url: k === 'catalog' ? '/collections/all' : k === 'collection' ? `/collections/${h}` : k === 'blog' ? `/blogs/${h}` : `/pages/${h}`, links: [], active: false, child_active: false, current: false, handle: h, levels: 0 }; };
const menus = Object.fromEntries(content.menus.map((m) => [m.handle, { title: m.title, handle: m.handle, links: m.items.map(link), levels: 1 }]));
const group = (c, list) => ({ ...c, url: `/collections/${c.handle}`, products: list, all_products_count: list.length, products_count: list.length, filters: [], sort_options: [{ value: 'manual', name: 'Featured' }], sort_by: '', default_sort_by: 'manual', description: `<p>${c.description}</p>`, all_types: [], metafields: {} });
const groups = (list) => Object.fromEntries(rows('catalogue/collections.json').map((c) => [c.handle, group(c, list.filter((p) => p._in.includes(c.handle)))]));
const shown = { live: groups(products), drafts: groups([]) };
// Shopify always has collections.all (every product), even when no collection of that name was made.
const allOf = (st) => shown[st].all || group({ handle: 'all', title: 'All products', description: '' }, st === 'live' ? products : []);
const articles = [...rows('catalogue/explainers.json').map((e) => ({ ...e, body: e.sections.map(([h, x]) => `<h2>${h}</h2><p>${x}</p>`).join('') })), ...content.guides].map((e) => ({ id: e.handle, title: e.title, handle: e.handle, url: `/blogs/learn/${e.handle}`, excerpt: e.summary, excerpt_or_content: e.summary, content: e.body, image: null, author: 'STEM & LEAF', published_at: '2026-12-19', comments_count: 0, comments: [], tags: e.tags || [] }));
// SL_ARTICLES: a JSON file of the store's Learn articles (handle, title, tags, body, summary, author, createdAt, updatedAt), read from
// Shopify and kept outside the project, so the Learn pages can be checked with real text. Without it, the articles above.
if (process.env.SL_ARTICLES && fs.existsSync(process.env.SL_ARTICLES)) {
  articles.length = 0;
  for (const e of JSON.parse(fs.readFileSync(process.env.SL_ARTICLES, 'utf8'))) articles.push({ id: e.handle, title: e.title, handle: e.handle, url: `/blogs/learn/${e.handle}`, excerpt: e.summary, excerpt_or_content: e.summary || e.body, content: e.body, image: null, author: e.author?.name || 'STEM & LEAF', published_at: e.createdAt, updated_at: e.updatedAt, comments_count: 0, comments: [], tags: e.tags || [], metafields: {} });
  articles.reverse();
}
// ?media: concept pictures as the articles' featured images, to see the Learn pages with photos.
// The picture is chosen from the handle (an ingredient name gives its picture), so no article handle is written here.
const herbs = ['ashwagandha', 'butterfly-pea', 'chamomile', 'milk-thistle', 'moringa', 'spirulina'];
const plainPics = ['range', 'breakfast', 'vials', 'spoon', 'shelf', 'scan', 'stir'];
const herbOf = (a) => herbs.find((k) => a.handle.startsWith(k));
const articlePic = (a, i) => { const h = herbOf(a); if (!h) return plainPics[i % plainPics.length];
  return a.handle.split('-').length <= h.split('-').length + 1 ? 'guide-' + (h === 'butterfly-pea' ? 'butterfly-pea-flower' : h) : 'ing-' + h; };
const picWidth = (n) => (n.startsWith('guide-') ? 1800 : n === 'range' ? 2400 : 1400);
const setArticleMedia = (on) => { let plain = 0; articles.forEach((a) => { const n = articlePic(a, herbOf(a) ? 0 : plain++); a.image = on ? pic(n, picWidth(n)) : null; }); };
const allTags = [...new Set(articles.flatMap((a) => a.tags))];
const blogOf = (list, tag) => ({ articles: tag ? list.filter((a) => a.tags.some((t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-') === tag)) : list, articles_count: list.length, title: 'Learn', url: '/blogs/learn', handle: 'learn', comments_enabled: false, all_tags: list.length ? allTags : [], tags: [] });
const learn = { live: blogOf(articles), drafts: blogOf([]) };
const near = (a) => { const i = articles.indexOf(a); return { next_article: articles[i + 1] || null, previous_article: articles[i - 1] || null }; };
let state = 'live'; let posted = false; let postErr = false; let media = false; let bag = { lines: [], codes: [] }; let queue = Promise.resolve();
const hex = (h) => { if (!/^#[0-9a-f]{6}$/i.test(h || '')) return h; const n = parseInt(h.slice(1), 16); const o = { red: n >> 16, green: (n >> 8) & 255, blue: n & 255, rgb: `${n >> 16} ${(n >> 8) & 255} ${n & 255}`, alpha: 1 }; o.toString = () => h; return o; };
const sd = js('config/settings_data.json'); const cur = typeof sd.current === 'string' ? sd.presets[sd.current] : sd.current;
const defs = {}; for (const g of js('config/settings_schema.json')) for (const s of g.settings || []) if (s.id && s.default !== undefined) defs[s.id] = s.default;
const settings = { ...defs, ...cur };
settings.color_schemes = Object.entries(cur.color_schemes).map(([id, s]) => ({ id, settings: Object.fromEntries(Object.entries(s.settings).map(([k, v]) => [k, hex(v)])) }));
const port = Number(process.env.PORT) || 4599;
// The cart, shaped like Shopify's own. A line is [variant id, quantity], newest first.
const CODES = { TEST10: 'order', TESTDEL: 'delivery' };
const readBag = (cookie = '') => { try { const b = JSON.parse(decodeURIComponent(cookie.match(/(?:^|; )sl_bag=([^;]*)/)?.[1] || '')); return { lines: b.lines, codes: b.codes }; } catch { return { lines: [], codes: [] }; } };
const bagCookie = () => `sl_bag=${encodeURIComponent(JSON.stringify(bag))}; Path=/; SameSite=Lax`;
const byV = (id) => products.find((p) => p.variants[0].id === Number(id));
function cartOf() {
  const items = bag.lines.map(([id, quantity], index) => { const product = byV(id); const variant = product.variants[0]; const line = variant.price * quantity;
    return { index, id: variant.id, key: `${variant.id}:preview`, quantity, product, variant, product_id: product.id, variant_id: variant.id, title: product.title, url: product.url, image: null, price: variant.price, original_price: variant.price, final_price: variant.price, original_line_price: line, final_line_price: line, line_level_discount_allocations: [], properties: [], options_with_values: [], parent_relationship: { parent: null }, instructions: null }; });
  const sum = items.reduce((a, i) => a + i.final_line_price, 0); const off = bag.codes.includes('TEST10') ? Math.round(sum / 10) : 0;
  const apps = off ? [{ type: 'discount_code', title: 'TEST10', total_allocated_amount: off, target_type: 'line_item' }] : [];
  const full = items.length > 0;
  return { equals: () => !full, gt: () => false, geq: () => false, lt: () => false, leq: () => false, item_count: items.reduce((a, i) => a + i.quantity, 0), items, currency: { iso_code: 'INR' }, attributes: {}, original_total_price: sum, items_subtotal_price: sum, total_price: sum - off, total_discount: off, discount_applications: apps, cart_level_discount_applications: apps, taxes_included: true, duties_included: false, note: '' };
}
const cartJson = () => { const c = cartOf(); return { token: 'preview', note: '', item_count: c.item_count, currency: 'INR', total_price: c.total_price, total_discount: c.total_discount, items: c.items.map((i) => ({ id: i.id, variant_id: i.id, product_id: i.product_id, key: i.key, quantity: i.quantity, title: i.title, price: i.price, line_price: i.original_line_price, final_price: i.final_price, final_line_price: i.final_line_price, url: i.url })), discount_codes: bag.codes.map((code) => ({ code, applicable: Boolean(CODES[code]) })), cart_level_discount_applications: c.cart_level_discount_applications }; };
const oneSection = async (id) => { const g = base({}); const inCart = js('templates/cart.json').sections[id]; return inCart ? section(inCart.type, id, inCart, g) : section(id, id, {}, g); };
async function cartCall(q, p) {
  const raw = Buffer.concat(await Array.fromAsync(q)); const type = q.headers['content-type'] || '';
  const b = type.includes('json') ? JSON.parse(raw) : Object.fromEntries(await new Response(raw, { headers: { 'content-type': type } }).formData());
  const want = Array.isArray(b.sections) ? b.sections : String(b.sections || '').split(',').filter(Boolean); let out = null;
  if (p === '/cart/add') { const list = b.items || [{ id: b.id, quantity: b.quantity }];
    if (!list.every((x) => byV(x.id))) return [422, { status: 422, message: 'Cart Error', description: 'This product cannot be added.' }];
    for (const x of list) { const old = bag.lines.find(([id]) => id === Number(x.id)); bag.lines = [[Number(x.id), (old?.[1] || 0) + (Number(x.quantity) || 1)], ...bag.lines.filter((l) => l !== old)]; }
    const made = cartJson().items[0]; out = b.items ? { items: [made] } : made; }
  if (p === '/cart/change') { const line = bag.lines[b.line - 1]; if (line) line[1] = Number(b.quantity); bag.lines = bag.lines.filter((l) => l[1] > 0); }
  if (p === '/cart/update' && b.discount !== undefined) bag.codes = [...new Set(String(b.discount).split(',').map((c) => c.trim().toUpperCase()).filter(Boolean))];
  out ||= cartJson(); if (want.length) { out.sections = {}; for (const id of want) out.sections[id] = await oneSection(id); }
  return [200, out];
}
const shopPages = Object.fromEntries(content.pages.map((c) => [c.handle, { title: c.title, handle: c.handle, url: `/pages/${c.handle}` }]));
const base = (over) => ({ settings, pages: shopPages, theme: { role: process.env.SL_THEME_ROLE || 'development' }, products, collections: Object.assign(Object.values(shown[state]), shown[state], { all: allOf(state) }), blogs: { learn: learn[state] }, linklists: menus, shop: { name: 'Stem & Leaf', url: 'https://shop.example', policies: [], money_format: '₹{{amount}}', customer_accounts_enabled: true, brand: {}, enabled_payment_types: [], permanent_domain: 'shop.example', metaobjects: {} }, cart: cartOf(), customer: null, request: { locale: { iso_code: 'en' }, page_type: 'index', origin: 'https://shop.example', path: '/', design_mode: false }, routes: { root_url: '/', all_products_collection_url: '/collections/all', collections_url: '/collections', account_url: '/account', account_login_url: '/account/login', storefront_login_url: '/login', cart_url: '/cart', cart_add_url: '/cart/add', cart_change_url: '/cart/change', cart_update_url: '/cart/update', search_url: '/search', predictive_search_url: '/search/suggest' }, localization: { available_countries: [], available_languages: [], country: { iso_code: 'IN', name: 'India', currency: { iso_code: 'INR', symbol: '₹' } }, language: { iso_code: 'en', endonym_name: 'English' } }, metaobjects: { need_category: { values: [] }, batch_report: Object.assign({ values: Object.values(batches) }, batches), supplier: { values: [] } }, content_for_header: "<script>window.Shopify={designMode:false,routes:{root:'/'},currency:{active:'INR'},formatMoney:(c)=>c,bind:(f,s)=>()=>f.apply(s,arguments)}</script>", canonical_url: 'https://shop.example/', current_page: 1, page_title: 'Preview', page_description: '', template: { name: 'index', suffix: null }, scheme: null, predictive_search: null, ...over });
const pick = (type, v) => type === 'link_list' ? menus[v] : type === 'collection' ? shown[state][v] : type === 'blog' ? (v ? learn[state] : undefined) : type === 'product' ? byH(v) : type === 'color' ? hex(v) : v;
const resolve = (defsList = [], vals = {}) => Object.fromEntries(defsList.filter((s) => s.id).map((s) => [s.id, pick(s.type, vals[s.id] ?? s.default)]));
async function section(type, id, conf, globals) {
  const src = rd(`sections/${type}.liquid`); const sc = schemaOf(src); const bdefs = Object.fromEntries((sc.blocks || []).map((b) => [b.type, b.settings]));
  const order = conf.block_order || Object.keys(conf.blocks || {});
  const blocks = order.filter((b) => conf.blocks[b] && !conf.blocks[b].disabled).map((b) => conf.blocks[b].type.startsWith('shopify://apps/') ? { id: b, type: '@app', settings: {}, shopify_attributes: '', app: conf.blocks[b].type } : ({ id: b, type: conf.blocks[b].type, settings: resolve(bdefs[conf.blocks[b].type], conf.blocks[b].settings), shopify_attributes: '' }));
  const tpl = eng.parse(strip(src));
  const g = { ...globals, section: { id, settings: resolve(sc.settings, conf.settings), blocks, index: 1, location: 'template' } };
  if (media && type === 'sl-hero') g.section.settings.video = clip('hero', 2400);
  const html = await eng.render(tpl, g, { globals: g });
  return `<${sc.tag || 'div'} id="shopify-section-${id}" class="shopify-section ${sc.class || ''}">${html}</${sc.tag || 'div'}>`;
}
async function page(template, over) {
  const g = base(over); const t = js(`templates/${template}.json`); let out = '';
  for (const id of t.order) if (!t.sections[id].disabled) out += await section(t.sections[id].type, id, t.sections[id], g);
  const lay = eng.parse(strip(rd(`layout/${t.layout || 'theme'}.liquid`)));
  const gl = { ...g, content_for_layout: out };
  return (await eng.render(lay, gl, { globals: gl })).replace('</head>', '<script src="/__section.js" defer></script></head>');
}
// Search: a rough stand-in for Shopify's matching, for layout checks only. Every typed word must start a word of the product's title,
// type or vendor (Shopify's default fields), or of a collection, article or page title. /search/suggest gives the results under the box, /search?q= the results page.
const wordsOf = (t) => String(t ?? '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const hits = (q, ...fields) => { const typed = wordsOf(q); const have = fields.flatMap(wordsOf); return typed.length > 0 && typed.every((x) => have.some((y) => y.startsWith(x))); };
const findAll = (q) => ({ products: products.filter((p) => state === 'live' && hits(q, p.title, p.type, p.vendor)), collections: Object.values(shown[state]).filter((c) => c.products_count > 0 && hits(q, c.title)),
  articles: learn[state].articles.filter((a) => hits(q, a.title)), pages: Object.values(shopPages).filter((p) => hits(q, p.title)) });
const suggest = (u) => { const q = (u.searchParams.get('q') || '').trim(); const lim = Number(u.searchParams.get('resources[limit]')) || 10;
  const types = (u.searchParams.get('resources[type]') || 'query,product,collection,page').split(','); const found = findAll(q); const typed = wordsOf(q); const last = typed.pop() || '';
  const words = [...new Set(products.flatMap((p) => [...wordsOf(p.title), ...wordsOf(p.type)]))].filter((w) => last && w.startsWith(last) && w !== last);
  const queries = words.map((w) => { const text = [...typed, w].join(' '); const lead = text.slice(0, q.length); return { text, url: `/search?q=${encodeURIComponent(text)}`, styled_text: lead.toLowerCase() === q.toLowerCase() ? `<mark>${esc(lead)}</mark><span>${esc(text.slice(q.length))}</span>` : esc(text) }; });
  const take = (type, list) => (types.includes(type) ? list.slice(0, lim) : []);
  return { performed: true, terms: q, resources: { products: take('product', found.products), collections: take('collection', found.collections), articles: take('article', found.articles), pages: take('page', found.pages), queries: take('query', queries) } }; };
const searchOf = (u) => { const q = (u.searchParams.get('q') || '').trim(); const f = q ? findAll(q) : { products: [], articles: [], pages: [] };
  const results = [...f.products.map((p) => ({ ...p, object_type: 'product' })), ...f.articles.map((a) => ({ ...a, object_type: 'article' })), ...f.pages.map((p) => ({ ...p, content: '', object_type: 'page' }))];
  return { performed: u.searchParams.has('q'), terms: q, results, results_count: results.length, filters: [], sort_options: [], types: ['product', 'article', 'page'] }; };
const route = (u) => { const p = u.pathname; let m; const cust = u.searchParams.has('customer') ? { customer: customerOf(u.searchParams.get('customer')) } : {};
  if (p === '/') return ['index', { ...cust }]; if ((m = p.match(/^\/collections\/(.+)/)) && shown[state][m[1]]) return ['collection', { collection: shown[state][m[1]], template: { name: 'collection' } }];
  if (p === '/collections') return ['list-collections', { collections: Object.values(shown[state]), template: { name: 'list-collections' } }];
  if (p === '/blogs/learn') return ['blog', { blog: learn[state], current_tags: [], template: { name: 'blog' } }];
  if ((m = p.match(/^\/blogs\/learn\/tagged\/(.+)/))) { const tag = allTags.find((t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-') === m[1]); return tag && state === 'live' ? ['blog', { blog: blogOf(articles, m[1]), current_tags: [tag], template: { name: 'blog' } }] : null; }
  if ((m = p.match(/^\/blogs\/learn\/(.+)/))) { const a = articles.find((x) => x.handle === m[1]); return a ? ['article', { article: a, blog: { ...learn[state], ...near(a) }, template: { name: 'article' } }] : null; }
  if (p === '/search') return ['search', { search: searchOf(u), template: { name: 'search' } }];
  if ((m = p.match(/^\/products\/(.+)/)) && byH(m[1])) return ['product', { product: byH(m[1]), page_title: byH(m[1])._seo[0], page_description: byH(m[1])._seo[1], template: { name: 'product' }, request: { ...base().request, page_type: 'product' } }];
  if ((m = p.match(/^\/pages\/batch-report\/(.+)/))) return batches[m[1]] ? ['metaobject/batch_report', { metaobject: batches[m[1]], template: { name: 'metaobject' } }] : null;
  if ((m = p.match(/^\/pages\/need\/(.+)/)) && needs[m[1]]) return ['metaobject/need_category', { metaobject: needs[m[1]], template: { name: 'metaobject' } }];
  if ((m = p.match(/^\/pages\/(.+)/))) { const c = content.pages.find((x) => x.handle === m[1]); if (c) return [`page.${c.template}`, { page: { title: c.title, content: '', handle: c.handle, metafields: media ? pageFields() : {} }, page_title: c.title, page_description: c.description || '', template: { name: 'page', suffix: c.template }, request: { ...base().request, page_type: 'page', path: p }, ...cust }]; }
  if (p === '/pages/contact') return ['page.contact', { page: { title: 'Contact', content: '', handle: 'contact' }, template: { name: 'page', suffix: 'contact' } }]; // Shopify makes this page itself
  if (p === '/password') return ['password', { template: { name: 'password' } }];
  if (p === '/cart') return ['cart', { template: { name: 'cart' } }]; return null; };
// The gift card page is one plain template with a layout of its own, so it is drawn with a made-up card.
const giftCard = () => { const g = base({ gift_card: { balance: 100000, code: 'TESTTESTTESTTEST', enabled: true, expired: false, qr_identifier: 'test', url: '/' }, template: { name: 'gift_card' } }); return eng.render(eng.parse(strip(rd('templates/gift_card.liquid'))), g, { globals: g }); };
const types = { '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png' };
http.createServer(async (q, s) => { const u = new URL(q.url, 'http://x'); try {
  if (u.pathname.startsWith('/assets/')) { const f = path.join(R, u.pathname); if (!fs.existsSync(f)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); return s.end(fs.readFileSync(f)); }
  if (u.pathname.startsWith('/vendor/')) { const f = path.join(import.meta.dirname, 'vendor', path.basename(u.pathname)); s.writeHead(fs.existsSync(f) ? 200 : 404, { 'content-type': 'text/javascript' }); return s.end(fs.existsSync(f) ? fs.readFileSync(f) : ''); }
  if (u.pathname === '/__section.js') { s.writeHead(200, { 'content-type': 'text/javascript' }); return s.end(['sections', 'snippets'].flatMap((d) => fs.readdirSync(path.join(R, d)).filter((f) => f.endsWith('.liquid')).map((f) => rd(`${d}/${f}`).match(/\{%-?\s*javascript\s*-?%\}([\s\S]*?)\{%-?\s*endjavascript/)?.[1]).filter(Boolean)).map((x) => `(() => {${x}})();`).join('\n')); }
  if (u.pathname === '/__missing') return s.end([...missing].join('\n'));
  if (u.pathname.startsWith('/__media/')) { const f = path.join(process.env.SL_MEDIA_DIR || path.join(import.meta.dirname, 'media'), path.basename(u.pathname)); if (!fs.existsSync(f)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': 'video/webm' }); return s.end(fs.readFileSync(f)); }
  // One page at a time, so that two tabs in different states never mix.
  const turn = queue; let done; queue = new Promise((r) => { done = r; }); await turn;
  try {
  state = u.searchParams.has('drafts') ? 'drafts' : 'live'; posted = u.searchParams.has('posted'); media = u.searchParams.has('media'); setMedia(media); setArticleMedia(media); postErr = u.searchParams.get('posted') === 'error'; setSold(u.searchParams.get('soldout')); setUnit(u.searchParams.has('unitprice')); pageNo = Number(u.searchParams.get('page')) || 1;
  bag = readBag(q.headers.cookie); const head = { 'content-type': 'text/html; charset=utf-8' };
  if (u.searchParams.has('cart')) { bag = { lines: [[104, 1], [100, 1]], codes: [] }; head['set-cookie'] = bagCookie(); }
  const at = u.pathname.replace(/\.js(on)?$/, '');
  if (q.method === 'POST' && ['/cart/add', '/cart/change', '/cart/update'].includes(at)) { const [code, out] = await cartCall(q, at); s.writeHead(code, { 'content-type': 'application/json', 'set-cookie': bagCookie() }); return s.end(JSON.stringify(out)); }
  if (at === '/cart' && at !== u.pathname) { s.writeHead(200, { 'content-type': 'application/json' }); return s.end(JSON.stringify(cartJson())); }
  if (u.pathname === '/cart' && q.method === 'POST') { s.writeHead(200, head); return s.end('<!doctype html><title>Preview</title><body style="font:18px sans-serif;max-width:32em;margin:4em auto"><h1>Checkout opens here</h1><p>Shopify runs the checkout, so it is not part of this local preview.</p><p><a href="/">Back to the shop</a></p>'); }
  // The results under the search box: made-up photos (?media) and drafts (?drafts) follow the page that asked.
  if (u.pathname === '/search/suggest') { const from = q.headers.referer ? new URL(q.headers.referer).searchParams : new URLSearchParams(); if (from.has('media')) { media = true; setMedia(true); setArticleMedia(true); } if (from.has('drafts')) state = 'drafts'; const h = await section('predictive-search', 'predictive-search', {}, base({ predictive_search: suggest(u) })); s.writeHead(200, head); return s.end(h); }
  const one = u.searchParams.get('section_id'); if (one?.startsWith('cart-')) { const h = await oneSection(one); s.writeHead(200, head); return s.end(h); }
  // ?section_id= on a page: that one section, as Shopify's Section Rendering API gives it. ?fail=<page> makes that page of it fail, to test errors.
  if (one) { const r = route(u); const conf = r && js(`templates/${r[0]}.json`).sections[one]; if (!conf || Number(u.searchParams.get('fail')) === pageNo) { s.writeHead(conf ? 500 : 404, head); return s.end(''); }
    const h = await section(conf.type, one, conf, base(r[1])); s.writeHead(200, head); return s.end(h); }
  if (u.pathname === '/gift-card') { const h = await giftCard(); s.writeHead(200, head); return s.end(h); }
  const r = route(u); if (!r) { s.writeHead(404, { 'content-type': 'text/html' }); return s.end(await page('404', { template: { name: '404' } })); }
  const h = await page(...r); s.writeHead(200, head); s.end(h);
  } finally { done(); }
} catch (e) { console.error(u.pathname, e.stack?.slice(0, 900)); if (!s.headersSent) s.writeHead(500); s.end('ERR ' + e.message); } }).listen(port, '127.0.0.1', () => console.log(`Preview: http://localhost:${port}`));
