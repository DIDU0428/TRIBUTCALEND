import { useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import {
  disablePinLock,
  enablePinLock,
  isPinLockEnabled,
  verifyPinLock,
} from '../utils/pinLock';

export function PinLockCard() {
  const [enabled, setEnabled] = useState<boolean>(() => isPinLockEnabled());
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleEnable = async () => {
    setMsg(null);
    if (!/^\d{4}$/.test(pin)) {
      setMsg({ type: 'err', text: 'Ingresa un PIN numérico de exactamente 4 dígitos.' });
      return;
    }
    if (pin !== confirmPin) {
      setMsg({ type: 'err', text: 'Los dos PIN no coinciden.' });
      return;
    }
    setBusy(true);
    try {
      const ok = await enablePinLock(pin);
      if (ok) {
        setEnabled(true);
        setPin('');
        setConfirmPin('');
        setMsg({ type: 'ok', text: 'Bloqueo por PIN activado con cifrado SHA-256.' });
      } else {
        setMsg({ type: 'err', text: 'No se pudo activar el PIN. Intenta de nuevo.' });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDisable = async () => {
    setMsg(null);
    if (!/^\d{4}$/.test(pin)) {
      setMsg({ type: 'err', text: 'Escribe tu PIN actual de 4 dígitos para desactivarlo.' });
      return;
    }
    setBusy(true);
    try {
      const valid = await verifyPinLock(pin);
      if (!valid) {
        setMsg({ type: 'err', text: 'El PIN ingresado no es correcto.' });
        return;
      }
      disablePinLock();
      setEnabled(false);
      setPin('');
      setConfirmPin('');
      setMsg({ type: 'ok', text: 'Bloqueo por PIN desactivado.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mt-6 rounded-2xl border border-[#DDD6FE] bg-white p-4 sm:p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F5F3FF] text-[#6D28D9]">
            {enabled ? <ShieldCheck className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#0F172A]">
              Seguridad: Bloqueo por PIN (4 dígitos)
            </h3>
            <p className="text-xs text-[#64748B]">
              Protege el acceso local en este dispositivo con hash SHA-256.
            </p>
          </div>
        </div>
        <span
          className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
            enabled ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
          }`}
        >
          {enabled ? 'Activo' : 'Desactivado'}
        </span>
      </div>

      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <input
          type="password"
          inputMode="numeric"
          maxLength={4}
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
          placeholder={enabled ? 'PIN actual (4 dígitos)' : 'Nuevo PIN (4 dígitos)'}
          className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-sm text-[#0F172A] focus:border-[#6D28D9] focus:outline-none"
        />
        {!enabled && (
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            value={confirmPin}
            onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
            placeholder="Confirmar PIN"
            className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-sm text-[#0F172A] focus:border-[#6D28D9] focus:outline-none"
          />
        )}
      </div>

      {msg && (
        <p
          className={`mt-2.5 text-xs font-medium ${
            msg.type === 'ok' ? 'text-emerald-700' : 'text-rose-600'
          }`}
        >
          {msg.text}
        </p>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        {!enabled ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleEnable()}
            className="rounded-xl bg-[#4C1D95] px-4 py-2 text-xs font-bold text-white hover:bg-[#3B0764] disabled:opacity-50"
          >
            Activar PIN
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleDisable()}
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
          >
            Desactivar PIN
          </button>
        )}
      </div>
    </section>
  );
}