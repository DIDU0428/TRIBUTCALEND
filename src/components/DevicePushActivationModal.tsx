import { useEffect, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  Laptop,
  Loader2,
  ShieldCheck,
  Smartphone,
  Tablet,
  X,
} from 'lucide-react';
import {
  getDevicePushStatus,
  requestAndEnableDevicePush,
  type DevicePushStatus,
} from '../utils/webPushClient';

interface DevicePushActivationModalProps {
  uid: string;
  email: string;
  fullName?: string;
  isEligiblePlan: boolean; // True ONLY for Premium or 7-Day Trial
  onActivated?: () => void;
}

function detectDeviceKind(): { label: string; kind: 'phone' | 'tablet' | 'desktop' } {
  if (typeof navigator === 'undefined') return { label: 'tu dispositivo', kind: 'desktop' };
  const ua = navigator.userAgent || '';
  if (/iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))/i.test(ua)) {
    return { label: 'tu tablet', kind: 'tablet' };
  }
  if (/iPhone|iPod|Android.*Mobile|Mobile/i.test(ua)) {
    return { label: 'tu teléfono', kind: 'phone' };
  }
  return { label: 'tu computador', kind: 'desktop' };
}

const SESSION_DISMISS_KEY = 'tributcalend_push_modal_dismissed_v2';

