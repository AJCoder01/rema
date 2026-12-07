# Rema’s interface

## Visual direction

Rema uses an optical liquid-glass layout over a live 60fps Silk Prism Aurora `<canvas>`, with paired **Light** and **Cool Midnight Slate Dark** themes:

- **Light mode:** Luminous glacial mist backdrop (`#ebf4f0`) with softly drifting emerald, sky-ice, and pearl light orbs refracted through frosted optical glass surfaces (`rgba(255,255,255,0.56)`–`0.82`) and deep forest-ink typography (`#0b1814`).
- **Dark mode:** Cool midnight slate backdrop (`#0f1720`, avoiding harsh `#000000`) bathed in deep teal, fjord-cyan, and twilight indigo light orbs behind smoked frosted glass (`rgba(21,31,44,0.68)`) with crisp hairline bevels and cool frost text (`#f1f5f9`).
- **Typography:** `Outfit Variable` (`280`–`380`) for display headings and sculpted currency numerals (superscript `₹`, clean whole rupees, subdued `.paise` decimals) paired with `Figtree Variable` (`tabular-nums`) for UI controls, ledgers, and legal documentation.
- **Colour semantics:** Emerald (`#10b981` / `#34d399`) for safe daily surplus, amber (`#f59e0b` / `#fbbf24`) when spending lowers tomorrow’s pace, and coral rose (`#f43f5e` / `#fb7185`) when dipping into protected bills or reserve. The aurora canvas shifts temperature with your live budget state.

## Mobile-first responsiveness & bespoke visuals

- **Adaptive Prism Dial ([DaybookCover.tsx](../../src/components/DaybookCover.tsx), [setup.css](../../src/components/setup.css)):** On desktop, the 326px frosted chronograph dial sits flanked by telemetry wings (`Tomorrow’s pace` and `Flexible pool`). On mobile viewports (`<= 600px`), the dial scales cleanly to `clamp(206px, 56vw, 238px)` with container-query fluid numerals while both telemetry wings pair side-by-side directly beneath it so the entire live preview fits cleanly in one mobile screen.
- **Architectural triptych schematics:** The three-step explanation strip uses bespoke minimalist SVG schematics (allocation bar, stepped rollover horizon, and split-ratio ledger marks) inside a unified hairline-divided glass surface rather than generic icon cards.

## Signature interactions & microanimations

- **Circular optical iris theme switch ([Theme.tsx](../../src/components/Theme.tsx), [tokens.css](../../src/tokens.css)):** Toggling light/dark mode triggers a radial clip-path View Transition expanding directly from the theme button's coordinates (with a smooth radial wash fallback on browsers without View Transitions) paired with a spring-morphing Sun/Moon icon.
- **Cinematic chronograph loader ([opening.css](../../src/opening.css), [useOpening.ts](../../src/components/useOpening.ts)):** Initial cover visits sweep a precision SVG dial ring (`18 → 100`) using GSAP, then dissolve cleanly once fonts and `/api/state` resolve. Any user input, bookmarked route, or `prefers-reduced-motion: reduce` dismisses it immediately.
- **Tactile UI physics:** Gliding active navigation pill indicator, dial drag halo & spring knob spin, synchronized animated numerals on both wings, spring dialog/toast entrances, and subtle hover micro-motion. All motion honours `prefers-reduced-motion: reduce`.
- **Looping multi-track ambient audio ([Music.tsx](../../src/components/Music.tsx), [music.css](../../src/components/music.css)):** Four bundled classical solo-piano recordings (`preload="none"`) play sequentially and loop seamlessly with gentle volume fades, a next-track skip control, and automatic pause when the tab hides. Third-party notices live in [third-party-notices.txt](../../public/third-party-notices.txt).
