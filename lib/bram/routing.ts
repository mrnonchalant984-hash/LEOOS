import { resolveModel } from '@/lib/ai/model-catalog';
export type BramRoute = {
  intent: 'conversation' | 'edit' | 'architecture' | 'debug' | 'quality' | 'research' | 'browser_check' | 'publish';
  complexity: 'low' | 'medium' | 'high';
  model: string;
  specialistRole: 'bram' | 'planner' | 'builder' | 'quality' | 'testing' | 'safety' | 'publishing';
  reasoningFallback: boolean;
  reason: string;
};
const COMPLEX = /\b(?:architecture|architect|multi[- ]file|refactor|root cause|debug|investigate|security audit|safety audit|quality audit|threat model|migration|orchestrat|system design)\b/i;
const EDIT = /\b(?:build|create|implement|write|edit|update|modify|fix|repair|refactor)\b/i;
const CHECK = /\b(?:test|verify|audit|inspect|review|check|validate|lint|typecheck|browser check)\b/i;
const PUBLISH = /\b(?:deploy|publish|release|production)\b/i;
const RESEARCH = /\b(?:research|latest|current|compare|sources|news)\b/i;
const approvedLiteModel = 'google/gemini-3.5-flash-lite';
const approvedFastModel = 'google/gemini-3.5-flash-lite';
const approvedReasoningModel = 'google/gemini-4-hydrogen';
// An unapproved model ID is never selected by automatic routing.
export function routeBramRequest(message: string, explicitModel?: string): BramRoute {
  const text = message.trim();
  let intent: BramRoute['intent'] = 'conversation';
  let specialistRole: BramRoute['specialistRole'] = 'bram';
  if (PUBLISH.test(text)) { intent = 'publish'; specialistRole = 'publishing'; }
  else if (/\b(?:browser|playwright|preview|visual regression)\b/i.test(text) && CHECK.test(text)) { intent = 'browser_check'; specialistRole = 'testing'; }
  else if (/\b(?:security|safety|secret|vulnerability|prompt injection)\b/i.test(text)) { intent = 'quality'; specialistRole = 'safety'; }
  else if (CHECK.test(text)) { intent = 'quality'; specialistRole = 'quality'; }
  else if (RESEARCH.test(text)) { intent = 'research'; specialistRole = 'planner'; }
  else if (/\b(?:debug|bug|error|failure|broken|root cause|repair)\b/i.test(text)) { intent = 'debug'; specialistRole = 'builder'; }
  else if (COMPLEX.test(text)) { intent = 'architecture'; specialistRole = 'planner'; }
  else if (EDIT.test(text)) { intent = 'edit'; specialistRole = 'builder'; }
  const complexity: BramRoute['complexity'] = COMPLEX.test(text) || ['debug','quality','publish','architecture'].includes(intent)
    ? 'high' : EDIT.test(text) || RESEARCH.test(text) || CHECK.test(text) ? 'medium' : 'low';
  if (explicitModel && explicitModel !== 'auto') {
    const resolved = resolveModel(explicitModel);
    return { intent, complexity, model: resolved.provider + '/' + resolved.model, specialistRole, reasoningFallback: false, reason: 'User-selected approved model' };
  }
  const codingIntent = ['edit', 'debug', 'architecture', 'publish'].includes(intent);
  const model = codingIntent
    ? (process.env.GEMINI_CODING_MODEL?.trim() || process.env.LEO_CODING_MODEL?.trim() || approvedReasoningModel)
    : complexity === 'high' ? approvedReasoningModel : approvedFastModel;
  const resolved = resolveModel(model);
  const reasoningFallback = false;
  return { intent, complexity, model: resolved.provider + '/' + resolved.model, specialistRole, reasoningFallback,
    reason: complexity === 'low' ? 'Simple conversation routed to Bram Lite.' : complexity === 'medium' ? 'Standard coding or planning routed to Bram Fast.' : 'Complex architecture or debugging routed to Bram Pro.' };
}
