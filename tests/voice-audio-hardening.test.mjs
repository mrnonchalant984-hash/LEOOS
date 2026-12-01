import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const route = readFileSync(new URL('../app/api/voice/route.ts', import.meta.url), 'utf8');
test('voice validates audio size and supported content types before provider processing', () => {
  assert.match(route, /MAX_VOICE_AUDIO_BYTES = 15 \* 1024 \* 1024/);
  assert.match(route, /SUPPORTED_AUDIO_TYPES/);
  assert.match(route, /audio\/webm/);
  assert.match(route, /audio\/wav/);
  assert.match(route, /Choose an audio recording no larger than 15 MB/);
});
test('voice extracts dedicated audio transcription parts and uses the free-tier Gemini model', () => {
  assert.match(route, /audioTranscription\?\.text/);
  assert.match(route, /audio_transcription\?\.text/);
  assert.match(route, /const audioModel = 'gemini-3\.1-flash-lite'/);
  assert.doesNotMatch(route, /const audioModel = 'gemini-3\.5-transcribe'/);
});

test('voice reads transcript text from candidate parts when response.text is empty', () => {
  assert.match(route, /function extractTranscript/);
  assert.match(route, /response\.candidates \|\| \[\]/);
  assert.match(route, /Gemini model .* returned no transcript/);
  assert.match(route, /text\.length > 12_000/);
});
