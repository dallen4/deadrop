import * as github from './github';
import * as pages from './pages';
import {
  type Platform,
  type PlatformModule,
  PLATFORMS,
  PushError,
  type PushOptions,
} from './types';
import * as vercel from './vercel';
import * as wrangler from './wrangler';

export const PLATFORM_MODULES: Record<Platform, PlatformModule> = {
  wrangler,
  vercel,
  github,
  pages,
};

const PLATFORM_OPTIONS: [
  option: keyof PushOptions,
  flag: string,
  platforms: Platform[],
][] = [
  ['name', '--name', ['wrangler']],
  ['wranglerConfig', '--wrangler-config', ['wrangler']],
  ['gitBranch', '--git-branch', ['vercel']],
  ['repo', '--repo', ['github']],
  ['project', '--project', ['pages']],
];

// commander already rejects two platform flags at once
export function selectPlatform(options: PushOptions): Platform {
  const platform = PLATFORMS.find((name) => options[name]);

  if (!platform)
    throw new PushError(
      `Pick a platform: ${PLATFORMS.map((p) => `--${p}`).join(', ')}.`,
    );

  for (const [option, flag, platforms] of PLATFORM_OPTIONS) {
    if (
      options[option] !== undefined &&
      !platforms.includes(platform)
    )
      throw new PushError(
        `${flag} only applies to ${platforms
          .map((p) => `--${p}`)
          .join(' or ')}`,
      );
  }

  return platform;
}
