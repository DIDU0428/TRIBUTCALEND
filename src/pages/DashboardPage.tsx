import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  BellRing,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Crown,
  FileSpreadsheet,
  Newspaper,
  Plus,
  Scale,
  Smartphone,
  Timer,
  Trash2,
  Wrench,
} from 'lucide-react';
import {
  getDevicePushStatus,
  requestAndEnableDevicePush,
  sendSelfTestPush,
  type DevicePushStatus,
} from '../utils/webPushClient';
import { HeroSection } from '../components/HeroSection';
import { DevicePushStatusCard } from '../components/DevicePushStatusCard';
import { KpiRow } from '../components/KpiRow';
import { MiddleCardsRow } from '../components/MiddleCardsRow';
import { BottomCardsRow } from '../components/BottomCardsRow';
import {
  formatCOP,
  formatDeadlineRemainingLabel,
  getActiveTopesSummary,
  getAutoFiscalYears,
  getFormattedSanctionForYear,
  getSubscriptionRemainingDays,
} from '../utils/taxEngine';
import type {
  AppGlobalConfig,
  CustomUserAlert,
  DeclarationFilingOutcome,
  FiscalProfile,
  GlobalTaxYearConfig,
  MenuSectionId,
  NewsArticle,
  RecommendationItem,
  UserProfile,
  SubscriptionState,
  TaxCalendarTable,
  TaxDeadlineItem,
  TaxYear,
} from '../types';

interface DashboardPageProps {
  currentUserUid?: string;
  fiscalProfile: FiscalProfile;
  subscription: SubscriptionState;
  isPremium?: boolean;
  selectedTaxYear: TaxYear;
  availableYears?: TaxYear[];
  declaredTaxYears?: number[];
  declarationOutcomes?: UserProfile['declarationOutcomes'];
  alertsSilenced?: boolean;
  globalTaxYears?: GlobalTaxYearConfig[];
  taxCalendars?: TaxCalendarTable[];
  appConfig?: AppGlobalConfig;
  allDeadlines: TaxDeadlineItem[];
  filteredDeadlines: TaxDeadlineItem[];
  searchQuery: string;
  onClearSearch: () => void;
  onToggleDeadlineCompleted: (id: string) => void;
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
  news: NewsArticle[];
  onSelectNews: (article: NewsArticle) => void;
  recommendations: RecommendationItem[];
  onToggleRecommendation: (id: string) => void;
  filedDeclarationsCount: number;
  totalDeclarationsCount: number;
  onUpdateCustomAlerts?: (nextAlerts: CustomUserAlert[]) => void;
  onNavigate: (section: MenuSectionId) => void;
}

