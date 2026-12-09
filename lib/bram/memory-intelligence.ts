const MAX_CANDIDATES = 2;
const MAX_MEMORY_LENGTH = 240;

const SENSITIVE_OR_EPHEMERAL = /\b(password|passcode|one[- ]time code|verification code|otp|secret key|api key|access token|bank account|account number|card number|cvv|medical|health condition|diagnosis|medication|religion|political party|sexual orientation|home address|street address|phone number|email address|date of birth|birthday|my age|i am \d{1,2}|i live at|my school is|my exact location|my address|my phone|my email|i live in|i am based in|i'm based in|i am located in|i study at|i'm studying at|i am studying at|i am from|i'm from|i was born|my family|my child|my parent)\b/i;
const DURABLE_STATEMENT = /^(?:(?:actually|personally|for me|in my case|also)\s*,?\s*)?(?:i am (?:a|an|the)|i'm (?:a|an|the)|i work as|i study|i'm studying|i am studying|i build|i'm building|my company is|my business is|i prefer|i usually prefer|i like to work|i use|my goal is|i'm working on|i am working on|i want to become|i plan to|i run|i founded)\b/i;

function normalizeMemory(value: string) {
  return value.toLocaleLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/**
 * Extract only explicit, durable first-person statements from the user's own
 * text/transcript. This is deliberately conservative: it does not ask a model
 * to invent facts or infer sensitive attributes.
 */
export function extractDurableMemoryCandidates(input: string): string[] {
  if (typeof input !== 'string' || !input.trim() || input.length > 12_000 || input.includes('@') || SENSITIVE_OR_EPHEMERAL.test(input)) return [];
  const sentences = input
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+|\n+/)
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

/**
 * Account opt-in is checked on every write. Memories are always stored against
 * the authenticated user and never copied between accounts or projects.
 */
export async function captureConversationMemories(
  db: any,
  userId: string,
  input: string,
  source: 'chat' | 'voice',
): Promise<number> {
  const candidates = extractDurableMemoryCandidates(input);
  if (!candidates.length) return 0;

  const { data: profile, error: profileError } = await db
    .from('profiles')
    .select('memory_auto_capture_enabled')
    .eq('id', userId)
    .maybeSingle();
  if (profileError || profile?.memory_auto_capture_enabled !== true) return 0;

  const { data: existing, error: existingError } = await db
    .from('leo_memories')
    .select('memory')
    .eq('user_id', userId)
    .eq('active', true)
    .is('project_id', null)
    .order('updated_at', { ascending: false })
    .limit(100);
  if (existingError) return 0;

  const known = new Set((existing || []).map((item: { memory: string }) => normalizeMemory(item.memory)));
  let saved = 0;
  for (const memory of candidates) {
    const key = normalizeMemory(memory);
    if (known.has(key)) continue;
    const { error } = await db.from('leo_memories').insert({
      user_id: userId,
      memory,
      source,
      project_id: null,
    });
    if (!error) {
      known.add(key);
      saved += 1;
    }
  }
  return saved;
}
