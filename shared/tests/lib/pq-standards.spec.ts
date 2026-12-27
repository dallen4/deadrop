import { describe, expect, it } from 'vitest';
import { ml_kem1024_p384 } from '@noble/post-quantum/hybrid.js';
import {
  decapsulateKey,
  decryptRaw,
  encapsulateKey,
  encryptRaw,
  exportPublicKey,
  generateKemKeyPair,
} from 'lib/crypto/operations';
import { KEM_ALGO } from 'config/crypto';
import { base64FromBytes, bufferFromBase64 } from 'lib/data';
import { generateIV } from 'lib/util';
import kat from '../fixtures/mlkem1024-p384-vectors.json';

// ML-KEM-1024 ciphertext/public key, then an uncompressed P-384 point
const PQ_LEN = 1568;
const ECDH_LEN = 97;

const hex = (s: string) =>
  Uint8Array.from(s.match(/../g)!, (b) => parseInt(b, 16));
const toHex = (b: Uint8Array) =>
  Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const bytes = (b64: string) => new Uint8Array(bufferFromBase64(b64));

const binding = { dropId: 'drop-id', linkSecret: 'link-secret' };

describe('post-quantum standards', () => {
  describe(`${KEM_ALGO} known-answer vectors (CFRG)`, () => {
    it.each(kat.vectors.map((v, i) => [i, v] as const))(
      'vector %i matches keygen, encapsulate and decapsulate',
      (_, v) => {
        const { publicKey, secretKey } = ml_kem1024_p384.keygen(
          hex(v.seed),
        );

        expect(toHex(publicKey)).toBe(v.encapsulation_key);
        expect(toHex(secretKey)).toBe(v.decapsulation_key);

        const { cipherText, sharedSecret } =
          ml_kem1024_p384.encapsulate(publicKey, hex(v.randomness));

        expect(toHex(cipherText)).toBe(v.ciphertext);
        expect(toHex(sharedSecret)).toBe(v.shared_secret);

        expect(
          toHex(
            ml_kem1024_p384.decapsulate(hex(v.ciphertext), secretKey),
          ),
        ).toBe(v.shared_secret);
      },
    );
  });

  describe('parameters', () => {
    it('pins MLKEM1024-P384 and its sizes on the wire', async () => {
      expect(KEM_ALGO).toBe('MLKEM1024-P384');
      expect(ml_kem1024_p384.lengths).toMatchObject({
        publicKey: PQ_LEN + ECDH_LEN,
        cipherText: PQ_LEN + ECDH_LEN,
      });

      const keyPair = generateKemKeyPair();
      const publicKey = bytes(exportPublicKey(keyPair));
      const { cipherText } = await encapsulateKey(
        exportPublicKey(keyPair),
        binding,
      );

      expect(publicKey).toHaveLength(PQ_LEN + ECDH_LEN);
      expect(bytes(cipherText)).toHaveLength(PQ_LEN + ECDH_LEN);
      // the P-384 half is an uncompressed point
      expect(publicKey[PQ_LEN]).toBe(0x04);
    });

    it('never reuses a key pair or encapsulation', async () => {
      const a = generateKemKeyPair();
      const b = generateKemKeyPair();

      expect(toHex(a.publicKey)).not.toBe(toHex(b.publicKey));

      const pk = exportPublicKey(a);
      const [x, y] = await Promise.all([
        encapsulateKey(pk, binding),
        encapsulateKey(pk, binding),
      ]);

      expect(x.cipherText).not.toBe(y.cipherText);
    });
  });

  describe('hybrid combiner', () => {
    // swap one half of a valid ciphertext for the same half of another
    // valid one; the key must change either way, so security holds as
    // long as either ML-KEM or P-384 does
    it.each([
      ['ML-KEM', 0, PQ_LEN],
      ['P-384', PQ_LEN, PQ_LEN + ECDH_LEN],
    ] as const)(
      'derives a different key when only the %s half differs',
      async (_, start, end) => {
        const keyPair = generateKemKeyPair();
        const pk = exportPublicKey(keyPair);

        const original = await encapsulateKey(pk, binding);
        const other = await encapsulateKey(pk, binding);

        const mixed = bytes(original.cipherText);
        mixed.set(
          bytes(other.cipherText).subarray(start, end),
          start,
        );

        const key = await decapsulateKey(
          base64FromBytes(mixed),
          keyPair,
          binding,
        );

        const iv = generateIV();
        const encrypted = await encryptRaw(original.key, iv, 'hello');

        await expect(
          decryptRaw(key, iv, encrypted),
        ).rejects.toThrow();
      },
    );
  });

  describe('downgrade', () => {
    const keyPair = generateKemKeyPair();
    const pk = bytes(exportPublicKey(keyPair));

    it.each([
      ['a P-384-only public key', pk.subarray(PQ_LEN)],
      ['an ML-KEM-only public key', pk.subarray(0, PQ_LEN)],
      ['an empty public key', new Uint8Array()],
    ])('refuses to encapsulate to %s', async (_, input) => {
      await expect(
        encapsulateKey(base64FromBytes(input), binding),
      ).rejects.toThrow();
    });

    it.each([
      ['a P-384-only ciphertext', ECDH_LEN],
      ['an ML-KEM-only ciphertext', PQ_LEN],
    ])('refuses to decapsulate %s', async (_, len) => {
      await expect(
        decapsulateKey(
          base64FromBytes(new Uint8Array(len)),
          keyPair,
          binding,
        ),
      ).rejects.toThrow();
    });
  });
});
