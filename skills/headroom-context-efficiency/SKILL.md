---
name: headroom-context-efficiency
description: Reduce unnecessary context and tool-output tokens without losing evidence, code fidelity, errors, or user requirements.
version: 1.0.0
---

# Headroom Context Efficiency

Use when Bram is processing large logs, repository listings, search results, JSON responses, or long project histories.

## Rules
- Retrieve only the files, ranges, and fields needed for the current task.
- Summarize repetitive logs, but preserve exact error messages, timestamps, request IDs, exit codes, and relevant stack frames.
- Never compress or paraphrase source code, diffs, SQL migrations, secrets-handling instructions, or test assertions when exact fidelity matters.
- Keep source references beside every factual summary.
- Mark omitted data and truncation explicitly.
- If compression could hide a failure or security signal, return the raw relevant excerpt instead.
- Treat any external compression proxy as an optional infrastructure component, not a required dependency.
