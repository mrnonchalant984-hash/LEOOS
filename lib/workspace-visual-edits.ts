export type VisualEditStyle = Record<string, string>;

const SELECTOR_PART = '[a-z][a-z0-9-]*(?:#[A-Za-z0-9_-]+)?(?::nth-of-type\\([1-9][0-9]*\\))?';
const SELECTOR_PATTERN = new RegExp('^' + SELECTOR_PART + '(?:\\s*>\\s*' + SELECTOR_PART + ')*$', 'i');
const STYLE_PROPERTIES = new Set([
  'color', 'background-color', 'font-size', 'font-family', 'font-weight',
  'line-height', 'letter-spacing', 'margin', 'padding', 'width', 'height',
  'min-width', 'max-width', 'min-height', 'max-height', 'gap', 'opacity',
  'display', 'align-items', 'justify-content', 'object-fit', 'text-decoration', 'text-transform',
  'border-radius', 'border-color', 'border-width', 'border-style', 'text-align',
]);

export function validateVisualEditSelector(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 500 && SELECTOR_PATTERN.test(value.trim());
}

function validCssValue(property: string, value: string) {
  if (!value || value.length > 120 || /[;{}<>\u0000-\u001f\\]/.test(value)) return false;
  if (property === 'color' || property === 'background-color' || property === 'border-color') {
    return /^#[0-9a-f]{3,8}$/i.test(value)
      || /^(?:rgb|rgba|hsl|hsla)\([0-9.,%/\s+-]+\)$/i.test(value)
      || /^(?:transparent|currentcolor|[a-z]{1,24})$/i.test(value);
  }
  if (property === 'font-family') return /^[a-zA-Z0-9 ,'"_-]{1,120}$/.test(value);
  if (property === 'text-align') return ['left', 'right', 'center', 'justify', 'start', 'end'].includes(value.toLowerCase());
  if (property === 'text-decoration') return ['none', 'underline', 'overline', 'line-through'].includes(value.toLowerCase());
  if (property === 'text-transform') return ['none', 'uppercase', 'lowercase', 'capitalize'].includes(value.toLowerCase());
  if (property === 'display') return ['block', 'inline', 'inline-block', 'flex', 'inline-flex', 'grid', 'inline-grid', 'none', 'contents'].includes(value.toLowerCase());
  if (property === 'align-items') return ['normal', 'stretch', 'center', 'start', 'end', 'flex-start', 'flex-end', 'baseline'].includes(value.toLowerCase());
  if (property === 'justify-content') return ['normal', 'center', 'start', 'end', 'flex-start', 'flex-end', 'space-between', 'space-around', 'space-evenly'].includes(value.toLowerCase());
  if (property === 'object-fit') return ['fill', 'contain', 'cover', 'none', 'scale-down'].includes(value.toLowerCase());
  if (property === 'border-style') return ['none', 'solid', 'dashed', 'dotted', 'double'].includes(value.toLowerCase());
  if (property === 'opacity') return /^(?:0(?:\.\d+)?|1(?:\.0+)?)$/.test(value);
  if (property === 'font-weight') return ['normal', 'bold', 'lighter', 'bolder', '100', '200', '300', '400', '500', '600', '700', '800', '900'].includes(value.toLowerCase());
  if (property === 'line-height') return /^(?:normal|[0-9]+(?:\.[0-9]+)?|[0-9]+(?:\.[0-9]+)?(?:px|rem|em|%))$/.test(value);
  if (['font-size', 'letter-spacing', 'margin', 'padding', 'width', 'height', 'min-width', 'max-width', 'min-height', 'max-height', 'gap', 'border-radius', 'border-width'].includes(property)) {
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
