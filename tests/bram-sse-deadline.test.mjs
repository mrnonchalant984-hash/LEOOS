import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('chat SSE keeps a live three-second progress cadence and completes before the Vercel deadline', async () => {
  const route = await readFile(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');
  assert.match(route, /export const maxDuration = 60;/);
  assert.match(route, /export const dynamic = ["']force-dynamic["'];/);
  assert.match(route, /},\s*3000\);/);
  assert.match(route, /},\s*48_000\);/);
  assert.match(route, /partialBuild:\s*true/);
  assert.match(route, /checkpointSaved:\s*Boolean\(checkpoint\)/);
  assert.match(route, /pendingSavePromise/);
  assert.match(route, /pendingSave\.catch\(\(\) => undefined\)/);
  assert.match(route, /previewReady:\s*false/);
});

test('workspace progress frames are reflected in the chat activity label', async () => {
  const widget = await readFile(new URL('../components/LEOWidget.tsx', import.meta.url), 'utf8');
  assert.match(widget, /frameType === ["']progress["']/);
  assert.match(widget, /setActivityLabel\(frame\.status\)/);
  assert.match(widget, /frame\.checkpointSaved === true/);
});
