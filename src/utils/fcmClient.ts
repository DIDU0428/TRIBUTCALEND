import { getMessaging, getToken, isSupported, onMessage, type MessagePayload } from 'firebase/messaging';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import app, { auth, db } from '../config/firebase';
import { registerTributcalendServiceWorker } from './webPushClient';
import { playNotificationChime } from './soundEngine';

export interface FcmRegistrationResult {
  ok: boolean;
  token?: string;
  platform: 'android' | 'ios' | 'desktop';
  detail: string;
}

function detectPlatform(): 'android' | 'ios' | 'desktop' {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent || '';
  if (/Android/i.test(ua)) return 'android';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  return 'desktop';
}

function makeSafeTokenDocId(token: string): string {
  const cleaned = token.replace(/[^a-zA-Z0-9_-]/g, '');
  if (cleaned.length <= 96 && cleaned.length >= 8) {
    return `fcm_${cleaned.slice(0, 88)}`;
  }
  // Stable hash fallback
  let hash = 5381;
  for (let i = 0; i < token.length; i++) {
    hash = ((hash << 5) + hash + token.charCodeAt(i)) >>> 0;
  }
  return `fcm_${hash.toString(36)}_${cleaned.slice(0, 48)}`;
}

let foregroundListenerBound = false;

/**
 * Registers Firebase Cloud Messaging (FCM) for the authenticated user,
 * saves the token to Firestore `users/{uid}/fcmTokens/{tokenId}`,
 * and syncs it with server.ts for reliable background phone push alerts.
 */
export async function syncFcmTokenForUser(params: {
  uid: string;
  email: string;
  fullName?: string;
}): Promise<FcmRegistrationResult> {
  const platform = detectPlatform();
  if (typeof window === 'undefined' || !params.uid || params.uid === 'admin-self') {
    return { ok: false, platform, detail: 'Usuario no autenticado para FCM.' };
  }

  try {
    const supported = await isSupported();
    if (!supported) {
      return {
        ok: false,
        platform,
        detail: 'Este navegador no soporta Firebase Cloud Messaging; usando Web Push nativo.',
      };
    }

    if (!('Notification' in window) || Notification.permission !== 'granted') {
      return {
        ok: false,
        platform,
        detail: 'Permiso de notificaciones aún no otorgado en el dispositivo.',
      };
    }

    const registration = await registerTributcalendServiceWorker();
    const messaging = getMessaging(app);

    // Bind foreground FCM listener once so alerts chime and show notification even while open
    if (!foregroundListenerBound) {
      foregroundListenerBound = true;
      onMessage(messaging, (payload: MessagePayload) => {
        playNotificationChime();
        const title = payload.notification?.title || payload.data?.title || 'TRIBUTCALEND · Alerta DIAN';
        const body = payload.notification?.body || payload.data?.body || 'Tienes un recordatorio en Mis Vencimientos.';
        if (registration) {
          void registration.showNotification(title, {
            body,
            icon: '/icons/icon-192x192.png',
            badge: '/icons/icon-192x192.png',
            tag: payload.data?.tag || `tributcalend-fg-${Date.now()}`,
            data: { url: payload.data?.url || '/?section=vencimientos' },
          });
        }
      });
    }

    const fcmVapidKey = (
      (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_FIREBASE_VAPID_KEY ||
      ''
    ).trim();

    if (!fcmVapidKey) {
      return {
        ok: false,
        platform,
        detail: 'Falta VITE_FIREBASE_VAPID_KEY (Web Push VAPID sigue activo en paralelo).',
      };
    }

    const token = await getToken(messaging, {
      vapidKey: fcmVapidKey,
      serviceWorkerRegistration: registration || undefined,
    });

    if (!token) {
      return {
        ok: false,
        platform,
        detail: 'No se pudo generar el token FCM en este dispositivo.',
      };
    }

    const tokenDocId = makeSafeTokenDocId(token);
    const nowIso = new Date().toISOString();
    const deviceLabel = (navigator.userAgent || 'Dispositivo').slice(0, 120);

    // Persist directly in Firestore: users/{uid}/fcmTokens/{tokenId}
    await setDoc(
      doc(db, 'users', params.uid, 'fcmTokens', tokenDocId),
      {
        token,
        platform,
        deviceLabel,
        active: true,
        updatedAtIso: nowIso,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    // Sync token to server.ts so server cron/test push can dispatch via FCM HTTP v1
    try {
      const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : null;
      await fetch('/api/push/register-fcm', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({
          uid: params.uid,
          email: params.email,
          fullName: params.fullName || '',
          token,
          platform,
          deviceLabel,
        }),
      });
    } catch {
      // Firestore already holds the token
    }

    return {
      ok: true,
      token,
      platform,
      detail: 'Token FCM registrado y sincronizado en Firestore para alertas en pantalla bloqueada.',
    };
  } catch (err) {
    return {
      ok: false,
      platform,
      detail: err instanceof Error ? err.message : 'Error registrando token FCM.',
    };
  }
}
