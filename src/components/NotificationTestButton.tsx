import React, { useState } from 'react';
import { BellRing, CheckCircle2, AlertCircle } from 'lucide-react';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Capacitor } from '@capacitor/core';

export function NotificationTestButton() {
  const [status, setStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  const sendTest = async () => {
    try {
      if (Capacitor.isNativePlatform()) {
        const perm = await LocalNotifications.checkPermissions();
        if (perm.display !== 'granted') {
          const req = await LocalNotifications.requestPermissions();
          if (req.display !== 'granted') {
            setStatus({ ok: false, msg: 'Permiso denegado. Actívalo en Ajustes → Apps → TRIBUTCALEND → Notificaciones.' });
            return;
          }
        }
        await LocalNotifications.createChannel({
          id: 'tributcalend_alerts_v2',
          name: 'Alertas TributCalend',
          importance: 5,
          vibration: true,
          sound: 'tribucalend_notif',
        }).catch(() => {});
        await LocalNotifications.schedule({
          notifications: [{
            id: Math.floor(Date.now() % 2147483647),
            title: 'TRIBUTCALEND · Prueba exitosa',
            body: 'Las notificaciones nativas de tu teléfono están activas y funcionando correctamente.',
            schedule: { at: new Date(Date.now() + 2000) },
            channelId: 'tributcalend_alerts_v2',
            sound: 'tribucalend_notif',
          }],
        });
        setStatus({ ok: true, msg: 'Notificación enviada. Llegará en 2 segundos a tu barra de notificaciones.' });
      } else if (typeof Notification !== 'undefined') {
        const p = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
        if (p === 'granted') {
          new Notification('TRIBUTCALEND · Prueba exitosa', { body: 'Las alertas en tu navegador están activas.' });
          setStatus({ ok: true, msg: 'Notificación web enviada correctamente.' });
        } else {
          setStatus({ ok: false, msg: 'El navegador bloqueó las notificaciones. Permítelas en la configuración del sitio.' });
        }
      } else {
        setStatus({ ok: false, msg: 'Este dispositivo no soporta notificaciones locales.' });
      }
    } catch {
      setStatus({ ok: false, msg: 'No se pudo enviar la notificación. Verifica los permisos del sistema.' });
    }
  };

  return (
    <div className="rounded-2xl border border-violet-200 bg-gradient-to-br from-violet-50 to-white p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-extrabold text-[#2E1065] flex items-center gap-2">
            <BellRing className="w-4 h-4 text-[#7C3AED]" /> Probar notificaciones del teléfono
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Verifica al instante que las alertas DIAN y las nuevas noticias suenen en tu celular.
          </p>
        </div>
        <button
          onClick={sendTest}
          className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#2E1065] to-[#7C3AED] text-white text-xs font-bold shadow-sm hover:opacity-95"
        >
          Enviar prueba ahora
        </button>
      </div>
      {status && (
        <div className={`flex items-center gap-2 text-xs font-semibold ${status.ok ? 'text-emerald-700' : 'text-rose-600'}`}>
          {status.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{status.msg}</span>
        </div>
      )}
    </div>
  );
}