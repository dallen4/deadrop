import { describe, expect, it, vi } from 'vitest';
import {
  PROTOCOL_HEADER,
  PROTOCOL_VERSION,
} from '@shared/config/protocol';
import { formatDropKey } from '@shared/lib/kv';
import { hono } from '../../src/lib/http/core';

vi.mock('../../src/lib/cache', () => ({
  createCacheHandlers: () => ({
    createDrop: vi
      .fn()
      .mockResolvedValue({ dropId: 'd', nonce: 'n' }),
    checkAndIncrementUserDropCount: vi.fn().mockResolvedValue(true),
    checkAndIncrementAuthUserDropCount: vi
      .fn()
      .mockResolvedValue(true),
  }),
}));

vi.mock('../../src/lib/http/turn', () => ({
  generateTurnCredentials: vi.fn().mockResolvedValue({
    username: 'turn_user',
    credential: 'turn_cred',
  }),
}));

vi.mock('@clerk/hono', () => ({ getAuth: () => null }));

const request = async (
  method: 'GET' | 'POST',
  protocol?: string,
  env: Record<string, string> = { MIN_PROTOCOL_VERSION: '2' },
) => {
  const dropRouter = (await import('../../src/routers/drop')).default;

  const app = hono()
    .use(async (c, next) => {
      c.set('ipAddress', '203.0.113.7');
      await next();
    })
    .route('/', dropRouter);

  const bindings = {
    ...env,
    DROP_STORE: {
      get: async (key: string) =>
        key === formatDropKey('drop_1')
          ? { peerId: 'peer_1', nonce: 'n' }
          : null,
    },
  };

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (protocol) headers[PROTOCOL_HEADER] = protocol;

  return method === 'POST'
    ? app.request(
        '/',
        { method, headers, body: JSON.stringify({ id: 'peer_1' }) },
        bindings,
      )
    : app.request('/?id=drop_1', { method, headers }, bindings);
};

describe('/drop protocol gate (MIN_PROTOCOL_VERSION=2)', () => {
  it.each(['POST', 'GET'] as const)(
    'turns away a %s from a pre-v2 client with 426',
    async (method) => {
      const res = await request(method);

      expect(res.status).toBe(426);
      expect(await res.json()).toMatchObject({
        message: expect.stringMatching(/out of date/),
      });
    },
  );

  it('accepts newer clients than the floor', async () => {
    const res = await request('POST', String(PROTOCOL_VERSION + 1));

    expect(res.status).toBe(200);
  });

  it('gates nothing until the floor is set', async () => {
    const res = await request('POST', undefined, {});

    expect(res.status).toBe(200);
  });

  it.each(['POST', 'GET'] as const)(
    'lets a current %s through',
    async (method) => {
      const res = await request(method, String(PROTOCOL_VERSION));

      expect(res.status).toBe(200);
    },
  );
});
