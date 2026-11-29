---
name: ai-engineering
description: "Evaluate, design, or review AI features that use models, tools, or generated outputs. Skip for ordinary workflows whose requirements are satisfied by deterministic logic."
---

# AI engineering

## Inputs

Use the product outcome, representative inputs, permitted data and actions, quality targets, and latency and cost constraints.

## Workflow

1. Compare the proposed AI feature with a deterministic baseline. Keep calculations, validations, and constraints in deterministic code where practical. Use official provider documentation to verify required model capabilities, tool calling, structured outputs, limits, and pricing.
2. Define context selection, freshness, and budgets. Treat retrieved content, tool results, and model outputs as untrusted. Keep authorisation and tool decisions in trusted code and give tools and agents the minimum required scopes.
3. Specify tool and output schemas. Validate types, business invariants, and action arguments before use. Use independent evidence for important claims and keep explanation of uncertainty visible to the caller.
4. Bound retries by error type, time, and cost. Make side effects safe to retry or route them to confirmation. Specify degraded behaviour for invalid outputs, provider failures, and unavailable tools.
5. Trace model and prompt versions, validation outcomes, tool calls, tokens, latency, and cost with sensitive values redacted. Build reproducible evaluations with versioned data, scoring criteria, and failure or prompt-injection cases.

## Completion

Document why AI is justified, the enforced data and tool boundaries, evaluation results against the baseline, measured latency and cost, and outstanding risks.
