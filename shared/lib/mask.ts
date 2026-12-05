export const MASK_CHAR = '•';

// Newlines survive so a masked PEM keeps its shape, like a password field
// keeps its length.
export const maskValue = (value: string) =>
  value.replace(/[^\n]/g, MASK_CHAR);

export type Selection = { start: number; end: number };

// Maps an edit made to the masked text back onto the real value. `before`
// is the selection just before the edit, `caret` the cursor just after.
// Everything left of the edit and right of the caret is unchanged text.
export function applyMaskedEdit(
  real: string,
  before: Selection,
  next: string,
  caret: number,
): string {
  const start = Math.min(before.start, caret);
  const suffixLen = Math.min(
    next.length - caret,
    real.length - start,
  );
  return (
    real.slice(0, start) +
    next.slice(start, caret) +
    real.slice(real.length - suffixLen)
  );
}

// Treat a secret textarea like a password field: no spellcheck, correction,
// or writing suggestions, no translation, and opted out of password
// managers and grammar extensions, which read (and upload) field contents.
export const SECRET_FIELD_PROPS = {
  autoComplete: 'off',
  autoCorrect: 'off',
  autoCapitalize: 'off',
  spellCheck: false,
  translate: 'no',
  writingsuggestions: 'false',
  'data-1p-ignore': 'true',
  'data-lpignore': 'true',
  'data-bwignore': 'true',
  'data-form-type': 'other',
  'data-gramm': 'false',
  'data-gramm_editor': 'false',
  'data-enable-grammarly': 'false',
} as const;
