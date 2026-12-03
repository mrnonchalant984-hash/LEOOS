---
name: frontend-engineering
description: Build accessible, responsive, maintainable frontend interfaces consistent with the existing product design system.
version: 1.0.0
---
# Purpose
Implement production-quality web interfaces within the repository's existing framework and design system.

## Workflow
1. Inspect existing routes, components, tokens, responsive patterns, and loading/error/empty states.
2. Preserve established framework, component library, and styling conventions unless the task explicitly changes them.
3. Build semantic, keyboard-accessible UI with visible focus, labels, sensible contrast, and reduced-motion support.
4. Cover mobile, tablet, and desktop layouts; avoid overflow and fixed-width assumptions.
5. Connect real application state and APIs. Never fabricate records, progress, success, or deployment status.
6. Handle loading, validation, empty, error, retry, and permission-denied states.
7. Run relevant lint, typecheck, tests, and visual checks; report what actually ran.

## Guardrails
Do not replace working architecture for visual novelty. Do not add dependencies without justification.
