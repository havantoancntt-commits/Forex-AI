export type MarketTransportKind = 'WEBSOCKET' | 'SSE' | 'POLLING' | 'DISCONNECTED';

export interface MarketStreamPayload {
  type?: string;
  dataMode?: 'LIVE' | 'DEMO';
  quotes?: Record<string, any>;
  demoQuotes?: Record<string, any>;
  strengths?: any;
  sessions?: any;
  signals?: any[];
  news?: any[];
  feedHealth?: any;
  timestamp?: number;
}

export interface MarketStreamCallbacks {
  onData: (payload: MarketStreamPayload, rttMs?: number) => void;
  onStatusChange: (status: 'CONNECTED' | 'RECONNECTING' | 'ERROR', transport: MarketTransportKind) => void;
}

const WS_HANDSHAKE_TIMEOUT_MS = 2800;
const SSE_HANDSHAKE_TIMEOUT_MS = 4000;
const SSE_SILENT_WATCHDOG_MS = 20000;
const WS_PROBE_FROM_FALLBACK_MS = 25000;

/**
 * Single-Connection Centralized Frontend Market Stream Client
 * Transport degradation ladder:
 *   1. Native WebSocket `/ws/market?mode=...` (with handshake timeout + immediate RTT ping + heartbeat watchdog)
 *   2. Automatic SSE fallback `/api/market/stream?mode=...` (with handshake timeout + handshake RTT + idle watchdog)
 *   3. Controlled Polling transport mode (with periodic WS upgrade probe)
 */
export class MarketStreamClient {
  private mode: 'LIVE' | 'DEMO' = 'DEMO';
  private callbacks: MarketStreamCallbacks;
  private ws: WebSocket | null = null;
  private es: EventSource | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private handshakeTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private retryCount = 0;
  private wsFailures = 0;
  private sseFailures = 0;
  private lastPingSentAt = 0;
  private lastMessageAt = 0;
  private lastWsAttemptAt = 0;
  private disposed = false;
  private transport: MarketTransportKind = 'DISCONNECTED';

  constructor(mode: 'LIVE' | 'DEMO', callbacks: MarketStreamCallbacks) {
    this.mode = mode;
    this.callbacks = callbacks;
  }

  public start() {
    this.disposed = false;
    this.connect();
  }

