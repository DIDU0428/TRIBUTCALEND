import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  MessageCircle,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  EconomicActivityId,
  IncomeSourceEntry,
  TaxProfileRecord,
  evaluateFilingObligation,
} from '../utils/taxProfileEngine';

interface DiduProfileWizardProps {
  taxYear?: number;
  initialProfile?: TaxProfileRecord | null;
  whatsappUrl?: string;
  onComplete: (profile: TaxProfileRecord) => void;
  onClose?: () => void;
}

export const ACTIVITY_OPTIONS: { id: EconomicActivityId; label: string }[] = [
  { id: 'asalariado_privado', label: 'Asalariado sector privado' },
  { id: 'asalariado_publico', label: 'Asalariado sector público' },
  { id: 'trabajador_independiente', label: 'Trabajador independiente' },
  { id: 'profesional_independiente', label: 'Profesional independiente' },
  { id: 'contratista_servicios', label: 'Contratista prestación de servicios' },
  { id: 'profesor_universitario', label: 'Profesor universitario' },
  { id: 'docente_colegio', label: 'Docente de colegio' },
  { id: 'pensionado', label: 'Pensionado' },
  { id: 'comerciante', label: 'Comerciante' },
  { id: 'empresario', label: 'Empresario' },
  { id: 'socio_accionista', label: 'Socio o accionista' },
  { id: 'arrendador', label: 'Arrendador de inmuebles' },
  { id: 'rentista_capital', label: 'Rentista de capital' },
  { id: 'agricultor_ganadero', label: 'Agricultor o ganadero' },
  { id: 'transportador', label: 'Transportador' },
  { id: 'constructor', label: 'Constructor' },
  { id: 'artesano', label: 'Artesano' },
  { id: 'comisionista', label: 'Comisionista' },
  { id: 'creador_contenido', label: 'Influenciador / creador digital' },
  { id: 'inversionista', label: 'Inversionista' },
  { id: 'estudiante_ingresos', label: 'Estudiante con ingresos' },
  { id: 'ingresos_exterior', label: 'Ingresos del exterior' },
  { id: 'otra', label: 'Otra actividad' },
];

const INCOME_OPTIONS: { id: IncomeSourceEntry['type']; label: string }[] = [
  { id: 'salarios', label: 'Salarios' },
  { id: 'primas_prestaciones', label: 'Primas y prestaciones' },
  { id: 'honorarios', label: 'Honorarios' },
  { id: 'comisiones', label: 'Comisiones' },
  { id: 'servicios_profesionales', label: 'Servicios profesionales' },
  { id: 'actividades_comerciales', label: 'Actividades comerciales' },
  { id: 'arrendamientos', label: 'Arrendamientos' },
  { id: 'intereses', label: 'Intereses / rendimientos' },
  { id: 'dividendos', label: 'Dividendos' },
  { id: 'pensiones', label: 'Pensiones' },
  { id: 'ganancias_ocasionales', label: 'Ganancias ocasionales' },
  { id: 'ingresos_exterior', label: 'Ingresos del exterior' },
  { id: 'otros', label: 'Otros ingresos' },
];

const TOTAL_STEPS = 5;

function parseMoney(raw: string): number | undefined {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return undefined;
  const num = Number(digits);
  return Number.isFinite(num) ? num : undefined;
}

