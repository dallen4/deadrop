import { createClient } from '@libsql/client';
import { execa } from 'execa';
import { mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import { stringify } from 'yaml';
import { ensureSecretsSchema } from '@shared/db/init';
import { SECRET_VALUE_DELIMITER } from '@shared/lib/constants';
import {
  encryptRaw,
  importKeyFromBase64,
} from '@shared/lib/crypto/operations';
import { base64FromBuffer } from '@shared/lib/data';
import { isLegacySecret } from '@shared/lib/secrets';
import { bufferFromString, generateIV } from '@shared/lib/util';
import { initEnvKey } from '@shared/lib/vault';
import { cliEntry } from './config';

const toBase64 = (binary: string) =>
  base64FromBuffer(bufferFromString(binary).buffer);

// how values were written before names were bound
const wrapLegacy = async (key: string, value: string) => {
  const iv = generateIV();
  const data = await encryptRaw(
    await importKeyFromBase64(key, ['encrypt']),
    iv,
    value,
  );

  return [toBase64(iv), toBase64(data)].join(SECRET_VALUE_DELIMITER);
};

// a local vault in its own dir; HOME too, so the global config is never read
const openVault = async (legacy: Record<string, string>) => {
  const dir = mkdtempSync(join(tmpdir(), 'deadrop-vault-e2e-'));
  const location = join(dir, 'vault.db');
  const key = await initEnvKey();

  const client = createClient({ url: `file:${location}` });
  await ensureSecretsSchema(client);

  for (const [name, value] of Object.entries(legacy))
    await client.execute({
      sql: 'INSERT INTO secrets (name, environment, value) VALUES (?, ?, ?)',
      args: [name, 'production', await wrapLegacy(key, value)],
    });

  writeFileSync(
    join(dir, '.deadroprc'),
    stringify({
      active_vault: { name: 'e2e', environment: 'production' },
      vaults: {
        e2e: { location, environments: { production: key } },
      },
    }),
  );

  const rows = async () =>
    Object.fromEntries(
      (
        await client.execute(
          "SELECT name, value FROM secrets WHERE environment = 'production'",
        )
      ).rows.map((r) => [r.name as string, r.value as string]),
    );

  const cli = (...args: string[]) =>
    execa(process.execPath, [cliEntry, ...args], {
      cwd: dir,
      env: { HOME: dir, XDG_DATA_HOME: dir },
      reject: false,
    });

  // what a command run under inject actually sees
  const inject = async (...args: string[]) => {
    const run = await cli(
      'inject',
      ...args,
      '--',
      process.execPath,
      '-e',
      'process.stdout.write("ENV=" + JSON.stringify(process.env))',
    );
    const [, env] = run.stdout.match(/ENV=(\{.*\})/) ?? [];

    return { ...run, env: env ? JSON.parse(env) : null };
  };

  return { client, rows, cli, inject };
};

describe('vault secrets through the built CLI', () => {
  it('reads a legacy vault and binds every row to its name', async () => {
    const vault = await openVault({
      DB_PASSWORD: 'hunter2',
      API_KEY: 'abc',
    });

    for (const value of Object.values(await vault.rows()))
      expect(isLegacySecret(value)).toBe(true);

    const run = await vault.inject('--prefix', 'APP_');

    expect(run.exitCode).toBe(0);
    expect(run.env).toMatchObject({
      APP_DB_PASSWORD: 'hunter2',
      APP_API_KEY: 'abc',
    });
    expect(run.env).not.toHaveProperty('DB_PASSWORD');

    for (const value of Object.values(await vault.rows()))
      expect(isLegacySecret(value)).toBe(false);

    // still reads once upgraded
    await expect(vault.inject()).resolves.toMatchObject({
      exitCode: 0,
      env: { DB_PASSWORD: 'hunter2', API_KEY: 'abc' },
    });
  });

  it('adds new secrets bound to their name', async () => {
    const vault = await openVault({});

    const add = await vault.cli('secret', 'add', 'TOKEN', 's3cret');
    expect(add.exitCode).toBe(0);

    const { TOKEN } = await vault.rows();
    expect(TOKEN.startsWith(`v2${SECRET_VALUE_DELIMITER}`)).toBe(
      true,
    );

    await expect(vault.inject()).resolves.toMatchObject({
      exitCode: 0,
      env: { TOKEN: 's3cret' },
    });
  });

  it('refuses a value moved onto another secret', async () => {
    const vault = await openVault({
      DB_PASSWORD: 'hunter2',
      API_KEY: 'abc',
    });
    await vault.inject();

    // someone with write access copies one ciphertext over another row
    const { DB_PASSWORD } = await vault.rows();
    await vault.client.execute({
      sql: "UPDATE secrets SET value = ? WHERE name = 'API_KEY'",
      args: [DB_PASSWORD],
    });

    const run = await vault.inject();

    expect(run.exitCode).not.toBe(0);
    expect(run.env).toBeNull();
    expect(run.stdout + run.stderr).not.toContain('hunter2');
  });
});
