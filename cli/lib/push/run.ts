import { spawn } from 'child_process';
import { rmSync } from 'fs';
import { mkdtemp, writeFile } from 'fs/promises';
import { logError, logWarning } from 'lib/log';
import { constants, tmpdir } from 'os';
import { join } from 'path';
import { PushError, Secrets } from './types';

const SIGNALS: NodeJS.Signals[] = ['SIGINT', 'SIGTERM', 'SIGHUP'];

// prepended because index.ts exits the process on these signals, which
// would otherwise skip our handler
const onSignals = (handler: (signal: NodeJS.Signals) => void) => {
  SIGNALS.forEach((s) => process.prependListener(s, handler));

  return () => SIGNALS.forEach((s) => process.off(s, handler));
};

export class CommandNotFoundError extends PushError {
  constructor(cmd: string) {
    super(`${cmd} not found. Install it or put it on PATH.`, 127);
  }
}

// Values only ever travel on stdin: argv is visible to every user in `ps`.
export function pipeTo(
  cmd: string,
  args: string[],
  stdin: string,
): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      stdio: ['pipe', 'inherit', 'inherit'],
      shell: false,
    });

    const cleanup = onSignals((signal) => child.kill(signal));

    child.on('error', (err: NodeJS.ErrnoException) => {
      cleanup();
      reject(
        err.code === 'ENOENT' ? new CommandNotFoundError(cmd) : err,
      );
    });

    child.on('exit', (code, signal) => {
      cleanup();
      if (signal) resolve(128 + (constants.signals[signal] ?? 0));
      else resolve(code ?? 0);
    });

    // a child that exits without reading raises EPIPE; its exit code says why
    child.stdin.on('error', () => {});
    child.stdin.end(stdin);
  });
}

// For CLIs that only read secrets from a file. mkdtemp makes the dir 0700.
export async function withSecretFile<T>(
  content: string,
  fn: (path: string) => Promise<T>,
): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), 'deadrop-push-'));
  const remove = () => rmSync(dir, { recursive: true, force: true });

  const cleanup = onSignals(remove);
  process.on('exit', remove);

  try {
    const path = join(dir, 'secrets');
    await writeFile(path, content, { mode: 0o600, flag: 'wx' });

    return await fn(path);
  } finally {
    remove();
    cleanup();
    process.off('exit', remove);
  }
}

// Runs one write per batch of names, stopping at the first failure so the
// report of what landed stays accurate.
export async function pushInOrder(
  batches: string[][],
  write: (names: string[], isLast: boolean) => Promise<number>,
): Promise<number> {
  for (const [i, names] of batches.entries()) {
    const code = await write(names, i === batches.length - 1);

    if (code !== 0) {
      const written = batches.slice(0, i).flat();
      const unwritten = batches.slice(i).flat();

      logError(
        `Push stopped. Written: ${written.join(', ') || 'none'}. ` +
          `Not written: ${unwritten.join(', ')}.`,
      );
      return code;
    }
  }

  return 0;
}

export const eachName = (secrets: Secrets) =>
  Object.keys(secrets).map((name) => [name]);

export const pick = (secrets: Secrets, names: string[]): Secrets =>
  Object.fromEntries(names.map((name) => [name, secrets[name]]));

// Drops values a platform can't take intact, naming each one.
export function keepWritable(
  secrets: Secrets,
  isWritable: (value: string) => boolean,
  reason: string,
): Secrets {
  const names = Object.keys(secrets);
  const kept = names.filter((name) => isWritable(secrets[name]));
  const skipped = names.filter((name) => !isWritable(secrets[name]));

  if (skipped.length)
    logWarning(`Skipping ${skipped.join(', ')}: ${reason}.`);

  if (!kept.length) throw new PushError('Nothing left to push.');

  return pick(secrets, kept);
}

export const rejectTo = (to: string | undefined, hint: string) => {
  if (to !== undefined) throw new PushError(hint);
};

// `--to ''` only means something to wrangler
export const environmentTarget = (opts: {
  to?: string;
  environment: string;
}) => {
  if (opts.to === '') throw new PushError('--to needs a value.');

  return opts.to ?? opts.environment;
};
