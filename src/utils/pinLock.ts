const PIN_HASH_KEY = 'tc_security_pin_hash_v1';
const PIN_ENABLED_KEY = 'tc_security_pin_enabled_v1';

async function hashPin(pin: string): Promise<string> {
  const clean = pin.replace(/[^0-9]/g, '');
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(`TRIBUTCALEND_PIN_SALT_V1:${clean}`);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministico si WebView antiguo no expone crypto.subtle
  let h = 2166136261;
  const s = `TRIBUTCALEND_PIN_SALT_V1:${clean}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv_${(h >>> 0).toString(16)}`;
}

export function isPinLockEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return (
      window.localStorage.getItem(PIN_ENABLED_KEY) === '1' &&
      Boolean(window.localStorage.getItem(PIN_HASH_KEY))
    );
  } catch {
    return false;
  }
}

export async function enablePinLock(pin: string): Promise<boolean> {
  const clean = pin.replace(/[^0-9]/g, '');
  if (clean.length !== 4 || typeof window === 'undefined') return false;
  try {
    const hash = await hashPin(clean);
    window.localStorage.setItem(PIN_HASH_KEY, hash);
    window.localStorage.setItem(PIN_ENABLED_KEY, '1');
    return true;
  } catch {
    return false;
  }
}

export async function verifyPinLock(pin: string): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  try {
    const stored = window.localStorage.getItem(PIN_HASH_KEY);
    if (!stored) return false;
    const candidate = await hashPin(pin);
    return candidate === stored;
  } catch {
    return false;
  }
}

export function disablePinLock(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(PIN_HASH_KEY);
    window.localStorage.removeItem(PIN_ENABLED_KEY);
  } catch {
    // ignorar
  }
}