export function DashboardPage({
  currentUserUid = 'user-local',
  fiscalProfile,
  subscription,
  isPremium = subscription.isPremium,
  selectedTaxYear,
  availableYears = [],
  declaredTaxYears = [],
  declarationOutcomes,
  alertsSilenced = false,
  globalTaxYears = [],
  taxCalendars = [],
  appConfig,
  allDeadlines,
  filteredDeadlines,
  searchQuery,
  onClearSearch,
  onToggleDeadlineCompleted,
  onSelectTaxYear,
  onMarkDeclarationFiled,
  onSilenceAlerts,
  onReactivateAlerts,
  onAskDiduOverdue,
  news,
  onSelectNews,
  recommendations,
  onToggleRecommendation,
  filedDeclarationsCount,
  totalDeclarationsCount,
  onUpdateCustomAlerts,
  onNavigate,
}: DashboardPageProps) {
  const [showAddAlertBox, setShowAddAlertBox] = useState(false);
  const [newAlertLabel, setNewAlertLabel] = useState('');
  const [newAlertDaysBefore, setNewAlertDaysBefore] = useState('15');
  const [newAlertDate, setNewAlertDate] = useState('');
  const [newAlertTime, setNewAlertTime] = useState('09:00');
  const [newAlertFreq, setNewAlertFreq] = useState('Única vez');
  const [newAlertEmail, setNewAlertEmail] = useState(true);
  const [newAlertWhatsapp, setNewAlertWhatsapp] = useState(true);
  const [alertFeedback, setAlertFeedback] = useState<string | null>(null);
  const [pushStatus, setPushStatus] = useState<DevicePushStatus | null>(null);
  const [pushBusy, setPushBusy] = useState(false);

  useEffect(() => {
    void getDevicePushStatus().then(setPushStatus).catch(() => {});
  }, []);

  const handleEnableDevicePush = async () => {
    setPushBusy(true);
    setAlertFeedback(null);
    try {
      const res = await requestAndEnableDevicePush({
        uid: currentUserUid,
        email: fiscalProfile.email || '',
        fullName: fiscalProfile.fullName || '',
      });
      setPushStatus(res.status);
      setAlertFeedback(res.message);
    } finally {
      setPushBusy(false);
    }
  };

  const handleSendSelfTestPush = async () => {
    setPushBusy(true);
    setAlertFeedback(null);
    try {
      const res = await sendSelfTestPush({
        uid: currentUserUid,
        email: fiscalProfile.email || '',
        title: 'TRIBUTCALEND · Alerta Push en Tiempo Real',
        body: `Confirmado para ${fiscalProfile.fullName || 'tu cuenta'}: tus notificaciones en este dispositivo funcionan al 100%.`,
      });
      setAlertFeedback(res.detail);
    } finally {
      setPushBusy(false);
    }
  };
  const isYearSilenced = declaredTaxYears.includes(selectedTaxYear);
  const pendingDeadlines = isYearSilenced
    ? []
    : allDeadlines.filter((item) => item.status === 'pendiente');
  const completedCount = isYearSilenced
    ? allDeadlines.length
    : allDeadlines.length - pendingDeadlines.length;
  const earlyAlertsCount = pendingDeadlines.filter(
    (d) => (d.daysRemainingRaw ?? d.daysRemaining) <= 180
  ).length;
  const allCompleted = isYearSilenced || pendingDeadlines.length === 0;
  const featuredDeadline = pendingDeadlines[0] || allDeadlines[0];
  const featuredRawDays = featuredDeadline
    ? (featuredDeadline.daysRemainingRaw ?? featuredDeadline.daysRemaining)
    : 0;
  const isOverdueFeatured = !allCompleted && featuredRawDays < 0;
  const progressPercentage =
    allDeadlines.length > 0
      ? Math.round((completedCount / allDeadlines.length) * 100)
      : 100;

  const isTrial =
    subscription.tier === 'trial_7d' || subscription.tier === 'trial_15d';
  const trialDaysLeft = isTrial
    ? getSubscriptionRemainingDays(subscription.expiresAt)
    : 0;

  const autoFiscal = useMemo(() => getAutoFiscalYears(), []);
  const latestNewsTitle =
    news[0]?.title ||
    `Reforma y topes DIAN AG ${autoFiscal.taxableYear} / Cal ${autoFiscal.calendarYear}`;

  const activeTopes = useMemo(
    () =>
      getActiveTopesSummary(
        globalTaxYears,
        taxCalendars,
        appConfig?.autoSyncFiscalYear !== false
          ? autoFiscal.calendarYear
          : appConfig?.activeTaxYear
      ),
    [
      globalTaxYears,
      taxCalendars,
      appConfig?.activeTaxYear,
      appConfig?.autoSyncFiscalYear,
      autoFiscal.calendarYear,
    ]
  );

  const multiYearCards = useMemo(() => {
    const baseYears =
      availableYears.length > 0
        ? [...availableYears].sort((a, b) => a - b)
        : [autoFiscal.taxableYear - 1, autoFiscal.taxableYear, autoFiscal.calendarYear];
    return baseYears.map((yr) => {
      const isDeclared = declaredTaxYears.includes(yr);
      const isCurrent = yr === selectedTaxYear;
      const statusLabel = isDeclared
        ? 'Cumplida'
        : isCurrent
          ? 'En Planeación'
          : yr < activeTopes.taxableYear
            ? 'Histórica'
            : 'Próxima';
      return { year: yr, isDeclared, isCurrent, statusLabel };
    });
  }, [
    availableYears,
    declaredTaxYears,
    selectedTaxYear,
    activeTopes.taxableYear,
    autoFiscal.calendarYear,
    autoFiscal.taxableYear,
  ]);

  return (
    <div className="space-y-6">
      <div className="tc-dashboard-star-banner tc-star-glow">
        <div className="rounded-[22px] bg-gradient-to-r from-[#1E0B4B] via-[#4C1D95] to-[#7C3AED] text-white p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <span className="inline-block rounded-full bg-[#D4AF37] text-[#1E0B4B] text-[10px] font-black uppercase px-2.5 py-0.5">
              Producto Estrella · Nuevo
            </span>
            <h3 className="text-base sm:text-lg font-black">
              Diagnóstico Inteligente de Exógena DIAN (AG 2025 disponible)
            </h3>
            <p className="text-xs text-violet-100">
              Sube tus 3 carpetas por año (<strong>RUT</strong>, <strong>Mis Declaraciones</strong> y <strong>Exógena</strong>), valida topes exactos y detecta si tienes <strong>saldo a favor</strong> para recuperar.
            </p>
          </div>
          <div className="rounded-xl bg-white/10 border border-white/25 px-4 py-2 text-right shrink-0">
            <div className="text-[10px] font-bold text-[#FDE68A]">Premium: $5.000 / año</div>
            <div className="text-xs font-black">Gratis: $10.000 / año</div>
          </div>
        </div>
      </div>
      <HeroSection
        fiscalProfile={fiscalProfile}
        subscription={subscription}
        isPremium={isPremium}
        selectedTaxYear={selectedTaxYear}
        availableYears={availableYears}
        declaredTaxYears={declaredTaxYears}
        declarationOutcome={declarationOutcomes?.[selectedTaxYear]?.outcome}
        alertsSilenced={alertsSilenced}
        featuredDeadline={featuredDeadline}
        allCompleted={allCompleted}
        wompiMonthlyUrl={appConfig?.monthlyWompiUrl}
        monthlyPriceCop={appConfig?.monthlyPriceCop}
        annualPriceCop={appConfig?.annualPriceCop}
        onNavigate={onNavigate}
        onSelectTaxYear={onSelectTaxYear}
        onMarkDeclarationFiled={onMarkDeclarationFiled}
        onSilenceAlerts={onSilenceAlerts}
        onReactivateAlerts={onReactivateAlerts}
        onAskDiduOverdue={onAskDiduOverdue}
      />

      {/* Aviso de Cortesía Prueba 7 Días */}
      {isTrial && trialDaysLeft > 0 && (
        <div className="tc-glass-card rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF]/60 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#2E1065] to-[#6D28D9] text-white shadow-sm tc-icon-3d">
              <Crown className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-bold text-[#4C1D95]">
                Prueba Gratuita 7 Días Activa · 100% Premium Desbloqueado · Te quedan{' '}
                <span className="font-tabular">{trialDaysLeft}</span> día(s)
              </p>
              <p className="text-xs text-[#334155] mt-0.5">
                Disfrutas acceso completo a tu Calendario DIAN, alertas automáticas, DIDU IA Dual 24/7, Bóveda de Declaraciones, Checklist PDF y las 5 Herramientas Inteligentes.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('inteligencia')}
              className="tc-btn-3d-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
            >
              <Wrench className="h-3.5 w-3.5" />
              <span>5 Herramientas</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('suscripcion')}
              className="tc-btn-3d px-3.5 py-2 text-xs"
            >
              Asegurar Plan Premium
            </button>
          </div>
        </div>
      )}

      {/* Centro de Claridad Tributaria · Asistente Inteligente (Prominente arriba) */}
      <section
        aria-label="Centro de Claridad Tributaria"
        className="tc-glass-card rounded-3xl p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#6D28D9]">
              Centro de Claridad Tributaria · Asistente Inteligente
            </p>
            <h2 className="tc-heading-balance text-base sm:text-lg font-bold text-[#0F172A]">
              Tu panorama de Declaración de Renta Persona Natural en 5 respuestas inmediatas
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate(isPremium ? 'declaraciones' : 'suscripcion')}
            className="tc-btn-3d-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
          >
            <FileSpreadsheet className="h-4 w-4 text-[#6D28D9]" />
            <span>Ir a Mis Declaraciones</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <button
            type="button"
            onClick={() => onNavigate('inteligencia')}
            className="tc-glass-card text-left rounded-2xl p-4"
          >
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#4C1D95]">
              <ClipboardList className="h-3.5 w-3.5 shrink-0" />
              <span>1. ¿Debo declarar Renta?</span>
            </div>
            <p className="mt-2 text-xs font-bold text-[#0F172A] line-clamp-2">
              Persona Natural Colombia (residentes y en el exterior)
            </p>
            <p className="mt-1.5 text-[11px] font-semibold text-[#6D28D9]">
              Validar topes renta →
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate(isPremium ? 'calendario' : 'suscripcion')}
            className="tc-glass-card text-left rounded-2xl p-4"
          >
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#4C1D95]">
              <CalendarClock className="h-3.5 w-3.5 shrink-0" />
              <span>2. ¿Cuándo me toca?</span>
            </div>
            <p className="mt-2 font-tabular text-xs font-bold text-[#0F172A]">
              {isPremium
                ? featuredDeadline.formattedDate
                : 'Fecha exacta en Plan Premium'}
            </p>
            <p className="mt-1.5 text-[11px] text-[#64748B] truncate">
              {isPremium
                ? `Renta PN · Dígitos ${fiscalProfile.lastNitDigits}`
                : 'Activar desde $5.000/mes →'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate(isPremium ? 'calendario' : 'suscripcion')}
            className="tc-glass-card text-left rounded-2xl p-4"
          >
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#6D28D9]">
              <Timer className="h-3.5 w-3.5 shrink-0" />
              <span>3. ¿Cuánto falta?</span>
            </div>
            <p className="mt-2 font-tabular text-xs font-bold text-[#0F172A]">
              {!isPremium
                ? 'Radar preventivo 180 días'
                : allCompleted
                  ? '¡Cumplida! Alertas silenciadas'
                  : formatDeadlineRemainingLabel(featuredDeadline)}
            </p>
            <p className="mt-1.5 text-[11px] text-[#64748B]">
              {isPremium
                ? 'Alertas automáticas desde 180 días antes'
                : 'Desbloquea fechas y alertas →'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('noticias')}
            className="tc-glass-card text-left rounded-2xl p-4"
          >
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#4C1D95]">
              <Newspaper className="h-3.5 w-3.5 shrink-0" />
              <span>4. ¿Qué normas cambian?</span>
            </div>
            <p className="mt-2 text-xs font-bold text-[#0F172A] line-clamp-2">
              {latestNewsTitle}
            </p>
            <p className="mt-1.5 text-[11px] font-semibold text-[#6D28D9]">
              Ver impacto tributario →
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('inteligencia')}
            className={`tc-glass-card text-left rounded-2xl p-4 ${
              isOverdueFeatured && isPremium
                ? 'border-[#2E1065] bg-[#F5F3FF]'
                : 'border-[#DDD6FE]'
            }`}
          >
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#2E1065]">
              {allCompleted ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#6D28D9]" />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#4C1D95]" />
              )}
              <span>5. ¿Qué hacer hoy?</span>
            </div>
            <p className="mt-2 text-xs font-bold text-[#0F172A]">
              {allCompleted
                ? '¡Declaración de Renta presentada!'
                : isOverdueFeatured && isPremium
                  ? 'Liquida sanción Art. 641 ET ya'
                  : `Evita sanción ${formatCOP(activeTopes.minSanctionCop)}`}
            </p>
            <p className="mt-1.5 text-[11px] font-semibold text-[#4C1D95]">
              Abrir 5 Herramientas →
            </p>
          </button>
        </div>
      </section>

      {/* Tus Alertas Inteligentes Activas & Personalizadas + Línea de Tiempo Multianual */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 tc-glass-card rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#047857] to-[#10B981] text-white shadow-md">
                <BellRing className="h-5 w-5" />
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#047857]">
                  Motor Omnicanal · Correo, WhatsApp y Push del Dispositivo
                </p>
                <h3 className="text-sm sm:text-base font-bold text-[#0F172A]">
                  {allCompleted
                    ? `Alertas silenciadas · Declaración AG ${selectedTaxYear} cumplida`
                    : alertsSilenced
                      ? 'Alertas pausadas manualmente (puedes reactivarlas arriba)'
                      : isOverdueFeatured
                        ? `Seguimiento prioritario activo · Fecha vencida (${featuredDeadline.formattedDate})`
                        : `Tus alertas omnicanal están listas en todos tus dispositivos`}
                </h3>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={pushBusy}
                onClick={() => void handleEnableDevicePush()}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold transition-all whitespace-nowrap shadow-sm ${
                  pushStatus?.permission === 'granted'
                    ? 'border border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] hover:bg-[#D1FAE5]'
                    : 'bg-gradient-to-r from-[#1E3A8A] to-[#2563EB] text-white hover:brightness-105'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
                <span>
                  {pushBusy
                    ? 'Activando...'
                    : pushStatus?.permission === 'granted'
                      ? 'Alertas Push Activas en este Dispositivo'
                      : 'Activar Alertas en este Dispositivo'}
                </span>
              </button>
              {pushStatus?.permission === 'granted' && (
                <button
                  type="button"
                  disabled={pushBusy}
                  onClick={() => void handleSendSelfTestPush()}
                  className="tc-btn-3d-secondary px-3 py-2 text-xs whitespace-nowrap"
                >
                  Probar Push
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setShowAddAlertBox((v) => !v);
                  setAlertFeedback(null);
                }}
                className="tc-btn-3d inline-flex items-center gap-1.5 px-4 py-2 text-xs whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>+ Alerta Personalizada</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('configuracion')}
                className="tc-btn-3d-secondary px-3.5 py-2 text-xs whitespace-nowrap"
              >
                Configuración
              </button>
            </div>
          </div>

          <DevicePushStatusCard
            uid={currentUserUid}
            email={fiscalProfile.email || ''}
            fullName={fiscalProfile.fullName}
            isPremiumOrTrial={isPremium || subscription.tier === 'trial_7d'}
            compact
          />

          {pushStatus?.isIosSafariWithoutInstall && (
            <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-2 text-[11px] font-medium text-[#1E3A8A]">
              <strong>iPhone / iPad:</strong> Para recibir notificaciones Push nativas en iOS, toca <strong>Compartir → Añadir a pantalla de inicio</strong> y abre TRIBUTCALEND desde tu pantalla principal.
            </div>
          )}

          {alertFeedback && (
            <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2 text-xs font-bold text-[#065F46]">
              {alertFeedback}
            </div>
          )}

          {showAddAlertBox && (
            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                const cleanLabel =
                  newAlertLabel.trim() ||
                  `Recordatorio ${newAlertDaysBefore} días antes (AG ${selectedTaxYear})`;
                let resolvedDate = newAlertDate;
                if (!resolvedDate && featuredDeadline?.dueDateISO) {
                  const base = new Date(`${featuredDeadline.dueDateISO}T12:00:00`);
                  const offsetDays = Math.max(0, Number(newAlertDaysBefore) || 0);
                  if (!Number.isNaN(base.getTime())) {
                    base.setDate(base.getDate() - offsetDays);
                    resolvedDate = base.toISOString().slice(0, 10);
                  }
                }
                if (!resolvedDate) {
                  resolvedDate = new Date().toISOString().slice(0, 10);
                }
                const channels: ('email' | 'whatsapp')[] = [];
                if (newAlertEmail) channels.push('email');
                if (newAlertWhatsapp) channels.push('whatsapp');
                if (channels.length === 0) channels.push('email');

                const nextAlert: CustomUserAlert = {
                  id: `custom-alert-${Date.now()}`,
                  label: cleanLabel,
                  taxYear: selectedTaxYear,
                  dateISO: resolvedDate,
                  timeHHMM: newAlertTime || '09:00',
                  frequency: newAlertFreq,
                  channels,
                  active: true,
                  notes: `${newAlertDaysBefore} días antes del vencimiento`,
                };
                const nextList = [nextAlert, ...(fiscalProfile.customAlerts || [])];
                onUpdateCustomAlerts?.(nextList);
                setNewAlertLabel('');
                setNewAlertDate('');
                setShowAddAlertBox(false);
                setAlertFeedback(
                  `Alerta automática "${cleanLabel}" programada para el ${resolvedDate} a las ${nextAlert.timeHHMM} (${channels.join(' + ')}).`
                );
              }}
              className="rounded-2xl border border-[#C4B5FD] bg-gradient-to-br from-[#F5F3FF]/80 to-white p-4 space-y-3"
            >
              <p className="text-xs font-extrabold text-[#2E1065]">
                Programar nueva alerta automática adicional (AG {selectedTaxYear})
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-[#334155] mb-1">
                    Nombre del recordatorio
                  </label>
                  <input
                    type="text"
                    value={newAlertLabel}
                    onChange={(e) => setNewAlertLabel(e.target.value)}
                    placeholder="Ej. Reunir extractos bancarios y certificados"
                    className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#6D28D9] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#334155] mb-1">
                    Días antes del límite
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={365}
                    value={newAlertDaysBefore}
                    onChange={(e) => setNewAlertDaysBefore(e.target.value)}
                    className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 font-tabular text-xs text-[#0F172A] focus:border-[#6D28D9] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#334155] mb-1">
                    O fecha exacta (opcional)
                  </label>
                  <input
                    type="date"
                    value={newAlertDate}
                    onChange={(e) => setNewAlertDate(e.target.value)}
                    className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 font-tabular text-xs text-[#0F172A] focus:border-[#6D28D9] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#334155] mb-1">
                    Hora de envío
                  </label>
                  <input
                    type="time"
                    value={newAlertTime}
                    onChange={(e) => setNewAlertTime(e.target.value)}
                    className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 font-tabular text-xs text-[#0F172A] focus:border-[#6D28D9] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#334155] mb-1">
                    Frecuencia extra
                  </label>
                  <select
                    value={newAlertFreq}
                    onChange={(e) => setNewAlertFreq(e.target.value)}
                    className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#6D28D9] focus:outline-none"
                  >
                    <option value="Única vez">Única vez</option>
                    <option value="Semanal">Semanal</option>
                    <option value="Quincenal">Quincenal</option>
                    <option value="Mensual">Mensual</option>
                  </select>
                </div>
                <div className="sm:col-span-2 flex flex-wrap items-center gap-4 pt-4">
                  <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newAlertEmail}
                      onChange={(e) => setNewAlertEmail(e.target.checked)}
                      className="h-4 w-4 accent-[#6D28D9]"
                    />
                    <span>Correo electrónico</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newAlertWhatsapp}
                      onChange={(e) => setNewAlertWhatsapp(e.target.checked)}
                      className="h-4 w-4 accent-[#10B981]"
                    />
                    <span>WhatsApp (+57)</span>
                  </label>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddAlertBox(false)}
                  className="tc-btn-3d-secondary px-3.5 py-1.5 text-xs"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="tc-btn-3d px-4 py-1.5 text-xs"
                >
                  Guardar alerta automática
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5]/60 p-3.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="font-bold text-[#065F46]">
                  1. Alertas Automáticas Oficiales DIAN
                </p>
                <span className="rounded-full bg-[#065F46] px-2 py-0.5 text-[10px] font-bold text-white">
                  {allCompleted ? 'Cumplida' : alertsSilenced ? 'Pausadas' : 'Activas'}
                </span>
              </div>
              <p className="text-[11px] text-[#334155]">
                Escalonamiento oficial: 180, 150, 120, 90, 60, 30 días y 4 avisos el día límite.
              </p>
              <p className="text-[#334155]">
                WhatsApp:{' '}
                <strong className="font-tabular text-[#0F172A]">
                  {fiscalProfile.whatsapp || 'Completa tu perfil'}
                </strong>
              </p>
              <p className="text-[#334155] truncate">
                Correo:{' '}
                <strong className="text-[#0F172A]">
                  {fiscalProfile.email || 'Completa tu perfil'}
                </strong>
              </p>
              <p className="text-[#334155]">
                Push Dispositivo:{' '}
                <strong className="text-[#065F46]">
                  {pushStatus?.permission === 'granted' ? 'Activado (Escritorio/Móvil)' : 'Pendiente de activar'}
                </strong>
              </p>
            </div>

            <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF]/60 p-3.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="font-bold text-[#4C1D95]">
                  2. Mis Alertas Personalizadas (
                  {(fiscalProfile.customAlerts || []).filter((a) => a.active).length}{' '}
                  activas)
                </p>
                <span className="rounded-full bg-[#4C1D95] px-2 py-0.5 text-[10px] font-bold text-white">
                  A tu medida
                </span>
              </div>
              {(fiscalProfile.customAlerts || []).length > 0 ? (
                <ul className="space-y-1.5 text-[11px] text-[#334155] max-h-24 overflow-y-auto pr-1">
                  {(fiscalProfile.customAlerts || []).slice(0, 4).map((al) => (
                    <li
                      key={al.id}
                      className="flex items-center justify-between gap-2 rounded-lg bg-white/85 px-2 py-1 border border-[#DDD6FE]/70"
                    >
                      <span className="truncate font-semibold text-[#0F172A]">
                        {al.label}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="font-tabular text-[#4C1D95] text-[10px]">
                          {al.dateISO} {al.timeHHMM}
                        </span>
                        {onUpdateCustomAlerts && (
                          <button
                            type="button"
                            aria-label="Eliminar alerta"
                            onClick={() =>
                              onUpdateCustomAlerts(
                                (fiscalProfile.customAlerts || []).filter((x) => x.id !== al.id)
                              )
                            }
                            className="text-[#94A3B8] hover:text-[#DC2626]"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[11px] text-[#64748B]">
                  Usa el botón &ldquo;+ Agregar Más Alertas Automáticas&rdquo; para añadir avisos extra en las fechas y frecuencias que prefieras.
                </p>
              )}
            </div>
          </div>

          <p className="text-[11px] text-[#64748B] leading-relaxed">
            {allCompleted
              ? `Confirmaste la presentación de tu Declaración de Renta AG ${selectedTaxYear}. Si marcaste por error, puedes reactivar tus recordatorios con un clic.`
              : `Recibe avisos preventivos oportunos por WhatsApp y correo electrónico para preparar tus soportes con tranquilidad y evitar sanciones por olvido.`}
          </p>
        </div>

        <div className="lg:col-span-5 tc-glass-card rounded-3xl p-5 sm:p-6 space-y-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#6D28D9]">
              Línea de Tiempo 3D Multianual
            </p>
            <h3 className="text-sm sm:text-base font-bold text-[#0F172A]">
              Ciclo de tus Declaraciones Persona Natural
            </h3>
          </div>
          <div className="space-y-2.5">
            {multiYearCards.map((card) => (
              <button
                key={card.year}
                type="button"
                onClick={() => onSelectTaxYear?.(card.year)}
                className={`w-full rounded-2xl border p-3.5 flex items-center justify-between gap-3 text-left transition-all ${
                  card.isCurrent
                    ? 'border-[#6D28D9] bg-gradient-to-r from-[#2E1065] via-[#4C1D95] to-[#6D28D9] text-white shadow-[0_12px_24px_-12px_rgba(76,29,149,0.65)] -translate-y-0.5'
                    : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] hover:border-[#DDD6FE] hover:bg-[#F5F3FF]/60'
                }`}
              >
                <div>
                  <p className="font-tabular text-sm font-extrabold">
                    Año Gravable {card.year}
                  </p>
                  <p
                    className={`text-[11px] ${
                      card.isCurrent ? 'text-white/80' : 'text-[#64748B]'
                    }`}
                  >
                    Declaración de Renta · Dígitos {fiscalProfile.lastNitDigits}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                    card.isCurrent
                      ? 'bg-white/20 text-white'
                      : card.isDeclared
                        ? 'bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]'
                        : 'bg-white text-[#334155] border border-[#E2E8F0]'
                  }`}
                >
                  {card.statusLabel}
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Topes Tributarios Vigentes */}
      <section
        aria-label="Topes Tributarios Vigentes"
        className="tc-glass-card rounded-3xl p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F5F3FF] text-[#4C1D95] border border-[#DDD6FE]">
              <Scale className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#4C1D95]">
                  Topes Tributarios Vigentes · Calendario {activeTopes.filingCalendarYear}
                </p>
                <span className="rounded-md bg-[#F5F3FF] border border-[#DDD6FE] px-2 py-0.5 text-[10px] font-bold text-[#4C1D95]">
                  {activeTopes.statusLabel}
                </span>
              </div>
              <h2 className="text-base font-bold text-[#0F172A] mt-0.5">
                Declaración Año Gravable {activeTopes.taxableYear} (UVT {formatCOP(activeTopes.uvtValue)} COP)
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(() => {
              const s = getFormattedSanctionForYear(activeTopes.filingCalendarYear);
              return (
                <span className="font-tabular rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-1.5 text-xs font-bold text-[#2E1065]">
                  Sanción Mín. (10 UVT): {s.exactLabel} exacto · {s.roundedLabel} Art. 868
                </span>
              );
            })()}
            <button
              type="button"
              onClick={() => onNavigate('inteligencia')}
              className="tc-btn-3d-secondary px-3.5 py-2 text-xs"
            >
              Verificar si supero topes →
            </button>
            <button
              type="button"
              onClick={() => onNavigate('documentos')}
              className="tc-btn-3d px-3.5 py-2 text-xs"
            >
              Ver Checklist PDF
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
          <div className="rounded-2xl border border-[#C4B5FD] bg-gradient-to-br from-[#F5F3FF] via-[#EDE9FE]/75 to-white p-4 shadow-xs hover:-translate-y-0.5 transition-all">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#5B21B6]">
              {activeTopes.patrimonioUvt.toLocaleString('es-CO')} UVT
            </p>
            <p className="mt-1 text-[11px] font-bold text-[#0F172A]">Patrimonio Bruto</p>
            <p className="mt-1 font-tabular text-base font-black text-[#2E1065]">
              {formatCOP(activeTopes.patrimonioCop)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#D8B4FE] bg-gradient-to-br from-[#FAF5FF] via-[#F3E8FF]/75 to-white p-4 shadow-xs hover:-translate-y-0.5 transition-all">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#6D28D9]">
              {activeTopes.ingresosUvt.toLocaleString('es-CO')} UVT
            </p>
            <p className="mt-1 text-[11px] font-bold text-[#0F172A]">Ingresos Brutos</p>
            <p className="mt-1 font-tabular text-base font-black text-[#4C1D95]">
              {formatCOP(activeTopes.ingresosCop)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#BAE6FD] bg-gradient-to-br from-[#F0F9FF] via-[#E0F2FE]/75 to-white p-4 shadow-xs hover:-translate-y-0.5 transition-all">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#0369A1]">
              {activeTopes.ingresosUvt.toLocaleString('es-CO')} UVT
            </p>
            <p className="mt-1 text-[11px] font-bold text-[#0F172A]">Consumos Tarjeta</p>
            <p className="mt-1 font-tabular text-base font-black text-[#0C4A6E]">
              {formatCOP(activeTopes.tarjetaCop)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#FDE68A] bg-gradient-to-br from-[#FFFBEB] via-[#FEF3C7]/75 to-white p-4 shadow-xs hover:-translate-y-0.5 transition-all">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#B45309]">
              {activeTopes.ingresosUvt.toLocaleString('es-CO')} UVT
            </p>
            <p className="mt-1 text-[11px] font-bold text-[#0F172A]">Compras y Consumos</p>
            <p className="mt-1 font-tabular text-base font-black text-[#78350F]">
              {formatCOP(activeTopes.comprasCop)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#FBCFE8] bg-gradient-to-br from-[#FFF1F2] via-[#FCE7F3]/75 to-white p-4 shadow-xs hover:-translate-y-0.5 transition-all col-span-2 sm:col-span-1">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#BE185D]">
              {activeTopes.ingresosUvt.toLocaleString('es-CO')} UVT
            </p>
            <p className="mt-1 text-[11px] font-bold text-[#0F172A]">Consignaciones</p>
            <p className="mt-1 font-tabular text-base font-black text-[#831843]">
              {formatCOP(activeTopes.consignacionesCop)}
            </p>
          </div>
        </div>

        <p className="text-[11px] text-[#64748B] leading-relaxed">
          {activeTopes.normsSummary}
        </p>
      </section>

      <KpiRow
        activeObligationsCount={pendingDeadlines.length}
        earlyAlertsCount={earlyAlertsCount}
        filedDeclarationsCount={filedDeclarationsCount}
        totalDeclarationsCount={totalDeclarationsCount}
        onNavigate={onNavigate}
      />

      <MiddleCardsRow
        deadlines={filteredDeadlines}
        searchQuery={searchQuery}
        onClearSearch={onClearSearch}
        onToggleDeadlineCompleted={onToggleDeadlineCompleted}
        news={news}
        isPremium={isPremium}
        onSelectNews={onSelectNews}
        onNavigate={onNavigate}
      />

      <BottomCardsRow
        recommendations={recommendations}
        onToggleRecommendation={onToggleRecommendation}
        progressPercentage={progressPercentage}
        completedCount={completedCount}
        totalCount={allDeadlines.length}
        onNavigate={onNavigate}
      />
    </div>
  );
}
