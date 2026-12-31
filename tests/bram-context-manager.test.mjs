import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBramConversationContext,
  getBramProviderErrorMessage,
  MAX_BRAM_MESSAGE_CHARS,
  compactBramMessagesForFallback,
  MAX_BRAM_FALLBACK_CONTEXT_CHARS,
  MAX_BRAM_DOCUMENT_CONTEXT_CHARS,
  getBramUploadContextLimitMessage,
} from '../lib/bram/context-manager.ts';

test('long current project briefs remain intact while older conversation is summarized', () => {
  const history = Array.from({ length: 40 }, (_, index) => ({
    role: index % 2 ? 'assistant' : 'user',
    content: index % 2
      ? `Earlier assistant result ${index}. The project remains in progress.`
      : `Earlier user requirement ${index}: The dashboard must preserve account permissions and saved project state.`,
  }));
  const current = '# Complete application brief\n'.repeat(1200);
  const result = buildBramConversationContext(history, current);
  assert.equal(result.currentMessage, current);
  assert.equal(result.recent.length, 15);
  assert.match(result.summary, /Earlier user requirement/);
  assert.match(result.summary, /preserve account permissions/);
});

test('long conversations retain the original brief and important requirements from earlier turns', () => {
  const history = Array.from({ length: 120 }, (_, index) => ({
    role: index % 2 ? 'assistant' : 'user',
    content: index === 0
      ? 'Original project brief: Build a customer portal with saved accounts and project history.'
      : index === 10
        ? 'Important requirement: Never expose customer records across accounts.'
        : index === 80
          ? 'Latest requirement: Keep the mobile layout accessible and responsive.'
          : `Conversation turn ${index} with routine progress notes.`,
  }));
  const result = buildBramConversationContext(history, 'Continue the same project.');
  assert.match(result.summary, /Original project brief/);
  assert.match(result.summary, /Never expose customer records/);
  assert.match(result.summary, /mobile layout accessible/);
});

test('the message limit is explicit and never silently truncates user input', () => {
  const tooLong = 'x'.repeat(MAX_BRAM_MESSAGE_CHARS + 1);
  assert.throws(() => buildBramConversationContext([], tooLong), /current 80,000-character request limit/);
});

test('recent history is retained verbatim and in order', () => {
  const history = [
    { role: 'user', content: 'First requirement' },
    { role: 'assistant', content: 'First response' },
    { role: 'user', content: 'Second requirement' },
  ];
  const result = buildBramConversationContext(history, 'Continue');
  assert.deepEqual(result.recent, history);
  assert.equal(result.currentMessage, 'Continue');
});

test('only oversized uploaded document context receives the dedicated 413 service-limit message', () => {
  assert.equal(MAX_BRAM_DOCUMENT_CONTEXT_CHARS, 320_000);
  assert.match(getBramUploadContextLimitMessage(), /This request is larger than the current service limit/);
  assert.match(getBramUploadContextLimitMessage(), /uploaded files exceed the maximum context allowance/);
  assert.doesNotMatch(getBramProviderErrorMessage(413), /current service limit/);
});

test('provider errors explain transient availability and preserve save-verification truth', () => {
  assert.match(getBramProviderErrorMessage(429), /temporarily receiving too many requests/);
  assert.match(getBramProviderErrorMessage(503), /No build is marked complete unless the workspace files are verified/);
  assert.match(getBramProviderErrorMessage(413), /AI provider rejected the request payload as too large/);
  assert.match(getBramProviderErrorMessage(422), /required project step/);
});

test('fallback compaction preserves mandatory system policy and current instruction above the former 16k ceiling', () => {
  const system = 'SYSTEM POLICY '.repeat(1800);
  const current = 'Save the complete generated component. '.repeat(500);
  const messages = [{ role: 'system', content: system }, { role: 'assistant', content: 'old history '.repeat(1000) }, { role: 'user', content: current }];
  const compacted = compactBramMessagesForFallback(messages);
  assert.equal(MAX_BRAM_FALLBACK_CONTEXT_CHARS, 64_000);
  assert.equal(compacted[0].content, system);
  assert.equal(compacted.at(-1).content, current);
  assert.ok(compacted.reduce((sum, item) => sum + item.content.length, 0) <= MAX_BRAM_FALLBACK_CONTEXT_CHARS);
});

test('persistent summary is prepended while the last fifteen turns remain verbatim', () => {
  const history = Array.from({ length: 30 }, (_, index) => ({
    role: index % 2 ? 'assistant' : 'user',
    content: `turn ${index}`,
  }));
  const result = buildBramConversationContext(history, 'current instruction', 'Previously decided: keep the same project architecture.');
  assert.equal(result.recent.length, 15);
  assert.match(result.summary, /^Previously decided: keep the same project architecture\./);
  assert.match(result.recent[0].content, /turn 15/);
  assert.equal(result.currentMessage, 'current instruction');
});


test('provider error mapper only labels explicit token/context-limit diagnostics as context errors', () => {
  assert.match(getBramProviderErrorMessage(400, 'INVALID_ARGUMENT: unsupported function schema'), /request parameters or tool schema/i);
  assert.match(getBramProviderErrorMessage(400, 'Input token count exceeds the maximum context window'), /amount of context/i);
  assert.match(getBramProviderErrorMessage(413, 'payload too large: maximum context length exceeded'), /amount of context/i);
});

import { classifyBramError } from '../lib/bram/context-manager.ts';

test('model-aware conversation compaction grants Hydrogen a larger deterministic history budget', () => {
  const history = Array.from({ length: 45 }, (_, index) => ({
    role: index % 2 ? 'assistant' : 'user',
    content: 'Project requirement and implementation detail '.repeat(130),
  }));
  const lite = buildBramConversationContext(history, 'Continue the project.', '', { model: 'google/gemini-3.5-flash-lite' });
  const hydrogen = buildBramConversationContext(history, 'Continue the project.', '', { model: 'google/gemini-4-hydrogen' });
  assert.ok(hydrogen.summary.length > lite.summary.length);
  assert.ok(hydrogen.summary.length <= 48_000);
  assert.ok(lite.summary.length <= 24_000);
});

test('Bram classifies authentication, quota, context, timeout, provider, network, stream and tool failures accurately', () => {
  assert.deepEqual(classifyBramError(401, 'expired session'), { code: 'AUTH_OR_SESSION', status_code: 401, retryable: false });
  assert.deepEqual(classifyBramError(403, 'project access denied'), { code: 'AUTH_OR_SESSION', status_code: 403, retryable: false });
  assert.deepEqual(classifyBramError(429, 'quota exceeded'), { code: 'RATE_LIMIT_OR_QUOTA', status_code: 429, retryable: true });
  assert.deepEqual(classifyBramError(400, 'Input token count exceeds maximum context'), { code: 'CONTEXT_LIMIT', status_code: 413, retryable: false });
  assert.deepEqual(classifyBramError(504, 'provider timed out'), { code: 'TIMEOUT', status_code: 504, retryable: true });
  assert.deepEqual(classifyBramError(503, 'provider unavailable'), { code: 'PROVIDER_UNAVAILABLE', status_code: 503, retryable: true });
  assert.deepEqual(classifyBramError(0, 'fetch failed'), { code: 'NETWORK_FAILURE', status_code: 0, retryable: true });
  assert.deepEqual(classifyBramError(502, 'stream ended prematurely'), { code: 'STREAM_INTERRUPTED', status_code: 502, retryable: true });
  assert.deepEqual(classifyBramError(400, 'tool arguments failed schema validation'), { code: 'TOOL_VALIDATION_FAILED', status_code: 400, retryable: false });
});
