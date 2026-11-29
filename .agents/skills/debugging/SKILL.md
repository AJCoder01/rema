---
name: debugging
description: "Find the root cause of a reproducible or observable defect and verify a targeted fix. Skip for feature work and broad speculative cleanup."
---

# Debugging

## Inputs

Use expected and observed behaviour, the environment, the affected path or version, and available logs, input, and recent changes.

## Workflow

1. Reproduce the symptom with the smallest representative input. Record the conditions, frequency, and expected result. For intermittent failures, capture a failing trace or log with enough context to compare.
2. Gather evidence that narrows the failure. Trace execution from the entry point through data and state changes. Identify the first incorrect state or decision along that path.
3. Test competing explanations against evidence. Confirm the root cause by showing how it produces the symptom. If evidence is insufficient, identify the next observation that would distinguish the remaining possibilities.
4. Propose the smallest defensible fix at the responsible boundary. Avoid speculative changes in unrelated files. Implement only within the task's authorised scope.
5. Add regression coverage for the failure mechanism when feasible. Verify the scenario that failed, adjacent expected behaviour, and relevant checks in the same conditions.

## Completion

Report reproduction steps, root-cause evidence, the targeted correction, and observed verification. State unresolved causes or unverified fixes explicitly.
