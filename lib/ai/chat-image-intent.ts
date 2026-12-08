export function requestsImageGeneration(message: string) {
  const text = message.trim();
  if (!text || /^(how|what|why|when|where)\b/i.test(text)) return false;

  const isWebsiteBuildWithImageFeature =
    /\b(?:create|build|make|develop)\b.{0,60}\b(?:website|web\s?site|web\s?app|web\s?application)\b.{0,50}\b(?:with|including|containing)\b.{0,24}\b(?:image|images|photo|photos|picture|pictures|gallery)\b/i.test(text);
  if (isWebsiteBuildWithImageFeature) return false;

  const image =
    '(?:image|picture|photo|photograph|illustration|artwork|painting|graphic|logo|icon|avatar|wallpaper|poster|thumbnail|banner|cover art|portrait|landscape|character|scene|visual)';
  const creationAction =
    '(?:generate|draw|illustrate|design|create|make|paint|render|produce|craft|compose)';
  const directImageRequest =
    new RegExp('\\b' + creationAction + '\\b.{0,100}\\b' + image + '\\b', 'i').test(text) ||
    new RegExp('\\b(?:create|make|generate|design|render|produce|craft)\\s+(?:(?:me|a|an|the|some)\\s+){0,3}' + image + '\\b', 'i').test(text) ||
    new RegExp('\\b(?:i want|i need|give me|show me|can you make|could you create)\\s+(?:(?:a|an|me|the|some)\\s+){0,3}' + image + '\\b', 'i').test(text) ||
    /\b(?:turn|transform|convert)\s+(?:this|that|it|these|those)\s+into\s+(?:a\s+)?(?:photo|photograph|picture|image|illustration|painting|poster|logo|graphic|visual)\b/i.test(text) ||
    /\b(?:visuali[sz]e|depict|portray)\b.{0,100}\b(?:as|in|with)\b.{0,40}\b(?:image|picture|photo|illustration|artwork|painting|graphic|visual)\b/i.test(text) ||
    /\b(?:draw|paint|illustrate|render)\s+(?:me\s+)?(?:a\s+)?(?:portrait|landscape|character|scene|logo|icon|avatar|mascot)\b/i.test(text);

  return directImageRequest && !/\b(?:how to|steps to|guide to|tutorial for)\b/i.test(text);
}
