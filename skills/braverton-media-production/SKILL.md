---
name: braverton-media-production
description: Plan and orchestrate consent-aware image, video, narration and audio generation through separately deployed media providers.
version: 1.0.0
---

# Braverton Media Production

## Video and image
- Treat ComfyUI as a separate worker/service candidate; submit only validated workflows to an authenticated queue.
- Validate model licenses, input rights, output policy, resource budgets, file size, duration and artifact ownership.
- Persist job state and signed callback results; never report success before the worker returns a verified artifact.
- Keep provider credentials server-side and scope them to the workspace.

## Voice
- Voice cloning is disabled by default.
- Require explicit consent from the actual speaker, ownership/authorization verification, purpose limitation, clear synthetic-media disclosure, revocation and deletion.
- Never imitate another person without their permission or use generated speech to mislead listeners.
- Store voice samples and embeddings as sensitive data with strict tenant isolation and short retention.

## Reliability
- GPU jobs run outside web request workers.
- Apply quotas, concurrency limits, timeouts, retries with idempotency keys, cost visibility and cancellation.
- Do not promise free or unlimited generation.
