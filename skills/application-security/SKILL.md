---
name: application-security
description: Perform practical application security reviews using least privilege and defense in depth.
version: 1.0.0
---
# Purpose
Find and reduce exploitable application risks while preserving intended functionality.

## Review areas
Authentication and session handling; object-level authorization; tenant isolation; input validation; injection; SSRF and DNS rebinding; file/archive path traversal; unsafe uploads; secrets; cryptographic signatures; webhook replay; dependency and supply-chain risk; rate limits; logging and privacy.

## Workflow
1. Map assets, actors, trust boundaries, entry points, and sensitive operations.
2. Trace untrusted data to privileged sinks.
3. Verify authorization server-side and deny by default.
4. Check size, time, and resource limits; validate canonical paths and destinations.
5. Check signature verification, expiry, replay resistance, and atomic state changes.
6. Add safe regression tests and recommend minimal remediations.
7. State what was and was not tested.

## Guardrails
Do not perform destructive live tests or access real user secrets. Never weaken security controls to make a test pass.
