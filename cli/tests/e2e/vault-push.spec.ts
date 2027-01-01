import { createClient } from '@libsql/client';
import { parse } from 'dotenv';
import { execa } from 'execa';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { describe, expect, it, onTestFinished } from 'vitest';
import { stringify } from 'yaml';
import { ensureSecretsSchema } from '@shared/db/init';
import { wrapSecret } from '@shared/lib/secrets';
import { initEnvKey } from '@shared/lib/vault';
import { cliEntry } from './config';

const PLATFORM_CLIS = [
  'wrangler',
  'vercel',
  'gh',
  'fly',
  'railway',
  'supabase',
];

const SECRETS = {
  API_KEY: 'hunter2',
  CONFIG: '{"k":"hunter3 # $HOME"}',
  CERT: '-----BEGIN-----\nhunter4\n-----END-----\n',
};

// A real encrypted vault plus recording stand-ins for the platform CLIs,
// which are the only things on PATH.
const setup = async (secrets: Record<string, string> = SECRETS) => {
  const dir = mkdtempSync(join(tmpdir(), 'deadrop-push-e2e-'));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));

  const location = join(dir, 'vault.db');
  const key = await initEnvKey();
  const client = createClient({ url: `file:${location}` });
  await ensureSecretsSchema(client);

  for (const [name, value] of Object.entries(secrets)) {
    const context = { name, environment: 'production' };
    await client.execute({
      sql: 'INSERT INTO secrets (name, environment, value) VALUES (?, ?, ?)',
      args: [name, 'production', await wrapSecret(key, value, context)],
    });
  }
  client.close();

  writeFileSync(
    join(dir, '.deadroprc'),
    stringify({
      active_vault: { name: 'e2e', environment: 'production' },
      vaults: {
        e2e: { location, environments: { production: key } },
      },
    }),
  );

  const bin = join(dir, 'bin');
  mkdirSync(bin);
  const fake = readFileSync(join(__dirname, 'fake-platform.cjs'));
  for (const name of PLATFORM_CLIS) {
    const path = join(bin, name);
    writeFileSync(path, `#!${process.execPath}\n${fake}`);
    chmodSync(path, 0o755);
  }

  const log = join(dir, 'calls.jsonl');

  const start = (args: string[], env: Record<string, string> = {}) =>
    execa(process.execPath, [cliEntry, 'vault', 'push', ...args], {
      cwd: dir,
      extendEnv: false,
      env: {
        HOME: dir,
        XDG_DATA_HOME: dir,
        TMPDIR: tmpdir(),
        PATH: bin,
        FAKE_LOG: log,
        ...env,
      },
      stdin: 'ignore',
      reject: false,
    });

  const calls = (): any[] =>
    existsSync(log)
      ? readFileSync(log, 'utf-8')
          .trim()
          .split('\n')
          .map((line) => JSON.parse(line))
      : [];

  const push = async (args: string[], env?: Record<string, string>) => {
    const { exitCode, stdout, stderr } = await start(args, env);
    const output = stdout + stderr;

    // holds for every run: no value in our output or anyone's argv
    expect(output).not.toContain('hunter');
    for (const { args } of calls())
      if (args) expect(args.join(' ')).not.toContain('hunter');

    return { exitCode, output, calls: calls() };
  };

  return { dir, bin, start, calls, push };
};

