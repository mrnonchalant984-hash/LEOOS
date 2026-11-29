# Braverton runtime handoff status

> Current runtime boundary reference. The legacy filename is retained for compatibility with existing documentation links.

Braverton uses the separate private `mrnonchalant984-hash/LEOOSRUNTIME` repository for finite GitHub Actions execution jobs. The current workflow is manually dispatched, has a bounded 20-minute job timeout, uses `contents: read`, retrieves an owner-scoped archive through a one-time HMAC ticket, and returns a bounded result through the authenticated Braverton callback. Runners are disposable GitHub-hosted VMs; they are not persistent terminals or always-on per-project environments.

## Preview versus workspace execution

These are separate systems and must not be conflated:

- **Current static preview path:** the application has a Supabase-backed queue and GitHub Actions worker that publishes bounded, prebuilt static assets to Cloudflare Pages using Wrangler. The architecture map documents this path as disabled by default and not account-tested; verify the current migration state and Cloudflare account configuration before enabling it.
- **Workspace runtime:** the private GitHub Actions workflow supports fixed, bounded operations for workspace, LeoCode, skill, repository, and browser workloads. It is not the static preview publisher.
- **Requested future capability:** a general Cloudflare Workers project-build/preview runtime with dependency installation, build execution, isolated project routing, health checks, logs, resource controls, lease recovery and cleanup is not established by the current static Pages preview or the ephemeral GitHub Actions runner. It requires a separate implementation and staging verification.

## Security contract

The workflow uses read-only repository checkout permissions, a short-lived signed ticket, owner-scoped application callbacks, bounded output, and ephemeral execution. Uploaded code and skill scripts remain untrusted. Do not expose Braverton service-role credentials, GitHub write tokens, Paystack secrets, or customer OAuth credentials to workload execution. Keep sensitive browser actions approval-gated and do not broaden the operation allowlist without security tests.

## Compatibility

Existing repository names, workflow identifiers, callback routes, and `LEONARDX_*` / `LEO_*` environment variable names are preserved for now. Rename them only through a coordinated, versioned application/runtime migration after all callers and deployed secrets have been inventoried.

See `docs/BRAVERTON_PLATFORM_TRANSFORMATION.md` in the application repository for the shared implementation checklist.
