---
name: api-mcp-integrations
description: Build and operate reliable APIs, webhooks, OAuth connections, and MCP integrations.
version: 1.0.0
---
# Purpose
Integrate external systems with explicit consent, scoped credentials, and robust failure handling.

## Workflow
1. Verify current provider documentation, scopes, quotas, API version, and supported operations.
2. Define a typed contract and validate all inputs/outputs at the boundary.
3. Use customer-owned OAuth credentials where applicable; encrypt tokens at rest and isolate each account.
4. Separate read and write scopes; require explicit approval for external writes and irreversible actions.
5. Verify webhook signatures, timestamps, replay protection, idempotency, and delivery retries.
6. Apply timeouts, bounded payloads, rate limits, backoff, and redacted structured logs.
7. Test revoked tokens, expired OAuth, permission denial, provider outage, duplicate events, and partial failure.
8. Report provider-confirmed outcomes only.

## Guardrails
Never expose credentials to models, browser pages, user project code, or logs. Never claim an integration is connected based on metadata alone.
