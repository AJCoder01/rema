---
name: code-review
description: "Independently review a proposed change for actionable defects and missing verification. Skip for implementation requests, root-cause debugging, and dedicated security audits."
---

# Code review

## Inputs

Use the change, its intended behaviours, base revision, and available verification evidence. If you authored the change, obtain independent review when available and label any self-review accurately.

## Workflow

1. Inspect the diff, then read surrounding callers, contracts, and affected data flows. Establish what behaviour should change and what existing callers rely on.
2. Look for functional defects, security problems, integrity violations, regressions, concurrency hazards, failure handling gaps, and unnecessary complexity with a concrete impact.
3. Trace each suspected issue to a reachable condition. Inspect whether existing tests cover it and whether they assert the relevant behaviour. Use safe, focused verification where useful.
4. Lead with findings in severity order. Give a file and line, triggering condition, evidence, impact, and a suggested correction or test. Mark release or merge blockers explicitly and separate optional improvements. Omit style-only comments without an effect on behaviour or maintainability.

## Completion

Deliver a prioritised, actionable review with independent verification clearly identified. If there are no actionable findings, state any remaining verification limits.
