export function requestsImageGeneration(message: string) {
  const text = message.trim();
  if (!text || /^(how|what|why|when|where)\\b/i.test(text)) return false;
  const image = '(?:image|picture|photo|illustration|artwork|graphic|logo|wallpaper|poster|thumbnail|banner|cover art)';
  const action = '(?:generate|draw|illustrate|design|create|make|paint|render)';
  const directImageRequest =
    new RegExp('\\\\b' + action + '\\\\b.{0,70}\\\\b' + image + '\\\\b', 'i').test(text) ||
    new RegExp('\\\\b(?:create|make|generate)\\\\s+(?:(?:me|a|an|the)\\\\s+){0,3}' + image + '\\\\b', 'i').test(text) ||
    new RegExp('\\\\b(?:i want|i need|give me|show me)\\\\s+(?:(?:a|an|me|the)\\\\s+){0,3}' + image + '\\\\b', 'i').test(text) ||
    /\\b(?:draw|paint|illustrate)\\s+(?:me\\s+)?(?:a\\s+)?(?:portrait|landscape|character|scene|logo|icon|avatar|mascot)\\b/i.test(text);
  return directImageRequest && !/\\b(?:how to|steps to|guide to|tutorial for)\\b/i.test(text);
}
