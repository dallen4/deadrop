import { existsSync } from 'fs';
import { join } from 'path';
import {
  eachName,
  environmentTarget,
  keepWritable,
  pipeTo,
  pushInOrder,
} from './run';
import {
  PushError,
  type PushFn,
  type ResolvedPushOptions,
} from './types';

const STANDARD_TARGETS = ['production', 'preview', 'development'];

export const target = (opts: ResolvedPushOptions) => {
  const environment = environmentTarget(opts);

  if (opts.gitBranch && environment !== 'preview')
    throw new PushError('--git-branch requires --to preview.');

  return opts.gitBranch
    ? `${environment} (${opts.gitBranch})`
    : environment;
};

// CI has no .vercel directory, so Vercel reads these instead
const isLinked = () =>
  existsSync(join(process.cwd(), '.vercel', 'project.json')) ||
  !!(process.env.VERCEL_ORG_ID && process.env.VERCEL_PROJECT_ID);

export const push: PushFn = async (secrets, opts) => {
  if (!isLinked()) throw new PushError('Run `vercel link` first.');

  const environment = environmentTarget(opts);

  // older CLIs only know the positional form, and newer ones refuse it for
  // custom environments
  const where = STANDARD_TARGETS.includes(environment)
    ? [environment, ...(opts.gitBranch ? [opts.gitBranch] : [])]
    : ['--environment', environment];

  const writable = keepWritable(
    secrets,
    Boolean,
    'Vercel does not accept an empty value on stdin',
  );

  return pushInOrder(eachName(writable), ([name]) =>
    pipeTo(
      'vercel',
      [
        'env',
        'add',
        name,
        ...where,
        '--force',
        // preview without a branch otherwise asks for one
        '--yes',
        '--non-interactive',
      ],
      writable[name],
    ),
  );
};
