import { isPortableDotenvValue, toDotenv } from '@shared/lib/dotenv';
import {
  keepWritable,
  pipeTo,
  rejectTo,
  withSecretFile,
} from './run';
import type { PushFn, ResolvedPushOptions } from './types';

export const target = ({ to, projectRef }: ResolvedPushOptions) => {
  rejectTo(
    to,
    'Supabase secrets have no environments, so --to does not apply. Pick a project with --project-ref.',
  );

  return projectRef ?? 'the linked project';
};

export const push: PushFn = async (secrets, { projectRef }) => {
  // v2 of the CLI parses with godotenv, v3 with dotenv
  const writable = keepWritable(
    secrets,
    isPortableDotenvValue,
    "Supabase's env-file parser cannot read this value back intact",
  );

  return withSecretFile(toDotenv(writable), (path) =>
    pipeTo(
      'supabase',
      [
        'secrets',
        'set',
        '--env-file',
        path,
        ...(projectRef ? ['--project-ref', projectRef] : []),
        // it refuses hosted writes without this when it can't prompt
        '--yes',
      ],
      '',
    ),
  );
};
