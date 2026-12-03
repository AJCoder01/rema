# Rema

**Live more with what you have.**

Friends invite you to dinner. You want to go, keep enough for groceries and still hit the protein goal you chose. Rema prices the invitation, adjusts the days ahead when the bill arrives, and helps you shop for the food you actually need.

![Rema's daybook shows flexible spending, upcoming outings and pantry stock](docs/product/daybook.webp)

[Watch the 40-second walkthrough](docs/product/walkthrough.mp4) · [Product decisions](docs/product/discovery.md) · [Architecture and calculations](docs/architecture/decisions/0001-daybook.md)

## Try it locally

Use Node.js 24 or newer with npm. The sample runs with local assets, SQLite and zero API keys.

```sh
npm ci
npm run dev
```

Open [Rema](http://127.0.0.1:4173). A new browser profile gets its own editable Bengaluru sample. **Start my plan** replaces that sample with your figures after confirmation. Workspace settings let you edit the current plan, download your records or erase the workspace.

For the production build, run `npm run build` followed by `npm start`. Both servers use port 4173 by default. Run one at a time or set `PORT`.

## Follow one decision

1. **Check dinner.** Enter ₹650 for your share and ₹120 for travel. In the fresh sample, going leaves ₹3,330 flexible, or ₹222 per day for 15 days. Skipping leaves ₹4,100. You can also protect a daily cushion in the comparison.
2. **Change the plan.** Save the outing and record a final bill of ₹845. Rema releases the ₹770 estimate, records the actual cost once and spreads the new ₹3,255 balance across the remaining days. Correct a mistaken entry in Activity.
3. **Use the food you found.** In Pantry, swap Greek yogurt for regular yogurt. Try 4 g of protein per 100 g and a 150 g serving. Rema shows the 6 g difference and suggests food already on hand. You can read an English label photo locally, check the extracted figures or enter them yourself.
4. **Choose a trade-off.** In Pantry, price a protein goal using a named product from the shopping list. Rema compares the most protein you can cover within the funded grocery amount with the lowest complete basket that covers the target. Both include other required items and fees.
5. **Build one cart.** Basket compares whole packs at each eligible shop. In the original sample, Grove Provisions costs ₹261 delivered. A third store has an expired banana quote. Save a cart, export the list or review a supported merchant cart. Record the final bill and select the stock you received.

## What the numbers mean

The demo uses fictional shops, stock and prices. Personal plans use your own quotes. A store qualifies when the locality matches, every required item has enough eligible stock, and fees and prices were checked within seven calendar days. The lowest total applies to those complete quotes. Checkout prices, promotions and availability can change.

For a compatible Shopify store, enter its `.myshopify.com` domain and the numeric variant ID of each pack. Rema builds a review link after you select the cart. You decide whether to open the store and complete checkout. Other retailers use the downloadable list. The link format is covered by automated tests. A live merchant order was outside this verification. [Shopify cart permalinks](https://shopify.dev/docs/apps/build/checkout/create-cart-permalinks)

Protein comes from the figures you confirm. Unknown labels stay unknown. Buying a product updates stock only when selected. Logging a portion updates intake. The optional protein goal belongs to the shopper.

## Engineering

React and TypeScript provide five responsive screens. One Node service owns the JSON API, integer money calculations, stock-constrained pack optimisation and transactional SQLite writes. Label recognition runs in a browser worker and loads its English model on demand. The app uses Indian rupees and the Asia/Kolkata calendar.

| Command | What it checks |
| --- | --- |
| `npm test` | Budget invariants, exhaustive pack comparisons, protein scenarios, OCR parsing, retries, persistence, isolation and HTTP behaviour |
| `npm run build` | Strict TypeScript and the Vite production bundle |
| `npm run test:e2e` | Builds the app, starts an isolated server, then drives real browser journeys including OCR, cart export, stale edits and phone layouts |

Browser tests use installed Chrome on macOS when available. Elsewhere install Chromium with `npx playwright install chromium`, or set `REMA_BROWSER_CHANNEL=chrome` to use installed Chrome.

## Local data

The server binds to loopback by default. SQLite lives in `.rema/daybook.sqlite`. Set `REMA_DB_PATH` to choose a persistent file or `:memory:` for a disposable session. A private browser cookie is the workspace key. Anyone sharing the browser profile can open it. Clearing that cookie loses access. Export is a readable JSON snapshot. The app has no account recovery or cross-device sync.

The [architecture note](docs/architecture/decisions/0001-daybook.md) describes the deployment assumptions, data lifetime, algorithm limits and next scaling decisions. Bundled fonts, icons and recognition libraries retain their [third-party notices](public/third-party-notices.txt).
