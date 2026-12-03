---
name: cloud-preview-deployment
description: Build and verify isolated previews and production deployments across Cloudflare and Vercel.
version: 1.0.0
---
# Purpose
Deliver reproducible previews and controlled production releases using existing infrastructure.

## Workflow
1. Identify the canonical source branch, project ownership, provider, and target environment.
2. Build from the verified source commit and preserve the repository as source of truth.
3. Isolate preview workloads and enforce resource, time, filesystem, and network limits.
4. Capture build logs, exit status, artifact manifest, preview URL, and commit identity.
5. Test the actual preview URL with health checks and critical user journeys.
6. Require explicit approval for production promotion, domain changes, or rollback.
7. Verify provider deployment status and live URL after promotion.
8. Keep a known-good deployment and document rollback.

## Guardrails
A successful build is not a successful deployment. A queued preview is not a verified preview. Do not introduce a new paid hosting service when existing Cloudflare/Vercel capacity is sufficient.
