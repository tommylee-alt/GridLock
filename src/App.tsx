import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  Bluetooth,
  Bot,
  Globe,
  Link2,
  RotateCcw,
  Settings,
  UserCheck,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {BluetoothPanel} from './components/BluetoothPanel';
import {GameBoard} from './components/GameBoard';
import {OfflineIndicator} from './components/OfflineIndicator';
import {OnlinePanel} from './components/OnlinePanel';
import {P2PPanel} from './components/P2PPanel';
import {PWAInstallButton} from './components/PWAInstallButton';
import {PWAUpdateBanner} from './components/PWAUpdateBanner';
import {SettingsModal} from './components/SettingsModal';
import {SiteLaunchScreen} from './components/SiteLaunchScreen';
import {useOnlineMultiplayer} from './hooks/useOnlineMultiplayer';
import {useOnlineStatus} from './hooks/useOnlineStatus';
import {usePWAUpdate} from './hooks/usePWAUpdate';
import type {
  AIDifficulty,
  CellValue,
  ConnectionStatus,
  GameMode,
  GamePhase,
  MatchPreferences,
  MoveRecord,
  OnlineRoomSnapshot,
  Player,
  RuleVariant,
  StatsByMode,
  WinInfo,
} from './types/game';
import {
  connectBleSession,
  connectBluetoothSerialSession,
  connectNativeBluetoothDevice,
  startNativeBluetoothHost,
  type BleSession,
  type GamePacket,
} from './utils/bluetoothTransport';
import {
  applyMove,
  checkWinner,
  createEmptyBoard,
  getAIMove,
  getNextToFadeIndex,
  isBoardFull,
} from './utils/gameEngine';
import {playDrawSound, playPlaceSound, playWinSound, triggerHaptic} from './utils/soundFx';
import {createP2PHost, joinP2PHost, type P2PSession} from './utils/webrtcTransport';

import {THEME_PRESETS} from './utils/themePresets';
import {
  DEFAULT_PREFS,
  DEFAULT_STATS,
  loadSafePrefs,
  loadSafeStats,
  PREFS_KEY,
  STATS_KEY,
} from './utils/storageMigration';

const SITE_OPENED_SESSION_KEY = 'gridlock_xo_opened';

