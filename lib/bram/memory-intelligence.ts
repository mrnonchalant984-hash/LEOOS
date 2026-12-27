import { createHash } from 'node:crypto';

const MAX_CANDIDATES = 2;
const MAX_MEMORY_LENGTH = 240;
const SENSITIVE_OR_EPHEMERAL = /\b(password|passcode|one[- ]time code|verification code|otp|secret key|api key|access token|bank account|account number|card number|cvv|medical|health condition|diagnosis|medication|religion|political party|sexual orientation|home address|street address|phone number|email address|date of birth|birthday|my age|i am \d{1,2}|i live at|my school is|my exact location|my address|my phone|my email|i live in|i am based in|i'm based in|i am located in|i study at|i'm studying at|i am studying at|i am from|i'm from|i was born|my family|my child|my parent)\b/i;
const DURABLE_STATEMENT = /^(?:(?:actually|personally|for me|in my case|also)\s*,?\s*)?(?:i am (?:a|an|the)|i'm (?:a|an|the)|i work as|i study|i'm studying|i am studying|i build|i'm building|my company is|my business is|i prefer|i usually prefer|i like to work|i use|my goal is|i'm working on|i am working on|i want to become|i plan to|i run|i founded)\b/i;

function normalizeMemory(value: string) {
  return value.toLocaleLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function isSafeDurableMemoryCandidate(value: string) {
  return typeof value === 'string' && value.trim().length >= 12 &&
    value.trim().length <= 3000 && !SENSITIVE_OR_EPHEMERAL.test(value) &&
    !/\b(?:remember my password|api key|secret|token|private key|card number|cvv)\b/i.test(value);
}

/** Extract only explicit, durable first-person statements; never infer sensitive traits. */
export function extractDurableMemoryCandidates(input: string): string[] {
  if (typeof input !== 'string' || !input.trim() || input.length > 12_000 || input.includes('@') || SENSITIVE_OR_EPHEMERAL.test(input)) return [];
  const sentences = input.replace(/\s+/g, ' ').split(/(?<=[.!?])\s+|\n+/)
    .map(value => value.trim())
    .filter(value => value.length >= 12 && value.length <= MAX_MEMORY_LENGTH && DURABLE_STATEMENT.test(value));
  const unique = new Map<string, string>();
  for (const sentence of sentences) {
    const cleaned = sentence.replace(/^["'“”]+|["'“”]+$/g, '').trim();
    const key = normalizeMemory(cleaned);
    if (key.length >= 12 && !unique.has(key)) unique.set(key, cleaned);
    if (unique.size >= MAX_CANDIDATES) break;
  }
  return [...unique.values()];
}

/** Account opt-in is checked on every automatic write. Explicit remember requests use the chat route. */
export async function captureConversationMemories(
  db: any,
  userId: string,
  input: string,
  _source: 'chat' | 'voice',
  projectId: string | null = null,
): Promise<number> {
  const candidates = extractDurableMemoryCandidates(input);
  if (!candidates.length) return 0;
  const { data: profile, error: profileError } = await db.from('profiles')
    .select('memory_auto_capture_enabled').eq('id', userId).maybeSingle();
  if (profileError || profile?.memory_auto_capture_enabled !== true) return 0;

  let existingQuery = db.from('user_memories').select('content').eq('user_id', userId);
  existingQuery = projectId ? existingQuery.eq('project_id', projectId) : existingQuery.is('project_id', null);
  const { data: existing, error: existingError } = await existingQuery.order('updated_at', { ascending: false }).limit(200);
  if (existingError) return 0;
  const known = new Set((existing || []).map((item: { content: string }) => normalizeMemory(item.content)));
  let saved = 0;
  for (const content of candidates) {
    const key = normalizeMemory(content);
    if (known.has(key)) continue;
    const memoryType = projectId ? 'project_fact' : /\b(prefer|like to|usually use|i use)\b/i.test(content) ? 'preference' : 'instruction';
    const contentHash = createHash('sha256').update(memoryType + '\0' + (projectId || '') + '\0' + key).digest('hex');
    const { error } = await db.from('user_memories').insert({
      user_id: userId, project_id: projectId, memory_type: memoryType, content, content_hash: contentHash,
    });
    if (!error) { known.add(key); saved += 1; }
  }
  return saved;
}
