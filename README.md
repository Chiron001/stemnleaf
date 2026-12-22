# STEM & LEAF storefront

Shopify theme built on Dawn 16.2.0, plus the rules and scripts behind it.

| Folder | What it holds |
| --- | --- |
| `sections`, `snippets`, `assets`, `templates`, `config`, `layout`, `locales` | The Shopify theme. Brand files start with `sl-`. |
| `backend` | The product catalogue, page content, assessment rules, tests and store scripts. Shopify ignores this folder. |

## Branches

- `build/storefront-mvp`: current work. Connect this one to a draft theme.
- `main`: only what has been approved for the live store. A push to a branch that is connected to the live theme changes the live store.

## Preview on this computer

```
cd tools/preview
npm install
npm start
```

Open http://localhost:4599. Refresh the page after a change. It renders the real theme files with the products in `backend/catalogue`. Checkout, sign-in, search and filters only work on Shopify.

- The normal address shows the site as it will look once the products are approved.
- Add `?drafts` to an address to see it as shoppers would see it today, while the products and guides are still drafts.
- Add `?customer` to the account page to see it signed in.

## Change the navbar

The navbar is in the theme, not in the Shopify menus, so a change only affects the theme you are editing. In the theme editor, open Header. Each "Menu" block is one word in the navbar. The "Picture row" and "Plain link" blocks below it go in its panel. To use a Shopify menu instead, change the desktop menu type to dropdown, mega menu or drawer.

The same settings are in `sections/header-group.json`.

## Change the footer

The footer works the same way. Open Footer in the theme editor. Each "Column" block is one heading, and the "Link" blocks below it are its links. Social links appear once they are filled in under Theme settings, Social media. Email sign-ups are saved in Shopify under Customers. The settings are in `sections/footer-group.json`. Add `?posted` to a preview address to see the message after signing up.

The footer runs the full width of the screen, as on seed.com. Logo and statement share a row on computers, and the statement stays on one line from 750 px up (on a phone it wraps). The closing line, "Better Health. Made Simple.", is set in Jost, the typeface of the logo. Its picture waits behind the footer at the bottom of the window: at the end of the page the footer slides up off it, and covers it again on the way back up. Once most of the picture shows, the words rise into view one after another; with reduced motion turned on they simply show. The closing line is sized to fill one line at about 27 characters; longer text wraps onto a second line.

## Change a product

1. Edit `backend/catalogue/products.json`. Text that every product shares is in `shared.json`.
2. When a missing fact is confirmed, put it in that product's `to_confirm` block. The cost per serving is worked out from the price and the servings.
3. Run this in `backend`:

```
npm test
npm run sync-range
npm run check-claims
npm run sync-catalogue
```

The last command only shows what it would change in the store. Add `-- --apply` to write the changes. New products are always created as drafts. The script never changes the status of a product and never deletes anything.

`check-claims` stops on wording we do not allow, such as health promises. Add `-- --store` to check the store as well.

## The home page

The sections and their order are in `templates/index.json`. Reviews, the product rows and the four numbered proof cards are still there but switched off. Turn one on in the theme editor with the eye icon.

