import { auth, syncUserPushStatusToFirestore } from '../config/firebase';
import { syncFcmTokenForUser } from './fcmClient';
import { playNotificationChime } from './soundEngine';

export interface DevicePushStatus {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  subscribed: boolean;
  serviceWorkerReady: boolean;
  isIosSafariWithoutInstall: boolean;
  endpoint?: string;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isIosBrowserNotStandalone(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/i.test(ua);
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true;
  return isIos && !isStandalone;
}

export async function registerTributcalendServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    await navigator.serviceWorker.ready;
    return registration;
  } catch (err) {
    console.warn('Service worker registration warning:', err);
    return null;
  }
}

export async function getDevicePushStatus(): Promise<DevicePushStatus> {
  if (typeof window === 'undefined') {
    return {
      supported: false,
      permission: 'unsupported',
      subscribed: false,
      serviceWorkerReady: false,
      isIosSafariWithoutInstall: false,
    };
  }

  const isIosSafariWithoutInstall = isIosBrowserNotStandalone();
  const hasNotifications = 'Notification' in window;
  const hasSw = 'serviceWorker' in navigator;

  if (!hasNotifications || !hasSw) {
    return {
      supported: false,
      permission: hasNotifications ? Notification.permission : 'unsupported',
      subscribed: false,
      serviceWorkerReady: false,
      isIosSafariWithoutInstall,
    };
  }

  try {
    const existing = await navigator.serviceWorker.getRegistration('/');
    if (!existing) {
      return {
        supported: true,
        permission: Notification.permission,
        subscribed: false,
        serviceWorkerReady: false,
        isIosSafariWithoutInstall,
      };
    }

    let endpoint: string | undefined;
    let subscribed = false;
    if ('pushManager' in existing) {
      const sub = await existing.pushManager.getSubscription();
      if (sub) {
        subscribed = true;
        endpoint = sub.endpoint;
      }
    }
    return {
      supported: true,
      permission: Notification.permission,
      subscribed: subscribed || Notification.permission === 'granted',
      serviceWorkerReady: true,
      isIosSafariWithoutInstall,
      endpoint,
    };
  } catch {
    return {
      supported: true,
      permission: Notification.permission,
      subscribed: Notification.permission === 'granted',
      serviceWorkerReady: false,
      isIosSafariWithoutInstall,
    };
  }
}

async function getCurrentFirebaseIdToken(): Promise<string | null> {
  try {
    if (auth.currentUser) {
      return await auth.currentUser.getIdToken();
    }
  } catch {
    // ignore
  }
  return null;
}

