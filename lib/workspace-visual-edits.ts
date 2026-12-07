export type VisualEditStyle = Record<string, string>;

const SELECTOR_PART = String.raw\`[a-z][a-z0-9-]*(?:#[A-Za-z0-9_-]+)?(?::nth-of-type\([1-9][0-9]*\))?\`;
const SELECTOR_PATTERN = new RegExp(String.raw\`^\${SELECTOR_PART}(?:\s*>\s*\${SELECTOR_PART})*$\`, 'i');
const STYLE_PROPERTIES = new Set([
  'color', 'background-color', 'font-size', 'font-family', 'font-weight',
  'line-height', 'letter-spacing', 'margin', 'padding', 'width', 'height',
  'border-radius', 'text-align',
]);

export function validateVisualEditSelector(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 500 && SELECTOR_PATTERN.test(value.trim());
}

function validCssValue(property: string, value: string) {
  if (!value || value.length > 120 || /[;{}<>\u0000-\u001f\\]/.test(value)) return false;
  if (property === 'color' || property === 'background-color') {
    return /^#[0-9a-f]{3,8}$/i.test(value)
      || /^(?:rgb|rgba|hsl|hsla)\([0-9.,%/\s+-]+\)$/i.test(value)
      || /^(?:transparent|currentcolor|[a-z]{1,24})$/i.test(value);
  }
  if (property === 'font-family') return /^[a-zA-Z0-9 ,'"_-]{1,120}$/.test(value);
  if (property === 'text-align') return ['left', 'right', 'center', 'justify', 'start', 'end'].includes(value.toLowerCase());
  if (property === 'font-weight') return ['normal', 'bold', 'lighter', 'bolder', '100', '200', '300', '400', '500', '600', '700', '800', '900'].includes(value.toLowerCase());
  if (property === 'line-height') return /^(?:normal|[0-9]+(?:\.[0-9]+)?|[0-9]+(?:\.[0-9]+)?(?:px|rem|em|%))$/.test(value);
  if (['font-size', 'letter-spacing', 'margin', 'padding', 'width', 'height', 'border-radius'].includes(property)) {
    return /^(?:auto|0|fit-content|min-content|max-content|[+-]?(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)(?:px|rem|em|%|vh|vw|ch|pt)?)(?:\s+(?:auto|0|[+-]?(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)(?:px|rem|em|%|vh|vw|ch|pt))){0,3}$/.test(value);
  }
  return false;
}

export function validateVisualEditStyles(value: unknown): VisualEditStyle | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const entries = Object.entries(value as Record<string, unknown>);
  if (!entries.length || entries.length > 12) return null;
  const styles: VisualEditStyle = {};
  for (const [property, raw] of entries) {
    if (!STYLE_PROPERTIES.has(property) || typeof raw !== 'string') return null;
    const normalized = raw.trim();
    if (!validCssValue(property, normalized)) return null;
    styles[property] = normalized;
  }
  return styles;
}

export function buildVisualEditRule(selector: string, styles: VisualEditStyle) {
  if (!validateVisualEditSelector(selector)) throw new Error('Invalid visual edit selector.');
  const declarations = Object.entries(styles).map(([property, value]) => '  ' + property + ': ' + value + ' !important;').join('\n');
  return '\n/* Braverton visual edit */\n' + selector.trim() + ' {\n' + declarations + '\n}\n';
}
