# Product rationale

## The real problem

Students and early-career professionals paid monthly in Indian cities rarely blow their budget on one massive purchase—they run short by the 20th through invisible UPI friction: ₹60 chai, ₹120 auto, ₹250 Swiggy, a spontaneous dinner split. Most budgeting apps ask users to categorize spending *after* the money is gone.

The moment that actually changes behaviour is **right before you pay**: knowing one honest daily number—*"How much can I safely spend today without hurting next week's rent or bills?"*

## Product scope

Rema focuses tightly on four connected workflows:

1. **Today’s Safe-to-Spend:** Protect unpaid fixed bills, savings reserve and held plans first. Divide remaining flexible cash across the inclusive days through payday. Unspent money today rolls into tomorrow’s pace; overspending today calmly lowers the pace of remaining days.
2. **Decide (Purchase & Split Simulator):** Test any expense—dinner, shoes, tickets, or a shared bill split (`÷2`..`÷6`)—before committing. Compare `"If you go / buy"` vs. `"If you skip it"` on a dual-curve cashflow runway.
3. **Recurring Bills & Monthly Payday Cycles:** Wall off recurring obligations automatically every month, reconcile actual payment variances (e.g. electricity bills) in one click, and archive completed payday cycles cleanly.
4. **3-Second Logging & Private UPI Capture:** One-tap quick presets for daily micro-spends, instant bank/UPI SMS paste parsing (stripping `Avl Bal` amounts so balances are never misread), and local Tesseract.js WASM screenshot OCR where images never leave the device.

## Deliberate non-goals

- **No manual grocery price catalogues:** Requiring item-by-item weight or pack price entry adds too much friction and blurs a fast daily cashflow ledger.
- **No bank account aggregator dependency:** Automatic bank sync in India requires regulated Account Aggregator partnerships. On-device SMS paste and payment screenshot OCR capture most of the speed benefit with zero credentials or external APIs.
