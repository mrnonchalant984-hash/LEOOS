# Braverton third-party integration and repository adoption plan

Status: proposed integration architecture, not production installation. Source repositories were identified and their README/license metadata inspected on 2026-12-04. This document deliberately separates native skills, API/SDK integrations, separately deployed services, and code-vendoring candidates.

## Product and platform invariants

- Keep the existing Braverton repository, Supabase project/schema, authentication, GitHub source-of-truth, and GitHub-to-Vercel deployment path.
- Do not add a second workspace, database, production URL, or duplicate deployment platform.
- Bram remains the central orchestrator. Native skills are loaded by task; external systems are invoked through typed, permission-scoped adapters.
- Gemini remains the default model provider. Any non-Google model provider requires an explicit account/workspace opt-in, visible provider disclosure, per-provider credential storage, data-sharing disclosure, cost/rate limits, audit logs, and a user-visible disable switch. No silent fallback.
- Never claim an integration is live until credentials, callback/webhook verification, tenant isolation, and end-to-end tests pass.
- Third-party source is untrusted input: pin revisions, inspect install scripts and dependencies, scan secrets, review license/NOTICE obligations, and never execute repository setup scripts automatically.

## Adoption register

| Capability | Upstream | License signal from repository | Braverton adoption | Gate |
|---|---|---|---|---|
| Humanizer | https://github.com/blader/humanizer | MIT | Native Bram writing skill; preserve meaning and factual claims, never claim it defeats AI detectors | Add attribution if source code/assets are copied |
| Headroom | https://github.com/headroomlabs-ai/headroom | Apache-2.0 | Evaluate as an optional tool-output compression proxy/MCP service; preserve exact raw artifacts and errors for debugging | Benchmark quality/latency; avoid compressing code patches, secrets, or critical error lines |
| Ponytail | https://github.com/DietrichGebert/ponytail | MIT | Native brevity/YAGNI skill first; optional CLI later | Must not suppress required reasoning, test output, safety checks, or user-requested detail |
| Impeccable | https://github.com/pbakaus/impeccable | Apache-2.0 | Native design critique/audit/polish skill; evaluate CLI/browser detectors separately | Do not run upstream install scripts automatically; pin and review any helper binaries |
| Elephant–Goldfish Model | https://github.com/google/elephant-goldfish-model | Apache-2.0 | Native spec-first workflow: context-rich Elephant drafts; fresh-context Goldfish reviewers critique; human approves | Reviewer context must be isolated; do not let review agents write files or deploy |
| Claude Code Setup | https://github.com/anthropics/claude-code-setup (verify canonical source before use) | Not verified here | Translate setup concepts into provider-neutral MCP/skills/hooks inventory; no Claude runtime dependency | Confirm upstream repository and license before copying |
| Claude-Mem | https://github.com/thedotmack/claude-mem | Apache-2.0 | Use as a design reference only; build Braverton-native project memory on the existing Supabase schema | Tenant isolation, retention/deletion controls, source citations, user review; do not run its local SQLite/worker stack inside production |
| AppFlowy | https://github.com/AppFlowy-IO/AppFlowy | AGPL-3.0 | UX/product reference for docs, wiki, boards and collaborative project workspace; consider editor components only after legal review | Full application is Flutter/Rust and AGPL; do not copy or embed wholesale into the Next.js app |
| Formbricks | https://github.com/formbricks/formbricks | AGPL with separately licensed Enterprise areas | Survey/feedback API or hosted embed for onboarding, NPS, and “How did you hear about us?” attribution | Review AGPL/EE boundaries, data-processing terms, webhook signature, and data minimization |
| Plausible | https://github.com/plausible/analytics | Community self-hosted edition described in README; exact license file path not resolved in this pass | Privacy-first analytics integration via script/events/API; keep analytics aggregate and avoid cross-site identity stitching | Verify current license, hosting cost, event schema, consent and retention |
| OpenSEO | https://github.com/plori-ai/open-seo | MIT | Evaluate MCP/skills for keyword research, technical audits, competitor analysis and rank tracking | Requires DataForSEO key/usage costs; never promise rankings; verify canonical domains and rate limits |
| Chatwoot | https://github.com/chatwoot/chatwoot | Core/enterprise split; enterprise directory separately licensed | Customer-support inbox via hosted/self-hosted service, widget and webhooks; not a copied Rails app | Verify license boundaries, tenant mapping, webhook signatures, PII retention and support staffing |
| Agent Reach | https://github.com/Panniantong/Agent-Reach | MIT | Research connector candidate for public web/social/video sources; use only sources and APIs permitted by their terms | No scraping paywalls/private accounts; per-source credentials, rate limits, source URLs and timestamps |
| OmniRoute | https://github.com/cheaper-inference/OmniRoute | MIT | Study routing strategy; implement Braverton-owned provider router rather than embedding the large gateway immediately | Explicit non-Gemini opt-in only; provider disclosure, no credential sharing, per-provider allowlist, cost caps, privacy review, safe retry semantics |
| ComfyUI | https://github.com/Comfy-Org/ComfyUI | GPL-3.0 | Preferred modular media-engine candidate behind a separate worker/service boundary; workflows submitted as reviewed JSON | Separate deployment/container, GPU capacity/cost controls, model/license allowlist, input/output scanning, no execution on Vercel request workers |
| Open Generative AI | https://github.com/Anil-matcha/Open-Generative-AI | MIT | Evaluate UX/workflow only; README indicates MuAPI-backed multi-model studio rather than a self-contained model runtime | Confirm API terms, actual provider routing, model rights, costs and safety; do not clone as the core video engine |
| VoiceStudio | https://github.com/debpalash/VoiceStudio | AGPL-3.0 | Evaluate only as an optional voice-workbench reference; not approved for embedding | Voice enrollment must verify speaker consent and ownership; prohibit impersonation, require clear synthetic-audio disclosure, deletion and revocation; separate compute/storage |

