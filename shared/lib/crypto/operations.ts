import { ml_kem1024_p384 } from '@noble/post-quantum/hybrid.js';
import {
  DERIVED_KEY_PARAMS,
  ENCRYPTION_ALGO,
  HASH_ALGO,
  SESSION_KEY_INFO,
} from '../../config/crypto';
import type { KemKeyPair } from '../../types/common';
import { getSubtle } from '.';
import { bufferFromString, getIVBuffer } from '../util';
import {
  base64FromBuffer,
  base64FromBytes,
  bufferFromBase64,
  decode,
  encode,
  encodeJson,
} from '../data';

export const generateKey = () =>
  getSubtle().generateKey(
    { name: ENCRYPTION_ALGO, length: 256 },
    true,
    ['encrypt', 'decrypt'],
  ) as Promise<CryptoKey>;

// Hybrid ML-KEM-1024 + ECDH P-384 (MLKEM1024-P384). Swap for native
// SubtleCrypto.encapsulateKey once runtimes ship it.
export const generateKemKeyPair = (): KemKeyPair =>
  ml_kem1024_p384.keygen();

export const exportPublicKey = ({ publicKey }: KemKeyPair) =>
  base64FromBytes(publicKey);

// binds the session key to the link secret and drop, so a relay that
// swaps KEM keys still can't derive it
export type SessionBinding = { dropId: string; linkSecret: string };

const deriveSessionKey = async (
  sharedSecret: Uint8Array,
  { dropId, linkSecret }: SessionBinding,
  usages: KeyUsage[],
) => {
  const ikm = await getSubtle().importKey(
    'raw',
    sharedSecret as BufferSource,
    'HKDF',
    false,
    ['deriveKey'],
  );

  return getSubtle().deriveKey(
    {
      name: 'HKDF',
      hash: HASH_ALGO,
      salt: encode(linkSecret),
      info: encode(`${SESSION_KEY_INFO}:${dropId}`),
    },
    ikm,
    DERIVED_KEY_PARAMS,
    false,
    usages,
  );
};

export const encapsulateKey = async (
  publicKey: string,
  binding: SessionBinding,
  usages: KeyUsage[] = ['encrypt', 'decrypt'],
) => {
  const { cipherText, sharedSecret } = ml_kem1024_p384.encapsulate(
    new Uint8Array(bufferFromBase64(publicKey)),
  );

  return {
    cipherText: base64FromBytes(cipherText),
    key: await deriveSessionKey(sharedSecret, binding, usages),
  };
};

// async so a malformed ciphertext rejects like encapsulateKey does
export const decapsulateKey = async (
  cipherText: string,
  { secretKey }: KemKeyPair,
  binding: SessionBinding,
  usages: KeyUsage[] = ['encrypt', 'decrypt'],
) =>
  deriveSessionKey(
    ml_kem1024_p384.decapsulate(
      new Uint8Array(bufferFromBase64(cipherText)),
      secretKey,
    ),
    binding,
    usages,
  );

export const importKeyFromBase64 = (
  input: string,
  usages: KeyUsage[],
) =>
  getSubtle().importKey(
    'raw',
    bufferFromBase64(input),
    ENCRYPTION_ALGO,
    true,
    usages,
  );

export const exportKeyToBase64 = (key: CryptoKey) =>
  getSubtle().exportKey('raw', key).then(base64FromBuffer);

export const encrypt = (
  key: CryptoKey,
  iv: string,
  input: BufferSource,
) =>
  getSubtle()
    .encrypt(
      {
        name: ENCRYPTION_ALGO,
        iv: getIVBuffer(iv),
      },
      key,
      input,
    )
    .then((buffer) => String.fromCharCode(...new Uint8Array(buffer)));

export const encryptJson = (
  key: CryptoKey,
  iv: string,
  data: Record<string, any>,
) => encrypt(key, iv, encodeJson(data));

export const encryptRaw = (
  key: CryptoKey,
  iv: string,
  data: string,
) => encrypt(key, iv, encode(data));

export const decrypt = <Result>(
  key: CryptoKey,
  iv: string,
  data: string,
  transform: (value: ArrayBuffer) => Result,
) =>
  getSubtle()
    .decrypt(
      {
        name: ENCRYPTION_ALGO,
        iv: getIVBuffer(iv),
      },
      key,
      bufferFromString(data),
    )
    .then(transform);

export const decryptRaw = (
  key: CryptoKey,
  iv: string,
  data: string,
) => decrypt(key, iv, data, decode);

export const hash = async (buffer: BufferSource) => {
  const digest = await getSubtle().digest!(HASH_ALGO, buffer);

  // ref: https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/digest#examples
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
};

export const hashRaw = (input: string) => hash(encode(input));

// verify hashes ciphertext so the wire never carries a plaintext digest
export const hashCipherText = (data: string) =>
  hash(bufferFromString(data));
