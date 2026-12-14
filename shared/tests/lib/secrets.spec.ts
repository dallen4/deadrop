import { createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import { mkdtempSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import { SECRET_VALUE_DELIMITER } from 'lib/constants';
import {
  encryptRaw,
  importKeyFromBase64,
} from 'lib/crypto/operations';
import { base64FromBuffer } from 'lib/data';
import {
  isLegacySecret,
  unwrapSecret,
  upgradeSecret,
  wrapSecret,
} from 'lib/secrets';
import { bufferFromString, generateIV } from 'lib/util';
import { initEnvKey } from 'lib/vault';
import { ensureSecretsSchema } from '../../db/init';
import { secretsTable } from '../../db/schema';
import { createDbSecretStore } from '../../db/secrets';
import {
  createVaultSecrets,
  SecretStore,
  StoredSecret,
} from 'lib/vault-secrets';

const row = { name: 'DB_PASSWORD', environment: 'production' };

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

describe('secret wrapping for vaults', () => {
  it("wraps as 'v2 | <iv> | <data>'", async () => {
    const key = await initEnvKey();
    const wrapped = await wrapSecret(key, 'value', row);

    const [version, iv, data] = wrapped.split(SECRET_VALUE_DELIMITER);

    expect(version).toBe('v2');
    expect(iv.length && data.length).toBeTruthy();
    expect(isLegacySecret(wrapped)).toBe(false);
  });

  it('round-trips with the key and its row', async () => {
    const key = await initEnvKey();
    const wrapped = await wrapSecret(key, 'superSecretValue', row);

    await expect(unwrapSecret(key, wrapped, row)).resolves.toBe(
      'superSecretValue',
    );
  });

  it.each([
    ['another secret', { ...row, name: 'API_KEY' }],
    ['another environment', { ...row, environment: 'development' }],
  ])('refuses a value moved onto %s', async (_, other) => {
    const key = await initEnvKey();
    const wrapped = await wrapSecret(key, 'value', row);

    await expect(unwrapSecret(key, wrapped, other)).rejects.toThrow();
  });

  it('still reads legacy values and upgrades them in place', async () => {
    const key = await initEnvKey();
    const legacy = await wrapLegacy(key, 'old value');

    expect(isLegacySecret(legacy)).toBe(true);
    await expect(unwrapSecret(key, legacy, row)).resolves.toBe(
      'old value',
    );

    const upgraded = await upgradeSecret(key, legacy, row);

    expect(isLegacySecret(upgraded!)).toBe(false);
    await expect(unwrapSecret(key, upgraded!, row)).resolves.toBe(
      'old value',
    );
    await expect(
      upgradeSecret(key, upgraded!, row),
    ).resolves.toBeNull();
  });
});

// reference driver; every real one must behave the same
const memoryStore = (): SecretStore => {
  const rows = new Map<string, StoredSecret>();
  const id = (name: string, environment: string) =>
    `${environment}\0${name}`;

  return {
    list: async (environment) =>
      [...rows.values()].filter(
        (r) => !environment || r.environment === environment,
      ),
    get: async (name, environment) =>
      rows.get(id(name, environment))?.value ?? null,
    insert: async (secrets) => {
      for (const s of secrets) rows.set(id(s.name, s.environment), s);
    },
    update: async (s) => {
      if (rows.has(id(s.name, s.environment)))
        rows.set(id(s.name, s.environment), s);
    },
    rename: async (oldName, s) => {
      rows.delete(id(oldName, s.environment));
      rows.set(id(s.name, s.environment), s);
    },
    remove: async (name, environment) => {
      for (const [k, r] of rows)
        if (
          r.name === name &&
          (!environment || r.environment === environment)
        )
          rows.delete(k);
    },
    sync: async () => {},
  };
};

const libsqlStore = async (): Promise<SecretStore> => {
  const client = createClient({
    url: `file:${join(mkdtempSync(join(tmpdir(), 'deadrop-secrets-')), 'vault.db')}`,
  });
  await ensureSecretsSchema(client);

  return createDbSecretStore(
    { location: 'unused', environments: {} },
    drizzle(client, { schema: { secrets: secretsTable } }),
  );
};

describe.each([
  ['memory', async () => memoryStore()],
  ['libsql', libsqlStore],
])('vault secrets over the %s store', (_, makeStore) => {
  const open = async () => {
    const store = await makeStore();
    const vault = {
      location: 'unused',
      environments: {
        production: await initEnvKey(),
      } as Record<string, string>,
    };

    return { store, vault, key: vault.environments.production };
  };

  it('binds legacy rows to their name on first use', async () => {
    const { store, vault, key } = await open();

    await store.insert([
      { ...row, value: await wrapLegacy(key, 'hunter2') },
      {
        name: 'API_KEY',
        environment: 'production',
        value: await wrapLegacy(key, 'abc'),
      },
    ]);

    const secrets = createVaultSecrets(vault, store);

    await expect(secrets.listSecretNames()).resolves.toHaveLength(2);
    for (const name of ['DB_PASSWORD', 'API_KEY'])
      expect(
        isLegacySecret((await store.get(name, 'production'))!),
      ).toBe(false);

    await expect(
      secrets.getAllSecrets('production'),
    ).resolves.toEqual({
      DB_PASSWORD: 'hunter2',
      API_KEY: 'abc',
    });
  });

  it('re-wraps on rename so the value follows the new name', async () => {
    const { store, vault } = await open();
    const secrets = createVaultSecrets(vault, store);

    await secrets.addSecrets([{ ...row, value: 'hunter2' }]);
    await secrets.renameSecret(
      'DB_PASSWORD',
      'PG_PASSWORD',
      'production',
    );

    await expect(
      secrets.getSecret('PG_PASSWORD', 'production'),
    ).resolves.toBe('hunter2');
    await expect(
      store.get('DB_PASSWORD', 'production'),
    ).resolves.toBeNull();
  });

  it("copies across environments under each one's key", async () => {
    const { store, vault } = await open();
    vault.environments = {
      ...vault.environments,
      development: await initEnvKey(),
    };
    const secrets = createVaultSecrets(vault, store);

    await secrets.addSecrets([{ ...row, value: 'hunter2' }]);
    await secrets.copySecret(
      'DB_PASSWORD',
      'production',
      'development',
    );
    await secrets.updateSecret({ ...row, value: 'rotated' });
    await secrets.copySecret(
      'DB_PASSWORD',
      'production',
      'development',
    );

    await expect(
      secrets.getSecret('DB_PASSWORD', 'development'),
    ).resolves.toBe('rotated');
  });

  it('fails a value swapped between rows', async () => {
    const { store, vault } = await open();
    const secrets = createVaultSecrets(vault, store);

    await secrets.addSecrets([
      { ...row, value: 'hunter2' },
      { name: 'API_KEY', environment: 'production', value: 'abc' },
    ]);

    await store.update({
      name: 'API_KEY',
      environment: 'production',
      value: (await store.get('DB_PASSWORD', 'production'))!,
    });

    await expect(
      secrets.getSecret('API_KEY', 'production'),
    ).rejects.toThrow();
  });
});
