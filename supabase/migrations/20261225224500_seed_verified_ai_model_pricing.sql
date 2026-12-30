-- Verified paid-tier token rates used as conservative platform spend estimates.
-- Free-tier calls are not assumed to remain free after provider quotas or billing-tier changes.
-- Sources: Google Gemini API pricing and Groq supported-model pricing.
insert into public.ai_model_pricing (
  id, provider, model, service_tier,
  input_usd_per_million, output_usd_per_million,
  effective_at, effective_until, source_url, source_note,
  verified_at, active, created_by, created_at
)
values
  (gen_random_uuid(), 'google', 'gemini-3.5-flash-lite', 'paid', 0.30, 2.50, now(), null,
   'https://ai.google.dev/gemini-api/docs/pricing',
   'Official Gemini Developer API Standard paid-tier rates per 1M tokens. Paid-tier pricing is used as a conservative budget basis even though the current model preset is labelled free-tier.',
   now(), true, null, now()),
  (gen_random_uuid(), 'google', 'gemini-3.5-flash', 'paid', 1.50, 9.00, now(), null,
   'https://ai.google.dev/gemini-api/docs/pricing',
   'Google-published Gemini Developer API Standard paid-tier rates per 1M tokens. Conservative platform-spend basis for the registered Gemini 3.5 Flash model.',
   now(), true, null, now()),
  (gen_random_uuid(), 'google', 'gemini-3.1-flash-lite', 'paid', 0.25, 1.50, now(), null,
   'https://ai.google.dev/gemini-api/docs/pricing',
   'Official Gemini Developer API Standard paid-tier rates per 1M tokens. Conservative budget basis; free-tier use may be $0 while within provider quotas.',
   now(), true, null, now()),
  (gen_random_uuid(), 'google', 'gemini-3.8-flash', 'paid', 0.75, 3.75, now(), '2027-01-01 00:00:00+00',
   'https://ai.google.dev/gemini-api/docs/pricing',
   'Official Gemini Developer API Standard paid-tier rates through December 31, 2026. New rate effective January 1, 2027 is stored separately.',
   now(), true, null, now()),
  (gen_random_uuid(), 'google', 'gemini-3.8-flash', 'paid', 1.50, 7.50, '2027-01-01 00:00:00+00', null,
   'https://ai.google.dev/gemini-api/docs/pricing',
   'Official Gemini Developer API Standard paid-tier rates effective January 1, 2027.',
   now(), true, null, now()),
  (gen_random_uuid(), 'google', 'gemini-4-hydrogen', 'paid', 1.50, 7.50, now(), null,
   'https://ai.google.dev/gemini-api/docs/pricing',
   'Official Gemini Developer API Standard paid-tier rates per 1M tokens. Free-tier use may be $0 where the provider offers it; paid-tier rate is used for conservative spend controls.',
   now(), true, null, now()),
  (gen_random_uuid(), 'groq', 'openai/gpt-oss-120b', 'paid', 0.33, 0.71, now(), null,
   'https://console.groq.com/docs/models',
   'Official Groq supported-model price per 1M input and output tokens.',
   now(), true, null, now()),
  (gen_random_uuid(), 'groq', 'openai/gpt-oss-20b', 'paid', 0.17, 0.36, now(), null,
   'https://console.groq.com/docs/models',
   'Official Groq supported-model price per 1M input and output tokens.',
   now(), true, null, now()),
  (gen_random_uuid(), 'groq', 'qwen/qwen3.8-27b', 'paid', 0.80, 4.00, now(), null,
   'https://console.groq.com/docs/models',
   'Official Groq Qwen 3.8 27B price per 1M input and output tokens. Groq labels this model as a preview model.',
   now(), true, null, now())
on conflict do nothing;
