# Braverton AI: separate chat and coding engines

Bram keeps one conversation, one project workspace and one tool-orchestration layer, but routes different work to models selected for that job.

## Model routing

- Normal conversation, explanations and everyday assistance: Gemini 3.5 Flash-Lite (`google/gemini-3.5-flash-lite`).
- Research-capable chat and planning: Gemini 3.5 Flash-Lite, with Tavily handling external web research.
- Actual software engineering inside Bram (website/app creation, source edits, debugging, implementation, refactoring and project validation): Gemini 4 Hydrogen (`google/gemini-4-hydrogen`).
- Coding recovery order: retry Hydrogen for transient failures, then use Gemini 3.5 Flash-Lite, followed by configured Groq GPT-OSS 120B, Qwen 3.8 27B and GPT-OSS 20B.
- Groq fallbacks are attempted only when `GROQ_API_KEY` is configured. Groq has model-specific rate limits and pricing; do not assume every model or usage tier is free.
- Gemini 3.8 Flash is retired from the approved text-model registry and cannot be selected.

The coding engine is pinned to the approved API model ID `google/gemini-4-hydrogen`. Do not label Hydrogen as free-tier by assumption: verify the billing and quota terms for the Google project used by Braverton. Keep `GEMINI_API_KEY` or `GOOGLE_API_KEY` server-side.

The external recovery provider is Groq, authenticated with the server-side `GROQ_API_KEY` and called through Groq's OpenAI-compatible Chat Completions API. Bram uses the same approved tool executor and preserves returned tool-call IDs when sending tool results. Groq's free availability, rate limits and pricing vary by model and account tier; verify current limits rather than assuming unlimited free usage.

## Hydrogen compatibility and execution contract

Hydrogen's documented API model identifier is `gemini-4-hydrogen`. The Google Gemini platform documentation lists GenerateContent and function calling support, a unified 1,048,576-token input/output context limit, and a 65,536-token foreground output segment limit. Braverton keeps its existing bounded output/tool-turn limits to protect request duration and cost.

For Hydrogen tool turns, preserve the complete model content part (including thought signatures), keep parallel function calls together, and send matching function responses in the same order with their call IDs. Never replay a non-idempotent tool operation after it has started. The existing durable checkpoint and read-back verification rules remain authoritative.

Run `npm run verify:gemini:hydrogen` in an environment with the actual server-side Google API key before relying on Hydrogen in production. This live smoke test checks the configured model identifier, token counting and function-call response without executing any external tool. A passing CI run alone does not prove that the production Google project has access or quota.

## Failure handling

- HTTP 408, 409, 429, 502, 503 and 504 receive one short same-model retry before the router advances to the next configured fallback.
- Authentication, permission and model-not-found failures remain visible; they are not silently hidden by a different provider.
- A coding task can fall back from Hydrogen to Gemini chat and then configured Groq models only before a side-effecting tool starts.
- Tool execution does not replay a provider turn after a tool operation has started.
- Report the model actually used, including whether fallback occurred. Never imply a deployment or file save without verified tool evidence.

## Verify

1. Configure `GEMINI_API_KEY` or `GOOGLE_API_KEY` and run `npm run verify:gemini:hydrogen`.
2. Test a normal Bram conversation and confirm it selects Gemini 3.5 Flash-Lite.
3. Test a coding request that requires a tool call and confirm it selects Hydrogen and preserves the function-call/result cycle.
4. Configure `GROQ_API_KEY` for the external fallback. Check the selected Groq model's current limits and pricing. Test transient Gemini failures before any tool side effect.
5. Inspect persisted execution telemetry for the primary and actual fallback model IDs.
