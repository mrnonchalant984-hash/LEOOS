# Gemini provider configuration

Braverton's built-in text agents use the Google Gemini Developer API. The active model registry uses Gemini 2.5 Flash-Lite for lightweight requests, Gemini 2.5 Flash for Auto/Fast and Gemini 2.5 Pro for Bram Pro. Gemini 2.5 Flash-Lite and Flash are eligible same-provider recovery models; independent Groq fallback is available for eligible text/tool requests when configured.

- Bram Lite: `gemini-2.5-flash-lite`
- Bram Fast / Auto: `gemini-2.5-flash`
- Bram Pro: `gemini-2.5-pro`
- Research synthesis: `gemini-2.5-flash`

Set `GEMINI_API_KEY` (or `GOOGLE_API_KEY`) only in server-side environment variables. `LEO_CHAT_MODEL` and `LEO_REASONING_MODEL` are accepted only when they resolve to an approved active model ID. Invalid or retired IDs fall back to the active Gemini 2.5 Flash default.

## Provider recovery

Transient upstream failures (HTTP 408, 409, 413, 429 and 5xx, plus bounded network timeouts) can advance to an approved fallback. Bram prioritizes an independent provider on quota, availability and timeout failures when the request is compatible. Groq is not used for image attachments or Google-grounded search. The estimated input budget is capped at 16,000 tokens for Groq eligibility.

## Production checks

1. Confirm `GEMINI_API_KEY` or `GOOGLE_API_KEY` exists in the Vercel Production environment.
2. Confirm the Google AI project has quota for the selected Gemini 2.5 model.
3. Confirm `GROQ_API_KEY` exists if independent text fallback is expected.
4. Test a normal multi-turn conversation and a tool-enabled request after deployment.
5. Inspect the request ID and upstream provider diagnostics if a failure persists.
