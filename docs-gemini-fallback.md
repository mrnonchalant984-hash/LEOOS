# Braverton AI: free-tier model routing

Braverton's built-in text agents use **Gemini 3.5 Flash-Lite** (`gemini-3.5-flash-lite`) as the verified free-tier default for chat, research, and agent execution. Gemini 3.8 Flash has been removed from the supported text-model registry and is not used as a primary or fallback model.

## Model routing

- Default chat, reasoning, research, and Bram agent model: `google/gemini-3.5-flash-lite`.
- First configured recovery model: Groq GPT-OSS 120B (`groq/openai/gpt-oss-120b`).
- Additional configured recovery models: Groq Qwen 3.8 27B and GPT-OSS 20B.
- Groq fallbacks are attempted only when the server has a Groq credential configured. They are fallback providers, not a guarantee of unlimited free usage.
- Gemini 4 Hydrogen remains registered for explicit testing but is not in the automatic recovery chain until its availability is verified.
- Audio transcription, text-to-speech, image generation, and Live voice use separate model paths and are not changed by this text-model routing update.

Set `GEMINI_API_KEY` (or `GOOGLE_API_KEY`) only in server-side environment variables. `LEO_CHAT_MODEL` and `LEO_REASONING_MODEL` accept only models in the approved registry. An obsolete or unsupported override safely falls back to Gemini 3.5 Flash-Lite.

## Failure handling

- HTTP 408, 409, 429, 502, 503, and 504 receive one short same-model retry before the router advances to the next configured fallback.
- Authentication, permission, malformed-request, and model-not-found failures are not hidden by fallback.
- Tool-calling execution does not replay a provider turn after a tool operation has started, preventing duplicated side effects.
- A configured API key does not prove live model access or quota. Verify with an authenticated generation request and inspect provider telemetry. Never expose API keys in client UI or logs.

## Verify

1. Leave `LEO_CHAT_MODEL` and `LEO_REASONING_MODEL` blank to use `google/gemini-3.5-flash-lite`.
2. Configure Groq only if an approved fallback key is available.
3. Test normal chat, streamed chat, and a tool-calling project workflow with transient provider failures.
4. Check execution telemetry for the model actually used. CI success does not prove production credentials, model access, or quota.
