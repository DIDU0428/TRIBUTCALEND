import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { LocalNotifications } from '@capacitor/local-notifications';
import App from './App.tsx';
import './index.css';
import { initNativePushNotifications } from './utils/nativePush';
import {
  playDeadlineHeartbeat,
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
  void StatusBar.hide().catch(() => {});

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
    playDeadlineHeartbeat(45);
  }, 1200);
} else {
  // En Web, reproducir latido suave tras el primer gesto del usuario
  window.addEventListener(
    'pointerdown',
    () => {
      playDeadlineHeartbeat(45);
    },
    { once: true, passive: true }
  );
}

createRoot(document.getElementById('root')!).render(<App />);