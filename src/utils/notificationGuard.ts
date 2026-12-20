import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { initNativePushNotifications } from './nativePush';

export interface NotificationPermissionCheck {
  granted: boolean;
  platform: 'android' | 'web';
  state: 'granted' | 'denied' | 'prompt';
}

export async function checkNotificationsStatus(): Promise<NotificationPermissionCheck> {
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    try {
      const perm = await LocalNotifications.checkPermissions();
      const state = perm.display === 'granted' ? 'granted' : perm.display === 'denied' ? 'denied' : 'prompt';
      return {
        granted: state === 'granted',
        platform: 'android',
        state,
      };
    } catch {
      return { granted: false, platform: 'android', state: 'prompt' };
    }
  }

  if (typeof window !== 'undefined' && 'Notification' in window) {
    const p = window.Notification.permission;
    const state = p === 'granted' ? 'granted' : p === 'denied' ? 'denied' : 'prompt';
    return {
      granted: state === 'granted',
      platform: 'web',
      state,
    };
  }

  return { granted: true, platform: 'web', state: 'granted' };
}

export async function requestAndActivateNotifications(): Promise<NotificationPermissionCheck> {
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    try {
      const perm = await LocalNotifications.requestPermissions();
      const granted = perm.display === 'granted';
      if (granted) {
        await initNativePushNotifications();
      }
      return {
        granted,
        platform: 'android',
        state: granted ? 'granted' : 'denied',
      };
    } catch {
      return { granted: false, platform: 'android', state: 'denied' };
    }
  }

  if (typeof window !== 'undefined' && 'Notification' in window) {
    try {
      const res = await window.Notification.requestPermission();
      return {
        granted: res === 'granted',
        platform: 'web',
        state: res === 'granted' ? 'granted' : res === 'denied' ? 'denied' : 'prompt',
      };
    } catch {
      return { granted: false, platform: 'web', state: 'denied' };
    }
  }

  return { granted: true, platform: 'web', state: 'granted' };
}