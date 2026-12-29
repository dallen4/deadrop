import { Redis } from '@upstash/redis/cloudflare';
import { DropDetails } from '@shared/types/common';

// Transitional: drops opened before the KV cutover still live in Redis.
// Best-effort, so a Redis outage never breaks a KV drop. Delete this file
// once no worker writes drops to Redis.
const getClient = ({
  UPSTASH_REDIS_REST_URL: url,
  UPSTASH_REDIS_REST_TOKEN: token,
}: Env) => (url && token ? new Redis({ url, token }) : null);

export const getLegacyDrop = async (
  env: Env,
  key: string,
): Promise<DropDetails | null> => {
  try {
    return (await getClient(env)?.hgetall<DropDetails>(key)) ?? null;
  } catch (err) {
    console.error('Failed to read legacy drop', err);
    return null;
  }
};

export const deleteLegacyDrop = async (env: Env, key: string) => {
  try {
    await getClient(env)?.del(key);
  } catch (err) {
    console.error('Failed to delete legacy drop', err);
  }
};
