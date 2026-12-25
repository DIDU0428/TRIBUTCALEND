import React, { useState } from 'react';
import { BellRing, MessageCircle, ShieldCheck } from 'lucide-react';
import { NotificationTestButton } from './NotificationTestButton';

const WA_KEY = 'tc_admin_whatsapp_cfg_v1';

interface WaConfig {
  mode: 'manual' | 'api_future';
  phone: string;
  autoTemplateEnabled: boolean;
}

function loadWa(): WaConfig {
  try {
    const raw = localStorage.getItem(WA_KEY);
    if (raw) return JSON.parse(raw) as WaConfig;
  } catch { /* ignore */ }
  return { mode: 'manual', phone: '', autoTemplateEnabled: false };
}

export function AdminChannelsPanel() {
  const [wa, setWa] = useState<WaConfig>(loadWa);
  const [saved, setSaved] = useState(false);

  const save = (next: WaConfig) => {
    setWa(next);
    try { localStorage.setItem(WA_KEY, JSON.stringify(next)); } catch { /* ignore */ }
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-extrabold text-[#2E1065] flex items-center gap-2">
          <BellRing className="w-5 h-5 text-[#7C3AED]" /> Canales de Notificación y Pruebas (Solo Admin)
        </h3>
        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-violet-50 text-[#5B21B6] border border-violet-200">
          <ShieldCheck className="w-3.5 h-3.5" /> Acceso exclusivo Administrador
        </span>
      </div>

      <NotificationTestButton />

      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-extrabold text-emerald-900 flex items-center gap-2">
            <MessageCircle className="w-4 h-4 text-emerald-700" /> WhatsApp Business (Configuración manual)
          </h4>
          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white text-emerald-700 border border-emerald-200">
            {wa.mode === 'manual' ? 'Modo Manual (Gratis)' : 'API Cloud (Futura)'}
          </span>
        </div>
        <p className="text-xs text-emerald-950">
          Mantén la atención en modo manual gratuito mientras creces. Solo activa WhatsApp Cloud API cuando el volumen de clientes justifique el costo por mensaje de Meta.
        </p>
        <div className="grid sm:grid-cols-2 gap-3">
          <input
            type="tel"
            value={wa.phone}
            onChange={(e) => save({ ...wa, phone: e.target.value })}
            placeholder="+57 300 000 0000"
            className="px-3 py-2 rounded-xl border border-emerald-200 bg-white text-xs text-slate-800"
          />
          <select
            value={wa.mode}
            onChange={(e) => save({ ...wa, mode: e.target.value as WaConfig['mode'] })}
            className="px-3 py-2 rounded-xl border border-emerald-200 bg-white text-xs font-semibold text-slate-800"
          >
            <option value="manual">Manual · WhatsApp Business App (Gratis)</option>
            <option value="api_future">Automatizado · Cloud API (Activar al escalar)</option>
          </select>
        </div>
        {saved && <div className="text-[11px] font-bold text-emerald-700">Configuración guardada localmente.</div>}
      </div>
    </div>
  );
}