# Braverton AI: Gemini free-tier model routing

Braverton's built-in text agents use the Gemini Developer API. The default model is **Gemini 3.8 Flash** (`gemini-3.8-flash`), with **Gemini 3.5 Flash-Lite** (`gemini-3.5-flash-lite`) as the automatic alternate. Both models support function calling and are listed in Google's free-tier pricing table. Older Gemini 3.1 and 2.5 model settings are not accepted for text-agent routing; stale environment overrides fall back to the current catalog.

## Model routing

- General chat, coding agents, and specialist work: `gemini-3.8-flash`.
- Automatic alternate after transient failures: `gemini-3.5-flash-lite`.
- Research synthesis: `gemini-3.8-flash`. Web search is handled separately through Tavily; it must not silently switch to paid grounding or another provider.
- Audio transcription and image generation use their own configured model paths and are not changed by this text-model migration.

Set `GEMINI_API_KEY` (or `GOOGLE_API_KEY`) only in server-side environment variables. `LEO_CHAT_MODEL`, `LEO_REASONING_MODEL`, and `LEO_FALLBACK_MODEL` are accepted only when they resolve to the approved Gemini registry. Stale `gemini-2.5-flash` fallback settings are rejected and replaced by the catalogued alternate.

## Failure handling

- HTTP 502/503/504 and 429 receive bounded retries with exponential backoff, then at most one alternate-model attempt.
- HTTP 400/401/403/404 are not retried or hidden by fallback. In particular, 404 means the configured model is unavailable to the API project or the model identifier is invalid; check the key's project access and the selected model.
- A successful key-presence check is not proof of live access or quota. Verify with a real authenticated generation request and inspect provider telemetry. Never expose the API key in client UI or logs.

## Verify

1. Keep `LEO_CHAT_MODEL` blank for the default `google/gemini-3.8-flash`.
2. Keep `LEO_FALLBACK_MODEL` blank for the catalogued alternate `google/gemini-3.5-flash-lite`.
3. Verify both models using the owner-only model health endpoint, then test normal chat and a tool-calling project workflow.
4. Check real request telemetry for the model actually used. A green CI run does not prove production credentials, model access, or quota.