export async function requestAndEnableDevicePush(userMeta: {
  uid: string;
  email: string;
  fullName?: string;
}): Promise<{ ok: boolean; subscribedToServer: boolean; message: string; status: DevicePushStatus }> {
  const iosNote = isIosBrowserNotStandalone();
  if (typeof window === 'undefined' || !('Notification' in window)) {
    const status = await getDevicePushStatus();
    return {
      ok: false,
      subscribedToServer: false,
      message: iosNote
        ? 'En iPhone/iPad agrega TRIBUTCALEND a tu Pantalla de Inicio (Compartir → Añadir a pantalla de inicio) para habilitar alertas Push nativas.'
        : 'Este navegador no soporta notificaciones Push nativas. Tus alertas seguirán llegando por Correo y WhatsApp.',
      status,
    };
  }

  let permission: NotificationPermission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }

  if (permission !== 'granted') {
    const status = await getDevicePushStatus();
    if (userMeta.uid && userMeta.uid !== 'admin-self') {
      void syncUserPushStatusToFirestore(userMeta.uid, {
        pushPermissionStatus: permission === 'denied' ? 'denied' : 'default',
        pushSubscribed: false,
        pushDeviceLabel: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 120) : '',
      });
    }
    return {
      ok: false,
      subscribedToServer: false,
      message:
        'Permiso de notificaciones bloqueado en el navegador. Actívalo desde el ícono del candado junto a la barra de direcciones.',
      status,
    };
  }

  const registration = await registerTributcalendServiceWorker();
  let subscribedToServer = false;

  try {
    if (registration && 'pushManager' in registration) {
      const keyRes = await fetch('/api/push/vapid-public-key');
      const keyData = await keyRes.json().catch(() => ({}));
      const vapidPublicKey = String(keyData?.publicKey || '').trim();

      if (vapidPublicKey) {
        let subscription = await registration.pushManager.getSubscription();
        if (!subscription) {
          subscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
          });
        }

        const idToken = await getCurrentFirebaseIdToken();
        const saveRes = await fetch('/api/push/subscribe', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
          },
          body: JSON.stringify({
            uid: userMeta.uid,
            email: userMeta.email,
            fullName: userMeta.fullName || '',
            subscription: subscription.toJSON(),
            deviceLabel: navigator.userAgent.slice(0, 120),
          }),
        });
        if (saveRes.ok) {
          subscribedToServer = true;
        }
      }
    }
  } catch (err) {
    console.warn('Web Push subscription sync warning:', err);
  }

  // Register FCM token in Firestore users/{uid}/fcmTokens/{tokenId} + server.ts
  let fcmSynced = false;
  try {
    const fcmRes = await syncFcmTokenForUser(userMeta);
    fcmSynced = fcmRes.ok;
  } catch {
    // non-fatal; Web Push VAPID stays active
  }

  // Send immediate confirmation push/local notification so user verifies it on this device
  playNotificationChime();
  await showLocalDevicePushNotification({
    title: 'TRIBUTCALEND · Alertas Activadas en este Dispositivo',
    body: 'Recibirás recordatorios oficiales y tus alertas personalizadas en tiempo real aquí, en tu correo y en WhatsApp.',
    tag: 'tributcalend-push-welcome',
    url: '/?section=vencimientos',
  });

  const status = await getDevicePushStatus();
  if (userMeta.uid && userMeta.uid !== 'admin-self') {
    void syncUserPushStatusToFirestore(userMeta.uid, {
      pushPermissionStatus: 'granted',
      pushSubscribed: subscribedToServer || fcmSynced || status.subscribed,
      pushDeviceLabel: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 120) : '',
      pushEndpoint: status.endpoint,
    });
  }
  return {
    ok: true,
    subscribedToServer: subscribedToServer || fcmSynced,
    message:
      subscribedToServer || fcmSynced
        ? '¡Alertas Push + FCM activadas y sincronizadas en este dispositivo!'
        : '¡Alertas nativas del navegador activadas en este dispositivo!',
    status,
  };
}

export async function showLocalDevicePushNotification(params: {
  title: string;
  body: string;
  tag?: string;
  url?: string;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  try {
    const registration = await registerTributcalendServiceWorker();
    if (registration) {
      await registration.showNotification(params.title, {
        body: params.body,
        icon: '/icons/icon-192x192.png',
        badge: '/icons/icon-192x192.png',
        tag: params.tag || `tributcalend-${Date.now()}`,
        requireInteraction: true,
        data: { url: params.url || '/?section=vencimientos' },
      });
      return true;
    }
  } catch {
    // fallback to window Notification constructor
  }

  try {
    new Notification(params.title, {
      body: params.body,
      icon: '/icons/icon-192x192.png',
      tag: params.tag || `tributcalend-${Date.now()}`,
    });
    return true;
  } catch {
    return false;
  }
}

export async function sendSelfTestPush(params: {
  uid: string;
  email: string;
  title?: string;
  body?: string;
}): Promise<{ ok: boolean; detail: string }> {
  const idToken = await getCurrentFirebaseIdToken();
  try {
    const res = await fetch('/api/push/test-self', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
      },
      body: JSON.stringify(params),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.delivered > 0) {
      return { ok: true, detail: `Push real enviado desde servidor (${data.delivered} dispositivo(s)).` };
    }
  } catch {
    // fallback to local notification
  }

  const localOk = await showLocalDevicePushNotification({
    title: params.title || 'TRIBUTCALEND · Prueba Push Real',
    body: params.body || 'Tu dispositivo está listo para recibir alertas tributarias oficiales y personalizadas.',
    tag: `tributcalend-test-${Date.now()}`,
  });
  return {
    ok: localOk,
    detail: localOk
      ? 'Notificación Push entregada localmente en este dispositivo.'
      : 'Activa primero el permiso de notificaciones en este dispositivo.',
  };
}
