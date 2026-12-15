import { PROTOCOL_VERSION } from './protocol';

export const HASH_ALGO = 'SHA-256';

export const ENCRYPTION_ALGO = 'AES-GCM';

export const DERIVED_KEY_PARAMS: AesKeyAlgorithm = {
  name: ENCRYPTION_ALGO,
  length: 256,
};

// WebCrypto Modern Algorithms name for the hybrid KEM we run via noble
export const KEM_ALGO = 'MLKEM1024-P384';

export const SESSION_KEY_INFO = `deadrop/handshake/v${PROTOCOL_VERSION}`;
