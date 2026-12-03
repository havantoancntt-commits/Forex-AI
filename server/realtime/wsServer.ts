import type http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { marketDataProvider } from '../domain/market/marketDataProvider';
import { calculateCurrencyStrengths, calculateMarketSessions } from '../domain/market/marketAnalytics';
import { DataMode, MarketQuote } from '../domain/market/types';

interface ClientSession {
  ws: WebSocket;
  mode: DataMode;
  symbols: Set<string> | null; // null = all symbols
  isAlive: boolean;
  connectedAt: number;
}

export interface WsGatewayStats {
  activeConnections: number;
  totalConnectionsServed: number;
  totalMessagesSent: number;
  lastBroadcastAt: number;
  path: string;
  transportReady: boolean;
}

export interface MarketWsController {
  getStats: () => WsGatewayStats;
  close: () => Promise<void>;
}

let activeController: MarketWsController | null = null;

export function getWsGatewayStats(): WsGatewayStats {
  if (activeController) {
    return activeController.getStats();
  }
  return {
    activeConnections: 0,
    totalConnectionsServed: 0,
    totalMessagesSent: 0,
    lastBroadcastAt: 0,
    path: '/ws/market',
    transportReady: false,
  };
}

function filterQuotes(all: Record<string, MarketQuote>, symbols: Set<string> | null): Record<string, MarketQuote> {
  if (!symbols || symbols.size === 0) return all;
  const filtered: Record<string, MarketQuote> = {};
  for (const sym of symbols) {
    if (all[sym]) filtered[sym] = all[sym];
  }
  return filtered;
}

/**
 * Attaches a dedicated WebSocket Market Data Gateway on `/ws/market`.
 * Leaves all other upgrade paths (including Vite HMR) untouched.
 */
