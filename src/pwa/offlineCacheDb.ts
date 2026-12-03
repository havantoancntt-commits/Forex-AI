import { AISignal, CurrencyStrength, ForexPairQuote } from '../types/trading';

export interface CachedCandlesEntry {
  key: string;
  candles: any[];
  source: string;
  fetchedAt: number;
  savedAt: number;
  schemaVersion?: number;
  expiresAt?: number;
}

export interface CachedMarketSnapshot {
  mode: 'LIVE' | 'DEMO';
  quotes: ForexPairQuote[];
  strengths: CurrencyStrength[];
  signals: AISignal[];
  savedAt: number;
  schemaVersion?: number;
  expiresAt?: number;
}

const DB_NAME = 'ForexAI_Quantum_Cache_v1';
const DB_VERSION = 2;
const CACHE_SCHEMA_VERSION = 2;
const STORE_NAME = 'kv_store';
const MAX_CANDLE_ENTRIES = 36;
const CANDLES_TTL_MS = 30 * 60 * 1000; // 30 minutes
const SNAPSHOT_TTL_MS = 15 * 60 * 1000; // 15 minutes

// Fast synchronous in-memory L1 mirror (survives component unmount & tab switching at 0ms)
const memoryCandles = new Map<string, CachedCandlesEntry>();
const memorySnapshots = new Map<string, CachedMarketSnapshot>();
let dbPromise: Promise<IDBDatabase | null> | null = null;

function isExpired(entry: { expiresAt?: number; savedAt?: number } | null | undefined, maxAgeMs: number): boolean {
  if (!entry) return true;
  const now = Date.now();
  if (typeof entry.expiresAt === 'number' && entry.expiresAt > 0) {
    return now > entry.expiresAt;
  }
  if (typeof entry.savedAt === 'number' && entry.savedAt > 0) {
    return now - entry.savedAt > maxAgeMs;
  }
  return true;
}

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
        } else {
          // Schema bump: purge legacy unversioned entries cleanly inside upgrade tx
          try {
            const upgradeTx = req.transaction;
            upgradeTx?.objectStore(STORE_NAME).clear();
          } catch {
            // ignore
          }
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
      req.onblocked = () => resolve(null);
    } catch {
      dbPromise = null;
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

async function idbDelete(key: string): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbPruneOldestCandles(db: IDBDatabase, keepLimit = Math.floor(MAX_CANDLE_ENTRIES / 2)): Promise<void> {
  return new Promise(resolve => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.openCursor();
      const candleKeys: Array<{ key: IDBValidKey; savedAt: number }> = [];
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          const keyStr = String(cursor.key);
          if (keyStr.startsWith('candles:')) {
            const val = cursor.value as CachedCandlesEntry | undefined;
            candleKeys.push({ key: cursor.key, savedAt: Number(val?.savedAt || 0) });
          }
          cursor.continue();
        } else {
          candleKeys.sort((a, b) => a.savedAt - b.savedAt);
          const toRemove = Math.max(0, candleKeys.length - keepLimit);
          for (let i = 0; i < toRemove; i++) {
            store.delete(candleKeys[i].key);
          }
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  const writeOnce = (): Promise<'OK' | 'QUOTA' | 'ERR'> =>
    new Promise(resolve => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.put(value, key);
        tx.oncomplete = () => resolve('OK');
        tx.onerror = () => {
          const errName = (tx.error as any)?.name || '';
          resolve(errName === 'QuotaExceededError' ? 'QUOTA' : 'ERR');
        };
      } catch (e: any) {
        resolve(e?.name === 'QuotaExceededError' ? 'QUOTA' : 'ERR');
      }
    });

  const outcome = await writeOnce();
  if (outcome === 'QUOTA') {
    await idbPruneOldestCandles(db, 10);
    await writeOnce();
  }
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
  const mem = memoryCandles.get(key);
  if (!mem) return null;
  if (mem.schemaVersion !== CACHE_SCHEMA_VERSION || isExpired(mem, CANDLES_TTL_MS)) {
    memoryCandles.delete(key);
    return null;
  }
  return mem;
}

export async function getPersistedCandles(symbol: string, timeframe: string): Promise<CachedCandlesEntry | null> {
  const key = `${symbol.toUpperCase()}_${timeframe.toUpperCase()}`;
  const mem = getMemoryCachedCandles(symbol, timeframe);
  if (mem && Array.isArray(mem.candles) && mem.candles.length > 0) {
    return mem;
  }

  const persisted = await idbGet<CachedCandlesEntry>(`candles:${key}`);
  if (persisted && Array.isArray(persisted.candles) && persisted.candles.length > 0) {
    if (persisted.schemaVersion !== CACHE_SCHEMA_VERSION || isExpired(persisted, CANDLES_TTL_MS)) {
      await idbDelete(`candles:${key}`);
      return null;
    }
    setMemoryCandleLru(key, persisted);
    return persisted;
  }
  if (persisted) {
    await idbDelete(`candles:${key}`);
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
  const now = Date.now();
  const key = `${symbol.toUpperCase()}_${timeframe.toUpperCase()}`;
  const entry: CachedCandlesEntry = {
    key,
    candles: candles.slice(-260),
    source,
    fetchedAt,
    savedAt: now,
    schemaVersion: CACHE_SCHEMA_VERSION,
    expiresAt: now + CANDLES_TTL_MS,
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
  if (mem) {
    if (mem.schemaVersion === CACHE_SCHEMA_VERSION && !isExpired(mem, SNAPSHOT_TTL_MS)) {
      return mem;
    }
    memorySnapshots.delete(mode);
  }

  const idbVal = await idbGet<CachedMarketSnapshot>(`market_snapshot:${mode}`);
  if (idbVal && Array.isArray(idbVal.quotes)) {
    if (idbVal.schemaVersion !== CACHE_SCHEMA_VERSION || isExpired(idbVal, SNAPSHOT_TTL_MS)) {
      await idbDelete(`market_snapshot:${mode}`);
      return null;
    }
    const safe: CachedMarketSnapshot = {
      ...idbVal,
      quotes: sanitizeCachedQuotesForHydration(idbVal.quotes),
    };
    memorySnapshots.set(mode, safe);
    return safe;
  }
  if (idbVal) {
    await idbDelete(`market_snapshot:${mode}`);
  }
  return null;
}

export async function persistMarketSnapshot(snapshot: CachedMarketSnapshot): Promise<void> {
  if (!snapshot || !Array.isArray(snapshot.quotes) || snapshot.quotes.length === 0) return;
  const now = snapshot.savedAt || Date.now();
  const versionedSnapshot: CachedMarketSnapshot = {
    ...snapshot,
    savedAt: now,
    schemaVersion: CACHE_SCHEMA_VERSION,
    expiresAt: now + SNAPSHOT_TTL_MS,
  };
  memorySnapshots.set(snapshot.mode, versionedSnapshot);
  await idbSet(`market_snapshot:${snapshot.mode}`, versionedSnapshot);
}
