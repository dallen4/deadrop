import { describe, expect, it } from 'vitest';
import {
  formatDropCode,
  generateGrabUrl,
  generateLinkSecret,
  parseGrabInput,
} from 'lib/util';

describe('grab links', () => {
  it('generates a url-safe 256-bit link secret', () => {
    const secret = generateLinkSecret();

    expect(secret).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(generateLinkSecret()).not.toBe(secret);
  });

  it('keeps the secret in the fragment, out of the query', () => {
    const url = new URL(
      generateGrabUrl('https://deadrop.io', 'abc123', 'sEcReT_-'),
    );

    expect(url.pathname).toBe('/grab');
    expect(url.search).toBe('?drop=abc123');
    expect(url.hash).toBe('#sEcReT_-');
  });

  it('round-trips a link and a drop code', () => {
    const secret = generateLinkSecret();
    const expected = { id: 'abc123', linkSecret: secret };

    expect(
      parseGrabInput(
        generateGrabUrl('https://deadrop.io', 'abc123', secret),
      ),
    ).toEqual(expected);
    expect(parseGrabInput(formatDropCode('abc123', secret))).toEqual(
      expected,
    );
    expect(parseGrabInput(`  abc123#${secret}\n`)).toEqual(expected);
  });

  it('flags a bare id as missing its secret', () => {
    expect(parseGrabInput('abc123')).toEqual({
      id: 'abc123',
      linkSecret: null,
    });
    expect(
      parseGrabInput('https://deadrop.io/grab?drop=abc123'),
    ).toEqual({ id: 'abc123', linkSecret: null });
  });
});
