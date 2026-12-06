# One transactional Safe-to-Spend engine

**Status:** Implemented for the flagship portfolio release.

## Decision

Serve the React/TypeScript interface and JSON API from one Node.js HTTP process backed by SQLite (`node:sqlite`). Keep all financial math in a pure, framework-independent domain module ([server/planner.mjs](../../../server/planner.mjs)) using integer paise and `Asia/Kolkata` calendar dates. Execute every mutation inside an atomic `BEGIN IMMEDIATE` transaction ([server/store.mjs](../../../server/store.mjs)) guarded by optimistic version checks and idempotent operation receipts.

```mermaid
flowchart LR
  UI[React + SVG UI] -->|same-origin JSON| API[Node HTTP API]
  UI -->|local image / SMS| OCR[On-device UPI Parser + WASM OCR]
  OCR -->|reviewed draft| UI
  API --> Rules[Safe-to-Spend & Runway Engine]
  API --> DB[(SQLite workspaces & action_receipts)]
```

## Safe-to-Spend & rollover invariants

Every rupee amount travels as integer paise to prevent IEEE-754 floating-point drift.

```text
cash                   = openingPaise − sum(all expenses)
protectedBills         = sum(recurring bills where paidExpenseId is null)
heldDecisions          = sum(planned decisions: ceil(totalCost / splitCount) + extra)
flexibleRemaining      = cash − protectedBills − reservePaise − heldDecisions
spentTodayFlexible     = sum(non-bill expenses dated === today)
flexibleAtStartOfToday = flexibleRemaining + spentTodayFlexible
dailyAllowanceToday    = floor(max(0, flexibleAtStartOfToday) / daysLeft)
safeToday              = dailyAllowanceToday − spentTodayFlexible  (capped <= 0 if flexibleRemaining < 0)
tomorrowPace           = floor(max(0, flexibleRemaining) / (daysLeft − 1))
```

- **Unspent carryover:** Spending less than `dailyAllowanceToday` leaves more in `flexibleRemaining`, which increases `tomorrowPace` automatically.
- **Over-pace absorption:** Spending above `dailyAllowanceToday` displays a clear negative `safeToday` ("Over today’s pace") while calmly reducing `tomorrowPace` across the remaining days without touching protected bills or reserve.
- **Bill reconciliation:** Marking a recurring bill paid (`bill.pay`) records a `'bills'` expense with the actual amount paid and links `paidExpenseId` in the same transaction. Any variance from the monthly estimate automatically flows into `flexibleRemaining`. Deleting that expense or calling `bill.unpay` atomically restores the bill's protected status.
- **Split safety:** Group bill splits use `Math.ceil(totalCostPaise / splitCount)` so indivisible splits never underestimate the user's share.
- **Cycle rollover:** `plan.rollover` archives a completed cycle snapshot (`cycles[]`), resets recurring bills to unpaid, preserves valid future holds, and initializes the next payday cycle.

## Reliability, privacy & security

- Session tokens are 256-bit random values stored only as SHA-256 hashes in SQLite and transmitted via `HttpOnly; SameSite=Strict` cookies (`Secure` on HTTPS).
- Mutating requests require same-origin checks (`Origin` / `Sec-Fetch-Site`), bounded JSON bodies (32 KB), optimistic `version` + `workspaceId` + `asOf` checks, and deterministic `requestId` fingerprinting so network retries are idempotent while mismatched replays return `409`.
- Payment screenshots and pasted bank SMS text are parsed entirely client-side using deterministic regex extraction and a local Tesseract.js WASM worker served from `/ocr/` under a strict Content Security Policy.
