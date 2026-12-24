# Shopify Flow: assessment details into customer fields

The details step at the end of the free assessment sends Shopify's customer form. A theme form cannot write customer fields, so it sends the answers as tags, for example `sl-age:34` or `sl-formats:Powder`. The tag name is the key of the customer field (namespace `stem_leaf`, see `../definitions/customer-metafields.json`). Allergy and safety answers are never sent.

This Flow workflow copies the tags into the fields, then removes the `sl-` tags. The `assessment` tag stays, so you can still find everyone who took it.

1. Open Shopify Flow (a free Shopify app) and choose **Create workflow**.
2. Trigger: **Customer tags added**. It also fires when a new customer is created with tags, which is what the form does for a new email.
3. Condition: **Customer / Tags**, at least one tag **starts with** `sl-age:` (with the colon). Not "is equal to": the tag is `sl-age:34`, so an exact match never succeeds, the run still says Completed, and nothing is copied.
4. Then, action: **Send Admin API request**. Mutation: `metafieldsSet`. Input: paste the whole of `set-customer-fields.liquid`.
5. After it, a second **Send Admin API request**. Mutation: `customerUpdate`. Input: paste the whole of `remove-assessment-tags.liquid`. It gives the customer back every tag except the `sl-` ones (Flow has no `tagsRemove`).
6. Turn the workflow on. One workflow is enough: a second one with "Customer created" would run everything twice.

Existing customers: when the form gets an email that is already a customer, Shopify only updates their email consent and adds no tags (seen on 2026-12-24), so their answers are not saved. Only new contacts get the fields.

If you change an answer label in `../assessment-rules.json`, change the same choice in the customer field too (`npm run setup` adds new fields, but does not edit existing ones). `npm test` fails when the two disagree.
