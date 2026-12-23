import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { createDropHandlers } from 'handlers/drop';
import { initDropContext } from 'lib/machines/drop';
import {
  decryptRaw,
  encapsulateKey,
  encryptRaw,
  exportPublicKey,
  hashCipherText,
  hashRaw,
} from 'lib/crypto/operations';
import { PROTOCOL_VERSION } from 'config/protocol';
import { base64FromBytes } from 'lib/data';
import { generateIV } from 'lib/util';
import { MessageType } from 'lib/constants';
import { DropContext, GrabberStatus } from 'types/drop';
import { DropMessage, HandshakeMessage } from 'types/messages';
import type { DataConnection } from 'peerjs';
import type Peer from 'peerjs';

const createFakeConnection = (peerId: string) => {
  let dataListener: ((data: unknown) => void) | undefined;

  const connection = {
    peer: peerId,
    send: vi.fn(),
    close: vi.fn(),
    on: vi.fn((event: string, cb: (data: unknown) => void) => {
      if (event === 'data') dataListener = cb;
    }),
  } as unknown as DataConnection;

  return {
    connection,
    emitData: (data: unknown) => dataListener?.(data),
  };
};

const createFakePeer = () => {
  let connectionListener:
    | ((conn: DataConnection) => void)
    | undefined;

  const peer = {
    id: 'dropper-peer-id',
    destroy: vi.fn(),
    on: vi.fn(
      (event: string, cb: (conn: DataConnection) => void) => {
        if (event === 'connection') connectionListener = cb;
      },
    ),
  } as unknown as Peer;

  return {
    peer,
    connect: (conn: DataConnection) => connectionListener?.(conn),
  };
};

const fetchJson = (body: unknown, status = 200) =>
  Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  );

const sentPayload = (connection: DataConnection) =>
  (
    (connection.send as ReturnType<typeof vi.fn>).mock
      .calls[0][0] as DropMessage
  ).payload;

// simulates a grabber encapsulating against the dropper's public key,
// to confirm both sides land on the same shared key
const grabberHandshake = async (
  ctx: DropContext,
  linkSecret = ctx.linkSecret!,
) => {
  const { cipherText, key: grabKey } = await encapsulateKey(
    exportPublicKey(ctx.keyPair!),
    { dropId: ctx.id!, linkSecret },
  );

  return { cipherText, grabKey };
};

