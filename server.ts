import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { OrbitGameEngine } from './server/gameEngine.ts';
import type { ClientToServerMessage, ServerToClientMessage } from './src/shared/gameTypes.ts';

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json());

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  const socketsById = new Map<string, WebSocket>();
  const playerToSocket = new Map<string, string>();

  const engine = new OrbitGameEngine((targetId: string, msg: ServerToClientMessage) => {
    // targetId can be either a playerId (bound) or temporary socketId (on error before join)
    const sockId = playerToSocket.get(targetId) || targetId;
    const ws = socketsById.get(sockId);
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  });

  wss.on('connection', (ws: WebSocket) => {
    const socketId = crypto.randomUUID();
    socketsById.set(socketId, ws);

    ws.on('message', (raw) => {
      try {
        const parsed = JSON.parse(raw.toString()) as ClientToServerMessage;
        if (!parsed || typeof parsed.type !== 'string') return;

        engine.handleMessage(socketId, parsed, (_roomCode, playerId) => {
          playerToSocket.set(playerId, socketId);
        });
      } catch {
        // Ignore malformed payloads
      }
    });

    ws.on('close', () => {
      socketsById.delete(socketId);
      engine.handleDisconnect(socketId);
    });
  });

  // 20Hz lightweight player motion delta broadcast (positions/velocities only)
  setInterval(() => {
    engine.tickMotion(Date.now());
  }, 50);

  // 10Hz server authoritative simulation tick (timers, cooldowns, critical sabotage)
  let lastTick = Date.now();
  setInterval(() => {
    const now = Date.now();
    const dt = Math.min(0.25, (now - lastTick) / 1000);
    lastTick = now;
    engine.tick(now, dt);
  }, 100);

  // REST API for Public Lobby Listing
  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: engine.getPublicRooms() });
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  if (!IS_PROD && fs.existsSync(path.resolve('src'))) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve('dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`ORBIT IMPOSTERVERSE server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
