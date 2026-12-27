import React, { useState } from 'react';
import { Bell, CheckCircle2, AlertCircle } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

export function NotificationTestButton({
  className = '',
  label = 'Probar mis notificaciones',
}: {
  className?: string;
  label?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  const handleTest = async () => {
    setBusy(true);
    setStatus(null);
    try {
      if (Capacitor.isNativePlatform()) {
        // 1. Verificar permiso nativo real en Android / iOS
        let perm = await LocalNotifications.checkPermissions();
        if (perm.display !== 'granted') {
          perm = await LocalNotifications.requestPermissions();
        }
        // Intentar verificar estado del sistema en Android
        let sysEnabled = true;
        try {
          const en = await LocalNotifications.areEnabled();
          sysEnabled = en.value !== false;
        } catch {
          // Algunos dispositivos no soportan areEnabled(); continuar si display es granted
        }

        if (perm.display !== 'granted' && !sysEnabled) {
          setStatus({
            ok: false,
            msg: 'Activa las notificaciones para TRIBUTCALEND en Ajustes del teléfono > Aplicaciones.',
          });
          setBusy(false);
          return;
        }

        // 2. Crear / asegurar canal de alta prioridad con sonido personalizado
        try {
          await LocalNotifications.createChannel({
            id: 'tributcalend_alerts',
            name: 'Alertas Tributarias TRIBUTCALEND',
            description: 'Recordatorios de vencimientos DIAN y avisos tributarios.',
            importance: 5,
            visibility: 1,
            sound: 'tribucalend_notif',
            vibration: true,
            lights: true,
            lightColor: '#6D28D9',
          });
        } catch {
          // El canal ya puede existir
        }

        // 3. Disparar notificación nativa real en 2 segundos
        await LocalNotifications.schedule({
          notifications: [
            {
              id: Math.floor((Date.now() % 100000) + 1000),
              title: 'TRIBUTCALEND · Alerta de prueba',
              body: 'Las notificaciones de este teléfono están correctamente enlazadas.',
              channelId: 'tributcalend_alerts',
              sound: 'tribucalend_notif',
              schedule: { at: new Date(Date.now() + 2000) },
            },
          ],
        });

        setStatus({
          ok: true,
          msg: 'Notificación enviada a este teléfono (llegará en 2 segundos).',
        });
      } else {
        // Entorno Web
        if (typeof window === 'undefined' || !('Notification' in window)) {
          setStatus({
            ok: false,
            msg: 'Este navegador no soporta notificaciones del sistema.',
          });
          setBusy(false);
          return;
        }

        const perm =
          Notification.permission === 'granted'
            ? 'granted'
            : await Notification.requestPermission();

        if (perm !== 'granted') {
          setStatus({
            ok: false,
            msg: 'Permiso bloqueado en el navegador. Habilítalo en el ícono de candado.',
          });
          setBusy(false);
          return;
        }

        new Notification('TRIBUTCALEND · Alerta de prueba', {
          body: 'Las notificaciones de este dispositivo están correctamente enlazadas.',
        });

        setStatus({
          ok: true,
          msg: 'Notificación de prueba enviada correctamente.',
        });
      }
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'Error inesperado';
      setStatus({
        ok: false,
        msg: `No se pudo enviar la notificación (${detail}).`,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="inline-flex flex-col items-start gap-1.5">
      <button
        type="button"
        disabled={busy}
        onClick={() => void handleTest()}
        className={
          className ||
          'inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#2E1065] to-[#6D28D9] px-4 py-2 text-xs font-extrabold text-white shadow-md transition hover:brightness-110 disabled:opacity-60'
        }
      >
        <Bell className="h-3.5 w-3.5" />
        <span>{busy ? 'Enviando...' : label}</span>
      </button>
      {status && (
        <span
          className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
            status.ok ? 'text-emerald-700' : 'text-rose-600'
          }`}
        >
          {status.ok ? (
            <CheckCircle2 className="h-3.5 w-3.5" />
          ) : (
            <AlertCircle className="h-3.5 w-3.5" />
          )}
          {status.msg}
        </span>
      )}
    </div>
  );
}

export default NotificationTestButton;