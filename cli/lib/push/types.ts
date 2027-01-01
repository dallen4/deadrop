import type { VaultSecretsOptions } from 'lib/vault-secrets';

// fly, railway, supabase and netlify have modules but stay unregistered
// until each is validated against a live account
export const PLATFORMS = [
  'wrangler',
  'vercel',
  'github',
  'pages',
] as const;

export type Platform = (typeof PLATFORMS)[number];

export type PushOptions = Omit<
  VaultSecretsOptions,
  'prefix' | 'refreshToken' | 'sync'
> &
  Partial<Record<Platform, boolean>> & {
    to?: string;
    yes?: boolean;
    dryRun?: boolean;
    name?: string;
    wranglerConfig?: string;
    gitBranch?: string;
    repo?: string;
    app?: string;
    stage?: boolean;
    service?: string;
    // commander's shape for --no-deploy: true unless the flag is passed
    deploy?: boolean;
    projectRef?: string;
    project?: string;
    site?: string;
  };

// environment is the vault's own, resolved from flags, config or key claims
export type ResolvedPushOptions = PushOptions & {
  environment: string;
};

export type Secrets = Record<string, string>;

export type PushFn = (
  secrets: Secrets,
  opts: ResolvedPushOptions,
) => Promise<number>;

export type PlatformModule = {
  // validates the platform's options and names where the secrets will land
  target: (opts: ResolvedPushOptions) => string;
  push: PushFn;
};

// an expected failure: shown as a message, not a stack trace
export class PushError extends Error {
  constructor(
    message: string,
    readonly exitCode = 1,
  ) {
    super(message);
  }
}
