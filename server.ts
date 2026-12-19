import express, {type Request, type Response} from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import {fileURLToPath} from 'url';
import {WebSocket, WebSocketServer} from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const isProd =
  process.env.NODE_ENV === 'production' ||
  process.env.npm_lifecycle_event === 'start';

type PlayerSymbol = 'X' | 'O';
type CellVal = PlayerSymbol | null;
type Variant = 'classic' | 'bolt';

interface MoveEntry {
  index: number;
  player: PlayerSymbol;
}

interface WinData {
  winner: PlayerSymbol;
  line: [number, number, number];
}

interface ServerRoom {
  roomId: string;
  variant: Variant;
  board: CellVal[];
  history: MoveEntry[];
  currentTurn: PlayerSymbol;
  starter: PlayerSymbol;
  phase: 'PLAYING' | 'ROUND_END';
  winInfo: WinData | null;
  isDraw: boolean;
  players: {
    X: {id: string; name: string};
    O: {id: string; name: string};
  };
}

interface ClientConn {
  ws: WebSocket;
  playerId: string;
  name: string;
  roomId: string | null;
  isAlive: boolean;
}

const WIN_LINES: ReadonlyArray<[number, number, number]> = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function checkServerWinner(board: CellVal[]): WinData | null {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    const mark = board[a];
    if (mark && mark === board[b] && mark === board[c]) {
      return {winner: mark, line: [a, b, c]};
    }
  }
  return null;
}

function applyServerMove(
  board: CellVal[],
  history: MoveEntry[],
  index: number,
  player: PlayerSymbol,
  variant: Variant
): {board: CellVal[]; history: MoveEntry[]} {
  const nextBoard = [...board];
  let nextHistory = [...history];

  if (variant === 'bolt') {
    const playerMoves = nextHistory.filter((m) => m.player === player);
    if (playerMoves.length >= 3) {
      const oldest = playerMoves[0];
      nextBoard[oldest.index] = null;
      let removed = false;
      nextHistory = nextHistory.filter((m) => {
        if (!removed && m.player === player && m.index === oldest.index) {
          removed = true;
          return false;
        }
        return true;
      });
    }
  }

  nextBoard[index] = player;
  nextHistory.push({index, player});
  return {board: nextBoard, history: nextHistory};
}

function sanitizeId(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const clean = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length === 6 && clean.startsWith('XO')) return `XO-${clean.slice(2)}`;
  if (clean.length === 4) return `XO-${clean}`;
  return '';
}

function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Player';
  const trimmed = raw.trim().slice(0, 16);
  return trimmed || 'Player';
}

function sendJson(ws: WebSocket | undefined, payload: unknown) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function applyCacheHeaders(res: Response, filePath: string) {
  const normalized = filePath.replace(/\\/g, '/');
  if (
    normalized.endsWith('/sw.js') ||
    normalized.endsWith('/registerSW.js') ||
    normalized.endsWith('/manifest.webmanifest') ||
    normalized.endsWith('/index.html') ||
    /\/workbox-[a-f0-9]+\.js$/i.test(normalized)
  ) {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    return;
  }

  if (normalized.includes('/assets/')) {
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    return;
  }

  res.setHeader('Cache-Control', 'public, max-age=86400, must-revalidate');
}

