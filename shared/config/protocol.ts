// bump on any breaking drop/grab wire change; peers and the worker must
// agree exactly, and a missing header means a pre-v2 client
export const PROTOCOL_VERSION = 2;

export const PROTOCOL_HEADER = 'X-Deadrop-Protocol';

// the worker's answer below MIN_PROTOCOL_VERSION; wide since route types omit it
export const OUTDATED_STATUS: number = 426;
export const OUTDATED_MESSAGE =
  'This version of deadrop is out of date. Update it on both ends to drop or grab.';

// prefers the worker's wording so a future floor can say more
export const outdatedMessage = async (resp: {
  json(): Promise<unknown>;
}) => {
  const body = (await resp.json().catch(() => null)) as {
    message?: unknown;
  } | null;

  return typeof body?.message === 'string'
    ? body.message
    : OUTDATED_MESSAGE;
};
