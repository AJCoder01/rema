---
name: feature-development
description: "Deliver a scoped feature through planning, implementation, verification, and commit preparation. Skip for planning-only work, isolated debugging, and review-only requests."
---

# Feature development

## Inputs

Use the requested behaviour, constraints, and owner-approved decisions. Read the applicable repository instructions.

## Workflow

1. Confirm the requirement and inspect the code from its normal entry points. Map callers, existing behaviour, data contracts, and reusable logic.
2. Propose a focused implementation plan and record acceptance criteria for the main path, existing behaviour, and important failures. Obtain approval for significant decisions as required by the repository workflow.
3. Create a meaningful branch for substantial changes under the Git workflow. Coordinate file ownership and preserve existing work.
4. Implement through the normal entry points and preserve established contracts. Handle older data, retries, and partial failure where the feature changes those paths.
5. Run checks against the acceptance criteria, including affected integration paths. Obtain independent review when available, resolve findings, and disclose any review or verification gaps.
6. Update affected documentation and prepare atomic commits through the Git workflow. Review each staged diff and commit only reviewed changes within the owner's authorisation.

## Completion

The feature works through its normal entry points, affected behaviour has verification evidence, and documentation and commit state reflect what was actually delivered.
