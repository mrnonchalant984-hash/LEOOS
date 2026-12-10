/**
 * Classify genuine source/workspace write requests.
 *
 * Do not infer write intent from passive descriptions, quoted error messages,
 * code samples, or research/report requests. A source-write directive must
 * contain an explicit action directed at a workspace artifact.
 */
function removeQuotedContext(message: string) {
  return message
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/^\s*>.*$/gm, ' ')
    .replace(/^\s*[-*•]\s+(?=(?:building|creating|developing|generating|publishing|marketing|supporting|advertising|offering|providing)\b).*$/gim, ' ')
    .replace(/“[\s\S]*?”|「[\s\S]*?」|"[^"]*"/g, ' ')
    .replace(/[ \t]+/g, ' ');
}

const WRITE_ACTION = String.raw`(?:create|build|generate|write|edit|update|change|fix|repair|modify|add|remove|replace|refactor|implement|rewrite|save|queue|refresh|regenerate)`;
const WORKSPACE_TARGET = String.raw`(?:website|web\s?site|web\s?app|application|project|workspace|source\s?file|file|source|code|component|homepage|page|layout|style|stylesheet|preview|route|pricing|checkout|registration|guardrail|validator|pipeline|backend|api|middleware|handler|function|test)`;

function hasDirectWorkspaceWriteDirective(message: string) {
  const text = removeQuotedContext(message).trim();
  if (!text) return false;
  const directive = new RegExp(
    String.raw`(?:^|[.!?;\n]\s*)(?:(?:please|now|also)\s+)*(?:${WRITE_ACTION})\b[\s\S]{0,140}\b${WORKSPACE_TARGET}\b`,
    'i',
  );
  const requestForm = new RegExp(
    String.raw`\b(?:i need you to|i want you to|can you|could you|would you|please)\s+(?:(?:now|also)\s+)*(?:${WRITE_ACTION})\b[\s\S]{0,140}\b${WORKSPACE_TARGET}\b`,
    'i',
  );
  return directive.test(text) || requestForm.test(text);
}

export function isExplicitWorkspaceWriteRequest(message: string) {
  // Research, competitor analysis, explanations and reports are read-only
  // unless the user separately gives a direct source-editing instruction.
  return hasDirectWorkspaceWriteDirective(message);
}

export function isExplicitWebsiteBuildRequest(message: string) {
  const text = removeQuotedContext(message).trim();
  if (!text) return false;
  // A clear refusal or prohibition must override otherwise matching build verbs.
  const explicitlyDeclinesBuild = /\b(?:do not|don't|never|not)\b.{0,48}\b(?:build|create|make|develop|generate|start|implement)\b/i.test(text);
  if (explicitlyDeclinesBuild) return false;
  const buildAction = String.raw`(?:build|create|make|develop|generate|start|implement)`;
  const product = String.raw`(?:website|web\s?site|webpage|web\s?page|site|web\s?app|web\s?application|application|app|saas|game|platform|platformer|racing|puzzle|browser\s?game|landing\s?page|portfolio|e-?commerce|online\s?store|store|marketplace|dashboard)`;
  const direct = new RegExp(
    String.raw`(?:^|[.!?;\n]\s*)(?:(?:please|now|also)\s+)*(?:${buildAction})\b[\s\S]{0,120}\b${product}\b`,
    'i',
  );
  const request = new RegExp(
    String.raw`\b(?:i need you to|i want you to|can you|could you|would you|please)\s+(?:(?:now|also)\s+)*(?:${buildAction})\b[\s\S]{0,120}\b${product}\b`,
    'i',
  );
  const statedNeed = new RegExp(String.raw`\b(?:i need|i want|i am looking for)\s+(?:a|an|the)?\s*${product}\b`, 'i');
  return direct.test(text) || request.test(text) || statedNeed.test(text);
}

export function isExplicitDeploymentRequest(message: string) {
  const text = removeQuotedContext(message).trim();
  if (!text) return false;
  const action = String.raw`(?:deploy|redeploy|publish|launch|host|go live|put it online|make it live)`;
  const direct = new RegExp(
    String.raw`(?:^|[.!?;]\s*)(?:(?:please|now|also)\s+)*(?:${action})\b(?:[\s\S]{0,100}\b(?:website|site|web\s?app|application|project|preview|it|this|that)\b)?`,
    'i',
  );
  const request = new RegExp(
    String.raw`\b(?:i need you to|i want you to|can you|could you|would you|please)\s+(?:(?:now|also)\s+)*(?:${action})\b`,
    'i',
  );
  return direct.test(text) || request.test(text);
}
