# Rema

Can you go out for dinner and still cover groceries and bills until payday?

Rema is a personal spending and grocery planner built with React, TypeScript, Node.js and SQLite. Start with a balance and an end date. Rema shows how much you can spend each day, revises that amount when the bill arrives and helps you choose grocery packs using what’s already in your pantry.

[Watch the one-minute walkthrough](docs/product/walkthrough.mp4) · [See a filled daybook](docs/product/daybook.webp) · [Read the engineering decisions](docs/architecture/decisions/0001-daybook.md)

![Rema’s dark cover with a magnifying lens over a dotted rendering of David](docs/product/setup.webp)

Every new daybook starts empty. The walkthrough follows one plan from the first balance to a grocery cart. All entries in the recording were made in a separate, temporary workspace.

## Run locally

Use Node.js 24 with npm. No API keys or separate database server are required.

```sh
npm ci
npm run dev
```

Open [Rema on port 4173](http://127.0.0.1:4173) and select **Get started**. Enter the money you have and the last day it needs to cover. Groceries, bills, a reserve, a plan name, a shopping locality and a protein goal are optional. Review the figures and select **Start my plan**. The home page always opens the cover. With a saved plan, choose **Open daybook** or bookmark [Today](http://127.0.0.1:4173/#/today) to go straight to your balance.

For the production build, run `npm run build` and then `npm start`. Both servers default to the same port. Stop one before starting the other or set `PORT`.

## Follow the walkthrough

| Decision | What changes |
| --- | --- |
| Plan the next 14 days | Starting with ₹12,000 and protecting ₹7,000 leaves ₹5,000 flexible. |
| Check an invitation | A ₹650 meal and ₹120 travel leave ₹4,230 if you go. Previewing costs nothing. Saving the outing reserves ₹770. |
| Record the bill | The ₹845 actual cost replaces the estimate. The flexible balance becomes ₹4,155. You can correct the bill in Activity. |
| Log breakfast | A 40 g portion of oats with 12.5 g protein per 100 g adds 5 g to the day’s total. Stock falls from 400 g to 360 g. |
| Choose packs | Linking that stock to a 1,100 g shopping target leaves 740 g to buy. A 500 g pack and a 250 g pack cost ₹148 including the fee. Saving the cart leaves spending unchanged until you record the purchase. |

## Interface

The cover recreates the layout, typography and moving lens from [Askane Agency on Awwwards](https://www.awwwards.com/sites/askane-agency-1). Rema renders a museum scan of David with Three.js and animates it with GSAP. Move the pointer over the sculpture or tap it on a phone. A still frame keeps the same composition when motion is reduced or WebGL is unavailable.

The [design notes](docs/product/design.md) explain the rendering, the source of the model and how to test the fallback. Inside the daybook the balance, daily allowance and next outing take priority.

## Engineering highlights

- **Consistent balances.** The [planner](server/planner.mjs) calculates in integer paise using the Asia/Kolkata calendar. The [SQLite store](server/store.mjs) commits related changes together, rejects stale edits and recognises retried requests.
- **Whole-pack optimisation.** The [basket solver](server/basket.mjs) uses bounded dynamic programming to find the cheapest eligible pack combination at each store. It accounts for linked pantry stock, approved brands, available quantities and fees. The [solver tests](test/basket.test.mjs) check 918 combinations of demand, sizes, prices and stock against exhaustive enumeration.
- **Local label reading.** The [React and TypeScript interface](src/App.tsx) loads an English [Tesseract worker](src/features/label-reader.ts) when you choose a photo. The image stays in the browser. You review the figures before saving. Ambiguous protein values can stay unknown.
- **Explicit trade-offs.** With a labelled product and store prices, Pantry compares the protein a funded basket can cover with the cost of meeting a chosen target. Both calculations include the rest of the shopping list.

See the [product rationale](docs/product/discovery.md) and [architecture note](docs/architecture/decisions/0001-daybook.md) for assumptions, complexity and limits.

## Verify the project

```sh
npx playwright install chromium firefox webkit
npm run check
REMA_BROWSER=firefox npm run test:browser
REMA_BROWSER=webkit npm run test:browser
```

`npm run check` runs the Node tests, strict TypeScript checks, the Vite build and the default browser suite. On macOS the suite prefers installed Chrome. Elsewhere it uses Playwright Chromium. The two additional commands reuse the build. Run `npm test` for domain, storage and HTTP tests alone. Set `REMA_REQUIRE_WEBGL=1` to make a missing WebGL 2 context fail the WebGL tests. Otherwise those tests are skipped on machines without WebGL 2.

The [browser journeys](test/browser/journey.test.mjs) use a temporary database and isolated browser profiles. They cover keyboard setup, bookmarks, lens movement, reduced motion, video seeking, long balances, failed requests, competing edits, label recognition, cart downloads, export, erasure and layouts from 320 to 1440 pixels. The [GitHub Actions workflow](.github/workflows/checks.yml) is configured for pull requests and pushes to main using the [Playwright CI setup](https://playwright.dev/docs/ci).

## Data and limits

Rema runs on one local Node server and supports one active INR spending period per workspace. SQLite defaults to `.rema/daybook.sqlite`. Use `REMA_DB_PATH` to choose another file or `:memory:` for disposable use. A browser cookie controls access. Anyone using that browser profile can open the workspace. Losing the cookie loses access. There is no account recovery or cross-device sync.

In **Workspace settings → Your data**, download a readable JSON snapshot or erase the workspace. Erasing returns to blank setup. JSON import is unavailable. Existing personal plans survive upgrades. Anyone who edited an older example workspace can export those records before confirming replacement.

Store comparisons use prices and stock you enter. A quote must cover the whole list in the selected locality, with fees and prices checked within seven calendar days. Verify the final total at checkout. A compatible Shopify domain and exact variant IDs enable a [cart review link](https://shopify.dev/docs/apps/build/checkout/create-cart-permalinks). Other shops can use the downloadable list. Rema never places an order.

Bundled assets and libraries retain their [third-party notices](public/third-party-notices.txt).
