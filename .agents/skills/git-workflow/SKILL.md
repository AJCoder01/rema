---
name: git-workflow
description: "Prepare branches, stage reviewed changes, commit, or resolve Git conflicts while preserving user work. Skip for general code changes without a Git operation."
---

# Git workflow

## Inputs

Use the requested Git operation, current branch, and authorised scope. Apply the repository's Git and approval rules.

## Workflow

1. Inspect status, current branch, staged and unstaged diffs, and untracked files. Identify pre-existing changes and protect both the working tree and index.
2. Use a meaningful branch name that describes the work and follows repository conventions. Keep logically separate changes out of the same commit.
3. Stage only the intended files or hunks. Leave unrelated staged work intact and stop before committing if you cannot exclude it safely. Inspect the staged diff immediately before each commit, check for secrets and unrelated changes, and use a concise imperative Conventional Commit message. Commit only reviewed changes within the authorised scope.
4. For a conflict already in progress, inspect the base and both sides. Preserve intentional changes and flag ambiguous resolutions. Verify resolved behaviour and inspect the staged result before continuing an authorised operation.
5. Apply the approval rules in AGENTS.md before fetching, pulling, pushing, or taking any other remote Git action. Check the same rules before continuing a conflict resolution or history operation.

## Completion

Report the actual branch, staged or committed changes, unresolved conflicts, and approval-dependent operations. Attribute commits accurately and preserve genuine history.
