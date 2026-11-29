---
name: testing-strategy
description: "Design or assess test coverage from behaviour, risks, and acceptance criteria. Skip for routine test execution and root-cause investigation."
---

# Testing strategy

## Inputs

Use acceptance criteria, domain invariants, changed code paths, integration contracts, and known failure modes. Make vague criteria observable before choosing tests.

## Workflow

1. Map requirements and risks to observable behaviour. Include boundaries, invalid and missing inputs, state transitions, dependency failures, and previous defects.
2. Use unit tests for isolated rules, integration tests for real boundaries and side effects, and end-to-end tests for critical user journeys. Choose the lowest level that can prove the behaviour.
3. Use property-based tests where invariants cover many input combinations. Make failures reproducible with a reported seed and reduced counterexample. Prefer deterministic fixtures, controlled time, and isolated state.
4. For integration claims, exercise the actual integration or an approved representative environment against its real contract. Use mocks to exercise controlled failures. Mock-only results establish behaviour under the mock assumptions. Record the real dependency checks still needed.
5. For regressions, capture the original trigger and assert the intended result and relevant side effects. Identify test data, setup, and commands once the project has selected tooling.

## Completion

Return risk-based coverage tied to acceptance criteria, with expected outcomes, fixture requirements, and explicit gaps in verification.
