const SECRET_PATTERNS: Array<[string, RegExp]> = [
  ['google_api_key', /\bAIza[0-9A-Za-z_-]{30,}\b/],
  ['openai_api_key', /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}\b/],
  ['github_token', /\b(?:ghp_|github_pat_)[A-Za-z0-9_]{20,}\b/],
  ['aws_access_key', /\bAKIA[0-9A-Z]{16}\b/],
  ['slack_token', /\bxox[baprs]-[A-Za-z0-9-]{20,}\b/],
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
/** Accept public DNS hostnames for the isolated Computer Use runner, not private or IP-literal targets. */
export function validatePublicBrowserUrl(value: unknown) {
  if (typeof value !== 'string' || value.length > 2048) return false;
  try {
    const candidate = /^https?:\/\//i.test(value) ? value : 'https://' + value;
    const url = new URL(candidate);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port) return false;
    const host = url.hostname.toLowerCase().replace(/\.$/, '');
    if (!host.includes('.') || host === 'localhost' || host.endsWith('.localhost') ||
        host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.test') ||
        host.includes(':') || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) ||
        !/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(host)) return false;
    return true;
  } catch { return false; }
}
export function validateBrowserCheckIntent(value: string) {
  if (/\b(?:login|log in|sign in|authenticate|password|payment|purchase|checkout|delete|destroy|remove account|submit form|send message)\b/i.test(value)) {
    return { ok: false as const, reason: 'Browser checks are limited to public preview inspection and non-destructive assertions.' };
  }
  return { ok: true as const };
}
type JsonSchema = { type?: string; enum?: unknown[]; const?: unknown; required?: string[]; properties?: Record<string, JsonSchema>; additionalProperties?: boolean; items?: JsonSchema; minLength?: number; maxLength?: number; minimum?: number; maximum?: number; pattern?: string };
export function validateToolInput(schema: Record<string, unknown>, value: Record<string, unknown>) {
  const errors: string[] = [];
  const visit = (rule: JsonSchema, candidate: unknown, path: string, depth: number) => {
    if (depth > 8) { errors.push(path + ' exceeds schema depth'); return; }
    const type = rule.type;
    if (type === 'object') {
      if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) { errors.push(path + ' must be an object'); return; }
      const obj = candidate as Record<string, unknown>;
      for (const key of rule.required || []) if (!(key in obj)) errors.push(path + '.' + key + ' is required');
      for (const [key, val] of Object.entries(obj)) {
        if (rule.properties?.[key]) visit(rule.properties[key], val, path + '.' + key, depth + 1);
        else if (rule.additionalProperties === false) errors.push(path + '.' + key + ' is not allowed');
      }
    } else if (type === 'array') {
      if (!Array.isArray(candidate)) errors.push(path + ' must be an array');
      else if (rule.items) candidate.slice(0, 100).forEach((item, index) => visit(rule.items!, item, path + '[' + index + ']', depth + 1));
    } else if (type === 'string') {
      if (typeof candidate !== 'string') errors.push(path + ' must be a string');
      else {
        if (rule.minLength !== undefined && candidate.length < rule.minLength) errors.push(path + ' is too short');
        if (rule.maxLength !== undefined && candidate.length > rule.maxLength) errors.push(path + ' is too long');
        if (rule.pattern) { try { if (!new RegExp(rule.pattern).test(candidate)) errors.push(path + ' has an invalid format'); } catch { errors.push(path + ' has an invalid schema pattern'); } }
      }
    } else if (type === 'integer' && (!Number.isInteger(candidate))) errors.push(path + ' must be an integer');
    else if (type === 'number' && (typeof candidate !== 'number' || !Number.isFinite(candidate))) errors.push(path + ' must be a number');
    else if (type === 'boolean' && typeof candidate !== 'boolean') errors.push(path + ' must be a boolean');
    if (rule.enum && !rule.enum.some(item => item === candidate)) errors.push(path + ' is not an allowed value');
    if ('const' in rule && rule.const !== candidate) errors.push(path + ' does not match the required value');
    if (typeof candidate === 'number') {
      if (rule.minimum !== undefined && candidate < rule.minimum) errors.push(path + ' is below minimum');
      if (rule.maximum !== undefined && candidate > rule.maximum) errors.push(path + ' is above maximum');
    }
  };
  visit(schema as JsonSchema, value, '$', 0);
  return { ok: errors.length === 0, errors };
}


const BRAVERTON_INTERNAL_HOSTS = new Set(['leoos-omega.vercel.app', 'braverton.com.ng', 'www.braverton.com.ng']);
const BRAVERTON_INTERNAL_ROUTES = new Set(['/pricing', '/privacy', '/terms', '/refund-policy', '/docs', '/about', '/contact']);
/** Preserve official Braverton routes while stripping only unverified deployment URLs. */
export function sanitizeBramLinks(value: string, verifiedUrls: string[] = []) {
  return value
    .replace(/\[Unverified link removed — project not deployed yet\]/gi, '')
    .replace(/https?:\/\/[^\s)<>]+/gi, raw => {
      const candidate = raw.replace(/[.,!?;:]+$/, '');
      try {
        const url = new URL(candidate);
        if (BRAVERTON_INTERNAL_HOSTS.has(url.hostname.toLowerCase()) && BRAVERTON_INTERNAL_ROUTES.has(url.pathname)) return url.pathname + url.search + url.hash;
        if (verifiedUrls.includes(candidate)) return candidate;
        if (/(?:^|\.)(?:vercel\.app|braverton\.app)$/.test(url.hostname.toLowerCase())) return '';
        return candidate;
      } catch { return raw; }
    })
    .replace(/\[\s*\]\(\s*\)/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}
