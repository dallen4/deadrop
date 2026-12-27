import type { DataConnection } from 'peerjs';
import type Peer from 'peerjs';
import { DropMessageMeta } from './messages';
import { MessageType } from '../lib/constants';
import { IceServerCredentials } from './peer';

export type KemKeyPair = {
  publicKey: Uint8Array;
  secretKey: Uint8Array;
};

export type BaseContext = {
  id: string | null;
  peer: Peer | null;
  connection: DataConnection | null;
  keyPair: KemKeyPair | null;
  linkSecret: string | null;
  nonce: string | null;
  mode: PayloadMode;
  message: string | File | null;
};

export type DropDetails = {
  peerId: string;
  nonce: string;
  maxGrabbers: number;
  turnCreds: IceServerCredentials;
};

export type InitDropResult = {
  id: string;
  nonce: string;
  turnCreds: IceServerCredentials;
};

export type PayloadInputMode = 'text' | 'json' | 'file';

export type PayloadMode = 'raw' | 'file';

export type DropPayload =
  | {
      mode: 'raw';
      content: string;
    }
  | {
      mode: 'file';
      content: string;
      type: string;
    };

export type EncryptFile<InputType = string> = (
  key: CryptoKey,
  iv: string,
  pathOrInput: InputType,
) => Promise<string>;

export type DecryptFile<Result = string> = (
  key: CryptoKey,
  iv: string,
  pathOrInput: string,
  meta: DropMessageMeta,
) => Promise<Result>;

export type HashFile<InputType = string> = (
  pathOrInput: InputType,
) => Promise<string>;

export type BaseHandlerInputs<Context, Event> = {
  ctx: Context;
  sendEvent: (event: Event) => unknown;
  logger: {
    info: (message: string) => void;
    error: (message: string) => void;
    debug: (message: string) => void;
  };
  initPeer: (
    creds: IceServerCredentials,
    id?: string,
  ) => Promise<Peer>;
  cleanupSession: (ctx: Context) => void;
  apiUri?: string;
  // Extra headers applied to API requests this handler makes (e.g. the CLI
  // e2e test token, which has no cookie jar to ride on, or a Clerk bearer
  // token fetched lazily per-request since the worker lives cross-origin
  // and can't rely on session cookies).
  apiHeaders?:
    | Record<string, string>
    | (() => Record<string, string> | Promise<Record<string, string>>);

  // events
  onRetryExceeded?: (msgType: MessageType) => void;
  // the worker refused this client's protocol version
  onOutdated?: (message: string) => void;
};