export function attachMarketWebSocketServer(server: http.Server): MarketWsController {
  const MAX_WS_CLIENTS = 500;
  const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });
  const clients = new Set<ClientSession>();
  const COALESCE_MS = 120;

  let totalConnectionsServed = 0;
  let totalMessagesSent = 0;
  let lastBroadcastMs = 0;
  let pendingTimer: NodeJS.Timeout | null = null;

  const sendSafe = (client: ClientSession, payloadObj: unknown) => {
    if (client.ws.readyState !== WebSocket.OPEN) return;
    try {
      client.ws.send(JSON.stringify(payloadObj));
      totalMessagesSent++;
    } catch {
      clients.delete(client);
    }
  };

  const sendSnapshot = (client: ClientSession) => {
    const mode = client.mode;
    const allQuotes = marketDataProvider.getAllQuotes(mode);
    sendSafe(client, {
      type: 'snapshot',
      dataMode: mode,
      quotes: filterQuotes(allQuotes, client.symbols),
      strengths: calculateCurrencyStrengths(mode),
      sessions: calculateMarketSessions(),
      feedHealth: marketDataProvider.getGatewayHealth(),
      timestamp: Date.now(),
    });
  };

  const flushBroadcast = () => {
    pendingTimer = null;
    if (clients.size === 0) return;

    const now = Date.now();
    lastBroadcastMs = now;

    const liveQuotes = marketDataProvider.getAllQuotes('LIVE');
    const demoQuotes = marketDataProvider.getAllQuotes('DEMO');
    const liveStrengths = calculateCurrencyStrengths('LIVE');
    const demoStrengths = calculateCurrencyStrengths('DEMO');
    const sessions = calculateMarketSessions();
    const feedHealth = marketDataProvider.getGatewayHealth();

    for (const client of clients) {
      if (client.ws.readyState !== WebSocket.OPEN) {
        clients.delete(client);
        continue;
      }
      const mode = client.mode;
      const sourceQuotes = mode === 'DEMO' ? demoQuotes : liveQuotes;
      sendSafe(client, {
        type: 'quote_batch',
        dataMode: mode,
        quotes: filterQuotes(sourceQuotes, client.symbols),
        strengths: mode === 'DEMO' ? demoStrengths : liveStrengths,
        sessions,
        feedHealth,
        timestamp: now,
      });
    }
  };

  const onQuoteBatch = () => {
    if (clients.size === 0) return;
    const elapsed = Date.now() - lastBroadcastMs;
    if (elapsed >= COALESCE_MS) {
      if (pendingTimer) {
        clearTimeout(pendingTimer);
        pendingTimer = null;
      }
      flushBroadcast();
    } else if (!pendingTimer) {
      pendingTimer = setTimeout(flushBroadcast, COALESCE_MS - elapsed);
      pendingTimer.unref?.();
    }
  };

  marketDataProvider.on('quoteBatch', onQuoteBatch);

  const heartbeatInterval = setInterval(() => {
    for (const client of clients) {
      if (!client.isAlive) {
        try {
          client.ws.terminate();
        } catch {
          // ignore
        }
        clients.delete(client);
        continue;
      }
      client.isAlive = false;
      try {
        if (client.ws.readyState === WebSocket.OPEN) {
          client.ws.ping();
          sendSafe(client, {
            type: 'heartbeat',
            sessions: calculateMarketSessions(),
            feedHealth: marketDataProvider.getGatewayHealth(),
            timestamp: Date.now(),
          });
        }
      } catch {
        clients.delete(client);
      }
    }
  }, 15000);
  heartbeatInterval.unref?.();

  const onUpgrade = (request: http.IncomingMessage, socket: any, head: Buffer) => {
    try {
      const host = request.headers.host || 'localhost';
      const parsed = new URL(request.url || '/', `http://${host}`);
      if (parsed.pathname !== '/ws/market') {
        return; // Do NOT destroy socket — allow Vite HMR or other upgrade handlers
      }
      if (clients.size >= MAX_WS_CLIENTS) {
        socket.write('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }

      wss.handleUpgrade(request, socket, head, ws => {
        wss.emit('connection', ws, request, parsed);
      });
    } catch {
      socket.destroy();
    }
  };

  server.on('upgrade', onUpgrade);

  wss.on('connection', (ws: WebSocket, _req: http.IncomingMessage, parsedUrl?: URL) => {
    const modeParam = parsedUrl?.searchParams.get('mode')?.toUpperCase();
    const mode: DataMode = modeParam === 'DEMO' ? 'DEMO' : 'LIVE';
    const symbolsParam = parsedUrl?.searchParams.get('symbols');
    const symbolSet =
      symbolsParam && symbolsParam.trim().length > 0
        ? new Set(
            symbolsParam
              .split(',')
              .map(s => s.trim().toUpperCase())
              .filter(Boolean)
          )
        : null;

    const session: ClientSession = {
      ws,
      mode,
      symbols: symbolSet && symbolSet.size > 0 ? symbolSet : null,
      isAlive: true,
      connectedAt: Date.now(),
    };

    clients.add(session);
    totalConnectionsServed++;

    sendSnapshot(session);

    ws.on('pong', () => {
      session.isAlive = true;
    });

    ws.on('message', raw => {
      session.isAlive = true;
      try {
        const msg = JSON.parse(String(raw));
        if (!msg || typeof msg !== 'object') return;

        if (msg.type === 'ping') {
          const clientTs = typeof msg.ts === 'number' && Number.isFinite(msg.ts) ? msg.ts : Date.now();
          sendSafe(session, { type: 'pong', ts: clientTs, serverTs: Date.now() });
          return;
        }

        if (msg.type === 'subscribe') {
          if (msg.mode === 'DEMO' || msg.mode === 'LIVE') {
            session.mode = msg.mode;
          }
          if (Array.isArray(msg.symbols)) {
            const nextSyms = msg.symbols
              .slice(0, 50)
              .map((s: unknown) => String(s || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, ''))
              .filter(Boolean);
            session.symbols = nextSyms.length > 0 ? new Set(nextSyms) : null;
          }
          sendSnapshot(session);
          return;
        }

        if (msg.type === 'unsubscribe' && Array.isArray(msg.symbols) && session.symbols) {
          for (const s of msg.symbols) {
            session.symbols.delete(String(s || '').trim().toUpperCase());
          }
          return;
        }

        if (msg.type === 'refresh') {
          marketDataProvider.forceRefresh().catch(() => {});
          sendSnapshot(session);
        }
      } catch {
        // Ignore malformed client frames
      }
    });

    ws.on('close', () => {
      clients.delete(session);
    });

    ws.on('error', () => {
      clients.delete(session);
    });
  });

  const controller: MarketWsController = {
    getStats: () => ({
      activeConnections: clients.size,
      totalConnectionsServed,
      totalMessagesSent,
      lastBroadcastAt: lastBroadcastMs,
      path: '/ws/market',
      transportReady: true,
    }),
    close: async () => {
      clearInterval(heartbeatInterval);
      if (pendingTimer) {
        clearTimeout(pendingTimer);
        pendingTimer = null;
      }
      marketDataProvider.off('quoteBatch', onQuoteBatch);
      server.off('upgrade', onUpgrade);
      for (const client of clients) {
        try {
          client.ws.close(1001, 'Server shutting down');
        } catch {
          // ignore
        }
      }
      clients.clear();
      await new Promise<void>(resolve => {
        wss.close(() => resolve());
      });
      if (activeController === controller) {
        activeController = null;
      }
    },
  };

  activeController = controller;
  return controller;
}
