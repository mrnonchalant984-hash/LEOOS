import test from 'node:test';
import assert from 'node:assert/strict';
import { compactBramMessagesForFallback } from '../lib/bram/context-manager.ts';

test('fallback compaction preserves system policy and complete current instruction', () => {
  const current = 'Build a complete website with these exact requirements. '.repeat(20);
  const messages = [
    { role: 'system', content: 'SYSTEM POLICY' },
    { role: 'user', content: 'old'.repeat(1200) },
    { role: 'assistant', content: 'older answer'.repeat(1200) },
    { role: 'user', content: current },
  ];
  const compacted = compactBramMessagesForFallback(messages, 2400);
  assert.equal(compacted[0].content, 'SYSTEM POLICY');
  assert.equal(compacted.at(-1).content, current);
  assert.ok(compacted.reduce((sum, item) => sum + item.content.length, 0) <= 2400);
});

test('fallback compaction preserves latest context and does not mutate original messages', () => {
  const messages = [
    { role: 'system', content: 'policy' },
    { role: 'user', content: 'old requirement'.repeat(300) },
    { role: 'assistant', content: 'old response'.repeat(300) },
    { role: 'user', content: 'latest context' },
    { role: 'user', content: 'CURRENT FULL REQUEST' },
  ];
  const before = structuredClone(messages);
  const compacted = compactBramMessagesForFallback(messages, 180);
  assert.deepEqual(messages, before);
  assert.equal(compacted.at(-1).content, 'CURRENT FULL REQUEST');
  assert.ok(compacted.some(item => item.content === 'latest context'));
  assert.ok(compacted.reduce((sum, item) => sum + item.content.length, 0) <= 180);
});

test('fallback compaction rejects only when system policy plus current request exceed budget', () => {
  assert.throws(() => compactBramMessagesForFallback([
    { role: 'system', content: 'policy'.repeat(20) },
    { role: 'user', content: 'current'.repeat(20) },
  ], 100), /current instruction and required system context exceed/);
});