## Integration architecture

1. **Bram skills layer:** Humanizer, Headroom-aware output discipline, Ponytail simplicity, Impeccable design review, Elephant–Goldfish spec review, SEO and media production playbooks. Skills guide work; they do not grant permissions.
2. **Connector layer:** Formbricks, Plausible, OpenSEO, Chatwoot and Agent Reach connect through typed adapters/MCP tools with workspace-scoped credentials and auditable actions.
3. **Media worker layer:** ComfyUI is a separate GPU worker/service. Braverton sends validated jobs and receives signed status callbacks plus artifact references. Do not run ComfyUI inside the web request process.
4. **Voice layer:** Separate opt-in service, consent record, voice owner verification, purpose restriction, watermark/disclosure where supported, revocation and data deletion.
5. **Model routing layer:** Gemini first. If a workspace owner enables external free-tier providers, route only to explicitly approved providers and show which provider will receive the prompt. Never treat “free” as guaranteed, unlimited, private, or available.
6. **Workspace layer:** AppFlowy informs the project wiki/board experience; Braverton retains its own Next.js UI, Supabase data model, project lifecycle and auth.
7. **Memory layer:** Native project-scoped memory records with tenant RLS, citations to originating project events/files, retention, export and deletion. No silent ingestion of unrelated personal conversations.

## Repository cloning policy and pinned submodules

The branch now registers 16 identified upstream projects as Git submodules under `third_party/upstream/`, with each gitlink pinned to an immutable upstream commit and `.gitmodules` recording the upstream URL and tracking branch. This makes the source repositories available for deliberate review without copying their source trees into Braverton's Next.js application or merging their dependency graphs into the main build.

To initialize the pinned sources in a checkout, use `git submodule update --init --recursive`. Do not run their install/build scripts as part of the Braverton app build. Review and operate each project independently. The submodule pointer is source acquisition, not proof of a running integration.

The following identified projects are pinned: Formbricks, Plausible Analytics, OpenSEO, Agent Reach, OmniRoute, Elephant–Goldfish, Ponytail, Headroom, Impeccable, Humanizer, Claude-Mem, Chatwoot, ComfyUI, Open Generative AI, VoiceStudio, and AppFlowy.

Some are full applications or runtimes, and some carry AGPL/GPL obligations. Keep them as separately operated services or reviewed component integrations; do not combine licensed source into Braverton's distributed app without legal review and required source/notice obligations. Prefer API/SDK integration or a separately deployed service. A clone/vendor operation is approved only after:
- canonical upstream and immutable commit/tag are recorded;
- license and NOTICE files are reviewed;
- dependencies, install scripts, build process and container permissions are audited;
- data flows, secrets, network access and tenant boundaries are documented;
- resource requirements and operational owner are assigned;
- integration tests and rollback path exist.

## Unresolved naming / identity checks

- “Claude Code Setup”: canonical upstream repository was not confirmed in this pass; do not clone the guessed repository.
- “Open Generative AI”: identified as Anil-matcha/Open-Generative-AI, whose README advertises a MuAPI-backed studio. Confirm this is the exact project intended before adoption.
- “Voice Studio”: identified as debpalash/VoiceStudio. Confirm this is the exact project intended before adoption.
- “OpenSEO”: identified as plori-ai/open-seo; confirm this is the requested project.

## Release gates

No integration is considered shipped until the corresponding secrets are configured, migrations are applied additively to the existing Supabase project, RLS and tenant isolation pass, webhook signatures are verified, callbacks are idempotent, observability is enabled, and staging end-to-end tests pass.
