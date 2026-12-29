import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PROTOCOL_HEADER,
  PROTOCOL_VERSION,
} from '@shared/config/protocol';
import { formatDropKey } from '@shared/lib/kv';
import { hono } from '../../src/lib/http/core';

const hgetall = vi.fn();
const del = vi.fn();

vi.mock('@upstash/redis/cloudflare', () => ({
  Redis: class {
    hgetall = hgetall;
    del = del;
  },
}));

vi.mock('../../src/lib/http/turn', () => ({
  generateTurnCredentials: async () => ({
    username: 'turn_user',
    credential: 'turn_cred',
  }),
}));

vi.mock('@clerk/hono', () => ({ getAuth: () => null }));

const key = formatDropKey('drop_1');
const kv = { get: vi.fn(), delete: vi.fn() };
const redisEnv = {
  UPSTASH_REDIS_REST_URL: 'https://redis.test',
  UPSTASH_REDIS_REST_TOKEN: 'token',
};

const request = async (
  method: 'GET' | 'DELETE',
  env: Record<string, string> = redisEnv,
) => {
  const dropRouter = (await import('../../src/routers/drop')).default;
  const app = hono().route('/', dropRouter);

  return app.request(
    method === 'GET' ? '/?id=drop_1' : '/',
    {
      method,
      headers: {
        'Content-Type': 'application/json',
        [PROTOCOL_HEADER]: String(PROTOCOL_VERSION),
      },
      ...(method === 'DELETE' && {
        body: JSON.stringify({ id: 'drop_1' }),
      }),
    },
    { ...env, DROP_STORE: kv },
  );
};

describe('/drop fallback to drops opened before the KV cutover', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    kv.get.mockResolvedValue(null);
    kv.delete.mockResolvedValue(undefined);
  });

  it('serves a drop that only exists in Redis', async () => {
    hgetall.mockResolvedValue({ peerId: 'old', nonce: 'n' });

    const res = await request('GET');

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      peerId: 'old',
      nonce: 'n',
      maxGrabbers: 1,
    });
    expect(hgetall).toHaveBeenCalledWith(key);
  });

  it('never touches Redis when KV has the drop', async () => {
    kv.get.mockResolvedValue({ peerId: 'new', nonce: 'n' });

    const res = await request('GET');

    expect(await res.json()).toMatchObject({ peerId: 'new' });
    expect(hgetall).not.toHaveBeenCalled();
  });

  it('404s when neither store has the drop', async () => {
    hgetall.mockResolvedValue(null);

    expect((await request('GET')).status).toBe(404);
  });

  it('404s rather than erroring when Redis is down', async () => {
    hgetall.mockRejectedValue(new Error('down'));

    expect((await request('GET')).status).toBe(404);
  });

  it('skips Redis when its secrets are unset', async () => {
    expect((await request('GET', {})).status).toBe(404);
    expect(hgetall).not.toHaveBeenCalled();
  });

  it('deletes from both stores', async () => {
    const res = await request('DELETE');

    expect(res.status).toBe(200);
    expect(kv.delete).toHaveBeenCalledWith(key);
    expect(del).toHaveBeenCalledWith(key);
  });

  it('still deletes from KV when Redis is down', async () => {
    del.mockRejectedValue(new Error('down'));

    expect((await request('DELETE')).status).toBe(200);
  });
});
