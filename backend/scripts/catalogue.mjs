// Reads the catalogue and fills in each product's fields. The store sync, the theme sync, the tests and the preview all use this.
import fs from 'node:fs';
export const read = (p) => JSON.parse(fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const given = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null && v !== '' && !(Array.isArray(v) && !v.length)));

// Price divided by servings, to two decimals. Null until the servings are known.
export const costPerServing = (price, servings) => (servings > 0 ? (Math.round((Number(price) * 100) / servings) / 100).toFixed(2) : null);

export function products(list = read('catalogue/products.json'), shared = read('catalogue/shared.json')) {
  return list.map((p) => {
    const fact = { ...shared, ...given(p.to_confirm) };
    const cost = costPerServing(p.price, fact.servings_per_pack);
    const who = [shared.warnings, p.check_first].filter(Boolean);
    return {
      ...p,
      vendor: shared.vendor,
      descriptionHtml: `<p>${p.description}</p>\n<p>${shared.standard_line}</p>`,
      fields: given({
        short_description: p.short_description, format: p.type, net_quantity: p.net_quantity,
        serving_size: fact.serving_size, servings_per_pack: fact.servings_per_pack, cost_per_serving: cost && { amount: cost, currency_code: 'INR' },
        ingredient_identity: p.ingredient_identity, ingredients_full: p.ingredients_full, processing_note: p.processing_note, serving_instructions: p.serving_instructions,
        origin_note: shared.origin_note, evidence_note: shared.evidence_note, storage: fact.storage, shelf_life: fact.shelf_life,
        allergens: fact.allergens, allergen_statement: fact.allergen_statement, diet_tags: fact.diet_tags, warnings: [...who, fact.label_warnings].filter(Boolean).join('\n'),
        nutrition: p.nutrition, nutrition_note: !p.nutrition ? shared.nutrition_later : p.type === 'Tea' ? shared.nutrition_note_tea : shared.nutrition_note,
        faq: [
          { question: `What is ${p.title}?`, answer: p.faq_what },
          { question: 'How do I prepare it?', answer: p.faq_prepare },
          { question: 'How do I store it?', answer: fact.storage },
          { question: 'Who should avoid it, or ask first?', answer: who.join(' ') },
        ],
      }),
    };
  });
}

// Every {{ }} marker a product still carries, for reports.
export const openFacts = (p) => [...new Set(JSON.stringify(p.fields).match(/\{\{[^}]+\}\}/g) || [])].concat(p.fields.servings_per_pack ? [] : ['{{MISSING: servings per pack}}'], p.fields.diet_tags ? [] : ['{{MISSING: vegetarian or vegan mark}}']);
