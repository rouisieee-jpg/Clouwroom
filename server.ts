import http from 'http';
import path from 'path';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { authRouter } from './src/server/routesAuth.ts';
import { coreRouter } from './src/server/routesCore.ts';
import { adminRouter } from './src/server/routesAdmin.ts';
import { csrfProtection, resolveUserFromRequest } from './src/server/auth.ts';
import { realtimeHub, type WsClientMeta } from './src/server/realtimeHub.ts';

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  // CORS for native Capacitor Android/iOS shells
  const allowedOrigins = new Set([
    'https://localhost',
    'http://localhost',
    'capacitor://localhost',
    'ionic://localhost',
    'http://localhost:3000',
    ...(process.env.APP_URL ? [process.env.APP_URL.replace(/\/$/, '')] : []),
  ]);
  const isAllowedOrigin = (origin: string) => {
    if (allowedOrigins.has(origin)) return true;
    try {
      const parsed = new URL(origin);
      return parsed.hostname === 'localhost' && ['http:', 'https:', 'capacitor:', 'ionic:'].includes(parsed.protocol);
    } catch {
      return false;
    }
  };
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && isAllowedOrigin(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Requested-With, X-Session-Token, X-Client-Platform'
      );
    }
    if (req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }
    next();
  });

  // CSRF protection for cookie-authenticated API mutations
  app.use('/api', csrfProtection);

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, app: 'PLAYCLOUW' });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api', coreRouter);

  // Vite middleware in dev / static dist in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/ws')) return next();
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', async (req, socket, head) => {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    if (url.pathname !== '/ws') {
      return;
    }

    try {
      const tokenParam = url.searchParams.get('token');
      const sessionParam = url.searchParams.get('session');
      const fakeReq = {
        headers: {
          ...req.headers,
          ...(tokenParam ? { authorization: `Bearer ${tokenParam}` } : {}),
          ...(sessionParam ? { 'x-session-token': sessionParam } : {}),
        },
      } as unknown as express.Request;

      const user = await resolveUserFromRequest(fakeReq);
      if (!user || user.status !== 'approved') {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }

      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, user);
      });
    } catch {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
    }
  });

  wss.on('connection', (ws: WebSocket, user: NonNullable<Awaited<ReturnType<typeof resolveUserFromRequest>>>) => {
    const meta: WsClientMeta = {
      ws,
      userId: user.id,
      alias: user.alias,
      channels: new Set(),
    };
    realtimeHub.addClient(meta);

    ws.send(
      JSON.stringify({
        channel: 'system',
        event: 'connected',
        payload: { userId: user.id, alias: user.alias },
      })
    );

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw));
        if (!msg || typeof msg !== 'object') return;

        if (msg.action === 'subscribe' && typeof msg.channel === 'string') {
          realtimeHub.subscribe(meta, msg.channel);
          const presence = realtimeHub.getChannelPresence(msg.channel);
          realtimeHub.broadcast(msg.channel, 'presence:update', { channel: msg.channel, presence });
        } else if (msg.action === 'unsubscribe' && typeof msg.channel === 'string') {
          realtimeHub.unsubscribe(meta, msg.channel);
          const presence = realtimeHub.getChannelPresence(msg.channel);
          realtimeHub.broadcast(msg.channel, 'presence:update', { channel: msg.channel, presence });
        } else if (
          msg.action === 'draw:stroke' &&
          typeof msg.channel === 'string' &&
          (msg.channel.startsWith('collab:') || msg.channel.startsWith('room:'))
        ) {
          realtimeHub.broadcast(msg.channel, 'draw:stroke', {
            ...msg.payload,
            userId: user.id,
            alias: user.alias,
          }, user.id);
        } else if (
          msg.action === 'room:sync' &&
          typeof msg.channel === 'string' &&
          msg.channel.startsWith('room:')
        ) {
          realtimeHub.broadcast(msg.channel, 'room:sync', {
            ...msg.payload,
            userId: user.id,
            alias: user.alias,
          }, user.id);
        }
      } catch {
        // Ignore malformed WS packets
      }
    });

    ws.on('close', () => {
      const channels = Array.from(meta.channels);
      realtimeHub.removeClient(meta);
      for (const ch of channels) {
        if (ch.startsWith('room:') || ch.startsWith('collab:')) {
          realtimeHub.broadcast(ch, 'presence:update', {
            channel: ch,
            presence: realtimeHub.getChannelPresence(ch),
          });
        }
      }
    });
  });

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`PLAYCLOUW server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