export function DiduProfileWizard({
  taxYear = 2025,
  initialProfile,
  whatsappUrl,
  onComplete,
  onClose,
}: DiduProfileWizardProps) {
  const [step, setStep] = useState<number>(1);
  const [activities, setActivities] = useState<EconomicActivityId[]>(
    initialProfile?.primaryActivities ?? []
  );
  const [incomeTypes, setIncomeTypes] = useState<IncomeSourceEntry['type'][]>(
    initialProfile?.incomeSources?.map((s) => s.type) ?? []
  );
  const [totalIncomeInput, setTotalIncomeInput] = useState<string>('');
  const [patrimonyInput, setPatrimonyInput] = useState<string>(
    initialProfile?.patrimony?.grossPatrimony ? String(initialProfile.patrimony.grossPatrimony) : ''
  );
  const [cardInput, setCardInput] = useState<string>(
    initialProfile?.patrimony?.creditCardSpending ? String(initialProfile.patrimony.creditCardSpending) : ''
  );
  const [depositsInput, setDepositsInput] = useState<string>(
    initialProfile?.patrimony?.bankDepositsAndInvestments
      ? String(initialProfile.patrimony.bankDepositsAndInvestments)
      : ''
  );
  const [taxRegime, setTaxRegime] = useState<'ordinario' | 'simple' | 'no_sabe'>(
    initialProfile?.responsibilities?.taxRegime ?? 'no_sabe'
  );
  const [isVat, setIsVat] = useState<boolean | null>(
    initialProfile?.responsibilities?.isVatResponsible ?? null
  );
  const [dependents, setDependents] = useState<number | null>(
    initialProfile?.personalAndBenefits?.dependentsCount ?? null
  );
  const [hasMortgage, setHasMortgage] = useState<boolean | null>(
    initialProfile?.personalAndBenefits?.mortgageInterest ?? null
  );
  const [hasPrepaid, setHasPrepaid] = useState<boolean | null>(
    initialProfile?.personalAndBenefits?.prepaidHealth ?? null
  );
  const [taxResidence, setTaxResidence] = useState<'colombia' | 'exterior' | 'por_verificar'>(
    initialProfile?.personalAndBenefits?.taxResidence ?? 'colombia'
  );
  const [consent, setConsent] = useState<boolean>(initialProfile?.consentAccepted ?? true);

  const toggleActivity = (id: EconomicActivityId) => {
    setActivities((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleIncome = (id: IncomeSourceEntry['type']) => {
    setIncomeTypes((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const draftProfile = useMemo<TaxProfileRecord>(() => {
    const parsedIncome = parseMoney(totalIncomeInput);
    const sources: IncomeSourceEntry[] =
      incomeTypes.length > 0
        ? incomeTypes.map((type, idx) => ({
            id: `${type}-${idx}`,
            type,
            annualAmount: idx === 0 ? parsedIncome : undefined,
            verification: 'confirmed_by_user',
          }))
        : parsedIncome
          ? [
              {
                id: 'otros-0',
                type: 'otros',
                annualAmount: parsedIncome,
                verification: 'confirmed_by_user',
              },
            ]
          : [];

    return {
      taxYear,
      primaryActivities: activities,
      secondaryActivities: [],
      incomeSources: sources,
      employmentDetails: {
        hasLaborContract:
          activities.includes('asalariado_privado') || activities.includes('asalariado_publico'),
        hasServiceContract: activities.includes('contratista_servicios'),
        receivesFees: incomeTypes.includes('honorarios'),
        isUniversityProfessor: activities.includes('profesor_universitario'),
      },
      responsibilities: {
        taxRegime,
        isVatResponsible: isVat,
        isWithholdingAgent: null,
        electronicInvoicingRequired: null,
        verification: taxRegime === 'no_sabe' && isVat === null ? 'pending_verification' : 'confirmed_by_user',
      },
      personalAndBenefits: {
        dependentsCount: dependents,
        mortgageInterest: hasMortgage,
        prepaidHealth: hasPrepaid,
        taxResidence,
        hasForeignIncomeOrAssets:
          activities.includes('ingresos_exterior') || incomeTypes.includes('ingresos_exterior'),
      },
      patrimony: {
        grossPatrimony: parseMoney(patrimonyInput),
        creditCardSpending: parseMoney(cardInput),
        totalPurchases: parseMoney(cardInput),
        bankDepositsAndInvestments: parseMoney(depositsInput),
        verification: patrimonyInput || cardInput || depositsInput ? 'confirmed_by_user' : 'pending_verification',
      },
      obligationsHistory: {
        filedBefore: null,
        filesVat: isVat,
        filesWithholding: null,
        filesSimple: taxRegime === 'simple' ? true : null,
        municipalObligations: null,
        hasDianNotices: null,
      },
      consentAccepted: consent,
      updatedAtISO: new Date().toISOString(),
    };
  }, [
    taxYear,
    activities,
    incomeTypes,
    totalIncomeInput,
    patrimonyInput,
    cardInput,
    depositsInput,
    taxRegime,
    isVat,
    dependents,
    hasMortgage,
    hasPrepaid,
    taxResidence,
    consent,
  ]);

  const evaluation = useMemo(() => evaluateFilingObligation(draftProfile), [draftProfile]);
  const progressPct = Math.round((step / TOTAL_STEPS) * 100);

  return (
    <div className="rounded-2xl border border-violet-200 bg-white p-4 sm:p-5 shadow-md space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-0.5">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-violet-100 px-2.5 py-0.5 text-[11px] font-bold text-[#4C1D95]">
            <Sparkles className="h-3.5 w-3.5" />
            MI PERFIL TRIBUTARIO — DIDU IA
          </div>
          <h3 className="text-sm sm:text-base font-extrabold text-[#2E1065]">
            Año gravable {taxYear} · Paso {step} de {TOTAL_STEPS}
          </h3>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-semibold text-slate-500 hover:text-[#4C1D95]"
          >
            Omitir por ahora
          </button>
        )}
      </div>

      <div className="h-2 w-full overflow-hidden rounded-full bg-violet-100">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#2E1065] via-[#6D28D9] to-[#10B981] transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {step === 1 && (
        <div className="space-y-3">
          <p className="text-xs sm:text-sm text-slate-600 text-justify">
            ¡Bienvenido a <strong>DIDU IA</strong>! Selecciona una o varias actividades que
            desarrollaste en <strong>{taxYear}</strong> para adaptar cada orientación a tu perfil real.
          </p>
          <div className="flex flex-wrap gap-2">
            {ACTIVITY_OPTIONS.map((opt) => {
              const active = activities.includes(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => toggleActivity(opt.id)}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium border transition-all ${
                    active
                      ? 'bg-[#4C1D95] text-white border-[#4C1D95] shadow-sm'
                      : 'bg-white text-slate-700 border-violet-200 hover:border-[#6D28D9] hover:bg-violet-50'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-3">
          <p className="text-xs sm:text-sm font-semibold text-[#2E1065]">
            ¿Cuáles fueron tus fuentes de ingresos en {taxYear}?
          </p>
          <div className="flex flex-wrap gap-2">
            {INCOME_OPTIONS.map((opt) => {
              const active = incomeTypes.includes(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => toggleIncome(opt.id)}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium border transition-all ${
                    active
                      ? 'bg-[#059669] text-white border-[#059669] shadow-sm'
                      : 'bg-white text-slate-700 border-emerald-200 hover:bg-emerald-50'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <div className="pt-1">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Ingresos brutos aproximados totales en {taxYear} (COP, opcional)
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={totalIncomeInput}
              onChange={(e) => setTotalIncomeInput(e.target.value)}
              placeholder="Ej: 75000000"
              className="w-full rounded-xl border border-violet-200 px-3 py-2 text-sm text-slate-800 focus:border-[#6D28D9] focus:outline-none"
            />
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-3">
          <p className="text-xs sm:text-sm font-semibold text-[#2E1065]">
            Responsabilidades en el RUT y residencia fiscal
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-slate-600">Régimen de renta</span>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'ordinario', label: 'Ordinario' },
                  { id: 'simple', label: 'SIMPLE' },
                  { id: 'no_sabe', label: 'No sé' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTaxRegime(opt.id as 'ordinario' | 'simple' | 'no_sabe')}
                    className={`rounded-full px-3 py-1 text-xs font-medium border ${
                      taxRegime === opt.id
                        ? 'bg-[#4C1D95] text-white border-[#4C1D95]'
                        : 'bg-white text-slate-700 border-violet-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-slate-600">¿Responsable de IVA al 31/12/{taxYear}?</span>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { val: true, label: 'Sí' },
                  { val: false, label: 'No' },
                  { val: null, label: 'No sé' },
                ].map((opt) => (
                  <button
                    key={String(opt.val)}
                    type="button"
                    onClick={() => setIsVat(opt.val)}
                    className={`rounded-full px-3 py-1 text-xs font-medium border ${
                      isVat === opt.val
                        ? 'bg-[#4C1D95] text-white border-[#4C1D95]'
                        : 'bg-white text-slate-700 border-violet-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-slate-600">Residencia fiscal</span>
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'colombia', label: 'Residente en Colombia' },
                { id: 'exterior', label: 'Residente en el exterior' },
                { id: 'por_verificar', label: 'Por verificar' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTaxResidence(opt.id as 'colombia' | 'exterior' | 'por_verificar')}
                  className={`rounded-full px-3 py-1 text-xs font-medium border ${
                    taxResidence === opt.id
                      ? 'bg-[#059669] text-white border-[#059669]'
                      : 'bg-white text-slate-700 border-emerald-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {step === 4 && (
        <div className="space-y-3">
          <p className="text-xs sm:text-sm font-semibold text-[#2E1065]">
            Beneficios personales y cifras patrimoniales aproximadas (opcional)
          </p>
          <div className="flex flex-wrap gap-2">
            {[0, 1, 2, 3, 4].map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => setDependents(num)}
                className={`rounded-full px-3 py-1 text-xs font-medium border ${
                  dependents === num
                    ? 'bg-[#4C1D95] text-white border-[#4C1D95]'
                    : 'bg-white text-slate-700 border-violet-200'
                }`}
              >
                {num === 0 ? 'Sin dependientes' : `${num} dependiente${num > 1 ? 's' : ''}`}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setHasMortgage((v) => !v)}
              className={`rounded-full px-3 py-1 text-xs font-medium border ${
                hasMortgage ? 'bg-[#059669] text-white border-[#059669]' : 'bg-white text-slate-700 border-emerald-200'
              }`}
            >
              Crédito hipotecario
            </button>
            <button
              type="button"
              onClick={() => setHasPrepaid((v) => !v)}
              className={`rounded-full px-3 py-1 text-xs font-medium border ${
                hasPrepaid ? 'bg-[#059669] text-white border-[#059669]' : 'bg-white text-slate-700 border-emerald-200'
              }`}
            >
              Medicina prepagada
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              inputMode="numeric"
              value={patrimonyInput}
              onChange={(e) => setPatrimonyInput(e.target.value)}
              placeholder="Patrimonio bruto COP"
              className="rounded-xl border border-violet-200 px-3 py-2 text-xs focus:border-[#6D28D9] focus:outline-none"
            />
            <input
              type="text"
              inputMode="numeric"
              value={cardInput}
              onChange={(e) => setCardInput(e.target.value)}
              placeholder="Consumos tarjeta COP"
              className="rounded-xl border border-violet-200 px-3 py-2 text-xs focus:border-[#6D28D9] focus:outline-none"
            />
            <input
              type="text"
              inputMode="numeric"
              value={depositsInput}
              onChange={(e) => setDepositsInput(e.target.value)}
              placeholder="Consignaciones COP"
              className="rounded-xl border border-violet-200 px-3 py-2 text-xs focus:border-[#6D28D9] focus:outline-none"
            />
          </div>
          <label className="flex items-start gap-2 text-[11px] text-slate-600">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 accent-[#4C1D95]"
            />
            <span>
              Autorizo guardar mi perfil tributario para personalizar las orientaciones de DIDU IA conforme a la Ley 1581 de 2012.
            </span>
          </label>
        </div>
      )}

      {step === 5 && (
        <div className="space-y-3">
          <div className="rounded-xl border border-violet-200 bg-violet-50/70 p-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#2E1065]">
                TU PERFIL TRIBUTARIO DIDU IA
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                  evaluation.status === 'OBLIGADO'
                    ? 'bg-amber-100 text-amber-800 border-amber-300'
                    : evaluation.status === 'NO OBLIGADO'
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                      : 'bg-violet-100 text-violet-800 border-violet-300'
                }`}
              >
                {evaluation.status}
              </span>
            </div>
            <p className="text-xs text-slate-700 text-justify">
              <strong>Actividades:</strong>{' '}
              {activities.length
                ? activities.map((id) => ACTIVITY_OPTIONS.find((o) => o.id === id)?.label || id).join(', ')
                : 'No informadas'}
            </p>
            {evaluation.triggeredReasons.length > 0 && (
              <p className="text-xs text-amber-800">
                <strong>Criterio activo:</strong> {evaluation.triggeredReasons[0]}
              </p>
            )}
            {evaluation.missingFields.length > 0 && (
              <p className="text-[11px] text-slate-600">
                <strong>Por verificar:</strong> {evaluation.missingFields.join(', ')}.
              </p>
            )}
          </div>
          {whatsappUrl && (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#059669] hover:underline"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              ¿Prefieres revisión personalizada con un Contador Público? Ir a WhatsApp
            </a>
          )}
        </div>
      )}

      <div className="flex items-center justify-between pt-2 border-t border-violet-100">
        <button
          type="button"
          onClick={() => (step > 1 ? setStep(step - 1) : onClose?.())}
          className="inline-flex items-center gap-1 rounded-xl border border-violet-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-violet-50"
        >
          {step > 1 ? (
            <>
              <ChevronLeft className="h-3.5 w-3.5" /> Atrás
            </>
          ) : (
            <>
              <RotateCcw className="h-3.5 w-3.5" /> Cerrar
            </>
          )}
        </button>

        {step < TOTAL_STEPS ? (
          <button
            type="button"
            onClick={() => setStep(step + 1)}
            className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#2E1065] to-[#6D28D9] px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:opacity-95"
          >
            Siguiente <ChevronRight className="h-3.5 w-3.5" />
          </button>
        ) : (
          <button
            type="button"
            disabled={!consent}
            onClick={() => onComplete(draftProfile)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#059669] to-[#10B981] px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-50"
          >
            {consent ? <CheckCircle2 className="h-3.5 w-3.5" /> : <ShieldCheck className="h-3.5 w-3.5" />}
            Guardar perfil y continuar
          </button>
        )}
      </div>
    </div>
  );
}
