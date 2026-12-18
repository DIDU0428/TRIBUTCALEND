import { AlertOctagon, BellOff, BellRing, ShieldAlert, X } from 'lucide-react';

interface AlertsConsequencesModalProps {
  open: boolean;
  sanctionMinLabel: string;
  dueDateFormatted?: string;
  onClose: () => void;
  onConfirmSilence: () => void;
}

export function AlertsConsequencesModal({
  open,
  sanctionMinLabel,
  dueDateFormatted,
  onClose,
  onConfirmSilence,
}: AlertsConsequencesModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="silence-consequences-title"
    >
      <div className="relative w-full max-w-lg rounded-3xl bg-white border-2 border-red-300 shadow-2xl overflow-hidden animate-tc-step-enter">
        <div className="bg-gradient-to-r from-[#7F1D1D] via-[#B91C1C] to-[#DC2626] px-6 py-5 text-white flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="rounded-2xl bg-white/15 p-2.5 shrink-0">
              <AlertOctagon className="h-6 w-6 text-[#FEF08A]" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-red-100">
                Advertencia Crítica de Cumplimiento DIAN
              </p>
              <h2 id="silence-consequences-title" className="mt-0.5 text-lg font-extrabold leading-snug">
                ¿Estás seguro de silenciar tus alertas automáticas?
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-full bg-white/15 p-1.5 text-white hover:bg-white/25 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 text-xs text-[#334155]">
          <p className="leading-relaxed font-medium text-[#0F172A]">
            Lo ideal es mantener tus alertas activadas durante todo el año para evitar sanciones costosas. Si desactivas los avisos automáticos, asumirás las siguientes consecuencias:
          </p>

          <div className="space-y-2.5 rounded-2xl border border-red-200 bg-red-50/70 p-4">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
              <p>
                <strong className="text-red-900">Sanción mínima obligatoria (Art. 639 E.T.):</strong>{' '}
                Si olvidas tu fecha límite{dueDateFormatted ? ` (${dueDateFormatted})` : ''}, deberás pagar mínimo{' '}
                <strong className="font-tabular text-red-800">{sanctionMinLabel}</strong> (10 UVT), aunque tu impuesto a cargo sea $0.
              </p>
            </div>
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
              <p>
                <strong className="text-red-900">Extemporaneidad creciente (Art. 641 E.T.):</strong>{' '}
                Multa del 5% mensual sobre el impuesto a cargo por cada mes o fracción de retraso, más intereses moratorios diarios (Arts. 634 y 635 E.T.).
              </p>
            </div>
            <div className="flex items-start gap-2.5">
              <BellOff className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
              <p>
                <strong className="text-red-900">Pérdida de la secuencia inteligente por WhatsApp y Correo:</strong>{' '}
                Dejarás de recibir las alertas de 180, 150, 120 días (1/mes), 90 días (3/mes), 60 días (4/mes), 30 días (6/mes) y las 4 alertas críticas del día del vencimiento.
              </p>
            </div>
          </div>

          <p className="text-[11px] text-[#475569]">
            Podrás reactivar nuevamente tus alertas cuando lo desees desde tu panel principal o configuración.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="tc-btn-3d w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 text-xs font-bold"
            >
              <BellRing className="h-4 w-4" />
              <span>Mantener alertas activas (Recomendado)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onConfirmSilence();
                onClose();
              }}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-full border border-red-300 bg-white px-5 py-2.5 text-xs font-bold text-red-700 hover:bg-red-50 transition-colors"
            >
              <BellOff className="h-3.5 w-3.5" />
              <span>Sí, entiendo y quiero silenciar</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