export function DevicePushActivationModal({
  uid,
  email,
  fullName,
  isEligiblePlan,
  onActivated,
}: DevicePushActivationModalProps) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<DevicePushStatus | null>(null);
  const [activating, setActivating] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [resultOk, setResultOk] = useState<boolean | null>(null);

  const device = detectDeviceKind();
  const DeviceIcon =
    device.kind === 'phone'
      ? Smartphone
      : device.kind === 'tablet'
        ? Tablet
        : Laptop;

  useEffect(() => {
    if (!isEligiblePlan || !uid) {
      setOpen(false);
      return;
    }
    let cancelled = false;
    const dismissed =
      typeof sessionStorage !== 'undefined' &&
      sessionStorage.getItem(`${SESSION_DISMISS_KEY}_${uid}`) === '1';
    if (dismissed) return;

    void getDevicePushStatus().then((st) => {
      if (cancelled) return;
      setStatus(st);
      if (
        st.permission === 'default' ||
        st.permission === 'denied' ||
        (st.isIosSafariWithoutInstall && !st.subscribed)
      ) {
        const timer = setTimeout(() => {
          if (!cancelled) setOpen(true);
        }, 1200);
        return () => clearTimeout(timer);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [uid, isEligiblePlan]);

  const handleDismiss = () => {
    try {
      sessionStorage.setItem(`${SESSION_DISMISS_KEY}_${uid}`, '1');
    } catch {
      // ignore
    }
    setOpen(false);
  };

  const handleAllowNow = async () => {
    setActivating(true);
    setResultMsg(null);
    setResultOk(null);
    try {
      const res = await requestAndEnableDevicePush({ uid, email, fullName });
      setStatus(res.status);
      setResultOk(res.ok);
      setResultMsg(res.message);
      if (res.ok) {
        onActivated?.();
        setTimeout(() => {
          handleDismiss();
        }, 1800);
      }
    } finally {
      setActivating(false);
    }
  };

  if (!open || !isEligiblePlan) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-[#0F172A]/65 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tc-push-modal-title"
    >
      <div className="relative w-full max-w-lg rounded-3xl border border-[#DDD6FE] bg-white shadow-[0_30px_70px_-20px_rgba(46,16,101,0.55)] overflow-hidden">
        {/* Header royal violet */}
        <div className="bg-gradient-to-br from-[#2E1065] via-[#4C1D95] to-[#6D28D9] px-6 py-5 text-white relative">
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Cerrar aviso"
            className="absolute right-4 top-4 rounded-full bg-white/15 p-1.5 text-white/90 hover:bg-white/25 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 border border-white/25 shadow-inner">
              <BellRing className="h-6 w-6 text-white animate-pulse" />
            </div>
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/20 border border-emerald-300/40 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-100">
                <DeviceIcon className="h-3 w-3" />
                <span>Alerta Nativa en {device.label}</span>
              </span>
              <h2
                id="tc-push-modal-title"
                className="mt-1 text-lg sm:text-xl font-extrabold leading-tight text-white"
              >
                ¡Activa tus Alertas en este Dispositivo!
              </h2>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          <p className="text-sm text-[#334155] leading-relaxed">
            Recibe recordatorios de tu vencimiento DIAN directamente en la pantalla de{' '}
            <strong>tu teléfono, tablet o computador</strong>, incluso si tienes la app cerrada.
          </p>

          <div className="rounded-2xl border border-[#EDE9FE] bg-[#FAF5FF] p-3.5 space-y-2 text-xs text-[#334155]">
            <div className="flex items-center gap-2 font-bold text-[#4C1D95]">
              <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>Cobertura automática incluida en tu Plan Activo:</span>
            </div>
            <ul className="space-y-1 pl-6 list-disc text-[11px] text-[#475569]">
              <li>Cadencia inteligente DIAN (180, 150, 120, 90, 60, 30 días y 4 alertas el día límite).</li>
              <li>Funciona en celular Android, iPhone/iPad (PWA), tablet, Windows y Mac.</li>
              <li>Respaldado en simultáneo por correo electrónico obligatorio y WhatsApp.</li>
            </ul>
          </div>

          {status?.permission === 'denied' && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-950 space-y-1.5">
              <p className="font-extrabold">Las notificaciones están bloqueadas en {device.label}</p>
              <ol className="list-decimal pl-4 space-y-1 text-[11px] leading-relaxed">
                <li>Toca el ícono del <strong>candado o ajustes (⚙️)</strong> junto a la barra de dirección de <strong>tributcalend.ai.studio</strong> (o en Ajustes → Apps → TRIBUTCALEND → Notificaciones en Android).</li>
                <li>Cambia <strong>Notificaciones</strong> a <strong>Permitir</strong>.</li>
                <li>Vuelve aquí y toca <strong>Verificar y Activar Alertas</strong> para recibir tus vencimientos DIAN en pantalla bloqueada.</li>
              </ol>
            </div>
          )}

          {status?.isIosSafariWithoutInstall && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 space-y-1">
              <p className="font-extrabold">Nota rápida para iPhone / iPad (iOS Safari):</p>
              <p className="leading-relaxed">
                Para recibir notificaciones Push en pantalla bloqueada en iOS, toca{' '}
                <strong>Compartir</strong> y elige <strong>“Añadir a pantalla de inicio”</strong>, luego abre TRIBUTCALEND desde el ícono y presiona <em>Activar Alertas en este Dispositivo</em>.
              </p>
            </div>
          )}

          {resultMsg && (
            <div
              className={`rounded-2xl border px-4 py-3 text-xs font-semibold flex items-center gap-2 ${
                resultOk
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-amber-200 bg-amber-50 text-amber-900'
              }`}
            >
              <CheckCircle2
                className={`h-4 w-4 shrink-0 ${resultOk ? 'text-emerald-600' : 'text-amber-600'}`}
              />
              <span>{resultMsg}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
            <button
              type="button"
              disabled={activating}
              onClick={() => void handleAllowNow()}
              className="tc-btn-3d flex-1 inline-flex items-center justify-center gap-2 rounded-full px-5 py-3.5 text-sm font-extrabold text-white disabled:opacity-60"
            >
              {activating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <BellRing className="h-4 w-4" />
              )}
              <span>Activar Alertas en este Dispositivo</span>
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              className="rounded-full border border-[#CBD5E1] bg-white px-4 py-3 text-xs font-bold text-[#475569] hover:bg-[#F8FAFC]"
            >
              Ahora no
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
