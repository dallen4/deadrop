import { isPortableDotenvValue, toDotenv } from '@shared/lib/dotenv';
import { pick, pipeTo, pushInOrder } from './run';
import {
  PushError,
  type PushFn,
  type ResolvedPushOptions,
} from './types';

// Repo-level unless --to is given: vault environment names rarely match
// GitHub deployment environments.
export const target = ({ to, repo }: ResolvedPushOptions) => {
  if (to === '') throw new PushError('--to needs a value.');

  const where = repo ?? 'this repository';

  return to ? `${where} (${to})` : where;
};

const isBatchable = (value: string) =>
  isPortableDotenvValue(value) && !/[\r\n]/.test(value);

export const push: PushFn = (secrets, { to, repo }) => {
  const flags = [
    ...(to ? ['--env', to] : []),
    ...(repo ? ['--repo', repo] : []),
  ];

  const names = Object.keys(secrets);
  const batch = names.filter((name) => isBatchable(secrets[name]));
  // gh reads a lone value verbatim, so nothing is lost to dotenv parsing
  const alone = names.filter((name) => !isBatchable(secrets[name]));

  return pushInOrder(
    [...(batch.length ? [batch] : []), ...alone.map((n) => [n])],
    (group) =>
      group === batch
        ? pipeTo(
            'gh',
            ['secret', 'set', '-f', '-', ...flags],
            toDotenv(pick(secrets, batch)),
          )
        : pipeTo(
            'gh',
            ['secret', 'set', group[0], ...flags],
            secrets[group[0]],
          ),
  );
};
