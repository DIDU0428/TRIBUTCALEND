import { getApp, getApps } from 'firebase/app';

export async function logAppEvent(
  eventName: string,
  params?: Record<string, string | number | boolean>
): Promise<void> {
  if (typeof window === 'undefined' || getApps().length === 0) return;
  try {
    const { getAnalytics, isSupported, logEvent } = await import('firebase/analytics');
    const supported = await isSupported();
    if (!supported) return;
    const analytics = getAnalytics(getApp());
    logEvent(analytics, eventName, params);
  } catch {
    // Nunca interrumpir la app si Analytics esta bloqueado o sin red
  }
}