---
name: database-review
description: "Review data models, migrations, queries, or database safety using schema and workload evidence. Skip for broad architecture selection and generic application tuning."
---

# Database review

## Inputs

Use the current and proposed schema, migrations, representative queries, and available workload, execution-plan, and recovery evidence.

## Workflow

1. Check entity relationships, cardinality, keys, defaults, and constraints against domain invariants. Review normalisation and explain any deliberate duplication and how it stays consistent.
2. Trace transactions and concurrent writes. Check which invariants the database enforces, where races are possible, and what retries or rollbacks leave behind.
3. Inspect query shapes, execution plans, data distribution, and read/write volume before recommending index or query changes. Explain effects on writes, storage, and maintenance. When evidence is missing, specify what to measure before recommending a change.
4. Review migration ordering, compatibility with mixed application versions, locks, backfill checkpoints, failure recovery, and rollback or roll-forward. Consider table size and the production data shape without accessing production unless separately authorised.
5. Check sensitive field access, retention, and exposure in exports and backups. Review backup coverage, restoration evidence, and recovery time and data-loss targets.

## Completion

Report evidenced integrity, migration, and operational findings with next steps. Include measured query evidence for performance recommendations and list remaining checks.
