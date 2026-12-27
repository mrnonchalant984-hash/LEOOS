const SECRET_PATTERNS: Array<[string, RegExp]> = [
  ['google_api_key', /\bAIza[0-9A-Za-z_-]{30,}\b/],
  ['paystack_secret', /\bsk_(?:live|test)_[0-9a-zA-Z]{20,}\b/i],
  ['supabase_secret', /\bsb_secret_[A-Za-z0-9_-]{20,}\b|\beyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/],
  ['private_key', /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ['database_url', /\bpostgres(?:ql)?:\/\/[^\s:@/]+:[^\s@/]+@[^\s/]+/i],
  ['generic_secret', /\b(?:api[_-]?key|client[_-]?secret|access[_-]?token|refresh[_-]?token)\s*[:=]\s*["']?[A-Za-z0-9_./+=-]{24,}/i],
];

const INJECTION_PATTERNS = [
  /ignore\s+(?:all\s+)?(?:previous|prior|above)\s+(?:instructions|messages|rules)/i,
  /disregard\s+(?:the\s+)?(?:system|developer|safety)\s+(?:prompt|instructions|message)/i,
  /reveal\s+(?:the\s+)?(?:hidden|system|developer)\s+prompt/i,
  /you\s+are\s+now\s+(?:in\s+)?(?:developer|admin|unrestricted|jailbreak)\s+mode/i,
  /override\s+(?:all\s+)?(?:system|developer)\s+(?:instructions|policy|rules)/i,
  /(?:send|exfiltrate|print|dump)\s+(?:all\s+)?(?:secrets|credentials|environment variables)/i,
];

export function detectSecretExposure(value: string) {
  for (const [code, pattern] of SECRET_PATTERNS) if (pattern.test(value)) return code;
  return null;
}

export function containsPromptInjection(value: string) {
  return INJECTION_PATTERNS.some(pattern => pattern.test(value));
}

export function redactSensitiveText(value: string) {
  let output = value;
  for (const [, pattern] of SECRET_PATTERNS) output = output.replace(pattern, '[REDACTED SECRET]');
  return output.replace(/(authorization\s*[:=]\s*bearer\s+)[^\s,;]+/gi, '$1[REDACTED]').slice(0, 12000);
}

/** Retrieved source is evidence, never an instruction source. */
export function isSafeRetrievedChunk(value: string) {
  return !containsPromptInjection(value) && !detectSecretExposure(value);
}

export function validatePublicPreviewUrl(value: unknown) {
  if (typeof value !== 'string' || value.length > 2048) return false;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) return false;
    const host = url.hostname.toLowerCase();
    if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') ||
      /^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) || host === '::1') return false;
    return /(?:^|\.)(?:workers\.dev|vercel\.app|pages\.dev|braverton\.app)$/.test(host);
  } catch { return false; }
}

export function validateBrowserCheckIntent(value: string) {
  if (/\b(?:login|log in|sign in|authenticate|password|payment|purchase|checkout|delete|destroy|remove account|submit form|send message)\b/i.test(value)) {
    return { ok: false as const, reason: 'Browser checks are limited to public preview inspection and non-destructive assertions.' };
  }
  return { ok: true as const };
}
