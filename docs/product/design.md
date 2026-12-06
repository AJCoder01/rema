# Rema’s interface

## Visual direction

Rema uses an optical liquid-glass layout over a live 60fps Silk Prism Aurora `<canvas>`, with paired **Light** and **Cool Midnight Slate Dark** themes:

- **Light mode:** Luminous glacial mist backdrop (`#ebf4f0`) with softly drifting emerald, sky-ice, and pearl light orbs refracted through frosted optical glass cards (`rgba(255,255,255,0.56)`–`0.82`) and deep forest-ink typography (`#0b1814`).
- **Dark mode:** Cool midnight slate backdrop (`#0f1720`, avoiding harsh `#000000`) bathed in deep teal, fjord-cyan, and twilight indigo light orbs behind smoked frosted glass (`rgba(21,31,44,0.68)`) with crisp hairline bevels and cool frost text (`#f1f5f9`).
- **Typography:** Ultra-light `Outfit Variable` (`200`–`300`) for display headings and sculpted currency numerals (superscript `₹`, clean whole rupees, subdued `.paise` decimals) paired with `Figtree Variable` (`tabular-nums`) for UI controls and ledgers.
- **Colour semantics:** Emerald (`#10b981` / `#34d399`) for safe daily surplus, amber (`#f59e0b` / `#fbbf24`) when spending lowers tomorrow’s pace, and coral rose (`#f43f5e` / `#fb7185`) when dipping into protected bills or reserve. The aurora canvas smoothly shifts temperature with your live budget state.

## Signature interactions & GSAP motion

- **Cinematic chronograph loader ([opening.css](../../src/opening.css), [useOpening.ts](../../src/components/useOpening.ts)):** Initial cover visits sweep a precision SVG dial ring and percentage readout (`18 → 100`) using GSAP, then dissolve cleanly into the hero once fonts and `/api/state` resolve. Any user input, bookmarked route, or `prefers-reduced-motion: reduce` dismisses it immediately.
- **360° Draggable Optical Glass Dial ([DaybookCover.tsx](../../src/components/DaybookCover.tsx), [setup.css](../../src/components/setup.css)):** Drag directly around the frosted glass bezel (or use arrow keys / scenario pills) to spring-spin the orbital knob across 54 precision ticks while orbiting telemetry wings update live.
- **Scroll choreography & transitions:** GSAP `ScrollTrigger` reveals the 3-step onboarding cards and setup sheet smoothly on scroll, and interior route switches animate softly (`N` opens Log Expense, `S` opens local UPI/SMS capture). All motion honours `prefers-reduced-motion: reduce`.
- **Looping multi-track ambient audio ([Music.tsx](../../src/components/Music.tsx), [music.css](../../src/components/music.css)):** Four bundled classical solo-piano recordings (`preload="none"`) play sequentially and loop seamlessly with gentle volume fades, a next-track skip control, and automatic pause when the tab hides. Third-party notices live in [third-party-notices.txt](../../public/third-party-notices.txt).
