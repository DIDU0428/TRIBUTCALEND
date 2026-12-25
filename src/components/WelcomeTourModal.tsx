import React, { useEffect, useState } from 'react';
import {
  BellRing, BookOpen, Calculator, CheckCircle2, ChevronLeft, ChevronRight,
  FolderCheck, Sparkles, X,
} from 'lucide-react';

const TOUR_KEY = 'tc_welcome_tour_v3';

const STEPS = [
  {
    icon: Sparkles,
    badge: 'Bienvenido a TributCalend',
    title: 'Tu control tributario inteligente en un solo lugar',
    desc: 'Organiza tus vencimientos DIAN, tus declaraciones de renta y tus soportes financieros con diseño moderno, claro y confiable.',
    color: 'from-[#1E0B4B] via-[#4C1D95] to-[#7C3AED]',
  },
  {
    icon: FolderCheck,
    badge: 'Seguimiento real',
    title: 'Sube tus PDFs y controla cada año gravable',
    desc: 'Carga el PDF de tus declaraciones para actualizar automáticamente tu estado de cumplimiento ante la DIAN y revisar tus últimos vencimientos.',
    color: 'from-[#3B0764] via-[#6D28D9] to-[#8B5CF6]',
  },
  {
    icon: BookOpen,
    badge: 'Centro de Conocimiento',
    title: 'Toda la guía de Renta PN por temas y perfiles',
    desc: 'Consulta información completa de exógena, patrimonio, ingresos, bancos, fondos y deducciones con ejemplos en pesos colombianos y errores frecuentes.',
    color: 'from-[#064E3B] via-[#047857] to-[#10B981]',
  },
  {
    icon: Calculator,
    badge: 'Exclusivo Premium y Prueba',
    title: 'Planeador Fiscal y alertas oportunas',
    desc: 'Simula estrategias legales dentro y fuera del 40%, recibe notificaciones de tus fechas DIAN y mantente al día con cada noticia tributaria publicada.',
    color: 'from-[#78350F] via-[#B45309] to-[#D4AF37]',
  },
];

export function WelcomeTourModal({ onOpenTraining }: { onOpenTraining?: () => void }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    try {
      if (!localStorage.getItem(TOUR_KEY)) setOpen(true);
    } catch { /* ignore */ }
    const handler = () => { setStep(0); setOpen(true); };
    window.addEventListener('tc:open-welcome-tour', handler);
    return () => window.removeEventListener('tc:open-welcome-tour', handler);
  }, []);

  const close = () => {
    setOpen(false);
    try { localStorage.setItem(TOUR_KEY, '1'); } catch { /* ignore */ }
  };

  if (!open) return null;
  const cur = STEPS[step];
  const Icon = cur.icon;
  const isLast = step === STEPS.length - 1;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/65 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-3xl overflow-hidden bg-white shadow-2xl border border-white/20">
        <div className={`relative bg-gradient-to-br ${cur.color} text-white p-7 space-y-4 overflow-hidden`}>
          <div className="absolute -right-12 -top-12 w-44 h-44 rounded-full bg-white/15 blur-2xl pointer-events-none" />
          <button
            onClick={close}
            aria-label="Cerrar bienvenida"
            className="absolute right-4 top-4 w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-sm border border-white/30 flex items-center justify-center">
            <Icon className="w-6 h-6 text-[#FEF3C7]" />
          </div>
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#FDE68A]">
              <BellRing className="w-3.5 h-3.5" /> {cur.badge}
            </span>
            <h2 className="text-2xl font-extrabold leading-tight">{cur.title}</h2>
            <p className="text-sm text-white/90 leading-relaxed">{cur.desc}</p>
          </div>
        </div>

        <div className="p-5 flex flex-col gap-4 bg-white">
          <div className="flex items-center justify-center gap-2">
            {STEPS.map((_, i) => (
              <button
                key={i}
                onClick={() => setStep(i)}
                className={`h-2 rounded-full transition-all duration-300 ${
                  i === step ? 'w-7 bg-[#5B21B6]' : 'w-2 bg-slate-200 hover:bg-slate-300'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              disabled={step === 0}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-30"
            >
              <ChevronLeft className="w-4 h-4" /> Anterior
            </button>

            {isLast ? (
              <div className="flex items-center gap-2">
                {onOpenTraining && (
                  <button
                    onClick={() => { close(); onOpenTraining(); }}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-violet-50 text-[#4C1D95] border border-violet-200 text-xs font-bold hover:bg-violet-100"
                  >
                    <BookOpen className="w-4 h-4" /> Ver guía
                  </button>
                )}
                <button
                  onClick={close}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#2E1065] to-[#7C3AED] text-white text-xs font-bold shadow-md hover:opacity-95"
                >
                  <CheckCircle2 className="w-4 h-4" /> Empezar ahora
                </button>
              </div>
            ) : (
              <button
                onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
                className="inline-flex items-center gap-1 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#2E1065] to-[#7C3AED] text-white text-xs font-bold shadow-md hover:opacity-95"
              >
                Siguiente <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}