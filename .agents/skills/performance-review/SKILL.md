---
name: performance-review
description: "Investigate or verify measurable latency, throughput, or resource bottlenecks under realistic load. Skip for speculative tuning and general code review."
---

# Performance review

## Inputs

Use the reported symptom or target, environment, workload and data characteristics, and current measurements if available.

## Workflow

1. Establish a baseline with representative data size and distribution, request mix, concurrency, and cache state. Record environment, versions, and measurement window.
2. Capture latency distributions, throughput, errors, and resource use. Profile the affected path. Inspect query plans, request timing, queueing, and contention where they explain the symptom.
3. Use concurrency or load tests when needed to identify the limiting resource or failure point. Run them against an authorised test target, with a stopping condition for unacceptable errors or resource use.
4. Propose a targeted change backed by bottleneck evidence and note trade-offs. Repeat equivalent measurements before and after a change, account for variability, and verify relevant correctness or error-rate effects.

## Completion

Report reproducible workload and measurements, the supported bottleneck, trade-offs, and comparable before-and-after results for claimed improvements. State unmeasured expectations as hypotheses.
