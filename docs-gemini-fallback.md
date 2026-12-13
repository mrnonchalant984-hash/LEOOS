# Braverton AI: Gemini free-tier model routing

Braverton's built-in text agents use the Gemini Developer API. The default chat model is **Gemini 3.5 Flash-Lite** (`gemini-3.5-flash-lite`), followed by **Gemini 3.8 Flash** (`gemini-3.8-flash`) and **Gemini 4 Hydrogen** (`gemini-4-hydrogen`) as the ordered free-tier recovery chain. All three are registered for text and tool routing. Verify model availability and quota against the configured Google API project before relying on a fallback.

## Model routing

- Default chat: `gemini-3.5-flash-lite`.
- First fallback: `gemini-3.8-flash`.
- Second fallback: `gemini-4-hydrogen`.
- Research synthesis remains `gemini-3.8-flash`; web search is handled separately through Tavily.
- Audio transcription and image generation use their own model paths and are not changed by this text-model routing update.

Set `GEMINI_API_KEY` (or `GOOGLE_API_KEY`) only in server-side environment variables. `LEO_CHAT_MODEL`, `LEO_REASONING_MODEL`, and `LEO_FALLBACK_MODEL` are accepted only when they resolve to the approved Gemini registry.

## Failure handling

- HTTP 502, 503, and 429 receive one short same-model retry after approximately 1.5 seconds before the router advances to the next configured free-tier model.
- The chain is bounded to the three registered models. Authentication, permission, malformed-request, and model-not-found failures are not hidden by fallback.
- Tool-calling chat does not replay a provider turn after a tool operation has started. Streaming chat only retries or changes models before the first response chunk, preventing duplicated partial output.
- A configured API key does not prove live model access or quota. Verify with an authenticated generation request and inspect provider telemetry. Never expose the API key in client UI or logs.

## Verify

1. Leave `LEO_CHAT_MODEL` blank to use `google/gemini-3.5-flash-lite`.
2. Leave `LEO_FALLBACK_MODEL` blank to use the canonical ordered chain.
3. Test normal chat, streamed chat, and a tool-calling project workflow with transient provider failures.
4. Check request telemetry for the model actually used. CI success does not prove production credentials, model access, or quota.
