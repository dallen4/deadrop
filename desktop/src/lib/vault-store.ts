import { invoke } from '@tauri-apps/api/core';
import { vaultSyncUrl } from '@shared/lib/turso/utils';
import type { VaultDBConfig } from '@shared/types/config';
import type { SecretStore } from '@shared/lib/vault-secrets';

// Thin, dumb passthrough to the Rust vault_* commands
// (desktop/src-tauri/src/vault_store.rs). Every value here is either
// already-encrypted (secret values) or non-sensitive (names/environments) —
// encryption/decryption happens in the webview via shared/lib/secrets.ts,
// never in Rust. Rust only stores/returns opaque strings.

type VaultDbConfigDto = {
  location: string;
  cloud?: { syncUrl: string; authToken?: string };
};

// Rust opens the replica by URL, so the webview derives it here rather
// than Rust duplicating the org constant.
const toDto = (vault: VaultDBConfig): VaultDbConfigDto => ({
  location: vault.location,
  cloud: vault.cloud
    ? {
        syncUrl: vaultSyncUrl(vault.cloud.name),
        authToken: vault.cloud.authToken,
      }
    : undefined,
});

export async function ensureVaultSchema(
  vault: VaultDBConfig,
): Promise<void> {
  await invoke('vault_ensure_schema', { config: toDto(vault) });
}

export async function listSecretNames(
  vault: VaultDBConfig,
): Promise<Array<{ name: string; environment: string }>> {
  return invoke('vault_list_secret_names', { config: toDto(vault) });
}

export async function getEncryptedSecret(
  vault: VaultDBConfig,
  name: string,
  environment: string,
): Promise<string | null> {
  return invoke('vault_get_encrypted_secret', {
    config: toDto(vault),
    name,
    environment,
  });
}

export async function addEncryptedSecret(
  vault: VaultDBConfig,
  name: string,
  environment: string,
  encryptedValue: string,
): Promise<void> {
  await invoke('vault_add_secret', {
    config: toDto(vault),
    name,
    environment,
    encryptedValue,
  });
}

export async function updateEncryptedSecret(
  vault: VaultDBConfig,
  name: string,
  environment: string,
  encryptedValue: string,
): Promise<void> {
  await invoke('vault_update_secret', {
    config: toDto(vault),
    name,
    environment,
    encryptedValue,
  });
}

export async function renameSecret(
  vault: VaultDBConfig,
  oldName: string,
  newName: string,
  environment: string,
  encryptedValue: string,
): Promise<void> {
  await invoke('vault_rename_secret', {
    config: toDto(vault),
    oldName,
    newName,
    environment,
    encryptedValue,
  });
}

export async function deleteSecret(
  vault: VaultDBConfig,
  name: string,
  environment?: string,
): Promise<void> {
  await invoke('vault_delete_secret', {
    config: toDto(vault),
    name,
    environment,
  });
}

// Returns the path the vault now syncs through, which moves when a
// local-only file has to be copied into a fresh replica.
export async function attachCloudVault(
  vault: VaultDBConfig,
): Promise<string> {
  return invoke('vault_attach_cloud', { config: toDto(vault) });
}

// desktop's SecretStore driver; the logic is in shared/lib/vault-secrets
export const createDesktopSecretStore = (
  vault: VaultDBConfig,
): SecretStore => ({
  list: async (environment) => {
    const names = (await listSecretNames(vault)).filter(
      (row) => !environment || row.environment === environment,
    );

    return Promise.all(
      names.map(async (row) => ({
        ...row,
        value:
          (await getEncryptedSecret(
            vault,
            row.name,
            row.environment,
          )) ?? '',
      })),
    );
  },
  get: (name, environment) =>
    getEncryptedSecret(vault, name, environment),
  insert: async (secrets) => {
    for (const { name, environment, value } of secrets)
      await addEncryptedSecret(vault, name, environment, value);
  },
  update: ({ name, environment, value }) =>
    updateEncryptedSecret(vault, name, environment, value),
  rename: (oldName, { name, environment, value }) =>
    renameSecret(vault, oldName, name, environment, value),
  remove: (name, environment) =>
    deleteSecret(vault, name, environment),
  // every Rust write already syncs
  sync: async () => {},
});
