import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { PushNotifications } from '@capacitor/push-notifications';

let initialized = false;
export const FCM_TOKEN_STORAGE_KEY = 'tc_fcm_token_v1';

function dispatchOpenFromData(data?: Record<string, unknown>) {
  if (!data) return;
  const newsId = typeof data.newsId === 'string' ? data.newsId : undefined;
  const section = typeof data.section === 'string' ? data.section : undefined;
  if (newsId) {
    window.dispatchEvent(new CustomEvent('tc:open-news', { detail: { newsId } }));
  } else if (section) {
    window.dispatchEvent(new CustomEvent('tc:navigate-section', { detail: { section } }));
  }
}

export async function initPushAndDeepLinks(): Promise<void> {
  if (initialized || !Capacitor.isNativePlatform()) return;
  initialized = true;

  try {
    await LocalNotifications.addListener('localNotificationActionPerformed', (ev) => {
      dispatchOpenFromData((ev.notification?.extra ?? {}) as Record<string, unknown>);
    });
  } catch { /* ignore */ }

  try {
    const perm = await PushNotifications.checkPermissions();
    if (perm.receive === 'prompt') {
      await PushNotifications.requestPermissions();
    }
    await PushNotifications.addListener('registration', (token) => {
      try { localStorage.setItem(FCM_TOKEN_STORAGE_KEY, token.value); } catch { /* ignore */ }
    });
    await PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
      const data = (action.notification?.data ?? {}) as Record<string, unknown>;
      dispatchOpenFromData(data);
    });
    await PushNotifications.register();
  } catch { /* ignore */ }
}