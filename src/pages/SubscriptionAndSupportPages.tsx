import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Award,
  BookOpen,
  Bot,
  Calculator,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  CreditCard,
  Crown,
  ExternalLink,
  History,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Receipt,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Tag,
  UserCheck,
  Video,
  Wrench,
} from 'lucide-react';
import {
  auth,
  cancelUserSubscriptionWithFarewell,
  confirmAppointmentWompiPayment,
  createAccountantAppointment,
  listUserAppointments,
  listUserConsultations,
  listUserWompiPayments,
  submitConsultationRequest,
  submitPqrsTicketToFirestore,
  syncFiscalProfileToFirestore,
  toggleUserAutoDebit,
} from '../config/firebase';
import {
  evaluateProfileCompleteness,
  formatCOP,
  formatDateShortEs,
  getSubscriptionRemainingDays,
  saveFiscalProfile,
} from '../utils/taxEngine';
import {
  getGooglePlayManageSubscriptionUrl,
  isGooglePlayTwaOrAndroidApp,
  PLAY_BILLING_PRODUCTS,
  startGooglePlaySubscription,
  verifyFirestoreSubscriptionStatus,
} from '../utils/playBilling';
import { verifyWompiTransactionApi } from '../utils/aiClient';
import founderPortraitImg from '../assets/images/founder_aldair_portrait_1796923473056.jpg';
import type {
  AccountantAppointmentRecord,
  AiKnowledgeEntry,
  AppGlobalConfig,
  AppointmentModality,
  ConsultationRecord,
  FaqEntryRecord,
  FiscalProfile,
  GlobalTaxYearConfig,
  PromoCoupon,
  SubscriptionState,
  TaxYear,
  UserProfile,
  WompiPaymentRecord,
} from '../types';

/* ============================================================================
   SUSCRIPCIÓN Y PLANES (GOOGLE PLAY BILLING + CUPONES + CITA ÚNICA $75.000)
   ============================================================================ */

interface SubscriptionPageProps {
  subscription: SubscriptionState;
  userProfile?: UserProfile;
  fiscalProfile?: FiscalProfile;
  appConfig?: AppGlobalConfig;
  wompiReturnSuccess?: boolean;
  wompiTransactionIdFromUrl?: string | null;
  onVerifiedRedirectHome?: () => void;
  onActivatePlan?: (state: SubscriptionState) => void;
  onProfileUpdated?: (profile: UserProfile) => void;
  onOpenContact?: (prefillTopic?: string) => void;
}

