import { confirm } from '@inquirer/prompts';
import { assertEnvNames } from '@shared/lib/dotenv';
import { logError, logInfo } from 'lib/log';
import { PLATFORM_MODULES, selectPlatform } from 'lib/push';
import { PushError, type PushOptions } from 'lib/push/types';
import { resolveVaultSecrets } from 'lib/vault-secrets';

async function runPush(options: PushOptions): Promise<number> {
  const platform = selectPlatform(options);
  const { target, push } = PLATFORM_MODULES[platform];

  const canPrompt = process.stdin.isTTY && !options.ci;

  if (!options.yes && !options.dryRun && !canPrompt)
    throw new PushError(
      'Pass --yes to push without a confirmation prompt.',
    );

  const { secrets, vaultName, environment, close } =
    await resolveVaultSecrets(options);

  // decrypted in memory now, so nothing stays open while the platform runs
  close();

  const names = Object.keys(secrets);

  // an unknown environment reads as empty, which would pass for a push
  if (!names.length)
    throw new PushError(
      `No secrets in '${vaultName}' (${environment}).`,
    );

  assertEnvNames(names);

  const resolved = { ...options, environment };

  logInfo(
    `${options.dryRun ? 'Would push' : 'Pushing'} ${names.length} ` +
      `secret(s) from '${vaultName}' (${environment}) to ` +
      `${platform} ${target(resolved)}:\n${names.join('\n')}`,
  );

  if (options.dryRun) return 0;

  if (!options.yes && !(await confirm({ message: 'Continue?' }))) {
    logInfo('Nothing pushed.');
    return 1;
  }

  const code = await push(secrets, resolved);

  if (code === 0) logInfo(`Pushed to ${platform}.`);

  return code;
}

export async function vaultPush(options: PushOptions) {
  let code: number;

  try {
    code = await runPush(options);
  } catch (err) {
    logError((err as Error).message);
    code = err instanceof PushError ? err.exitCode : 1;
  }

  process.exit(code);
}
