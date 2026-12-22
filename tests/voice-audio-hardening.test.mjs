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

const widget = readFileSync(new URL('../components/LEOWidget.tsx', import.meta.url), 'utf8');

test('mobile voice requests microphone access and unlocks audio output from the start gesture', () => {
  const start = widget.indexOf('async function startVoiceChat()');
  const mic = widget.indexOf('navigator.mediaDevices.getUserMedia', start);
  const auth = widget.indexOf('const t = await token()', start);
  assert.ok(start >= 0 && mic > start && auth > mic, 'microphone permission must be requested before network authentication');
  assert.match(widget, /const audioReady = context\.resume\(\)/);
  assert.match(widget, /const microphoneReady = navigator\.mediaDevices\.getUserMedia/);
});

test('mobile voice responses play through the already-unlocked AudioContext', () => {
  assert.match(widget, /context\.decodeAudioData\(audioBufferCopy\)/);
  assert.match(widget, /voiceLoopPlaybackSource\.current = playback/);
  assert.match(widget, /playback\.start\(\)/);
  const pushToTalkStart = widget.indexOf('async function startVoiceInput()');
  const pushToTalkEnd = widget.indexOf('function stopHandsFreeVoiceLoop()', pushToTalkStart);
  assert.ok(pushToTalkStart >= 0 && pushToTalkEnd > pushToTalkStart, 'push-to-talk voice handler must remain bounded');
  assert.doesNotMatch(widget.slice(pushToTalkStart, pushToTalkEnd), /new Audio\(audioUrl\)/);
  assert.match(widget, /decodeAudioData\(audioBufferCopy\)/);
});
