import { describe, expect, it } from 'vitest';
import { applyMaskedEdit, maskValue } from '../../lib/mask';

// Simulates the browser: edit the masked text, report the new caret.
const edit = (
  real: string,
  start: number,
  end: number,
  inserted: string,
) => {
  const masked = maskValue(real);
  const next = masked.slice(0, start) + inserted + masked.slice(end);
  return applyMaskedEdit(
    real,
    { start, end },
    next,
    start + inserted.length,
  );
};

describe('maskValue', () => {
  it('masks every char but newlines', () => {
    expect(maskValue('ab\ncd')).toBe('••\n••');
    expect(maskValue('')).toBe('');
  });
});

describe('applyMaskedEdit', () => {
  it('types into empty, middle and end', () => {
    expect(edit('', 0, 0, 'x')).toBe('x');
    expect(edit('abcd', 2, 2, 'X')).toBe('abXcd');
    expect(edit('abcd', 4, 4, 'e')).toBe('abcde');
  });

  it('replaces a selection, including paste', () => {
    expect(edit('abcd', 1, 3, 'XYZ')).toBe('aXYZd');
    expect(edit('abcd', 0, 4, 'new\nvalue')).toBe('new\nvalue');
  });

  it('handles backspace', () => {
    const real = 'abcd';
    // Caret at 2, backspace: browser leaves "•••" with caret at 1.
    expect(applyMaskedEdit(real, { start: 2, end: 2 }, '•••', 1)).toBe(
      'acd',
    );
    expect(applyMaskedEdit(real, { start: 1, end: 1 }, '•••', 0)).toBe(
      'bcd',
    );
  });

  it('handles forward delete and cut', () => {
    // Caret at 1, delete: "•••" with caret staying at 1.
    expect(
      applyMaskedEdit('abcd', { start: 1, end: 1 }, '•••', 1),
    ).toBe('acd');
    expect(edit('abcd', 1, 3, '')).toBe('ad');
  });

  it('keeps a typed mask char literal', () => {
    expect(edit('ab', 1, 1, '•')).toBe('a•b');
  });

  it('works across newlines', () => {
    expect(edit('ab\ncd', 3, 3, 'X')).toBe('ab\nXcd');
    expect(edit('ab\ncd', 2, 3, '')).toBe('abcd');
  });
});
