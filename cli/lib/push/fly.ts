import {
  CommandNotFoundError,
  keepWritable,
  pipeTo,
  rejectTo,
} from './run';
import type { PushFn, ResolvedPushOptions } from './types';

export const target = ({ to, app }: ResolvedPushOptions) => {
  rejectTo(
    to,
    'Fly has no environments, so --to does not apply. Pick an app with --app.',
  );

  return app ?? 'the app in fly.toml';
};

// flyctl has its own format rather than dotenv: quotes are stripped, never
// unescaped, and `"""` wraps multi-line values. It offers no way to escape
// what would end or truncate a value.
// https://github.com/superfly/flyctl/blob/master/internal/command/secrets/parser.go
const isWritable = (value: string) =>
  !/\r|"""|^""/.test(value) &&
  (value.includes('\n') ||
    !(value.includes('"') && /[ \t]#/.test(value)));

const toLine = ([name, value]: [string, string]) => {
  const fence = value.includes('\n') ? '"""' : '"';

  return `${name}=${fence}${value}${fence}\n`;
};

export const push: PushFn = async (secrets, { app, stage }) => {
  const writable = keepWritable(
    secrets,
    isWritable,
    'flyctl cannot read this value back intact',
  );

  const args = [
    'secrets',
    'import',
    ...(app ? ['--app', app] : []),
    ...(stage ? ['--stage'] : []),
  ];
  const payload = Object.entries(writable).map(toLine).join('');

  try {
    return await pipeTo('fly', args, payload);
  } catch (err) {
    if (!(err instanceof CommandNotFoundError)) throw err;

    return pipeTo('flyctl', args, payload);
  }
};
