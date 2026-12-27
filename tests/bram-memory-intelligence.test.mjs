import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { extractDurableMemoryCandidates, captureConversationMemories } from '../lib/bram/memory-intelligence.ts';

const chat = readFileSync(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');
const voice = readFileSync(new URL('../app/api/voice/route.ts', import.meta.url), 'utf8');
const memoryApi = readFileSync(new URL('../app/api/memory/route.ts', import.meta.url), 'utf8');
const widget = readFileSync(new URL('../components/LEOWidget.tsx', import.meta.url), 'utf8');
const migration = readFileSync(new URL('../supabase/migrations/20261209120000_bram_memory_intelligence.sql', import.meta.url), 'utf8');

test('memory extraction keeps only explicit durable first-person statements', () => {
  assert.deepEqual(
    extractDurableMemoryCandidates("I prefer concise explanations. I'm building Braverton as an AI software workspace. Please help me debug this error."),
    ["I prefer concise explanations.", "I'm building Braverton as an AI software workspace."]
  );
});

test('memory extraction rejects secrets and sensitive or ephemeral details', () => {
  assert.deepEqual(extractDurableMemoryCandidates("I prefer TypeScript. My password is abc123."), []);
  assert.deepEqual(extractDurableMemoryCandidates("I am 16 years old."), []);
  assert.deepEqual(extractDurableMemoryCandidates("I live at 14 Example Street."), []);
  assert.deepEqual(extractDurableMemoryCandidates("I am based in Eket."), []);
  assert.deepEqual(extractDurableMemoryCandidates("My name is Alex Example."), []);
  assert.deepEqual(extractDurableMemoryCandidates("My friend said I prefer concise answers."), []);
});

test('automatic memory writes require the signed-in account opt-in and remain user-scoped', async () => {
  const inserted = [];
  const profileEnabled = true;
  const db = {
    from(table) {
      const builder = {
        select() { return builder; },
        eq() { return builder; },
        is() { return builder; },
        order() { return builder; },
        limit() { return builder; },
        maybeSingle: async () => ({ data: { memory_auto_capture_enabled: profileEnabled }, error: null }),
        then(resolve) {
          resolve({ data: [], error: null });
        },
        insert: async (row) => {
          inserted.push({ table, ...row });
          return { error: null };
        },
      };
      return builder;
    },
  };
  const count = await captureConversationMemories(db, 'user-123', "I prefer concise explanations.", 'voice');
  assert.equal(count, 1);
  assert.equal(inserted.length, 1);
  assert.equal(inserted[0].user_id, 'user-123');
  assert.equal(inserted[0].memory_type, 'preference');
  assert.equal(inserted[0].content, 'I prefer concise explanations.');
  assert.equal(inserted[0].project_id, null);
  assert.equal(inserted[0].content_hash.length, 64);
});

test('automatic memory capture stays off until the account opts in', async () => {
  let inserts = 0;
  const db = {
    from() {
      const builder = {
        select() { return builder; },
        eq() { return builder; },
        is() { return builder; },
        order() { return builder; },
        limit() { return builder; },
        maybeSingle: async () => ({ data: { memory_auto_capture_enabled: false }, error: null }),
        then(resolve) { resolve({ data: [], error: null }); },
        insert: async () => { inserts += 1; return { error: null }; },
      };
      return builder;
    },
  };
  assert.equal(await captureConversationMemories(db, 'user-456', "I prefer concise explanations.", 'chat'), 0);
  assert.equal(inserts, 0);
});

test('chat and voice use the same cross-chat memory store and background extraction pipeline', () => {
  assert.match(chat, /job_type: 'memory_extraction'/);
  assert.match(voice, /captureConversationMemories\\(db, ctx\\.user\\.id, transcript, 'voice'\\)/);
  assert.match(chat, /## Saved User & Project Context/);
  assert.match(voice, /## Saved User & Project Context/);
  const chatMemoryQuery = chat.slice(chat.indexOf(".from('user_memories')"), chat.indexOf(".from('user_memories')") + 300);
  const voiceMemoryQuery = voice.slice(voice.indexOf(".from('user_memories')"), voice.indexOf(".from('user_memories')") + 300);
  assert.ok(chatMemoryQuery.includes(".limit(100)"));
  assert.ok(voiceMemoryQuery.includes(".limit(50)"));
});

test('account conversation history endpoint filters by authenticated user and has a bounded result', () => {
  assert.match(chat, /searchParams\.get\("list"\) === "1"/);
  assert.match(chat, /\.eq\("user_id", ctx\.user\.id\)[\s\S]{0,120}\.order\("updated_at", \{ ascending: false \}\)[\s\S]{0,100}\.limit\(50\)/);
});

test('memory API supports opt-in, correction, listing and user-scoped deletion', () => {
  assert.match(memoryApi, /memory_auto_capture_enabled/);
  assert.match(memoryApi, /export async function PATCH/);
  assert.match(memoryApi, /\.eq\('id', id\)\.eq\('user_id', ctx\.user\.id\)/);
  assert.match(memoryApi, /export async function DELETE/);
});

test('memory UI exposes opt-in, editing and account history synchronization', () => {
  assert.match(widget, /Automatic memory/);
  assert.match(widget, /does not train the AI model/);
  assert.match(widget, /toggleMemoryAutoCapture/);
  assert.match(widget, /saveMemoryEdit/);
  assert.match(widget, /\/api\/chat\?list=1/);
});

test('database migration defaults automatic capture off and indexes account history', () => {
  assert.match(migration, /memory_auto_capture_enabled boolean not null default false/);
  assert.match(migration, /idx_chats_v2_user_updated/);
  assert.doesNotMatch(migration, /drop table|delete from public\.leo_memories/i);
});
