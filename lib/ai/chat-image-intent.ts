export function requestsImageGeneration(message: string) {
  const text = message.trim();
  if (!text || /^(how|what|why|when|where)\b/i.test(text)) return false;
  const isWebsiteBuildWithImageFeature = /\\b(?:create|build|make|develop)\\b.{0,60}\\b(?:website|web\\s?site|web\\s?app|web\\s?application)\\b.{0,50}\\b(?:with|including|containing)\\b.{0,24}\\b(?:image|images|photo|photos|picture|pictures|gallery)\\b/i.test(text);\n  if (isWebsiteBuildWithImageFeature) return false;\n  const image = '(?:image|picture|photo|illustration|artwork|graphic|logo|wallpaper|poster|thumbnail|banner|cover art)';
  const action = '(?:generate|draw|illustrate|design|create|make|paint|render)';
  const directImageRequest =
    new RegExp('\\b' + action + '\\b.{0,70}\\b' + image + '\\b', 'i').test(text) ||
    new RegExp('\\b(?:create|make|generate)\\s+(?:(?:me|a|an|the)\\s+){0,3}' + image + '\\b', 'i').test(text) ||
    new RegExp('\\b(?:i want|i need|give me|show me)\\s+(?:(?:a|an|me|the)\\s+){0,3}' + image + '\\b', 'i').test(text) ||
    /\b(?:draw|paint|illustrate)\s+(?:me\s+)?(?:a\s+)?(?:portrait|landscape|character|scene|logo|icon|avatar|mascot)\b/i.test(text);
  return directImageRequest && !/\b(?:how to|steps to|guide to|tutorial for)\b/i.test(text);
}
