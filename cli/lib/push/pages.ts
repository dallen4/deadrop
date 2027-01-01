import { toJson } from '@shared/lib/dotenv';
import { pipeTo, rejectTo, withSecretFile } from './run';
import {
  PushError,
  type PushFn,
  type ResolvedPushOptions,
} from './types';

export const target = ({ to, project }: ResolvedPushOptions) => {
  rejectTo(
    to,
    '--pages writes production secrets only, so --to does not apply.',
  );

  if (!project) throw new PushError('--pages requires --project.');

  return `${project} (production)`;
};

// a file, since `pages secret bulk` doesn't document reading stdin
export const push: PushFn = (secrets, { project }) =>
  withSecretFile(toJson(secrets), (path) =>
    pipeTo(
      'wrangler',
      ['pages', 'secret', 'bulk', path, '--project-name', project!],
      '',
    ),
  );
