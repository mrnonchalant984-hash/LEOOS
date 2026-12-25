import type { RecordedToolResult } from '@/lib/ai/tool-execution-state';

const CLAIMS: Array<{ pattern: RegExp; evidence: (results: RecordedToolResult[]) => boolean }> = [
  { pattern: /(?:successfully|confirmed|fully)?\s*(?:saved|persisted|written)\b/i, evidence: results => results.some(result => result.success && ['save_project_files', 'write_workspace_source_file'].includes(result.tool_name)) },
  { pattern: /(?:project|workspace)\s+(?:was\s+)?(?:created|ready)\b/i, evidence: results => results.some(result => result.success && ['create_project', 'save_project_files', 'save_website_intake'].includes(result.tool_name)) },
  { pattern: /(?:build|compilation|typecheck|tests?)\b.{0,30}\b(?:passed|successful|succeeded|complete)\b|\b(?:passed|successful|succeeded)\b.{0,30}\b(?:build|compilation|typecheck|tests?)\b/i, evidence: results => results.some(result => result.success && result.tool_name === 'run_project_operation' && /(?:\"status\"\s*:\s*\"(?:completed|succeeded)\"|exit_code\s*:\s*0)/i.test(result.result)) },
  { pattern: /(?:preview|sandbox)\s+(?:is\s+)?(?:ready|live|available)\b|preview\s+(?:url|link)\s+(?:is\s+)?(?:ready|live)\b/i, evidence: results => results.some(result => result.success && ['create_project_preview', 'get_project_preview_status'].includes(result.tool_name) && /https:\/\/[^"\s]+/i.test(result.result)) },
  { pattern: /\b(?:I|we|Bram)\s+(?:have\s+)?(?:deployed|published)\b|\bdeployment\s+(?:succeeded|completed)\b/i, evidence: results => results.some(result => result.success && ['build_and_deploy_project', 'deploy_project'].includes(result.tool_name) && /(?:\"status\"\s*:\s*\"deployed\"|\"liveUrl\"\s*:\s*\"https:\/\/)/i.test(result.result)) },
  { pattern: /github\s+(?:was\s+)?(?:synchronized|synced|committed)\b|commit\s+(?:created|succeeded)\b/i, evidence: results => results.some(result => result.success && ['github_commit_files', 'github_create_file'].includes(result.tool_name)) },
];

export function validateBramCompletionClaims(reply: string, toolResults: RecordedToolResult[]): { reply: string; rejectedClaims: string[] } {
  const rejectedClaims: string[] = [];
  let safeReply = reply;
  for (const claim of CLAIMS) {
    if (claim.pattern.test(safeReply) && !claim.evidence(toolResults)) {
      rejectedClaims.push(claim.pattern.source);
    }
  }
  if (!rejectedClaims.length) return { reply: safeReply, rejectedClaims };

  // Preserve useful inspection findings. Reject only the individual sentence that
  // makes an unsupported completion claim; never replace the entire answer with
  // an internal verification warning.
  const sentences = safeReply.split(/(?<=[.!?])\\s+(?=[A-Z0-9])/);
  const supportedSentences = sentences.filter(sentence =>
    !CLAIMS.some(claim => claim.pattern.test(sentence) && !claim.evidence(toolResults)),
  );
  const preservedReply = supportedSentences.join(' ').trim();
  return {
    reply: preservedReply || 'I checked the available results, but no confirmed save, build, preview, deployment, or synchronization result was returned. I will report the inspection findings that were actually available rather than claim an action completed.',
    rejectedClaims,
  };
}
