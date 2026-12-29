import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const voice = readFileSync(new URL('../app/api/voice/route.ts', import.meta.url), 'utf8');
const session = readFileSync(new URL('../app/api/realtime/session/route.ts', import.meta.url), 'utf8');
const tools = readFileSync(new URL('../lib/ai/tool-orchestrator.ts', import.meta.url), 'utf8');
const widget = readFileSync(new URL('../components/LEOWidget.tsx', import.meta.url), 'utf8');

test('voice uses the shared Leo system prompt, memory and curated knowledge retrieval', () => {
  assert.match(voice, /getLeoSystemPrompt\(\)/);
  assert.match(voice, /from\('user_memories'\)/);
  assert.match(voice, /conversation_summary/);
  assert.match(voice, /recentHistory = history.slice\(-20\)/);
  assert.match(voice, /retrieveLeoKnowledge\(transcript, 4\)/);
  assert.match(voice, /captureConversationMemories\(db, ctx\.user\.id, transcript, 'voice'\)/);
  assert.match(voice, /chats_v2/);
});

test('voice uses the existing account-scoped tool executor and supports agent execution', () => {
  assert.match(voice, /createUserAssistantTools\(ctx\.user\.id/);
  assert.match(voice, /generateTextWithTools/);
  assert.match(voice, /allowRepositoryAccess: asksRepository/);
  assert.match(voice, /allowAgentExecution: asksAgentRun/);
  assert.match(tools, /postAsUser\(options\.request, '\/api\/agents\/run'/);
});

test('browser voice sessions do not mint a direct Gemini Live token that bypasses shared orchestration', () => {
  assert.match(session, /mode: 'gemini_turn_based'/);
  assert.match(session, /shared-leo-chat/);
  assert.match(session, /assistant: 'Bram'/);
  assert.match(session, /transcription_endpoint: '\/api\/voice'/);
  assert.doesNotMatch(session, /authTokens\.create/);
});

test('voice UI no longer displays the obsolete Gemini quota and five-minute disclaimer', () => {
  assert.doesNotMatch(widget, /Voice audio streams to Google Gemini/);
  assert.doesNotMatch(widget, /Free-tier quotas may apply/);
  assert.doesNotMatch(widget, /Calls stop after five minutes/);
  assert.equal(widget.includes('api.openai.com'), false);
});


test('Leo voice uses the configured free-tier Gemini transcription model and current TTS model', () => {
  assert.match(voice, /LEO_GEMINI_AUDIO_MODEL/);
  assert.ok(voice.includes("const audioModel = 'gemini-3.1-flash-lite'"));
  assert.doesNotMatch(voice, /gemini-3\.5-transcribe/);
  assert.match(voice, /LEO_GEMINI_TTS_MODEL/);
  assert.ok(voice.includes('gemini-3.8-flash-lite-tts'));
  assert.match(voice, /responseModalities: \['AUDIO'\]/);
  assert.match(voice, /speechConfig:/);
});

test('realtime session setup reports infrastructure failures as an actionable 503 and logs the cause', () => {
  assert.match(session, /try \{/);
  assert.match(session, /Leo voice session setup failed/);
  assert.match(session, /status: 503/);
  const rateLimit = readFileSync(new URL('../lib/rate-limit.ts', import.meta.url), 'utf8');
  assert.match(rateLimit, /consume_user_rate_limit failed/);
  assert.match(rateLimit, /consume_rate_limit_bucket/);
  assert.match(rateLimit, /primary\.error\.code === 'PGRST202' \|\| primary\.error\.code === '42883'/);
});


test('voice endpoint preserves transcript and Bram answer when optional speech synthesis fails', () => {
  assert.match(voice, /transcript,/);
  assert.match(voice, /assistantReply,/);
  assert.ok(voice.includes('speech = await geminiSpeak(speechText)'));
  assert.ok(voice.includes('catch (speechError)'));
  assert.ok(voice.includes("audio: speech ? { contentType: speech.contentType, data: speech.bytes.toString('base64') } : null"));
  assert.ok(voice.includes('audioUnavailable: !speech'));
  assert.match(voice, /NextResponse\.json\(/);
  assert.match(voice, /maxDuration = 60/);
});

test('Bram voice chat automatically detects speech pauses, displays both transcript turns and resumes listening', () => {
  assert.match(widget, /startHandsFreeVoiceLoop/);
  assert.match(widget, /captureHandsFreeVoiceTurn/);
  assert.match(widget, /silenceStartedAt/);
  assert.match(widget, /now - silenceStartedAt >= 1500/);
  assert.match(widget, /setMessages\(current => current\.map\(item => item\.voiceTurnId !== voiceTurnId/);
  assert.match(widget, /playback\.onended/);
  assert.match(widget, /voiceCaption && <p className=/);
  assert.match(widget, /voiceStatus === "Listening" \|\| voiceStatus === "Thinking" \|\| voiceStatus === "Speaking"/);
  assert.doesNotMatch(widget, /Just speak naturally; Bram replies automatically/);
  assert.doesNotMatch(widget, /Stop speaking/);
});
