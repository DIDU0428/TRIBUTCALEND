import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BellOff,
  BellRing,
  CheckCircle2,
  Laptop,
  Loader2,
  Send,
  Smartphone,
  Tablet,
} from 'lucide-react';
import {
  getDevicePushStatus,
  requestAndEnableDevicePush,
  sendSelfTestPush,
  type DevicePushStatus,
} from '../utils/webPushClient';

interface DevicePushStatusCardProps {
  uid: string;
  email: string;
  fullName?: string;
  isPremiumOrTrial: boolean;
  compact?: boolean;
}

function getDeviceInfo(): { name: string; icon: typeof Smartphone } {
  if (typeof navigator === 'undefined') return { name: 'Computador', icon: Laptop };
  const ua = navigator.userAgent || '';
  if (/iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))/i.test(ua)) {
    return { name: 'Tablet', icon: Tablet };
  }
  if (/iPhone|iPod|Android.*Mobile|Mobile/i.test(ua)) {
    return { name: 'Teléfono Móvil', icon: Smartphone };
  }
  return { name: 'Computador', icon: Laptop };
}

export function DevicePushStatusCard({
  uid,
  email,
  fullName,
  isPremiumOrTrial,
  compact = false,
}: DevicePushStatusCardProps) {
  const [status, setStatus] = useState<DevicePushStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const device = getDeviceInfo();
  const DeviceIcon = device.icon;

  const refreshStatus = useCallback(async () => {
    const st = await getDevicePushStatus();
    setStatus(st);
  }, []);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  const handleActivate = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await requestAndEnableDevicePush({ uid, email, fullName });
      setStatus(res.status);
      setFeedback({ ok: res.ok, text: res.message });
    } finally {
      setBusy(false);
    }
  };

  const handleTestNow = async () => {
    setTesting(true);
    setFeedback(null);
    try {
      // Ensure permission is requested directly if still default
      if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
        const activated = await requestAndEnableDevicePush({ uid, email, fullName });
        setStatus(activated.status);
        setFeedback({ ok: activated.ok, text: activated.message });
        return;
      }
      const res = await sendSelfTestPush({
        uid,
        email,
        title: 'TRIBUTCALEND · Prueba Real en tu Dispositivo',
        body: `¡Perfecto! Tus alertas tributarias DIAN llegan directo a este ${device.name.toLowerCase()} en tiempo real.`,
      });
      await refreshStatus();
      setFeedback({ ok: res.ok, text: res.detail });
    } finally {
      setTesting(false);
    }
  };

  const permission = status?.permission || 'default';
  const isActive = permission === 'granted';
  const isBlocked = permission === 'denied';

  return (
    <div
      className={`rounded-2xl border bg-white ${
        isActive
          ? 'border-emerald-200 bg-gradient-to-br from-emerald-50/40 via-white to-white'
          : isBlocked
            ? 'border-red-200 bg-gradient-to-br from-red-50/40 via-white to-white'
            : 'border-[#DDD6FE] bg-gradient-to-br from-[#F5F3FF]/60 via-white to-white'
      } ${compact ? 'p-4 space-y-3' : 'p-5 space-y-4'}`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              isActive
                ? 'bg-emerald-100 text-emerald-700'
                : isBlocked
                  ? 'bg-red-100 text-red-700'
                  : 'bg-[#EDE9FE] text-[#5B21B6]'
            }`}
          >
            {isBlocked ? <BellOff className="h-5 w-5" /> : <BellRing className="h-5 w-5" />}
          </div>
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-extrabold text-[#0F172A]">
                Alertas Push en este Dispositivo
              </h3>
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-[#334155]">
                <DeviceIcon className="h-3 w-3" />
                <span>{device.name}</span>
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {isActive ? (
                <span className="inline-flex items-center gap-1 font-extrabold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Activadas en este dispositivo</span>
                </span>
              ) : isBlocked ? (
                <span className="inline-flex items-center gap-1 font-extrabold text-red-700">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  <span>Bloqueadas en el navegador</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-extrabold text-[#6D28D9]">
                  <BellRing className="h-3.5 w-3.5" />
                  <span>Pendientes por activar</span>
                </span>
              )}
              {!isPremiumOrTrial && (
                <span className="text-[11px] text-[#64748B]">
                  (Alertas automáticas de vencimiento exclusivas Premium / Prueba 7 días)
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isActive && !isBlocked && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleActivate()}
              className="tc-btn-3d inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold text-white disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BellRing className="h-3.5 w-3.5" />}
              <span>Activar Alertas en este Dispositivo</span>
            </button>
          )}
          <button
            type="button"
            disabled={testing || isBlocked}
            onClick={() => void handleTestNow()}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#6D28D9]/30 bg-[#F5F3FF] px-4 py-2 text-xs font-extrabold text-[#4C1D95] hover:bg-[#EDE9FE] disabled:opacity-50 transition-colors"
          >
            {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            <span>Probar notificación en mi dispositivo</span>
          </button>
        </div>
      </div>

      {isBlocked && (
        <div className="rounded-xl border border-red-200 bg-white px-3.5 py-2.5 text-[11px] text-red-900 leading-relaxed">
          <strong>¿Cómo desbloquearlas en 10 segundos?</strong> Toca el ícono del{' '}
          <strong>candado o ajustes</strong> junto a la dirección web arriba, busca{' '}
          <strong>Notificaciones</strong>, cámbialo a <strong>Permitir</strong> y recarga esta página.
        </div>
      )}

      {status?.isIosSafariWithoutInstall && !isActive && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[11px] text-amber-900 leading-relaxed">
          <strong>iPhone / iPad:</strong> Toca el botón <strong>Compartir</strong> en Safari →{' '}
          <strong>Añadir a pantalla de inicio</strong> y abre la app desde allí para recibir notificaciones nativas.
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-xl border px-3.5 py-2 text-xs font-semibold ${
            feedback.ok
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-amber-200 bg-amber-50 text-amber-900'
          }`}
        >
          {feedback.text}
        </div>
      )}
    </div>
  );
}