  public setMode(mode: 'LIVE' | 'DEMO') {
    if (this.mode === mode) return;
    this.mode = mode;

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify({ type: 'subscribe', mode }));
        return;
      } catch {
        // Fall through to reconnect cleanly
      }
    }
    this.reconnectNow();
  }

  public isWsOpen(): boolean {
    return Boolean(this.ws && this.ws.readyState === WebSocket.OPEN);
  }

  public ensureConnected() {
    if (this.disposed) return;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.lastPingSentAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
        this.ws.send(JSON.stringify({ type: 'ping', ts: Date.now() }));
      } catch {
        // fallback to reconnect if send throws
      }
      return;
    }
    if (this.es && this.es.readyState === EventSource.OPEN && this.transport === 'SSE') {
      return;
    }
    if (this.transport === 'POLLING' && Date.now() - this.lastWsAttemptAt < WS_PROBE_FROM_FALLBACK_MS) {
      return;
    }
    this.reconnectNow();
  }

  public reconnectNow() {
    if (this.disposed) return;
    this.retryCount = 0;
    this.wsFailures = 0;
    this.sseFailures = 0;
    this.teardownConnections();
    this.connect();
  }

  public requestRefresh() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify({ type: 'refresh' }));
      } catch {
        // ignore
      }
    }
  }

  public getTransport(): MarketTransportKind {
    return this.transport;
  }

  public getStats() {
    return {
      transport: this.transport,
      wsOpen: this.isWsOpen(),
      wsFailures: this.wsFailures,
      sseFailures: this.sseFailures,
      retryCount: this.retryCount,
      lastMessageAt: this.lastMessageAt,
    };
  }

  public dispose() {
    this.disposed = true;
    this.teardownConnections();
    this.transport = 'DISCONNECTED';
  }

  private teardownConnections() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.handshakeTimer) {
      clearTimeout(this.handshakeTimer);
      this.handshakeTimer = null;
    }
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.onopen = null;
        this.ws.onmessage = null;
        this.ws.onerror = null;
        this.ws.onclose = null;
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    if (this.es) {
      try {
        this.es.onopen = null;
        this.es.onerror = null;
        this.es.close();
      } catch {
        // ignore
      }
      this.es = null;
    }
  }

  private scheduleReconnect() {
    if (this.disposed) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      this.transport = 'DISCONNECTED';
      this.callbacks.onStatusChange('RECONNECTING', 'DISCONNECTED');
      return;
    }
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.retryCount = Math.min(this.retryCount + 1, 6);
    const base = Math.min(15000, 600 * Math.pow(2, this.retryCount - 1));
    const jitter = Math.floor(Math.random() * 350);
    this.reconnectTimer = setTimeout(() => {
      this.connect();
    }, base + jitter);
  }

  private connect() {
    if (this.disposed || typeof window === 'undefined') return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      this.transport = 'DISCONNECTED';
      this.callbacks.onStatusChange('RECONNECTING', 'DISCONNECTED');
      return;
    }

    const canUseWs = typeof WebSocket !== 'undefined' && this.wsFailures < 2;
    const canUseSse = typeof EventSource !== 'undefined' && this.sseFailures < 2;

    if (canUseWs) {
      this.connectWebSocket();
    } else if (canUseSse) {
      this.connectSSE();
    } else {
      this.activatePollingFallback();
    }
  }

  private activatePollingFallback() {
    this.teardownConnections();
    this.transport = 'POLLING';
    this.callbacks.onStatusChange('CONNECTED', 'POLLING');

    // Periodically attempt clean upgrade back to WebSocket
    this.reconnectTimer = setTimeout(() => {
      if (this.disposed) return;
      this.wsFailures = 0;
      this.sseFailures = 0;
      this.connect();
    }, WS_PROBE_FROM_FALLBACK_MS);
  }

  private connectWebSocket() {
    this.teardownConnections();
    this.lastWsAttemptAt = Date.now();
    try {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws/market?mode=${this.mode}`;
      const connectStartedPerf = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const ws = new WebSocket(wsUrl);
      this.ws = ws;
      let handledClose = false;
      let opened = false;
      let firstSnapshotRttSent = false;

      const onDrop = () => {
        if (handledClose || this.disposed) return;
        handledClose = true;
        this.wsFailures++;
        this.teardownConnections();
        // Fast-fail directly to SSE if the initial WS handshake couldn't complete (common on strict mobile proxies)
        if ((!opened || this.wsFailures >= 2) && typeof EventSource !== 'undefined') {
          this.connectSSE();
          return;
        }
        this.transport = 'DISCONNECTED';
        this.callbacks.onStatusChange('RECONNECTING', 'DISCONNECTED');
        this.scheduleReconnect();
      };

      // Fail fast on stalled mobile/proxy WS handshakes
      this.handshakeTimer = setTimeout(() => {
        if (!opened && !handledClose) {
          onDrop();
        }
      }, WS_HANDSHAKE_TIMEOUT_MS);

      ws.onopen = () => {
        opened = true;
        if (this.handshakeTimer) {
          clearTimeout(this.handshakeTimer);
          this.handshakeTimer = null;
        }
        this.retryCount = 0;
        this.wsFailures = 0;
        this.sseFailures = 0;
        this.lastMessageAt = Date.now();
        this.transport = 'WEBSOCKET';
        this.callbacks.onStatusChange('CONNECTED', 'WEBSOCKET');

        // Measure genuine WS RTT immediately instead of leaving latency at 0ms for 10 seconds
        try {
          this.lastPingSentAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
          ws.send(JSON.stringify({ type: 'ping', ts: Date.now() }));
        } catch {
          // ignore
        }

        this.heartbeatTimer = setInterval(() => {
          if (this.disposed || ws.readyState !== WebSocket.OPEN) return;
          if (Date.now() - this.lastMessageAt > 25000) {
            onDrop();
            return;
          }
          try {
            this.lastPingSentAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
            ws.send(JSON.stringify({ type: 'ping', ts: Date.now() }));
          } catch {
            onDrop();
          }
        }, 10000);
      };

      ws.onmessage = event => {
        this.lastMessageAt = Date.now();
        try {
          const msg = JSON.parse(String(event.data));
          if (!msg || typeof msg !== 'object') return;
          const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now();
          if (msg.type === 'pong') {
            const rtt = this.lastPingSentAt > 0 ? Math.max(1, Math.round(nowPerf - this.lastPingSentAt)) : undefined;
            this.callbacks.onData({ timestamp: msg.serverTs || Date.now() }, rtt);
            return;
          }
          let initialRtt: number | undefined;
          if (!firstSnapshotRttSent) {
            firstSnapshotRttSent = true;
            initialRtt = Math.max(1, Math.round(nowPerf - connectStartedPerf));
          }
          this.callbacks.onData(msg, initialRtt);
        } catch {
          // ignore malformed frame
        }
      };

      ws.onerror = () => onDrop();
      ws.onclose = () => onDrop();
    } catch {
      this.wsFailures++;
      this.scheduleReconnect();
    }
  }

  private connectSSE() {
    this.teardownConnections();
    try {
      const sseConnectStartedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const es = new EventSource(`/api/market/stream?mode=${this.mode}`);
      this.es = es;
      let opened = false;
      let handledDrop = false;
      let firstEventRttReported = false;

      const onSseDrop = () => {
        if (handledDrop || this.disposed) return;
        handledDrop = true;
        this.sseFailures++;
        this.teardownConnections();
        if (!opened || this.sseFailures >= 2) {
          this.activatePollingFallback();
          return;
        }
        this.transport = 'DISCONNECTED';
        this.callbacks.onStatusChange('RECONNECTING', 'DISCONNECTED');
        this.scheduleReconnect();
      };

      this.handshakeTimer = setTimeout(() => {
        if (!opened && !handledDrop) {
          onSseDrop();
        }
      }, SSE_HANDSHAKE_TIMEOUT_MS);

      const handlePayload = (e: MessageEvent) => {
        this.lastMessageAt = Date.now();
        if (!opened) {
          opened = true;
          if (this.handshakeTimer) {
            clearTimeout(this.handshakeTimer);
            this.handshakeTimer = null;
          }
        }
        try {
          const data = JSON.parse(e.data);
          let rttMs: number | undefined;
          if (!firstEventRttReported) {
            firstEventRttReported = true;
            const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now();
            rttMs = Math.max(1, Math.round(nowPerf - sseConnectStartedAt));
          }
          this.callbacks.onData(data, rttMs);
        } catch {
          // ignore
        }
      };

      es.addEventListener('snapshot', handlePayload);
      es.addEventListener('quote', handlePayload);
      es.addEventListener('tick', handlePayload);
      es.addEventListener('heartbeat', handlePayload);

      es.onopen = () => {
        opened = true;
        if (this.handshakeTimer) {
          clearTimeout(this.handshakeTimer);
          this.handshakeTimer = null;
        }
        this.retryCount = 0;
        this.sseFailures = 0;
        this.lastMessageAt = Date.now();
        this.transport = 'SSE';
        this.callbacks.onStatusChange('CONNECTED', 'SSE');

        // Silent SSE watchdog
        this.heartbeatTimer = setInterval(() => {
          if (this.disposed) return;
          if (Date.now() - this.lastMessageAt > SSE_SILENT_WATCHDOG_MS) {
            onSseDrop();
          }
        }, 5000);
      };

      es.onerror = () => onSseDrop();
    } catch {
      this.sseFailures++;
      this.activatePollingFallback();
    }
  }
}
