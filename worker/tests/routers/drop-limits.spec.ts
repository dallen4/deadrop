import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PLAN_LIMITS } from '@shared/config/plans';
import {
  PROTOCOL_HEADER,
  PROTOCOL_VERSION,
} from '@shared/config/protocol';
import { hono } from '../../src/lib/http/core';

const createDrop = vi.fn();
const checkAndIncrementUserDropCount = vi.fn();
const checkAndIncrementAuthUserDropCount = vi.fn();

vi.mock('../../src/lib/cache', () => ({
  createCacheHandlers: () => ({
    createDrop,
    checkAndIncrementUserDropCount,
    checkAndIncrementAuthUserDropCount,
  }),
}));

vi.mock('../../src/lib/http/turn', () => ({
  generateTurnCredentials: vi.fn().mockResolvedValue({
    username: 'turn_user',
    credential: 'turn_cred',
  }),
}));

vi.mock('@clerk/hono', () => ({ getAuth: () => null }));

const drop = async (userId?: string) => {
  const dropRouter = (await import('../../src/routers/drop')).default;

  const app = hono()
    .use(async (c, next) => {
      c.set('ipAddress', '203.0.113.7');
      if (userId) c.set('userId', userId);
      await next();
    })
    .route('/', dropRouter);

  return app.request(
    '/',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        [PROTOCOL_HEADER]: String(PROTOCOL_VERSION),
      },
      body: JSON.stringify({ id: 'peer_1' }),
    },
    // The route reads the binding off env, not the request context.
    { DROP_STORE: { get: async () => null } },
  );
};

describe('POST /drop daily limit', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createDrop.mockResolvedValue({ dropId: 'drop_1', nonce: 'n_1' });
    checkAndIncrementUserDropCount.mockResolvedValue(true);
    checkAndIncrementAuthUserDropCount.mockResolvedValue(true);
  });

  it('counts a signed-in dropper against their own account', async () => {
    const res = await drop('user_123');

    expect(res.status).toBe(200);
    expect(checkAndIncrementAuthUserDropCount).toHaveBeenCalledWith(
      'user_123',
      PLAN_LIMITS.free.dailyDrops,
    );
    // Two people behind one address must not share an allowance.
    expect(checkAndIncrementUserDropCount).not.toHaveBeenCalled();
  });

  it('falls back to the IP counter when anonymous', async () => {
    const res = await drop();

    expect(res.status).toBe(200);
    // Anonymous callers resolve to the free tier's limit, not a
    // separate env-var allowance.
    expect(checkAndIncrementUserDropCount).toHaveBeenCalledWith(
      '203.0.113.7',
      PLAN_LIMITS.free.dailyDrops,
    );
    expect(checkAndIncrementAuthUserDropCount).not.toHaveBeenCalled();
  });

  it('refuses the drop once a signed-in user is over the limit', async () => {
    checkAndIncrementAuthUserDropCount.mockResolvedValue(false);

    const res = await drop('user_123');

    expect(res.status).toBe(429);
    expect(createDrop).not.toHaveBeenCalled();
  });

  it('refuses the drop once an anonymous IP is over the limit', async () => {
    checkAndIncrementUserDropCount.mockResolvedValue(false);

    const res = await drop();

    expect(res.status).toBe(429);
    expect(createDrop).not.toHaveBeenCalled();
  });
});
