import { SECRET_VALUE_DELIMITER } from './constants';
import { getSubtle } from './crypto';
import { importKeyFromBase64 } from './crypto/operations';
import {
  base64FromBuffer,
  bufferFromBase64,
  decode,
  encode,
} from './data';
import { bufferFromString, generateIV, getIVBuffer } from './util';

// the row a value belongs to; bound as AAD so a ciphertext copied onto
// another secret or environment fails to decrypt instead of loading
export type SecretContext = { name: string; environment: string };

const SECRET_VERSION = 'v2';

const aad = ({ name, environment }: SecretContext) =>
  encode(JSON.stringify(['deadrop/secret', environment, name]));

// IV/ciphertext are raw binary strings; base64-encode before joining
// so the delimiter and storage layer never see embedded NUL/control bytes.
const toBase64 = (binaryString: string) =>
  base64FromBuffer(bufferFromString(binaryString).buffer);

const fromBase64 = (base64: string) =>
  String.fromCharCode(...new Uint8Array(bufferFromBase64(base64)));

// pre-v2 values are `<iv> | <data>` with nothing bound
export const isLegacySecret = (wrapped: string) =>
  wrapped.split(SECRET_VALUE_DELIMITER).length === 2;

export async function wrapSecret(
  key: string,
  value: string,
  context: SecretContext,
) {
  const iv = generateIV();

  const encrypted = await getSubtle().encrypt(
    {
      name: 'AES-GCM',
      iv: getIVBuffer(iv),
      additionalData: aad(context),
    },
    await importKeyFromBase64(key, ['encrypt']),
    encode(value),
  );

  return [
    SECRET_VERSION,
    toBase64(iv),
    base64FromBuffer(encrypted),
  ].join(SECRET_VALUE_DELIMITER);
}

export async function unwrapSecret(
  key: string,
  wrapped: string,
  context: SecretContext,
) {
  const legacy = isLegacySecret(wrapped);
  const [iv, data] = wrapped.split(SECRET_VALUE_DELIMITER).slice(-2);

  const decrypted = await getSubtle().decrypt(
    {
      name: 'AES-GCM',
      iv: getIVBuffer(fromBase64(iv)),
      ...(legacy ? {} : { additionalData: aad(context) }),
    },
    await importKeyFromBase64(key, ['decrypt']),
    bufferFromBase64(data),
  );

  return decode(decrypted);
}

// re-wraps a legacy value bound to its row; null when already current
export async function upgradeSecret(
  key: string,
  wrapped: string,
  context: SecretContext,
) {
  if (!isLegacySecret(wrapped)) return null;

  return wrapSecret(
    key,
    await unwrapSecret(key, wrapped, context),
    context,
  );
}
