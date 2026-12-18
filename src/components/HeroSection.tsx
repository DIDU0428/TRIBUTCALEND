import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BellOff,
  BellRing,
  Bot,
  Calendar,
  CheckCircle2,
  Clock,
  Crown,
  ExternalLink,
  Lock,
  PhoneCall,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  estimateArt641Extemporaneity,
  formatCOP,
  formatDateShortEs,
  formatDeadlineRemainingLabel,
  getFormattedSanctionForYear,
  getSubscriptionRemainingDays,
} from '../utils/taxEngine';
import { LiquidSphereClock, getChromaticProgression } from './LiquidSphereClock';
import { DeclarationFiledModal } from './DeclarationFiledModal';
import { AlertsConsequencesModal } from './AlertsConsequencesModal';
import type {
  DeclarationFilingOutcome,
  FiscalProfile,
  MenuSectionId,
  SubscriptionState,
  TaxDeadlineItem,
  TaxYear,
} from '../types';

interface HeroSectionProps {
  fiscalProfile: FiscalProfile;
  subscription: SubscriptionState;
  isPremium?: boolean;
  selectedTaxYear: TaxYear;
  availableYears?: TaxYear[];
  declaredTaxYears?: number[];
  declarationOutcome?: DeclarationFilingOutcome;
  alertsSilenced?: boolean;
  featuredDeadline: TaxDeadlineItem;
  allCompleted: boolean;
  wompiMonthlyUrl?: string;
  monthlyPriceCop?: number;
  annualPriceCop?: number;
  onNavigate: (section: MenuSectionId) => void;
  onSelectTaxYear?: (year: TaxYear) => void;
  onMarkDeclarationFiled?: (
    year: TaxYear,
    opts?: {
      outcome: DeclarationFilingOutcome;
      formNumber?: string;
      filingDate?: string;
      filedOnTime?: boolean;
    }
  ) => void;
  onSilenceAlerts?: (year: TaxYear) => void;
  onReactivateAlerts?: (year: TaxYear) => void;
  onAskDiduOverdue?: (query: string) => void;
}

function getLiveCountdownParts(dueDateISO?: string) {
  if (!dueDateISO) {
    return { months: 0, days: 0, hours: 0, seconds: 0, totalDays: 0, overdue: false };
  }
  const [yrStr, moStr, dyStr] = dueDateISO.split('-');
  const yr = Number(yrStr);
  const mo = Number(moStr);
  const dy = Number(dyStr);
  if (!yr || !mo || !dy) {
    return { months: 0, days: 0, hours: 0, seconds: 0, totalDays: 0, overdue: false };
  }
  const target = new Date(yr, mo - 1, dy, 23, 59, 59).getTime();
  const diff = target - Date.now();
  if (diff <= 0) {
    return { months: 0, days: 0, hours: 0, seconds: 0, totalDays: 0, overdue: true };
  }
  const totalSec = Math.floor(diff / 1000);
  const totalDays = Math.floor(totalSec / 86400);
  const months = Math.floor(totalDays / 30);
  const days = totalDays % 30;
  const hours = Math.floor((totalSec % 86400) / 3600);
  const seconds = totalSecondsMod(totalSec);
  return { months, days, hours, seconds, totalDays, overdue: false };
}

function totalSecondsMod(totalSec: number): number {
  return totalSec % 60;
}