describe('createDropHandlers (multidrop)', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  const TURN_CREDS = {
    username: 'turn-user',
    credential: 'turn-secret',
  };

  beforeEach(() => {
    fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = input.toString();

      if (url.includes('/drop') && !url.includes('id=')) {
        // POST /drop (create) — also matches DELETE since same path
        return fetchJson({
          id: 'mock-drop-id',
          nonce: generateIV(),
          turnCreds: TURN_CREDS,
        });
      }

      return fetchJson({ success: true });
    });

    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const setup = async (maxGrabbers: number | null) => {
    const ctx = initDropContext();
    ctx.maxGrabbers = maxGrabbers;

    const fakePeer = createFakePeer();
    const sendEvent = vi.fn();
    const cleanupSession = vi.fn();
    const initPeer = vi.fn(async () => fakePeer.peer);

    const handlers = createDropHandlers({
      ctx,
      sendEvent,
      logger: { info: () => {}, error: () => {}, debug: () => {} },
      file: {
        encrypt: async () => '',
        hash: async () => '',
      },
      cleanupSession,
      initPeer,
    });

    await handlers.init();
    await handlers.stagePayload('the secret', 'raw');
    await handlers.startSession();

    return {
      ctx,
      handlers,
      fakePeer,
      sendEvent,
      cleanupSession,
      initPeer,
    };
  };

  it('claims the drop record first, then builds the peer with that session\u2019s TURN credentials', async () => {
    const { initPeer } = await setup(1);

    const createCall = fetchMock.mock.calls.find(([input, init]) => {
      const url = input.toString();
      return url.includes('/drop') && init?.method === 'POST';
    })!;

    const { id: peerId } = JSON.parse(createCall[1]!.body as string);

    expect(initPeer).toHaveBeenCalledWith(TURN_CREDS, peerId);
  });

  it('derives a distinct drop key per grabber and encrypts the payload separately for each', async () => {
    const { ctx, fakePeer } = await setup(2);

    const connA = createFakeConnection('grabber-a');
    const connB = createFakeConnection('grabber-b');

    fakePeer.connect(connA.connection);
    fakePeer.connect(connB.connection);

    const grabberA = await grabberHandshake(ctx);
    const grabberB = await grabberHandshake(ctx);

    const handshakeA: HandshakeMessage = {
      type: MessageType.Handshake,
      version: PROTOCOL_VERSION,
      input: grabberA.cipherText,
    };
    const handshakeB: HandshakeMessage = {
      type: MessageType.Handshake,
      version: PROTOCOL_VERSION,
      input: grabberB.cipherText,
    };

    await connA.emitData(handshakeA);
    await connB.emitData(handshakeB);

    const recordA = ctx.grabbers.get('grabber-a')!;
    const recordB = ctx.grabbers.get('grabber-b')!;

    expect(recordA.dropKey).not.toBeNull();
    expect(recordB.dropKey).not.toBeNull();

    // each grabber's connection received its own DropMessage
    expect(connA.connection.send).toHaveBeenCalledTimes(1);
    expect(connB.connection.send).toHaveBeenCalledTimes(1);

    const payloadA = (connA.connection.send as ReturnType<typeof vi.fn>)
      .mock.calls[0][0] as DropMessage;
    const payloadB = (connB.connection.send as ReturnType<typeof vi.fn>)
      .mock.calls[0][0] as DropMessage;

    // same plaintext + same nonce, but distinct per-grabber keys produce
    // distinct ciphertext
    expect(payloadA.payload).not.toEqual(payloadB.payload);

    // each grabber can independently decrypt using its own derived key
    const expectedCipherA = await encryptRaw(
      recordA.dropKey!,
      ctx.nonce!,
      'the secret',
    );
    const expectedCipherB = await encryptRaw(
      recordB.dropKey!,
      ctx.nonce!,
      'the secret',
    );

    expect(payloadA.payload).toEqual(expectedCipherA);
    expect(payloadB.payload).toEqual(expectedCipherB);

    await expect(
      decryptRaw(grabberA.grabKey, ctx.nonce!, payloadA.payload),
    ).resolves.toBe('the secret');
    await expect(
      decryptRaw(grabberB.grabKey, ctx.nonce!, payloadB.payload),
    ).resolves.toBe('the secret');
  });

  it('confirms grabbers independently and only completes/cleans up once cap is reached', async () => {
    const { ctx, fakePeer, cleanupSession } = await setup(2);

    const connA = createFakeConnection('grabber-a');
    const connB = createFakeConnection('grabber-b');

    fakePeer.connect(connA.connection);
    fakePeer.connect(connB.connection);

    const grabberA = await grabberHandshake(ctx);
    const grabberB = await grabberHandshake(ctx);

    await connA.emitData({
      type: MessageType.Handshake,
      version: PROTOCOL_VERSION,
      input: grabberA.cipherText,
    });
    await connB.emitData({
      type: MessageType.Handshake,
      version: PROTOCOL_VERSION,
      input: grabberB.cipherText,
    });

    await connA.emitData({
      type: MessageType.Verify,
      integrity: await hashCipherText(sentPayload(connA.connection)),
    });

    expect(ctx.grabbers.get('grabber-a')?.status).toBe(
      GrabberStatus.Confirmed,
    );
    expect(cleanupSession).not.toHaveBeenCalled();

    await connB.emitData({
      type: MessageType.Verify,
      integrity: await hashCipherText(sentPayload(connB.connection)),
    });

    expect(ctx.grabbers.get('grabber-b')?.status).toBe(
      GrabberStatus.Confirmed,
    );

    // cleanup is deferred via setTimeout
    await new Promise((resolve) => setTimeout(resolve, 1100));

    expect(cleanupSession).toHaveBeenCalledTimes(1);
  });

  it('marks a grabber failed on integrity mismatch without affecting others', async () => {
    const { ctx, fakePeer } = await setup(2);

    const connA = createFakeConnection('grabber-a');

    fakePeer.connect(connA.connection);

    const grabberA = await grabberHandshake(ctx);

    await connA.emitData({
      type: MessageType.Handshake,
      version: PROTOCOL_VERSION,
      input: grabberA.cipherText,
    });

    await connA.emitData({
      type: MessageType.Verify,
      integrity: 'not-the-real-integrity-hash',
    });

    expect(ctx.grabbers.get('grabber-a')?.status).toBe(
      GrabberStatus.Failed,
    );
  });
  it('derives an unusable key without the link secret', async () => {
    const { ctx, fakePeer } = await setup(1);

    const connA = createFakeConnection('grabber-a');

    fakePeer.connect(connA.connection);

    // a relay that swaps in its own KEM keys is in the same spot: it
    // completes the exchange but never learns the link secret
    const intruder = await grabberHandshake(
      ctx,
      'not-the-link-secret',
    );

    await connA.emitData({
      type: MessageType.Handshake,
      version: PROTOCOL_VERSION,
      input: intruder.cipherText,
    });

    await expect(
      decryptRaw(
        intruder.grabKey,
        ctx.nonce!,
        sentPayload(connA.connection),
      ),
    ).rejects.toThrow();
  });

  it('rejects a plaintext hash so the wire never needs one', async () => {
    const { ctx, fakePeer } = await setup(1);

    const connA = createFakeConnection('grabber-a');

    fakePeer.connect(connA.connection);

    const grabberA = await grabberHandshake(ctx);

    await connA.emitData({
      type: MessageType.Handshake,
      version: PROTOCOL_VERSION,
      input: grabberA.cipherText,
    });

    await connA.emitData({
      type: MessageType.Verify,
      integrity: await hashRaw('the secret'),
    });

    expect(ctx.grabbers.get('grabber-a')?.status).toBe(
      GrabberStatus.Failed,
    );
  });

  it('fails a grabber on a pre-PQ handshake without sending the payload', async () => {
    const { ctx, fakePeer } = await setup(2);

    const connA = createFakeConnection('grabber-a');

    fakePeer.connect(connA.connection);

    await connA.emitData({
      type: MessageType.Handshake,
      input: '{"kty":"EC","crv":"P-384"}',
    });

    expect(ctx.grabbers.get('grabber-a')?.status).toBe(
      GrabberStatus.Failed,
    );
    expect(connA.connection.send).not.toHaveBeenCalled();
  });

  it.each([
    ['a P-384-only ciphertext', 97],
    ['an ML-KEM-only ciphertext', 1568],
  ])(
    'fails a grabber that sends %s under the current version',
    async (_, len) => {
      const { ctx, fakePeer } = await setup(2);

      const connA = createFakeConnection('grabber-a');

      fakePeer.connect(connA.connection);

      await connA.emitData({
        type: MessageType.Handshake,
        version: PROTOCOL_VERSION,
        input: base64FromBytes(new Uint8Array(len)),
      });

      expect(ctx.grabbers.get('grabber-a')?.status).toBe(
        GrabberStatus.Failed,
      );
      expect(connA.connection.send).not.toHaveBeenCalled();
    },
  );

  it('refuses connections past maxGrabbers so only one peer gets the payload', async () => {
    const { ctx, fakePeer } = await setup(1);

    const connA = createFakeConnection('grabber-a');
    const connB = createFakeConnection('grabber-b');

    fakePeer.connect(connA.connection);
    fakePeer.connect(connB.connection);

    expect(ctx.grabbers.has('grabber-a')).toBe(true);
    expect(ctx.grabbers.has('grabber-b')).toBe(false);
    expect(connB.connection.close).toHaveBeenCalled();

    const grabberB = await grabberHandshake(ctx);
    await connB.emitData({
      type: MessageType.Handshake,
      version: PROTOCOL_VERSION,
      input: grabberB.cipherText,
    });

    expect(connB.connection.send).not.toHaveBeenCalled();
  });

  it('refuses new connections after stopAccepting', async () => {
    const { ctx, fakePeer, handlers } = await setup(null);

    handlers.stopAccepting();

    const late = createFakeConnection('late-grabber');
    fakePeer.connect(late.connection);

    expect(ctx.grabbers.has('late-grabber')).toBe(false);
    expect(late.connection.close).toHaveBeenCalled();
  });
});

describe('createDropHandlers against an outdated-client floor', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("surfaces the worker's update message and never builds a peer", async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => fetchJson({ message: 'Update deadrop.' }, 426)),
    );

    const error = vi.fn();
    const onOutdated = vi.fn();
    const initPeer = vi.fn();

    const handlers = createDropHandlers({
      ctx: initDropContext(),
      sendEvent: vi.fn(),
      logger: { info: () => {}, error, debug: () => {} },
      file: { encrypt: async () => '', hash: async () => '' },
      cleanupSession: vi.fn(),
      initPeer,
      onOutdated,
    });

    await handlers.init();
    await handlers.stagePayload('the secret', 'raw');
    await handlers.startSession();

    expect(onOutdated).toHaveBeenCalledWith('Update deadrop.');
    expect(error).toHaveBeenCalledWith('Update deadrop.');
    expect(initPeer).not.toHaveBeenCalled();
  });
});
