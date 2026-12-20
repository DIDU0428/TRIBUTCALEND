const CACHE_PREFIX = 'tc_offline_v1_';

interface CacheEnvelope<T> {
  savedAt: number;
  ttlMs: number;
  data: T;
}

export function setOfflineCache<T>(key: string, data: T, ttlMinutes = 720): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: CacheEnvelope<T> = {
      savedAt: Date.now(),
      ttlMs: Math.max(1, ttlMinutes) * 60 * 1000,
      data,
    };
    window.localStorage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify(payload));
  } catch {
    // Almacenamiento lleno o bloqueado: ignorar sin romper la app
  }
}

export function getOfflineCache<T>(key: string, allowStaleWhenOffline = true): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const envelope = JSON.parse(raw) as CacheEnvelope<T>;
    if (!envelope || typeof envelope.savedAt !== 'number') return null;
    const isExpired = Date.now() - envelope.savedAt > envelope.ttlMs;
    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
    if (isExpired && !(allowStaleWhenOffline && isOffline)) return null;
    return envelope.data;
  } catch {
    return null;
  }
}

export function clearOfflineCacheKey(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(`${CACHE_PREFIX}${key}`);
  } catch {
    // ignorar
  }
}