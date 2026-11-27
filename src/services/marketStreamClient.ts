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

/**
 * Single-Connection Centralized Frontend Market Stream Client
 * Transport preference:
 *   1. Native WebSocket `/ws/market?mode=...` with heartbeat ping/pong & exponential backoff + jitter
 *   2. Automatic SSE fallback `/api/market/stream?mode=...` if WebSocket fails twice
 *   3. Controlled REST fallback via caller when offline/recovering
 */
export class MarketStreamClient {
  private mode: 'LIVE' | 'DEMO' = 'DEMO';
  private callbacks: MarketStreamCallbacks;
  private ws: WebSocket | null = null;
  private es: EventSource | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private retryCount = 0;
  private wsFailures = 0;
  private lastPingSentAt = 0;
  private lastMessageAt = 0;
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

  public reconnectNow() {
    if (this.disposed) return;
    this.retryCount = 0;
    this.wsFailures = 0;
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
      this.callbacks.onStatusChange('RECONNECTING', 'DISCONNECTED');
      return; // Wait for browser `online` recovery instead of burning timers offline
    }
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.retryCount = Math.min(this.retryCount + 1, 6);
    const base = Math.min(15000, 800 * Math.pow(2, this.retryCount - 1));
    const jitter = Math.floor(Math.random() * 450);
    this.reconnectTimer = setTimeout(() => {
      this.connect();
    }, base + jitter);
  }

  private connect() {
    if (this.disposed || typeof window === 'undefined') return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      this.callbacks.onStatusChange('RECONNECTING', 'DISCONNECTED');
      return;
    }

    const canUseWs = typeof WebSocket !== 'undefined' && this.wsFailures < 2;
    if (canUseWs) {
      this.connectWebSocket();
    } else if (typeof EventSource !== 'undefined') {
      this.connectSSE();
    } else {
      this.transport = 'POLLING';
      this.callbacks.onStatusChange('RECONNECTING', 'POLLING');
    }
  }

  private connectWebSocket() {
    this.teardownConnections();
    try {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws/market?mode=${this.mode}`;
      const ws = new WebSocket(wsUrl);
      this.ws = ws;
      let handledClose = false;

      const onDrop = () => {
        if (handledClose || this.disposed) return;
        handledClose = true;
        this.wsFailures++;
        this.teardownConnections();
        this.transport = 'DISCONNECTED';
        this.callbacks.onStatusChange('RECONNECTING', 'DISCONNECTED');
        this.scheduleReconnect();
      };

      ws.onopen = () => {
        this.retryCount = 0;
        this.wsFailures = 0;
        this.lastMessageAt = Date.now();
        this.transport = 'WEBSOCKET';
        this.callbacks.onStatusChange('CONNECTED', 'WEBSOCKET');

        this.heartbeatTimer = setInterval(() => {
          if (this.disposed || ws.readyState !== WebSocket.OPEN) return;
          // Watchdog if silent for >25s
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
          if (msg.type === 'pong') {
            const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now();
            const rtt = this.lastPingSentAt > 0 ? Math.max(1, Math.round(nowPerf - this.lastPingSentAt)) : undefined;
            this.callbacks.onData({ timestamp: msg.serverTs || Date.now() }, rtt);
            return;
          }
          this.callbacks.onData(msg);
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
      const es = new EventSource(`/api/market/stream?mode=${this.mode}`);
      this.es = es;

      const handlePayload = (e: MessageEvent) => {
        this.lastMessageAt = Date.now();
        try {
          const data = JSON.parse(e.data);
          this.callbacks.onData(data);
        } catch {
          // ignore
        }
      };

      es.addEventListener('snapshot', handlePayload);
      es.addEventListener('quote', handlePayload);
      es.addEventListener('tick', handlePayload);
      es.addEventListener('heartbeat', handlePayload);

      es.onopen = () => {
        this.retryCount = 0;
        this.transport = 'SSE';
        this.callbacks.onStatusChange('CONNECTED', 'SSE');
      };

      es.onerror = () => {
        this.teardownConnections();
        this.transport = 'DISCONNECTED';
        this.callbacks.onStatusChange('RECONNECTING', 'DISCONNECTED');
        // Retry WebSocket cleanly every few cycles
        if (this.retryCount >= 3) {
          this.wsFailures = 0;
        }
        this.scheduleReconnect();
      };
    } catch {
      this.scheduleReconnect();
    }
  }
}
