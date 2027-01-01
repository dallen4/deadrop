import { existsSync, readFileSync } from 'fs';
import { logError } from 'lib/log';
import { join } from 'path';
import { eachName, pushInOrder } from './run';
import {
  PushError,
  type PushFn,
  type ResolvedPushOptions,
} from './types';

// fetch rather than the Netlify CLI, which only takes values in argv
const API_URL = 'https://api.netlify.com/api/v1';

// `all` and the dev contexts are left out: secrets stay readable there
const CONTEXTS = [
  'production',
  'deploy-preview',
  'branch-deploy',
  'branch',
];

const deployContext = ({ to, environment }: ResolvedPushOptions) => {
  const context =
    to ?? (environment === 'production' ? 'production' : undefined);

  if (!context || !CONTEXTS.includes(context))
    throw new PushError(
      `--netlify needs --to set to one of: ${CONTEXTS.join(', ')}.`,
    );

  return context;
};

export const target = (opts: ResolvedPushOptions) => {
  const context = deployContext(opts);

  if (context === 'branch' && !opts.gitBranch)
    throw new PushError('--to branch requires --git-branch.');

  if (context !== 'branch' && opts.gitBranch)
    throw new PushError('--git-branch requires --to branch.');

  return [opts.site, context, opts.gitBranch]
    .filter(Boolean)
    .join(' ');
};

const linkedSite = (): string | undefined => {
  const path = join(process.cwd(), '.netlify', 'state.json');
  if (!existsSync(path)) return undefined;

  try {
    return JSON.parse(readFileSync(path, 'utf-8')).siteId;
  } catch {
    return undefined;
  }
};

export const push: PushFn = async (secrets, opts) => {
  const token = process.env.NETLIFY_AUTH_TOKEN;
  if (!token)
    throw new PushError(
      'Set NETLIFY_AUTH_TOKEN. Create one in Netlify under User settings > Applications > Personal access tokens.',
    );

  const site = opts.site ?? linkedSite();
  if (!site)
    throw new PushError('Run `netlify link` or pass --site.');

  const request = (path: string, method = 'GET', body?: unknown) =>
    fetch(`${API_URL}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });

  const siteId = encodeURIComponent(site);
  const found = await request(`/sites/${siteId}`);

  if (found.status === 401)
    throw new PushError('Netlify rejected NETLIFY_AUTH_TOKEN (401).');
  if (!found.ok)
    throw new PushError(
      `Could not find Netlify site '${site}' (${found.status}).`,
    );

  const details = (await found.json()) as {
    id?: string;
    account_id: string;
  };

  const env = `/accounts/${encodeURIComponent(details.account_id)}/env`;
  const query = `?site_id=${encodeURIComponent(details.id ?? site)}`;
  const context = {
    context: deployContext(opts),
    ...(opts.gitBranch ? { context_parameter: opts.gitBranch } : {}),
  };

  const upsert = async (key: string) => {
    const existing = await request(`${env}/${key}${query}`);
    const value = { ...context, value: secrets[key] };

    if (existing.status === 404)
      return request(`${env}${query}`, 'POST', [
        { key, values: [value], is_secret: true },
      ]);

    // PATCH touches this context only, leaving the others alone
    return existing.ok
      ? request(`${env}/${key}${query}`, 'PATCH', value)
      : existing;
  };

  return pushInOrder(eachName(secrets), async ([key]) => {
    try {
      const response = await upsert(key);
      if (response.ok) return 0;

      // status only: the body can echo the value
      logError(`Netlify refused ${key} (${response.status}).`);
    } catch {
      logError(`Could not reach Netlify while writing ${key}.`);
    }

    return 1;
  });
};
