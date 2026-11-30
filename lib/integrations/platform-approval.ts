import { createHmac, timingSafeEqual } from 'node:crypto';

export type PlatformApprovalContext = {
  userId: string;
  sessionId: string;
  provider: string;
  action: string;
  parameters: Record<string, unknown>;
  expiresAt: number;
};

const TOOL_ACTIONS: Record<string, { provider: string; action: string }> = {
  vercel_update_project_settings: { provider: 'vercel', action: 'update-project-settings' },
  vercel_promote_deployment: { provider: 'vercel', action: 'promote-deployment' },
  vercel_rollback_deployment: { provider: 'vercel', action: 'rollback-deployment' },
  vercel_create_project: { provider: 'vercel', action: 'create-project' },
  vercel_deploy_git_repo: { provider: 'vercel', action: 'deploy-git-repo' },
  vercel_delete_deployment: { provider: 'vercel', action: 'delete-deployment' },
  supabase_apply_migration: { provider: 'supabase', action: 'apply-migration' },
};

function canonical(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'undefined';
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, item]) => item !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`).join(',')}}`;
}

export function platformApprovalParameters(args: Record<string, unknown>) {
  const { confirm: _confirm, approvalToken: _token, sessionId: _session, ...parameters } = args;
  return parameters;
}

function sign(payload: string, secret: string) {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

export function issuePlatformApprovalToken(input: {
  proposal: string;
  toolName: string;
  args: Record<string, unknown>;
  userId: string;
  sessionId: string;
  secret: string;
  now?: number;
}): string | null {
  const mapping = TOOL_ACTIONS[input.toolName];
  if (!mapping || !input.secret || !input.userId || !/^[0-9a-f-]{36}$/i.test(input.sessionId)) return null;
  const match = input.proposal.match(/BRAVERTON_APPROVAL_JSON\s*\`\`\`json\s*([\s\S]*?)\`\`\`/i);
  if (!match) return null;
  let record: Record<string, unknown>;
  try { record = JSON.parse(match[1]) as Record<string, unknown>; } catch { return null; }
  const parameters = platformApprovalParameters(input.args);
  if (record.operation !== input.toolName || record.provider !== mapping.provider ||
      !record.parameters || typeof record.parameters !== 'object' || Array.isArray(record.parameters) ||
      canonical(record.parameters) !== canonical(parameters)) return null;
  const now = input.now ?? Date.now();
  const payload = {
    version: 1,
    userId: input.userId,
    sessionId: input.sessionId,
    provider: mapping.provider,
    action: mapping.action,
    parameters,
    expiresAt: now + 10 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${encoded}.${sign(encoded, input.secret)}`;
}

export function verifyPlatformApprovalToken(input: {
  token: unknown;
  userId: string;
  sessionId: unknown;
  provider: string;
  action: string;
  body: Record<string, unknown>;
  secret: string;
  now?: number;
}): boolean {
  if (typeof input.token !== 'string' || !input.secret || typeof input.sessionId !== 'string' ||
      !/^[0-9a-f-]{36}$/i.test(input.sessionId)) return false;
  const [encoded, signature, extra] = input.token.split('.');
  if (!encoded || !signature || extra !== undefined) return false;
  const expected = sign(encoded, input.secret);
  const left = Buffer.from(signature);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return false;
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as Record<string, unknown>;
    return payload.version === 1 &&
      payload.userId === input.userId &&
      payload.sessionId === input.sessionId &&
      payload.provider === input.provider &&
      payload.action === input.action &&
      typeof payload.expiresAt === 'number' &&
      payload.expiresAt > (input.now ?? Date.now()) &&
      canonical(payload.parameters) === canonical(platformApprovalParameters(input.body));
  } catch {
    return false;
  }
}
