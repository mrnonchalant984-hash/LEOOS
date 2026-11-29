# Braverton technology stack guide

> Current stack reference. The legacy filename is retained so existing links and historical references do not break.

Braverton is built with Next.js App Router, React, and TypeScript. Supabase/Postgres provides authentication, row-level security, relational persistence, and storage. Vercel is the production application publishing target. GitHub is the source of truth for project repositories and CI. Sentry is used for sanitized application error reporting.

## AI provider policy

Gemini is the primary assistant/model provider through `@google/genai` and Braverton's model catalog/provider registry. The configured fallback policy is constrained to catalogued Google/Gemini models; do not introduce paid OpenAI or Claude fallback behavior. Voice transcription and speech generation use the explicitly configured Gemini model paths. Model availability, quota, and actual cost must be verified from provider responses rather than inferred from model names.

## Execution and infrastructure

- Supabase-backed records and database functions provide durable application queues and execution state.
- GitHub Actions in the private `mrnonchalant984-hash/LEOOSRUNTIME` repository provide finite, disposable runner jobs for supported workspace operations.
- The current Cloudflare preview path is a static-assets deployment workflow targeting Cloudflare Pages via Wrangler. It is not a general Cloudflare Workers development runtime or persistent terminal, and its availability requires migration/configuration and account verification.
- Vercel remains the production publishing path. Preview and production must remain separate and independently verified.

## Business integrations

Paystack handles payment initialization and verified webhook flows. Email, OAuth, MCP, GitHub, Supabase, Vercel, and Cloudflare connections require valid server-side configuration and user authorization. A UI connection indicator is not evidence of a working provider connection.

## Visual and UI tooling

Three.js / React Three Fiber and Framer Motion support selected visual experiences. Tailwind CSS and the existing component system support application styling.

## Queue and scaling notes

No Redis deployment is established by the inspected repository configuration. Do not add a queue vendor without measured need; preserve Supabase transactional state and the existing lease/idempotency model. Capacity and cost claims require staging measurements.

See `docs/BRAVERTON_PLATFORM_TRANSFORMATION.md` for the current implementation ledger and verification gates.
