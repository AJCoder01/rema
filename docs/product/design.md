# Rema’s interface

## Visual direction

Rema uses a warm archival ledger layout built around editorial typography, 1px hairline rules, elevated white paper sheets, and tabular numerals:

- **Surfaces & ink:** Warm Archival Paper (`#faf8f3`), elevated crisp sheets (`#ffffff`), soft sand tint (`#f2eee5`), espresso ink (`#181715`), muted graphite (`#5c5952`), and hairline borders (`#e4ded2`).
- **Typography:** `Instrument Serif` (with vermilion italic accents) for the wordmark and primary display headings paired with `Figtree Variable` (`tabular-nums`) for all numbers, forms, and ledger tables.
- **Colour semantics:** Vermilion-terracotta (`#c84b31`) acts as the signature brand mark, active route indicator, and slider thumb. Financial states use calm forest green (`#146342`) for safe surplus, ochre (`#945207`) when a decision lowers tomorrow’s pace, and crimson (`#b82920`) for shortfalls.

The client ships without 3D engines, animation libraries, decorative imagery, or WebGL canvases so initial paint and route transitions remain immediate across mobile and desktop viewports.

## Signature interactions

- **15-day Payday Pace Tape ([DaybookCover.tsx](../../src/components/DaybookCover.tsx), [setup.css](../../src/components/setup.css)):** The landing hero pairs a compact asymmetric statement and technical spec strip with a live daily ledger sheet. Dragging the spend slider or choosing a sample scenario recalculates an interactive 15-day pace chart (`Day 1` spent vs. allowance and `Days 2–15` daily pace) with per-day hover and keyboard focus inspection.
- **Daybook keyboard shortcuts ([App.tsx](../../src/App.tsx), [Today.tsx](../../src/Today.tsx)):** Inside the daybook, pressing `N` opens the Log Expense dialog and `S` opens local UPI SMS/screenshot capture (ignored when typing in inputs or when another dialog is open).

## Opening transition and audio

- **Opening loader ([opening.css](../../src/opening.css), [useOpening.ts](../../src/components/useOpening.ts)):** Initial cover visits show a warm paper screen with the serif `rema.` wordmark and a 1px progress rule, then fade out over 240 ms once fonts and initial state resolve. Any user input, bookmarked route, or `prefers-reduced-motion: reduce` removes it immediately.
- **Background music ([Music.tsx](../../src/components/Music.tsx), [music.css](../../src/components/music.css)):** Optional playback of Chopin’s Prelude in E minor (piano by Ivan Ilić, CC BY 3.0) uses `preload="none"` so the MP3 is only downloaded when turned on. Volume fades smoothly in and out, pauses when the tab hides, and surfaces a retry state on load failure.
