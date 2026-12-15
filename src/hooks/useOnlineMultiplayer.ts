import {useCallback, useEffect, useRef, useState} from 'react';
import type {IncomingOnlineChallenge, OnlineRoomSnapshot, RuleVariant} from '../types/game';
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
  onRoomUpdated?: (room: OnlineRoomSnapshot) => void;
  onOpponentLeft?: (message: string) => void;
}) {
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const attemptRef = useRef(0);
  const playerIdRef = useRef(options.playerId);
  const playerNameRef = useRef(options.playerName);
  const callbacksRef = useRef({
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
      onRoomUpdated: options.onRoomUpdated,
      onOpponentLeft: options.onOpponentLeft,
    };
  }, [options.onRoomUpdated, options.onOpponentLeft]);

  const [wsStatus, setWsStatus] = useState<OnlineSocketStatus>('offline');
  const [onlineCount, setOnlineCount] = useState(0);
  const [room, setRoom] = useState<OnlineRoomSnapshot | null>(null);
  const [incomingChallenge, setIncomingChallenge] = useState<IncomingOnlineChallenge | null>(null);
  const [outgoingInvite, setOutgoingInvite] = useState<{targetId: string; targetName: string} | null>(null);
  const [error, setError] = useState<string | null>(null);

  const sendPayload = useCallback((payload: unknown): boolean => {
    if (wsRef.current?.readyState !== WebSocket.OPEN) {
      return false;
    }
    wsRef.current.send(JSON.stringify(payload));
    return true;
  }, []);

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
            setOutgoingInvite({
              targetId: String(msg.targetId || ''),
              targetName: String(msg.targetName || 'Player'),
            });
            break;
          }
          case 'invite:incoming': {
            setError(null);
            setIncomingChallenge({
              fromId: String(msg.fromId || ''),
              fromName: String(msg.fromName || 'Player'),
              variant: msg.variant === 'bolt' ? 'bolt' : 'classic',
            });
            break;
          }
          case 'invite:cancelled': {
            setIncomingChallenge((prev) =>
              prev && prev.fromId === String(msg.fromId || '') ? null : prev
            );
            break;
          }
          case 'invite:declined': {
            setOutgoingInvite(null);
            setError(`${String(msg.byName || 'Player')} (${String(msg.byId || '')}) declined the invite.`);
            break;
          }
          case 'match:state': {
            const nextRoom = msg.room as OnlineRoomSnapshot;
            setError(null);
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
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [options.isOnline, options.playerId]);

  const sendInvite = useCallback(
    (rawTargetId: string, variant: RuleVariant) => {
      const targetId = normalizePlayerId(rawTargetId);
      if (!targetId) {
        setError('Enter a valid Player ID (e.g. XO-4K7M).');
        return false;
      }
      setError(null);
      const sent = sendPayload({type: 'invite:send', targetId, variant});
      if (!sent) {
        setError('Still connecting to match server. Try again in a moment.');
      }
      return sent;
    },
    [sendPayload]
  );

  const cancelInvite = useCallback(() => {
    setOutgoingInvite(null);
    sendPayload({type: 'invite:cancel'});
  }, [sendPayload]);

  const respondToChallenge = useCallback(
    (fromId: string, accept: boolean) => {
      setIncomingChallenge(null);
      sendPayload({type: 'invite:respond', fromId, accept});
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
