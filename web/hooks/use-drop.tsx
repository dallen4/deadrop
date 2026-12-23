import React, { useEffect, useMemo, useRef } from 'react';
import type { DropContext } from '@shared/types/drop';
import { useMachine } from '@xstate/react';
import {
  dropMachine,
  initDropContext,
} from '@shared/lib/machines/drop';
import { DropState } from '@shared/lib/constants';
import { generateGrabUrl } from 'lib/util';
import { encryptFile, hashFile } from 'lib/crypto';
import { showNotification } from '@mantine/notifications';
import { IconX } from '@tabler/icons-react';
import { initPeer } from 'lib/peer';
import { createDropHandlers } from '@shared/handlers/drop';
import { cleanupSession } from 'lib/session';
import { useRouter } from 'next/router';
import { useApiHeaders } from 'hooks/use-api-headers';

export const useDrop = () => {
  const router = useRouter();
  const apiHeaders = useApiHeaders();

  const logsRef = useRef<Array<string>>([]);
  const contextRef = useRef<DropContext>(initDropContext());

  const [{ value: state, context }, send] = useMachine(dropMachine);

  const pushLog = (message: string) => logsRef.current.push(message);

  useEffect(() => {
    const onLeaveAttempt = () => {
      throw 'Cannot navigate away, peer active';
    };

    if (state === DropState.Ready || state === DropState.Accepting) {
      router.events.on('routeChangeStart', onLeaveAttempt);
    } else if (
      [DropState.Completed, DropState.Error].includes(
        state as DropState,
      )
    ) {
      router.events.off('routeChangeStart', onLeaveAttempt);
    }

    return () => {
      router.events.off('routeChangeStart', onLeaveAttempt);
    };
  }, [state]);

  // stays up: the fix is updating, not retrying
  const onOutdated = (message: string) => {
    showNotification({
      message,
      color: 'red',
      icon: <IconX />,
      autoClose: false,
    });
  };

  const onRetryExceeded = () => {
    showNotification({
      message: 'Connection may be unstable, please try again',
      color: 'red',
      icon: <IconX />,
      autoClose: 4500,
    });
  };

  const {
    init: initDrop,
    stagePayload,
    startSession,
    stopAccepting,
  } = useMemo(
    () =>
      createDropHandlers({
        ctx: contextRef.current,
        sendEvent: send,
        logger: {
          info: pushLog,
          error: console.error,
          debug: console.log,
        },
        file: {
          encrypt: encryptFile,
          hash: hashFile,
        },
        cleanupSession,
        apiUri: process.env.NEXT_PUBLIC_DEADROP_API_URL!,
        apiHeaders,
        initPeer,
        onRetryExceeded,
        onOutdated,
      }),
    [],
  );

  const init = async () => {
    try {
      await initDrop();
    } catch (err) {
      console.error(err);
      showNotification({
        message: (err as Error).message,
        color: 'red',
        icon: <IconX />,
        autoClose: 2000,
      });
    }
  };

  // must be called before init() - the requested cap is sent when the
  // drop session is created
  const setMaxGrabbers = (maxGrabbers: number | null) => {
    contextRef.current.maxGrabbers = maxGrabbers;
  };

  const dropLink = () => {
    const { id, linkSecret } = contextRef.current;
    return typeof window !== 'undefined' && id && linkSecret
      ? generateGrabUrl(id, linkSecret)
      : undefined;
  };

  const getLogs = () => logsRef.current;

  return {
    init,
    setPayload: stagePayload,
    dropLink,
    startSession,
    stopAccepting,
    setMaxGrabbers,
    getLogs,
    status: state as DropState,
    grabbers: context.grabbers,
    accepting: context.accepting,
    maxGrabbers: context.maxGrabbers,
  };
};
