---
name: architecture-review
description: "Evaluate competing system designs or significant changes to architecture and record the decision. Skip for routine implementation, schema-only reviews, and symptom debugging."
---

# Architecture review

## Inputs

Use functional requirements, quality targets, expected workload, data needs, and the current architecture. Mark absent targets and estimates as assumptions.

## Workflow

1. Identify which requirements drive the decision. Include latency, availability, data consistency, privacy, security, and recovery needs where relevant.
2. Compare the current approach, a simple viable alternative, and any materially different option. Use a modular monolith as a baseline when considering distribution. Require a concrete need for extra services or infrastructure and account for their operational cost.
3. Trace key requests and state changes through component and API boundaries. Review data ownership, relationships, authoritative sources, consistency, and trust boundaries.
4. Compare failure modes, scaling limits, operational complexity, and infrastructure costs under the expected workload. Show the assumptions behind cost estimates and identify the evidence that would change the choice.
5. Record the decision in an architecture decision record using the repository's convention. Include status, context, options, rationale, consequences, and revisit triggers. Keep major proposals pending until the owner decides.

## Completion

Present a justified recommendation with evidence, alternatives, trade-offs, and risks. The decision record makes approval status and unresolved conditions clear.
