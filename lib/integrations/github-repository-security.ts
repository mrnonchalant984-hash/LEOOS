export function isSafeGithubRef(ref: string): boolean {
  return typeof ref === 'string' && ref.length > 0 && ref.length <= 200 &&
    /^[A-Za-z0-9_.\/-]+$/.test(ref) && !ref.startsWith('/') && !ref.endsWith('/') &&
    !ref.endsWith('.') && !ref.includes('..') && !ref.includes('//') &&
    !/[~^:?*\s]/.test(ref) && !ref.includes('[') && !ref.includes(']') && !ref.includes('\\');
}

export function isSafeGithubPath(path: string): boolean {
  if (typeof path !== 'string' || path.length < 1 || path.length > 240 ||
      !/^[A-Za-z0-9_.@/-]+$/.test(path) || path.startsWith('/') || path.includes('\\')) return false;
  return path.split('/').every(segment => segment.length > 0 && segment !== '.' && segment !== '..');
}

export function containsGithubSecret(value: string): boolean {
  return /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----|\b(?:ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|gho_[A-Za-z0-9]{30,}|sk-[A-Za-z0-9_-]{24,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{20,}|AIza[0-9A-Za-z_-]{30,}|whsec_[A-Za-z0-9]{20,})\b|(?:^|\n)\s*(?:GITHUB_TOKEN|GEMINI_API_KEY|TAVILY_API_KEY|SUPABASE_SERVICE_ROLE_KEY|PAYSTACK_SECRET_KEY)\s*=\s*[^\s#]+/i.test(value);
}

export function isSensitiveGithubPath(path: string): boolean {
  const segments = path.toLowerCase().split('/');
  return segments.some(segment =>
    segment === '.env' || segment.startsWith('.env.') ||
    ['node_modules', '.git'].includes(segment) || ['credential', 'credentials', 'secret', 'secrets'].some(prefix => segment === prefix || segment.startsWith(prefix + '.')) ||
    /private[-_]?key/.test(segment)
  );
}
