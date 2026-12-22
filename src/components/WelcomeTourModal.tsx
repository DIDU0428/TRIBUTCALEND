import React, { useEffect, useState } from 'react';
import { Calendar, Bell, GraduationCap, Sparkles, X, ChevronRight, ChevronLeft } from 'lucide-react';

const TOUR_KEY = 'tc_welcome_tour_v1';

interface WelcomeTourModalProps {
  onOpenTraining?: () => void;
}

const STEPS = [
  {
    icon: Sparkles,
    badge: 'Bienvenido a TRIBUTCALEND',
    title: 'Tu calendario tributario inteligente',
    desc: 'Organiza vencimientos DIAN, fechas por último dígito del NIT y alertas en un solo lugar, con respaldo de DIDUCONTADOR.',
  },
  {
    icon: Calendar,
    badge: 'Calendario y Checklist',
    title: 'Controla obligaciones y documentos',
    desc: 'Filtra tus declaraciones, marca tareas completadas y consulta el checklist de documentos clave para evitar sanciones.',
  },
  {
    icon: Bell,
    badge: 'Alertas y DIDU IA',
    title: 'Recordatorios oportunos e inteligencia fiscal',
    desc: 'Recibe notificaciones antes de cada vencimiento y resuelve dudas tributarias al instante con DIDU IA.',
  },
  {
    icon: GraduationCap,
    badge: 'Centro de Entrenamiento',
    title: 'Domina la DRPN AG2025',
    desc: 'Estudia 4 módulos prácticos basados en la Guía definitiva DRPN AG2025 — Contadia y aprueba el quiz para ganar tu insignia.',
  },
];

export function WelcomeTourModal({ onOpenTraining }: WelcomeTourModalProps) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    try {
      if (!localStorage.getItem(TOUR_KEY)) setOpen(true);
    } catch {}
    const reopen = () => { setStep(0); setOpen(true); };
    window.addEventListener('tc:open-welcome-tour', reopen);
    return () => window.removeEventListener('tc:open-welcome-tour', reopen);
  }, []);

  const close = (goTraining = false) => {
    try { localStorage.setItem(TOUR_KEY, '1'); } catch {}
    setOpen(false);
    if (goTraining && onOpenTraining) onOpenTraining();
  };

  if (!open) return null;
  const current = STEPS[step];
  const Icon = current.icon;
  const isLast = step === STEPS.length - 1;

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-md overflow-hidden rounded-3xl border border-[#DDD6FE] bg-white shadow-2xl">
        <div className="h-1.5 w-full bg-gradient-to-r from-[#2E1065] via-[#8B5CF6] to-[#D4AF37]" />
        <button
          type="button"
          onClick={() => close(false)}
          aria-label="Cerrar bienvenida"
          className="absolute right-4 top-4 rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="p-6 pt-7">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F5F3FF] text-[#6D28D9]">
            <Icon className="h-6 w-6" />
          </div>
          <span className="inline-block rounded-full bg-[#F5F3FF] px-3 py-1 text-xs font-semibold text-[#6D28D9]">
            {current.badge}
          </span>
          <h2 className="mt-3 text-xl font-bold text-[#0F172A]">{current.title}</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">{current.desc}</p>

          <div className="mt-6 flex items-center gap-1.5">
            {STEPS.map((_, i) => (
              <span
                key={i}
                className={`h-1.5 rounded-full transition-all ${i === step ? 'w-6 bg-[#6D28D9]' : 'w-1.5 bg-slate-200'}`}
              />
            ))}
          </div>

          <div className="mt-6 flex items-center justify-between gap-2">
            {step > 0 ? (
              <button
                type="button"
                onClick={() => setStep(step - 1)}
                className="inline-flex items-center gap-1 rounded-xl px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
              >
                <ChevronLeft className="h-4 w-4" /> Atrás
              </button>
            ) : (
              <button
                type="button"
                onClick={() => close(false)}
                className="rounded-xl px-3 py-2 text-sm font-medium text-slate-500 hover:bg-slate-100"
              >
                Omitir
              </button>
            )}

            {isLast ? (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => close(false)}
                  className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Empezar
                </button>
                <button
                  type="button"
                  onClick={() => close(true)}
                  className="rounded-xl bg-[#6D28D9] px-4 py-2 text-sm font-semibold text-white hover:bg-[#5B21B6]"
                >
                  Ir al entrenamiento
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setStep(step + 1)}
                className="inline-flex items-center gap-1 rounded-xl bg-[#6D28D9] px-4 py-2 text-sm font-semibold text-white hover:bg-[#5B21B6]"
              >
                Siguiente <ChevronRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}