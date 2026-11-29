---
name: backend-development
description: "Design or implement backend APIs and business operations with clear contracts and failure handling. Skip for frontend-only work and schema-only reviews."
---

# Backend development

## Inputs

Use the expected API behaviour, callers, business rules, access boundaries, and existing contracts. Keep the design framework-independent until the stack is approved.

## Workflow

1. Define requests, responses, validation, stable error semantics, and compatibility. For list operations, bound page size and choose a deterministic order with a tie-breaker. Define how page tokens behave as records change.
2. Validate untrusted input at the boundary. Authenticate the caller and check authorisation against the specific resource or action. Put business rules in a testable domain or service layer shared by relevant callers.
3. Define atomic writes, transaction boundaries, and who owns each invariant. Address concurrent updates through the data store or an explicit concurrency policy. For retryable writes, define idempotency and what happens when the same key carries a different request.
4. Give external calls bounded timeouts and retry only when safe. Define state and errors after partial failure. Keep external waits outside transactions where feasible and account for any resulting consistency window.
5. Log actionable errors and operation or request identifiers without secrets or sensitive payloads. Make business rules, access checks, and failure cases independently testable.

## Completion

Contracts and consistency guarantees are explicit. Verification covers valid input, denied access, malformed requests, conflicts, retries, and relevant dependency failures.
