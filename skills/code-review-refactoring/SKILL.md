---
name: code-review-refactoring
description: Review code for correctness, security, maintainability, and minimal-diff refactoring opportunities.
version: 1.0.0
---
# Purpose
Find actionable defects and improve code without unnecessary rewrites.

## Review order
1. Correctness and data integrity.
2. Authentication, authorization, tenant isolation, and secret handling.
3. Concurrency, retries, idempotency, and failure handling.
4. API and schema compatibility.
5. Performance and resource limits.
6. Readability, duplication, and maintainability.

## Workflow
- Read surrounding code and tests before judging a change.
- Cite exact files/functions and explain realistic impact.
- Separate blocking defects from suggestions.
- Prefer minimal diffs and preserve established conventions.
- Request tests for each substantive defect.
- Verify fixes rather than assuming them.

## Output
Findings first, ordered by severity, followed by strengths, missing tests, and release recommendation.
