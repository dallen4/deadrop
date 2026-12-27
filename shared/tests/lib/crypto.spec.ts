import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  decapsulateKey,
  decryptRaw,
  encapsulateKey,
  encryptRaw,
  exportPublicKey,
  generateKemKeyPair,
  generateKey,
  hashRaw,
} from 'lib/crypto/operations';
import { generateIV } from 'lib/util';
import { BaseCrypto, getCrypto } from 'lib/crypto';

describe('crypto operations', () => {
  it('should get instances of `BaseCrypto`', () => {
    const crypto = getCrypto();

    expectTypeOf(crypto).toMatchTypeOf<BaseCrypto>();
  });

  it('should provide symmetric encryption & decryption', async () => {
    const key = await generateKey();

    const iv = generateIV();

    const rawData = 'hello';

    const encryptedData = await encryptRaw(key, iv, rawData);

    const decryptedData = await decryptRaw(key, iv, encryptedData);

    expect(decryptedData).toStrictEqual(rawData);
  });

  it('should generate same hash for same data', async () => {
    const input = 'superSecretString';

    const hash1 = await hashRaw(input);

    const inputCopy = input.toString();

    const hash2 = await hashRaw(inputCopy);

    expect(hash2).toEqual(hash1);
  });

  const binding = { dropId: 'drop-id', linkSecret: 'link-secret' };

  it('should agree on a shared key via the hybrid KEM', async () => {
    const keyPair = generateKemKeyPair();

    // ML-KEM-1024 (1568) + uncompressed P-384 point (97)
    expect(keyPair.publicKey).toHaveLength(1665);

    const { cipherText, key: senderKey } = await encapsulateKey(
      exportPublicKey(keyPair),
      binding,
    );
    const receiverKey = await decapsulateKey(
      cipherText,
      keyPair,
      binding,
    );

    for (const key of [senderKey, receiverKey]) {
      expect(key).toBeInstanceOf(CryptoKey);
      expect(key.extractable).toBe(false);
      expect(key.usages).toStrictEqual(['encrypt', 'decrypt']);
    }

    const iv = generateIV();
    const encrypted = await encryptRaw(senderKey, iv, 'hello');

    await expect(
      decryptRaw(receiverKey, iv, encrypted),
    ).resolves.toBe('hello');
  });

  it('should not agree with a different key pair', async () => {
    const { cipherText, key: senderKey } = await encapsulateKey(
      exportPublicKey(generateKemKeyPair()),
      binding,
    );
    // ML-KEM rejects implicitly: a wrong key yields a junk secret
    const wrongKey = await decapsulateKey(
      cipherText,
      generateKemKeyPair(),
      binding,
    );

    const iv = generateIV();
    const encrypted = await encryptRaw(senderKey, iv, 'hello');

    await expect(
      decryptRaw(wrongKey, iv, encrypted),
    ).rejects.toThrow();
  });

  it('should not agree when the link secret or drop differs', async () => {
    const keyPair = generateKemKeyPair();
    const { cipherText, key: senderKey } = await encapsulateKey(
      exportPublicKey(keyPair),
      binding,
    );

    const iv = generateIV();
    const encrypted = await encryptRaw(senderKey, iv, 'hello');

    for (const other of [
      { ...binding, linkSecret: 'other-secret' },
      { ...binding, dropId: 'other-drop' },
    ]) {
      const key = await decapsulateKey(cipherText, keyPair, other);

      await expect(decryptRaw(key, iv, encrypted)).rejects.toThrow();
    }
  });
});
