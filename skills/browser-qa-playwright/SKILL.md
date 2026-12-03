---
name: browser-qa-playwright
description: Verify real web journeys with safe, deterministic browser automation.
version: 1.0.0
---
# Purpose
Use browser automation to validate UI behavior and capture reproducible defects.

## Workflow
1. Confirm the target environment and test account are authorized.
2. Define a bounded journey and explicit assertions before interacting.
3. Prefer role/name locators and observable UI state over brittle selectors.
4. Test navigation, forms, validation, loading, errors, responsive layouts, and accessibility basics.
5. Keep tests isolated and deterministic; avoid real purchases, messages, publishing, deletions, or account changes.
6. Capture screenshots, console errors, and network failures when useful, excluding secrets and personal data.
7. Clean up test-created data only through approved test fixtures.
8. Report exact environment, assertions, and outcomes.

## Guardrails
Never bypass authentication, access private data without authorization, or perform irreversible actions.
