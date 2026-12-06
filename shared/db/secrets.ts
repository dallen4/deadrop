import { and, eq } from 'drizzle-orm/expressions';
import { VaultDBConfig } from '../types/config';
import { DBClient, syncWithRetry } from './init';
import { secretsTable } from './schema';
import {
  createVaultSecrets,
  SecretStore,
} from '../lib/vault-secrets';

const rowWhere = (name: string, environment: string) =>
  and(
    eq(secretsTable.name, name),
    eq(secretsTable.environment, environment),
  );

// @libsql/client driver for cli + vscode; the logic is in vault-secrets
export const createDbSecretStore = (
  vault: VaultDBConfig,
  db: DBClient,
): SecretStore => ({
  list: (environment) =>
    environment
      ? db
          .select()
          .from(secretsTable)
          .where(eq(secretsTable.environment, environment))
          .all()
      : db.select().from(secretsTable).all(),

  get: async (name, environment) => {
    const [row] = await db
      .select({ value: secretsTable.value })
      .from(secretsTable)
      .where(rowWhere(name, environment));

    return row?.value ?? null;
  },

  insert: async (secrets) => {
    await db.insert(secretsTable).values(secrets);
  },

  update: async ({ name, environment, value }) => {
    await db
      .update(secretsTable)
      .set({ value })
      .where(rowWhere(name, environment));
  },

  rename: async (oldName, { name, environment, value }) => {
    await db
      .update(secretsTable)
      .set({ name, value })
      .where(rowWhere(oldName, environment));
  },

  remove: async (name, environment) => {
    await db
      .delete(secretsTable)
      .where(
        environment
          ? rowWhere(name, environment)
          : eq(secretsTable.name, name),
      );
  },

  sync: async () => {
    if (vault.cloud) await syncWithRetry(db.$client);
  },
});

export const createSecretsHelpers = (
  vault: VaultDBConfig,
  db: DBClient,
) => createVaultSecrets(vault, createDbSecretStore(vault, db));
