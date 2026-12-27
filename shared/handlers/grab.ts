import {
  BaseMessage,
  ConfirmIntegrityMessage,
  DropMessage,
  HandshakeMessage,
  VerifyMessage,
} from '../types/messages';
import {
  AckHandshakeEvent,
  GrabHandlerInputs,
  InitGrabEvent,
} from '../types/grab';
import {
  GrabEventType,
  GrabMessageOrderMap,
  MessageType,
} from '../lib/constants';
import {
  decryptRaw,
  encapsulateKey,
  hashCipherText,
} from '../lib/crypto/operations';
import {
  OUTDATED_STATUS,
  outdatedMessage,
  PROTOCOL_VERSION,
} from '../config/protocol';
import { DropDetails } from '../types/common';
import { IceServerCredentials } from '../types/peer';
import { withMessageLock } from '../lib/messages';
import { createClient } from '../client';

export const createGrabHandlers = <
  FileType extends string | File = string,
>({
  ctx,
  sendEvent,
  logger,
  file,
  initPeer,
  cleanupSession,
  apiUri = '',
  apiHeaders,
  onRetryExceeded,
  onOutdated,
}: GrabHandlerInputs<FileType>) => {
  const client = createClient(apiUri, { headers: apiHeaders });
  const timers = new Map<MessageType, NodeJS.Timeout>();

  const clearTimer = (msgType: MessageType) => {
    const timerId = timers.get(msgType);

    if (timerId) {
      clearTimeout(timerId);
      timers.delete(msgType);
    }
  };

  const sendMessage = async (
    msg: BaseMessage,
    retryCount: number = 0,
  ) => {
    if (!ctx.connection) return;

    const expectedType = GrabMessageOrderMap.get(msg.type)!;

    clearTimer(expectedType);

    if (retryCount >= 3) {
      logger.error(`Attempt limit exceeded for type: ${msg.type}`);
      onRetryExceeded && onRetryExceeded(msg.type);
      return;
    }

    ctx.connection.send(msg);

    const timer = setTimeout(
      () => sendMessage(msg, retryCount + 1),
      1000,
    );
    timers.set(expectedType, timer);
  };

  const sendCipherText = (cipherText: string) => {
    const message: HandshakeMessage = {
      type: MessageType.Handshake,
      version: PROTOCOL_VERSION,
      input: cipherText,
    };

    sendMessage(message);
  };

  const onMessage = async (msg: BaseMessage) => {
    clearTimer(msg.type);

    if (msg.type === MessageType.Handshake) {
      const { input, version } = msg as HandshakeMessage;

      logger.info('Handshake request received...');

      const fail = (reason: string) => {
        logger.error(reason);
        sendEvent({ type: GrabEventType.Failure });
        cleanupSession(ctx);
      };

      if (version !== PROTOCOL_VERSION)
        return fail(
          'Dropper is on an older deadrop. Both sides need to update.',
        );

      let encapsulated: Awaited<ReturnType<typeof encapsulateKey>>;

      try {
        encapsulated = await encapsulateKey(input, {
          dropId: ctx.id!,
          linkSecret: ctx.linkSecret!,
        });
      } catch {
        // a wrong-size public key is a downgrade or a broken peer
        return fail('Dropper sent an invalid key exchange.');
      }

      const { cipherText, key: grabKey } = encapsulated;

      logger.info('Grab key derived successfully...');

      ctx.grabKey = grabKey;

      const event: AckHandshakeEvent = {
        type: GrabEventType.Handshake,
        grabKey,
      };

      sendEvent(event);

      logger.info('Acknowledging handshake, sending ciphertext...');

      sendCipherText(cipherText);
    } else if (msg.type === MessageType.Payload) {
      const { payload, mode, meta } = msg as DropMessage;

      logger.info('Drop payload received, decrypting...');

      const { grabKey, nonce } = ctx;

      let decryptedMessage: string | FileType;

      try {
        decryptedMessage =
          mode === 'raw'
            ? await decryptRaw(grabKey!, nonce!, payload)
            : await file.decrypt(grabKey!, nonce!, payload, meta!);
      } catch {
        // a wrong link secret or a swapped key both land here
        logger.error(
          'Could not decrypt the drop. Check the link, or the connection was tampered with.',
        );
        sendEvent({ type: GrabEventType.Failure });
        cleanupSession(ctx);
        return;
      }

      ctx.mode = mode;
      ctx.message = decryptedMessage;

      logger.info('Payload decrypted successfully...');

      const event = {
        type: GrabEventType.Grab,
      };

      sendEvent(event);

      logger.info('Generating payload integrity hash...');

      const integrity = await hashCipherText(payload);

      logger.info('Integrity hash computed, verifying...');

      const verificationMessage: VerifyMessage = {
        type: MessageType.Verify,
        integrity,
      };

      ctx.connection!.send(verificationMessage);

      logger.info('Verification request sent...');

      sendEvent({ type: GrabEventType.Verify });
    } else if (msg.type === MessageType.ConfirmVerification) {
      const { verified } = msg as ConfirmIntegrityMessage;

      if (verified)
        logger.info(`Message validated!\n\nSecret: ${ctx.message}`);
      else logger.error('Validation failed!');

      sendEvent({
        type: verified
          ? GrabEventType.Confirm
          : GrabEventType.Failure,
      });

      cleanupSession(ctx);
    } else {
      console.error(`Invalid message received: ${msg.type}`);
    }
  };

  const init = async () => {
    if (!ctx.linkSecret)
      throw new Error(
        'This grab link is missing its key. Use the full link from the dropper.',
      );

    logger.info('Fetching drop details...');

    // the drop lookup carries the TURN credentials, so it has to land
    // before the peer can be built
    let turnCreds: IceServerCredentials;

    try {
      const resp = await client.drop.$get({ query: { id: ctx.id! } });

      if (resp.status === OUTDATED_STATUS) {
        const message = await outdatedMessage(resp);
        logger.error(message);
        onOutdated?.(message);

        return cleanupSession(ctx);
      }

      if (resp.status === 404) {
        logger.error(
          `Drop instance ${ctx.id} not found, closing connection...`,
        );

        throw new Error('Invalid drop ID provided');
      }

      if (!resp.ok)
        throw new Error(
          `Failed to fetch drop ${ctx.id}: ${resp.status}`,
        );

      const details = (await resp.json()) as DropDetails;

      logger.info(`Drop ${ctx.id} found!`);

      ctx.dropperId = details.peerId;
      ctx.nonce = details.nonce;
      turnCreds = details.turnCreds;
    } catch (err) {
      logger.error(`Something went wrong finding drop ${ctx.id}...`);

      console.error(err);

      return cleanupSession(ctx);
    }

    ctx.peer = await initPeer(turnCreds);

    // TODO add custom messages per error type
    ctx.peer!.on('error', (err) => {
      if (err.type === 'peer-unavailable')
        logger.error('Peer not found! Ending session!');
      else console.error(err);
    });

    logger.info('Peer successfully connected!');

    const event: InitGrabEvent = {
      type: GrabEventType.Init,
      id: ctx.id!,
      dropperId: ctx.dropperId,
      peer: ctx.peer!,
      nonce: ctx.nonce,
    };

    sendEvent(event);

    ctx.connection = ctx.peer!.connect(ctx.dropperId);

    // TODO add custom messages per error type
    ctx.connection!.on('error', console.error);

    ctx.connection!.on('open', () => {
      const handlerWithLock = withMessageLock(onMessage, logger.info);
      ctx.connection!.on('data', (data) =>
        handlerWithLock(data as BaseMessage),
      );

      logger.info('Drop connection successful...');

      sendEvent({ type: GrabEventType.Connect });
    });
  };

  return { init };
};