function getInitialAppOpened(): boolean {
  if (typeof window === 'undefined') return true;
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as {standalone?: boolean}).standalone === true;
  const isNative = Boolean(
    (window as unknown as {Capacitor?: {isNativePlatform?: () => boolean}}).Capacitor?.isNativePlatform?.()
  );
  if (isStandalone || isNative) return true;
  try {
    return sessionStorage.getItem(SITE_OPENED_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

export default function App() {
  const [prefs, setPrefs] = useState<MatchPreferences>(loadSafePrefs);
  const [stats, setStats] = useState<StatsByMode>(loadSafeStats);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [appOpened, setAppOpened] = useState<boolean>(getInitialAppOpened);
  const [hasPendingInvite, setHasPendingInvite] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return Boolean(params.get('challenge') || params.get('join'));
  });
  const isOnline = useOnlineStatus();
  const pwaUpdate = usePWAUpdate();
  const pendingChallengeRef = useRef<string | null>(null);
  const pendingJoinRef = useRef<string | null>(null);
  const lastOnlineRoundRef = useRef<string>('');
  const lastOnlineMovesRef = useRef<number>(0);

  const [board, setBoard] = useState<CellValue[]>(createEmptyBoard);
  const [history, setHistory] = useState<MoveRecord[]>([]);
  const [starter, setStarter] = useState<Player>('X');
  const [currentTurn, setCurrentTurn] = useState<Player>('X');
  const [winInfo, setWinInfo] = useState<WinInfo | null>(null);
  const [isDraw, setIsDraw] = useState(false);
  const [phase, setPhase] = useState<GamePhase>('PLAYING');
  const [aiThinking, setAiThinking] = useState(false);

  // Bluetooth state
  const bleSessionRef = useRef<BleSession | null>(null);
  const nativeHostCancelRef = useRef<(() => void) | null>(null);
  const [isHostingNativeBt, setIsHostingNativeBt] = useState(false);
  const [bleStatus, setBleStatus] = useState<ConnectionStatus>({
    state: 'disconnected',
    localSymbol: 'X',
  });

  // P2P Direct Link state
  const p2pSessionRef = useRef<P2PSession | null>(null);
  const p2pCompleteRef = useRef<((answerCode: string) => Promise<void>) | null>(null);
  const [p2pStatus, setP2pStatus] = useState<ConnectionStatus>({
    state: 'disconnected',
    localSymbol: 'X',
  });
  const [p2pOfferCode, setP2pOfferCode] = useState('');
  const [p2pAnswerCode, setP2pAnswerCode] = useState('');

  // Keep latest mutable refs for async transport callbacks
  const boardStateRef = useRef({
    board,
    history,
    currentTurn,
    phase,
    variant: prefs.variant,
    mode: prefs.mode,
    soundEnabled: prefs.soundEnabled,
    hapticsEnabled: prefs.hapticsEnabled,
    humanSymbol: prefs.humanSymbol,
  });

  useEffect(() => {
    boardStateRef.current = {
      board,
      history,
      currentTurn,
      phase,
      variant: prefs.variant,
      mode: prefs.mode,
      soundEnabled: prefs.soundEnabled,
      hapticsEnabled: prefs.hapticsEnabled,
      humanSymbol: prefs.humanSymbol,
    };
  }, [board, history, currentTurn, phase, prefs]);

  // Persist prefs & apply light/dark/system theme
  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota errors
    }

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const applyResolvedTheme = () => {
      const isDark = prefs.theme === 'dark' || (prefs.theme === 'system' && mediaQuery.matches);
      document.documentElement.classList.toggle('dark', isDark);
      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) {
        metaTheme.setAttribute('content', isDark ? '#090e1a' : '#f4f5f7');
      }
    };

    applyResolvedTheme();
    mediaQuery.addEventListener('change', applyResolvedTheme);
    return () => mediaQuery.removeEventListener('change', applyResolvedTheme);
  }, [prefs]);

  useEffect(() => {
    try {
      localStorage.setItem(STATS_KEY, JSON.stringify(stats));
    } catch {
      // Ignore storage quota errors
    }
  }, [stats]);

  const recordOutcome = useCallback((mode: GameMode, winner: Player | 'DRAW', humanSymbol: Player) => {
    setStats((prev) => {
      const current = prev[mode];
      let nextStreak = current.streak;
      if (winner === 'DRAW') {
        nextStreak = 0;
      } else if (mode === 'ai') {
        nextStreak = winner === humanSymbol ? current.streak + 1 : 0;
      } else {
        nextStreak = current.streak + 1;
      }

      return {
        ...prev,
        [mode]: {
          xWins: current.xWins + (winner === 'X' ? 1 : 0),
          oWins: current.oWins + (winner === 'O' ? 1 : 0),
          draws: current.draws + (winner === 'DRAW' ? 1 : 0),
          streak: nextStreak,
        },
      };
    });
  }, []);

  const executeMove = useCallback(
    (index: number, player: Player) => {
      const snap = boardStateRef.current;
      if (snap.phase !== 'PLAYING' || snap.board[index] !== null || snap.currentTurn !== player) {
        return false;
      }

      const {board: nextBoard, history: nextHistory} = applyMove(
        snap.board,
        snap.history,
        index,
        player,
        snap.variant
      );

      setBoard(nextBoard);
      setHistory(nextHistory);

      const winnerResult = checkWinner(nextBoard);
      if (winnerResult) {
        setWinInfo(winnerResult);
        setPhase('ROUND_END');
        playWinSound(snap.soundEnabled);
        triggerHaptic(snap.hapticsEnabled, [18, 40, 28]);
        recordOutcome(snap.mode, winnerResult.winner, snap.humanSymbol);
        return true;
      }

      if (snap.variant === 'classic' && isBoardFull(nextBoard)) {
        setIsDraw(true);
        setPhase('ROUND_END');
        playDrawSound(snap.soundEnabled);
        triggerHaptic(snap.hapticsEnabled, [14, 30, 14]);
        recordOutcome(snap.mode, 'DRAW', snap.humanSymbol);
        return true;
      }

      playPlaceSound(snap.soundEnabled, player);
      triggerHaptic(snap.hapticsEnabled, 12);
      setCurrentTurn(player === 'X' ? 'O' : 'X');
      return true;
    },
    [recordOutcome]
  );

  const resetBoardLocal = useCallback((nextStarter: Player, nextVariant?: RuleVariant) => {
    setBoard(createEmptyBoard());
    setHistory([]);
    setWinInfo(null);
    setIsDraw(false);
    setPhase('PLAYING');
    setAiThinking(false);
    setStarter(nextStarter);
    setCurrentTurn(nextStarter);
    if (nextVariant) {
      setPrefs((p) => ({...p, variant: nextVariant}));
    }
  }, []);

  const handleIncomingPacket = useCallback(
    (packet: GamePacket) => {
      if (packet.type === 'move') {
        executeMove(packet.index, packet.player);
      } else if (packet.type === 'reset') {
        resetBoardLocal('X', packet.variant);
      } else if (packet.type === 'variant') {
        resetBoardLocal('X', packet.variant);
      }
    },
    [executeMove, resetBoardLocal]
  );

  // Cleanup connections on unmount
  useEffect(() => {
    return () => {
      nativeHostCancelRef.current?.();
      bleSessionRef.current?.disconnect();
      p2pSessionRef.current?.close();
    };
  }, []);

  // AI Turn Loop
  useEffect(() => {
    if (prefs.mode !== 'ai' || phase !== 'PLAYING') {
      setAiThinking(false);
      return;
    }

    const aiSymbol: Player = prefs.humanSymbol === 'X' ? 'O' : 'X';
    if (currentTurn !== aiSymbol) {
      setAiThinking(false);
      return;
    }

    setAiThinking(true);
    const timer = window.setTimeout(() => {
      const move = getAIMove(board, history, aiSymbol, prefs.aiDifficulty, prefs.variant);
      setAiThinking(false);
      if (move >= 0) {
        executeMove(move, aiSymbol);
      }
    }, 420);

    return () => window.clearTimeout(timer);
  }, [prefs.mode, prefs.humanSymbol, prefs.aiDifficulty, prefs.variant, phase, currentTurn, board, history, executeMove]);

  const sendActiveNetworkPacket = useCallback((packet: GamePacket) => {
    const mode = boardStateRef.current.mode;
    if (mode === 'bluetooth' && bleSessionRef.current) {
      bleSessionRef.current.sendPacket(packet).catch(() => {});
    } else if (mode === 'p2p' && p2pSessionRef.current) {
      p2pSessionRef.current.sendPacket(packet);
    }
  }, []);

  const handleOnlineRoomUpdated = useCallback(
    (nextRoom: OnlineRoomSnapshot) => {
      setPrefs((p) => {
        if (p.mode === 'online' && p.variant === nextRoom.variant) return p;
        return {...p, mode: 'online', variant: nextRoom.variant};
      });

      const mySym: Player = nextRoom.players.X.id === prefs.playerId ? 'X' : 'O';
      const moveCount = nextRoom.history.length;
      if (moveCount === 0) {
        lastOnlineMovesRef.current = 0;
      } else if (moveCount > lastOnlineMovesRef.current && nextRoom.phase === 'PLAYING') {
        lastOnlineMovesRef.current = moveCount;
        const lastMove = nextRoom.history[moveCount - 1];
        if (lastMove) {
          playPlaceSound(prefs.soundEnabled, lastMove.player);
          triggerHaptic(prefs.hapticsEnabled, 12);
        }
      }

      if (nextRoom.phase === 'ROUND_END') {
        const roundSig = `${nextRoom.roomId}:${nextRoom.starter}:${moveCount}:${nextRoom.winInfo?.winner ?? 'DRAW'}`;
        if (lastOnlineRoundRef.current !== roundSig) {
          lastOnlineRoundRef.current = roundSig;
          if (nextRoom.winInfo) {
            playWinSound(prefs.soundEnabled);
            triggerHaptic(prefs.hapticsEnabled, [18, 40, 28]);
            recordOutcome('online', nextRoom.winInfo.winner, mySym);
          } else if (nextRoom.isDraw) {
            playDrawSound(prefs.soundEnabled);
            triggerHaptic(prefs.hapticsEnabled, [14, 30, 14]);
            recordOutcome('online', 'DRAW', mySym);
          }
        }
      }
    },
    [prefs.playerId, prefs.soundEnabled, prefs.hapticsEnabled, recordOutcome]
  );

  const online = useOnlineMultiplayer({
    playerId: prefs.playerId,
    playerName: prefs.onlineName,
    isOnline,
    onRoomUpdated: handleOnlineRoomUpdated,
  });

  // Handle ?challenge=XO-XXXX share link once app is opened and socket is ready
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const challengeParam = params.get('challenge');
    if (challengeParam) {
      window.history.replaceState({}, '', window.location.pathname);
      pendingChallengeRef.current = challengeParam;
      setPrefs((p) => ({...p, mode: 'online'}));
    }
  }, []);

  useEffect(() => {
    if (appOpened && online.wsStatus === 'ready' && pendingChallengeRef.current) {
      const target = pendingChallengeRef.current;
      pendingChallengeRef.current = null;
      setHasPendingInvite(false);
      online.sendInvite(target, prefs.variant);
    }
  }, [appOpened, online.wsStatus, online.sendInvite, prefs.variant]);

  const handleCellClick = (index: number) => {
    if (prefs.mode === 'online') {
      const room = online.room;
      if (!room || room.phase !== 'PLAYING' || room.board[index] !== null) return;
      const mySymbol: Player = room.players.X.id === prefs.playerId ? 'X' : 'O';
      if (room.currentTurn !== mySymbol) return;
      online.sendMove(index);
      return;
    }

    if (phase !== 'PLAYING' || board[index] !== null) return;

    if (prefs.mode === 'ai') {
      if (currentTurn !== prefs.humanSymbol || aiThinking) return;
      executeMove(index, prefs.humanSymbol);
      return;
    }

    if (prefs.mode === 'local') {
      executeMove(index, currentTurn);
      return;
    }

    if (prefs.mode === 'bluetooth') {
      if (bleStatus.state !== 'connected' || currentTurn !== bleStatus.localSymbol) return;
      if (executeMove(index, bleStatus.localSymbol)) {
        sendActiveNetworkPacket({type: 'move', index, player: bleStatus.localSymbol});
      }
      return;
    }

    if (prefs.mode === 'p2p') {
      if (p2pStatus.state !== 'connected' || currentTurn !== p2pStatus.localSymbol) return;
      if (executeMove(index, p2pStatus.localSymbol)) {
        sendActiveNetworkPacket({type: 'move', index, player: p2pStatus.localSymbol});
      }
    }
  };

  const handleNewRound = useCallback(() => {
    if (prefs.mode === 'online') {
      online.requestRematch();
      return;
    }

    const isNetwork = prefs.mode === 'bluetooth' || prefs.mode === 'p2p';
    const nextStarter: Player = isNetwork
      ? 'X'
      : prefs.alternateStarter
        ? starter === 'X'
          ? 'O'
          : 'X'
        : 'X';
    resetBoardLocal(nextStarter);
    if (isNetwork) {
      sendActiveNetworkPacket({type: 'reset', variant: prefs.variant});
    }
  }, [prefs.mode, prefs.alternateStarter, prefs.variant, starter, online, resetBoardLocal, sendActiveNetworkPacket]);

  // Optional auto-advance next round for fast offline rematches
  useEffect(() => {
    if (!prefs.autoNextRound || phase !== 'ROUND_END') return;
    if (prefs.mode === 'bluetooth' || prefs.mode === 'p2p' || prefs.mode === 'online') return;
    const timer = window.setTimeout(() => {
      handleNewRound();
    }, 1700);
    return () => window.clearTimeout(timer);
  }, [prefs.autoNextRound, prefs.mode, phase, handleNewRound]);

  // Desktop keyboard shortcuts: 1-9 place mark, R restart, M mute, S settings
  const keyboardHandlersRef = useRef({
    onCellClick: handleCellClick,
    onNewRound: handleNewRound,
  });
  keyboardHandlersRef.current = {
    onCellClick: handleCellClick,
    onNewRound: handleNewRound,
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!appOpened || settingsOpen || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key >= '1' && e.key <= '9') {
        e.preventDefault();
        keyboardHandlersRef.current.onCellClick(Number(e.key) - 1);
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        keyboardHandlersRef.current.onNewRound();
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        setPrefs((p) => ({...p, soundEnabled: !p.soundEnabled}));
      } else if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        setSettingsOpen(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [appOpened, settingsOpen]);

  const handleVariantChange = (variant: RuleVariant) => {
    if (prefs.mode === 'online' && online.room) {
      online.changeRoomVariant(variant);
      setPrefs((p) => ({...p, variant}));
      return;
    }
    resetBoardLocal('X', variant);
    if (prefs.mode === 'bluetooth' || prefs.mode === 'p2p') {
      sendActiveNetworkPacket({type: 'variant', variant});
    }
  };

  const handleModeChange = (mode: GameMode) => {
    if (mode === prefs.mode) return;
    setPrefs((p) => ({...p, mode}));
    resetBoardLocal('X');
  };

  // Bluetooth handlers (Native Device Bluetooth Classic SPP, Desktop Serial SPP, and Browser BLE)
  const handleHostNativeBluetooth = async () => {
    nativeHostCancelRef.current?.();
    bleSessionRef.current?.disconnect();
    setIsHostingNativeBt(true);
    setBleStatus({state: 'disconnected', localSymbol: 'X'});
    try {
      const host = await startNativeBluetoothHost({
        onConnected: (session) => {
          setIsHostingNativeBt(false);
          nativeHostCancelRef.current = null;
          bleSessionRef.current = session;
          setBleStatus({
            state: 'connected',
            deviceName: session.deviceName,
            transportLabel: session.transportLabel,
            localSymbol: 'X',
          });
          resetBoardLocal('X');
        },
        onPacket: handleIncomingPacket,
        onDisconnect: () => {
          setIsHostingNativeBt(false);
          nativeHostCancelRef.current = null;
          bleSessionRef.current = null;
          setBleStatus((prev) => ({
            state: 'disconnected',
            localSymbol: prev.localSymbol,
          }));
        },
        onError: (message) => {
          setIsHostingNativeBt(false);
          nativeHostCancelRef.current = null;
          setBleStatus((prev) => ({
            state: 'error',
            errorMessage: message,
            localSymbol: prev.localSymbol,
          }));
        },
      });
      nativeHostCancelRef.current = host.cancelHosting;
    } catch (err) {
      setIsHostingNativeBt(false);
      setBleStatus((prev) => ({
        state: 'error',
        errorMessage: err instanceof Error ? err.message : 'Unable to host Bluetooth match.',
        localSymbol: prev.localSymbol,
      }));
    }
  };

  const handleCancelHostNativeBluetooth = () => {
    nativeHostCancelRef.current?.();
    nativeHostCancelRef.current = null;
    setIsHostingNativeBt(false);
  };

  const handleConnectNativeBluetoothDevice = async (address: string) => {
    nativeHostCancelRef.current?.();
    nativeHostCancelRef.current = null;
    setIsHostingNativeBt(false);
    bleSessionRef.current?.disconnect();
    setBleStatus({state: 'connecting', localSymbol: 'O'});
    try {
      const session = await connectNativeBluetoothDevice({
        address,
        onPacket: handleIncomingPacket,
        onDisconnect: () => {
          bleSessionRef.current = null;
          setBleStatus((prev) => ({
            state: 'disconnected',
            localSymbol: prev.localSymbol,
          }));
        },
      });
      bleSessionRef.current = session;
      setBleStatus({
        state: 'connected',
        deviceName: session.deviceName,
        transportLabel: session.transportLabel,
        localSymbol: 'O',
      });
      resetBoardLocal('X');
    } catch (err) {
      setBleStatus({
        state: 'error',
        errorMessage: err instanceof Error ? err.message : 'Could not connect to paired Bluetooth device.',
        localSymbol: 'O',
      });
    }
  };

  const handleConnectSerialBluetooth = async () => {
    bleSessionRef.current?.disconnect();
    setBleStatus({state: 'connecting', localSymbol: 'O'});
    try {
      const session = await connectBluetoothSerialSession({
        onPacket: handleIncomingPacket,
        onDisconnect: () => {
          bleSessionRef.current = null;
          setBleStatus((prev) => ({
            state: 'disconnected',
            localSymbol: prev.localSymbol,
          }));
        },
      });
      bleSessionRef.current = session;
      setBleStatus({
        state: 'connected',
        deviceName: session.deviceName,
        transportLabel: session.transportLabel,
        localSymbol: 'O',
      });
      resetBoardLocal('X');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to open Bluetooth serial port.';
      setBleStatus({
        state: 'error',
        errorMessage: msg.includes('No port selected') ? 'Bluetooth device selection cancelled.' : msg,
        localSymbol: 'O',
      });
    }
  };

  const handleBleConnect = async (filterByService: boolean) => {
    bleSessionRef.current?.disconnect();
    setBleStatus({state: 'connecting', localSymbol: bleStatus.localSymbol});
    try {
      const session = await connectBleSession({
        filterByService,
        onPacket: handleIncomingPacket,
        onDisconnect: () => {
          bleSessionRef.current = null;
          setBleStatus((prev) => ({
            state: 'disconnected',
            localSymbol: prev.localSymbol,
          }));
        },
      });
      bleSessionRef.current = session;
      setBleStatus((prev) => ({
        state: 'connected',
        deviceName: session.deviceName,
        transportLabel: session.transportLabel,
        localSymbol: prev.localSymbol,
      }));
      resetBoardLocal('X');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to connect via Bluetooth.';
      setBleStatus((prev) => ({
        state: 'error',
        errorMessage: msg.includes('cancelled') ? 'Bluetooth scan cancelled.' : msg,
        localSymbol: prev.localSymbol,
      }));
    }
  };

  const handleBleDisconnect = () => {
    nativeHostCancelRef.current?.();
    nativeHostCancelRef.current = null;
    setIsHostingNativeBt(false);
    bleSessionRef.current?.disconnect();
    bleSessionRef.current = null;
    setBleStatus((prev) => ({state: 'disconnected', localSymbol: prev.localSymbol}));
  };

  // P2P handlers
  const handleP2PStartHost = async () => {
    p2pSessionRef.current?.close();
    setP2pAnswerCode('');
    setP2pStatus({state: 'connecting', localSymbol: 'X'});
    try {
      const host = await createP2PHost({
        onOpen: () => {
          setP2pStatus({state: 'connected', localSymbol: 'X'});
          resetBoardLocal('X');
        },
        onPacket: handleIncomingPacket,
        onClose: () => {
          p2pSessionRef.current = null;
          setP2pOfferCode('');
          setP2pAnswerCode('');
          setP2pStatus({state: 'disconnected', localSymbol: 'X'});
        },
      });
      p2pSessionRef.current = host.session;
      p2pCompleteRef.current = host.completeWithAnswer;
      setP2pOfferCode(host.offerCode);
    } catch (err) {
      setP2pStatus({
        state: 'error',
        localSymbol: 'X',
        errorMessage: err instanceof Error ? err.message : 'Failed to create invite code.',
      });
    }
  };

  const handleP2PCompleteHost = async (answerCode: string) => {
    if (!p2pCompleteRef.current) return;
    try {
      await p2pCompleteRef.current(answerCode);
    } catch (err) {
      setP2pStatus({
        state: 'error',
        localSymbol: 'X',
        errorMessage: err instanceof Error ? err.message : 'Invalid reply code.',
      });
    }
  };

  const handleP2PJoinHost = useCallback(
    async (offerCode: string) => {
      p2pSessionRef.current?.close();
      setP2pOfferCode('');
      setP2pStatus({state: 'connecting', localSymbol: 'O'});
      try {
        const guest = await joinP2PHost(offerCode, {
          onOpen: () => {
            setP2pStatus({state: 'connected', localSymbol: 'O'});
            resetBoardLocal('X');
          },
          onPacket: handleIncomingPacket,
          onClose: () => {
            p2pSessionRef.current = null;
            setP2pOfferCode('');
            setP2pAnswerCode('');
            setP2pStatus({state: 'disconnected', localSymbol: 'O'});
          },
        });
        p2pSessionRef.current = guest.session;
        setP2pAnswerCode(guest.answerCode);
      } catch (err) {
        setP2pStatus({
          state: 'error',
          localSymbol: 'O',
          errorMessage: err instanceof Error ? err.message : 'Could not join with that invite code.',
        });
      }
    },
    [handleIncomingPacket, resetBoardLocal]
  );

  // Capture ?join= invite and run once user taps Open App (or auto-opens in installed app)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const joinParam = params.get('join');
    if (!joinParam) return;
    window.history.replaceState({}, '', window.location.pathname);
    pendingJoinRef.current = joinParam;
    setPrefs((p) => ({...p, mode: 'p2p'}));
  }, []);

  useEffect(() => {
    if (appOpened && pendingJoinRef.current) {
      const code = pendingJoinRef.current;
      pendingJoinRef.current = null;
      setHasPendingInvite(false);
      handleP2PJoinHost(code);
    }
  }, [appOpened, handleP2PJoinHost]);

  const handleP2PDisconnect = () => {
    p2pSessionRef.current?.close();
    p2pSessionRef.current = null;
    p2pCompleteRef.current = null;
    setP2pOfferCode('');
    setP2pAnswerCode('');
    setP2pStatus({state: 'disconnected', localSymbol: 'X'});
  };

  const activeRoom = prefs.mode === 'online' ? online.room : null;
  const activeBoard = prefs.mode === 'online' ? (activeRoom?.board ?? createEmptyBoard()) : board;
  const activeHistory = prefs.mode === 'online' ? (activeRoom?.history ?? []) : history;
  const activeCurrentTurn: Player = prefs.mode === 'online' ? (activeRoom?.currentTurn ?? 'X') : currentTurn;
  const activeWinInfo = prefs.mode === 'online' ? (activeRoom?.winInfo ?? null) : winInfo;
  const activeIsDraw = prefs.mode === 'online' ? (activeRoom?.isDraw ?? false) : isDraw;
  const activePhase: GamePhase = prefs.mode === 'online' ? (activeRoom?.phase ?? 'PLAYING') : phase;
  const activeVariant: RuleVariant = prefs.mode === 'online' && activeRoom ? activeRoom.variant : prefs.variant;

  const onlineMySymbol: Player | null = activeRoom
    ? activeRoom.players.X.id === prefs.playerId
      ? 'X'
      : 'O'
    : null;

  const isBoardDisabled =
    activePhase !== 'PLAYING' ||
    (prefs.mode === 'ai' && (activeCurrentTurn !== prefs.humanSymbol || aiThinking)) ||
    (prefs.mode === 'online' && (!activeRoom || activeCurrentTurn !== onlineMySymbol)) ||
    (prefs.mode === 'bluetooth' && (bleStatus.state !== 'connected' || activeCurrentTurn !== bleStatus.localSymbol)) ||
    (prefs.mode === 'p2p' && (p2pStatus.state !== 'connected' || activeCurrentTurn !== p2pStatus.localSymbol));

  const nextToFadeIndex =
    activePhase === 'PLAYING' ? getNextToFadeIndex(activeHistory, activeCurrentTurn, activeVariant) : null;
  const lastMoveIndex = activeHistory.length > 0 ? activeHistory[activeHistory.length - 1].index : null;
  const currentStats = stats[prefs.mode];

  const activeTheme = THEME_PRESETS[prefs.boardTheme] ?? THEME_PRESETS.classic;
  const localPlayerX = prefs.playerXName.trim() || 'Player X';
  const localPlayerO = prefs.playerOName.trim() || 'Player O';

  // Clear human-readable status message
  const getTurnLabel = (): string => {
    if (activeWinInfo) {
      if (prefs.mode === 'ai') {
        return activeWinInfo.winner === prefs.humanSymbol ? 'You won this round' : 'AI won this round';
      }
      if (prefs.mode === 'online' && activeRoom) {
        return activeWinInfo.winner === onlineMySymbol
          ? 'You won this match'
          : `${activeRoom.players[activeWinInfo.winner].name} won`;
      }
      if (prefs.mode === 'bluetooth') {
        return activeWinInfo.winner === bleStatus.localSymbol ? 'You won via Bluetooth' : 'Bluetooth peer won';
      }
      if (prefs.mode === 'p2p') {
        return activeWinInfo.winner === p2pStatus.localSymbol ? 'You won this round' : 'Friend won this round';
      }
      return `${activeWinInfo.winner === 'X' ? localPlayerX : localPlayerO} wins`;
    }
    if (activeIsDraw) return 'Draw game';

    if (prefs.mode === 'ai') {
      if (activeCurrentTurn !== prefs.humanSymbol) return 'AI is thinking...';
      return `Your turn (${prefs.humanSymbol})`;
    }
    if (prefs.mode === 'local') {
      return `${activeCurrentTurn === 'X' ? localPlayerX : localPlayerO}'s turn`;
    }
    if (prefs.mode === 'online') {
      if (!activeRoom || !onlineMySymbol) return 'Invite a Player ID to start';
      const oppName = onlineMySymbol === 'X' ? activeRoom.players.O.name : activeRoom.players.X.name;
      return activeCurrentTurn === onlineMySymbol
        ? `Your turn (${onlineMySymbol})`
        : `Waiting for ${oppName}...`;
    }
    if (prefs.mode === 'bluetooth') {
      if (bleStatus.state !== 'connected') return 'Pair a Bluetooth device to play';
      return activeCurrentTurn === bleStatus.localSymbol
        ? `Your turn (${bleStatus.localSymbol})`
        : `Waiting for ${bleStatus.deviceName || 'peer'}...`;
    }
    if (p2pStatus.state !== 'connected') return 'Connect two devices to play';
    return activeCurrentTurn === p2pStatus.localSymbol
      ? `Your turn (${p2pStatus.localSymbol})`
      : "Waiting for friend's move...";
  };

  const xLabel =
    prefs.mode === 'ai'
      ? prefs.humanSymbol === 'X'
        ? 'You (X)'
        : 'AI (X)'
      : prefs.mode === 'online'
        ? activeRoom
          ? `${activeRoom.players.X.name} (X)`
          : 'Player X'
        : prefs.mode === 'bluetooth'
          ? bleStatus.localSymbol === 'X'
            ? 'You (X)'
            : 'Peer (X)'
          : prefs.mode === 'p2p'
            ? p2pStatus.localSymbol === 'X'
              ? 'You (X)'
              : 'Friend (X)'
            : localPlayerX;

  const oLabel =
    prefs.mode === 'ai'
      ? prefs.humanSymbol === 'O'
        ? 'You (O)'
        : 'AI (O)'
      : prefs.mode === 'online'
        ? activeRoom
          ? `${activeRoom.players.O.name} (O)`
          : 'Player O'
        : prefs.mode === 'bluetooth'
          ? bleStatus.localSymbol === 'O'
            ? 'You (O)'
            : 'Peer (O)'
          : prefs.mode === 'p2p'
            ? p2pStatus.localSymbol === 'O'
              ? 'You (O)'
              : 'Friend (O)'
            : localPlayerO;

  const modeTabs: ReadonlyArray<{id: GameMode; label: string; shortLabel: string; icon: React.ReactNode}> = [
    {id: 'ai', label: 'Solo AI', shortLabel: 'Solo AI', icon: <Bot className="w-4 h-4" />},
    {id: 'local', label: 'Pass & Play', shortLabel: 'Local', icon: <Users className="w-4 h-4" />},
    {id: 'online', label: 'Online ID', shortLabel: 'Online', icon: <Globe className="w-4 h-4" />},
    {id: 'bluetooth', label: 'Bluetooth', shortLabel: 'Bluetooth', icon: <Bluetooth className="w-4 h-4" />},
    {id: 'p2p', label: 'Direct Link', shortLabel: 'Direct', icon: <Link2 className="w-4 h-4" />},
  ];

  const showMobilePairingCard =
    (prefs.mode === 'online' && !online.room) ||
    (prefs.mode === 'bluetooth' && bleStatus.state !== 'connected') ||
    (prefs.mode === 'p2p' && p2pStatus.state !== 'connected');

  const handleOpenApp = () => {
    try {
      sessionStorage.setItem(SITE_OPENED_SESSION_KEY, '1');
    } catch {
      // Ignore storage errors
    }
    setAppOpened(true);
    pwaUpdate.triggerOpenReminder();
  };

  const settingsModalElement = (
    <SettingsModal
      open={settingsOpen}
      prefs={prefs}
      needRefresh={pwaUpdate.needRefresh}
      isCheckingUpdate={pwaUpdate.isChecking}
      updateCheckMessage={pwaUpdate.checkMessage}
      onCheckForUpdates={pwaUpdate.checkForUpdates}
      onApplyUpdate={pwaUpdate.applyUpdate}
      onUpdatePrefs={(patch) => setPrefs((prev) => ({...prev, ...patch}))}
      onResetAllStats={() => setStats(DEFAULT_STATS)}
      onRestoreDefaults={() =>
        setPrefs((prev) => ({
          ...DEFAULT_PREFS,
          mode: prev.mode,
          variant: prev.variant,
          playerId: prev.playerId,
          onlineName: prev.onlineName,
        }))
      }
      onClose={() => setSettingsOpen(false)}
    />
  );

  if (!appOpened) {
    return (
      <>
        <OfflineIndicator />
        <PWAUpdateBanner
          needRefresh={pwaUpdate.showUpdateReminder}
          offlineReady={pwaUpdate.offlineReady}
          reconnectState={pwaUpdate.reconnectState}
          onApplyUpdate={pwaUpdate.applyUpdate}
          onDismissUpdate={pwaUpdate.dismissUpdate}
          onDismissOfflineReady={pwaUpdate.dismissOfflineReady}
          onDismissReconnectState={pwaUpdate.dismissReconnectState}
        />
        <SiteLaunchScreen
          hasPendingInvite={hasPendingInvite}
          updateAvailable={pwaUpdate.needRefresh}
          onOpenApp={handleOpenApp}
          onOpenSettings={() => setSettingsOpen(true)}
        />
        {settingsModalElement}
      </>
    );
  }

  return (
    <div className="min-h-dvh flex flex-col bg-[#F4F5F7] dark:bg-[#090E1A] text-slate-900 dark:text-slate-100 transition-colors">
      <OfflineIndicator />
      <PWAUpdateBanner
        needRefresh={pwaUpdate.showUpdateReminder}
        offlineReady={pwaUpdate.offlineReady}
        reconnectState={pwaUpdate.reconnectState}
        onApplyUpdate={pwaUpdate.applyUpdate}
        onDismissUpdate={pwaUpdate.dismissUpdate}
        onDismissOfflineReady={pwaUpdate.dismissOfflineReady}
        onDismissReconnectState={pwaUpdate.dismissReconnectState}
      />

      {online.incomingChallenge && prefs.mode !== 'online' && (
        <div role="status" className="bg-slate-900 dark:bg-sky-950 text-white border-b border-slate-800 px-4 py-2.5">
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0 text-xs sm:text-sm font-medium">
              <UserCheck className="w-4 h-4 text-sky-400 shrink-0" />
              <span className="truncate">
                {online.incomingChallenge.fromName} ({online.incomingChallenge.fromId}) invited you to play
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => online.respondToChallenge(online.incomingChallenge!.fromId, true)}
                className="min-h-[34px] px-3 py-1 rounded-lg bg-sky-500 text-white text-xs font-bold hover:bg-sky-400 transition whitespace-nowrap cursor-pointer"
              >
                Accept
              </button>
              <button
                type="button"
                onClick={() => online.respondToChallenge(online.incomingChallenge!.fromId, false)}
                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-800 text-slate-200 text-xs font-semibold hover:bg-slate-700 transition whitespace-nowrap cursor-pointer"
              >
                Decline
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top Bar Contract: Brand wordmark + Desktop mode nav + utility actions */}
      <header className="sticky top-0 z-30 h-14 bg-white/85 dark:bg-slate-900/85 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4 lg:gap-8">
          <span className="font-display text-lg font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
            Gridlock XO
          </span>

          <nav aria-label="Game Modes" className="hidden md:flex items-center gap-1 lg:gap-1.5">
            {modeTabs.map((tab) => {
              const active = prefs.mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleModeChange(tab.id)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />

            <button
              type="button"
              onClick={() => setPrefs((p) => ({...p, soundEnabled: !p.soundEnabled}))}
              aria-label={prefs.soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
              title={prefs.soundEnabled ? 'Mute sound (M)' : 'Unmute sound (M)'}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              {prefs.soundEnabled ? <Volume2 className="w-4.5 h-4.5" /> : <VolumeX className="w-4.5 h-4.5" />}
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label={pwaUpdate.needRefresh ? 'Open settings (update available)' : 'Open settings'}
              title="Settings (S)"
              className="relative min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              <Settings className="w-4.5 h-4.5" />
              {pwaUpdate.needRefresh && (
                <span
                  className="absolute top-2 right-2 w-2 h-2 rounded-full bg-sky-500"
                  aria-hidden="true"
                />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Arena */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-5 lg:pt-8 pb-24 md:pb-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start">
          {/* Left Column: Scoreboard + Board + Round Actions */}
          <section className="lg:col-span-7 space-y-4">
            {/* Mobile-first pairing prompt when disconnected in Online/Bluetooth/P2P mode */}
            {showMobilePairingCard && (
              <div className="lg:hidden rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-xs">
                {prefs.mode === 'online' ? (
                  <OnlinePanel
                    isOnline={isOnline}
                    wsStatus={online.wsStatus}
                    onlineCount={online.onlineCount}
                    playerId={prefs.playerId}
                    playerName={prefs.onlineName}
                    variant={prefs.variant}
                    room={online.room}
                    incomingChallenge={online.incomingChallenge}
                    outgoingInvite={online.outgoingInvite}
                    error={online.error}
                    onUpdateName={(name) => setPrefs((p) => ({...p, onlineName: name}))}
                    onSendInvite={online.sendInvite}
                    onCancelInvite={online.cancelInvite}
                    onRespondChallenge={online.respondToChallenge}
                    onLeaveMatch={online.leaveMatch}
                    onClearError={online.clearError}
                  />
                ) : prefs.mode === 'bluetooth' ? (
                  <BluetoothPanel
                    connection={bleStatus}
                    isHostingNative={isHostingNativeBt}
                    onHostNative={handleHostNativeBluetooth}
                    onCancelHostNative={handleCancelHostNativeBluetooth}
                    onConnectNativeDevice={handleConnectNativeBluetoothDevice}
                    onConnectSerialBluetooth={handleConnectSerialBluetooth}
                    onConnectBle={handleBleConnect}
                    onDisconnect={handleBleDisconnect}
                    onSelectSymbol={(sym) => setBleStatus((p) => ({...p, localSymbol: sym}))}
                    onSwitchToP2P={() => handleModeChange('p2p')}
                  />
                ) : (
                  <P2PPanel
                    connection={p2pStatus}
                    offerCode={p2pOfferCode}
                    answerCode={p2pAnswerCode}
                    onStartHost={handleP2PStartHost}
                    onCompleteHost={handleP2PCompleteHost}
                    onJoinHost={handleP2PJoinHost}
                    onDisconnect={handleP2PDisconnect}
                  />
                )}
              </div>
            )}

            {/* Score & Turn Strip */}
            <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
              <div
                className={`rounded-2xl p-3 sm:p-3.5 border transition ${
                  activePhase === 'PLAYING' && activeCurrentTurn === 'X'
                    ? activeTheme.xActiveCardClass
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className={`text-xs font-semibold truncate ${activeTheme.xTextClass}`}>
                    {xLabel}
                  </span>
                  {activePhase === 'PLAYING' && activeCurrentTurn === 'X' && (
                    <span className={`text-[11px] font-semibold ${activeTheme.xTextClass}`}>Turn</span>
                  )}
                </div>
                <p className="mt-1 font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white">
                  {currentStats.xWins}
                </p>
              </div>

              <div className="rounded-2xl p-3 sm:p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
                  Draws
                </span>
                <p className="mt-1 font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white">
                  {currentStats.draws}
                </p>
              </div>

              <div
                className={`rounded-2xl p-3 sm:p-3.5 border transition ${
                  activePhase === 'PLAYING' && activeCurrentTurn === 'O'
                    ? activeTheme.oActiveCardClass
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className={`text-xs font-semibold truncate ${activeTheme.oTextClass}`}>
                    {oLabel}
                  </span>
                  {activePhase === 'PLAYING' && activeCurrentTurn === 'O' && (
                    <span className={`text-[11px] font-semibold ${activeTheme.oTextClass}`}>Turn</span>
                  )}
                </div>
                <p className="mt-1 font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white">
                  {currentStats.oWins}
                </p>
              </div>
            </div>

            {/* Status Line */}
            <div className="flex items-center justify-between gap-3 px-1">
              <p className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                {getTurnLabel()}
              </p>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                {activeVariant === 'bolt' ? 'Bolt 3-Piece' : 'Classic 3×3'}
              </span>
            </div>

            {/* 3x3 Board */}
            <GameBoard
              board={activeBoard}
              winInfo={activeWinInfo}
              disabled={isBoardDisabled}
              nextToFadeIndex={nextToFadeIndex}
              lastMoveIndex={lastMoveIndex}
              currentTurn={activeCurrentTurn}
              boardTheme={prefs.boardTheme}
              highlightLastMove={prefs.highlightLastMove}
              showMoveHints={prefs.showMoveHints}
              animationsEnabled={prefs.animationsEnabled}
              onCellClick={handleCellClick}
            />

            {/* Primary Round Controls */}
            <div className="flex items-center justify-between gap-3 max-w-[380px] sm:max-w-[430px] lg:max-w-[470px] mx-auto pt-1">
              <button
                type="button"
                onClick={handleNewRound}
                className={`flex-1 min-h-[46px] px-5 py-2.5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition active:scale-[0.98] whitespace-nowrap cursor-pointer ${
                  activePhase === 'ROUND_END'
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm'
                    : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <RotateCcw className="w-4 h-4 shrink-0" />
                <span>{activePhase === 'ROUND_END' ? 'Play Again' : 'Restart Round'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleVariantChange(activeVariant === 'classic' ? 'bolt' : 'classic')}
                className={`min-h-[46px] px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition whitespace-nowrap shrink-0 cursor-pointer ${
                  activeVariant === 'bolt'
                    ? 'bg-amber-500/15 border-amber-400/60 text-amber-800 dark:text-amber-300'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Zap className="w-3.5 h-3.5 shrink-0" />
                <span>{activeVariant === 'bolt' ? 'Bolt On' : 'Classic'}</span>
              </button>
            </div>
          </section>

          {/* Right Column: Rules, Connectivity & Session Stats */}
          <aside className="lg:col-span-5 space-y-4">
            {/* Mode Setup Card */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-5">
              {/* Rule Variant Explanation */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Game Rules
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {prefs.variant === 'bolt' ? 'Max 3 marks per player' : 'Standard 9-cell grid'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
                  <button
                    type="button"
                    onClick={() => handleVariantChange('classic')}
                    className={`min-h-[38px] rounded-lg text-xs font-semibold transition cursor-pointer ${
                      prefs.variant === 'classic'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Classic 3×3
                  </button>
                  <button
                    type="button"
                    onClick={() => handleVariantChange('bolt')}
                    className={`min-h-[38px] rounded-lg text-xs font-semibold transition cursor-pointer ${
                      prefs.variant === 'bolt'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Bolt 3-Piece
                  </button>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {prefs.variant === 'bolt'
                    ? 'Each player keeps only 3 marks on the board. Your 4th placement removes your oldest mark — zero draws.'
                    : 'Classic three-in-a-row wins horizontally, vertically, or diagonally.'}
                </p>
              </div>

              <div className={`border-t border-slate-200/80 dark:border-slate-800 pt-4 ${showMobilePairingCard ? 'hidden lg:block' : 'block'}`}>
                {prefs.mode === 'ai' && (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        AI Strength
                      </span>
                      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
                        {(['casual', 'clever', 'grandmaster'] as AIDifficulty[]).map((level) => (
                          <button
                            key={level}
                            type="button"
                            onClick={() => {
                              setPrefs((p) => ({...p, aiDifficulty: level}));
                              resetBoardLocal('X');
                            }}
                            className={`min-h-[38px] rounded-lg text-xs font-semibold capitalize transition cursor-pointer ${
                              prefs.aiDifficulty === level
                                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                                : 'text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {level}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Play As
                      </span>
                      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
                        {(['X', 'O'] as Player[]).map((sym) => (
                          <button
                            key={sym}
                            type="button"
                            onClick={() => {
                              setPrefs((p) => ({...p, humanSymbol: sym}));
                              resetBoardLocal('X');
                            }}
                            className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                              prefs.humanSymbol === sym
                                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                                : 'text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {sym} {sym === 'X' ? '(1st)' : '(2nd)'}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {prefs.mode === 'local' && (
                  <div className="space-y-2">
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      Pass &amp; Play Offline
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      Share one screen with a friend. Starting mark alternates automatically between X and O every new round.
                    </p>
                  </div>
                )}

                {prefs.mode === 'online' && (
                  <OnlinePanel
                    isOnline={isOnline}
                    wsStatus={online.wsStatus}
                    onlineCount={online.onlineCount}
                    playerId={prefs.playerId}
                    playerName={prefs.onlineName}
                    variant={prefs.variant}
                    room={online.room}
                    incomingChallenge={online.incomingChallenge}
                    outgoingInvite={online.outgoingInvite}
                    error={online.error}
                    onUpdateName={(name) => setPrefs((p) => ({...p, onlineName: name}))}
                    onSendInvite={online.sendInvite}
                    onCancelInvite={online.cancelInvite}
                    onRespondChallenge={online.respondToChallenge}
                    onLeaveMatch={online.leaveMatch}
                    onClearError={online.clearError}
                  />
                )}

                {prefs.mode === 'bluetooth' && (
                  <BluetoothPanel
                    connection={bleStatus}
                    isHostingNative={isHostingNativeBt}
                    onHostNative={handleHostNativeBluetooth}
                    onCancelHostNative={handleCancelHostNativeBluetooth}
                    onConnectNativeDevice={handleConnectNativeBluetoothDevice}
                    onConnectSerialBluetooth={handleConnectSerialBluetooth}
                    onConnectBle={handleBleConnect}
                    onDisconnect={handleBleDisconnect}
                    onSelectSymbol={(sym) => setBleStatus((p) => ({...p, localSymbol: sym}))}
                    onSwitchToP2P={() => handleModeChange('p2p')}
                  />
                )}

                {prefs.mode === 'p2p' && (
                  <P2PPanel
                    connection={p2pStatus}
                    offerCode={p2pOfferCode}
                    answerCode={p2pAnswerCode}
                    onStartHost={handleP2PStartHost}
                    onCompleteHost={handleP2PCompleteHost}
                    onJoinHost={handleP2PJoinHost}
                    onDisconnect={handleP2PDisconnect}
                  />
                )}
              </div>

              {/* Theme, Streak & Reset Footer */}
              <div className="border-t border-slate-200/80 dark:border-slate-800 pt-4 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                  <span>Streak</span>
                  <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
                    {currentStats.streak}
                  </span>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(true)}
                    className="hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
                  >
                    {activeTheme.name}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setStats((prev) => ({
                      ...prev,
                      [prefs.mode]: {xWins: 0, oWins: 0, draws: 0, streak: 0},
                    }))
                  }
                  className="font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition cursor-pointer"
                >
                  Reset Stats
                </button>
              </div>

              {/* Desktop Keyboard Legend */}
              <div className="hidden lg:flex items-center justify-between gap-2 border-t border-slate-200/80 dark:border-slate-800 pt-3 text-[11px] text-slate-500 dark:text-slate-400">
                <span>Keyboard: 1–9 play · Arrows move · R restart</span>
                <span>M mute · S settings</span>
              </div>
            </div>
          </aside>
        </div>
      </main>

      {/* Mobile Fixed Bottom Mode Navigation (Thumb Zone) */}
      <nav
        aria-label="Game Modes"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/92 dark:bg-slate-900/92 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe"
      >
        <div className="grid grid-cols-5 h-14">
          {modeTabs.map((tab) => {
            const active = prefs.mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleModeChange(tab.id)}
                className={`flex flex-col items-center justify-center gap-0.5 transition cursor-pointer ${
                  active
                    ? 'text-slate-900 dark:text-white font-semibold'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {tab.icon}
                <span className="text-[10px] tracking-tight whitespace-nowrap">{tab.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {settingsModalElement}
    </div>
  );
}
