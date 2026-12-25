import { LastThreeDeadlinesCard } from '../components/LastThreeDeadlinesCard';
import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crown,
  Filter,
  GitBranch,
  Lock,
  SearchX,
  ShieldAlert,
  Sparkles,
  Volume2,
} from 'lucide-react';
import {
  LiquidSphereClock,
  getChromaticProgression,
} from '../components/LiquidSphereClock';
import {
  SPANISH_MONTHS_FULL,
  formatDeadlineRemainingLabel,
} from '../utils/taxEngine';
import {
  isSoundEnabled,
  playDeadlineHeartbeat,
  stopHeartbeatSequence,
} from '../utils/soundEngine';
import type {
  FiscalProfile,
  TaxDeadlineItem,
  TaxYear,
  TaxYearFolder,
} from '../types';

type TimelineStatus =
  | 'Cumplida'
  | 'Vencida'
  | 'En riesgo'
  | 'Próxima a vencer <180d'
  | 'Pendiente';

function resolveTimelineStatus(
  item: TaxDeadlineItem,
  yearFolders?: Record<TaxYear, TaxYearFolder>
): { status: TimelineStatus; syncedWithVault: boolean } {
  const targetYear = item.dueYear - 1;
  const folderForDeadline =
    yearFolders?.[targetYear] || yearFolders?.[item.dueYear];
  const hasFiledInVault = Boolean(
    folderForDeadline?.declarations.some(
      (d) =>
        d.status === 'Presentada' &&
        (item.category !== 'renta' ||
          d.formCode.toLowerCase().includes('renta') ||
          d.formCode.toLowerCase().includes('declaraci') ||
          d.formCode.includes('210') ||
          d.formCode.includes('110'))
    )
  );

  if (
    item.status === 'cumplida' ||
    (item.category === 'renta' && hasFiledInVault)
  ) {
    return { status: 'Cumplida', syncedWithVault: hasFiledInVault };
  }
  const rawDays = item.daysRemainingRaw ?? item.daysRemaining;
  if (rawDays < 0) {
    return { status: 'Vencida', syncedWithVault: false };
  }
  if (rawDays <= 15) {
    return { status: 'En riesgo', syncedWithVault: false };
  }
  if (rawDays <= 180) {
    return { status: 'Próxima a vencer <180d', syncedWithVault: false };
  }
  return { status: 'Pendiente', syncedWithVault: false };
}

function getTimelineBadgeStyle(status: TimelineStatus) {
  switch (status) {
    case 'Cumplida':
      return {
        pill: 'bg-[#F5F3FF] text-[#4C1D95] border-[#DDD6FE]',
        dot: 'bg-[#8B5CF6]',
        line: 'border-[#DDD6FE] bg-[#F5F3FF]/50',
      };
    case 'Vencida':
      return {
        pill: 'bg-[#2E1065] text-white border-[#2E1065]',
        dot: 'bg-[#2E1065]',
        line: 'border-[#4C1D95] bg-[#F5F3FF]/75',
      };
    case 'En riesgo':
      return {
        pill: 'bg-[#4C1D95] text-white border-[#4C1D95]',
        dot: 'bg-[#4C1D95]',
        line: 'border-[#6D28D9]/45 bg-[#F5F3FF]/60',
      };
    case 'Próxima a vencer <180d':
      return {
        pill: 'bg-[#6D28D9] text-white border-[#6D28D9]',
        dot: 'bg-[#6D28D9]',
        line: 'border-[#DDD6FE] bg-[#F8FAFC]',
      };
    case 'Pendiente':
      return {
        pill: 'bg-[#F8FAFC] text-[#334155] border-[#E2E8F0]',
        dot: 'bg-[#64748B]',
        line: 'border-[#E2E8F0] bg-white',
      };
  }
}

interface CalendarPageProps {
  deadlines: TaxDeadlineItem[];
  fiscalProfile: FiscalProfile;
  selectedTaxYear?: TaxYear;
  availableYears?: TaxYear[];
  yearFolders?: Record<TaxYear, TaxYearFolder>;
  isPremium?: boolean;
  onUpgrade?: () => void;
  onSelectTaxYear?: (year: TaxYear) => void;
  onToggleDeadlineCompleted: (id: string) => void;
}

const WEEK_HEADERS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

function getCategoryAccent(category: TaxDeadlineItem['category']) {
  switch (category) {
    case 'renta':
      return {
        dot: 'bg-[#4C1D95]',
        chip: 'bg-[#F5F3FF] text-[#4C1D95]',
        label: 'Renta PN',
      };
    default:
      return {
        dot: 'bg-[#8B5CF6]',
        chip: 'bg-[#F5F3FF] text-[#6D28D9]',
        label: 'Calendario DIAN',
      };
  }
}