export function SubscriptionPage({
  subscription,
  userProfile,
  fiscalProfile,
  appConfig,
  wompiReturnSuccess = false,
  wompiTransactionIdFromUrl = null,
  onVerifiedRedirectHome,
  onActivatePlan,
  onProfileUpdated,
  onOpenContact,
}: SubscriptionPageProps) {
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>(
    subscription.tier === 'premium_annual' ? 'annual' : 'monthly'
  );
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<PromoCoupon | null>(null);
  const [couponFeedback, setCouponFeedback] = useState<string | null>(null);
  const [wompiPayments, setWompiPayments] = useState<WompiPaymentRecord[]>([]);
  const [loadingPayments, setLoadingPayments] = useState(false);

  // Selector Pre-Checkout Facturación Electrónica Alegra
  const [alegraTarget, setAlegraTarget] = useState<'self' | 'third_party'>(
    fiscalProfile?.alegraBillingTarget || 'self'
  );
  const [thirdPartyName, setThirdPartyName] = useState(
    fiscalProfile?.alegraThirdPartyName || ''
  );
  const [thirdPartyDoc, setThirdPartyDoc] = useState(
    fiscalProfile?.alegraThirdPartyDocument || ''
  );
  const [thirdPartyEmail, setThirdPartyEmail] = useState(
    fiscalProfile?.alegraThirdPartyEmail || ''
  );
  const [thirdPartyAddress, setThirdPartyAddress] = useState('');
  const [thirdPartyCity, setThirdPartyCity] = useState('');
  const [alegraSavedMsg, setAlegraSavedMsg] = useState<string | null>(null);
  const [autoDebitEnabled, setAutoDebitEnabled] = useState(
    Boolean(userProfile?.autoDebitEnabled)
  );
  const [autoDebitSaving, setAutoDebitSaving] = useState(false);
  const [autoDebitFeedback, setAutoDebitFeedback] = useState<string | null>(
    null
  );
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [cancelingSubscription, setCancelingSubscription] = useState(false);
  const [cancelResultMsg, setCancelResultMsg] = useState<string | null>(null);
  const [cancelWaUrl, setCancelWaUrl] = useState<string | null>(null);

  useEffect(() => {
    setAutoDebitEnabled(Boolean(userProfile?.autoDebitEnabled));
  }, [userProfile?.autoDebitEnabled]);

  const alegraIssuerName =
    alegraTarget === 'third_party'
      ? thirdPartyName.trim() || 'Tercero / Razón Social por definir'
      : fiscalProfile?.fullName || userProfile?.displayName || 'Titular de la cuenta';

  const handleSaveAlegraBilling = async (e: FormEvent) => {
    e.preventDefault();
    if (!fiscalProfile || !userProfile?.uid) return;
    const updated: FiscalProfile = {
      ...fiscalProfile,
      alegraBillingTarget: alegraTarget,
      alegraThirdPartyName: thirdPartyName.trim(),
      alegraThirdPartyDocument: thirdPartyDoc.trim(),
      alegraThirdPartyEmail: thirdPartyEmail.trim(),
      updatedAt: new Date().toISOString(),
    };
    saveFiscalProfile(userProfile.uid, updated);
    const report = evaluateProfileCompleteness(updated);
    await syncFiscalProfileToFirestore(
      userProfile.uid,
      updated,
      report.percentage
    ).catch(() => {});
    setAlegraSavedMsg(
      `Preferencia guardada: la factura electrónica Alegra se emitirá a nombre de ${alegraIssuerName}.`
    );
  };

  useEffect(() => {
    if (!userProfile?.uid || !auth.currentUser) {
      setWompiPayments([]);
      return;
    }
    setLoadingPayments(true);
    void listUserWompiPayments(userProfile.uid)
      .then((list) => {
        const sorted = [...list].sort((a, b) => {
          const toMs = (val: unknown) => {
            if (!val) return 0;
            if (typeof val === 'string') return new Date(val).getTime() || 0;
            if (
              typeof val === 'object' &&
              val !== null &&
              'seconds' in val &&
              typeof (val as { seconds: unknown }).seconds === 'number'
            ) {
              return (val as { seconds: number }).seconds * 1000;
            }
            return 0;
          };
          return toMs(b.createdAt) - toMs(a.createdAt);
        });
        setWompiPayments(sorted);
      })
      .catch(() => setWompiPayments([]))
      .finally(() => setLoadingPayments(false));
  }, [userProfile?.uid]);

  const monthlyPrice = appConfig?.monthlyPriceCop || 5000;
  const annualPrice = appConfig?.annualPriceCop || 50000;
  const singleApptPrice = appConfig?.singleAppointmentPriceCop || 75000;
  const rentaPrepPrice = appConfig?.rentaPrepPriceCop || 220000;

  const discountFactor = appliedCoupon
    ? Math.max(0, 1 - appliedCoupon.discountPercent / 100)
    : 1;
  const effectiveMonthlyPrice = Math.round(monthlyPrice * discountFactor);
  const effectiveAnnualPrice = Math.round(annualPrice * discountFactor);

  const formattedMonthly = `$${effectiveMonthlyPrice.toLocaleString('es-CO')}`;
  const formattedAnnual = `$${effectiveAnnualPrice.toLocaleString('es-CO')}`;
  const formattedSingleAppt = `$${singleApptPrice.toLocaleString('es-CO')}`;
  const formattedRentaPrep = `$${rentaPrepPrice.toLocaleString('es-CO')}`;

  const selectedPriceLabel =
    billingCycle === 'annual'
      ? `${formattedAnnual} COP / año`
      : `${formattedMonthly} COP / mes`;

  const remainingDays = getSubscriptionRemainingDays(subscription.expiresAt);
  const activatedAtIso =
    subscription.activatedAt || userProfile?.subscriptionStartedAt || '';
  const lastRefDisplay =
    subscription.lastWompiReference || userProfile?.lastWompiReference || '—';

  const currentPlanTitle =
    subscription.tier === 'premium_annual'
      ? 'Premium Anual'
      : subscription.tier === 'premium_monthly'
        ? 'Premium Mensual'
        : subscription.tier === 'trial_7d'
          ? 'Prueba 7 Días (Cortesía)'
          : 'Plan Gratuito';

  const handleApplyCoupon = (e: FormEvent) => {
    e.preventDefault();
    const clean = couponInput.trim().toUpperCase();
    if (!clean) {
      setAppliedCoupon(null);
      setCouponFeedback('Ingresa un código promocional.');
      return;
    }
    const found = (appConfig?.coupons || []).find(
      (c) => c.code.toUpperCase() === clean && c.isActive
    );
    if (!found) {
      setAppliedCoupon(null);
      setCouponFeedback('Cupón inválido o inactivo.');
      return;
    }
    setAppliedCoupon(found);
    setCouponFeedback(
      `Cupón ${found.code} aplicado: ${found.discountPercent}% de descuento en tu suscripción.`
    );
  };

  const [playBillingBusy, setPlayBillingBusy] = useState<'monthly' | 'annual' | 'verify' | null>(null);
  const [playBillingFeedback, setPlayBillingFeedback] = useState<string | null>(null);

  const handlePlaySubscriptionAction = async (planKey: 'monthly' | 'annual') => {
    if (!isGooglePlayTwaOrAndroidApp()) {
      const baseWompiUrl =
        planKey === 'annual'
          ? appConfig?.annualWompiUrl || 'https://checkout.wompi.co/l/PlOGIH'
          : appConfig?.monthlyWompiUrl || 'https://checkout.wompi.co/l/7owNkD';
      const checkoutUrl = userProfile?.email
        ? `${baseWompiUrl}${baseWompiUrl.includes('?') ? '&' : '?'}email=${encodeURIComponent(userProfile.email)}`
        : baseWompiUrl;
      setPlayBillingFeedback('Abriendo pasarela segura Wompi Colombia en una nueva pestaña...');
      window.open(checkoutUrl, '_blank', 'noopener,noreferrer');
      return;
    }

    setPlayBillingBusy(planKey);
    setPlayBillingFeedback(null);
    try {
      const res = await startGooglePlaySubscription(planKey);
      setPlayBillingFeedback(res.message);
      if (res.ok && userProfile?.uid) {
        const status = await verifyFirestoreSubscriptionStatus(userProfile.uid);
        if (status.active) {
          onActivatePlan?.({
            tier: planKey === 'annual' ? 'premium_annual' : 'premium_monthly',
            isPremium: true,
            paymentMethod: 'google_play_billing',
            activatedAt: new Date().toISOString(),
            expiresAt: status.expiresAt,
          });
        }
      }
    } finally {
      setPlayBillingBusy(null);
    }
  };

  const handleVerifyPlaySubscription = async () => {
    if (!userProfile?.uid) return;
    setPlayBillingBusy('verify');
    setPlayBillingFeedback(null);
    try {
      const status = await verifyFirestoreSubscriptionStatus(userProfile.uid);
      setPlayBillingFeedback(
        status.active
          ? `Suscripción verificada en Firestore: ${status.tier} (${status.autoRenewing ? 'renovación automática activa' : 'sin renovación automática'}).`
          : 'Tu cuenta se encuentra actualmente en Plan Gratuito. Puedes suscribirte vía Google Play Billing.'
      );
    } finally {
      setPlayBillingBusy(null);
    }
  };

  const handleToggleAutoDebit = async (nextEnabled: boolean) => {
    setAutoDebitEnabled(nextEnabled);
    setAutoDebitFeedback(null);
    if (!userProfile?.uid || !auth.currentUser) {
      setAutoDebitFeedback(
        nextEnabled
          ? 'Renovación automática seleccionada. Inicia sesión para sincronizar con Google Play Billing.'
          : 'Renovación automática desactivada.'
      );
      return;
    }
    setAutoDebitSaving(true);
    try {
      const updated = await toggleUserAutoDebit(userProfile.uid, nextEnabled);
      if (updated) onProfileUpdated?.(updated);
      setAutoDebitFeedback(
        nextEnabled
          ? 'Preferencia de renovación automática activada. Gestiona tu suscripción en cualquier momento desde Google Play.'
          : 'Preferencia de renovación automática pausada en tu perfil.'
      );
    } catch {
      setAutoDebitFeedback(
        'No se pudo actualizar la preferencia en la nube en este momento. Intenta nuevamente.'
      );
    } finally {
      setAutoDebitSaving(false);
    }
  };

  const handleConfirmCancelSubscription = async () => {
    setCancelingSubscription(true);
    setCancelResultMsg(null);
    setCancelWaUrl(null);
    try {
      if (userProfile && auth.currentUser) {
        const res = await cancelUserSubscriptionWithFarewell({
          userProfile,
          appUrl: window.location.origin,
        });
        if (res.updatedProfile) onProfileUpdated?.(res.updatedProfile);
        if (res.waUrl) setCancelWaUrl(res.waUrl);
      }
      onActivatePlan?.({
        tier: 'free',
        isPremium: false,
        activatedAt: '',
        expiresAt: '',
      });
      setAutoDebitEnabled(false);
      setCancelConfirmOpen(false);
      setCancelResultMsg(
        'Tu suscripción Premium fue cancelada. Si la contrataste vía Google Play, confirma también la cancelación en Google Play Store → Suscripciones.'
      );
    } catch {
      setCancelResultMsg(
        'No fue posible completar la cancelación en este instante. Intenta nuevamente en unos segundos.'
      );
    } finally {
      setCancelingSubscription(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="tc-crystal-card rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold text-[#4C1D95]">
            Suscripción y Planes · Google Play Billing (Renovación Automática)
          </p>
          <h1 className="mt-1 text-2xl font-bold text-[#0F172A] tc-heading-balance">
            Elige tu plan en TRIBUTCALEND
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Compara el Plan Gratuito, el Plan Premium (Mensual {formattedMonthly} COP o Anual {formattedAnnual} COP), la Cita Única ({formattedSingleAppt} COP) y el Plan Elaboración Completa de Declaración de Renta ({formattedRentaPrep} COP).
          </p>
        </div>

        <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF]/60 px-4 py-3 text-xs space-y-1 shrink-0">
          <div className="flex items-center gap-2 font-bold text-[#0F172A]">
            {subscription.isPremium ? (
              <Crown className="h-4 w-4 text-[#4C1D95]" />
            ) : (
              <Sparkles className="h-4 w-4 text-[#6D28D9]" />
            )}
            <span>Estado: {currentPlanTitle}</span>
          </div>
          <p className="flex items-center gap-1.5 text-[11px] text-[#64748B] font-tabular">
            <CalendarClock className="h-3.5 w-3.5 text-[#6D28D9]" />
            <span>
              {subscription.isPremium && subscription.expiresAt
                ? `Vence el: ${formatDateShortEs(subscription.expiresAt)} (${remainingDays} días)`
                : subscription.isPremium
                  ? 'Acceso Premium activo'
                  : 'Sin fecha de vencimiento'}
            </span>
          </p>
        </div>
      </div>

      {/* Detalle de Mi Suscripción */}
      <section
        aria-labelledby="detalle-suscripcion-title"
        className="tc-crystal-card rounded-2xl p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-[#4C1D95]" />
            <h2
              id="detalle-suscripcion-title"
              className="text-sm font-bold text-[#0F172A]"
            >
              Detalle de tu suscripción actual
            </h2>
          </div>
          <span
            className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border ${
              subscription.tier === 'trial_7d'
                ? 'bg-[#F5F3FF] text-[#4C1D95] border-[#DDD6FE]'
                : subscription.isPremium
                  ? 'bg-[#2E1065] text-white border-[#4C1D95]'
                  : 'bg-[#F8FAFC] text-[#64748B] border-[#E2E8F0]'
            }`}
          >
            {currentPlanTitle}
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3">
            <p className="text-[11px] text-[#64748B]">Fecha de activación</p>
            <p className="mt-0.5 font-tabular font-bold text-[#0F172A]">
              {activatedAtIso ? formatDateShortEs(activatedAtIso) : 'Activa hoy'}
            </p>
          </div>
          <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3">
            <p className="text-[11px] text-[#64748B]">Fecha de vencimiento</p>
            <p className="mt-0.5 font-tabular font-bold text-[#0F172A]">
              {subscription.expiresAt
                ? formatDateShortEs(subscription.expiresAt)
                : 'Sin vencimiento'}
            </p>
          </div>
          <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3">
            <p className="text-[11px] text-[#64748B]">Días restantes</p>
            <p className="mt-0.5 font-tabular font-bold text-[#4C1D95]">
              {subscription.isPremium && subscription.expiresAt
                ? `${remainingDays} días`
                : subscription.isPremium
                  ? 'Ilimitado'
                  : 'Plan Gratuito'}
            </p>
          </div>
          <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3">
            <p className="text-[11px] text-[#64748B]">Referencia Wompi</p>
            <p className="mt-0.5 font-tabular font-bold text-[#6D28D9] truncate">
              {lastRefDisplay}
            </p>
          </div>
        </div>

        {subscription.isPremium && (
          <div className="pt-3 border-t border-[#E2E8F0] flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-[#64748B]">
                Puedes gestionar o cancelar tu renovación en cualquier momento sin penalizaciones.
              </p>
              {!cancelConfirmOpen && (
                <button
                  type="button"
                  onClick={() => {
                    setCancelConfirmOpen(true);
                    setCancelResultMsg(null);
                  }}
                  className="tc-btn-3d-secondary rounded-xl px-3.5 py-2 text-[11px] font-bold text-[#4C1D95]"
                >
                  Cancelar suscripción
                </button>
              )}
            </div>

            {cancelConfirmOpen && (
              <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 text-xs">
                  <p className="font-bold text-[#2E1065]">
                    ¿Confirmas la cancelación de tu Plan Premium?
                  </p>
                  <p className="text-[#334155]">
                    Tu cuenta pasará al Plan Gratuito de inmediato y se desactivará el débito automático.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={cancelingSubscription}
                    onClick={() => setCancelConfirmOpen(false)}
                    className="tc-btn-3d-secondary rounded-xl px-3.5 py-2 text-xs font-bold"
                  >
                    Mantener mi plan
                  </button>
                  <button
                    type="button"
                    disabled={cancelingSubscription}
                    onClick={() => void handleConfirmCancelSubscription()}
                    className="tc-btn-3d rounded-xl px-4 py-2 text-xs font-bold text-white"
                  >
                    {cancelingSubscription
                      ? 'Cancelando...'
                      : 'Confirmar cancelación'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {cancelResultMsg && (
          <div className="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-4 py-3 text-xs text-[#2E1065] flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold">{cancelResultMsg}</span>
            {cancelWaUrl && (
              <a
                href={cancelWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="tc-btn-3d-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold"
              >
                <MessageCircle className="h-3.5 w-3.5 text-[#4C1D95]" />
                <span>Contactar soporte por WhatsApp</span>
              </a>
            )}
          </div>
        )}
      </section>

      {(wompiReturnSuccess || wompiTransactionIdFromUrl) && (
        <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-5 py-4 text-xs text-[#2E1065] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="h-5 w-5 text-[#4C1D95] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold text-sm text-[#2E1065]">
                ¡Pago Wompi recibido y validado automáticamente!
              </p>
              <p className="leading-relaxed text-[#334155]">
                Nuestra plataforma verificó tu transacción directamente con Wompi Colombia y activó tus beneficios en segundos.
              </p>
            </div>
          </div>
          {onVerifiedRedirectHome && (
            <button
              type="button"
              onClick={onVerifiedRedirectHome}
              className="tc-btn-3d rounded-xl px-4 py-2 text-xs font-bold text-white shrink-0"
            >
              Ir al Inicio
            </button>
          )}
        </div>
      )}

      {/* Banner destacado recomendando el Plan Mensual (Google Play Billing) */}
      <div className="tc-aurora-bg tc-fade-up rounded-3xl p-6 text-white shadow-[0_20px_42px_-20px_rgba(46,16,101,0.65)] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 border border-white/20 px-3 py-1 text-[11px] font-bold text-[#DDD6FE]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>MÁS POPULAR · SUSCRIPCIÓN RECURRENTE GOOGLE PLAY</span>
          </span>
          <h2 className="text-lg sm:text-xl font-bold">
            Activa Premium Mensual por solo {formattedMonthly} COP / mes
          </h2>
          <p className="text-xs text-white/90 leading-relaxed">
            Facturación nativa segura mediante Google Play Billing con renovación automática y cancelación en 1 clic. Incluye lectura inteligente de RUT, Mi Calendario exacto, Mis Declaraciones, Checklist de Documentos Soporte, 5 Herramientas Inteligentes y DIDU IA 24/7 ilimitado.
          </p>
        </div>

        <button
          type="button"
          disabled={playBillingBusy !== null}
          onClick={() => void handlePlaySubscriptionAction('monthly')}
          className="tc-btn-3d-secondary inline-flex items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-xs font-bold text-[#2E1065] whitespace-nowrap shrink-0 disabled:opacity-60"
        >
          {playBillingBusy === 'monthly' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          <span>Suscribirme ({formattedMonthly}/mes)</span>
        </button>
      </div>

      {playBillingFeedback && (
        <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-5 py-3.5 text-xs font-semibold text-[#2E1065] flex items-center gap-2.5">
          <ShieldCheck className="h-4 w-4 text-[#4C1D95] shrink-0" />
          <span>{playBillingFeedback}</span>
        </div>
      )}

      {/* Cupón Promocional */}
      <form
        onSubmit={handleApplyCoupon}
        className="tc-crystal-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F5F3FF] text-[#4C1D95] border border-[#DDD6FE]">
            <Tag className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-bold text-[#0F172A]">
              ¿Tienes un cupón promocional de TRIBUTCALEND?
            </p>
            <p className="text-[11px] text-[#64748B]">
              {couponFeedback || 'Ingresa tu código para previsualizar tu tarifa con descuento.'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <input
            type="text"
            value={couponInput}
            onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
            placeholder="Ej. RENTA2026"
            className="w-40 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 font-tabular text-xs font-bold text-[#0F172A] focus:border-[#6D28D9] focus:outline-none"
          />
          <button
            type="submit"
            className="tc-btn-3d rounded-xl px-4 py-2 text-xs font-bold text-white"
          >
            Aplicar
          </button>
        </div>
      </form>

      {/* TARJETAS DE PLANES: GRATUITO · PREMIUM MENSUAL (MÁS POPULAR DORADO) · PREMIUM ANUAL · CITA ÚNICA */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 items-stretch">
        {/* 1. Plan Gratuito */}
        <div
          className={`tc-crystal-card tc-card-float rounded-3xl p-6 flex flex-col justify-between ${
            !subscription.isPremium
              ? 'border-2 border-[#4C1D95]'
              : 'border border-[#E2E8F0]'
          }`}
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#4C1D95]">
                Acceso base
              </span>
              <Sparkles className="h-5 w-5 text-[#8B5CF6]" />
            </div>
            <h2 className="mt-2 text-xl font-bold text-[#0F172A]">
              Plan Gratuito
            </h2>
            <p className="mt-3 font-tabular text-3xl font-bold text-[#0F172A]">
              $0{' '}
              <span className="text-sm font-medium text-[#64748B]">
                COP · Siempre gratis
              </span>
            </p>
            <p className="mt-2 text-xs text-[#64748B]">
              Explora tu diagnóstico inicial y activa 7 días gratis 100% Premium al completar tu perfil.
            </p>

            <ul className="mt-5 space-y-2.5 text-xs text-[#334155]">
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-[#6D28D9] shrink-0 mt-0.5" />
                <span>Noticias tributarias y topes dinámicos DIAN</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-[#6D28D9] shrink-0 mt-0.5" />
                <span>Centro de Conocimiento Tributario y FAQ</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-[#6D28D9] shrink-0 mt-0.5" />
                <span>Checklist de Documentos Soporte completo</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-[#6D28D9] shrink-0 mt-0.5" />
                <span>Prueba Gratuita 7 Días al completar perfil</span>
              </li>
            </ul>
          </div>

          <div className="mt-6 w-full rounded-full border border-[#DDD6FE] bg-[#F5F3FF]/60 px-4 py-3 text-center text-xs font-bold text-[#2E1065]">
            {!subscription.isPremium
              ? 'Tu plan actual (Vigente)'
              : 'Plan base incluido'}
          </div>
        </div>

        {/* 2. Plan Premium Mensual ($5.000 COP lanzamiento · INSIGNIA DORADA MÁS POPULAR · PRIMER PLAN PAGO) */}
        <div className="tc-crystal-card tc-elven-gold-border tc-card-float tc-pulse-gold rounded-3xl p-6 flex flex-col justify-between relative shadow-[0_24px_48px_-22px_rgba(191,149,63,0.45)] bg-gradient-to-b from-[#FFFDF7] to-white">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#BF953F] via-[#FBF5B7] to-[#AA771C] px-3 py-1 text-[10px] font-black uppercase tracking-wider text-[#2E1065] shadow-sm">
                <Crown className="h-3.5 w-3.5 text-[#2E1065]" />
                <span>MÁS POPULAR</span>
              </span>
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#4C1D95]">
                Lanzamiento
              </span>
            </div>

            <h2 className="mt-3 text-xl font-extrabold text-[#0F172A]">
              Plan Premium Mensual
            </h2>
            <p className="mt-3 font-tabular text-3xl font-black text-[#2E1065]">
              {formattedMonthly}{' '}
              <span className="text-sm font-semibold text-[#64748B]">
                COP / mes
              </span>
            </p>
            <p className="mt-1 text-xs text-[#64748B]">
              Sin permanencia · Débito automático nativo por Google Play Billing.
            </p>

            <ul className="mt-5 space-y-2.5 text-xs text-[#334155]">
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-[#047857] shrink-0 mt-0.5" />
                <span>Mi Calendario DIAN exacto + Esfera Líquida Inteligente en vivo</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-[#047857] shrink-0 mt-0.5" />
                <span>Alertas automáticas y personalizables (Push FCM + Correo + WhatsApp)</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-[#047857] shrink-0 mt-0.5" />
                <span>Mis Declaraciones + Bóveda + 5 Herramientas Inteligentes</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-[#4C1D95] shrink-0 mt-0.5" />
                <span className="font-semibold text-[#4C1D95]">
                  Asistente Tributario DIDU IA 24/7 ilimitado
                </span>
              </li>
            </ul>
          </div>

          <button
            type="button"
            disabled={playBillingBusy !== null}
            onClick={() => void handlePlaySubscriptionAction('monthly')}
            className="tc-btn-3d mt-6 w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-xs font-bold text-white disabled:opacity-60"
          >
            {playBillingBusy === 'monthly' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>Activar Mensual ({formattedMonthly}/mes)</span>
          </button>
        </div>

        {/* Servicio adicional normal: Diagnóstico Inteligente de Exógena DIAN */}
        <div className="tc-plan-exogena-normal tc-card-float rounded-3xl border-2 border-teal-200 bg-gradient-to-br from-teal-50/70 via-white to-cyan-50/60 p-5 shadow-sm flex flex-col justify-between gap-3">
          <div className="space-y-1.5">
            <span className="inline-block rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold uppercase px-2.5 py-0.5">
              Consulta por año gravable
            </span>
            <h3 className="text-base font-extrabold text-[#0F172A]">
              Dictamen Fiscal IA
            </h3>
            <p className="text-xs text-slate-600">
              Análisis exacto de los 5 topes oficiales, Saldo a favor DIAN, retenciones R132, Simulador Rápido y reporte PDF formal desde AG 2025.
            </p>
          </div>
          <div className="pt-2 border-t border-slate-100 text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-600">Usuario Gratis</span>
              <span className="font-black text-slate-900">$5.000 COP / consulta (1ra gratis/año en Premium pago)</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#5B21B6] font-bold">Usuario Premium (50% OFF)</span>
              <span className="font-black text-[#4C1D95]">$5.000 COP / año</span>
            </div>
          </div>
        </div>

        {/* 3. Plan Premium Anual */}
        <div
          className={`tc-crystal-card rounded-3xl border-2 p-6 flex flex-col justify-between ${
            subscription.tier === 'premium_annual'
              ? 'border-[#6D28D9]'
              : 'border-[#DDD6FE]'
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#4C1D95]">
                <Crown className="h-4 w-4 text-[#6D28D9]" />
                <span>Protección 365 Días</span>
              </span>
              <span className="rounded-full bg-[#4C1D95] px-2.5 py-0.5 text-[10px] font-bold text-white">
                Ahorro 17%
              </span>
            </div>

            <h2 className="mt-2 text-xl font-bold text-[#0F172A]">
              Plan Premium Anual
            </h2>
            <p className="mt-3 font-tabular text-3xl font-bold text-[#2E1065]">
              {formattedAnnual}{' '}
              <span className="text-sm font-medium text-[#64748B]">
                COP / año
              </span>
            </p>
            <p className="mt-1 text-xs text-[#64748B]">
              Equivale a ${Math.round(effectiveAnnualPrice / 12).toLocaleString('es-CO')} COP/mes · Todo un año fiscal cubierto.
            </p>

            <ul className="mt-5 space-y-2.5 text-xs text-[#334155]">
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-[#4C1D95] shrink-0 mt-0.5" />
                <span>Todos los beneficios del Plan Premium Mensual</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-[#4C1D95] shrink-0 mt-0.5" />
                <span>Respaldo anual de vigencias y lectura IA de RUT</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-[#4C1D95] shrink-0 mt-0.5" />
                <span>Boletines tributarios y alertas personalizadas todo el año</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-[#6D28D9] shrink-0 mt-0.5" />
                <span>Un solo pago anual con Factura Electrónica</span>
              </li>
            </ul>
          </div>

          <button
            type="button"
            disabled={playBillingBusy !== null}
            onClick={() => void handlePlaySubscriptionAction('annual')}
            className="tc-btn-3d mt-6 w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-xs font-bold text-white disabled:opacity-60"
          >
            {playBillingBusy === 'annual' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>Activar Anual ({formattedAnnual}/año)</span>
          </button>
        </div>

        {/* 4. Cita Única con Contador Público */}
        <div className="tc-crystal-card rounded-3xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#4C1D95]">
                Sesión 1 a 1
              </span>
              <UserCheck className="h-5 w-5 text-[#6D28D9]" />
            </div>
            <h2 className="mt-2 text-xl font-bold text-[#0F172A]">
              Cita Única con Contador
            </h2>
            <p className="mt-3 font-tabular text-3xl font-bold text-[#0F172A]">
              {formattedSingleAppt}{' '}
              <span className="text-sm font-medium text-[#64748B]">
                COP · Cita Única
              </span>
            </p>
            <p className="mt-2 text-xs text-[#64748B]">
              Asesoría personalizada por Google Meet o presencial con Contador Público con más de 6 años de experiencia.
            </p>

            <ul className="mt-5 space-y-2.5 text-xs text-[#334155]">
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-[#6D28D9] shrink-0 mt-0.5" />
                <span>Revisión integral de topes, patrimonio e ingresos</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-[#6D28D9] shrink-0 mt-0.5" />
                <span>Estrategia de deducciones y cruce de Exógena DIAN</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-[#6D28D9] shrink-0 mt-0.5" />
                <span>Abonable al 100% si elaboras tu declaración</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-[#6D28D9] shrink-0 mt-0.5" />
                <span>Agenda directo con tu Contador Público en la app</span>
              </li>
            </ul>
          </div>

          <button
            type="button"
            onClick={() =>
              onOpenContact?.(`Agendar Cita Única con Contador Público (${formattedSingleAppt})`)
            }
            className="tc-btn-3d-secondary mt-6 w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-xs font-bold text-[#2E1065]"
          >
            <span>Agendar Cita Única ({formattedSingleAppt})</span>
          </button>
        </div>
      </div>

      {/* PLAN ELABORACIÓN COMPLETA DE DECLARACIÓN DE RENTA ($220.000 COP · TRIBUTCALEND) */}
      <section className="tc-crystal-card rounded-3xl border-2 border-[#4C1D95] p-6 sm:p-8 shadow-[0_20px_48px_-26px_rgba(76,29,149,0.3)] space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#2E1065] px-3.5 py-1 text-[11px] font-bold text-white">
                <Award className="h-3.5 w-3.5 text-[#DDD6FE]" />
                <span>PLAN ELABORACIÓN COMPLETA DE DECLARACIÓN DE RENTA</span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-1 text-[11px] font-extrabold text-[#4C1D95]">
                Contador Público Certificado · TRIBUTCALEND
              </span>
            </div>

            <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A]">
              ¿Prefieres que un Contador Público con más de 6 años de experiencia elabore tu Declaración de Renta de principio a fin?
            </h2>
            <p className="text-xs sm:text-sm text-[#334155] leading-relaxed">
              Servicio integral llave en mano para Personas Naturales no obligadas a llevar contabilidad en Colombia, elaborado por nuestro equipo de <strong className="text-[#4C1D95]">Contadores Públicos Certificados</strong> con emisión de Factura Electrónica oficial.
            </p>
          </div>

          <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF]/60 px-5 py-4 text-left lg:text-right shrink-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#4C1D95]">
              Pago Único · Todo Incluido
            </p>
            <p className="mt-0.5 font-tabular text-3xl font-extrabold text-[#0F172A]">
              {formattedRentaPrep}{' '}
              <span className="text-sm font-semibold text-[#64748B]">COP</span>
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#4C1D95]">
              Entrega garantizada en 24 horas hábiles tras soportes completos
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-1">
            <p className="font-bold text-[#4C1D95]">1. Promesa 24 Horas</p>
            <p className="text-[#334155] leading-relaxed">
              Una vez entregados todos los soportes del Checklist completo, elaboramos tu declaración en máximo 24 horas.
            </p>
          </div>
          <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-1">
            <p className="font-bold text-[#6D28D9]">2. Borrador y Aprobación</p>
            <p className="text-[#334155] leading-relaxed">
              Te enviamos previamente el borrador de tu Declaración de Renta y resumen ejecutivo para tu revisión y visto bueno antes de presentar en DIAN.
            </p>
          </div>
          <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-1">
            <p className="font-bold text-[#4C1D95]">3. Acompañamiento Directo</p>
            <p className="text-[#334155] leading-relaxed">
              Soporte continuo por WhatsApp y correo electrónico durante la recopilación de Exógena, certificados y presentación.
            </p>
          </div>
          <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-1">
            <p className="font-bold text-[#0F172A]">4. Factura Electrónica</p>
            <p className="text-[#334155] leading-relaxed">
              Emisión formal de Factura Electrónica DIAN por tus honorarios contables y respaldo permanente en tu bóveda.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E2E8F0]">
          <p className="text-[11px] text-[#64748B]">
            Si ya pagaste una Cita Única ({formattedSingleAppt}), puedes abonar ese valor al Plan Elaboración Completa.
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            {onOpenContact && (
              <button
                type="button"
                onClick={() =>
                  onOpenContact(
                    `Solicitar Elaboración Completa de Declaración de Renta (${formattedRentaPrep} COP)`
                  )
                }
                className="tc-btn-3d inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold text-white whitespace-nowrap"
              >
                <CalendarClock className="h-4 w-4" />
                <span>Solicitar Elaboración Completa ({formattedRentaPrep} COP)</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Selector Pre-Checkout Facturación Electrónica Alegra + Tarjeta/Débito Automático + Enlaces Admin */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={handleSaveAlegraBilling}
          className="tc-crystal-card lg:col-span-7 rounded-3xl border border-[#DDD6FE] p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Receipt className="h-4 w-4 text-[#4C1D95]" />
              <h3 className="text-sm font-bold text-[#0F172A]">
                Pre-Checkout · Facturación Electrónica (Alegra)
              </h3>
            </div>
            <span className="rounded-lg bg-[#F5F3FF] border border-[#DDD6FE] px-2.5 py-1 text-[10px] font-bold text-[#4C1D95]">
              Resolución DIAN Automática
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setAlegraTarget('self');
                setAlegraSavedMsg(null);
              }}
              className={`rounded-xl border p-3 text-left text-xs transition-all ${
                alegraTarget === 'self'
                  ? 'border-[#4C1D95] bg-[#F5F3FF] font-bold text-[#2E1065]'
                  : 'border-[#E2E8F0] bg-white text-[#334155]'
              }`}
            >
              Facturar con mis mismos datos de registro
            </button>
            <button
              type="button"
              onClick={() => {
                setAlegraTarget('third_party');
                setAlegraSavedMsg(null);
              }}
              className={`rounded-xl border p-3 text-left text-xs transition-all ${
                alegraTarget === 'third_party'
                  ? 'border-[#6D28D9] bg-[#F5F3FF] font-bold text-[#2E1065]'
                  : 'border-[#E2E8F0] bg-white text-[#334155]'
              }`}
            >
              Facturar a nombre de un tercero
            </button>
          </div>

          <div className="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF]/60 px-3.5 py-2.5 text-xs text-[#0F172A]">
            La factura electrónica se emitirá a nombre de:{' '}
            <strong className="text-[#4C1D95]">{alegraIssuerName}</strong>
          </div>

          {alegraTarget === 'third_party' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <input
                type="text"
                required
                value={thirdPartyName}
                onChange={(e) => setThirdPartyName(e.target.value)}
                placeholder="Nombre completo o Razón Social *"
                className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-[#0F172A]"
              />
              <input
                type="text"
                required
                value={thirdPartyDoc}
                onChange={(e) => setThirdPartyDoc(e.target.value)}
                placeholder="NIT o Cédula sin DV *"
                className="rounded-xl border border-[#E2E8F0] px-3 py-2 font-tabular text-[#0F172A]"
              />
              <input
                type="email"
                required
                value={thirdPartyEmail}
                onChange={(e) => setThirdPartyEmail(e.target.value)}
                placeholder="Correo recepción factura *"
                className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-[#0F172A]"
              />
              <input
                type="text"
                value={thirdPartyCity}
                onChange={(e) => setThirdPartyCity(e.target.value)}
                placeholder="Ciudad / Municipio"
                className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-[#0F172A]"
              />
              <input
                type="text"
                value={thirdPartyAddress}
                onChange={(e) => setThirdPartyAddress(e.target.value)}
                placeholder="Dirección fiscal"
                className="sm:col-span-2 rounded-xl border border-[#E2E8F0] px-3 py-2 text-[#0F172A]"
              />
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="submit"
              className="tc-btn-3d rounded-xl px-4 py-2 text-xs font-bold text-white"
            >
              Guardar datos de facturación Alegra
            </button>
            {alegraSavedMsg && (
              <span className="text-[11px] font-bold text-[#4C1D95]">
                {alegraSavedMsg}
              </span>
            )}
          </div>
        </form>

        {/* Google Play Billing · Gestión de Suscripción Recurrente y Verificación Firestore */}
        <div className="tc-crystal-card lg:col-span-5 rounded-3xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-[#6D28D9]" />
            <h3 className="text-sm font-bold text-[#0F172A]">
              Suscripción Recurrente · Google Play Billing
            </h3>
          </div>

          <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF]/50 p-3.5 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[#0F172A]">
                Renovación Automática Nativa
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                  autoDebitEnabled
                    ? 'bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]'
                    : 'bg-white text-[#64748B] border border-[#E2E8F0]'
                }`}
              >
                {autoDebitEnabled ? 'Activa' : 'Pausada'}
              </span>
            </div>
            <p className="text-[11px] text-[#334155] leading-relaxed">
              Productos oficiales configurados: <strong className="font-tabular">{PLAY_BILLING_PRODUCTS.monthly.sku}</strong> y{' '}
              <strong className="font-tabular">{PLAY_BILLING_PRODUCTS.annual.sku}</strong>. Cumplimiento 100% con políticas de pagos de Google Play Store.
            </p>
            <button
              type="button"
              disabled={autoDebitSaving}
              onClick={() => void handleToggleAutoDebit(!autoDebitEnabled)}
              className={
                autoDebitEnabled
                  ? 'tc-btn-3d-secondary w-full py-2.5 text-xs'
                  : 'tc-btn-3d w-full py-2.5 text-xs'
              }
            >
              {autoDebitSaving
                ? 'Actualizando...'
                : autoDebitEnabled
                  ? 'Pausar Preferencia de Renovación'
                  : 'Activar Renovación Automática'}
            </button>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              disabled={playBillingBusy === 'verify'}
              onClick={() => void handleVerifyPlaySubscription()}
              className="tc-btn-3d-secondary w-full inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-bold text-[#2E1065]"
            >
              {playBillingBusy === 'verify' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5 text-[#4C1D95]" />
              )}
              <span>Verificar estado de suscripción en Firestore</span>
            </button>

            <a
              href={getGooglePlayManageSubscriptionUrl(
                subscription.tier === 'premium_annual'
                  ? PLAY_BILLING_PRODUCTS.annual.sku
                  : PLAY_BILLING_PRODUCTS.monthly.sku
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="tc-btn-3d w-full inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-bold text-white"
            >
              <span>Gestionar o cancelar suscripción en Google Play</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>

          {autoDebitFeedback && (
            <p className="text-[11px] font-semibold text-[#4C1D95]">
              {autoDebitFeedback}
            </p>
          )}
        </div>
      </div>

      {/* Historial de pagos Wompi del usuario */}
      <section className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] bg-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[#5b21b6]" />
            <h3 className="text-sm font-bold text-[#0F172A]">
              Historial de pagos Wompi ({wompiPayments.length})
            </h3>
          </div>
          {loadingPayments && (
            <Loader2 className="h-4 w-4 animate-spin text-[#5b21b6]" />
          )}
        </div>
        {wompiPayments.length === 0 ? (
          <div className="px-6 py-5 text-xs text-[#5E5A80]">
            Aún no tienes pagos Wompi registrados en esta cuenta. Cuando completes tu pago por Wompi aparecerá verificado aquí automáticamente.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E2E8F0] text-[#5E5A80]">
                <tr>
                  <th className="px-5 py-3">Concepto</th>
                  <th className="px-5 py-3">Referencia / ID Wompi</th>
                  <th className="px-5 py-3">Valor</th>
                  <th className="px-5 py-3">Validación</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {wompiPayments.map((pay) => (
                  <tr key={pay.id}>
                    <td className="px-5 py-3 font-semibold text-[#0F172A]">
                      {pay.purpose === 'renta_prep'
                        ? `Elaboración Declaración de Renta (${formattedRentaPrep} COP)`
                        : pay.purpose === 'appointment'
                          ? `Cita con Contador (${formattedSingleAppt} COP)`
                          : pay.planTier === 'premium_annual'
                            ? 'Suscripción Premium Anual'
                            : 'Suscripción Premium Mensual'}
                    </td>
                    <td className="px-5 py-3 font-tabular text-[#5b21b6] font-semibold">
                      {pay.transactionId || pay.reference}
                    </td>
                    <td className="px-5 py-3 font-tabular font-bold text-[#0F172A]">
                      {formatCOP(pay.amountCop)} COP
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold border ${
                          pay.verifiedByWompiApi
                            ? 'bg-[#2E1065] text-white border-[#4C1D95]'
                            : 'bg-[#F5F3FF] text-[#4C1D95] border-[#DDD6FE]'
                        }`}
                      >
                        <Receipt className="h-3 w-3" />
                        {pay.verifiedByWompiApi
                          ? 'Verificado API Wompi'
                          : 'Validado en plataforma'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Comparativa de beneficios */}
      <div className="tc-crystal-card rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] bg-white">
          <h3 className="text-sm font-bold text-[#0F172A]">
            Comparativa de funcionalidades
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E8F0] text-[#64748B]">
              <tr>
                <th className="px-5 py-3">Funcionalidad</th>
                <th className="px-5 py-3">Plan Gratuito ($0 COP)</th>
                <th className="px-5 py-3">Prueba 7 Días</th>
                <th className="px-5 py-3">
                  Plan Premium ({formattedMonthly}/mes o {formattedAnnual}/año)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              <tr>
                <td className="px-5 py-3 font-semibold text-[#0F172A]">
                  Checklist Documentos Soporte (27 ítems), Centro de Conocimiento y 2 Noticias
                </td>
                <td className="px-5 py-3 text-[#4C1D95] font-semibold">Incluido</td>
                <td className="px-5 py-3 text-[#4C1D95] font-semibold">Incluido</td>
                <td className="px-5 py-3 text-[#2E1065] font-semibold">Incluido + Bóveda Cloud</td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-semibold text-[#0F172A]">
                  5 Herramientas Inteligentes Tributarias
                </td>
                <td className="px-5 py-3 text-[#64748B]">Bloqueado</td>
                <td className="px-5 py-3 text-[#4C1D95] font-bold">100% Incluido (7 días)</td>
                <td className="px-5 py-3 text-[#2E1065] font-semibold">
                  Las 5 Herramientas completas
                </td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-semibold text-[#0F172A]">
                  Mi Calendario DIAN exacto y Mis Declaraciones (PDF/XML + IA RUT)
                </td>
                <td className="px-5 py-3 text-[#64748B]">Bloqueado</td>
                <td className="px-5 py-3 text-[#4C1D95] font-bold">100% Desbloqueado (7 días)</td>
                <td className="px-5 py-3 text-[#2E1065] font-semibold">Ilimitado</td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-semibold text-[#0F172A]">
                  Asistente Tributario DIDU 24/7 (Chat Inteligente Colombia)
                </td>
                <td className="px-5 py-3 text-[#64748B]">Vista previa</td>
                <td className="px-5 py-3 text-[#4C1D95] font-bold">100% Desbloqueado (7 días)</td>
                <td className="px-5 py-3 font-bold text-[#2E1065]">
                  Exclusivo · Ilimitado 24/7
                </td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-semibold text-[#0F172A]">
                  Cita Única 1-a-1 con Contador Certificado
                </td>
                <td className="px-5 py-3 text-[#64748B]">{formattedSingleAppt} COP / cita</td>
                <td className="px-5 py-3 text-[#64748B]">{formattedSingleAppt} COP / cita</td>
                <td className="px-5 py-3 font-tabular font-semibold text-[#0F172A]">
                  No incluida gratis · {formattedSingleAppt} COP / cita
                </td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-semibold text-[#0F172A]">
                  Elaboración Completa Declaración de Renta (TRIBUTCALEND · 24h)
                </td>
                <td className="px-5 py-3 font-tabular text-[#4C1D95] font-semibold">{formattedRentaPrep} COP</td>
                <td className="px-5 py-3 font-tabular text-[#4C1D95] font-semibold">{formattedRentaPrep} COP</td>
                <td className="px-5 py-3 font-tabular font-bold text-[#2E1065]">
                  {formattedRentaPrep} COP (Pago único + Factura Electrónica)
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
}

/* ============================================================================
   CENTRO DE AYUDA Y FAQ (GRILLA 3 COLUMNAS + CMS ADMINISTRABLE)
   ============================================================================ */

interface FaqItem {
  id?: string;
  category: string;
  question: string;
  answer: string;
  imageUrl?: string;
  videoUrl?: string;
}

const PRO_FAQS: FaqItem[] = [
  {
    category: 'Calendario DIAN',
    question:
      '¿Cómo determina la DIAN mi fecha exacta de vencimiento para declarar renta?',
    answer:
      'Para Personas Naturales, la DIAN asigna las fechas entre agosto y octubre tomando los dos últimos dígitos de tu NIT o cédula (sin el dígito de verificación). TRIBUTCALEND calcula automáticamente tus días hábiles oficiales y activa alertas preventivas automáticas desde 6 meses antes.',
  },
  {
    category: 'Topes para declarar',
    question: '¿Qué pasa si supero solo uno de los 5 topes legales en UVT?',
    answer:
      'Basta con superar uno solo de los 5 topes configurados (patrimonio bruto, ingresos brutos, tarjetas de crédito, compras/consumos o consignaciones bancarias) para adquirir la obligación formal de presentar declaración de renta, incluso si el impuesto a pagar resulta en $0.',
  },
  {
    category: 'Documentos necesarios',
    question: '¿Qué soportes debo guardar en mi Checklist de Documentos Soporte?',
    answer:
      'En Checklist Documentos cuentas con 27 soportes clave organizados en 5 categorías oficiales: Identificación y perfil (RUT, cédula, exógena), Patrimonio y activos, Deudas y pasivos, Ingresos y retenciones (F220, PILA) y Deducciones legales (vivienda, medicina prepagada, dependientes Ley 2388/2025, 1% Factura Electrónica).',
  },
  {
    category: 'Sanciones por extemporaneidad',
    question:
      '¿Cuál es la sanción si presento mi declaración después de la fecha límite?',
    answer:
      'De acuerdo con el Art. 641 del Estatuto Tributario, la sanción por extemporaneidad equivale al 5% del impuesto a cargo por cada mes o fracción de retardo, y nunca puede ser inferior a la sanción mínima de 10 UVT: $524.000 COP en 2026 (UVT $52.374) o proyección $557.000 COP en 2027 (UVT $55.673).',
  },
  {
    category: 'TRIBUTCALEND',
    question:
      '¿Cómo funciona la lectura automática del RUT con Inteligencia Artificial?',
    answer:
      'Al adjuntar tu RUT Persona Natural en PDF o imagen, el motor inteligente de TRIBUTCALEND identifica tu nombre completo, cédula/NIT, últimos dos dígitos, dirección, ciudad, teléfono, correo, régimen (Ordinario o Simple) y responsabilidades DIAN, prellenando tu perfil al 100%.',
  },
  {
    category: 'Topes para declarar',
    question:
      '¿Cuáles son los topes AG 2025 y el reajuste fiscal del 5,81% (Decreto 0449 de 2026)?',
    answer:
      'Para el Año Gravable 2025 (UVT $49.799) declaras en 2026 si superas 4.500 UVT de patrimonio bruto ($224.095.500) o 1.400 UVT ($69.718.600) en ingresos brutos, consumos con tarjeta, compras o consignaciones bancarias. El Decreto 0449 de 2026 fijó el reajuste fiscal en +5,81%.',
  },
  {
    category: 'Beneficios tributarios',
    question:
      '¿Qué cambió con la Ley 2388 de 2025 sobre dependientes económicos y créditos ICETEX?',
    answer:
      'Puedes deducir dependientes por hijos hasta los 25 años que dependan económicamente y cursen educación superior o técnica certificada (además del Art. 387 E.T.), intereses de vivienda (hasta 1.200 UVT), medicina prepagada (192 UVT), intereses ICETEX (100 UVT) y el límite general 40%/1.340 UVT más 72 UVT por dependiente (hasta 4).',
  },
  {
    category: '5 Herramientas Inteligentes y DIDU',
    question:
      '¿Qué incluyen las 5 Herramientas Inteligentes y el Asistente DIDU 24/7?',
    answer:
      'Incluyen: (1) Verificador ¿Debo Declarar Renta?, (2) Radar de Residencia Fiscal (Residente vs No Residente), (3) Optimizador de Dependientes y Beneficios, (4) Diagnóstico Tributario Integral (9 perfiles), y (5) Semáforo de Sanciones DIAN (2026 vs 2027). DIDU 24/7 es exclusivo del Plan Premium.',
  },
  {
    category: 'Planes, Wompi y Elaboración',
    question:
      '¿Cómo funciona la activación por Wompi, la Cita Única y la Elaboración Completa ($220.000)?',
    answer:
      'Al activar tu Plan Mensual ($5.000 COP) o Anual ($50.000 COP) vía Wompi Colombia desbloqueas todas las funciones Premium y DIDU 24/7. Si necesitas asesoría 1-a-1 agenda una Cita Única ($75.000 COP), o contrata el Plan Elaboración Completa de Declaración de Renta ($220.000 COP) con entrega en 24h y Factura Electrónica.',
  },
];

export function HelpCenterPage({
  onOpenContact,
  faqItems = [],
}: {
  onOpenContact: () => void;
  faqItems?: FaqEntryRecord[];
}) {
  const [faqQuery, setFaqQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Todas');
  const [openKey, setOpenKey] = useState<string | null>('0');

  const mergedFaqs = useMemo<FaqItem[]>(() => {
    const publishedRemote = faqItems
      .filter((f) => f.isPublished !== false)
      .map((f) => ({
        id: f.id,
        category: f.category || 'General',
        question: f.question,
        answer: f.answer,
        imageUrl: f.imageUrl,
        videoUrl: f.videoUrl,
      }));
    const seen = new Set(publishedRemote.map((r) => r.question.trim().toLowerCase()));
    const baseRemaining = PRO_FAQS.filter(
      (b) => !seen.has(b.question.trim().toLowerCase())
    );
    return [...publishedRemote, ...baseRemaining];
  }, [faqItems]);

  const categories = useMemo(
    () => ['Todas', ...Array.from(new Set(mergedFaqs.map((f) => f.category)))],
    [mergedFaqs]
  );

  const filteredFaqs = useMemo(() => {
    const q = faqQuery.trim().toLowerCase();
    return mergedFaqs.filter((item) => {
      const catOk =
        selectedCategory === 'Todas' || item.category === selectedCategory;
      const textOk =
        !q ||
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return catOk && textOk;
    });
  }, [mergedFaqs, faqQuery, selectedCategory]);

  return (
    <div className="space-y-6">
      <div className="tc-crystal-card rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold text-[#4C1D95]">
            Soporte y Orientación Tributaria
          </p>
          <h1 className="mt-1 text-2xl font-bold text-[#0F172A] tc-heading-balance">
            Centro de Ayuda y FAQ
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Respuestas claras sobre calendario DIAN, topes, documentos, sanciones y uso de TRIBUTCALEND.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenContact}
          className="tc-btn-3d rounded-xl px-4 py-2.5 text-xs font-bold text-white whitespace-nowrap"
        >
          Agendar Cita Única ($75.000 COP)
        </button>
      </div>

      <div className="tc-crystal-card rounded-2xl p-5 space-y-4">
        <div className="relative">
          <Search className="h-4 w-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={faqQuery}
            onChange={(e) => {
              setFaqQuery(e.target.value);
              setOpenKey('0');
            }}
            placeholder="Buscar en preguntas frecuentes (ej. sanción, topes, UVT, RUT)..."
            className="w-full rounded-xl border border-[#E2E8F0] bg-white pl-10 pr-4 py-2.5 text-sm text-[#0F172A] focus:border-[#6D28D9] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setSelectedCategory(cat);
                setOpenKey('0');
              }}
              className={`rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                selectedCategory === cat
                  ? 'border-[#4C1D95] bg-[#4C1D95] text-white'
                  : 'border-[#E2E8F0] bg-white text-[#64748B] hover:border-[#DDD6FE] hover:text-[#0F172A]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {filteredFaqs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E2E8F0] bg-white p-8 text-center text-xs text-[#5E5A80]">
          No encontramos preguntas con “{faqQuery}”. Intenta otro término o contáctanos directamente.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-start">
          {filteredFaqs.map((item, idx) => {
            const key = item.id || `${idx}`;
            const isOpen = openKey === key || openKey === `${idx}`;
            return (
              <div
                key={key}
                className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden shadow-xs flex flex-col justify-between"
              >
                <button
                  type="button"
                  onClick={() => setOpenKey(isOpen ? null : key)}
                  className="w-full px-5 py-4 flex items-start justify-between gap-3 text-left"
                >
                  <div>
                    <span className="inline-block rounded-md bg-[#F4EEFF] px-2 py-0.5 text-[10px] font-bold text-[#5b21b6]">
                      {item.category}
                    </span>
                    <p className="mt-2 text-sm font-bold text-[#0F172A] leading-snug">
                      {item.question}
                    </p>
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 text-[#5b21b6] shrink-0 mt-1 transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-5 text-xs text-[#475569] leading-relaxed border-t border-[#E2E8F0] pt-3 space-y-3">
                    <p>{item.answer}</p>
                    {item.imageUrl && (
                      <img
                        src={item.imageUrl}
                        alt={item.question}
                        referrerPolicy="no-referrer"
                        className="w-full rounded-xl border border-[#E2E8F0] max-h-48 object-cover"
                      />
                    )}
                    {item.videoUrl && (
                      <video
                        src={item.videoUrl}
                        controls
                        className="w-full rounded-xl border border-[#E2E8F0] max-h-48"
                      />
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ============================================================================
   CENTRO DE CONOCIMIENTO TRIBUTARIO (GUÍA PERSONAS NATURALES + BASE VIVO)
   ============================================================================ */

interface KnowledgeCenterPageProps {
  aiKnowledge: AiKnowledgeEntry[];
  selectedTaxYear: TaxYear;
  globalTaxYears: GlobalTaxYearConfig[];
  onOpenAssistant: () => void;
  onOpenTools: () => void;
  onAskDidu?: (query: string) => void;
}

interface ContadiaModuleItem {
  moduleNumber: string;
  title: string;
  legalRefs: string;
  summary: string;
  keyHighlights: string[];
  diduPrompt: string;
}

const CONTADIA_MODULES: ContadiaModuleItem[] = [
  {
    moduleNumber: 'Módulo 01',
    title: 'Conceptos Fundamentales, UVT y Topes DIAN',
    legalRefs: 'Art. 592–594-3 E.T. · UVT 2025 ($49.799) / 2026 ($52.374) / Proy. 2027 ($55.673)',
    summary:
      'Superar cualquiera de los 5 topes oficiales (4.500 UVT de patrimonio bruto o 1.400 UVT en ingresos brutos, compras con tarjeta, consumos totales o consignaciones bancarias) genera obligación formal de declarar renta aunque el impuesto a pagar sea $0.',
    keyHighlights: [
      'AG 2025 (declaras en 2026): Patrimonio >= $224.095.500 COP o Flujos/Ingresos >= $69.718.600 COP.',
      'AG 2026 (declaras en 2027): Patrimonio >= $235.683.000 COP o Flujos/Ingresos >= $73.323.600 COP.',
      'Cuidado con traslados entre cuentas propias o recibir dinero de terceros: la DIAN suma el 100% de consignaciones.',
    ],
    diduPrompt: 'Explícame cómo verificar si supero alguno de los 5 topes UVT para AG 2025 y AG 2026.',
  },
  {
    moduleNumber: 'Módulo 02',
    title: 'Residencia Fiscal: Residente vs No Residente',
    legalRefs: 'Art. 10 E.T. · Regla 183 días · Renta Mundial vs Fuente Nacional',
    summary:
      'Define si debes tributar sobre tu renta mundial como residente fiscal (tabla progresiva 0%–39%) o únicamente sobre ingresos y patrimonio de fuente colombiana como no residente (tarifa general 35%).',
    keyHighlights: [
      'Permanecer > 183 días continuos o discontinuos en un lapso de 365 días convierte al contribuyente en residente fiscal.',
      'También aplica si cónyuge, hijos dependientes o >= 50% de ingresos/patrimonio radican en Colombia (salvo excepciones CDI).',
      'Evita la doble tributación acreditando impuestos pagados en el exterior (Art. 254 E.T.).',
    ],
    diduPrompt: 'Analiza si soy residente fiscal en Colombia bajo el Art. 10 E.T. y cómo debo declarar.',
  },
  {
    moduleNumber: 'Módulo 03',
    title: 'Sistema Cedular: General, Pensiones y Dividendos',
    legalRefs: 'Art. 330–343 E.T. · Ley 2277 de 2022',
    summary:
      'La Declaración de Renta Persona Natural clasifica los ingresos en tres cédulas independientes: Cédula General (Trabajo, Capital y No Laborales), Cédula de Pensiones (exención de hasta 1.000 UVT mensuales) y Cédula de Dividendos y Participaciones.',
    keyHighlights: [
      'Subcédula de Trabajo sin vínculo laboral (independientes): puedes elegir costos y gastos procedentes o renta exenta del 25%.',
      'Rentas de Capital (arriendos, intereses CDT) y No Laborales admiten costos reales con factura electrónica y PILA pagada.',
      'Cédula de Pensiones: las mesadas pensionales obligatorias colombianas gozan de exención hasta 1.000 UVT/mes.',
    ],
    diduPrompt: 'Ayúdame a clasificar mis ingresos en el sistema cedular de mi Declaración de Renta.',
  },
  {
    moduleNumber: 'Módulo 04',
    title: 'Deducciones, Rentas Exentas, Dependientes Ley 2388/2025 y 1% FE',
    legalRefs: 'Art. 336, 336-5, 387 E.T. · Ley 2388/2025 · Casilla 140 (1% FE)',
    summary:
      'Optimiza legalmente tu base gravable respetando el límite global del 40% de los ingresos netos o 1.340 UVT anuales, más las deducciones que no computan en dicho límite como dependientes adicionales y el 1% de Factura Electrónica.',
    keyHighlights: [
      '25% Renta Exenta Laboral (tope 790 UVT anuales) + Aportes voluntarios AFC / FVP (hasta 30% / 3.800 UVT).',
      'Dependientes (Art. 336-5 y Ley 2388/2025): 72 UVT por dependiente (máx. 4) fuera del límite 1.340 UVT, incluye hijos hasta 25 años estudiando e intereses ICETEX (100 UVT).',
      '1% Compras con Factura Electrónica (Casilla 140, hasta 240 UVT) + 50% GMF + Medicina Prepagada (192 UVT) + Intereses Vivienda (1.200 UVT).',
    ],
    diduPrompt: 'Calcula cómo maximizar mis deducciones, dependientes Ley 2388/2025 y 1% de factura electrónica.',
  },
  {
    moduleNumber: 'Módulo 05',
    title: 'Patrimonio Bruto, Deudas con Fecha Cierta y Comparación Patrimonial',
    legalRefs: 'Art. 261–283 y 236–239 E.T. · Decreto 0449/2026 (+5,81%)',
    summary:
      'Declara tus activos (inmuebles por mayor valor entre avalúo catastral, costo fiscal o autoavalúo, vehículos, saldos bancarios a dic 31, inversiones y criptoactivos) y respalda tus pasivos con documento de fecha cierta.',
    keyHighlights: [
      'Aplica el reajuste fiscal opcional del Decreto 0449 de 2026 (+5,81%) sobre activos fijos para evitar ganancias ocasionales futuras.',
      'Las deudas entre particulares sin escritura pública o documento autenticado antes del 31 de diciembre no son aceptadas por la DIAN.',
      'Controla la Renta por Comparación Patrimonial: el incremento patrimonial neto debe justificarse con rentas y ganancias declaradas.',
    ],
    diduPrompt: 'Revisa mi patrimonio bruto, pasivos con fecha cierta y cómo evitar renta por comparación patrimonial.',
  },
  {
    moduleNumber: 'Módulo 06',
    title: 'Ganancias Ocasionales, Liquidación Art. 241 y Sanciones Art. 640/641/643',
    legalRefs: 'Art. 241, 299–317, 639, 640, 641, 643 E.T.',
    summary:
      'Domina la tarifa única del 15% en ventas de inmuebles poseídos por más de 2 años, herencias y loterías (20%), la tabla marginal progresiva Art. 241 (0% a 39%) y cómo reducir sanciones DIAN hasta en 50%–75% bajo Art. 640.',
    keyHighlights: [
      'Utilidad en venta de vivienda de habitación con > 2 años de posesión tiene exención hasta 5.000 UVT (cumpliendo requisitos).',
      'Sanción mínima DIAN (Art. 639): 10 UVT ($524.000 COP en 2026 con UVT $52.374; proyección $557.000 COP en 2027).',
      'Extemporaneidad (Art. 641): 5% mensual sobre el impuesto a cargo (o 0,5% ingresos brutos si es $0), reducible por Art. 640 si no hay reincidencia en 2 años.',
    ],
    diduPrompt: 'Explícame el cálculo de ganancia ocasional o cómo aplicar la reducción del Art. 640 E.T.',
  },
];

export function KnowledgeCenterPage({
  aiKnowledge,
  selectedTaxYear,
  globalTaxYears,
  onOpenAssistant,
  onOpenTools,
  onAskDidu,
}: KnowledgeCenterPageProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCat, setSelectedCat] = useState('Todas');

  const yearCfg =
    globalTaxYears.find((y) => y.year === selectedTaxYear) ||
    globalTaxYears[0];

  const categories = useMemo(
    () => [
      'Todas',
      ...Array.from(new Set(aiKnowledge.map((k) => k.category).filter(Boolean))),
    ],
    [aiKnowledge]
  );

  const filteredEntries = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return aiKnowledge.filter((entry) => {
      const catOk = selectedCat === 'Todas' || entry.category === selectedCat;
      const textOk =
        !q ||
        entry.title.toLowerCase().includes(q) ||
        entry.summary.toLowerCase().includes(q) ||
        entry.legalReference.toLowerCase().includes(q);
      return catOk && textOk;
    });
  }, [aiKnowledge, searchTerm, selectedCat]);

  return (
    <div className="space-y-6">
      <div className="tc-crystal-card rounded-3xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#4C1D95]">
            <BookOpen className="h-4 w-4 text-[#6D28D9]" />
            <span>Academia Tributaria TRIBUTCALEND · Personas Naturales</span>
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold text-[#0F172A] tc-heading-balance">
            Centro de Conocimiento Tributario
          </h1>
          <p className="mt-1 text-sm text-[#64748B] max-w-2xl">
            Domina tus obligaciones fiscales en Colombia con cifras oficiales (UVT 2026 $52.374 · Sanción Mín. $524.000 · Proy. 2027 UVT $55.673) y guías prácticas verificadas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenAssistant}
            className="tc-btn-3d inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold text-white min-h-[44px]"
          >
            <Bot className="h-4 w-4" />
            <span>Preguntar a DIDU</span>
          </button>
          <button
            type="button"
            onClick={onOpenTools}
            className="tc-btn-3d-secondary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold text-[#4C1D95]"
          >
            <Wrench className="h-4 w-4" />
            <span>Abrir 5 Herramientas</span>
          </button>
        </div>
      </div>

      {yearCfg && (
        <div className="tc-crystal-card rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
              <Calculator className="h-4 w-4 text-[#4C1D95]" />
              <span>Cifras Oficiales Referencia · Año Gravable {yearCfg.year}</span>
            </h2>
            <span className="font-tabular rounded-lg bg-[#F5F3FF] border border-[#DDD6FE] px-3 py-1 text-xs font-bold text-[#4C1D95]">
              1 UVT = {formatCOP(yearCfg.uvtValue)} COP
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
              <p className="text-[#64748B]">Tope Patrimonio Bruto (4.500 UVT)</p>
              <p className="mt-1 font-tabular text-sm font-extrabold text-[#0F172A]">
                {formatCOP(yearCfg.patrimonioCop)} COP
              </p>
            </div>
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
              <p className="text-[#64748B]">Tope Ingresos / Compras / Bancos (1.400 UVT)</p>
              <p className="mt-1 font-tabular text-sm font-extrabold text-[#0F172A]">
                {formatCOP(yearCfg.ingresosCop)} COP
              </p>
            </div>
            <div className="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] p-3.5">
              <p className="text-[#4C1D95] font-semibold">Sanción Mínima DIAN (10 UVT)</p>
              <p className="mt-1 font-tabular text-sm font-extrabold text-[#2E1065]">
                {formatCOP(10 * yearCfg.uvtValue)} COP
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Tabla Histórica UVT (2024–2027), SMMLV, Topes y Normas */}
      <div className="tc-crystal-card rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8F0] bg-white flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[#0F172A]">
              Histórico Oficial UVT (2024–2027), SMMLV, Topes de Renta y Marco Normativo Colombia
            </h2>
            <p className="text-[11px] text-[#64748B]">
              Incluye Ley 2277 de 2022, Ley 2388 de 2025, Decreto 0449 de 2026 (+5,81%) y parámetros por año gravable.
            </p>
          </div>
          <span className="rounded-lg bg-[#F5F3FF] border border-[#DDD6FE] px-2.5 py-1 text-[11px] font-bold text-[#4C1D95]">
            Personas Naturales · DIAN Colombia
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E8F0] text-[#5E5A80]">
              <tr>
                <th className="px-4 py-3">Año Gravable</th>
                <th className="px-4 py-3">UVT Vigente</th>
                <th className="px-4 py-3">SMMLV Referencia</th>
                <th className="px-4 py-3">Patrimonio (4.500 UVT)</th>
                <th className="px-4 py-3">Ingresos / Bancos (1.400 UVT)</th>
                <th className="px-4 py-3">Normas Aplicables</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {!globalTaxYears.some((y) => y.year === 2024) && (
                <tr className="bg-white">
                  <td className="px-4 py-3 font-tabular font-bold text-[#5b21b6]">
                    AG 2024
                  </td>
                  <td className="px-4 py-3 font-tabular font-bold text-[#0F172A]">
                    $47.065
                  </td>
                  <td className="px-4 py-3 font-tabular text-[#0F172A]">
                    $1.300.000
                  </td>
                  <td className="px-4 py-3 font-tabular text-[#5E5A80]">
                    $211.792.500
                  </td>
                  <td className="px-4 py-3 font-tabular text-[#5E5A80]">
                    $65.891.000
                  </td>
                  <td className="px-4 py-3 text-[11px] text-[#475569] max-w-xs">
                    Resolución DIAN 000187 de 2023 · Ley 2277/2022 (presentada en 2025)
                  </td>
                </tr>
              )}
              {globalTaxYears.map((y) => (
                <tr key={y.year} className="bg-white">
                  <td className="px-4 py-3 font-tabular font-bold text-[#5b21b6]">
                    AG {y.year}
                  </td>
                  <td className="px-4 py-3 font-tabular font-bold text-[#0F172A]">
                    {formatCOP(y.uvtValue)}
                  </td>
                  <td className="px-4 py-3 font-tabular text-[#0F172A]">
                    {y.salaryMinCop ? formatCOP(y.salaryMinCop) : 'Configurable'}
                  </td>
                  <td className="px-4 py-3 font-tabular text-[#5E5A80]">
                    {formatCOP(y.patrimonioCop)}
                  </td>
                  <td className="px-4 py-3 font-tabular text-[#5E5A80]">
                    {formatCOP(y.ingresosCop)}
                  </td>
                  <td className="px-4 py-3 text-[11px] text-[#475569] max-w-xs">
                    {y.normsSummary || y.uvtNote || 'Ley 2277/2022 · Estatuto Tributario'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-4 border-t border-[#E2E8F0] bg-white text-xs">
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-1">
            <p className="font-bold text-[#4C1D95]">Cédulas y Documentos DIAN</p>
            <p className="text-[#334155] leading-relaxed">
              <strong>Declaración de Renta Personas Naturales Residentes</strong> (Cédula General, Pensiones y Dividendos), <strong>Declaración de No Residentes</strong> y <strong>Recibo Oficial de Pago 490</strong> en bancos o PSE.
            </p>
          </div>
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-1">
            <p className="font-bold text-[#6D28D9]">Deducciones Ley 2277 y 2388/2025</p>
            <p className="text-[#334155] leading-relaxed">
              <strong>Art. 336-5</strong> (72 UVT por dependiente, máx. 4), <strong>Art. 387</strong> (10% hasta 32 UVT/mes, medicina prepagada 16 UVT/mes e intereses de vivienda 1.200 UVT/año), <strong>1% Factura Electrónica</strong> (240 UVT) y Decreto 0449/2026 (+5,81%).
            </p>
          </div>
          <div className="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF]/70 p-3.5 space-y-1">
            <p className="font-bold text-[#2E1065]">Régimen Sancionatorio E.T.</p>
            <p className="text-[#334155] leading-relaxed">
              <strong>Art. 639</strong> (Sanción mínima 10 UVT), <strong>Art. 641</strong> (Extemporaneidad voluntaria 5%/mes), <strong>Art. 642</strong> (Tras emplazamiento 10%/mes), <strong>Art. 643</strong> (Omisión por no declarar) y <strong>Art. 640</strong> (Reducción del 50% al 75%).
            </p>
          </div>
        </div>
      </div>

      {/* Tabla Oficial Tarifas Marginales Art. 241 Estatuto Tributario */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8F0] bg-white flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[#0F172A]">
              Tabla Oficial de Tarifas Marginales Art. 241 Estatuto Tributario (Personas Naturales Residentes)
            </h2>
            <p className="text-[11px] text-[#5E5A80]">
              Aplicada sobre la Renta Líquida Gravable en UVT para Cédula General y de Pensiones en Personas Naturales.
            </p>
          </div>
          <span className="rounded-lg bg-[#F4EEFF] px-2.5 py-1 text-[11px] font-bold text-[#5b21b6]">
            0% hasta 39% progresivo
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E8F0] text-[#5E5A80]">
              <tr>
                <th className="px-4 py-3">Rango en UVT (Desde — Hasta)</th>
                <th className="px-4 py-3">Tarifa Marginal</th>
                <th className="px-4 py-3">Fórmula del Impuesto en UVT</th>
                <th className="px-4 py-3">Equivalencia aprox. UVT {yearCfg ? formatCOP(yearCfg.uvtValue) : '$49.799'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {[
                { range: '0 a 1.090 UVT', rate: '0%', formula: '0 UVT', maxUvt: 1090 },
                { range: '> 1.090 a 1.700 UVT', rate: '19%', formula: '(Base UVT - 1.090) × 19%', maxUvt: 1700 },
                { range: '> 1.700 a 4.100 UVT', rate: '28%', formula: '(Base UVT - 1.700) × 28% + 116 UVT', maxUvt: 4100 },
                { range: '> 4.100 a 8.670 UVT', rate: '33%', formula: '(Base UVT - 4.100) × 33% + 788 UVT', maxUvt: 8670 },
                { range: '> 8.670 a 18.970 UVT', rate: '35%', formula: '(Base UVT - 8.670) × 35% + 2.296 UVT', maxUvt: 18970 },
                { range: '> 18.970 a 31.000 UVT', rate: '37%', formula: '(Base UVT - 18.970) × 37% + 5.901 UVT', maxUvt: 31000 },
                { range: 'Más de 31.000 UVT', rate: '39%', formula: '(Base UVT - 31.000) × 39% + 10.352 UVT', maxUvt: 31000 },
              ].map((row) => (
                <tr key={row.range} className="bg-white">
                  <td className="px-4 py-2.5 font-tabular font-bold text-[#0F172A]">{row.range}</td>
                  <td className="px-4 py-2.5 font-tabular font-extrabold text-[#4F1D96]">{row.rate}</td>
                  <td className="px-4 py-2.5 font-tabular text-[#475569]">{row.formula}</td>
                  <td className="px-4 py-2.5 font-tabular font-semibold text-[#4C1D95]">
                    Hasta {formatCOP(row.maxUvt * (yearCfg?.uvtValue || 49799))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 6 Módulos Estructurados Contadia · Personas Naturales Colombia */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#0F172A]">
              Programa Estructurado en 6 Módulos Tributarios (Personas Naturales)
            </h2>
            <p className="text-xs text-[#64748B]">
              Ruta práctica basada en Estatuto Tributario Colombiano, Ley 2277/2022, Ley 2388/2025 y Decreto 0449/2026.
            </p>
          </div>
          <span className="rounded-lg bg-[#F5F3FF] border border-[#DDD6FE] px-3 py-1 text-[11px] font-bold text-[#4C1D95]">
            6 Módulos Oficiales
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {CONTADIA_MODULES.map((mod) => (
            <article
              key={mod.moduleNumber}
              className="tc-crystal-card rounded-2xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-tabular rounded-lg bg-[#4C1D95] px-2.5 py-1 text-[11px] font-bold text-white">
                    {mod.moduleNumber}
                  </span>
                  <span className="text-[11px] font-semibold text-[#6D28D9]">
                    {mod.legalRefs}
                  </span>
                </div>
                <h3 className="text-sm sm:text-base font-bold text-[#0F172A]">
                  {mod.title}
                </h3>
                <p className="text-xs text-[#64748B] leading-relaxed">
                  {mod.summary}
                </p>
                <ul className="space-y-1.5 border-t border-[#E2E8F0] pt-3">
                  {mod.keyHighlights.map((hl, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 text-[11px] text-[#334155] leading-relaxed"
                    >
                      <Check className="h-3.5 w-3.5 text-[#6D28D9] shrink-0 mt-0.5" />
                      <span>{hl}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-2 border-t border-[#E2E8F0] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onAskDidu ? onAskDidu(mod.diduPrompt) : onOpenAssistant()
                  }
                  className="tc-btn-3d-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-[#4C1D95] min-h-[40px]"
                >
                  <Bot className="h-3.5 w-3.5" />
                  <span>Consultar este módulo con DIDU</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      </div>

      {/* Buscador de Base de Conocimiento */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-base font-bold text-[#0F172A]">
            Biblioteca Normativa y Conceptos ({filteredEntries.length})
          </h2>
          <div className="relative w-full sm:w-80">
            <Search className="h-4 w-4 text-[#5E5A80] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar norma, artículo o beneficio..."
              className="w-full rounded-xl border border-[#E2E8F0] bg-white pl-9 pr-3 py-2 text-xs text-[#0F172A] focus:bg-white focus:border-[#5b21b6] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCat(cat)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                selectedCat === cat
                  ? 'border-[#5b21b6] bg-[#5b21b6] text-white'
                  : 'border-[#E2E8F0] bg-white text-[#5E5A80] hover:text-[#0F172A]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredEntries.map((entry) => (
            <article
              key={entry.id}
              className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-2.5"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-block rounded-md bg-[#F5F3FF] border border-[#DDD6FE] px-2 py-0.5 text-[10px] font-bold text-[#4C1D95]">
                  {entry.category}
                </span>
                <span className="text-[11px] font-semibold text-[#6D28D9]">
                  {entry.legalReference}
                </span>
              </div>
              <h3 className="text-sm font-bold text-[#0F172A]">
                {entry.title}
              </h3>
              <p className="text-xs text-[#5E5A80] leading-relaxed">
                {entry.summary}
              </p>
              {entry.imageUrl && (
                <img
                  src={entry.imageUrl}
                  alt={entry.title}
                  referrerPolicy="no-referrer"
                  className="w-full rounded-xl border border-[#E2E8F0] max-h-48 object-cover"
                />
              )}
              {entry.videoUrl && (
                <video
                  src={entry.videoUrl}
                  controls
                  className="w-full rounded-xl border border-[#E2E8F0] max-h-48"
                />
              )}
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   QUIÉNES SOMOS (IDENTIDAD INDEPENDIENTE TRIBUTCALEND — LAYOUT PROTAGONISTA)
   ============================================================================ */

interface AboutUsPageProps {
  appConfig?: AppGlobalConfig;
  onOpenContact: () => void;
  onUpgrade: () => void;
}

export function AboutUsPage({
  appConfig,
  onOpenContact,
  onUpgrade,
}: AboutUsPageProps) {
  const founderName =
    appConfig?.advisorLeadName || 'Aldair Didu Mercado Navarro';
  const city = appConfig?.officeCity || 'Cartagena de Indias, Colombia';
  const portraitSrc = appConfig?.founderPhotoUrl?.trim() || founderPortraitImg;

  return (
    <div className="space-y-6">
      {/* Bloque Superior Protagonista (2 Columnas sobre Fondo Blanco Puro #FFFFFF) */}
      <section className="tc-crystal-card rounded-3xl p-6 sm:p-8 lg:p-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Columna Izquierda: Retrato Editorial + Datos del Fundador */}
          <div className="lg:col-span-5 flex flex-col items-center lg:items-start text-center lg:text-left space-y-4">
            <div className="relative w-full max-w-[300px] aspect-[3/4] rounded-3xl overflow-hidden border-2 border-[#DDD6FE] bg-white shadow-[0_20px_45px_-24px_rgba(76,29,149,0.35)]">
              <img
                src={portraitSrc}
                alt={founderName}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover object-top"
              />
              <div className="absolute inset-x-3 bottom-3 rounded-2xl bg-white/95 backdrop-blur-xs border border-[#DDD6FE] px-4 py-3 text-left shadow-sm">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#4C1D95]">
                  Fundador &amp; CEO · TRIBUTCALEND
                </p>
                <p className="mt-0.5 text-sm font-extrabold text-[#0F172A]">
                  {founderName}
                </p>
                <p className="text-[11px] font-semibold text-[#6D28D9]">
                  Contador Público con más de 6 años de experiencia
                </p>
                <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-[#64748B]">
                  <MapPin className="h-3 w-3 text-[#6D28D9]" />
                  <span>{city}</span>
                </p>
              </div>
            </div>
          </div>

          {/* Columna Derecha: Trayectoria Profesional y Liderazgo Tributario */}
          <div className="lg:col-span-7 space-y-5">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#F5F3FF] border border-[#DDD6FE] px-3 py-1 text-xs font-bold text-[#4C1D95]">
              <Award className="h-3.5 w-3.5 text-[#6D28D9]" />
              <span>Liderazgo y Trayectoria Profesional · 100% Independiente</span>
            </span>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] leading-tight tc-heading-balance">
              Tecnología tributaria de precisión diseñada para Personas Naturales en Colombia
            </h1>

            <p className="text-sm text-[#334155] leading-relaxed">
              {appConfig?.founderBio ||
                'Aldair Didu Mercado Navarro es Contador Público con más de 6 años de experiencia en tributación de Personas Naturales no obligadas a llevar contabilidad en Colombia. Ha acompañado a empleados, profesionales independientes, rentistas de capital y colombianos residentes en el exterior en la estructuración legal de su Declaración de Renta.'}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-1.5">
                <p className="text-xs font-bold text-[#4C1D95]">
                  Experiencia Normativa
                </p>
                <p className="text-xs text-[#334155] leading-relaxed">
                  Dominio práctico de la Ley 2277 de 2022, Ley 2388 de 2025 (dependientes e ICETEX), Decreto 0449 de 2026 y criterios de residencia fiscal (Art. 10 E.T.).
                </p>
              </div>

              <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF]/60 p-4 space-y-1.5">
                <p className="text-xs font-bold text-[#2E1065]">
                  Planeación y Acompañamiento TRIBUTCALEND
                </p>
                <p className="text-xs text-[#334155] leading-relaxed">
                  Optimización del sistema cedular, uso inteligente de AFC/FVP, 1% en Factura Electrónica y elaboración completa de declaraciones directamente desde TRIBUTCALEND.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onOpenContact}
                className="tc-btn-3d inline-flex items-center gap-2 rounded-xl px-5 py-3 text-xs font-bold text-white min-h-[44px]"
              >
                <MessageCircle className="h-4 w-4" />
                <span>Agendar Cita o Elaboración Renta</span>
              </button>
              <button
                type="button"
                onClick={onUpgrade}
                className="tc-btn-3d-secondary inline-flex items-center gap-2 rounded-xl px-5 py-3 text-xs font-bold text-[#2E1065] min-h-[44px]"
              >
                <Crown className="h-4 w-4 text-[#4C1D95]" />
                <span>Planes desde $5.000/mes</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Bloque Inferior Corporativo: Historia, Misión, Visión, Metodología y Privacidad */}
      <section className="tc-crystal-card rounded-3xl p-6 sm:p-8 space-y-5">
        <div className="max-w-3xl space-y-2">
          <p className="text-xs font-bold text-[#4C1D95]">
            Historia de TRIBUTCALEND
          </p>
          <h2 className="text-xl font-bold text-[#0F172A]">
            Una plataforma autónoma creada para que nunca vuelvas a llegar tarde ante la DIAN
          </h2>
          <p className="text-xs sm:text-sm text-[#64748B] leading-relaxed">
            TRIBUTCALEND opera como una solución independiente que transforma la complejidad del Estatuto Tributario en un tablero claro por Año Gravable: alertas 6 meses antes del vencimiento según tus últimos dos dígitos del NIT, bóveda organizada por vigencias, 5 herramientas inteligentes especializadas y el asistente tributario DIDU disponible 24/7.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-5 space-y-2">
            <h3 className="text-sm font-bold text-[#4C1D95]">Nuestra Misión</h3>
            <p className="text-xs text-[#334155] leading-relaxed">
              Empoderar a cada trabajador dependiente, independiente, rentista de capital y residente fiscal para anticipar sus obligaciones DIAN y optimizar legalmente su declaración.
            </p>
          </div>

          <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF]/60 p-5 space-y-2">
            <h3 className="text-sm font-bold text-[#2E1065]">Nuestra Visión</h3>
            <p className="text-xs text-[#334155] leading-relaxed">
              Consolidar a TRIBUTCALEND como la plataforma de inteligencia tributaria de referencia en Colombia por su exactitud normativa y cercanía profesional.
            </p>
          </div>

          <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-5 space-y-2">
            <h3 className="text-sm font-bold text-[#0F172A]">Metodología Normativa</h3>
            <p className="text-xs text-[#334155] leading-relaxed">
              Cada diagnóstico y respuesta de DIDU cruza UVT oficial (2025 $49.799 · 2026 $52.374 · Proy. 2027 $55.673), calendario de días hábiles DIAN y topes cedulares vigentes.
            </p>
          </div>

          <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-5 space-y-2">
            <h3 className="text-sm font-bold text-[#0F172A]">Seguridad Ley 1581/2012</h3>
            <p className="text-xs text-[#334155] leading-relaxed">
              Cumplimiento estricto de protección de datos personales en Colombia. Tu información fiscal y documentos permanecen aislados y cifrados bajo tu cuenta.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

/* ============================================================================
   CONTACTA A UN CONTADOR CERTIFICADO (CALENDLY-STYLE + WHATSAPP + WOMPI)
   ============================================================================ */

interface ContactAccountantPageProps {
  userProfile: UserProfile;
  fiscalProfile: FiscalProfile;
  appConfig?: AppGlobalConfig;
  isPremium?: boolean;
  prefillTopic?: string;
}

const CONTACT_TOPICS = [
  'Elaboración de Declaración de Renta Persona Natural',
  'Asesoría tributaria personalizada',
  'Planeación fiscal y optimización legal',
  'Residencia fiscal o ingresos del exterior',
  'Respuesta a requerimientos DIAN',
];

const DEFAULT_APPOINTMENT_DAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const DEFAULT_APPOINTMENT_SLOTS = [
  '09:00 a.m.',
  '10:30 a.m.',
  '02:00 p.m.',
  '04:00 p.m.',
];

export function ContactAccountantPage({
  userProfile,
  fiscalProfile,
  appConfig,
  isPremium = false,
  prefillTopic = '',
}: ContactAccountantPageProps) {
  const [fullName, setFullName] = useState(
    fiscalProfile.fullName || userProfile.displayName
  );
  const [contactChannel, setContactChannel] = useState<
    'whatsapp' | 'email' | 'llamada'
  >('whatsapp');
  const [contactValue, setContactValue] = useState(
    fiscalProfile.whatsapp || fiscalProfile.phone || userProfile.email
  );
  const [topic, setTopic] = useState(CONTACT_TOPICS[0]);
  const [notes, setNotes] = useState(prefillTopic);
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [history, setHistory] = useState<ConsultationRecord[]>([]);

  const configuredDays =
    appConfig?.appointmentDays && appConfig.appointmentDays.length > 0
      ? appConfig.appointmentDays
      : DEFAULT_APPOINTMENT_DAYS;
  const configuredSlots =
    appConfig?.appointmentSlots && appConfig.appointmentSlots.length > 0
      ? appConfig.appointmentSlots
      : DEFAULT_APPOINTMENT_SLOTS;

  const singleApptFeeCop = appConfig?.singleAppointmentPriceCop || 75000;
  const rentaPrepFeeCop = appConfig?.rentaPrepPriceCop || 220000;

  const [serviceKind, setServiceKind] = useState<'appointment' | 'renta_prep'>(() => {
    const lower = (prefillTopic || '').toLowerCase();
    return lower.includes('220') || lower.includes('elaboración')
      ? 'renta_prep'
      : 'appointment';
  });

  const defaultApptDate = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().split('T')[0];
  }, []);
  const [apptDate, setApptDate] = useState(defaultApptDate);
  const [apptSlot, setApptSlot] = useState(configuredSlots[0]);
  const [apptModality, setApptModality] =
    useState<AppointmentModality>('virtual_meet');
  const [apptTopic, setApptTopic] = useState(CONTACT_TOPICS[0]);
  const [apptContactChannel, setApptContactChannel] = useState<
    'whatsapp' | 'email' | 'llamada'
  >('whatsapp');
  const [apptNotes, setApptNotes] = useState(prefillTopic);
  const [apptWhatsapp, setApptWhatsapp] = useState(
    fiscalProfile.whatsapp || fiscalProfile.phone || ''
  );
  const [apptSubmitting, setApptSubmitting] = useState(false);
  const [apptError, setApptError] = useState<string | null>(null);
  const [confirmedAppointment, setConfirmedAppointment] =
    useState<AccountantAppointmentRecord | null>(null);
  const [appointments, setAppointments] = useState<
    AccountantAppointmentRecord[]
  >([]);
  const [apptWompiTxId, setApptWompiTxId] = useState('');
  const [verifyingApptPay, setVerifyingApptPay] = useState<string | null>(null);
  const [apptPayFeedback, setApptPayFeedback] = useState<string | null>(null);
  const [apptPayError, setApptPayError] = useState<string | null>(null);

  useEffect(() => {
    const trimmed = prefillTopic.trim();
    if (!trimmed) return;
    setApptNotes(trimmed);
    setNotes(trimmed);
    const lower = trimmed.toLowerCase();
    if (lower.includes('220') || lower.includes('elaboración')) {
      setServiceKind('renta_prep');
      setApptTopic('Elaboración de Declaración de Renta Persona Natural');
      setTopic('Elaboración de Declaración de Renta Persona Natural');
    } else if (lower.includes('extempor') || lower.includes('sanci') || lower.includes('venc')) {
      setApptTopic('Respuesta a requerimientos DIAN');
      setTopic('Respuesta a requerimientos DIAN');
    } else if (lower.includes('residencia') || lower.includes('exterior')) {
      setApptTopic('Residencia fiscal o ingresos del exterior');
      setTopic('Residencia fiscal o ingresos del exterior');
    } else if (lower.includes('planea') || lower.includes('deducc')) {
      setApptTopic('Planeación fiscal y optimización legal');
      setTopic('Planeación fiscal y optimización legal');
    }
  }, [prefillTopic]);

  useEffect(() => {
    if (!auth.currentUser) {
      setHistory([]);
      setAppointments([]);
      return;
    }
    void listUserConsultations(userProfile.uid)
      .then((list) => setHistory(list))
      .catch(() => setHistory([]));
    void listUserAppointments(userProfile.uid)
      .then((list) => setAppointments(list))
      .catch(() => setAppointments([]));
  }, [userProfile.uid]);

  const [paymentMode, setPaymentMode] = useState<'pay_now_wompi' | 'pay_after_appointment'>('pay_after_appointment');
  const effectiveBookingFee =
    serviceKind === 'renta_prep' ? rentaPrepFeeCop : singleApptFeeCop;

  const prefilledWhatsappMsg = encodeURIComponent(
    `Hola TRIBUTCALEND, soy ${fiscalProfile.fullName || userProfile.displayName} (Documento terminado en ${fiscalProfile.lastNitDigits}, Persona Natural, Régimen Ordinario). Solicito orientación tributaria con un Contador Público.`
  );

  const rawOfficialWa = (appConfig?.whatsappNumber || '573004267449').replace(
    /[^0-9]/g,
    ''
  );
  const officialWhatsapp =
    rawOfficialWa.length === 10 && rawOfficialWa.startsWith('3')
      ? `57${rawOfficialWa}`
      : rawOfficialWa || '573004267449';
  const officialEmail = appConfig?.supportEmail || 'didu0428@gmail.com';
  const officialFirm =
    appConfig?.firmName || 'TRIBUTCALEND · Asesoría Tributaria Certificada';
  const officialAdvisor =
    appConfig?.advisorLeadName || 'Aldair Didu Mercado Navarro';
  const officialCity = appConfig?.officeCity || 'Cartagena de Indias, Colombia';
  const officialAddress =
    appConfig?.companyAddress || 'Cartagena de Indias, Bolívar, Colombia';
  const officialCountry = appConfig?.companyCountry || 'Colombia (Atención Nacional y Exterior)';
  const officialPhones = appConfig?.companyPhones || '+57 300 426 7449';
  const officialHours =
    appConfig?.businessHours ||
    'Lun - Vie: 8:00 a.m. - 6:00 p.m. · Sáb: 9:00 a.m. - 1:00 p.m.';

  const [pqrsType, setPqrsType] = useState<'Petición' | 'Queja' | 'Reclamo' | 'Sugerencia' | 'Soporte'>('Petición');
  const [pqrsName, setPqrsName] = useState(
    (fiscalProfile.fullName || userProfile.displayName || '').replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s]/g, '')
  );
  const [pqrsDoc, setPqrsDoc] = useState(
    (fiscalProfile.documentNumber || '').replace(/[^0-9]/g, '')
  );
  const [pqrsEmail, setPqrsEmail] = useState(
    fiscalProfile.email || userProfile.email || ''
  );
  const [pqrsWhatsapp, setPqrsWhatsapp] = useState(
    (fiscalProfile.whatsapp || fiscalProfile.phone || '').replace(/[^0-9+]/g, '')
  );
  const [pqrsSubject, setPqrsSubject] = useState('');
  const [pqrsMessage, setPqrsMessage] = useState('');
  const [pqrsChannel, setPqrsChannel] = useState<'correo' | 'whatsapp' | 'ambos'>('ambos');
  const [pqrsSubmitting, setPqrsSubmitting] = useState(false);
  const [pqrsSuccessCode, setPqrsSuccessCode] = useState<string | null>(null);
  const [pqrsError, setPqrsError] = useState<string | null>(null);

  const handlePqrsSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setPqrsError(null);
    setPqrsSuccessCode(null);
    if (pqrsName.trim().length < 3) {
      setPqrsError('Ingresa tu nombre completo (solo letras).');
      return;
    }
    if (pqrsDoc.replace(/[^0-9]/g, '').length < 5) {
      setPqrsError('Ingresa tu número de documento (solo números).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(pqrsEmail.trim())) {
      setPqrsError('Ingresa un correo electrónico válido.');
      return;
    }
    if (pqrsSubject.trim().length < 4 || pqrsMessage.trim().length < 10) {
      setPqrsError('Describe el asunto y detalle de tu PQRSD (mínimo 10 caracteres).');
      return;
    }
    setPqrsSubmitting(true);
    try {
      const pqrsTypeMap: Record<
        'Petición' | 'Queja' | 'Reclamo' | 'Sugerencia' | 'Soporte',
        'peticion' | 'queja' | 'reclamo' | 'sugerencia' | 'soporte'
      > = {
        Petición: 'peticion',
        Queja: 'queja',
        Reclamo: 'reclamo',
        Sugerencia: 'sugerencia',
        Soporte: 'soporte',
      };
      const created = await submitPqrsTicketToFirestore({
        uid: userProfile.uid,
        pqrsType: pqrsTypeMap[pqrsType],
        fullName: pqrsName.trim(),
        documentNumber: pqrsDoc.replace(/[^0-9]/g, ''),
        email: pqrsEmail.trim(),
        whatsapp: pqrsWhatsapp.trim(),
        channel: pqrsChannel === 'correo' ? 'email' : 'whatsapp',
        subject: pqrsSubject.trim(),
        message: pqrsMessage.trim(),
      });
      setPqrsSuccessCode(created.radicado);
      setPqrsSubject('');
      setPqrsMessage('');
    } catch {
      setPqrsError('No pudimos radicar tu PQRSD en este momento. Intenta de nuevo o escríbenos por WhatsApp.');
    } finally {
      setPqrsSubmitting(false);
    }
  };

  const whatsappUrl = `https://wa.me/${officialWhatsapp}?text=${prefilledWhatsappMsg}`;

  const handleBookAppointment = async (e: FormEvent) => {
    e.preventDefault();
    setApptError(null);

    if (!apptDate || !apptSlot) {
      setApptError('Selecciona una fecha y horario válido para tu cita.');
      return;
    }

    setApptSubmitting(true);
    try {
      let created: AccountantAppointmentRecord;
      const defaultMeeting = (appConfig?.defaultMeetingUrl || '').trim();
      if (auth.currentUser) {
        const res = await createAccountantAppointment({
          ownerId: userProfile.uid,
          clientName: fullName.trim() || userProfile.displayName,
          clientEmail: userProfile.email,
          clientWhatsapp: apptWhatsapp.trim(),
          dateISO: apptDate,
          timeSlot: apptSlot,
          modality: apptModality,
          topic: apptTopic,
          notes: apptNotes.trim(),
          contactChannel: apptContactChannel,
          serviceKind,
          feeCop: effectiveBookingFee,
          paymentMode,
          meetingLink: defaultMeeting,
          adminWhatsappNumber: officialWhatsapp,
        });
        created = res.appointment;
        const refreshed = await listUserAppointments(userProfile.uid);
        setAppointments(refreshed);
      } else {
        const rand = Math.floor(100000 + Math.random() * 900000);
        created = {
          id: `local-appt-${Date.now()}`,
          ownerId: userProfile.uid,
          clientName: fullName.trim() || userProfile.displayName,
          clientEmail: userProfile.email,
          clientWhatsapp: apptWhatsapp.trim(),
          dateISO: apptDate,
          timeSlot: apptSlot,
          modality: apptModality,
          topic: apptTopic,
          notes: apptNotes.trim(),
          contactChannel: apptContactChannel,
          serviceKind,
          feeCop: effectiveBookingFee,
          paymentMode,
          paymentStatus: 'pendiente_pago',
          paymentVerified: false,
          attendanceStatus: 'pendiente',
          meetingLink: defaultMeeting,
          confirmationCode: `TC-${rand}`,
          status: paymentMode === 'pay_after_appointment' ? 'confirmada' : 'pendiente_pago',
        };
        setAppointments((prev) => [created, ...prev]);
      }

      if (
        created.clientEmail &&
        created.clientEmail.includes('@') &&
        appConfig?.autoConfirmEmailEnabled !== false
      ) {
        void fetch('/api/appointments/send-confirmation', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            clientName: created.clientName,
            clientEmail: created.clientEmail,
            dateISO: created.dateISO,
            timeSlot: created.timeSlot,
            modality: created.modality,
            topic: created.topic,
            confirmationCode: created.confirmationCode,
            feeCop: created.feeCop,
            paymentStatus: created.paymentStatus || 'pendiente_pago',
            meetingLink: created.meetingLink || defaultMeeting,
            assignedAccountantName: created.assignedAccountantName || officialAdvisor,
            googleAppsScriptUrl: appConfig?.googleAppsScriptUrl || '',
            senderEmail: appConfig?.gmailSenderAddress || appConfig?.senderEmail || '',
          }),
        }).catch(() => {});
      }

      setConfirmedAppointment(created);
      setApptNotes('');
    } catch (err) {
      setApptError(
        err instanceof Error
          ? err.message
          : 'No se pudo agendar el servicio en este momento. Intenta confirmar por WhatsApp.'
      );
    } finally {
      setApptSubmitting(false);
    }
  };

  const handleVerifyAppointmentPayment = async (
    targetAppt: AccountantAppointmentRecord
  ) => {
    const cleanTx = apptWompiTxId.trim();
    const expectedFee = targetAppt.feeCop || effectiveBookingFee;
    const expectedPurpose: 'appointment' | 'renta_prep' =
      targetAppt.serviceKind === 'renta_prep' ? 'renta_prep' : 'appointment';
    setApptPayError(null);
    setApptPayFeedback(null);
    if (cleanTx.length < 3) {
      setApptPayError(
        `Ingresa el ID de transacción o referencia Wompi (${formatCOP(expectedFee)} COP) para validar el pago.`
      );
      return;
    }

    setVerifyingApptPay(targetAppt.id);
    try {
      const verification = await verifyWompiTransactionApi({
        transactionId: cleanTx,
        expectedAmountCop: expectedFee,
      });

      if (auth.currentUser && !targetAppt.id.startsWith('local-appt-')) {
        await confirmAppointmentWompiPayment({
          appointmentId: targetAppt.id,
          userProfile,
          transactionId: verification.transactionId || cleanTx,
          reference: verification.reference || cleanTx,
          verifiedByWompiApi: verification.verified,
          purpose: expectedPurpose,
        });
        const refreshed = await listUserAppointments(userProfile.uid);
        setAppointments(refreshed);
        const updatedTarget = refreshed.find((a) => a.id === targetAppt.id);
        if (updatedTarget && confirmedAppointment?.id === targetAppt.id) {
          setConfirmedAppointment(updatedTarget);
        }
      } else {
        const patched: AccountantAppointmentRecord = {
          ...targetAppt,
          wompiTransactionId: verification.transactionId || cleanTx,
          wompiReference: verification.reference || cleanTx,
          paymentStatus: 'pagada',
          paymentVerified: true,
        };
        setAppointments((prev) =>
          prev.map((a) => (a.id === targetAppt.id ? patched : a))
        );
        if (confirmedAppointment?.id === targetAppt.id) {
          setConfirmedAppointment(patched);
        }
      }

      setApptWompiTxId('');
      setApptPayFeedback(
        verification.verified
          ? `Pago de ${formatCOP(expectedFee)} COP verificado automáticamente con Wompi (${verification.transactionId}).`
          : `Comprobante Wompi vinculado a tu solicitud para verificación en TRIBUTCALEND.`
      );
    } catch (err) {
      setApptPayError(
        err instanceof Error
          ? err.message
          : 'No pudimos verificar el pago Wompi de la cita.'
      );
    } finally {
      setVerifyingApptPay(null);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (fullName.trim().length < 2 || contactValue.trim().length < 5) {
      setErrorMsg('Ingresa tu nombre completo y un dato de contacto válido.');
      return;
    }

    setSubmitting(true);
    try {
      await submitConsultationRequest(userProfile.uid, {
        fullName,
        contactChannel,
        contactValue,
        topic,
        notes,
      });
      setSuccessMsg(
        '¡Solicitud registrada! Nuestro Contador Público Certificado se pondrá en contacto contigo muy pronto.'
      );
      setNotes('');
      const updated = await listUserConsultations(userProfile.uid);
      setHistory(updated);
    } catch {
      setErrorMsg(
        'No fue posible guardar la solicitud en este momento. También puedes escribirnos por WhatsApp o correo.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="tc-crystal-card rounded-3xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-[#4C1D95]">
            <Award className="h-4 w-4 text-[#6D28D9]" />
            <span>{officialFirm}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0F172A] tc-heading-balance">
            Agenda tu Cita Única con un Contador Público Certificado
          </h1>
          <p className="text-sm text-[#64748B] leading-relaxed">
            Acompañamiento directo liderado por{' '}
            <strong className="text-[#0F172A]">{officialAdvisor}</strong> y red de Contadores Certificados TRIBUTCALEND. Planeación tributaria y declaración de renta para personas naturales en Colombia.
          </p>
          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[#64748B]">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-[#4C1D95]" />
              {officialCity}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-[#6D28D9]" />
              {officialHours}
            </span>
          </div>
        </div>

        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="tc-btn-3d inline-flex items-center justify-center gap-2 px-6 py-3.5 text-xs font-bold text-white whitespace-nowrap shrink-0"
        >
          <MessageCircle className="h-4 w-4" />
          <span>Hablar con un Contador por WhatsApp</span>
        </a>
      </div>

      {/* Datos Corporativos Oficiales de TRIBUTCALEND */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="tc-crystal-card rounded-2xl p-5 hover:border-[#047857] transition-colors"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857]">
            <MessageCircle className="h-5 w-5" />
          </div>
          <h2 className="mt-3 text-sm font-bold text-[#0F172A]">
            WhatsApp Directo Permanente
          </h2>
          <p className="mt-1 font-tabular text-xs font-semibold text-[#047857]">
            {officialPhones}
          </p>
          <p className="mt-0.5 text-[11px] text-[#64748B]">
            Atención directa con Contador Público con más de 6 años de experiencia.
          </p>
        </a>

        <a
          href={`mailto:${officialEmail}?subject=Asesoría%20tributaria%20TRIBUTCALEND`}
          className="tc-crystal-card rounded-2xl p-5 hover:border-[#6D28D9] transition-colors"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F5F3FF] border border-[#DDD6FE] text-[#4C1D95]">
            <Mail className="h-5 w-5" />
          </div>
          <h2 className="mt-3 text-sm font-bold text-[#0F172A]">
            Correo Oficial TRIBUTCALEND
          </h2>
          <p className="mt-1 text-xs font-semibold text-[#4C1D95] break-all">
            {officialEmail}
          </p>
          <p className="mt-0.5 text-[11px] text-[#64748B]">
            Soporte, facturación electrónica y atención al contribuyente.
          </p>
        </a>

        <div className="tc-crystal-card rounded-2xl p-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F5F3FF] border border-[#DDD6FE] text-[#4C1D95]">
            <MapPin className="h-5 w-5" />
          </div>
          <h2 className="mt-3 text-sm font-bold text-[#0F172A]">
            Sede y Cobertura
          </h2>
          <p className="mt-1 text-xs font-semibold text-[#0F172A]">
            {officialAddress}
          </p>
          <p className="mt-0.5 text-[11px] text-[#64748B]">{officialCountry}</p>
        </div>

        <div className="tc-crystal-card rounded-2xl p-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F5F3FF] border border-[#DDD6FE] text-[#4C1D95]">
            <Phone className="h-5 w-5" />
          </div>
          <h2 className="mt-3 text-sm font-bold text-[#0F172A]">
            Horarios y Disponibilidad
          </h2>
          <p className="mt-1 text-xs font-semibold text-[#0F172A]">
            {officialHours}
          </p>
          <p className="mt-0.5 text-[11px] text-[#64748B]">
            Días activos: {configuredDays.join(' · ')}
          </p>
        </div>
      </div>

      {/* Agenda 1 a 1 Cita Única o Plan Elaboración Completa ($220.000 COP) */}
      <div className="tc-crystal-card rounded-3xl border-2 border-[#DDD6FE] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
          <div>
            <p className="text-xs font-bold text-[#4C1D95] flex items-center gap-1.5">
              <CalendarClock className="h-4 w-4 text-[#6D28D9]" />
              <span>
                {serviceKind === 'renta_prep'
                  ? 'Atención directa TRIBUTCALEND · Entrega en 24h + Factura Electrónica'
                  : 'Asesoría 1 a 1 con Contador Público con más de 6 años de experiencia'}
              </span>
            </p>
            <h2 className="mt-1 text-lg sm:text-xl font-bold text-[#0F172A]">
              {serviceKind === 'renta_prep'
                ? `Solicitar Elaboración Completa Declaración de Renta — ${formatCOP(rentaPrepFeeCop)} COP`
                : `Agendar Cita Única con Contador — ${formatCOP(singleApptFeeCop)} COP`}
            </h2>
            <p className="mt-1 text-xs text-[#64748B]">
              {serviceKind === 'renta_prep'
                ? 'Incluye revisión de Exógena, borrador previo para tu aprobación, soporte por WhatsApp/correo, presentación de tu Declaración de Renta en 24h tras soportes completos y Factura Electrónica.'
                : 'Sesión personalizada virtual por Google Meet en toda Colombia o presencial en Cartagena. Puedes pagar ahora vía Wompi o agendar y pagar después de ser atendido.'}
            </p>
          </div>

          <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF]/60 px-4 py-2.5 text-right shrink-0">
            <p className="text-[10px] font-bold uppercase text-[#4C1D95]">
              {serviceKind === 'renta_prep' ? 'Valor Elaboración' : 'Valor Cita Única'}
            </p>
            <p className="font-tabular text-lg font-extrabold text-[#0F172A]">
              {formatCOP(effectiveBookingFee)} COP
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setServiceKind('appointment')}
            className={`rounded-2xl border p-4 text-left transition-all ${
              serviceKind === 'appointment'
                ? 'border-2 border-[#4C1D95] bg-[#F5F3FF]/60 shadow-xs'
                : 'border-[#E2E8F0] bg-white hover:border-[#DDD6FE]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#4C1D95]">Cita Única 1 a 1</span>
              <span className="font-tabular text-xs font-extrabold text-[#0F172A]">
                {formatCOP(singleApptFeeCop)} COP
              </span>
            </div>
            <p className="mt-1 text-[11px] text-[#64748B]">
              Consultoría tributaria personalizada por Google Meet o presencial en Cartagena.
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setServiceKind('renta_prep');
              setApptTopic('Elaboración de Declaración de Renta Persona Natural');
            }}
            className={`rounded-2xl border p-4 text-left transition-all ${
              serviceKind === 'renta_prep'
                ? 'border-2 border-[#6D28D9] bg-[#F5F3FF]/60 shadow-xs'
                : 'border-[#E2E8F0] bg-white hover:border-[#DDD6FE]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#2E1065]">
                Elaboración Completa Renta (TRIBUTCALEND)
              </span>
              <span className="font-tabular text-xs font-extrabold text-[#0F172A]">
                {formatCOP(rentaPrepFeeCop)} COP
              </span>
            </div>
            <p className="mt-1 text-[11px] text-[#64748B]">
              Entrega en 24h tras soportes completos, borrador previo para aprobación y Factura Electrónica.
            </p>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleBookAppointment}
            className="lg:col-span-7 space-y-4 bg-white rounded-2xl border border-[#E2E8F0] p-5"
          >
            {apptError && (
              <div className="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-4 py-3 text-xs font-semibold text-[#2E1065]">
                {apptError}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="font-semibold text-[#5E5A80] mr-1">
                Días disponibles:
              </span>
              {configuredDays.map((d) => (
                <span
                  key={d}
                  className="rounded-md bg-[#F4EEFF] px-2 py-0.5 font-bold text-[#5b21b6]"
                >
                  {d}
                </span>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                  Fecha deseada
                </label>
                <input
                  type="date"
                  value={apptDate}
                  min={new Date().toISOString().split('T')[0]}
                  onChange={(e) => setApptDate(e.target.value)}
                  required
                  className="font-tabular w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-sm text-[#0F172A]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                  Horario disponible
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {configuredSlots.map((slot) => (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => setApptSlot(slot)}
                      className={`min-h-[40px] rounded-xl border px-2.5 py-2 text-xs font-bold transition-colors ${
                        apptSlot === slot
                          ? 'border-[#5b21b6] bg-[#5b21b6] text-white'
                          : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:border-[#5b21b6]/35'
                      }`}
                    >
                      {slot}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setApptModality('virtual_meet')}
                className={`rounded-xl border p-3 text-left transition-all flex items-center gap-2.5 ${
                  apptModality === 'virtual_meet'
                    ? 'border-[#4C1D95] bg-[#F5F3FF] text-[#2E1065]'
                    : 'border-[#E2E8F0] bg-white text-[#64748B]'
                }`}
              >
                <Video className="h-4 w-4 text-[#4C1D95] shrink-0" />
                <div>
                  <p className="text-xs font-bold text-[#0F172A]">
                    Virtual (Google Meet)
                  </p>
                  <p className="text-[10px] text-[#64748B]">
                    Disponible en toda Colombia
                  </p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setApptModality('presencial_cartagena')}
                className={`rounded-xl border p-3 text-left transition-all flex items-center gap-2.5 ${
                  apptModality === 'presencial_cartagena'
                    ? 'border-[#6D28D9] bg-[#F5F3FF] text-[#2E1065]'
                    : 'border-[#E2E8F0] bg-white text-[#64748B]'
                }`}
              >
                <MapPin className="h-4 w-4 text-[#6D28D9] shrink-0" />
                <div>
                  <p className="text-xs font-bold text-[#0F172A]">
                    Presencial Cartagena
                  </p>
                  <p className="text-[10px] text-[#64748B]">
                    Atención con Contador Certificado
                  </p>
                </div>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="sm:col-span-1">
                <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                  Canal preferido
                </label>
                <select
                  value={apptContactChannel}
                  onChange={(e) =>
                    setApptContactChannel(
                      e.target.value as 'whatsapp' | 'email' | 'llamada'
                    )
                  }
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F172A]"
                >
                  <option value="whatsapp">WhatsApp</option>
                  <option value="email">Correo</option>
                  <option value="llamada">Llamada</option>
                </select>
              </div>
              <div className="sm:col-span-1">
                <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                  Tema principal
                </label>
                <select
                  value={apptTopic}
                  onChange={(e) => setApptTopic(e.target.value)}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F172A]"
                >
                  {CONTACT_TOPICS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-1">
                <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                  WhatsApp o teléfono
                </label>
                <input
                  type="text"
                  value={apptWhatsapp}
                  onChange={(e) => setApptWhatsapp(e.target.value)}
                  placeholder="Ej: 3001234567"
                  className="font-tabular w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Resumen de tu consulta (opcional)
              </label>
              <textarea
                rows={2}
                value={apptNotes}
                onChange={(e) => setApptNotes(e.target.value)}
                maxLength={500}
                placeholder="Ej: Tengo ingresos por salarios + arriendo, quiero revisar si me conviene AFC..."
                className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm text-[#0F172A] resize-none"
              />
            </div>

            <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2.5">
              <p className="text-xs font-bold text-[#0F172A]">
                Modalidad de pago ({serviceKind === 'renta_prep' ? 'Elaboración Completa' : 'Cita Única'}{' '}
                {formatCOP(effectiveBookingFee)} COP)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label
                  className={`flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer transition-colors ${
                    paymentMode === 'pay_now_wompi'
                      ? 'border-[#4C1D95] bg-white'
                      : 'border-[#E2E8F0] bg-white'
                  }`}
                >
                  <input
                    type="radio"
                    name="apptPaymentMode"
                    checked={paymentMode === 'pay_now_wompi'}
                    onChange={() => setPaymentMode('pay_now_wompi')}
                    className="mt-0.5 accent-[#4C1D95]"
                  />
                  <div>
                    <p className="text-xs font-bold text-[#0F172A]">
                      Coordinar facturación al confirmar cita
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      Honorarios de {formatCOP(effectiveBookingFee)} COP coordinados directamente con tu Contador Público.
                    </p>
                  </div>
                </label>

                <label
                  className={`flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer transition-colors ${
                    paymentMode === 'pay_after_appointment'
                      ? 'border-[#6D28D9] bg-white'
                      : 'border-[#E2E8F0] bg-white'
                  }`}
                >
                  <input
                    type="radio"
                    name="apptPaymentMode"
                    checked={paymentMode === 'pay_after_appointment'}
                    onChange={() => setPaymentMode('pay_after_appointment')}
                    className="mt-0.5 accent-[#6D28D9]"
                  />
                  <div>
                    <p className="text-xs font-bold text-[#0F172A]">
                      Agendar y pagar después de ser atendido
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      Reserva hoy y paga {formatCOP(effectiveBookingFee)} COP tras la revisión o aprobación.
                    </p>
                  </div>
                </label>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="submit"
                disabled={apptSubmitting}
                className="tc-btn-3d flex-1 inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-xs font-bold text-white disabled:opacity-60"
              >
                {apptSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CalendarClock className="h-4 w-4" />
                )}
                <span>
                  {apptSubmitting
                    ? 'Confirmando solicitud...'
                    : paymentMode === 'pay_after_appointment'
                      ? serviceKind === 'renta_prep'
                        ? 'Solicitar Elaboración (Pagar tras borrador)'
                        : 'Agendar Cita (Pagar después de ser atendida)'
                      : serviceKind === 'renta_prep'
                        ? `Confirmar Elaboración (${formatCOP(effectiveBookingFee)} COP)`
                        : `Confirmar y Agendar Cita (${formatCOP(effectiveBookingFee)} COP)`}
                </span>
              </button>
            </div>
          </form>

          {/* Confirmación de cita */}
          <div className="lg:col-span-5 space-y-4">
            {confirmedAppointment ? (
              <div className="tc-crystal-card rounded-2xl border-2 border-[#6D28D9] p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#4C1D95]">
                    <Bot className="h-4 w-4" />
                    <span>Confirmación TRIBUTCALEND</span>
                  </div>
                  <span className="font-tabular rounded-lg bg-[#2E1065] px-2.5 py-1 text-[11px] font-extrabold text-white">
                    {confirmedAppointment.confirmationCode}
                  </span>
                </div>

                <p className="text-xs text-[#0F172A] leading-relaxed">
                  ¡Listo, <strong>{confirmedAppointment.clientName}</strong>! Tu cita ha quedado agendada:
                </p>

                <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5 space-y-1.5 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-[#64748B]">Fecha y hora:</span>
                    <span className="font-tabular font-bold text-[#0F172A]">
                      {confirmedAppointment.dateISO} · {confirmedAppointment.timeSlot}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#64748B]">Modalidad:</span>
                    <span className="font-bold text-[#4C1D95]">
                      {confirmedAppointment.modality === 'virtual_meet'
                        ? 'Google Meet (Virtual)'
                        : 'Presencial Cartagena'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#64748B]">Tema:</span>
                    <span className="font-semibold text-[#0F172A] text-right">
                      {confirmedAppointment.topic}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#64748B]">Valor Cita Única:</span>
                    <span className="font-tabular font-bold text-[#0F172A]">
                      {formatCOP(confirmedAppointment.feeCop || singleApptFeeCop)} COP
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#64748B]">Estado de pago:</span>
                    <span
                      className={`font-bold ${
                        confirmedAppointment.paymentStatus === 'pagada' ||
                        confirmedAppointment.paymentVerified
                          ? 'text-[#2E1065]'
                          : 'text-[#6D28D9]'
                      }`}
                    >
                      {confirmedAppointment.paymentStatus === 'pagada' ||
                      confirmedAppointment.paymentVerified
                        ? `Pagada (${confirmedAppointment.wompiReference || confirmedAppointment.wompiTransactionId || 'Verificado'})`
                        : confirmedAppointment.paymentMode === 'pay_after_appointment'
                          ? 'Pendiente de pago (Al finalizar atención)'
                          : 'Pendiente de pago'}
                    </span>
                  </div>
                  {confirmedAppointment.meetingLink && (
                    <div className="pt-1.5 border-t border-[#E2E8F0] flex items-center justify-between gap-2">
                      <span className="text-[#64748B]">Enlace de reunión:</span>
                      <a
                        href={confirmedAppointment.meetingLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-bold text-[#4C1D95] hover:underline"
                      >
                        <span>Abrir Google Meet</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  )}
                </div>

                {!confirmedAppointment.paymentVerified &&
                  confirmedAppointment.paymentStatus !== 'pagada' && (
                    <div className="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF]/60 p-3 space-y-2">
                      <p className="text-[11px] font-bold text-[#2E1065]">
                        Validar pago Wompi ({formatCOP(singleApptFeeCop)} COP)
                      </p>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={apptWompiTxId}
                          onChange={(e) => setApptWompiTxId(e.target.value)}
                          placeholder="ID transacción / ref. Wompi"
                          className="flex-1 rounded-lg border border-[#DDD6FE] bg-white px-2.5 py-1.5 font-tabular text-xs text-[#0F172A]"
                        />
                        <button
                          type="button"
                          disabled={verifyingApptPay === confirmedAppointment.id}
                          onClick={() =>
                            void handleVerifyAppointmentPayment(
                              confirmedAppointment
                            )
                          }
                          className="tc-btn-3d rounded-lg px-3 py-1.5 text-[11px] font-bold text-white disabled:opacity-60 whitespace-nowrap"
                        >
                          {verifyingApptPay === confirmedAppointment.id
                            ? 'Validando...'
                            : 'Verificar'}
                        </button>
                      </div>
                    </div>
                  )}

                {apptPayFeedback && (
                  <div className="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-2 text-[11px] font-semibold text-[#2E1065]">
                    {apptPayFeedback}
                  </div>
                )}
                {apptPayError && (
                  <div className="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-2 text-[11px] font-semibold text-[#4C1D95]">
                    {apptPayError}
                  </div>
                )}

                <a
                  href={`https://wa.me/${officialWhatsapp}?text=${encodeURIComponent(
                    `Hola TRIBUTCALEND, reservé mi Cita Única con Contador.\nCódigo: ${confirmedAppointment.confirmationCode}\nNombre: ${confirmedAppointment.clientName}\nFecha: ${confirmedAppointment.dateISO} ${confirmedAppointment.timeSlot}\nModalidad: ${confirmedAppointment.modality === 'virtual_meet' ? 'Virtual Google Meet' : 'Presencial Cartagena'}\nValor: ${formatCOP(confirmedAppointment.feeCop || singleApptFeeCop)} COP`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="tc-btn-3d w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold text-white"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>Recibir enlace por WhatsApp</span>
                </a>
              </div>
            ) : (
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-5 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-[#4C1D95]">
                  <Bot className="h-4 w-4 text-[#6D28D9]" />
                  <span>Confirmación Automática de Citas</span>
                </div>
                <p className="text-xs text-[#64748B] leading-relaxed">
                  Al agendar tu cita generamos tu código único <strong>TC-XXXXXX</strong> y enviamos la confirmación automática a tu correo y WhatsApp con el enlace de atención.
                </p>
                {appointments.length > 0 && (
                  <div className="pt-2 border-t border-[#E2E8F0] space-y-2">
                    <p className="text-[11px] font-bold text-[#0F172A]">
                      Tus citas agendadas ({appointments.length})
                    </p>
                    <div className="space-y-2 max-h-60 overflow-y-auto">
                      {appointments.map((appt) => {
                        const isPaid =
                          appt.paymentStatus === 'pagada' || appt.paymentVerified;
                        return (
                          <div
                            key={appt.id}
                            className="rounded-xl bg-white border border-[#E2E8F0] p-2.5 text-[11px] space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-tabular font-bold text-[#4C1D95]">
                                {appt.confirmationCode}
                              </span>
                              {isPaid ? (
                                <span className="rounded-md bg-[#2E1065] px-2 py-0.5 text-[10px] font-bold text-white">
                                  {appt.status === 'reprogramada'
                                    ? 'Reprogramada · Pagada'
                                    : 'Pagada'}
                                </span>
                              ) : (
                                <span className="rounded-md bg-[#F5F3FF] border border-[#DDD6FE] px-2 py-0.5 text-[10px] font-bold text-[#4C1D95]">
                                  Pendiente de pago
                                </span>
                              )}
                            </div>
                            <p className="text-[#0F172A] font-semibold">
                              {appt.dateISO} · {appt.timeSlot} · {formatCOP(appt.feeCop || singleApptFeeCop)} COP
                            </p>
                            <p className="text-[#64748B] truncate">{appt.topic}</p>
                            {appt.meetingLink && (
                              <a
                                href={appt.meetingLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#4C1D95] hover:underline"
                              >
                                <Video className="h-3 w-3" />
                                <span>Enlace Meet/Reunión</span>
                              </a>
                            )}
                            {!isPaid && (
                              <div className="flex gap-1.5 pt-1">
                                <input
                                  type="text"
                                  value={apptWompiTxId}
                                  onChange={(e) => setApptWompiTxId(e.target.value)}
                                  placeholder="Ref / ID Wompi"
                                  className="flex-1 rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 font-tabular text-[11px] text-[#0F172A]"
                                />
                                <button
                                  type="button"
                                  disabled={verifyingApptPay === appt.id}
                                  onClick={() =>
                                    void handleVerifyAppointmentPayment(appt)
                                  }
                                  className="rounded-lg bg-[#4C1D95] px-2.5 py-1 text-[10px] font-bold text-white hover:bg-[#2E1065] disabled:opacity-60"
                                >
                                  {verifyingApptPay === appt.id ? '...' : 'Validar'}
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSubmit}
          className="tc-crystal-card lg:col-span-7 rounded-2xl p-6 space-y-4"
        >
          <h2 className="text-base font-bold text-[#0F172A]">
            Enviar mensaje o solicitar elaboración de declaración de renta
          </h2>

          {successMsg && (
            <div className="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-4 py-3 text-xs font-bold text-[#2E1065]">
              {successMsg}
            </div>
          )}
          {errorMsg && (
            <div className="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-4 py-3 text-xs font-semibold text-[#4C1D95]">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Nombre completo
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                maxLength={120}
                className="w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2 text-sm text-[#0F172A]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Servicio requerido
              </label>
              <select
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm text-[#0F172A]"
              >
                {CONTACT_TOPICS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Canal de respuesta
              </label>
              <select
                value={contactChannel}
                onChange={(e) =>
                  setContactChannel(
                    e.target.value as 'whatsapp' | 'email' | 'llamada'
                  )
                }
                className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm text-[#0F172A]"
              >
                <option value="whatsapp">WhatsApp</option>
                <option value="email">Correo electrónico</option>
                <option value="llamada">Llamada telefónica</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Número o correo de contacto
              </label>
              <input
                type="text"
                value={contactValue}
                onChange={(e) => setContactValue(e.target.value)}
                required
                maxLength={150}
                className="w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2 text-sm text-[#0F172A]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">
              Detalles de tu caso
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={1000}
              placeholder="Indícanos tu actividad económica, si eres asalariado/independiente o la fecha deseada..."
              className="w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2 text-sm text-[#0F172A] resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="tc-btn-3d inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold text-white disabled:opacity-60"
          >
            <Send className="h-4 w-4" />
            <span>
              {submitting ? 'Enviando...' : 'Enviar solicitud al Contador'}
            </span>
          </button>
        </form>

        <div className="tc-crystal-card lg:col-span-5 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
            <ShieldCheck className="h-4 w-4 text-[#4C1D95]" />
            <span>Tus solicitudes registradas ({history.length})</span>
          </div>

          {history.length === 0 ? (
            <p className="text-xs text-[#64748B] leading-relaxed">
              Aún no has enviado solicitudes desde tu cuenta. Cuando agendes una asesoría o elaboración de declaración, aparecerá aquí con su estado.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-64 overflow-y-auto">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#0F172A]">
                      {item.topic}
                    </span>
                    <span
                      className={`text-[11px] font-semibold ${
                        item.status === 'reviewed'
                          ? 'text-[#2E1065]'
                          : 'text-[#6D28D9]'
                      }`}
                    >
                      {item.status === 'reviewed' ? 'Atendida' : 'Pendiente'}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#64748B]">
                    Canal: {item.contactChannel} · {item.contactValue}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Radicador Oficial PQRSD integrado en Contáctanos */}
      <section className="tc-crystal-card rounded-3xl border border-[#DDD6FE] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#4C1D95]">
              Canal Oficial de Atención al Usuario · PQRSD
            </p>
            <h2 className="mt-1 text-lg font-bold text-[#0F172A]">
              Radicar Petición, Queja, Reclamo, Sugerencia o Soporte
            </h2>
            <p className="text-xs text-[#64748B]">
              Generamos número de radicado inmediato (PQRS-YYYY-XXXX) con seguimiento directo en administración.
            </p>
          </div>
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="tc-btn-3d-secondary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-[#047857]"
          >
            <MessageCircle className="h-4 w-4 text-[#047857]" />
            <span>Soporte Inmediato WhatsApp</span>
          </a>
        </div>

        {pqrsSuccessCode && (
          <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3 text-xs font-bold text-[#065F46]">
            ¡PQRSD radicada exitosamente! Tu número de radicado oficial es{' '}
            <span className="font-tabular underline">{pqrsSuccessCode}</span>. Nuestro equipo te responderá muy pronto.
          </div>
        )}
        {pqrsError && (
          <div className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-semibold text-[#991B1B]">
            {pqrsError}
          </div>
        )}

        <form onSubmit={handlePqrsSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Tipo de solicitud
              </label>
              <select
                value={pqrsType}
                onChange={(e) =>
                  setPqrsType(
                    e.target.value as
                      | 'Petición'
                      | 'Queja'
                      | 'Reclamo'
                      | 'Sugerencia'
                      | 'Soporte'
                  )
                }
                className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F172A]"
              >
                <option value="Petición">Petición</option>
                <option value="Queja">Queja</option>
                <option value="Reclamo">Reclamo</option>
                <option value="Sugerencia">Sugerencia</option>
                <option value="Soporte">Soporte Técnico</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Nombre completo (solo letras)
              </label>
              <input
                type="text"
                required
                value={pqrsName}
                onChange={(e) =>
                  setPqrsName(
                    e.target.value.replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s]/g, '')
                  )
                }
                className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs text-[#0F172A]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Número de documento
              </label>
              <input
                type="text"
                inputMode="numeric"
                required
                value={pqrsDoc}
                onChange={(e) =>
                  setPqrsDoc(e.target.value.replace(/[^0-9]/g, ''))
                }
                className="font-tabular w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs text-[#0F172A]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Medio de respuesta
              </label>
              <select
                value={pqrsChannel}
                onChange={(e) =>
                  setPqrsChannel(
                    e.target.value as 'correo' | 'whatsapp' | 'ambos'
                  )
                }
                className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F172A]"
              >
                <option value="ambos">Correo y WhatsApp</option>
                <option value="correo">Correo electrónico</option>
                <option value="whatsapp">WhatsApp</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Correo electrónico
              </label>
              <input
                type="email"
                required
                value={pqrsEmail}
                onChange={(e) => setPqrsEmail(e.target.value)}
                className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs text-[#0F172A]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                WhatsApp (con indicativo)
              </label>
              <input
                type="tel"
                value={pqrsWhatsapp}
                onChange={(e) =>
                  setPqrsWhatsapp(e.target.value.replace(/[^0-9+]/g, ''))
                }
                placeholder="+573001234567"
                className="font-tabular w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs text-[#0F172A]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Asunto
              </label>
              <input
                type="text"
                required
                maxLength={140}
                value={pqrsSubject}
                onChange={(e) => setPqrsSubject(e.target.value)}
                placeholder="Resumen breve de tu solicitud"
                className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs text-[#0F172A]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">
              Descripción detallada
            </label>
            <textarea
              rows={3}
              required
              maxLength={1500}
              value={pqrsMessage}
              onChange={(e) => setPqrsMessage(e.target.value)}
              placeholder="Cuéntanos con detalle tu petición, queja, reclamo o sugerencia..."
              className="w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2 text-xs text-[#0F172A] resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={pqrsSubmitting}
            className="tc-btn-3d inline-flex items-center gap-2 px-6 py-2.5 text-xs font-bold text-white disabled:opacity-60"
          >
            <Send className="h-3.5 w-3.5" />
            <span>{pqrsSubmitting ? 'Radicando...' : 'Radicar PQRSD Oficial'}</span>
          </button>
        </form>
      </section>
    </div>
  );
}
