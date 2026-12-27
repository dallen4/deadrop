import { satisfies as isValidVersion } from 'semver';
import { engines } from '../../package.json';
import { generateGrabUrl as baseGenerateGrabUrl } from '@shared/lib/util';

export const generateGrabUrl = (id: string, linkSecret: string) =>
  baseGenerateGrabUrl(process.env.DEADROP_APP_URL!, id, linkSecret);

export const checkNodeVersion = () => {
  // Under a Bun-compiled binary - Node.js is not needed
  if (typeof Bun !== 'undefined') return;

  const neededVersion = engines.node;
  const currVersion = process.versions.node;

  if (!isValidVersion(currVersion, neededVersion)) {
    console.error(
      `You are running Node.js ${currVersion}.\n` +
        `Your current Node.js version is not compatible with this package.\n` +
        `This package requires the native global fetch introduced in v18.0.0.\n` +
        `Please install Node.js ${neededVersion} or a compatible version.`,
    );
    process.exit(1);
  }
};

export const checkBunVersion = () => {
  // running under Node (JS build) — skip
  if (typeof Bun === 'undefined') return;

  const needed = '>=1.0.0';
  const curr = Bun.version;

  if (!isValidVersion(curr, needed)) {
    console.error(`Requires Bun ${needed}, found ${curr}`);
    process.exit(1);
  }
};
