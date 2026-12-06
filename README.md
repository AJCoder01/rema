# Rema

Know what is safe to spend today without running short before payday.

Rema is a local-first personal cashflow app built with React, TypeScript, GSAP, Node.js, built-in SQLite (`node:sqlite`), and on-device Tesseract.js OCR. Lock your rent, recurring bills, and savings first; Rema calculates one daily Safe-to-Spend figure until payday, rolls unspent money into tomorrow, lets you test purchases or group bill splits before you pay, and parses bank UPI SMS alerts or payment screenshots locally in your browser.

![Rema light mode landing page with 360° draggable Safe-to-Spend optical glass dial](docs/product/cover.png)

![Rema cool midnight slate dark mode landing page](docs/product/cover-dark.png)

## Features

- **Daily Safe-to-Spend rollover:** Integer-paise math ([server/planner.mjs](server/planner.mjs)) locks unpaid recurring bills, savings reserve, and held decisions before calculating today’s daily allowance (`Asia/Kolkata` dates). Unspent cash lifts tomorrow’s pace automatically; overspending calmly adjusts remaining days without touching protected bills.
- **Interactive 360° Prism Dial & onboarding:** Drag around the frosted optical glass chronograph dial (or click preset scenarios) on the landing page to watch today’s limit, tomorrow’s pace, and the ambient silk aurora respond live before creating a plan.
- **Light & Cool Midnight Slate Dark modes:** Toggle smoothly between luminous glacial light glass and cool midnight slate dark glass (`#0f1720`) from any view, persisted locally.
- **Purchase & group-split simulator:** Preview dinners, purchases, or shared bills (`÷2` to `÷6`, rounded up in paise so your share is never underestimated) on a dual-curve cashflow runway. Hold funds until the bill arrives or log immediately.
- **Fast logging & private UPI / SMS OCR:** Tap one-click presets, press `N` to log an expense or `S` to scan a UPI debit SMS or payment screenshot inside the daybook. [receipt-reader.ts](src/features/receipt-reader.ts) strips available account balances (`Avl Bal`) so balances are never misread as spend, and runs Tesseract.js WASM locally so images never leave your device.
- **Recurring bills & payday cycles:** Track fixed monthly obligations, reconcile actual payment amounts atomically, and archive completed payday cycles at month-end.
- **Looping ambient piano playlist:** Optional 4-track ambient piano player (`preload="none"`) with gentle cross-fades and track skip.
- **Transactional SQLite storage:** [server/store.mjs](server/store.mjs) wraps every write in `BEGIN IMMEDIATE` transactions with optimistic `version` checks, idempotent request IDs, and SHA-256 hashed `HttpOnly; SameSite=Strict` session cookies.

![Rema daybook showing Safe-to-Spend balance, cashflow runway, quick-log pills, and bills](docs/product/daybook.png)

## Architecture

- **Frontend:** React 19, TypeScript, Vite, GSAP + ScrollTrigger, 60fps HTML5 `<canvas>` silk aurora backdrop, pure CSS optical glass design tokens (`Outfit Variable` + `Figtree Variable` tabular numerals), and SVG charts.
- **Backend:** Zero-framework Node.js 24 HTTP server ([scripts/serve.mjs](scripts/serve.mjs), [server/http.mjs](server/http.mjs)) serving the static client, `/healthz` probe, and same-origin JSON API backed by `node:sqlite`.
- **On-device OCR:** Bundled Tesseract.js WASM worker and trained English data served from `/ocr/` under a strict Content Security Policy.

See [discovery.md](docs/product/discovery.md), [design.md](docs/product/design.md), and [0001-daybook.md](docs/architecture/decisions/0001-daybook.md) for product rationale, visual specs, and accounting invariants.

## Run locally

Requires Node.js 24 and npm. No external API keys or database services are needed.

```sh
npm ci
npm run build
npm start
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173). Bookmark [http://127.0.0.1:4173/#/today](http://127.0.0.1:4173/#/today) once your plan is set up.

For development with hot reload:

```sh
npm run dev
```

## Verify

```sh
npm run check
```

Runs unit, parser, and API tests (`npm test`), TypeScript typecheck and Vite production build (`npm run build`), and Playwright end-to-end browser tests (`npm run test:browser`).

## Deploy

Rema runs as a single Node.js 24 server writing to a local SQLite file (`REMA_DB_PATH`). Because SQLite needs a persistent writable disk, deploy the included [Dockerfile](Dockerfile) to a container host with a persistent volume (such as **Fly.io**, **Render**, or **Railway**) rather than a stateless serverless host like Vercel.

### Fly.io (with included `fly.toml`)

```sh
fly launch --no-deploy --ha=false
fly volumes create rema_data --size 1 --region sin
fly deploy --ha=false
```

### Docker (local or cloud)

```sh
docker build -t rema .
docker run -p 8080:8080 \
  -v rema-data:/data \
  -e REMA_PUBLIC_ORIGIN=http://localhost:8080 \
  rema
```

### Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `HOST` | `127.0.0.1` (`0.0.0.0` in Docker) | Bind interface |
| `PORT` | `4173` (`8080` in Docker) | HTTP listen port |
| `REMA_DB_PATH` | `.rema/daybook.sqlite` (`/data/daybook.sqlite` in Docker) | SQLite database file path or `:memory:` |
| `REMA_PUBLIC_ORIGIN` | _(derived from request host)_ | Exact public origin (`https://your-domain.com`) for strict same-origin write checks |
| `REMA_TRUST_PROXY` | `0` (`1` in Docker) | Trust `X-Forwarded-Proto` behind HTTPS reverse proxies |

Mount a persistent volume at `/data` and configure the health check path as `/healthz`.

## Data and privacy

All workspace data lives in your SQLite database file. Open **Workspace settings → Your data** to export a full JSON backup, download expenses as CSV, or permanently erase the workspace. Third-party attributions and licenses are listed in [public/third-party-notices.txt](public/third-party-notices.txt).
