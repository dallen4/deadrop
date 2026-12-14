export const ENV_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

export type EnvEntry = { name: string; value: string };

const ESCAPES: Record<string, string> = {
  n: '\n',
  r: '\r',
  t: '\t',
  '"': '"',
  '\\': '\\',
};

// Reads pasted `.env` text into entries. Returns null when any non-comment
// line isn't an assignment, so plain secret values never get split.
export function parseEnvPaste(text: string): EnvEntry[] | null {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const entries: EnvEntry[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line.startsWith('#')) continue;

    const match = line.match(
      /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/,
    );
    if (!match) return null;
    const [, name, rest] = match;
    const quote = rest[0];

    if (quote === '"' || quote === "'" || quote === '`') {
      // A quoted value may run across lines until its closing quote.
      let raw = rest.slice(1);
      while (!hasClosingQuote(raw, quote) && i + 1 < lines.length)
        raw += `\n${lines[++i]}`;
      const end = closingQuoteIndex(raw, quote);
      if (end === -1) return null;
      const body = raw.slice(0, end);
      entries.push({
        name,
        value:
          quote === '"'
            ? body.replace(/\\(.)/g, (m, c) => ESCAPES[c] ?? m)
            : body,
      });
    } else {
      entries.push({ name, value: rest.replace(/\s+#.*$/, '') });
    }
  }

  return entries.length ? entries : null;
}

const closingQuoteIndex = (raw: string, quote: string) => {
  for (let i = 0; i < raw.length; i++) {
    if (quote === '"' && raw[i] === '\\') i++;
    else if (raw[i] === quote) return i;
  }
  return -1;
};

const hasClosingQuote = (raw: string, quote: string) =>
  closingQuoteIndex(raw, quote) !== -1;

// "Multi-line · 28 lines" / "64 chars" hint under value inputs.
export function describeValue(value: string): string {
  if (!value) return '';
  const lines = value.split('\n').length;
  return lines > 1
    ? `Multi-line · ${lines} lines`
    : `${value.length} chars`;
}