- **Colours.** The site uses the brand green `#10291F`, lighter and darker shades of that green (`#E0EDE6`, `#CFE2D8`, `#1B3C2F`), off-white, and see-through versions of these. Do not add grey or another green. Only the logo keeps its own leaf green.
- **How Stem & Leaf works.** This is the section "SL steps with a picture" (`sections/sl-steps.liquid`). Each step is a block, so you can add, remove or reorder steps in the theme editor. Its "Style" setting has two looks. "Numbered list beside a picture" (on the home page now) shows large step numbers down the right, with the heading, button and picture staying in view on the left on a computer. The step in the middle of the screen gets a dark number and a dark line. "Dark panel" is the earlier look: a see-through green panel over a photo.
- **Header.** The header has no bar: at the very top of a page the logo and links sit on the page with no glass, then turn into see-through pills as soon as the page scrolls, and stay at the top while it scrolls under them. The first section of a page runs up under them. From 750 px wide there are two pills: the logo with the menu, and search, sign in and cart. There is clear room between the logo and the menu. On a phone, as on seed.com, the logo has a pill of its own, and so do search, the cart and the menu button. The open phone menu is a glass bar with the menu tabs and sign in. On every screen size the header slides away once the footer fills the lower part of the screen, and comes back when the visitor scrolls up or tabs into it. The pills have no border and no shadow, and look the same everywhere, as on seed.com: see-through grey glass with white words and an off-white Cart button, over light and dark parts of the page alike. The glass darkens the page behind it a little and there is a faint shadow under the words. That keeps white words at about 3:1 contrast over the lightest sections. Making the glass lighter makes the words harder to read.
- **Frosted glass.** "Read our label" and the app waitlist (and "How Stem & Leaf works" in its "Dark panel" style) sit on a photo, with a see-through green panel over it, as on seed.com. Change the photo under "Photo behind the panel" in each section. Choose "None" there for a plain panel. Keep the photo calm behind the text: a bright white area right behind the words makes them hard to read. The app waitlist on the home page shows the leaf photo, mirrored so it does not look like the one behind "Read our label", with the same room above and below its panel as between sections.
- **Announcement bar.** Each message stays on one line, in small text. A phone has room for about 40 characters, so each announcement has a "Shorter text for phones" (in the theme editor, under the announcement). Keep it under about 40 characters; a longer one ends in "…". Leave it empty to show the full text on phones too.
- **Product page.** The details beside the pictures stop just below the header pills while the pictures scroll. With the open-and-close panels (At a glance and the rest) under the buy button the details column is taller than most screens, so it stays put only for a short stretch and then scrolls up with the page. "The rest of the range" lists two products per type; "See all teas" and "See all powders" open the rest.
- **Product page on phones (after seed.com).** Below 750 px only; tablets and computers keep their layout. The short description is in full ink. After the panels, an "Also in the range" card (snippets/sl-pair.liquid, block "SL also in the range (phones)") shows one more product with its price, pack size, cost per serving and an Add button: the product picked in the editor, otherwise one of another type (a tea on a powder page, a powder on a tea page). Real prices only, no made-up saving. In "Your first pack" the heading sits on the left, the large picture comes straight under it, then the steps on a faint track; steps not yet reached stay faded until they scroll up (not with reduced motion). The large picture there is now the notebook picture rather than a third copy of the ingredient photo. Under "What is in it" the botanical name sits below each ingredient in small mono capitals. The questions show the first three, then a "View all questions" button (SL FAQ setting "Questions shown on phones"; 0 shows all). The floating Add to cart bar that appears while scrolling is see-through glass like Seed's (#10291F at 66% with blur, on every screen size); it turns solid where the browser has no blur or the visitor asks for less transparency.
- **Shop by routine.** A product joins a tab when it has the tab's tag: `routine-morning`, `routine-afternoon`, `routine-evening` or `routine-kitchen`. A tab without products stays hidden, and so does the whole section. The products in a tab are one row that scrolls sideways. On a phone the next card peeks in at the screen edge, and arrows below move one card at a time. On a computer up to four cards sit beside the photo, and the arrows appear only when a tab has more.
- **Expert panel.** The people are one row that scrolls sideways too: one card and a bit of the next on a phone, three across from 750 px. The arrows appear only when there are more cards than fit (`assets/sl-slider.js`, `snippets/sl-slider-nav.liquid`).
- **Typeface.** Every heading and every line of text is set in Geist, as seed.com uses one typeface for everything. Headlines are light (350) with tight spacing (-0.025em, line height 1.1), the settings Seed uses; text is 400, with 500 and 600 for emphasis. Seed's own typeface, Seed Sans, belongs to Seed and is not for sale, so Geist (free, SIL Open Font License) stands in as the closest match. IBM Plex Mono stays for small labels and codes, and the logo's typeface (Jost) only for the footer closing line. Everything is set in `snippets/sl-fonts.liquid`.
- **Text sizes.** Text was made a little smaller across the site in December 2026. Headings are about 10% smaller, body text about 6% (now 16.5 px), and small print about 3%. Spacing did not change. The sizes are in `assets/sl.css`. Theme headings outside the brand sections follow "Heading scale" in the theme settings, now 100%.
- **Room between sections (home page).** Every section has the same room above and below its content: 70px on a phone, about 104px at 1440 px wide, at most 145px (`--sl-space` in sl.css). When two sections in a row share a background colour, the second starts with half that room, so the gap is one and a half times the room rather than double. Other pages still use their earlier spacing.
- **Batch codes.** The code field opens `/pages/batch?code=...`. Until the first real batch report is added, that page says reports are not live yet.
- **Expert panel.** The people shown now are invented, and nothing on the page says so. A live theme leaves them out, and hides the section while nobody real is in it. For a real person, add the name, qualification and photo, then untick "This is a sample person". Do this only with their written agreement and a registration you have checked. The same people are in `templates/page.experts.json`.
- **Tool cards.** Each card shows a photo with a small note on it. Both are set on the card, and an own photo replaces the concept image.
- **Waitlists.** The app, guide, tracker, consult and "coming soon" forms save an email address in Shopify under Customers, with the tag `waitlist` and a second tag for the form. Shopify's form cannot save a phone number.
- **Pages for tools that are not open yet.** `guide`, `nutrition-tracker`, `book-a-consult`, `expert-panel` and `coming-soon` each use their own template, such as `templates/page.guide.json`. Change the wording there when a tool opens.

## Change the assessment

Edit `backend/assessment-rules.json`, then run this in `backend`:

```
npm run sync-rules
npm test
```

The rules are a draft until a qualified nutrition professional has reviewed them. A product is suggested only after its label has been checked and `label_checked` is set to `true`. Until then the assessment gives general ideas and no product.

## Before launch

Shoppers never see an empty field. A missing product fact shows "Shown on the pack", so check that it really is printed on the pack. Other missing facts are left out. The theme editor still marks each missing fact: `{{PLACEHOLDER: ...}}`, `{{MISSING: ...}}`, `{{TO BE VERIFIED}}` or `{{BATCH REPORT PENDING}}`. Do not guess these.

The facts supplied on 20 December 2026 are working values. Check each one before the products go on sale: pack sizes, serving sizes, botanical names, processing, allergens, storage and shelf life against the labels, and the nutrition table against a lab report or the supplier specification.

The licence number, addresses and contact details in the theme settings are test values. While "These are test values" is ticked there, a live theme leaves them out. The care phone number and the grievance officer's name are empty and must be filled in. Untick it only when every value is real. `npm test` fails if the test values are still there and the box is not ticked.

The "Shop by need" pages are switched off until their evidence has been reviewed. The files are kept: `sections/sl-need.liquid` and `templates/metaobject/need_category.json`.
