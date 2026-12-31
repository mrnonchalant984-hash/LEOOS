import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('guest chat is bounded by browser session and server IP limits', () => {
  const ui = read('components/LEOWidget.tsx');
  const api = read('app/api/chat/route.ts');
  assert.match(ui, /braverton:guest-trial:/);
  assert.match(ui, /guest_session_id/);
  assert.match(ui, /guestTrialRemaining <= 0/);
  assert.match(api, /enforceIpRateLimittier: model.model === 'gemini-2.5-pro' ? 'paid' as const : model.provider === 'google' ? 'free' as const(req, 'bram-guest-chat', 5, 60 \* 60\)/);
  assert.match(api, /enforceDimensionRateLimit\(req, 'guest-session:'/);
  const limiter = read('lib/rate-limit.ts');
  assert.match(limiter, /cf-connecting-ip/);
  assert.match(limiter, /x-vercel-forwarded-for/);
  assert.match(api, /requiresAuth: true/);
});

test('guest project actions are gated and do not enter authenticated workspace execution', () => {
  const ui = read('components/LEOWidget.tsx');
  const api = read('app/api/chat/route.ts');
  assert.match(ui, /guestProtectedAction/);
  assert.match(ui, /guestInformationalRequest/);
  assert.match(ui, /I can help you plan the work and explain the steps/);
  assert.match(ui, /Sign in free to save your chat, generate project files, and launch live previews/);
  assert.match(api, /protectedGuestAction/);
  assert.match(api, /GUEST TRIAL: Answer ordinary informational questions only/);
});

test('Bram keeps Gemini free-tier as the default and uses only configured approved fallbacks', () => {
  const catalog = read('lib/ai/model-catalog.ts');
  const fallback = read('lib/ai/provider-fallback.ts');
  assert.match(catalog, /return 'google\/gemini-2\.5-flash'/);
  assert.match(catalog, /tier: model\.model === 'gemini-4-neon' \|\| model\.model === 'gemini-4-carbon' \? 'paid' as const : model\.provider === 'google' \? 'free' as const/);
  assert.match(fallback, /maxGroqFallbackInputTokens = 64_000/);
  assert.match(fallback, /estimatedInputTokens < groqFallbackInputLimit/);
  const routing = read('lib/bram/routing.ts');
  assert.match(routing, /Standard coding or planning routed to Bram Fast/);
});

test('Bram policy knowledge and internal route sanitizer match current policy routes', () => {
  const prompt = read('lib/leo-system-prompt.ts');
  const guardrails = read('lib/bram/guardrails.ts');
  for (const plan of ['Standard', 'Pro', 'Business', 'Team']) assert.ok(prompt.includes(plan));
  assert.match(prompt, /90-day hosting trial/);
  assert.match(prompt, /₦5,000\/month/);
  assert.match(prompt, /Google Gemini/);
  assert.match(prompt, /Supabase/);
  for (const route of ['/pricing', '/privacy', '/terms', '/refund-policy', '/docs', '/about', '/contact']) assert.ok(guardrails.includes(route));
  assert.match(guardrails, /sanitizeBramLinks/);
  assert.match(guardrails, /replace\(\/\\\[Unverified link removed/);
});

test('mobile chat layout keeps the latest-message control elevated and reduces top spacing', () => {
  const ui = read('components/LEOWidget.tsx');
  assert.match(ui, /shadow-lg.*Jump to latest/);
  assert.match(ui, /pt-2 pb-5 md:px-8 md:pt-8/);
});
