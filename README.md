# STEM & LEAF storefront

Shopify theme built on Dawn 16.2.0, plus the rules and scripts behind it.

| Folder | What it holds |
| --- | --- |
| `sections`, `snippets`, `assets`, `templates`, `config`, `layout`, `locales` | The Shopify theme. Brand files start with `sl-`. |
| `backend` | Assessment rules, tests and store scripts. Shopify ignores this folder. |

## Branches

- `build/storefront-mvp`: current work. Connect this one to a draft theme.
- `main`: only what has been approved for the live store. A push to a branch that is connected to the live theme changes the live store.

## Preview on this computer

```
cd tools/preview
npm install
npm start
```

Open http://localhost:4599. Refresh the page after a change. It renders the real theme files with the sample data. Checkout, sign-in, search and filters only work on Shopify. Add `?customer` to the account page to see it signed in.

## Change the assessment

Edit `backend/assessment-rules.json`, then run this in `backend`:

```
npm run sync-rules
npm test
```

The rules are a draft until a qualified nutrition professional has reviewed them.

## Before launch

Anything shown as `{{PLACEHOLDER: ...}}` on the site is a fact that still has to be supplied. Do not guess these.
