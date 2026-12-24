# Shopify Flow: assessment details into customer fields

The details step at the end of the free assessment sends Shopify's customer form. A theme form cannot write customer fields, so it sends the answers as tags, for example `sl-age:34` or `sl-formats:Powder`. The tag name is the key of the customer field (namespace `stem_leaf`, see `../definitions/customer-metafields.json`). Allergy and safety answers are never sent.

This Flow workflow copies the tags into the fields, then removes the `sl-` tags. The `assessment` tag stays, so you can still find everyone who took it.

1. Open Shopify Flow (a free Shopify app) and choose **Create workflow**.
2. Trigger: **Customer tags added**.
3. Condition: **Customer / Tags**, where at least one tag contains `sl-age:`.
4. Then, action: **Send Admin API request**. Mutation: `metafieldsSet`. Input: paste the whole of `set-customer-fields.liquid`.
5. After it, a second **Send Admin API request**. Mutation: `customerUpdate`. Input: paste the whole of `remove-assessment-tags.liquid`. It gives the customer back every tag except the `sl-` ones (Flow has no `tagsRemove`).
6. Turn the workflow on. Then duplicate it and change the trigger of the copy to **Customer created**, so that new customers are covered as well as existing ones.

If you change an answer label in `../assessment-rules.json`, change the same choice in the customer field too (`npm run setup` adds new fields, but does not edit existing ones). `npm test` fails when the two disagree.