export function CalendarPage({
  deadlines,
  fiscalProfile,
  selectedTaxYear,
  availableYears = [2025, 2026, 2027],
  yearFolders,
  isPremium = true,
  onUpgrade,
  onSelectTaxYear,
  onToggleDeadlineCompleted,
}: CalendarPageProps) {
  const firstPending =
    deadlines.find((d) => d.status === 'pendiente') || deadlines[0];
  const [viewYear, setViewYear] = useState<number>(
    firstPending ? firstPending.dueYear : new Date().getFullYear()
  );
  const [viewMonth, setViewMonth] = useState<number>(
    firstPending ? firstPending.dueMonth : new Date().getMonth()
  );
  const [selectedDay, setSelectedDay] = useState<number>(
    firstPending ? firstPending.dueDay : new Date().getDate()
  );
  const [timelineFilter, setTimelineFilter] = useState<
    'todas' | TimelineStatus
  >('todas');
  const [yearConfirmBanner, setYearConfirmBanner] = useState<string | null>(null);

  const enrichedDeadlines = useMemo(
    () =>
      deadlines.map((dl) => {
        const resolved = resolveTimelineStatus(dl, yearFolders);
        return {
          ...dl,
          timelineStatus: resolved.status,
          syncedWithVault: resolved.syncedWithVault,
        };
      }),
    [deadlines, yearFolders]
  );

  const monthMatrix = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const startOffset = (firstOfMonth.getDay() + 6) % 7;
    const cells: (number | null)[] = Array.from(
      { length: startOffset },
      () => null
    );
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push(d);
    }
    return cells;
  }, [viewYear, viewMonth]);

  const monthDeadlines = useMemo(
    () =>
      enrichedDeadlines.filter(
        (item) => item.dueYear === viewYear && item.dueMonth === viewMonth
      ),
    [enrichedDeadlines, viewYear, viewMonth]
  );

  const dayDeadlines = monthDeadlines.filter(
    (item) => item.dueDay === selectedDay
  );

  const monthDoneCount = monthDeadlines.filter(
    (d) => d.timelineStatus === 'Cumplida'
  ).length;
  const monthProgressPct =
    monthDeadlines.length > 0
      ? Math.round((monthDoneCount / monthDeadlines.length) * 100)
      : 100;

  const filteredTimeline = enrichedDeadlines.filter((d) =>
    timelineFilter === 'todas' ? true : d.timelineStatus === timelineFilter
  );

  const today = new Date();
  const isCurrentViewMonth =
    today.getFullYear() === viewYear && today.getMonth() === viewMonth;

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
    setSelectedDay(1);
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
    setSelectedDay(1);
  };

  if (!isPremium) {
    return (
      <div className="space-y-6">
        <div className="tc-glass-card rounded-3xl p-6 sm:p-10 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#E2E8F0] pb-6">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F5F3FF] border border-[#DDD6FE] px-3 py-1 text-xs font-bold text-[#4C1D95]">
                <Lock className="h-3.5 w-3.5" />
                <span>Mi Calendario y Vencimientos · Exclusivo Premium</span>
              </span>
              <h1 className="tc-heading-balance mt-3 text-2xl sm:text-3xl font-bold text-[#0F172A]">
                Tu Calendario Tributario DIAN Exacto ({fiscalProfile.lastNitDigits})
              </h1>
              <p className="mt-2 text-sm text-[#334155] max-w-2xl leading-relaxed">
                Desbloquea tus fechas hábiles exactas ante la DIAN para Persona Natural, alertas automáticas todo el año y esfera líquida en vivo.
              </p>
            </div>
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[#F5F3FF] text-[#4C1D95] border border-[#DDD6FE]">
              <Crown className="h-8 w-8" />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-1.5">
              <Check className="h-4 w-4 text-[#4C1D95]" />
              <p className="font-bold text-[#0F172A]">Días hábiles DIAN exactos</p>
              <p className="text-[#64748B]">Calculados con tus últimos 2 dígitos de cédula o NIT y festivos oficiales.</p>
            </div>
            <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-1.5">
              <Check className="h-4 w-4 text-[#6D28D9]" />
              <p className="font-bold text-[#0F172A]">Alertas inteligentes y personalizables</p>
              <p className="text-[#64748B]">Avisos oportunos por WhatsApp y Correo + recordatorios a tu medida, silenciados al declarar.</p>
            </div>
            <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-1.5">
              <Check className="h-4 w-4 text-[#2E1065]" />
              <p className="font-bold text-[#0F172A]">Cero sanciones por olvido</p>
              <p className="text-[#64748B]">Prevención directa frente a la sanción mínima de 10 UVT (Art. 639/641 ET).</p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF]/70 p-5">
            <div>
              <p className="text-xs font-bold text-[#4C1D95]">
                Plan Mensual ($5.000/mes) o Anual ($50.000/año) · Prueba 7 Días al completar perfil
              </p>
              <p className="mt-1 text-sm font-bold text-[#0F172A]">
                Activa tu suscripción y protege todo tu año fiscal hoy mismo.
              </p>
            </div>
            <button
              type="button"
              onClick={onUpgrade}
              className="tc-btn-3d inline-flex items-center justify-center gap-2 px-6 py-3 text-xs whitespace-nowrap shrink-0"
            >
              <Crown className="h-4 w-4" />
              <span>Activar Calendario Premium</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="tc-glass-card tc-elven-gold-border rounded-3xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex flex-col sm:flex-row items-center gap-6">
            <div className="shrink-0">
              <LiquidSphereClock
                size="md"
                daysRemaining={
                  firstPending
                    ? (firstPending.daysRemainingRaw ?? firstPending.daysRemaining)
                    : 0
                }
                isFiled={firstPending?.status === 'cumplida'}
                dueDateLabel={firstPending?.formattedDate}
              />
            </div>
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#4C1D95]">
                <Sparkles className="h-3.5 w-3.5 text-[#6D28D9] tc-icon-3d" />
                <span>
                  Calendario Visual DIAN · Persona Natural · Dígitos {fiscalProfile.lastNitDigits}
                </span>
              </p>
              <h1 className="tc-heading-balance mt-1 text-2xl font-bold text-[#0F172A]">
                Mi calendario y vencimientos tributarios
              </h1>
              {firstPending && (() => {
                const rawD = firstPending.daysRemainingRaw ?? firstPending.daysRemaining;
                const isDone = firstPending.status === 'cumplida';
                const chr = getChromaticProgression(rawD, isDone);
                const overdue = !isDone && rawD < 0;
                return (
                  <div
                    className={`mt-2.5 inline-flex flex-wrap items-center gap-2 rounded-2xl border px-4 py-2 ${
                      isDone
                        ? 'border-[#A7F3D0] bg-[#ECFDF5]'
                        : overdue || rawD <= 15
                          ? 'border-[#FCA5A5] bg-[#FEF2F2]'
                          : 'border-[#DDD6FE] bg-[#F5F3FF]/70'
                    }`}
                  >
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      {overdue ? 'Fecha vencida:' : 'Tu fecha límite DIAN:'}
                    </span>
                    <span
                      className="font-tabular text-lg sm:text-xl font-black"
                      style={{
                        color: isDone
                          ? '#047857'
                          : overdue || rawD <= 7
                            ? '#991B1B'
                            : chr.numberColor,
                      }}
                    >
                      {firstPending.formattedDate}
                    </span>
                  </div>
                );
              })()}
              <p className="mt-2 text-sm text-[#64748B]">
                Fechas hábiles oficiales en Colombia sincronizadas con tu Bóveda y alertas preventivas activas.
              </p>
            </div>
          </div>

          <div className="flex flex-col items-start lg:items-end gap-2">
            {onSelectTaxYear && availableYears.length > 0 && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-1 rounded-full border border-[#DDD6FE] bg-white p-1">
                  <span className="px-2 text-[11px] font-bold text-[#64748B]">
                    Año gravable:
                  </span>
                  {availableYears.map((yr) => (
                    <button
                      key={yr}
                      type="button"
                      onClick={() => {
                        onSelectTaxYear(yr);
                        setYearConfirmBanner(
                          `Vigencia activa confirmada: Año Gravable ${yr}. Tus fechas DIAN y alertas automáticas quedaron vinculadas a este año.`
                        );
                      }}
                      className={`rounded-full px-3 py-1 font-tabular text-xs font-bold transition-colors ${
                        selectedTaxYear === yr
                          ? 'bg-[#4C1D95] text-white'
                          : 'text-[#64748B] hover:text-[#0F172A]'
                      }`}
                    >
                      {yr}
                    </button>
                  ))}
                </div>
                {yearConfirmBanner && (
                  <div className="flex items-center gap-2 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-2 text-[11px] font-semibold text-[#065F46]">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#059669]" />
                    <span>{yearConfirmBanner}</span>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {deadlines.slice(0, 4).map((dl) => {
                const isJumpActive =
                  dl.dueYear === viewYear &&
                  dl.dueMonth === viewMonth &&
                  dl.dueDay === selectedDay;
                return (
                  <button
                    key={dl.id}
                    type="button"
                    onClick={() => {
                      setViewYear(dl.dueYear);
                      setViewMonth(dl.dueMonth);
                      setSelectedDay(dl.dueDay);
                    }}
                    className={`rounded-full border px-3.5 py-2 text-xs font-bold transition-all font-tabular ${
                      isJumpActive
                        ? 'border-[#4C1D95] bg-gradient-to-r from-[#2E1065] to-[#6D28D9] text-white shadow-md'
                        : 'border-[#DDD6FE] bg-white text-[#4C1D95] hover:bg-[#F5F3FF]'
                    }`}
                  >
                    {dl.formattedDate}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-[#64748B]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#4C1D95]" />
              <span>Declaración de Renta Persona Natural</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#10B981]" />
              <span>Cumplida / Presentada</span>
            </span>
          </div>

          {monthDeadlines.length > 0 && (
            <div className="flex items-center gap-2.5 text-xs">
              <span className="font-semibold text-[#64748B]">
                Progreso del mes:
              </span>
              <div className="w-28 h-2 rounded-full bg-[#F5F3FF] border border-[#DDD6FE] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#4C1D95] transition-all duration-500"
                  style={{ width: `${monthProgressPct}%` }}
                />
              </div>
              <span className="font-tabular font-bold text-[#4C1D95]">
                {monthProgressPct}%
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 tc-glass-card rounded-3xl p-6">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-lg font-bold text-[#0F172A] flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F5F3FF] text-[#4C1D95]">
                <CalendarDays className="h-4 w-4" />
              </span>
              <span>
                {SPANISH_MONTHS_FULL[viewMonth]} {viewYear}
              </span>
            </h2>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label="Mes anterior"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E2E8F0] text-[#0F172A] hover:bg-[#F5F3FF] hover:text-[#4C1D95] transition-colors"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="Mes siguiente"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E2E8F0] text-[#0F172A] hover:bg-[#F5F3FF] hover:text-[#4C1D95] transition-colors"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2 text-center text-xs font-semibold text-[#64748B] mb-2">
            {WEEK_HEADERS.map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-2">
            {monthMatrix.map((day, idx) => {
              if (day === null) {
                return <div key={`empty-${idx}`} className="h-16 sm:h-18" />;
              }
              const eventsOnDay = monthDeadlines.filter(
                (item) => item.dueDay === day
              );
              const hasEvent = eventsOnDay.length > 0;
              const isSelected = selectedDay === day;
              const isToday = isCurrentViewMonth && today.getDate() === day;
              const allDone =
                hasEvent &&
                eventsOnDay.every((e) => e.timelineStatus === 'Cumplida');
              const isUrgent =
                hasEvent &&
                !allDone &&
                eventsOnDay.some((e) => e.daysRemaining <= 15);

              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => setSelectedDay(day)}
                  className={`relative h-16 sm:h-18 rounded-2xl border p-2 flex flex-col items-center justify-between transition-all duration-200 ${
                    isSelected
                      ? 'border-[#4C1D95] bg-gradient-to-br from-[#2E1065] to-[#6D28D9] text-white shadow-lg'
                      : hasEvent
                        ? allDone
                          ? 'border-[#DDD6FE] bg-[#F5F3FF] text-[#4C1D95]'
                          : isUrgent
                            ? 'border-[#2E1065] bg-[#F5F3FF] text-[#2E1065]'
                            : 'border-[#8B5CF6]/45 bg-[#F8FAFC] text-[#0F172A] hover:bg-[#F5F3FF]'
                        : isToday
                          ? 'border-[#6D28D9] bg-[#F5F3FF]/45 text-[#0F172A]'
                          : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F8FAFC] hover:border-[#DDD6FE]'
                  }`}
                >
                  <div className="w-full flex items-center justify-between">
                    <span className="font-tabular text-xs font-bold">{day}</span>
                    {isToday && !isSelected && (
                      <span className="h-1.5 w-1.5 rounded-full bg-[#6D28D9]" />
                    )}
                  </div>

                  {hasEvent && (
                    <div className="w-full flex items-center justify-center gap-1">
                      {eventsOnDay.slice(0, 3).map((ev) => {
                        const acc = getCategoryAccent(ev.category);
                        return (
                          <span
                            key={ev.id}
                            className={`h-2 w-2 rounded-full ${
                              isSelected
                                ? 'bg-white'
                                : allDone
                                  ? 'bg-[#8B5CF6]'
                                  : acc.dot
                            }`}
                          />
                        );
                      })}
                      <span
                        className={`text-[10px] font-bold ${
                          isSelected ? 'text-white/95' : 'text-[#4C1D95]'
                        }`}
                      >
                        {eventsOnDay.length > 1
                          ? `${eventsOnDay.length}`
                          : allDone
                            ? 'OK'
                            : 'Vence'}
                      </span>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-4 space-y-4">
          {firstPending && (
            <div className="tc-glass-card rounded-2xl border border-[#DDD6FE] bg-gradient-to-br from-[#F5F3FF]/70 to-white p-4 flex items-center gap-3">
              <LiquidSphereClock
                size={84}
                daysRemaining={firstPending.daysRemainingRaw ?? firstPending.daysRemaining}
                isFiled={firstPending.status === 'cumplida'}
                showStatusPill={false}
              />
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-[#4C1D95]">
                  Próximo vencimiento
                </p>
                <p className="text-xs font-bold text-[#0F172A] truncate">
                  {firstPending.title}
                </p>
                <p className="font-tabular text-[11px] text-[#6D28D9] font-semibold">
                  {formatDeadlineRemainingLabel(firstPending)} · {firstPending.formattedDate}
                </p>
              </div>
            </div>
          )}

          <div className="tc-glass-card rounded-3xl p-6">
            <h3 className="text-base font-bold text-[#0F172A]">
              {selectedDay} de {SPANISH_MONTHS_FULL[viewMonth]} {viewYear}
            </h3>
            <p className="mt-1 text-xs text-[#64748B]">
              {monthDeadlines.length} vencimiento(s) programado(s) en este mes
            </p>

            <div className="mt-4 space-y-3">
              {dayDeadlines.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#DDD6FE] bg-[#F5F3FF]/45 p-5 text-center">
                  <p className="text-xs font-medium text-[#64748B]">
                    No hay vencimientos en esta fecha. Usa los botones de fecha arriba para saltar a tu próximo vencimiento DIAN.
                  </p>
                </div>
              ) : (
                dayDeadlines.map((item) => {
                  const isDone = item.timelineStatus === 'Cumplida';
                  const acc = getCategoryAccent(item.category);
                  return (
                    <div
                      key={item.id}
                      className={`rounded-2xl border p-4 transition-all ${
                        isDone
                          ? 'border-[#DDD6FE] bg-[#F5F3FF]/70'
                          : 'border-[#E2E8F0] bg-[#F8FAFC]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${acc.chip}`}>
                          {item.formCode}
                        </span>
                        <span className="font-tabular text-[11px] font-semibold text-[#64748B]">
                          {item.lastDigitsGroup}
                        </span>
                      </div>
                      <h4 className="mt-2 text-sm font-bold text-[#0F172A]">
                        {item.title}
                      </h4>
                      <p className="mt-1.5 text-xs text-[#334155] leading-relaxed">
                        {item.description}
                      </p>
                      {item.syncedWithVault && (
                        <p className="mt-1.5 text-[10px] font-bold text-[#4C1D95]">
                          Sincronizada con declaración archivada en Bóveda
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => onToggleDeadlineCompleted(item.id)}
                        className={`mt-3 w-full inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-colors ${
                          isDone ? 'tc-btn-3d-secondary' : 'tc-btn-3d'
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>{isDone ? 'Presentada' : 'Marcar como cumplida'}</span>
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Línea de tiempo multianual sin border-l-* */}
      <div className="tc-glass-card rounded-3xl p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-[#4C1D95] flex items-center gap-1.5">
              <GitBranch className="h-4 w-4 text-[#6D28D9]" />
              <span>Línea de Tiempo Multianual Sincronizada</span>
            </p>
            <h2 className="mt-0.5 text-lg font-bold text-[#0F172A]">
              Estado de tus obligaciones tributarias
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                'todas',
                'Vencida',
                'En riesgo',
                'Próxima a vencer <180d',
                'Pendiente',
                'Cumplida',
              ] as const
            ).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setTimelineFilter(st)}
                className={`rounded-xl px-3 py-1.5 text-[11px] font-bold border transition-colors ${
                  timelineFilter === st
                    ? 'border-[#4C1D95] bg-[#4C1D95] text-white'
                    : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {st === 'todas' ? 'Todas' : st}
              </button>
            ))}
          </div>
        </div>

        <div className="relative pl-6 space-y-3">
          <div
            aria-hidden="true"
            className="absolute left-2 top-3 bottom-3 w-0.5 bg-[#DDD6FE]"
          />
          {filteredTimeline.map((item) => {
            const stStyle = getTimelineBadgeStyle(item.timelineStatus);
            const isDone = item.timelineStatus === 'Cumplida';
            return (
              <div
                key={item.id}
                className={`relative rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${stStyle.line}`}
              >
                <span
                  aria-hidden="true"
                  className={`absolute -left-[22px] top-6 h-3 w-3 rounded-full ring-4 ring-white ${stStyle.dot}`}
                />
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-bold ${stStyle.pill}`}
                    >
                      {(item.timelineStatus === 'Vencida' ||
                        item.timelineStatus === 'En riesgo') && (
                        <ShieldAlert className="h-3 w-3" />
                      )}
                      {item.timelineStatus === 'Próxima a vencer <180d' && (
                        <AlertTriangle className="h-3 w-3" />
                      )}
                      {item.timelineStatus === 'Cumplida' && (
                        <CheckCircle2 className="h-3 w-3" />
                      )}
                      <span>{item.timelineStatus}</span>
                    </span>
                    <span className="font-tabular font-bold text-[#0F172A]">
                      {item.formattedDate}
                    </span>
                    <span className="text-[#64748B] font-tabular">
                      · {item.formCode} · {item.lastDigitsGroup}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-[#0F172A]">
                    {item.title}
                  </p>
                  <p className="text-xs text-[#64748B]">{item.description}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setViewYear(item.dueYear);
                      setViewMonth(item.dueMonth);
                      setSelectedDay(item.dueDay);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="tc-btn-3d-secondary px-3 py-1.5 text-[11px]"
                  >
                    Ver en mes
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleDeadlineCompleted(item.id)}
                    className={`px-3 py-1.5 text-[11px] font-bold rounded-xl transition-colors ${
                      isDone
                        ? 'bg-[#F5F3FF] text-[#4C1D95] border border-[#DDD6FE]'
                        : 'tc-btn-3d'
                    }`}
                  >
                    {isDone ? 'Presentada' : 'Completar'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface DeadlinesPageProps {
  deadlines: TaxDeadlineItem[];
  yearFolders?: Record<TaxYear, TaxYearFolder>;
  isPremium?: boolean;
  onUpgrade?: () => void;
  searchQuery: string;
  onClearSearch: () => void;
  onToggleDeadlineCompleted: (id: string) => void;
}

export function DeadlinesPage({
  deadlines,
  yearFolders,
  isPremium = true,
  onUpgrade,
  searchQuery,
  onClearSearch,
  onToggleDeadlineCompleted,
}: DeadlinesPageProps) {
  const [statusFilter, setStatusFilter] = useState<'todos' | TimelineStatus>(
    'todos'
  );

  const enrichedDeadlines = useMemo(
    () =>
      deadlines.map((item) => {
        const resolved = resolveTimelineStatus(item, yearFolders);
        return {
          ...item,
          timelineStatus: resolved.status,
          syncedWithVault: resolved.syncedWithVault,
        };
      }),
    [deadlines, yearFolders]
  );

  const nextPendingDeadline =
    enrichedDeadlines.find((item) => item.timelineStatus !== 'Cumplida') ||
    enrichedDeadlines[0];
  const allCompleted = enrichedDeadlines.every(
    (item) => item.timelineStatus === 'Cumplida'
  );
  const nextRawDays = nextPendingDeadline
    ? (nextPendingDeadline.daysRemainingRaw ?? nextPendingDeadline.daysRemaining)
    : 30;
  const isUrgentHeartbeat = !allCompleted && nextRawDays <= 2;

  useEffect(() => {
    if (!isPremium || !nextPendingDeadline || allCompleted) return;
    playDeadlineHeartbeat(nextRawDays, { isFiled: allCompleted });
    return () => {
      stopHeartbeatSequence();
    };
  }, [isPremium, nextPendingDeadline?.id, nextRawDays, allCompleted]);

  const visibleDeadlines = enrichedDeadlines.filter((item) =>
    statusFilter === 'todos' ? true : item.timelineStatus === statusFilter
  );

  if (!isPremium) {
    return (
      <div className="space-y-6">
      <div className="mb-5"><LastThreeDeadlinesCard /></div>
        <div className="tc-glass-card rounded-3xl p-6 sm:p-10 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#E2E8F0] pb-6">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#F5F3FF] border border-[#DDD6FE] px-3 py-1 text-xs font-bold text-[#4C1D95]">
                <Lock className="h-3.5 w-3.5" />
                <span>Vencimientos Exactos DIAN · Exclusivo Plan Premium</span>
              </span>
              <h1 className="tc-heading-balance mt-3 text-2xl sm:text-3xl font-bold text-[#0F172A]">
                Tus fechas exactas de vencimiento y cuenta regresiva
              </h1>
              <p className="mt-2 text-sm text-[#334155] max-w-2xl leading-relaxed">
                Completa tu ficha fiscal para activar tu Prueba Gratuita de 7 Días o adquiere Plan Premium ($5.000/mes · $50.000/año) para ver tus fechas exactas DIAN y alertas desde 180 días antes.
              </p>
            </div>
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[#F5F3FF] text-[#4C1D95] border border-[#DDD6FE]">
              <Crown className="h-8 w-8" />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF]/70 p-5">
            <div>
              <p className="text-xs font-bold text-[#4C1D95]">
                Plan Mensual ($5.000/mes) o Plan Anual ($50.000/año)
              </p>
              <p className="mt-1 text-sm font-bold text-[#0F172A]">
                Evita sanciones por extemporaneidad activando tus fechas exactas DIAN hoy mismo.
              </p>
            </div>
            <button
              type="button"
              onClick={onUpgrade}
              className="tc-btn-3d inline-flex items-center justify-center gap-2 px-6 py-3 text-xs whitespace-nowrap shrink-0 min-h-[44px]"
            >
              <Crown className="h-4 w-4" />
              <span>Activar Vencimientos Premium</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="tc-glass-card tc-elven-gold-border rounded-3xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex flex-col sm:flex-row items-center gap-6">
          <div className="shrink-0">
            <LiquidSphereClock
              size="md"
              daysRemaining={
                nextPendingDeadline
                  ? (nextPendingDeadline.daysRemainingRaw ??
                    nextPendingDeadline.daysRemaining)
                  : 0
              }
              isFiled={allCompleted}
              dueDateLabel={nextPendingDeadline?.formattedDate}
            />
          </div>
          <div className="text-center sm:text-left space-y-2">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#4C1D95]">
              Motor Tributario Colombia · Esfera Líquida en Vivo
            </p>
            <h1 className="tc-heading-balance text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
              Mis vencimientos y estado de cumplimiento
            </h1>
            {nextPendingDeadline && (() => {
              const rawD =
                nextPendingDeadline.daysRemainingRaw ??
                nextPendingDeadline.daysRemaining;
              const chr = getChromaticProgression(rawD, allCompleted);
              const overdue = !allCompleted && rawD < 0;
              return (
                <div
                  className={`inline-flex flex-wrap items-center gap-2.5 rounded-2xl border px-4 py-2.5 ${
                    allCompleted
                      ? 'border-[#A7F3D0] bg-[#ECFDF5]'
                      : overdue || rawD <= 15
                        ? 'border-[#FCA5A5] bg-[#FEF2F2]'
                        : 'border-[#DDD6FE] bg-[#F5F3FF]/70'
                  }`}
                >
                  <span className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                    {overdue ? 'Venció el:' : 'Fecha límite oficial:'}
                  </span>
                  <span
                    className="font-tabular text-xl sm:text-2xl font-black"
                    style={{
                      color: allCompleted
                        ? '#047857'
                        : overdue || rawD <= 7
                          ? '#991B1B'
                          : chr.numberColor,
                    }}
                  >
                    {nextPendingDeadline.formattedDate}
                  </span>
                </div>
              );
            })()}
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 pt-1">
              <p className="text-sm text-[#64748B] max-w-xl">
                Cuenta regresiva cromática en tiempo real sincronizada con Mis Declaraciones y alertas inteligentes por Push, Correo y WhatsApp.
              </p>
              {!allCompleted && nextPendingDeadline && (
                <button
                  type="button"
                  onClick={() =>
                    playDeadlineHeartbeat(nextRawDays, {
                      isFiled: false,
                      force: true,
                    })
                  }
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold transition-colors ${
                    isUrgentHeartbeat
                      ? 'border-[#FCA5A5] bg-[#FEF2F2] text-[#991B1B] hover:bg-[#FEE2E2]'
                      : 'border-[#DDD6FE] bg-[#F5F3FF] text-[#4C1D95] hover:bg-[#EDE9FE]'
                  }`}
                  title="Reproducir latido sonoro del vencimiento"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  <span>
                    {isUrgentHeartbeat
                      ? 'Latido urgente activo (≤ 2 días)'
                      : isSoundEnabled()
                        ? 'Latido sonoro activo'
                        : 'Probar latido'}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 p-1 rounded-full bg-[#F8FAFC] border border-[#E2E8F0] overflow-x-auto self-center lg:self-auto">
          <Filter className="h-3.5 w-3.5 text-[#64748B] ml-2 shrink-0" />
          {(
            [
              ['todos', 'Todos'],
              ['Vencida', 'Vencidas'],
              ['En riesgo', 'En riesgo'],
              ['Próxima a vencer <180d', '<180 días'],
              ['Pendiente', 'Pendientes'],
              ['Cumplida', 'Cumplidas'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap ${
                statusFilter === key
                  ? 'bg-[#4C1D95] text-white'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {nextPendingDeadline && (() => {
        const rawD = nextPendingDeadline.daysRemainingRaw ?? nextPendingDeadline.daysRemaining;
        const chr = getChromaticProgression(rawD, allCompleted);
        return (
          <div
            className={`tc-glass-card rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              chr.isOverdue
                ? 'border-[#DC2626] bg-[#FEF2F2]'
                : allCompleted
                  ? 'border-[#A7F3D0] bg-[#ECFDF5]'
                  : 'border-[#DDD6FE] bg-[#F5F3FF]/65'
            }`}
          >
            <div className="flex items-center gap-3">
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-sm"
                style={{ backgroundColor: chr.ringPrimary }}
              >
                <Clock className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wider" style={{ color: chr.badgeText }}>
                  {chr.label} · {nextPendingDeadline.title}
                </p>
                <p className="text-xs text-[#334155]">
                  {allCompleted
                    ? 'Todas tus obligaciones de esta vigencia se encuentran cumplidas.'
                    : `Fecha límite DIAN: ${nextPendingDeadline.formattedDate} · ${formatDeadlineRemainingLabel(nextPendingDeadline)}`}
                </p>
              </div>
            </div>
            <span
              className="self-start sm:self-center rounded-full border px-3 py-1 font-tabular text-xs font-extrabold"
              style={{
                backgroundColor: chr.badgeBg,
                color: chr.badgeText,
                borderColor: chr.badgeBorder,
              }}
            >
              {chr.sublabel}
            </span>
          </div>
        );
      })()}

      {visibleDeadlines.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#DDD6FE] bg-white p-10 text-center">
          <SearchX className="h-8 w-8 text-[#4C1D95] mx-auto" />
          <h2 className="mt-3 text-base font-bold text-[#0F172A]">
            No encontramos vencimientos con los filtros actuales
          </h2>
          <p className="mt-1 text-xs text-[#64748B]">
            {searchQuery
              ? `Búsqueda activa: "${searchQuery}"`
              : 'Prueba cambiando el filtro de estado.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setStatusFilter('todos');
              onClearSearch();
            }}
            className="tc-btn-3d-secondary mt-4 px-4 py-2 text-xs"
          >
            Restablecer filtros
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleDeadlines.map((item) => {
            const isDone = item.timelineStatus === 'Cumplida';
            const badgeStyle = getTimelineBadgeStyle(item.timelineStatus);

            return (
              <div
                key={item.id}
                className="tc-glass-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3.5">
                  <LiquidSphereClock
                    size={78}
                    daysRemaining={item.daysRemainingRaw ?? item.daysRemaining}
                    isFiled={isDone}
                    showStatusPill={false}
                  />
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                      <span className="font-semibold text-[#4C1D95]">
                        {item.obligationType}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-tabular">{item.formCode}</span>
                      <span aria-hidden="true">·</span>
                      {(() => {
                        const rawD = item.daysRemainingRaw ?? item.daysRemaining;
                        const overdue = !isDone && rawD < 0;
                        const chr = getChromaticProgression(rawD, isDone);
                        return (
                          <span
                            className={`rounded-full px-2.5 py-0.5 font-tabular text-sm font-black ${
                              isDone
                                ? 'bg-[#ECFDF5] text-[#047857]'
                                : overdue || rawD <= 15
                                  ? 'bg-[#FEF2F2] text-[#991B1B] border border-[#FCA5A5]'
                                  : 'bg-[#F5F3FF]'
                            }`}
                            style={
                              !isDone && !overdue && rawD > 15
                                ? { color: chr.numberColor }
                                : undefined
                            }
                          >
                            {item.formattedDate}
                          </span>
                        );
                      })()}
                      <span aria-hidden="true">·</span>
                      <span>{item.lastDigitsGroup}</span>
                    </div>
                    <h2
                      className={`text-base font-bold ${
                        isDone
                          ? 'text-[#64748B] line-through'
                          : 'text-[#0F172A]'
                      }`}
                    >
                      {item.title}
                    </h2>
                    <p className="text-xs text-[#64748B] max-w-2xl">
                      {item.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold font-tabular ${badgeStyle.pill}`}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    {isDone
                      ? item.syncedWithVault
                        ? 'Cumplida (Bóveda)'
                        : 'Presentada'
                      : `${item.timelineStatus} · ${formatDeadlineRemainingLabel(item)}`}
                  </span>

                  <button
                    type="button"
                    onClick={() => onToggleDeadlineCompleted(item.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
                      isDone ? 'tc-btn-3d-secondary' : 'tc-btn-3d'
                    }`}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>{isDone ? 'Presentada' : 'Marcar cumplida'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
