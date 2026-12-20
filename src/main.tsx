import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { LocalNotifications } from '@capacitor/local-notifications';
import App from './App.tsx';
import './index.css';

// URL del servidor HTTPS (cámbiala aquí cuando tengas tu dominio propio)
const API_BASE_URL = 'https://tributcalend.ai.studio';

if (Capacitor.isNativePlatform()) {
  const originalFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    if (typeof input === 'string' && input.startsWith('/api/')) {
      return originalFetch(`${API_BASE_URL}${input}`, init);
    }
    return originalFetch(input, init);
  };

  StatusBar.setOverlaysWebView({ overlay: false }).catch(() => {});
  StatusBar.setBackgroundColor({ color: '#2E1065' }).catch(() => {});
  StatusBar.setStyle({ style: Style.Dark }).catch(() => {});

  CapApp.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack) {
      window.history.back();
    } else {
      CapApp.exitApp();
    }
  });

  // Pedir permiso real de notificaciones en Android y crear canal con sonido/vibración
  (async () => {
    try {
      await LocalNotifications.createChannel({
        id: 'tributcalend_alerts',
        name: 'Alertas Tributarias DIAN',
        description: 'Recordatorios automáticos de vencimientos y novedades de TRIBUTCALEND',
        importance: 5,
        visibility: 1,
        vibration: true,
      });
      const current = await LocalNotifications.checkPermissions();
      if (current.display !== 'granted') {
        const result = await LocalNotifications.requestPermissions();
        if (result.display === 'granted') {
          await LocalNotifications.schedule({
            notifications: [
              {
                id: 1001,
                title: 'Alertas activas en TRIBUTCALEND',
                body: 'Recibirás recordatorios automáticos con sonido antes de tu vencimiento DIAN.',
                channelId: 'tributcalend_alerts',
                schedule: { at: new Date(Date.now() + 4000) },
              },
            ],
          });
        }
      }
    } catch {
      // Silencioso en caso de que el dispositivo restrinja la notificación inmediata
    }
  })();
}

createRoot(document.getElementById('root')!).render(<App />);