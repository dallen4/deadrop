import { logError, logInfo } from 'lib/log';
import { runWithEnv } from 'lib/process';
import { resolveVaultSecrets, VaultSecretsOptions } from 'lib/vault-secrets';

type InjectOptions = VaultSecretsOptions & {
  override: boolean;
  verbose?: boolean;
};

export async function inject(
  command: string[],
  options: InjectOptions,
) {
  if (!command?.length) {
    logError(
      'No command provided. Usage: deadrop inject -- <command>',
    );
    process.exit(1);
  }

  const { secrets, vaultName, environment, close } =
    await resolveVaultSecrets(options);

  const names = Object.keys(secrets);

  logInfo(
    `Injecting ${names.length} secret(s) from '${vaultName}' (${environment})`,
  );

  if (options.verbose && names.length)
    logInfo(`Variables: ${names.join(', ')}`);

  let exitCode = 0;

  try {
    const [cmd, ...args] = command;

    exitCode = await runWithEnv(cmd, args, secrets, {
      override: options.override,
    });
  } catch (err) {
    logError((err as Error).message);

    exitCode = 127;
  } finally {
    close();
  }

  process.exit(exitCode);
}
