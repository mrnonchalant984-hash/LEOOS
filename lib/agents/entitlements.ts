import type { PlanKey } from '@/lib/pricing';

// Generation and browser/computer-use remain on their dedicated, separately
// authorized endpoints. These lists govern only read-only specialist delegation.
const STANDARD_AGENT_IDS = [
  'leo-manager', 'code-review', 'design',
  'writing', 'translation', 'tutor', 'content', 'copywriting', 'marketing',
  'security', 'documentation',
] as const;

const PRO_AGENT_IDS = [
  ...STANDARD_AGENT_IDS,
  'developer', 'debugging', 'frontend', 'backend', 'project-manager', 'decision',
  'research', 'qa',
] as const;

const BUSINESS_AGENT_IDS = [
  ...PRO_AGENT_IDS,
  'deep-research', 'github', 'database', 'devops',
  'seo', 'accessibility', 'performance', 'data-analyst',
  'business-research', 'analytics',
] as const;

export function getAllowedAgentIds(plan: PlanKey | string, isOwner = false): string[] | null {
  if (isOwner) return null; // null means the owner keeps the complete existing registry.
  if (plan === 'business' || plan === 'unlimited') return [...BUSINESS_AGENT_IDS];
  if (plan === 'pro' || plan === 'team') return [...PRO_AGENT_IDS];
  return [];
}

export function canUseManualAgents(plan: PlanKey | string, isOwner = false) {
  return isOwner || plan === 'pro' || plan === 'team' || plan === 'business' || plan === 'unlimited';
}

export function agentAllowed(agentId: string, plan: PlanKey | string, isOwner = false) {
  const allowed = getAllowedAgentIds(plan, isOwner);
  return allowed === null || allowed.includes(agentId);
}
