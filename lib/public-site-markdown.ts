const MAX_INPUT_CHARS = 800_000;
const MAX_OUTPUT_CHARS = 14_000;

function decodeEntities(value: string) {
  return value
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_match, decimal: string) => {
      const code = Number(decimal);
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_match, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    });
}

export function extractHtmlTitle(html: string) {
  const match = html.slice(0, MAX_INPUT_CHARS).match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  return match ? decodeEntities(match[1].replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 240) : '';
}

export function htmlToReadableMarkdown(html: string) {
  let value = html.slice(0, MAX_INPUT_CHARS)
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|template|iframe|object|form)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<(h1)\b[^>]*>/gi, '\n\n# ')
    .replace(/<\/h1\s*>/gi, '\n\n')
    .replace(/<(h2)\b[^>]*>/gi, '\n\n## ')
    .replace(/<\/h2\s*>/gi, '\n\n')
    .replace(/<(h3|h4|h5|h6)\b[^>]*>/gi, '\n\n### ')
    .replace(/<\/(h3|h4|h5|h6)\s*>/gi, '\n\n')
    .replace(/<li\b[^>]*>/gi, '\n- ')
    .replace(/<\/li\s*>/gi, '')
    .replace(/<br\s*\/?\s*>/gi, '\n')
    .replace(/<hr\b[^>]*>/gi, '\n---\n')
    .replace(/<(p|div|section|article|header|footer|main|nav|blockquote)\b[^>]*>/gi, '\n\n')
    .replace(/<\/(p|div|section|article|header|footer|main|nav|blockquote)\s*>/gi, '\n\n')
    .replace(/<strong\b[^>]*>|<b\b[^>]*>/gi, '**')
    .replace(/<\/(strong|b)\s*>/gi, '**')
    .replace(/<em\b[^>]*>|<i\b[^>]*>/gi, '*')
    .replace(/<\/(em|i)\s*>/gi, '*')
    .replace(/<code\b[^>]*>/gi, '`')
    .replace(/<\/code\s*>/gi, '`')
    .replace(/<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a\s*>/gi, (_match, href: string, text: string) => {
      const label = decodeEntities(text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim());
      const target = decodeEntities(href.trim());
      const safeTarget = /^https?:\/\//i.test(target) || target.startsWith('/') || target.startsWith('#') ? target : '';
      return label && safeTarget ? '[' + label + '](' + safeTarget.replace(/[)\s]/g, '') + ')' : label;
    })
    .replace(/<[^>]*>/g, ' ');
  value = decodeEntities(value)
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return value.slice(0, MAX_OUTPUT_CHARS);
}

export function publicResourceToMarkdown(content: string, contentType = '') {
  const looksLikeHtml = /text\/html|application\/xhtml\+xml/i.test(contentType) || /^\s*(?:<!doctype html|<html\b|<body\b|<main\b)/i.test(content.slice(0, 2000));
  return looksLikeHtml ? htmlToReadableMarkdown(content) : content.slice(0, MAX_OUTPUT_CHARS).trim();
}
