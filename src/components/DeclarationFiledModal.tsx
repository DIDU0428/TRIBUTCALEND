import { useState } from 'react';
import {
  AlertTriangle,
  Award,
  Calendar,
  CheckCircle2,
  FileCheck2,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { DeclarationFilingOutcome, TaxYear } from '../types';

interface DeclarationFiledModalProps {
  open: boolean;
  taxYear: TaxYear;
  dueDateISO?: string;
  dueDateFormatted?: string;
  isOverdue: boolean;
  onClose: () => void;
  onConfirm: (payload: {
    outcome: DeclarationFilingOutcome;
    filingDate: string;
    formNumber?: string;
    filedOnTime: boolean;
  }) => void;
}

export function DeclarationFiledModal({
  open,
  taxYear,
  dueDateISO,
  dueDateFormatted,
  isOverdue,
  onClose,
  onConfirm,
}: DeclarationFiledModalProps) {
  const [outcome, setOutcome] = useState<DeclarationFilingOutcome>(
    isOverdue ? 'con_sancion' : 'a_tiempo'
  );
  const [filingDate, setFilingDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [formNumber, setFormNumber] = useState('');

  if (!open) return null;

  const computedOnTime = (() => {
    if (outcome === 'con_sancion') return false;
    if (outcome === 'a_tiempo') return true;
    if (!dueDateISO || !filingDate) return !isOverdue;
    return new Date(filingDate).getTime() <= new Date(dueDateISO).getTime();
  })();

  const handleSubmit = () => {
    onConfirm({
      outcome,
      filingDate,
      formNumber: formNumber.trim() || undefined,
      filedOnTime: computedOnTime,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="decl-filed-modal-title"
    >
      <div className="relative w-full max-w-lg rounded-3xl bg-white tc-elven-gold-border shadow-2xl overflow-hidden animate-tc-step-enter">
        <div className="tc-iridescent-surface px-6 py-5 text-white flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#FCF6BA]">
              Confirmación Oficial de Cumplimiento · AG {taxYear}
            </p>
            <h2 id="decl-filed-modal-title" className="mt-1 text-lg font-extrabold leading-snug">
              ¿Cómo presentaste tu Declaración de Renta?
            </h2>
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
          <p className="leading-relaxed">
            Indícanos si radicaste tu declaración <strong className="text-[#0F172A]">a tiempo sin sanción</strong> o{' '}
            <strong className="text-[#0F172A]">con sanción</strong>. Esto actualiza tu historial de cumplimiento y detiene automáticamente las alertas para el Año Gravable {taxYear}.
          </p>

          {dueDateFormatted && (
            <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-4 py-2.5 flex items-center justify-between gap-2">
              <span className="font-semibold text-[#4C1D95] inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5" />
                <span>Fecha límite DIAN:</span>
              </span>
              <span className="font-tabular font-extrabold text-[#2E1065]">
                {dueDateFormatted}
              </span>
            </div>
          )}

          {/* Opciones de estado de presentación */}
          <div className="space-y-2">
            <label className="block font-bold text-[#0F172A]">
              Selecciona el resultado de tu presentación:
            </label>
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => setOutcome('a_tiempo')}
                className={`flex items-start gap-3 rounded-2xl border p-3.5 text-left transition-all ${
                  outcome === 'a_tiempo'
                    ? 'border-emerald-500 bg-emerald-50/80 shadow-xs'
                    : 'border-[#E2E8F0] bg-white hover:border-[#C4B5FD]'
                }`}
              >
                <Award className={`h-5 w-5 shrink-0 mt-0.5 ${outcome === 'a_tiempo' ? 'text-emerald-600' : 'text-[#64748B]'}`} />
                <div>
                  <p className="font-bold text-[#0F172A]">
                    Presentada a tiempo y sin sanción (Objetivo cumplido)
                  </p>
                  <p className="text-[11px] text-[#475569] mt-0.5">
                    Radicada antes o el mismo día del vencimiento oficial DIAN sin pagar extemporaneidad.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setOutcome('sin_sancion')}
                className={`flex items-start gap-3 rounded-2xl border p-3.5 text-left transition-all ${
                  outcome === 'sin_sancion'
                    ? 'border-[#6D28D9] bg-[#F5F3FF] shadow-xs'
                    : 'border-[#E2E8F0] bg-white hover:border-[#C4B5FD]'
                }`}
              >
                <FileCheck2 className={`h-5 w-5 shrink-0 mt-0.5 ${outcome === 'sin_sancion' ? 'text-[#6D28D9]' : 'text-[#64748B]'}`} />
                <div>
                  <p className="font-bold text-[#0F172A]">
                    Presentada sin sanción (con saldo a favor o beneficio aplicable)
                  </p>
                  <p className="text-[11px] text-[#475569] mt-0.5">
                    Radicada ante la DIAN sin liquidación de sanción pecuniaria.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setOutcome('con_sancion')}
                className={`flex items-start gap-3 rounded-2xl border p-3.5 text-left transition-all ${
                  outcome === 'con_sancion'
                    ? 'border-red-500 bg-red-50/80 shadow-xs'
                    : 'border-[#E2E8F0] bg-white hover:border-[#C4B5FD]'
                }`}
              >
                <AlertTriangle className={`h-5 w-5 shrink-0 mt-0.5 ${outcome === 'con_sancion' ? 'text-red-600' : 'text-[#64748B]'}`} />
                <div>
                  <p className="font-bold text-[#0F172A]">
                    Presentada con sanción de extemporaneidad (Art. 641 E.T.)
                  </p>
                  <p className="text-[11px] text-[#475569] mt-0.5">
                    Radicada después de la fecha límite con liquidación de sanción. Te ayudaremos a evitarla en el próximo año.
                  </p>
                </div>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block font-bold text-[#0F172A] mb-1">
                Fecha de presentación
              </label>
              <input
                type="date"
                value={filingDate}
                onChange={(e) => setFilingDate(e.target.value)}
                className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 font-tabular text-xs font-semibold text-[#0F172A]"
              />
            </div>
            <div>
              <label className="block font-bold text-[#0F172A] mb-1">
                N.º Formulario / Acuse DIAN (opcional)
              </label>
              <input
                type="text"
                value={formNumber}
                onChange={(e) => setFormNumber(e.target.value)}
                placeholder="Ej. 1110460981234"
                className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 font-tabular text-xs font-semibold text-[#0F172A]"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 flex items-start gap-2.5 text-[11px] text-[#334155]">
            <ShieldCheck className="h-4 w-4 text-[#4C1D95] shrink-0 mt-0.5" />
            <span>
              Al confirmar, tus alertas automáticas para el Año Gravable {taxYear} se desactivarán automáticamente.{' '}
              <strong className="text-[#0F172A]">Si marcaste por error que ya declaraste, podrás reactivar tus alertas en cualquier momento con un clic.</strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="tc-btn-3d-secondary px-5 py-2.5 text-xs font-bold"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              className="tc-btn-3d inline-flex items-center gap-2 px-6 py-2.5 text-xs font-bold"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Confirmar presentación</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