describe('vault push through the built CLI', () => {
  it('--wrangler pipes every value intact as JSON', async () => {
    const { push } = await setup();
    const run = await push(['--wrangler', '--name', 'api', '--yes']);

    expect(run.exitCode).toBe(0);
    expect(run.calls).toHaveLength(1);
    expect(run.calls[0].args).toEqual([
      'secret',
      'bulk',
      '--env=production',
      '--name',
      'api',
    ]);
    expect(JSON.parse(run.calls[0].stdin)).toEqual(SECRETS);
  });

  it('--vercel writes one variable per call', async () => {
    const { dir, push } = await setup();
    mkdirSync(join(dir, '.vercel'));
    writeFileSync(join(dir, '.vercel', 'project.json'), '{}');

    const run = await push([
      '--vercel',
      '--to',
      'preview',
      '--git-branch',
      'feat-x',
      '--yes',
    ]);

    expect(run.exitCode).toBe(0);
    expect(
      Object.fromEntries(
        run.calls.map(({ args, stdin }) => [args[2], stdin]),
      ),
    ).toEqual(SECRETS);
    expect(run.calls[0].args.slice(3, 5)).toEqual([
      'preview',
      'feat-x',
    ]);
  });

  it('--github batches what dotenv can carry and sends the rest alone', async () => {
    const { push } = await setup();
    const run = await push(['--github', '--to', 'prod', '--yes']);
    const { CERT, ...batched } = SECRETS;

    expect(run.exitCode).toBe(0);
    expect(run.calls).toHaveLength(2);
    expect(parse(run.calls[0].stdin)).toEqual(batched);
    expect(run.calls[1]).toMatchObject({
      args: ['secret', 'set', 'CERT', '--env', 'prod'],
      stdin: CERT,
    });
  });

  // unregistered until validated, see lib/push/types.ts
  it.skip('--fly skips what flyctl would truncate, and says so', async () => {
    const { push } = await setup();
    const run = await push(['--fly', '--app', 'my-app', '--yes']);

    expect(run.exitCode).toBe(0);
    expect(run.output).toContain('Skipping CONFIG');
    expect(run.calls[0].stdin).toBe(
      `API_KEY="hunter2"\nCERT="""${SECRETS.CERT}"""\n`,
    );
  });

  it.skip('--railway deploys once, after the last variable', async () => {
    const { push } = await setup();
    const run = await push(['--railway', '--service', 'api', '--yes']);

    expect(run.exitCode).toBe(0);
    expect(
      run.calls.map(({ args }) => args.includes('--skip-deploys')),
    ).toEqual([true, true, false]);
  });

  it.each([['--pages', ['--project', 'site'], JSON.parse]])(
    '%s reads a private file that is gone afterwards',
    async (flag, options, read) => {
      const { push } = await setup();
      const run = await push([flag, ...options, '--yes']);

      expect(run.exitCode).toBe(0);
      expect(run.calls).toHaveLength(1);
      expect(run.calls[0].mode).toBe('600');
      expect(read(run.calls[0].file)).toEqual(SECRETS);
      expect(existsSync(dirname(run.calls[0].path))).toBe(false);
    },
  );

  it.each(['SIGINT', 'SIGTERM'] as const)(
    'removes the secret file when %s interrupts a push',
    async (signal) => {
      const { start, calls } = await setup();
      const proc = start(['--pages', '--project', 'site', '--yes'], {
        FAKE_HANG: '1',
      });

      await expect.poll(calls, { timeout: 15_000 }).toHaveLength(1);
      const [{ path }] = calls();
      expect(existsSync(path)).toBe(true);

      proc.kill(signal);
      expect((await proc).exitCode).not.toBe(0);
      expect(existsSync(dirname(path))).toBe(false);
    },
  );

  it.skip('--netlify creates missing variables and patches existing ones', async () => {
    const { push } = await setup({
      EXISTING: 'hunter2',
      NEW: 'hunter3',
    });
    const run = await push(
      ['--netlify', '--site', 'site-1', '--yes'],
      {
        NETLIFY_AUTH_TOKEN: 'tok',
        NODE_OPTIONS: `--require ${join(__dirname, 'fake-netlify.cjs')}`,
      },
    );

    expect(run.exitCode).toBe(0);
    expect(run.calls.filter(({ method }) => method !== 'GET')).toEqual(
      expect.arrayContaining([
        {
          method: 'PATCH',
          url: '/api/v1/accounts/acc/env/EXISTING?site_id=site-1',
          auth: 'Bearer tok',
          body: { context: 'production', value: 'hunter2' },
        },
        {
          method: 'POST',
          url: '/api/v1/accounts/acc/env?site_id=site-1',
          auth: 'Bearer tok',
          body: [
            {
              key: 'NEW',
              values: [{ context: 'production', value: 'hunter3' }],
              is_secret: true,
            },
          ],
        },
      ]),
    );
  });

  it('--only narrows the push and --dry-run never runs the CLI', async () => {
    const { push } = await setup();

    const dry = await push(['--github', '--dry-run']);
    expect(dry).toMatchObject({ exitCode: 0, calls: [] });
    for (const name of Object.keys(SECRETS))
      expect(dry.output).toContain(name);

    const run = await push([
      '--wrangler',
      '--only',
      'API_KEY',
      '--yes',
    ]);
    expect(JSON.parse(run.calls[0].stdin)).toEqual({
      API_KEY: 'hunter2',
    });
  });

  it('stops at the first failure with the platform exit code', async () => {
    const { dir, push } = await setup();
    mkdirSync(join(dir, '.vercel'));
    writeFileSync(join(dir, '.vercel', 'project.json'), '{}');
    const run = await push(['--vercel', '--yes'], {
      FAKE_FAIL_ON: 'CONFIG',
    });

    expect(run.exitCode).toBe(9);
    expect(run.calls.at(-1).args[2]).toBe('CONFIG');
    expect(run.output).toMatch(/Push stopped\. Written: .*Not written: /);
  });

  it.each([
    ['no --yes without a TTY', ['--github'], 1, '--yes'],
    ['no platform', ['--yes'], 1, 'Pick a platform'],
    [
      'two platforms',
      ['--github', '--wrangler', '--yes'],
      1,
      'cannot be used with',
    ],
    [
      'an option for another platform',
      ['--github', '--project', 'x', '--yes'],
      1,
      '--project only applies to --pages',
    ],
    [
      'an unregistered platform',
      ['--fly', '--yes'],
      1,
      "unknown option '--fly'",
    ],
    [
      'an unlinked Vercel project',
      ['--vercel', '--yes'],
      1,
      'vercel link',
    ],
  ])('refuses %s', async (_, args, code, message) => {
    const { push } = await setup();
    const run = await push(args);

    expect(run).toMatchObject({ exitCode: code, calls: [] });
    expect(run.output).toContain(message);
  });

  it('exits 127 when the platform CLI is missing', async () => {
    const { bin, push } = await setup();
    rmSync(join(bin, 'wrangler'));

    const run = await push(['--wrangler', '--yes']);

    expect(run.exitCode).toBe(127);
    expect(run.output).toContain('wrangler not found');
  });
});
