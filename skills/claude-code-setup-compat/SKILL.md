---
name: claude-code-setup-compat
description: Audit MCP servers, skills, hooks, subagents and permissions using provider-neutral configuration patterns compatible with Claude Code-style developer tooling.
version: 1.0.0
---

# Coding Agent Setup Audit

This is a provider-neutral setup skill; it does not add a Claude dependency to Braverton.

## Audit
- Inventory existing MCP servers, skills, hooks, subagents, commands and tool permissions.
- Detect duplicate capabilities, unpinned packages, broad filesystem/network permissions, secrets in config, and hooks that can mutate production.
- Recommend the smallest useful setup for the task.
- Keep read-only tools separate from write/deploy tools.
- Require explicit approvals for destructive operations, external publication, production migrations and deployment.
- Validate configuration syntax and test each tool connection before claiming it is active.

Do not install or execute third-party setup scripts automatically. Confirm upstream identity and license before importing files.
