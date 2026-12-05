import { describe, expect, it } from 'vitest';
import { describeValue, parseEnvPaste } from '../../lib/env-paste';

describe('parseEnvPaste', () => {
  it('parses a single assignment', () => {
    expect(parseEnvPaste('API_KEY=abc123')).toEqual([
      { name: 'API_KEY', value: 'abc123' },
    ]);
  });

  it('parses several lines, skipping blanks and comments', () => {
    expect(
      parseEnvPaste('# keys\nA=1\n\nexport B = two\nC=x # note\n'),
    ).toEqual([
      { name: 'A', value: '1' },
      { name: 'B', value: 'two' },
      { name: 'C', value: 'x' },
    ]);
  });

  it('unescapes double-quoted values', () => {
    expect(parseEnvPaste('PEM="a\\nb\\"c"')).toEqual([
      { name: 'PEM', value: 'a\nb"c' },
    ]);
  });

  it('keeps single-quoted values literal', () => {
    expect(parseEnvPaste("K='a\\nb # c'")).toEqual([
      { name: 'K', value: 'a\\nb # c' },
    ]);
  });

  it('joins quoted values that span lines', () => {
    expect(
      parseEnvPaste('KEY="-----BEGIN-----\nabc\n-----END-----"\nX=1'),
    ).toEqual([
      { name: 'KEY', value: '-----BEGIN-----\nabc\n-----END-----' },
      { name: 'X', value: '1' },
    ]);
  });

  it('keeps = inside values', () => {
    expect(parseEnvPaste('URL=postgres://u:p@h/db?a=b')).toEqual([
      { name: 'URL', value: 'postgres://u:p@h/db?a=b' },
    ]);
  });

  it('returns null for text that is not .env', () => {
    expect(parseEnvPaste('sk-live-abc123')).toBeNull();
    expect(parseEnvPaste('A=1\nnot an assignment')).toBeNull();
    expect(parseEnvPaste('K="unterminated')).toBeNull();
    expect(parseEnvPaste('\n# only comments\n')).toBeNull();
  });
});

describe('describeValue', () => {
  it('counts chars or lines', () => {
    expect(describeValue('')).toBe('');
    expect(describeValue('abcd')).toBe('4 chars');
    expect(describeValue('a\nb\nc')).toBe('Multi-line · 3 lines');
  });
});
