import type { RecordedToolResult } from '@/lib/ai/tool-execution-state';

const CLAIMS: Array<{ pattern: RegExp; evidence: (results: RecordedToolResult[]) => boolean }> = [
  { pattern: /(?:successfully|confirmed|fully)?\s*(?:saved|persisted|written)\b/i, evidence: results => results.some(result => result.success && ['save_project_files', 'write_workspace_source_file'].includes(result.tool_name)) },
  { pattern: /(?:project|workspace)\s+(?:was\s+)?(?:created|ready)\b/i, evidence: results => results.some(result => result.success && ['create_project', 'save_project_files', 'save_website_intake'].includes(result.tool_name)) },
  { pattern: /(?:build|compilation|typecheck|tests?)\b.{0,30}\b(?:passed|successful|succeeded|complete)\b|\b(?:passed|successful|succeeded)\b.{0,30}\b(?:build|compilation|typecheck|tests?)\b/i, evidence: results => results.some(result => result.success && result.tool_name === 'run_project_operation' && /(?:\"status\"\s*:\s*\"(?:completed|succeeded)\"|exit_code\s*:\s*0)/i.test(result.result)) },
  { pattern: /(?:preview|sandbox)\s+(?:is\s+)?(?:ready|live|available)\b|preview\s+(?:url|link)\s+(?:is\s+)?(?:ready|live)\b/i, evidence: results => results.some(result => result.success && ['create_project_preview', 'get_project_preview_status'].includes(result.tool_name) && /https:\/\/[^"\s]+/i.test(result.result)) },
  { pattern: /(?:deployed|published|live)\s+(?:successfully|confirmed)?\b|deployment\s+(?:succeeded|completed)\b/i, evidence: results => results.some(result => result.success && ['build_and_deploy_project', 'deploy_project'].includes(result.tool_name) && /(?:\"status\"\s*:\s*\"deployed\"|\"liveUrl\"\s*:\s*\"https:\/\/)/i.test(result.result)) },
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

  return {
    reply: 'I could not verify that completion claim from actual tool evidence. The operation is incomplete or still in progress; I will not report it as saved, built, previewed, deployed, or synchronized until the corresponding tool result confirms it.',
    rejectedClaims,
  };
}
