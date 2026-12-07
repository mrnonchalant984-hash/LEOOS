import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_BRAM_CHECKPOINT_BYTES, validateBramCheckpoint } from '../lib/bram/checkpoint-validation.ts';

test('accepts bounded object checkpoints', () => {
  assert.equal(validateBramCheckpoint({ messages: [{ role: 'assistant', content: 'saved' }], completedTools: [] }), true);
});

test('rejects null, arrays, primitives, and circular values', () => {
  assert.equal(validateBramCheckpoint(null), false);
  assert.equal(validateBramCheckpoint([]), false);
  assert.equal(validateBramCheckpoint('checkpoint'), false);
  const circular = {}; circular.self = circular;
  assert.equal(validateBramCheckpoint(circular), false);
});

test('rejects checkpoint objects above the storage limit', () => {
  assert.equal(validateBramCheckpoint({ content: 'x'.repeat(MAX_BRAM_CHECKPOINT_BYTES + 1) }), false);
});