function buildGoogleCalendarHref(deadline: TaxDeadlineItem): string {
  const cleanDate = (deadline.dueDateISO || '').replace(/-/g, '');
  if (!/^\d{8}$/.test(cleanDate)) {
    return 'https://calendar.google.com/calendar/render?action=TEMPLATE';
  }
  const yr = Number(cleanDate.slice(0, 4));
  const mo = Number(cleanDate.slice(4, 6)) - 1;
  const dy = Number(cleanDate.slice(6, 8));
  const nextDay = new Date(yr, mo, dy + 1);
  const endStr = `${nextDay.getFullYear()}${String(nextDay.getMonth() + 1).padStart(2, '0')}${String(nextDay.getDate()).padStart(2, '0')}`;
  const title = encodeURIComponent(`TRIBUTCALEND · ${deadline.title}`);
  const details = encodeURIComponent(
    `Vencimiento DIAN Declaración de Renta Persona Natural (${deadline.lastDigitsGroup}). Organiza tus soportes en TRIBUTCALEND para evitar la sanción mínima de extemporaneidad Art. 639/641 ET.`
  );
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${cleanDate}/${endStr}&details=${details}`;
}

function getPriorityIntensity(rawDays: number, allCompleted: boolean) {
  if (allCompleted) {
    return {
      label: 'Cumplimiento Oficial · Alertas Silenciadas',
      dotClass: 'bg-[#10B981]',
      badgeClass: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]',
      dateAccentClass: 'text-[#A7F3D0]',
      description:
        '¡Felicitaciones! Tu Declaración de Renta Persona Natural figura radicada y tus alertas preventivas quedaron pausadas.',
    };
  }
  if (rawDays <= 0) {
    return {
      label:
        rawDays === 0
          ? 'Vence HOY · Prioridad Máxima'
          : `Vencida · Hace ${Math.abs(rawDays)} día(s)`,
      dotClass: 'bg-[#DC2626] animate-pulse',
      badgeClass: 'bg-[#991B1B] text-white border-[#DC2626]',
      dateAccentClass: 'text-[#FCA5A5]',
      description:
        rawDays === 0
          ? 'Hoy es tu fecha límite oficial ante la DIAN. Radica antes de medianoche para evitar la sanción mínima de 10 UVT.'
          : 'Fecha límite superada: activa el cálculo de extemporaneidad (Art. 641 ET) y regulariza tu declaración cuanto antes.',
    };
  }
  if (rawDays <= 15) {
    return {
      label: 'Urgente · Últimos días para declarar',
      dotClass: 'bg-[#DC2626] animate-pulse',
      badgeClass: 'bg-[#991B1B] text-white border-[#DC2626]',
      dateAccentClass: 'text-[#FECACA]',
      description:
        'Estás en la recta final antes de tu fecha límite DIAN. Tus alertas inteligentes activas por WhatsApp y Correo te acompañan cada día.',
    };
  }
  if (rawDays <= 30) {
    return {
      label: 'Próximo · Ventana final (≤ 30 días)',
      dotClass: 'bg-[#E11D48]',
      badgeClass: 'bg-[#BE123C] text-white border-[#E11D48]',
      dateAccentClass: 'text-[#FDE68A]',
      description:
        'Tu fecha DIAN se acerca. Completa tus soportes en el Checklist PDF y valida tus deducciones legales sin afán.',
    };
  }
  if (rawDays <= 60) {
    return {
      label: 'En Preparación · Alertas Activas',
      dotClass: 'bg-[#EA580C]',
      badgeClass: 'bg-[#FFF7ED] text-[#9A3412] border-[#FDBA74]',
      dateAccentClass: 'text-[#FDE68A]',
      description:
        'Momento ideal para consolidar certificados bancarios, ingresos y deducciones legales antes de tu vencimiento.',
    };
  }
  if (rawDays <= 90) {
    return {
      label: 'En Planeación · Alertas Activas',
      dotClass: 'bg-[#D97706]',
      badgeClass: 'bg-[#FFFBEB] text-[#92400E] border-[#FCD34D]',
      dateAccentClass: 'text-[#FCF6BA]',
      description:
        'Tienes tiempo estratégico para organizar tus soportes con tranquilidad con tus alertas activas por WhatsApp y Correo.',
    };
  }
  return {
    label: 'A Tiempo · Alertas Inteligentes Activas',
    dotClass: 'bg-[#10B981]',
    badgeClass: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]',
    dateAccentClass: 'text-[#6EE7B7]',
    description:
      'Margen preventivo óptimo con alertas activas y personalizables por WhatsApp y Correo para tu Declaración de Renta.',
  };
}

export function HeroSection({
  fiscalProfile,
  subscription,
  isPremium = subscription.isPremium,
  selectedTaxYear,
  availableYears = [],
  declaredTaxYears = [],
  declarationOutcome,
  alertsSilenced = false,
  featuredDeadline,
  allCompleted,
  wompiMonthlyUrl = 'https://checkout.wompi.co/l/7owNkD',
  monthlyPriceCop = 5000,
  annualPriceCop = 50000,
  onNavigate,
  onSelectTaxYear,
  onMarkDeclarationFiled,
  onSilenceAlerts,
  onReactivateAlerts,
  onAskDiduOverdue,
}: HeroSectionProps) {
  const firstName =
    fiscalProfile.firstName?.trim() ||
    fiscalProfile.fullName.split(' ')[0] ||
    'Contribuyente';

  const [countdown, setCountdown] = useState(() =>
    getLiveCountdownParts(featuredDeadline?.dueDateISO)
  );
  const [filedModalOpen, setFiledModalOpen] = useState(false);
  const [silenceModalOpen, setSilenceModalOpen] = useState(false);
  const [estimatedTaxPayableInput, setEstimatedTaxPayableInput] = useState('');

  const isYearDeclared =
    allCompleted || declaredTaxYears.includes(selectedTaxYear);

  useEffect(() => {
    setFiledModalOpen(false);
    setSilenceModalOpen(false);
  }, [selectedTaxYear, isYearDeclared]);

  useEffect(() => {
    setCountdown(getLiveCountdownParts(featuredDeadline?.dueDateISO));
    const timer = window.setInterval(() => {
      setCountdown(getLiveCountdownParts(featuredDeadline?.dueDateISO));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [featuredDeadline?.dueDateISO]);

  const rawDays =
    featuredDeadline.daysRemainingRaw ?? featuredDeadline.daysRemaining;
  const isOverdue = !isYearDeclared && rawDays < 0;
  const days = Math.max(0, rawDays);

  const priorityInfo = getPriorityIntensity(rawDays, isYearDeclared);
  const chromatic = getChromaticProgression(rawDays, isYearDeclared);
  const outcomeLabel =
    declarationOutcome === 'a_tiempo'
      ? 'Presentada a tiempo · Sin sanción'
      : declarationOutcome === 'sin_sancion'
        ? 'Presentada sin sanción'
        : declarationOutcome === 'con_sancion'
          ? 'Presentada con sanción'
          : 'Declaración radicada';

  const isTrial =
    subscription.tier === 'trial_7d' || subscription.tier === 'trial_15d';
  const trialRemainingDays = isTrial
    ? getSubscriptionRemainingDays(subscription.expiresAt)
    : 0;
  const isTrialActive = isTrial && trialRemainingDays > 0;
  const hasPaidCalendarAccess = Boolean(isPremium || isTrialActive);

  const planHeading =
    subscription.tier === 'premium_annual'
      ? 'Plan Premium Anual'
      : subscription.tier === 'premium_monthly'
        ? 'Plan Premium Mensual'
        : isTrialActive
          ? 'Prueba 7 Días (100% Premium)'
          : hasPaidCalendarAccess
            ? 'Plan Premium Activo'
            : 'Plan Gratuito';

  const formattedMonthly = `$${monthlyPriceCop.toLocaleString('es-CO')}`;
  const formattedAnnual = `$${annualPriceCop.toLocaleString('es-CO')}`;

  const planPriceNote =
    subscription.tier === 'premium_annual'
      ? `${formattedAnnual} COP / año · Vence ${subscription.expiresAt ? formatDateShortEs(subscription.expiresAt) : 'al completar 365 días'}`
      : subscription.tier === 'premium_monthly'
        ? `${formattedMonthly} COP / mes · Vence ${subscription.expiresAt ? formatDateShortEs(subscription.expiresAt) : 'al completar 30 días'}`
        : isTrialActive
          ? `${trialRemainingDays} días restantes · Acceso total hasta ${subscription.expiresAt ? formatDateShortEs(subscription.expiresAt) : 'fin de prueba'}`
          : hasPaidCalendarAccess
            ? 'Acceso completo TRIBUTCALEND Premium'
            : '$0 COP · Vigencia permanente';

  const pad2 = (n: number) => String(n).padStart(2, '0');

  const estimatedTaxPayableNum =
    Number(estimatedTaxPayableInput.replace(/[^0-9]/g, '')) || 0;
  const dueCalendarYear = featuredDeadline?.dueYear || selectedTaxYear + 1;
  const sanctionInfo = getFormattedSanctionForYear(dueCalendarYear);
  const sanctionEstimate = estimateArt641Extemporaneity({
    daysLate: Math.max(1, Math.abs(rawDays)),
    taxPayableCop: estimatedTaxPayableNum,
    filingYear: dueCalendarYear,
  });

  const sortedYears = [...availableYears].sort((a, b) => a - b);
  const nextAvailableYear = sortedYears.find((y) => y > selectedTaxYear);

  const milestones = [
    { label: '180 días', active: days <= 180, done: days <= 90 },
    { label: '90 días', active: days <= 90, done: days <= 30 },
    { label: '30 días', active: days <= 30, done: days <= 0 },
    { label: 'Día límite', active: days <= 0, done: isYearDeclared },
  ];

  return (
    <section
      aria-label="Resumen principal"
      className="tc-glass-card rounded-3xl p-5 sm:p-8 space-y-5"
    >
      {/* Promesa de Marca + Indicador de Prioridad */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <p className="text-xs sm:text-[13px] font-semibold text-[#0F172A] leading-snug">
          <span className="text-[#4C1D95] font-extrabold">TRIBUTCALEND · Persona Natural:</span>{' '}
          Calendario tributario inteligente para personas naturales en Colombia con alertas automáticas.
        </p>
        <div
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-bold shrink-0 ${
            hasPaidCalendarAccess
              ? priorityInfo.badgeClass
              : 'bg-[#F5F3FF] text-[#4C1D95] border-[#DDD6FE]'
          }`}
          title={priorityInfo.description}
        >
          <span
            className={`h-2 w-2 rounded-full shrink-0 ${
              hasPaidCalendarAccess ? priorityInfo.dotClass : 'bg-[#6D28D9]'
            }`}
          />
          <span>
            {hasPaidCalendarAccess
              ? priorityInfo.label
              : 'Plan Gratuito · Desbloquea fechas exactas'}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Columna 1: Saludo + Tarjeta de Vencimiento */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-5">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#4C1D95]">
                AG {selectedTaxYear} · Persona Natural · Dígitos {fiscalProfile.lastNitDigits}
              </p>
              {sortedYears.length > 1 && onSelectTaxYear && (
                <div className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-white p-0.5">
                  {sortedYears.map((yr) => (
                    <button
                      key={yr}
                      type="button"
                      onClick={() => onSelectTaxYear(yr)}
                      className={`min-h-[28px] rounded-full px-2.5 font-tabular text-[11px] font-bold transition-colors ${
                        selectedTaxYear === yr
                          ? 'bg-[#4C1D95] text-white'
                          : 'text-[#64748B] hover:text-[#4C1D95]'
                      }`}
                    >
                      AG {yr}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <h1 className="tc-heading-balance mt-1.5 text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A] leading-snug">
              {hasPaidCalendarAccess && !isYearDeclared && !isOverdue && days > 0
                ? `Hola, ${firstName} · Cuentas con ${days} días estratégicos antes de tu vencimiento (${featuredDeadline.formattedDate}).`
                : `Hola, ${firstName}`}
            </h1>
            <p className="mt-1.5 text-xs sm:text-sm text-[#334155] leading-relaxed">
              {hasPaidCalendarAccess
                ? !isYearDeclared && !isOverdue && days > 0
                  ? `Aprovecha tu ventana preventiva para optimizar deducciones legales de tu Declaración de Renta y evitar la sanción mínima de ${sanctionInfo.roundedLabel} (${sanctionInfo.exactLabel} exacto).`
                  : priorityInfo.description
                : `Completa tu perfil fiscal (Correo + WhatsApp + Cédula) para activar tu Prueba Gratuita de 7 Días o adquiere Premium y desbloquea tu calendario exacto DIAN.`}
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] font-tabular">
              <span className="rounded-full border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-1 font-bold text-[#4C1D95]">
                10 UVT {dueCalendarYear}: {sanctionInfo.exactLabel} exacto · {sanctionInfo.roundedLabel} Art. 868
              </span>
            </div>
          </div>

          <div
            className={`rounded-2xl p-5 text-white shadow-[0_18px_36px_-18px_rgba(46,16,101,0.58)] ${
              isYearDeclared && hasPaidCalendarAccess
                ? 'bg-gradient-to-br from-[#047857] via-[#065F46] to-[#064E3B]'
                : isOverdue && hasPaidCalendarAccess
                  ? 'bg-gradient-to-br from-[#991B1B] via-[#7F1D1D] to-[#450A0A] animate-tc-blood-pulse'
                  : 'tc-iridescent-surface'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-xs text-white/85">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Calendar className="h-3.5 w-3.5 text-white/80" />
                <span>
                  {!hasPaidCalendarAccess
                    ? 'Calendario DIAN Persona Natural'
                    : isYearDeclared
                      ? 'Cumplimiento Oficial · Alertas Pausadas'
                      : isOverdue
                        ? 'Vencimiento superado · Art. 641 ET'
                        : 'Vencimiento Declaración de Renta'}
                </span>
              </span>
              <span className="font-tabular">Renta PN</span>
            </div>

            <h2 className="mt-2.5 text-lg font-bold leading-snug">
              {featuredDeadline.title}
            </h2>

            {hasPaidCalendarAccess ? (
              <>
                <div
                  className={`mt-3 rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-2 ${
                    isYearDeclared
                      ? 'border-[#6EE7B7]/40 bg-white/15'
                      : isOverdue || rawDays <= 15
                        ? 'border-[#FCA5A5]/60 bg-[#450A0A]/65'
                        : 'border-white/25 bg-white/12'
                  }`}
                >
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-widest text-white/80">
                      {isYearDeclared
                        ? 'Mi Vencimiento · Cumplido'
                        : isOverdue
                          ? 'Fecha Límite DIAN Vencida'
                          : 'Mi Fecha Límite DIAN'}
                    </p>
                    <p
                      className={`mt-0.5 font-tabular text-xl sm:text-2xl font-black tracking-tight ${
                        isYearDeclared
                          ? 'text-[#A7F3D0]'
                          : isOverdue || rawDays <= 7
                            ? 'text-[#FCA5A5]'
                            : rawDays <= 30
                              ? 'text-[#FDE68A]'
                              : 'text-white'
                      }`}
                    >
                      {featuredDeadline.formattedDate}
                    </p>
                  </div>
                  <span className="rounded-full bg-white/15 border border-white/25 px-3 py-1 font-tabular text-[11px] font-bold text-white">
                    {featuredDeadline.lastDigitsGroup}
                  </span>
                </div>

                {isYearDeclared ? (
                  <div className="mt-3 space-y-3">
                    <div className="rounded-xl bg-white/15 border border-white/25 p-3 text-xs font-semibold text-white flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#DDD6FE] shrink-0 mt-0.5" />
                      <span>
                        Declaración Presentada / Cumplida (AG {selectedTaxYear}). Alertas preventivas silenciadas automáticamente.
                      </span>
                    </div>
                    {nextAvailableYear && onSelectTaxYear && (
                      <button
                        type="button"
                        onClick={() => onSelectTaxYear(nextAvailableYear)}
                        className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-[#2E1065] hover:bg-[#F5F3FF] transition-colors"
                      >
                        <span>Ver próximo Año Gravable {nextAvailableYear}</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ) : isOverdue ? (
                  <div className="mt-3 space-y-3">
                    <div className="rounded-xl bg-white/12 border border-white/20 p-3 text-xs text-white space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold inline-flex items-center gap-1.5">
                          <AlertTriangle className="h-3.5 w-3.5 text-[#DDD6FE] shrink-0" />
                          <span>{formatDeadlineRemainingLabel(featuredDeadline)}</span>
                        </span>
                        <span className="font-tabular text-[11px] text-white/85">
                          {sanctionEstimate.monthsOrFraction} mes(es) / frac.
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-1 border-t border-white/15 text-[11px]">
                        <div>
                          <p className="text-white/75">Sanción mínima (10 UVT):</p>
                          <p className="font-tabular font-extrabold text-white">
                            {formatCOP(sanctionEstimate.minSanctionCop)}
                          </p>
                        </div>
                        <div>
                          <p className="text-white/75">Art. 641 (5%/mes) / Red. 640:</p>
                          <p className="font-tabular font-extrabold text-[#DDD6FE]">
                            {formatCOP(sanctionEstimate.finalSanctionCop)} · {formatCOP(sanctionEstimate.reduced50PctArt640Cop)}
                          </p>
                        </div>
                      </div>

                      <div className="pt-1">
                        <label
                          htmlFor="hero-overdue-tax-input"
                          className="block text-[10px] text-white/80 mb-1"
                        >
                          Impuesto a cargo estimado ($ COP, opcional para 5%/mes):
                        </label>
                        <input
                          id="hero-overdue-tax-input"
                          type="text"
                          inputMode="numeric"
                          value={estimatedTaxPayableInput}
                          onChange={(e) => setEstimatedTaxPayableInput(e.target.value)}
                          placeholder="Ej: 1500000 (si es 0 aplica sanción mínima)"
                          className="w-full rounded-lg border border-white/25 bg-white/95 px-2.5 py-1.5 font-tabular text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const q = `Mi declaración de renta AG ${selectedTaxYear} venció el ${featuredDeadline.formattedDate} (${Math.abs(rawDays)} días de retraso). ¿Cómo calculo la sanción de extemporaneidad Art. 641 ET y aplico la reducción del 50% del Art. 640 ET?`;
                          if (onAskDiduOverdue) {
                            onAskDiduOverdue(q);
                          } else {
                            onNavigate('asistente-ia');
                          }
                        }}
                        className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-full bg-white px-3 py-2 text-[11px] font-bold text-[#991B1B] hover:bg-[#FEF2F2] transition-colors"
                      >
                        <Bot className="h-3.5 w-3.5 shrink-0" />
                        <span>Reducir sanción con DIDU IA</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate('contacto')}
                        className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/15 border border-white/30 px-3 py-2 text-[11px] font-bold text-white hover:bg-white/25 transition-colors"
                      >
                        <PhoneCall className="h-3.5 w-3.5 shrink-0" />
                        <span>Cita urgente Contador</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 space-y-3">
                    <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-white/12 p-2.5 text-center border border-white/15">
                      <div>
                        <p className="font-tabular text-sm font-extrabold text-white leading-none">
                          {pad2(countdown.months)}
                        </p>
                        <p className="mt-0.5 text-[9px] uppercase tracking-wider text-white/75">
                          Meses
                        </p>
                      </div>
                      <div>
                        <p className="font-tabular text-sm font-extrabold text-white leading-none">
                          {pad2(countdown.days)}
                        </p>
                        <p className="mt-0.5 text-[9px] uppercase tracking-wider text-white/75">
                          Días
                        </p>
                      </div>
                      <div>
                        <p className="font-tabular text-sm font-extrabold text-white leading-none">
                          {pad2(countdown.hours)}
                        </p>
                        <p className="mt-0.5 text-[9px] uppercase tracking-wider text-white/75">
                          Horas
                        </p>
                      </div>
                      <div>
                        <p className="font-tabular text-sm font-extrabold text-[#DDD6FE] leading-none">
                          {pad2(countdown.seconds)}
                        </p>
                        <p className="mt-0.5 text-[9px] uppercase tracking-wider text-white/75">
                          Seg
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5 text-center">
                      {milestones.map((ms) => (
                        <div
                          key={ms.label}
                          className={`rounded-lg px-1.5 py-1 text-[9px] font-bold border ${
                            ms.done
                              ? 'bg-white/25 border-white/50 text-white'
                              : ms.active
                                ? 'bg-white/15 border-white/35 text-white'
                                : 'bg-white/5 border-white/10 text-white/65'
                          }`}
                        >
                          {ms.label}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="mt-4 pt-3.5 border-t border-white/15 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {!isYearDeclared && onMarkDeclarationFiled ? (
                      <button
                        type="button"
                        onClick={() => setFiledModalOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/25 px-3.5 py-2 text-[11px] font-bold text-white hover:bg-white/25 transition-colors whitespace-nowrap"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-white" />
                        <span>Ya la presenté</span>
                      </button>
                    ) : (
                      <a
                        href={buildGoogleCalendarHref(featuredDeadline)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/25 px-3.5 py-2 text-[11px] font-bold text-white hover:bg-white/25 transition-colors whitespace-nowrap"
                      >
                        <Calendar className="h-3.5 w-3.5 text-white" />
                        <span>Google Calendar</span>
                      </a>
                    )}

                    {!isYearDeclared && onSilenceAlerts && !alertsSilenced && (
                      <button
                        type="button"
                        onClick={() => setSilenceModalOpen(true)}
                        className="inline-flex items-center gap-1 rounded-full bg-black/20 border border-white/20 px-3 py-2 text-[11px] font-semibold text-white/90 hover:bg-black/30 transition-colors whitespace-nowrap"
                        title="Pausar alertas automáticas"
                      >
                        <BellOff className="h-3.5 w-3.5" />
                        <span>Pausar alertas</span>
                      </button>
                    )}

                    {(isYearDeclared || alertsSilenced) && onReactivateAlerts && (
                      <button
                        type="button"
                        onClick={() => onReactivateAlerts(selectedTaxYear)}
                        className="inline-flex items-center gap-1 rounded-full bg-white/20 border border-white/35 px-3 py-2 text-[11px] font-bold text-white hover:bg-white/30 transition-colors whitespace-nowrap"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Reactivar alertas</span>
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onNavigate(isOverdue ? 'inteligencia' : 'calendario')
                    }
                    className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-bold text-[#2E1065] hover:bg-[#F5F3FF] transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>
                      {isOverdue ? 'Calculadora Art. 641' : 'Ver mi calendario'}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="mt-3 rounded-xl bg-white p-3.5 text-[#0F172A] space-y-2 border border-white/20">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#4C1D95]">
                    <Lock className="h-3.5 w-3.5 shrink-0" />
                    <span>Desbloquear fechas DIAN exactas y alertas 180 días</span>
                  </div>
                  <p className="text-[11px] text-[#334155] leading-snug">
                    Completa tu ficha fiscal (Correo + WhatsApp + Documento) para activar tu Prueba Gratuita de 7 Días o suscríbete desde {formattedMonthly}/mes.
                  </p>
                </div>
                <div className="mt-4 pt-3.5 border-t border-white/15 flex items-center justify-between gap-3">
                  <span className="text-[11px] text-white/80">
                    {featuredDeadline.taxPeriod}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('suscripcion')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-bold text-[#2E1065] hover:bg-[#F5F3FF] transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>Desbloquear acceso</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Columna 2: Esfera Líquida Avanzada con Doble Anillo Orbital */}
        <div
          className={`lg:col-span-4 flex flex-col items-center justify-center rounded-2xl border p-6 text-center shadow-[0_12px_30px_-20px_rgba(76,29,149,0.28)] ${
            isYearDeclared && hasPaidCalendarAccess
              ? 'border-[#A7F3D0] bg-gradient-to-b from-[#ECFDF5]/70 to-white'
              : (isOverdue || rawDays <= 15) && hasPaidCalendarAccess
                ? 'border-[#DC2626] bg-gradient-to-b from-[#FEF2F2]/90 to-white animate-tc-blood-pulse'
                : 'border-[#DDD6FE] bg-white'
          }`}
        >
          {hasPaidCalendarAccess ? (
            <>
              <LiquidSphereClock
                daysRemaining={rawDays}
                dueDateLabel={featuredDeadline.formattedDate}
                isFiled={isYearDeclared}
                isSilenced={alertsSilenced}
                size="md"
              />

              {isYearDeclared && (
                <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] px-3 py-1 text-[11px] font-bold text-[#065F46]">
                  <Award className="h-3.5 w-3.5 text-[#047857]" />
                  <span>{outcomeLabel}</span>
                </div>
              )}

              <div
                className={`mt-3 rounded-2xl border px-4 py-2.5 w-full ${
                  isYearDeclared
                    ? 'border-[#A7F3D0] bg-[#ECFDF5]/70'
                    : isOverdue || rawDays <= 15
                      ? 'border-[#DC2626] bg-[#FEF2F2]'
                      : rawDays <= 30
                        ? 'border-[#FDBA74] bg-[#FFF7ED]'
                        : 'border-[#DDD6FE] bg-[#F5F3FF]/60'
                }`}
              >
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] flex items-center justify-center gap-1">
                  <Clock className={`h-3 w-3 ${isOverdue ? 'text-[#DC2626]' : 'text-[#4C1D95]'}`} />
                  <span>{isOverdue ? 'Venció el' : 'Fecha límite oficial DIAN'}</span>
                </p>
                <p
                  className="mt-0.5 font-tabular text-lg sm:text-xl font-black tracking-tight"
                  style={{
                    color: isYearDeclared
                      ? '#047857'
                      : isOverdue || rawDays <= 7
                        ? '#991B1B'
                        : chromatic.numberColor,
                  }}
                >
                  {featuredDeadline.formattedDate}
                </p>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center justify-center py-6 space-y-3">
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-[#F5F3FF] border-2 border-[#DDD6FE] shadow-inner">
                <Lock className="h-8 w-8 text-[#4C1D95]" />
              </div>
              <p className="text-sm font-extrabold text-[#0F172A]">
                Plan Gratuito · Esfera DIAN Bloqueada
              </p>
              <p className="text-xs text-[#64748B] max-w-xs leading-relaxed">
                Activa tu Prueba de 7 Días o Plan Premium para ver tu Esfera Líquida en vivo y fecha límite exacta DIAN.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('suscripcion')}
                className="tc-btn-3d px-5 py-2.5 text-xs"
              >
                Desbloquear fechas DIAN
              </button>
            </div>
          )}

          {hasPaidCalendarAccess && isYearDeclared && onReactivateAlerts && (
            <button
              type="button"
              onClick={() => onReactivateAlerts(selectedTaxYear)}
              className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-1.5 text-[11px] font-bold text-[#065F46] hover:bg-[#D1FAE5] transition-colors"
            >
              <BellRing className="h-3 w-3" />
              <span>¿Marcaste por error? Reactivar alertas</span>
            </button>
          )}

          {hasPaidCalendarAccess && !isYearDeclared && alertsSilenced && onReactivateAlerts && (
            <button
              type="button"
              onClick={() => onReactivateAlerts(selectedTaxYear)}
              className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-1.5 text-[11px] font-bold text-[#991B1B] hover:bg-[#FEE2E2] transition-colors"
            >
              <BellRing className="h-3 w-3" />
              <span>Alertas pausadas · Reactivar ahora</span>
            </button>
          )}
        </div>

        {/* Columna 3: Tarjeta de Alto Contraste · Tu Plan Actual (Cero Oro, 3 Estados Cromáticos) */}
        {(() => {
          const isPaidPremium = Boolean(isPremium && !isTrialActive);
          const isTrialMode = Boolean(isTrialActive);
          const trialTotalDays = subscription.tier === 'trial_15d' ? 15 : 7;
          const trialProgressPct = Math.max(
            6,
            Math.min(100, Math.round((trialRemainingDays / trialTotalDays) * 100))
          );

          const cardThemeClass = isPaidPremium
            ? 'border border-[#7C3AED]/60 bg-gradient-to-br from-[#2E1065] via-[#4C1D95] to-[#6D28D9] text-white shadow-[0_24px_48px_-18px_rgba(46,16,101,0.68)]'
            : isTrialMode
              ? 'border border-[#60A5FA]/50 bg-gradient-to-br from-[#1E3A8A] via-[#1D4ED8] to-[#3B82F6] text-white shadow-[0_24px_48px_-18px_rgba(30,58,138,0.58)]'
              : 'border border-[#CBD5E1] bg-[#F8FAFC] text-[#0F172A] shadow-[0_12px_28px_-18px_rgba(15,23,42,0.18)]';

          return (
            <div
              className={`lg:col-span-3 flex flex-col justify-between rounded-3xl p-5 transition-all ${cardThemeClass}`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[11px] font-extrabold uppercase tracking-[0.14em] ${
                      isPaidPremium
                        ? 'text-[#EDE9FE]'
                        : isTrialMode
                          ? 'text-[#DBEAFE]'
                          : 'text-[#334155]'
                    }`}
                  >
                    Tu Plan Actual
                  </span>
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-xl border ${
                      isPaidPremium
                        ? 'border-white/30 bg-white/15 text-white backdrop-blur-xs'
                        : isTrialMode
                          ? 'border-white/30 bg-white/15 text-white backdrop-blur-xs'
                          : 'border-[#CBD5E1] bg-white text-[#334155]'
                    }`}
                  >
                    {isPaidPremium ? (
                      <Crown className="h-4.5 w-4.5" />
                    ) : isTrialMode ? (
                      <Sparkles className="h-4.5 w-4.5" />
                    ) : (
                      <ShieldCheck className="h-4 w-4" />
                    )}
                  </div>
                </div>

                <h2
                  className={`mt-2.5 text-xl font-extrabold tracking-tight ${
                    isPaidPremium || isTrialMode ? 'text-white' : 'text-[#0F172A]'
                  }`}
                >
                  {planHeading}
                </h2>

                <div
                  className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-[11px] font-extrabold tracking-wide border ${
                    isPaidPremium
                      ? 'border-[#34D399]/60 bg-[#065F46]/80 text-white'
                      : isTrialMode
                        ? 'border-white/40 bg-white/20 text-white backdrop-blur-xs'
                        : 'border-[#334155] bg-[#334155] text-white'
                  }`}
                >
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-white" />
                  <span>
                    {isPaidPremium
                      ? 'Estado Activo · VIP'
                      : isTrialMode
                        ? 'Prueba Activa · Acceso Total'
                        : 'Plan Explorador'}
                  </span>
                </div>

                <p
                  className={`mt-2.5 text-xs font-tabular font-semibold ${
                    isPaidPremium
                      ? 'text-[#EDE9FE]'
                      : isTrialMode
                        ? 'text-[#EFF6FF]'
                        : 'text-[#334155]'
                  }`}
                >
                  {planPriceNote}
                </p>

                {isTrialMode && (
                  <div className="mt-3 rounded-2xl border border-white/25 bg-white/12 p-3 space-y-2 backdrop-blur-xs">
                    <div className="flex items-center justify-between text-[11px] font-bold text-white">
                      <span>Progreso de tu prueba</span>
                      <span className="font-tabular">
                        {trialRemainingDays} de {trialTotalDays} días
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-white/25">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#93C5FD] via-[#FFFFFF] to-[#6EE7B7] transition-all duration-500"
                        style={{ width: `${trialProgressPct}%` }}
                      />
                    </div>
                  </div>
                )}

                {hasPaidCalendarAccess && subscription.expiresAt && (
                  <div
                    className={`mt-3 rounded-2xl border p-3 text-[11px] space-y-1.5 ${
                      isPaidPremium
                        ? 'border-white/25 bg-white/12 text-white'
                        : 'border-white/25 bg-white/12 text-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={isPaidPremium ? 'text-[#EDE9FE]' : 'text-[#DBEAFE]'}>
                        Vigencia / Renovación:
                      </span>
                      <strong className="font-tabular text-white">
                        {formatDateShortEs(subscription.expiresAt)}
                      </strong>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className={isPaidPremium ? 'text-[#EDE9FE]' : 'text-[#DBEAFE]'}>
                        Tiempo restante:
                      </span>
                      <strong className="font-tabular text-white">
                        {getSubscriptionRemainingDays(subscription.expiresAt)} día(s)
                      </strong>
                    </div>
                  </div>
                )}

                <div
                  className={`mt-4 pt-3.5 border-t space-y-2 text-xs ${
                    isPaidPremium || isTrialMode
                      ? 'border-white/20 text-white'
                      : 'border-[#CBD5E1] text-[#0F172A]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <ShieldCheck
                      className={`h-4 w-4 shrink-0 ${
                        isPaidPremium
                          ? 'text-[#6EE7B7]'
                          : isTrialMode
                            ? 'text-[#BFDBFE]'
                            : 'text-[#334155]'
                      }`}
                    />
                    <span className="font-medium">
                      {hasPaidCalendarAccess
                        ? `Calendario DIAN, Bóveda AG ${selectedTaxYear} y Alertas`
                        : 'Noticias, Conocimiento y Soporte'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <ShieldCheck
                      className={`h-4 w-4 shrink-0 ${
                        isPaidPremium
                          ? 'text-[#EDE9FE]'
                          : isTrialMode
                            ? 'text-[#93C5FD]'
                            : 'text-[#334155]'
                      }`}
                    />
                    <span className="font-medium">
                      {hasPaidCalendarAccess
                        ? 'DIDU IA 24/7 y 5 Herramientas Tributarias'
                        : 'Actualiza a Premium para alertas automáticas'}
                    </span>
                  </div>
                </div>
              </div>

              {isPaidPremium ? (
                <button
                  type="button"
                  onClick={() => onNavigate('suscripcion')}
                  className="mt-5 w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-full bg-white px-4 py-2.5 text-xs font-extrabold text-[#2E1065] shadow-md hover:bg-[#F5F3FF] transition-all whitespace-nowrap"
                >
                  <span>Gestionar membresía VIP</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              ) : isTrialMode ? (
                <button
                  type="button"
                  onClick={() => onNavigate('suscripcion')}
                  className="mt-5 w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-full bg-white px-4 py-2.5 text-xs font-extrabold text-[#1E3A8A] shadow-md hover:bg-[#EFF6FF] transition-all whitespace-nowrap"
                >
                  <span>Asegurar Plan Premium ({formattedMonthly}/mes)</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              ) : (
                <div className="mt-5 space-y-2">
                  <a
                    href={wompiMonthlyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="tc-btn-3d w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs whitespace-nowrap"
              >
                <span>Mejorar a Premium ({formattedMonthly})</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
                  <button
                    type="button"
                    onClick={() => onNavigate('suscripcion')}
                    className="w-full py-1 text-center text-[11px] font-semibold text-[#4C1D95] hover:underline"
                  >
                    Ver plan Mensual y Anual ({formattedAnnual}/año)
                  </button>
                </div>
              )}
            </div>
          );
        })()}
      </div>

      <DeclarationFiledModal
        open={filedModalOpen}
        taxYear={selectedTaxYear}
        dueDateISO={featuredDeadline.dueDateISO}
        dueDateFormatted={featuredDeadline.formattedDate}
        isOverdue={isOverdue}
        onClose={() => setFiledModalOpen(false)}
        onConfirm={(payload) => {
          onMarkDeclarationFiled?.(selectedTaxYear, payload);
          setFiledModalOpen(false);
        }}
      />

      <AlertsConsequencesModal
        open={silenceModalOpen}
        dueDateFormatted={featuredDeadline.formattedDate}
        sanctionMinLabel={
          dueCalendarYear >= 2027
            ? '$557.000 COP (10 UVT 2027 proy.)'
            : '$524.000 COP (10 UVT 2026)'
        }
        onClose={() => setSilenceModalOpen(false)}
        onConfirmSilence={() => {
          onSilenceAlerts?.(selectedTaxYear);
          setSilenceModalOpen(false);
        }}
      />
    </section>
  );
}
