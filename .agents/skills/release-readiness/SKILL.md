---
name: release-readiness
description: "Assess a release candidate and document deployment, recovery, and rollback readiness. Skip for routine feature testing and rollout execution."
---

# Release readiness

## Inputs

Use the release revision or artifact, intended target environment, relevant changes, and available test and operational evidence.

## Workflow

1. Verify required configuration, environment isolation, secret availability and handling, and dependency versions in authorised environments. Use the release candidate's actual revision or artifact.
2. Review test results, security checks, and known issues against the candidate and intended configuration. Record skipped, stale, or blocked checks.
3. Assess migration compatibility, ordering, backfill and lock risks, and recovery from a partial rollout. Verify backup coverage and restoration evidence. Define a viable roll-forward path when a data change cannot safely be reversed.
4. Define expected health checks, monitoring signals, success thresholds, and rollback triggers. Identify who acts, what to roll back, and how to verify application and data recovery.
5. Return a readiness assessment and surface approval-dependent actions. Keep deployment and production access outside this assessment unless separately and explicitly authorised. Never trigger deployment automatically.

## Completion

Return a go, no-go, or conditional assessment with evidence, blockers, open approvals, and a recovery and rollback procedure.
