import { toJson } from '@shared/lib/dotenv';
import { pick, pipeTo, pushInOrder } from './run';
import type { PushFn, ResolvedPushOptions } from './types';

// `wrangler secret bulk` takes at most 100 secrets per call
const BATCH_SIZE = 100;

// `--to ''` targets the top-level Worker
const wranglerEnv = (opts: ResolvedPushOptions) =>
  opts.to ?? opts.environment;

export const target = (opts: ResolvedPushOptions) =>
  [opts.name, wranglerEnv(opts) || 'top-level Worker']
    .filter(Boolean)
    .join(' ');

export const push: PushFn = (secrets, opts) => {
  const names = Object.keys(secrets);
  const batches: string[][] = [];

  for (let i = 0; i < names.length; i += BATCH_SIZE)
    batches.push(names.slice(i, i + BATCH_SIZE));

  const args = [
    'secret',
    'bulk',
    // always explicit, so a stray CLOUDFLARE_ENV can't pick the target
    `--env=${wranglerEnv(opts)}`,
    ...(opts.name ? ['--name', opts.name] : []),
    ...(opts.wranglerConfig ? ['--config', opts.wranglerConfig] : []),
  ];

  return pushInOrder(batches, (batch) =>
    pipeTo('wrangler', args, toJson(pick(secrets, batch))),
  );
};