function attachMultiplayerServer(httpServer: http.Server) {
  const wss = new WebSocketServer({noServer: true, maxPayload: 4 * 1024});

  httpServer.on('upgrade', (request, socket, head) => {
    const pathname = new URL(request.url || '/', 'http://localhost').pathname;
    if (pathname === '/ws') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  });

  const clients = new Map<string, ClientConn>();
  const rooms = new Map<string, ServerRoom>();
  // pendingInvites: targetId -> { fromId, variant, requestId, expiresAtMs }
  const pendingInvites = new Map<
    string,
    {fromId: string; variant: Variant; requestId?: string; expiresAtMs: number}
  >();

  const broadcastRoom = (room: ServerRoom) => {
    const xClient = clients.get(room.players.X.id);
    const oClient = clients.get(room.players.O.id);
    sendJson(xClient?.ws, {type: 'match:state', room});
    sendJson(oClient?.ws, {type: 'match:state', room});
  };

  const leaveCurrentRoom = (playerId: string, notifyOpponent: boolean) => {
    const client = clients.get(playerId);
    if (!client || !client.roomId) return;
    const room = rooms.get(client.roomId);
    client.roomId = null;
    if (!room) return;

    const opponentId = room.players.X.id === playerId ? room.players.O.id : room.players.X.id;
    const opponent = clients.get(opponentId);
    if (opponent && opponent.roomId === room.roomId) {
      opponent.roomId = null;
      if (notifyOpponent) {
        sendJson(opponent.ws, {
          type: 'match:opponent_left',
          message: `${client.name} (${client.playerId}) left the match.`,
        });
      }
    }
    rooms.delete(room.roomId);
  };

  const clearInvitesFor = (playerId: string) => {
    pendingInvites.delete(playerId);
    for (const [targetId, inv] of pendingInvites.entries()) {
      if (inv.fromId === playerId) {
        pendingInvites.delete(targetId);
        const target = clients.get(targetId);
        sendJson(target?.ws, {
          type: 'invite:cancelled',
          fromId: playerId,
          requestId: inv.requestId,
        });
      }
    }
  };

  wss.on('connection', (ws: WebSocket) => {
    let registeredId: string | null = null;
    let windowStart = Date.now();
    let windowCount = 0;

    ws.on('pong', () => {
      if (registeredId) {
        const c = clients.get(registeredId);
        if (c) c.isAlive = true;
      }
    });

    ws.on('message', (raw) => {
      // Basic flood protection: max 20 messages per second per socket.
      const now = Date.now();
      if (now - windowStart > 1000) {
        windowStart = now;
        windowCount = 0;
      }
      if (++windowCount > 20) return;

      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = msg.type;
      if (type === 'register') {
        const id = sanitizeId(msg.playerId);
        const name = sanitizeName(msg.name);
        if (!id) return;

        const existing = clients.get(id);
        const preservedRoomId = existing?.roomId ?? null;
        if (existing && existing.ws !== ws) {
          sendJson(existing.ws, {type: 'session:replaced'});
          existing.ws.close();
        }

        registeredId = id;
        const conn: ClientConn = {
          ws,
          playerId: id,
          name,
          roomId: preservedRoomId,
          isAlive: true,
        };
        clients.set(id, conn);
        sendJson(ws, {type: 'registered', playerId: id, onlineCount: clients.size});

        if (preservedRoomId) {
          const activeRoom = rooms.get(preservedRoomId);
          if (activeRoom) {
            sendJson(ws, {type: 'match:state', room: activeRoom});
          } else {
            conn.roomId = null;
          }
        }
        return;
      }

      if (!registeredId) return;
      const sender = clients.get(registeredId);
      if (!sender) return;

      if (type === 'profile:update') {
        sender.name = sanitizeName(msg.name);
        return;
      }

      if (type === 'invite:send') {
        const targetId = sanitizeId(msg.targetId);
        const variant: Variant = msg.variant === 'bolt' ? 'bolt' : 'classic';
        const requestId =
          typeof msg.requestId === 'string'
            ? msg.requestId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
            : undefined;
        if (!targetId) {
          sendJson(ws, {type: 'error', message: 'Enter a valid Player ID (e.g. XO-4K7M).'});
          return;
        }
        if (targetId === sender.playerId) {
          sendJson(ws, {type: 'error', message: 'You cannot invite your own Player ID.'});
          return;
        }
        const target = clients.get(targetId);
        if (!target || target.ws.readyState !== WebSocket.OPEN) {
          sendJson(ws, {type: 'error', message: `Player ${targetId} is not online right now.`});
          return;
        }
        if (target.roomId) {
          sendJson(ws, {type: 'error', message: `Player ${targetId} is currently in another match.`});
          return;
        }

        const expiresAtMs = Date.now() + 120_000;
        pendingInvites.set(targetId, {fromId: sender.playerId, variant, requestId, expiresAtMs});
        sendJson(ws, {type: 'invite:sent', targetId, targetName: target.name, variant, requestId});
        sendJson(target.ws, {
          type: 'invite:incoming',
          fromId: sender.playerId,
          fromName: sender.name,
          variant,
          requestId,
          expiresAtMs,
        });
        return;
      }

      if (type === 'invite:cancel') {
        clearInvitesFor(sender.playerId);
        return;
      }

      if (type === 'invite:respond') {
        const fromId = sanitizeId(msg.fromId);
        const accept = Boolean(msg.accept);
        const pending = pendingInvites.get(sender.playerId);
        const challenger = clients.get(fromId);
        const isPendingValid =
          pending && pending.fromId === fromId && pending.expiresAtMs > Date.now();
        const fallbackAcceptOnline =
          accept && challenger && challenger.ws.readyState === WebSocket.OPEN;

        if (!isPendingValid && !fallbackAcceptOnline) {
          pendingInvites.delete(sender.playerId);
          sendJson(ws, {type: 'error', message: 'That invite is no longer active.'});
          return;
        }
        const resolvedVariant: Variant =
          pending?.variant || (msg.variant === 'bolt' ? 'bolt' : 'classic');
        const resolvedRequestId =
          pending?.requestId ||
          (typeof msg.requestId === 'string' ? msg.requestId : undefined);
        pendingInvites.delete(sender.playerId);

        if (!challenger || challenger.ws.readyState !== WebSocket.OPEN) {
          sendJson(ws, {type: 'error', message: `Player ${fromId} went offline.`});
          return;
        }

        if (!accept) {
          sendJson(challenger.ws, {
            type: 'invite:declined',
            byId: sender.playerId,
            byName: sender.name,
            requestId: resolvedRequestId,
          });
          return;
        }

        leaveCurrentRoom(challenger.playerId, true);
        leaveCurrentRoom(sender.playerId, true);

        const roomId = `${challenger.playerId}_${sender.playerId}_${Date.now()}`;
        const room: ServerRoom = {
          roomId,
          variant: resolvedVariant,
          board: Array<CellVal>(9).fill(null),
          history: [],
          currentTurn: 'X',
          starter: 'X',
          phase: 'PLAYING',
          winInfo: null,
          isDraw: false,
          players: {
            X: {id: challenger.playerId, name: challenger.name},
            O: {id: sender.playerId, name: sender.name},
          },
        };

        rooms.set(roomId, room);
        challenger.roomId = roomId;
        sender.roomId = roomId;
        broadcastRoom(room);
        return;
      }

      if (type === 'match:move') {
        const roomId = typeof msg.roomId === 'string' ? msg.roomId : sender.roomId;
        const index = typeof msg.index === 'number' ? msg.index : -1;
        if (!roomId || !Number.isInteger(index) || index < 0 || index > 8) return;

        const room = rooms.get(roomId);
        if (!room || room.phase !== 'PLAYING') return;

        const symbol: PlayerSymbol | null =
          room.players.X.id === sender.playerId
            ? 'X'
            : room.players.O.id === sender.playerId
              ? 'O'
              : null;

        if (!symbol || room.currentTurn !== symbol || room.board[index] !== null) {
          return;
        }

        const next = applyServerMove(room.board, room.history, index, symbol, room.variant);
        room.board = next.board;
        room.history = next.history;

        const winner = checkServerWinner(room.board);
        if (winner) {
          room.winInfo = winner;
          room.phase = 'ROUND_END';
        } else if (room.variant === 'classic' && room.board.every((c) => c !== null)) {
          room.isDraw = true;
          room.phase = 'ROUND_END';
        } else {
          room.currentTurn = symbol === 'X' ? 'O' : 'X';
        }

        broadcastRoom(room);
        return;
      }

      if (type === 'match:rematch' || type === 'match:variant') {
        const roomId = typeof msg.roomId === 'string' ? msg.roomId : sender.roomId;
        if (!roomId) return;
        const room = rooms.get(roomId);
        if (!room) return;
        if (room.players.X.id !== sender.playerId && room.players.O.id !== sender.playerId) return;

        const nextVariant: Variant =
          type === 'match:variant'
            ? msg.variant === 'bolt'
              ? 'bolt'
              : 'classic'
            : room.variant;
        const nextStarter: PlayerSymbol =
          type === 'match:rematch' ? (room.starter === 'X' ? 'O' : 'X') : 'X';

        room.variant = nextVariant;
        room.board = Array<CellVal>(9).fill(null);
        room.history = [];
        room.starter = nextStarter;
        room.currentTurn = nextStarter;
        room.phase = 'PLAYING';
        room.winInfo = null;
        room.isDraw = false;

        broadcastRoom(room);
        return;
      }

      if (type === 'match:leave') {
        leaveCurrentRoom(sender.playerId, true);
      }
    });

    ws.on('close', () => {
      if (!registeredId) return;
      const current = clients.get(registeredId);
      if (current && current.ws === ws) {
        clearInvitesFor(registeredId);
        leaveCurrentRoom(registeredId, true);
        clients.delete(registeredId);
      }
    });
  });

  const heartbeat = setInterval(() => {
    const now = Date.now();
    for (const [targetId, inv] of pendingInvites.entries()) {
      if (inv.expiresAtMs <= now) {
        pendingInvites.delete(targetId);
      }
    }
    for (const [id, client] of clients.entries()) {
      if (!client.isAlive) {
        clearInvitesFor(id);
        leaveCurrentRoom(id, true);
        clients.delete(id);
        client.ws.terminate();
        continue;
      }
      client.isAlive = false;
      client.ws.ping();
    }
  }, 25000);

  wss.on('close', () => clearInterval(heartbeat));
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  const httpServer = http.createServer(app);

  attachMultiplayerServer(httpServer);

  const findLocalApkPath = (): string | null => {
    const candidates = [
      path.resolve(__dirname, 'public', 'Gridlock-XO.apk'),
      path.resolve(__dirname, 'dist', 'Gridlock-XO.apk'),
      path.resolve(__dirname, 'Gridlock-XO.apk'),
    ];
    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) return candidate;
    }
    return null;
  };

  app.get('/healthz', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ok: true});
  });

  app.get('/api/apk-status', (_req: Request, res: Response) => {
    const apkPath = findLocalApkPath();
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.json({
      available: Boolean(apkPath),
      url: apkPath ? '/Gridlock-XO.apk' : null,
    });
  });

  app.get('/Gridlock-XO.apk', (_req: Request, res: Response) => {
    const apkPath = findLocalApkPath();
    if (!apkPath) {
      res.status(404).send('Android APK file is not hosted locally on this server.');
      return;
    }
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', 'attachment; filename="Gridlock-XO.apk"');
    res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    res.sendFile(apkPath);
  });

  if (!isProd) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: {server: httpServer},
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res, filePath) => applyCacheHeaders(res, filePath),
      })
    );

    app.get('*', (_req: Request, res: Response) => {
      const indexPath = path.join(distDir, 'index.html');
      if (!fs.existsSync(indexPath)) {
        res.status(503).send('Application build not found.');
        return;
      }
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.sendFile(indexPath);
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Gridlock XO server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
