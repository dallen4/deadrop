import { ClientRequestOptions, hc } from 'hono/client';
import { DeadropWorkerApi } from '@api/client';
import { PROTOCOL_HEADER, PROTOCOL_VERSION } from './config/protocol';

// hono spreads `init` over the headers it builds, so `init.headers` would
// drop `Content-Type: application/json` and the worker would validate an
// empty body. Lift them into `headers`, which hono merges instead.
const liftInitHeaders = (
  options?: ClientRequestOptions,
): ClientRequestOptions['headers'] => {
  const initHeaders = options?.init?.headers;
  if (!initHeaders) return options?.headers;

  const lifted = Object.fromEntries(new Headers(initHeaders));
  const own = options?.headers;

  return typeof own === 'function'
    ? async () => ({ ...lifted, ...(await own()) })
    : { ...lifted, ...own };
};

// every request carries the wire version so the worker can turn away
// stale clients up front instead of letting a handshake stall
const withProtocol =
  (
    headers: ClientRequestOptions['headers'],
  ): ClientRequestOptions['headers'] =>
  async () => ({
    [PROTOCOL_HEADER]: String(PROTOCOL_VERSION),
    ...(typeof headers === 'function' ? await headers() : headers),
  });

export const createClient = (
  url: string,
  options?: ClientRequestOptions,
) => {
  const { headers: _dropped, ...init } = options?.init ?? {};

  return hc<DeadropWorkerApi>(url, {
    ...options,
    headers: withProtocol(liftInitHeaders(options)),
    init: {
      credentials: 'include',
      ...init,
    },
  });
};

export type DeadropApiClient = ReturnType<typeof createClient>;
