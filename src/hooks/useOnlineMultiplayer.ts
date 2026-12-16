import {useCallback, useEffect, useRef, useState} from 'react';
import type {IncomingOnlineChallenge, OnlineRoomSnapshot, RuleVariant} from '../types/game';
import {
  cleanupStaleMatchRequests,
  createMatchRequestDoc,
  markMatchRequestHandled,
  subscribeIncomingMatchRequests,
} from '../utils/playerDatabase';
import {normalizePlayerId} from '../utils/storageMigration';

export type OnlineSocketStatus = 'offline' | 'connecting' | 'ready';

function getWebSocketUrl(): string {
  const configured = import.meta.env.VITE_WS_URL as string | undefined;
  if (configured) return configured;
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

export function useOnlineMultiplayer(options: {
  playerId: string;
  playerName: string;
  isOnline: boolean;
  onIncomingInviteAlert?: (challenge: IncomingOnlineChallenge) => void;
  onRoomUpdated?: (room: OnlineRoomSnapshot) => void;
  onOpponentLeft?: (message: string) => void;
}) {
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const attemptRef = useRef(0);
  const playerIdRef = useRef(options.playerId);
  const playerNameRef = useRef(options.playerName);
  const outgoingReqRef = useRef<{requestId: string; targetId: string} | null>(null);
  const handledReqIdsRef = useRef<Set<string>>(new Set());
  const alertedKeysRef = useRef<Set<string>>(new Set());

  const callbacksRef = useRef({
    onIncomingInviteAlert: options.onIncomingInviteAlert,
    onRoomUpdated: options.onRoomUpdated,
    onOpponentLeft: options.onOpponentLeft,
  });

  useEffect(() => {
    playerIdRef.current = options.playerId;
    playerNameRef.current = options.playerName;
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'profile:update',
          name: options.playerName,
        })
      );
    }
  }, [options.playerId, options.playerName]);

  useEffect(() => {
    callbacksRef.current = {
      onIncomingInviteAlert: options.onIncomingInviteAlert,
      onRoomUpdated: options.onRoomUpdated,
      onOpponentLeft: options.onOpponentLeft,
    };
  }, [options.onIncomingInviteAlert, options.onRoomUpdated, options.onOpponentLeft]);

  const [wsStatus, setWsStatus] = useState<OnlineSocketStatus>('offline');
  const [onlineCount, setOnlineCount] = useState(0);
  const [room, setRoom] = useState<OnlineRoomSnapshot | null>(null);
  const [incomingChallenge, setIncomingChallenge] = useState<IncomingOnlineChallenge | null>(null);
  const [outgoingInvite, setOutgoingInvite] = useState<{targetId: string; targetName: string} | null>(null);
  const [error, setError] = useState<string | null>(null);

  const incomingChallengeRef = useRef<IncomingOnlineChallenge | null>(null);
  incomingChallengeRef.current = incomingChallenge;

  const notifyIncomingOnce = useCallback((challenge: IncomingOnlineChallenge) => {
    const dedupKey = challenge.requestId || `${challenge.fromId}:${challenge.variant}`;
    if (handledReqIdsRef.current.has(dedupKey)) return;
    setIncomingChallenge(challenge);
    if (!alertedKeysRef.current.has(dedupKey)) {
      alertedKeysRef.current.add(dedupKey);
      callbacksRef.current.onIncomingInviteAlert?.(challenge);
    }
  }, []);

  const sendPayload = useCallback((payload: unknown): boolean => {
    if (wsRef.current?.readyState !== WebSocket.OPEN) {
      return false;
    }
    wsRef.current.send(JSON.stringify(payload));
    return true;
  }, []);

  // Firestore real-time match request listener + automatic stale/expired cleanup
  useEffect(() => {
    if (!options.isOnline || !options.playerId) return;

    void cleanupStaleMatchRequests(options.playerId);

    const unsub = subscribeIncomingMatchRequests(options.playerId, (requests) => {
      const next = requests.find(
        (r) =>
          !handledReqIdsRef.current.has(r.requestId) &&
          r.fromId !== options.playerId &&
          r.expiresAtMs > Date.now()
      );
      if (next) {
        notifyIncomingOnce({
          requestId: next.requestId,
          fromId: next.fromId,
          fromName: next.fromName,
          variant: next.variant,
          expiresAtMs: next.expiresAtMs,
        });
      } else {
        setIncomingChallenge((prev) => (prev?.requestId ? null : prev));
      }
    });

    const expiryInterval = window.setInterval(() => {
      const current = incomingChallengeRef.current;
      if (current && current.expiresAtMs && current.expiresAtMs <= Date.now()) {
        if (current.requestId && options.playerId) {
          handledReqIdsRef.current.add(current.requestId);
          void markMatchRequestHandled(options.playerId, current.requestId, 'expired');
        }
        setIncomingChallenge(null);
      }
    }, 5000);

    return () => {
      unsub();
      window.clearInterval(expiryInterval);
    };
  }, [options.isOnline, options.playerId, notifyIncomingOnce]);

  // WebSocket live transport
  useEffect(() => {
    if (!options.isOnline || !options.playerId) {
      setWsStatus('offline');
      wsRef.current?.close();
      wsRef.current = null;
      return;
    }

    let disposed = false;

    const connect = () => {
      if (disposed || !navigator.onLine) return;
      setWsStatus('connecting');

      const ws = new WebSocket(getWebSocketUrl());
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed) {
          ws.close();
          return;
        }
        attemptRef.current = 0;
        ws.send(
          JSON.stringify({
            type: 'register',
            playerId: playerIdRef.current,
            name: playerNameRef.current,
          })
        );
      };

      ws.onmessage = (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }

        switch (msg.type) {
          case 'registered': {
            setWsStatus('ready');
            if (typeof msg.onlineCount === 'number') {
              setOnlineCount(msg.onlineCount);
            }
            break;
          }
          case 'invite:sent': {
            setError(null);
            const targetId = String(msg.targetId || '');
            const requestId = typeof msg.requestId === 'string' ? msg.requestId : '';
            const variant: RuleVariant = msg.variant === 'bolt' ? 'bolt' : 'classic';
            if (requestId && targetId) {
              outgoingReqRef.current = {requestId, targetId};
              void createMatchRequestDoc({
                requestId,
                fromId: playerIdRef.current,
                fromName: playerNameRef.current,
                toId: targetId,
                variant,
              });
            }
            setOutgoingInvite({
              targetId,
              targetName: String(msg.targetName || 'Player'),
            });
            break;
          }
          case 'invite:incoming': {
            setError(null);
            notifyIncomingOnce({
              requestId: typeof msg.requestId === 'string' ? msg.requestId : undefined,
              fromId: String(msg.fromId || ''),
              fromName: String(msg.fromName || 'Player'),
              variant: msg.variant === 'bolt' ? 'bolt' : 'classic',
              expiresAtMs:
                typeof msg.expiresAtMs === 'number' ? msg.expiresAtMs : Date.now() + 120_000,
            });
            break;
          }
          case 'invite:cancelled': {
            const cancelledId = typeof msg.requestId === 'string' ? msg.requestId : '';
            if (cancelledId) handledReqIdsRef.current.add(cancelledId);
            setIncomingChallenge((prev) =>
              prev && prev.fromId === String(msg.fromId || '') ? null : prev
            );
            break;
          }
          case 'invite:declined': {
            if (outgoingReqRef.current) {
              void markMatchRequestHandled(
                outgoingReqRef.current.targetId,
                outgoingReqRef.current.requestId,
                'declined'
              );
              outgoingReqRef.current = null;
            }
            setOutgoingInvite(null);
            setError(`${String(msg.byName || 'Player')} (${String(msg.byId || '')}) declined the invite.`);
            break;
          }
          case 'match:state': {
            const nextRoom = msg.room as OnlineRoomSnapshot;
            setError(null);
            outgoingReqRef.current = null;
            const currentIn = incomingChallengeRef.current;
            if (currentIn?.requestId && playerIdRef.current) {
              handledReqIdsRef.current.add(currentIn.requestId);
              void markMatchRequestHandled(playerIdRef.current, currentIn.requestId, 'accepted');
            }
            setOutgoingInvite(null);
            setIncomingChallenge(null);
            setRoom(nextRoom);
            callbacksRef.current.onRoomUpdated?.(nextRoom);
            break;
          }
          case 'match:opponent_left': {
            setRoom(null);
            setError(String(msg.message || 'Opponent left the match.'));
            callbacksRef.current.onOpponentLeft?.(String(msg.message || 'Opponent left the match.'));
            break;
          }
          case 'error': {
            if (outgoingReqRef.current) {
              void markMatchRequestHandled(
                outgoingReqRef.current.targetId,
                outgoingReqRef.current.requestId,
                'cancelled'
              );
              outgoingReqRef.current = null;
            }
            setOutgoingInvite(null);
            setError(String(msg.message || 'Connection error.'));
            break;
          }
        }
      };

      ws.onclose = () => {
        if (wsRef.current === ws) {
          wsRef.current = null;
        }
        if (disposed) return;
        setWsStatus('offline');
        const delay = Math.min(8000, 1000 * Math.pow(2, attemptRef.current));
        attemptRef.current += 1;
        reconnectTimerRef.current = window.setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      disposed = true;
      if (outgoingReqRef.current) {
        const pending = outgoingReqRef.current;
        outgoingReqRef.current = null;
        void markMatchRequestHandled(pending.targetId, pending.requestId, 'cancelled');
      }
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [options.isOnline, options.playerId, notifyIncomingOnce]);

  const sendInvite = useCallback(
    (rawTargetId: string, variant: RuleVariant) => {
      const targetId = normalizePlayerId(rawTargetId);
      if (!targetId) {
        setError('Enter a valid Player ID (e.g. XO-4K7M).');
        return false;
      }
      setError(null);
      const requestId = `req_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const sent = sendPayload({type: 'invite:send', targetId, variant, requestId});
      if (!sent) {
        setError('Still connecting to match server. Try again in a moment.');
      }
      return sent;
    },
    [sendPayload]
  );

  const cancelInvite = useCallback(() => {
    setOutgoingInvite(null);
    if (outgoingReqRef.current) {
      const pending = outgoingReqRef.current;
      outgoingReqRef.current = null;
      void markMatchRequestHandled(pending.targetId, pending.requestId, 'cancelled');
    }
    sendPayload({type: 'invite:cancel'});
  }, [sendPayload]);

  const respondToChallenge = useCallback(
    (fromId: string, accept: boolean) => {
      const current = incomingChallengeRef.current;
      if (current?.requestId && playerIdRef.current) {
        handledReqIdsRef.current.add(current.requestId);
        void markMatchRequestHandled(
          playerIdRef.current,
          current.requestId,
          accept ? 'accepted' : 'declined'
        );
      }
      handledReqIdsRef.current.add(`${fromId}:${current?.variant || 'classic'}`);
      setIncomingChallenge(null);
      sendPayload({
        type: 'invite:respond',
        fromId,
        accept,
        requestId: current?.requestId,
        variant: current?.variant || 'classic',
      });
    },
    [sendPayload]
  );

  const sendMove = useCallback(
    (index: number) => {
      if (!room) return;
      sendPayload({type: 'match:move', roomId: room.roomId, index});
    },
    [room, sendPayload]
  );

  const requestRematch = useCallback(() => {
    if (!room) return;
    sendPayload({type: 'match:rematch', roomId: room.roomId});
  }, [room, sendPayload]);

  const changeRoomVariant = useCallback(
    (variant: RuleVariant) => {
      if (!room) return;
      sendPayload({type: 'match:variant', roomId: room.roomId, variant});
    },
    [room, sendPayload]
  );

  const leaveMatch = useCallback(() => {
    if (room) {
      sendPayload({type: 'match:leave', roomId: room.roomId});
      setRoom(null);
    }
  }, [room, sendPayload]);

  const clearError = useCallback(() => setError(null), []);

  return {
    wsStatus,
    onlineCount,
    room,
    incomingChallenge,
    outgoingInvite,
    error,
    sendInvite,
    cancelInvite,
    respondToChallenge,
    sendMove,
    requestRematch,
    changeRoomVariant,
    leaveMatch,
    clearError,
  };
}
