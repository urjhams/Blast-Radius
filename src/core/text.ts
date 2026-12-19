// Plain text from the two formats Atlassian uses: Confluence storage HTML and Atlassian Document Format.
const TAG = /<(?:[^>"']|"[^"]*"|'[^']*')*>/g;

const NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', bull: '•', middot: '·',
  rarr: '→', larr: '←', times: '×', euro: '€', copy: '©', reg: '®', trade: '™', deg: '°', sect: '§',
  auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß', aring: 'å', Aring: 'Å',
  aelig: 'æ', oslash: 'ø', eacute: 'é', egrave: 'è', ecirc: 'ê', agrave: 'à', aacute: 'á', acirc: 'â',
  ccedil: 'ç', ntilde: 'ñ', oacute: 'ó', ocirc: 'ô', iacute: 'í', icirc: 'î', uacute: 'ú', ugrave: 'ù',
};

export function decodeEntities(text: string): string {
  return text.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|(\w+));/gi, (whole, decimal?: string, hex?: string, name?: string) => {
    if (name) return NAMED[name] ?? whole;
    const code = decimal ? Number(decimal) : parseInt(hex!, 16);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

function tidy(text: string): string {
  return text
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

export function storageToText(html: string): string {
  const text = html
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, code: string) => code.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'))
    .replace(/<!--[\s\S]*?-->/g, '')
    // Settings of macros and tasks are not words a reader sees.
    .replace(/<ac:(parameter|task-id|task-uuid|task-status|placeholder)\b[^>]*>[\s\S]*?<\/ac:\1>/g, '')
    .replace(/<time\b[^>]*datetime="([^"]*)"[^>]*>/g, '$1')
    .replace(/<br\b[^>]*>|<\/(?:p|li|h[1-6]|t[dhr]|div|blockquote|pre|ac:task-body|ac:plain-text-body)>/g, '\n')
    .replace(TAG, '');
  return tidy(decodeEntities(text));
}

interface AdfNode {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  content?: AdfNode[];
}
const INLINE = new Set(['mention', 'emoji', 'status', 'inlineCard']);

export function adfToText(value: unknown): string {
  const read = (node: AdfNode): string => {
    const { type = '', attrs = {} } = node;
    if (type === 'text') return node.text ?? '';
    if (type === 'hardBreak') return '\n';
    if (type === 'date') {
      const day = new Date(Number(attrs.timestamp));
      return Number.isNaN(day.getTime()) ? '' : day.toISOString().slice(0, 10);
    }
    const own = attrs.text ?? attrs.url ?? attrs.shortName;
    const inside = (node.content ?? []).map(read).join('');
    return (typeof own === 'string' ? own : '') + inside + (INLINE.has(type) ? '' : '\n');
  };
  if (typeof value === 'string') return tidy(value);
  return value ? tidy(read(value as AdfNode)) : '';
}

export function textToAdf(text: string) {
  const content = tidy(text)
    .split('\n')
    .map((line) => ({ type: 'paragraph', content: [{ type: 'text', text: line }] }));
  return { type: 'doc', version: 1, content };
}
