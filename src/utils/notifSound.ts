export const TC_NOTIF_CHANNEL_ID = 'tributcalend_alerts_v2';

export function playNotificationChimeWeb(): void {
  try {
    const audio = new Audio('./tc-notif-chime.wav');
    audio.volume = 0.85;
    void audio.play();
  } catch {
    // ignorar si autoplay esta restringido
  }
}

export async function ensureTributCalendNotifChannel(): Promise<void> {
  try {
    const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
    if (!cap?.isNativePlatform?.()) return;
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    await LocalNotifications.createChannel({
      id: TC_NOTIF_CHANNEL_ID,
      name: 'Alertas TRIBUTCALEND',
      description: 'Vencimientos DIAN y recordatorios tributarios',
      importance: 5,
      visibility: 1,
      sound: 'tribucalend_notif',
      vibration: true,
    });
  } catch {
    // silencioso en web
  }
}

export async function sendTestTributCalendNotification(): Promise<void> {
  playNotificationChimeWeb();
  try {
    const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
    if (!cap?.isNativePlatform?.()) return;
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    let perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') perm = await LocalNotifications.requestPermissions();
    if (perm.display !== 'granted') return;
    await ensureTributCalendNotifChannel();
    await LocalNotifications.schedule({
      notifications: [
        {
          id: Math.floor(Date.now() % 1000000),
          title: 'TRIBUTCALEND · Prueba de sonido',
          body: 'Tu alerta Perla de Cristal está activa y nítida.',
          channelId: TC_NOTIF_CHANNEL_ID,
          sound: 'tribucalend_notif',
          schedule: { at: new Date(Date.now() + 3000) },
        },
      ],
    });
  } catch {
    // ignorar en entornos sin notificaciones nativas
  }
}