import { ENV_NAME } from './env-paste';

type Secrets = Record<string, string>;

// names come from vault rows someone else may write (a shared vault), so a
// bad one could add lines to the payload or read as a CLI flag
export function assertEnvNames(names: string[]) {
  const invalid = names.filter((name) => !ENV_NAME.test(name));

  if (invalid.length)
    throw new Error(
      `Refusing to write invalid variable names: ${invalid
        .map((name) => JSON.stringify(name))
        .join(', ')}`,
    );
}

const escape = (value: string) =>
  value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r');

// reads the same quoted or bare in every parser, so it stays bare
const PLAIN = /^[\w./:@+-]+$/;

// dotenv never unescapes `\"` or `\\`, and others expand `$` inside double
// quotes, so literal single quotes win whenever the value allows them
const quote = (value: string) => {
  if (PLAIN.test(value)) return value;

  return /["\\$]/.test(value) && !/['\r\n]/.test(value)
    ? `'${value}'`
    : `"${escape(value)}"`;
};

// whether both dotenv (node) and godotenv read the value back unchanged
export const isPortableDotenvValue = (value: string) =>
  !/["\\$]/.test(value) || !/['\r\n]|\\$/.test(value);

export function toDotenv(secrets: Secrets) {
  assertEnvNames(Object.keys(secrets));

  return Object.entries(secrets)
    .map(([name, value]) => `${name}=${quote(value)}\n`)
    .join('');
}

export function toJson(secrets: Secrets) {
  assertEnvNames(Object.keys(secrets));

  return JSON.stringify(secrets);
}
