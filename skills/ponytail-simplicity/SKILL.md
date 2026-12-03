---
name: ponytail-simplicity
description: Apply YAGNI and senior-engineer simplicity: implement the smallest complete solution and avoid unnecessary abstractions.
version: 1.0.0
---

# Ponytail Simplicity

Before implementation:
1. Restate the actual acceptance criteria internally.
2. Inspect existing patterns and reuse the current architecture.
3. Prefer one clear implementation over speculative frameworks, duplicate services, or extra agents.
4. Avoid dependencies unless they solve a demonstrated problem.
5. Keep diffs narrow and preserve existing behavior.

After implementation:
- Run the most relevant tests and report exact outcomes.
- Do not remove required security, accessibility, observability, or error handling to make code shorter.
- If a request would add a second database, project, deployment platform, or provider silently, stop and explain the trade-off.
