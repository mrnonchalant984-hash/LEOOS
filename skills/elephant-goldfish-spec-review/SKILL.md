---
name: elephant-goldfish-spec-review
description: Use a context-rich design author and fresh-context independent reviewers to expose assumptions before implementation.
version: 1.0.0
---

# Elephant–Goldfish Spec Review

Use for high-impact architecture, data-model, security, and cross-service changes.

## Workflow
1. Elephant: inspect the project context and draft a concise proposal with requirements, assumptions, non-goals, data flows, failure modes, and acceptance tests.
2. Freeze the proposal and source references.
3. Goldfish reviewers: start fresh with only the proposal, cited source material, and review rubric. They must not inherit the author's exploratory conversation.
4. Ask reviewers to identify missing requirements, unsafe assumptions, migration risks, tenant-isolation gaps, and simpler alternatives.
5. Reconcile findings explicitly; mark unresolved disagreements.
6. Human owner approves consequential architecture and external data-flow changes before implementation.

Reviewers are read-only. They cannot modify files, merge, deploy, or approve their own proposal.
