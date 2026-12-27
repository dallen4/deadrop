import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { createGrabHandlers } from 'handlers/grab';
import { initGrabContext } from 'lib/machines/grab';
import {
  exportPublicKey,
  generateKemKeyPair,
} from 'lib/crypto/operations';
import { OUTDATED_MESSAGE, PROTOCOL_VERSION } from 'config/protocol';
import { base64FromBytes, bufferFromBase64 } from 'lib/data';
import { generateIV } from 'lib/util';
import { GrabEventType, MessageType } from 'lib/constants';
import type { HandshakeMessage } from 'types/messages';
import type { DataConnection } from 'peerjs';
import type Peer from 'peerjs';

const setup = async () => {
  let emitData: (data: unknown) => Promise<void> = async () => {};

  const connection = {
    send: vi.fn(),
    close: vi.fn(),
    on: vi.fn((event: string, cb: (data?: unknown) => unknown) => {
      if (event === 'open') cb();
      if (event === 'data')
        emitData = async (data) => {
          await cb(data);
        };
    }),
  } as unknown as DataConnection;

  const peer = {
    on: vi.fn(),
    connect: vi.fn(() => connection),
  } as unknown as Peer;

  const ctx = initGrabContext();
  ctx.id = 'drop-id';
  ctx.linkSecret = 'link-secret';

  const sendEvent = vi.fn();
  const cleanupSession = vi.fn();

  const { init } = createGrabHandlers({
    ctx,
    sendEvent,
    logger: { info: () => {}, error: () => {}, debug: () => {} },
    file: { decrypt: async () => '', hash: async () => '' },
    initPeer: vi.fn(async () => peer),
    cleanupSession,
  });

  await init();

  return {
    connection,
    sendEvent,
    cleanupSession,
    emit: (data: unknown) => emitData(data),
  };
};

describe('createGrabHandlers handshake', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              peerId: 'dropper',
              nonce: generateIV(),
              turnCreds: { username: 'u', credential: 'c' },
            }),
            { headers: { 'Content-Type': 'application/json' } },
          ),
      ),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('answers a current handshake with a full-size hybrid ciphertext', async () => {
    const { connection, emit } = await setup();

    await emit({
      type: MessageType.Handshake,
      version: PROTOCOL_VERSION,
      input: exportPublicKey(generateKemKeyPair()),
    });

    const reply = (connection.send as ReturnType<typeof vi.fn>).mock
      .calls[0][0] as HandshakeMessage;

    expect(reply.version).toBe(PROTOCOL_VERSION);
    expect(
      new Uint8Array(bufferFromBase64(reply.input)),
    ).toHaveLength(1665);
  });

  const pk = new Uint8Array(
    bufferFromBase64(exportPublicKey(generateKemKeyPair())),
  );

  it.each([
    ['a pre-PQ handshake', { input: '{"kty":"EC","crv":"P-384"}' }],
    [
      'a P-384-only key under the current version',
      {
        version: PROTOCOL_VERSION,
        input: base64FromBytes(pk.subarray(1568)),
      },
    ],
    [
      'an ML-KEM-only key under the current version',
      {
        version: PROTOCOL_VERSION,
        input: base64FromBytes(pk.subarray(0, 1568)),
      },
    ],
  ])('fails and cleans up on %s without replying', async (_, msg) => {
    const { connection, sendEvent, cleanupSession, emit } =
      await setup();

    await emit({ type: MessageType.Handshake, ...msg });

    expect(connection.send).not.toHaveBeenCalled();
    expect(sendEvent).toHaveBeenCalledWith({
      type: GrabEventType.Failure,
    });
    expect(cleanupSession).toHaveBeenCalled();
  });
});

describe('createGrabHandlers against an outdated-client floor', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('falls back to the shared message when the body is unreadable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('nope', { status: 426 })),
    );

    const ctx = initGrabContext();
    ctx.id = 'drop-id';
    ctx.linkSecret = 'link-secret';

    const onOutdated = vi.fn();
    const cleanupSession = vi.fn();
    const initPeer = vi.fn();

    const { init } = createGrabHandlers({
      ctx,
      sendEvent: vi.fn(),
      logger: { info: () => {}, error: () => {}, debug: () => {} },
      file: { decrypt: async () => '', hash: async () => '' },
      initPeer,
      cleanupSession,
      onOutdated,
    });

    await init();

    expect(onOutdated).toHaveBeenCalledWith(OUTDATED_MESSAGE);
    expect(cleanupSession).toHaveBeenCalled();
    expect(initPeer).not.toHaveBeenCalled();
  });
});
