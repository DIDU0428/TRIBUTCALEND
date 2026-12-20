import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';

export const NATIVE_FCM_TOKEN_KEY = 'tc_fcm_native_token';

export function getStoredNativeFcmToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(NATIVE_FCM_TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function initNativePushNotifications(
  onToken?: (token: string) => void
): Promise<string | null> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') {
    return null;
  }

  try {
    let perm = await PushNotifications.checkPermissions();
    if (perm.receive === 'prompt') {
      perm = await PushNotifications.requestPermissions();
    }
    if (perm.receive !== 'granted') {
      return null;
    }

    await PushNotifications.addListener('registration', (token) => {
      try {
        window.localStorage.setItem(NATIVE_FCM_TOKEN_KEY, token.value);
      } catch {
        // ignorar
      }
      if (onToken) onToken(token.value);
    });

    await PushNotifications.addListener('registrationError', (err) => {
      console.warn('Error registro FCM nativo:', err);
    });

    await PushNotifications.register();
    return getStoredNativeFcmToken();
  } catch (err) {
    console.warn('No se pudo inicializar Push FCM nativo:', err);
    return null;
  }
}