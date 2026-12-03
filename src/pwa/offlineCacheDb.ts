import { AISignal, CurrencyStrength, ForexPairQuote } from '../types/trading';

export interface CachedCandlesEntry {
  key: string;
  candles: any[];
  source: string;
  fetchedAt: number;
  savedAt: number;
}

export interface CachedMarketSnapshot {
  mode: 'LIVE' | 'DEMO';
  quotes: ForexPairQuote[];
  strengths: CurrencyStrength[];
  signals: AISignal[];
  savedAt: number;
}

const DB_NAME = 'ForexAI_Quantum_Cache_v1';
const DB_VERSION = 1;
const STORE_NAME = 'kv_store';
const MAX_CANDLE_ENTRIES = 36;

// Fast synchronous in-memory L1 mirror (survives component unmount & tab switching at 0ms)
const memoryCandles = new Map<string, CachedCandlesEntry>();
const memorySnapshots = new Map<string, CachedMarketSnapshot>();
let dbPromise: Promise<IDBDatabase | null> | null = null;

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise(resolve => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openCacheDb();
  if (!db) return null;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function setMemoryCandleLru(cacheKey: string, entry: CachedCandlesEntry) {
  if (memoryCandles.has(cacheKey)) {
    memoryCandles.delete(cacheKey);
  }
  memoryCandles.set(cacheKey, entry);
  if (memoryCandles.size > MAX_CANDLE_ENTRIES) {
    const oldestKey = memoryCandles.keys().next().value;
    if (oldestKey) memoryCandles.delete(oldestKey);
  }
}

export function getMemoryCachedCandles(symbol: string, timeframe: string): CachedCandlesEntry | null {
  const key = `${symbol.toUpperCase()}_${timeframe.toUpperCase()}`;
  return memoryCandles.get(key) || null;
}

export async function getPersistedCandles(symbol: string, timeframe: string): Promise<CachedCandlesEntry | null> {
  const key = `${symbol.toUpperCase()}_${timeframe.toUpperCase()}`;
  const mem = memoryCandles.get(key);
  if (mem && Array.isArray(mem.candles) && mem.candles.length > 0) {
    return mem;
  }

  const persisted = await idbGet<CachedCandlesEntry>(`candles:${key}`);
  if (persisted && Array.isArray(persisted.candles) && persisted.candles.length > 0) {
    setMemoryCandleLru(key, persisted);
    return persisted;
  }
  return null;
}

export async function persistCandles(
  symbol: string,
  timeframe: string,
  candles: any[],
  source: string,
  fetchedAt = Date.now()
): Promise<void> {
  if (!Array.isArray(candles) || candles.length === 0) return;
  const key = `${symbol.toUpperCase()}_${timeframe.toUpperCase()}`;
  const entry: CachedCandlesEntry = {
    key,
    candles: candles.slice(-260),
    source,
    fetchedAt,
    savedAt: Date.now(),
  };
  setMemoryCandleLru(key, entry);
  await idbSet(`candles:${key}`, entry);
}

/**
 * Ensures hydrated offline/cached quotes are strictly tagged as STALE & non-authoritative
 * so live real-money execution can NEVER run against cached offline prices.
 */
export function sanitizeCachedQuotesForHydration(quotes: ForexPairQuote[]): ForexPairQuote[] {
  return (quotes || [])
    .filter(q => q && typeof q.bid === 'number' && q.bid > 0 && typeof q.ask === 'number' && q.ask > 0)
    .map(q => ({
      ...q,
      feedStatus: 'STALE',
      connectionStatus: 'RECONNECTING',
      isAuthoritativeExecutionPrice: false,
    }));
}

export async function getPersistedMarketSnapshot(mode: 'LIVE' | 'DEMO'): Promise<CachedMarketSnapshot | null> {
  const mem = memorySnapshots.get(mode);
  if (mem) return mem;

  const idbVal = await idbGet<CachedMarketSnapshot>(`market_snapshot:${mode}`);
  if (idbVal && Array.isArray(idbVal.quotes)) {
    const safe: CachedMarketSnapshot = {
      ...idbVal,
      quotes: sanitizeCachedQuotesForHydration(idbVal.quotes),
    };
    memorySnapshots.set(mode, safe);
    return safe;
  }
  return null;
}

export async function persistMarketSnapshot(snapshot: CachedMarketSnapshot): Promise<void> {
  if (!snapshot || !Array.isArray(snapshot.quotes) || snapshot.quotes.length === 0) return;
  memorySnapshots.set(snapshot.mode, snapshot);
  await idbSet(`market_snapshot:${snapshot.mode}`, snapshot);
}
