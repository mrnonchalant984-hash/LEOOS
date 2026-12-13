import { getDefaultCodingModel, getDefaultTextModel, isProviderConfigured, resolveModel, getModelProviderStatus } from './model-catalog.ts';
import type { AgentDefinition } from '@/lib/agents/types';

/** Built-in agents use free-tier Gemini models only. */
export function getAgentPrimaryModel(agentModel?: string): string {
  if (agentModel?.trim()) {
    try {
      const configured = agentModel.trim();
      const candidate = configured.includes('/') ? configured : `google/${configured}`;
      const resolved = resolveModel(candidate);
      const freeModel = getModelProviderStatus().some(entry =>
        entry.provider === resolved.provider && entry.model === resolved.model && entry.tier === 'free',
      );
      if (resolved.provider === 'google' && freeModel && isProviderConfigured('google')) return `google/${resolved.model}`;
    } catch { /* Invalid or paid-only agent overrides fall through to free defaults. */ }
  }
  return getDefaultTextModel('chat');
}

export function isSoftwareEngineeringTask(task: string) {
  const text = task.trim();
  if (!text) return false;
  const explanatoryOnly = /^(?:explain|describe|what is|how does|compare|summari[sz]e|teach me)\b/i.test(text);
  if (explanatoryOnly && !/\b(?:implement|build|create|write|edit|modify|fix|debug|refactor|test|deploy)\b/i.test(text)) return false;
  const action = /\b(?:build|make|create|generate|develop|implement|code|coding|program|debug|fix|repair|refactor|edit|modify|write|update|test|typecheck|lint|deploy)\b/i.test(text);
  const technicalTarget = /\b(?:website|web app|application|software|repository|repo|source|code|file|bug|error|component|api|database|migration|feature|project|program)\b/i.test(text);
  return action && technicalTarget;
}

export function selectAgentModel(agent: Pick<AgentDefinition, 'id' | 'model' | 'allowedTools'>, task: string) {
  const coding = agent.id === 'bram' && isSoftwareEngineeringTask(task);
  const research = agent.allowedTools.includes('web_search');
  const reasoning = agent.allowedTools.some(tool =>
    ['database_write', 'deployment', 'github_write', 'security'].includes(tool),
  ) || /architect|analy[sz]e|debug|design|plan|reason|security|trade.?off/i.test(`${agent.id} ${task}`);
  // Only explicit per-agent overrides are considered; a global LEO_AGENT_MODEL
  // cannot silently force every specialist onto one model.
  const model = coding
    ? getDefaultCodingModel()
    : agent.model?.trim()
      ? getAgentPrimaryModel(agent.model)
      : getDefaultTextModel(research ? 'research' : reasoning ? 'reasoning' : 'chat');
  const resolved = resolveModel(model);
  const catalogEntry = getModelProviderStatus().find(entry =>
    entry.provider === resolved.provider && entry.model === resolved.model,
  );
  return {
    model: `${resolved.provider}/${resolved.model}`,
    provider: resolved.provider,
    reason: coding ? 'coding' as const : research ? 'research' as const : reasoning ? 'reasoning' as const : 'general' as const,
    capabilities: catalogEntry?.capabilities ?? ['text'],
  };
}
