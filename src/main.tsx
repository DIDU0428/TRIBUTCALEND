import { initPushAndDeepLinks } from './utils/pushDeepLink';
import { ensureTributCalendNotifChannel, sendTestTributCalendNotification } from './utils/notifSound';
import { initStartupChime } from './utils/startupChime';
import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { LocalNotifications } from '@capacitor/local-notifications';
import App from './App.tsx';
import './index.css';
import { initNativePushNotifications } from './utils/nativePush';
import {
  playStartupChime,
  unlockAudioOnFirstGesture,
} from './utils/soundEngine';

// URL del servidor HTTPS (cámbiala aquí cuando tengas tu dominio propio)
const API_BASE_URL = 'https://tributcalend.ai.studio';

// Desbloquear AudioContext en el primer toque/clic (Web + Android WebView)
unlockAudioOnFirstGesture();

if (Capacitor.isNativePlatform()) {
  const originalFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    if (typeof input === 'string' && input.startsWith('/api/')) {
      return originalFetch(`${API_BASE_URL}${input}`, init);
    }
    return originalFetch(input, init);
  };

  void StatusBar.setOverlaysWebView({ overlay: false }).catch(() => {});
  void StatusBar.setStyle({ style: Style.Light }).catch(() => {});
  void StatusBar.setBackgroundColor({ color: '#FFFFFF' }).catch(() => {});
  void StatusBar.show().catch(() => {});

  CapApp.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack) {
      window.history.back();
    } else {
      void CapApp.exitApp();
    }
  }).catch(() => {});

  // Espera corta para que la Activity Android ya esté visible al pedir permisos
  window.setTimeout(() => {
    void (async () => {
      try {
        await LocalNotifications.createChannel({
          id: 'tributcalend_alerts',
          name: 'Alertas Tributarias DIAN',
          description: 'Recordatorios automáticos de vencimientos tributarios.',
          importance: 5,
          visibility: 1,
          vibration: true,
        });

        let perm = await LocalNotifications.checkPermissions();
        if (perm.display !== 'granted') {
          perm = await LocalNotifications.requestPermissions();
        }

        if (perm.display === 'granted') {
          // Activar Push FCM en segundo plano (#2)
          await initNativePushNotifications();

          const alreadyWelcomed = window.localStorage.getItem('tc_android_welcome_notif_v1');
          if (!alreadyWelcomed) {
            window.localStorage.setItem('tc_android_welcome_notif_v1', '1');
            await LocalNotifications.schedule({
              notifications: [
                {
                  id: 1001,
                  title: 'Alertas activas en TRIBUTCALEND',
                  body: 'Recibirás recordatorios automáticos antes de tus vencimientos DIAN.',
                  channelId: 'tributcalend_alerts',
                  schedule: { at: new Date(Date.now() + 3000) },
                },
              ],
            });
          }
        }
      } catch (err) {
        console.warn('Error inicializando notificaciones Android:', err);
      }
    })();
  }, 900);

  // Latido envolvente al iniciar la app
  window.setTimeout(() => {
// playStartupChime() desactivado: ahora suena solo initStartupChime() (Inicio v2)
  }, 1200);
} else {
  // En Web, reproducir latido suave tras el primer gesto del usuario
  window.addEventListener(
    'pointerdown',
    () => {
// playStartupChime() desactivado: ahora suena solo initStartupChime() (Inicio v2)
    },
    { once: true, passive: true }
  );
}

createRoot(document.getElementById('root')!).render(<App />);
// === Sonido de encendido real (compatible con Android autoplay) + Solicitud de notificaciones ===
initStartupChime();

setTimeout(() => {
  void (async () => {
    try {
      const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
      if (cap?.isNativePlatform?.()) {
        const { LocalNotifications } = await import('@capacitor/local-notifications');
        let perm = await LocalNotifications.checkPermissions();
        if (perm.display !== 'granted') {
          perm = await LocalNotifications.requestPermissions();
        }
        const granted = perm.display === 'granted';
        try { localStorage.setItem('tc_notif_denied', granted ? '0' : '1'); } catch {}
        window.dispatchEvent(new CustomEvent('tc:notifications-status', { detail: { granted } }));
      } else if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
        const res = await Notification.requestPermission();
        const granted = res === 'granted';
        try { localStorage.setItem('tc_notif_denied', granted ? '0' : '1'); } catch {}
        window.dispatchEvent(new CustomEvent('tc:notifications-status', { detail: { granted } }));
      }
    } catch {
      // silencioso si no hay soporte en este navegador
    }
  })();
}, 1200);
void ensureTributCalendNotifChannel();
(window as unknown as { tcTestNotif?: () => Promise<void> }).tcTestNotif = sendTestTributCalendNotification;

void initPushAndDeepLinks();
