export type TabSyncMessageType =
  | 'MARKET_TICK_BATCH'
  | 'ACCOUNT_SYNC_UPDATE'
  | 'AUTH_TOKEN_SYNC';

export interface TabSyncEnvelope<T = any> {
  type: TabSyncMessageType;
  senderId: string;
  sentAt: number;
  payload: T;
}

const CHANNEL_NAME = 'forexai_quantum_sync_v1';
const STORAGE_FALLBACK_KEY = 'forexai_tab_sync_event';

function generateTabId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `tab_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Cross-Tab / Cross-Window PWA Real-Time Synchronization Bus
 * Uses BroadcastChannel API with automatic localStorage storage-event fallback.
 */
export class TabSyncChannel {
  private readonly tabId = generateTabId();
  private channel: BroadcastChannel | null = null;
  private listeners = new Set<(env: TabSyncEnvelope) => void>();
  private storageListener: ((e: StorageEvent) => void) | null = null;

  constructor() {
    this.init();
  }

  private init() {
    if (typeof window === 'undefined') return;

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.channel = new BroadcastChannel(CHANNEL_NAME);
        this.channel.onmessage = (event: MessageEvent) => {
          const env = event.data as TabSyncEnvelope;
          if (!env || env.senderId === this.tabId) return;
          this.dispatch(env);
        };
        return;
      } catch {
        this.channel = null;
      }
    }

    // Fallback for environments without BroadcastChannel
    this.storageListener = (e: StorageEvent) => {
      if (e.key !== STORAGE_FALLBACK_KEY || !e.newValue) return;
      try {
        const env = JSON.parse(e.newValue) as TabSyncEnvelope;
        if (!env || env.senderId === this.tabId) return;
        this.dispatch(env);
      } catch {
        // ignore malformed payload
      }
    };
    window.addEventListener('storage', this.storageListener);
  }

  private dispatch(env: TabSyncEnvelope) {
    for (const cb of this.listeners) {
      try {
        cb(env);
      } catch {
        // keep other listeners safe
      }
    }
  }

  public getTabId(): string {
    return this.tabId;
  }

  public publish<T = any>(type: TabSyncMessageType, payload: T): void {
    const env: TabSyncEnvelope<T> = {
      type,
      senderId: this.tabId,
      sentAt: Date.now(),
      payload,
    };

    if (this.channel) {
      try {
        this.channel.postMessage(env);
        return;
      } catch {
        // fall through
      }
    }

    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(STORAGE_FALLBACK_KEY, JSON.stringify(env));
      } catch {
        // ignore storage quota errors
      }
    }
  }

  public subscribe(listener: (env: TabSyncEnvelope) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public dispose() {
    this.listeners.clear();
    if (this.channel) {
      try {
        this.channel.close();
      } catch {
        // ignore
      }
      this.channel = null;
    }
    if (this.storageListener && typeof window !== 'undefined') {
      window.removeEventListener('storage', this.storageListener);
      this.storageListener = null;
    }
  }
}

export const tabSyncChannel = new TabSyncChannel();
