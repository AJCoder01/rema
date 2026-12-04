# One transactional daybook

**Status** Implemented for the local portfolio release.

## Decision

Serve the React application and JSON API from one Node process. Store each private workspace in SQLite with a version and separate operation receipts. Keep forecast and basket calculations in testable domain modules. A single transaction can replace an outing hold, record the bill and return the resulting plan. The same boundary supports a food substitution with an optional receipt.

Browser-only storage would simplify hosting but move authoritative validation and recovery into each client. Separate services would introduce coordination across spending, stock and cart changes. SQLite suits a small single-host workload. It serialises writes and needs persistent storage. Each mutation currently reads and rewrites one bounded shopping list plus the growing history for that workspace.

```mermaid
flowchart LR
  UI[React daybook] -->|same-origin JSON| API[Node HTTP service]
  UI -->|local image| OCR[Browser OCR worker]
  OCR -->|draft for review| UI
  API --> Rules[Budget and pantry rules]
  Rules --> Solver[Whole-pack optimisation]
  API --> DB[(SQLite workspaces and receipts)]
  UI -->|shopper opens review link| Store[Compatible storefront]
```

## Starting and replacing a plan

A new workspace stores an identifier, a version and a setup state. The API returns the current Indian date for the form. It rejects spending, pantry, shopping and preview requests until the shopper confirms a plan. Starting a plan creates empty collections and an empty basket in one transaction. A second start cannot overwrite the active plan. Editing figures preserves the history.

Earlier versions opened an editable example. Every successful change incremented the workspace version. On upgrade the store clears untouched examples at version one. Edited examples may contain personal entries, so their normal view shows setup and offers a separate download. The server requires explicit replacement before clearing those records. Existing personal workspaces keep their data. Erasure removes the workspace and returns the browser to setup, even if the next load needs a retry.

## Money and time

Money travels as integer paise. Each grocery or bill payment reduces both cash and its outstanding allocation until that allocation reaches zero. An overrun then reduces flexible money. The reserve stays explicit. A negative result is a visible shortfall. Planned outings hold their estimate until cancelled or settled. Removing an actual bill reopens the original hold when its date still fits.

```text
cash       = opening balance − recorded expenses
flexible   = cash − remaining groceries − remaining bills − reserve − planned outings
funded shop = max(0, remaining groceries + min(0, flexible))
daily room = floor(max(0, flexible) / inclusive days left)
```

An outing preview also subtracts travel and any temporary daily cushion when it shows the maximum bill. A zero ceiling can still mean that travel alone exceeds the available money. The comparison explains the difference. A preview has no financial effect.

The calendar uses Indian local dates. Portions snapshot their name and protein when eaten. A later edit or swap changes future estimates. Labels with missing values contribute an unknown portion to the day. The shopper can enter zero explicitly.

## Exact shopping comparison

For each store and item, subtract only explicitly linked pantry stock. Round fractional demand up to the next shop unit. Filter to allowed brands, current observations and confirmed stock. A store with missing lines, stale fees or the wrong locality cannot win. Fees are fixed per quoted basket. This assumption lets each item be optimised independently before summing the store total.

For a demand of 1,200 g, a cheap one-kilogram price can be misleading. A 1,000 g pack at ₹68 plus 250 g at ₹19 covers the need for ₹87. Two large packs cost ₹136. Rema compares whole packs and keeps the selected counts.

The solver divides sizes by their greatest common divisor and splits each stock limit into binary groups. For each group with size `s` and cost `p`, visit required quantities `d` in descending order. The new cost is the minimum of the existing cost and `p + cost[max(0, d − s)]`. Descending order prevents reusing a group. Choice flags recover the winning packs. For scaled demand D and G groups, time and reconstruction space are O(DG). Tests compare the result with exhaustive enumeration on small instances.

The protein comparison fixes one labelled brand. For each complete store it reserves the fee and other lines, then searches the cost table for the greatest attainable demand within funded grocery money, capped at the requested goal. The second outcome minimises the complete basket cost at the goal. Whole packs can oversupply it. Selecting a result changes the shopping list and brand constraint. Saving the cart remains an explicit action.

The current model supports up to 24 items, eight stores and ten pack options per item per store. Quantity-dependent delivery fees, coupons across products, multi-store splits and variable-weight checkout adjustments sit outside the optimisation. A saved cart is a snapshot. Changes to its packs, terms or coverage disable stale merchant handoff.

## Reliability and privacy

- The store keeps a hash of a random session key. The browser receives an HttpOnly, SameSite cookie. HTTPS origins add Secure. The public workspace identifier lets the client recognise a replaced workspace. Access depends on the cookie.
- Mutations carry a reviewed version, day and request ID. A transaction checks the version, updates the state, computes the view and stores an operation fingerprint. A retry with the same ID and payload returns the current view. A conflicting edit refreshes the workspace and closes obsolete forms.
- The API bounds JSON requests, checks write origins and validates amounts, dates, units, IDs and transitions. Raw label photos and extracted text stay in the browser. Recognition loads bundled English data and WebAssembly only on demand. The user reviews proposed values.
- Export returns a JSON snapshot. Erasure removes the workspace and operation receipts. Inactive access expires after approximately a year. Creating a workspace purges expired rows. The local database relies on host file permissions and disk protection. A shared browser profile shares access.
- Only the shopper opens an external cart link. It carries merchant variant IDs and quantities. The store controls final price, availability and checkout. Tests inspect the generated URL without submitting a purchase.

## Operating limits

Run the app from the repository root with dependencies installed. The server serves the built interface and selected OCR assets from installed packages. `HOST` defaults to loopback, `PORT` to 4173. A trusted TLS reverse proxy can supply a fixed public origin through `REMA_PUBLIC_ORIGIN`. Use the exact scheme and host without a trailing slash.

This release targets one local server. Before public multi-user hosting, design account recovery, abuse limits, encrypted backups, retention and deletion across backups. Measure write contention, workspace size and solver latency. Large histories would benefit from indexed event rows and paginated reads. If CPU-heavy comparisons delay other requests, move those calculations to a bounded worker pool. Multiple server instances would need shared durable storage and the same transactional version and retry guarantees.
