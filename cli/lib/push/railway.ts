import {
  eachName,
  environmentTarget,
  keepWritable,
  pipeTo,
  pushInOrder,
} from './run';
import type { PushFn, ResolvedPushOptions } from './types';

export const target = (opts: ResolvedPushOptions) =>
  [opts.service, environmentTarget(opts)].filter(Boolean).join(' ');

export const push: PushFn = async (secrets, opts) => {
  const writable = keepWritable(
    secrets,
    (value) => /[^\r\n]/.test(value),
    'Railway does not accept an empty value',
  );

  return pushInOrder(eachName(writable), ([name], isLast) =>
    pipeTo(
      'railway',
      [
        'variable',
        'set',
        name,
        '--stdin',
        '--environment',
        environmentTarget(opts),
        ...(opts.service ? ['--service', opts.service] : []),
        // every write deploys by default; only the last one should
        ...(opts.deploy === false || !isLast
          ? ['--skip-deploys']
          : []),
      ],
      writable[name],
    ),
  );
};
