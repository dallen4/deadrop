import type { VaultDBConfig } from '../types/config';
import {
  SecretContext,
  unwrapSecret,
  upgradeSecret,
  wrapSecret,
} from './secrets';

export type StoredSecret = SecretContext & { value: string };

// the only per-platform piece: a dumb store of already-encrypted values.
// drizzle/@libsql backs cli + vscode, the Rust vault_* commands desktop
export interface SecretStore {
  list(environment?: string): Promise<StoredSecret[]>;
  get(name: string, environment: string): Promise<string | null>;
  insert(secrets: StoredSecret[]): Promise<void>;
  update(secret: StoredSecret): Promise<void>;
  // moves a row to a new name with its re-wrapped value
  rename(oldName: string, secret: StoredSecret): Promise<void>;
  remove(name: string, environment?: string): Promise<void>;
  // pushes writes to the cloud copy; no-op where the driver already does
  sync(): Promise<void>;
}

export type SecretInput = SecretContext & { value: string };

export function createVaultSecrets(
  vault: VaultDBConfig,
  store: SecretStore,
) {
  const keyFor = (environment: string) =>
    vault.environments[environment];

  const wrap = ({ name, environment, value }: SecretInput) =>
    wrapSecret(keyFor(environment), value, { name, environment });

  const unwrap = ({ name, environment, value }: StoredSecret) =>
    unwrapSecret(keyFor(environment), value, { name, environment });

  // binds legacy values to their row the first time a vault is used; a
  // read-only token can't write, so those vaults stay as they are
  const migrate = async () => {
    let changed = false;

    for (const secret of await store.list()) {
      const key = keyFor(secret.environment);
      if (!key) continue;

      const upgraded = await upgradeSecret(key, secret.value, secret);
      if (!upgraded) continue;

      await store.update({ ...secret, value: upgraded });
      changed = true;
    }

    if (changed) await store.sync();
  };

  let migration: Promise<void> | null = null;

  const ready = () => (migration ??= migrate().catch(() => {}));

  const read = async (name: string, environment: string) => {
    const value = await store.get(name, environment);
    if (value == null) throw new Error('Secret not found.');

    return unwrap({ name, environment, value });
  };

  return {
    listSecretNames: async (): Promise<SecretContext[]> => {
      await ready();
      return (await store.list()).map(({ name, environment }) => ({
        name,
        environment,
      }));
    },

    getEncryptedSecret: async (name: string, environment: string) => {
      await ready();
      return store.get(name, environment);
    },

    getSecret: async (name: string, environment: string) => {
      await ready();
      return read(name, environment);
    },

    getAllSecrets: async (
      environment: string,
    ): Promise<Record<string, string>> => {
      await ready();
      const secrets = await store.list(environment);
      const values = await Promise.all(secrets.map(unwrap));

      return Object.fromEntries(
        secrets.map(({ name }, i) => [name, values[i]]),
      );
    },

    addSecrets: async (inputs: SecretInput[]) => {
      await ready();
      const added = await Promise.all(
        inputs.map(async (input) => ({
          name: input.name,
          environment: input.environment,
          value: await wrap(input),
        })),
      );

      await store.insert(added);
      await store.sync();
      return added;
    },

    updateSecret: async (input: SecretInput) => {
      await ready();
      await store.update({
        name: input.name,
        environment: input.environment,
        value: await wrap(input),
      });
      await store.sync();
    },

    // the name is bound to the value, so a rename re-wraps it
    renameSecret: async (
      oldName: string,
      newName: string,
      environment: string,
    ) => {
      await ready();
      const value = await read(oldName, environment);

      await store.rename(oldName, {
        name: newName,
        environment,
        value: await wrap({ name: newName, environment, value }),
      });
      await store.sync();
    },

    // each environment has its own key, so a copy unwraps and re-wraps;
    // upserts since (name, environment) is the key
    copySecret: async (name: string, from: string, to: string) => {
      await ready();
      const value = await read(name, from);
      const secret = {
        name,
        environment: to,
        value: await wrap({ name, environment: to, value }),
      };

      if ((await store.get(name, to)) == null)
        await store.insert([secret]);
      else await store.update(secret);
      await store.sync();
    },

    removeSecret: async (name: string, environment?: string) => {
      await store.remove(name, environment);
      await store.sync();
    },
  };
}

export type VaultSecrets = ReturnType<typeof createVaultSecrets>;
