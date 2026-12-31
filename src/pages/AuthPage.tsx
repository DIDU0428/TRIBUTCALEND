import { Capacitor } from '@capacitor/core';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Award,
  BarChart3,
  BellRing,
  Bot,
  Calculator,
  CalendarDays,
  Check,
  CheckCircle2,
  Crown,
  Eye,
  EyeOff,
  FileCheck2,
  FileText,
  HeartHandshake,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  Mail,
  Newspaper,
  PhoneCall,
  PlayCircle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  auth,
  createAppleProvider,
  createMicrosoftProvider,
  DEFAULT_APP_GLOBAL_CONFIG,
  ensureUserProfile,
  facebookProvider,
  googleProvider,
} from '../config/firebase';
import { DEMO_NEWS } from '../data/demoData';
import {
  DEFAULT_GLOBAL_TAX_YEARS,
  formatCOP,
  getActiveTopesSummary,
  getAutoFiscalYears,
  getFormattedSanctionForYear,
  resolveMasterTaxParameters,
} from '../utils/taxEngine';
import { getNewsLockMap } from '../utils/newsPaywall';
import { Logo } from '../components/Logo';
import { DataPolicyModal } from '../components/DataPolicyModal';
import { AdminAccessModal } from '../components/AdminAccessModal';
import { NewsModal } from '../components/NewsModal';
import { LiquidSphereClock } from '../components/LiquidSphereClock';
import { CustomFloatingChatbot } from '../components/CustomFloatingChatbot';
import { PwaInstallButton } from '../components/PwaInstallButton';
import flagshipHeroCrystal from '../assets/images/flagship_hero_crystal_1797183979836.jpg';
import type {
  AppGlobalConfig,
  GlobalTaxYearConfig,
  NewsArticle,
  SiteBuilderSectionId,
  TaxCalendarTable,
} from '../types';

const REMEMBERED_EMAIL_KEY = 'tributcalend_remembered_email';

interface AuthPageProps {
  onAuthenticated: () => void;
  onAdminAccessAuthenticated?: (token: string, email: string) => void;
  wompiReturnSuccess?: boolean;
  maintenanceMode?: boolean;
  maintenanceMessage?: string;
  allowNewRegistrations?: boolean;
  appConfig?: AppGlobalConfig;
  newsArticles?: NewsArticle[];
  globalTaxYears?: GlobalTaxYearConfig[];
  taxCalendars?: TaxCalendarTable[];
  registeredUsersCount?: number;
}

function mapFirebaseAuthError(error: unknown, providerLabel?: string): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Correo o contraseña incorrectos. Verifica tus datos e intenta de nuevo.';
    case 'auth/email-already-in-use':
      return 'Este correo ya está registrado. Intenta iniciar sesión.';
    case 'auth/weak-password':
      return 'La contraseña debe tener al menos 6 caracteres.';
    case 'auth/invalid-email':
    case 'auth/missing-email':
      return 'Ingresa un correo electrónico válido.';
    case 'auth/popup-closed-by-user':
      return 'Se cerró la ventana de acceso antes de completar el ingreso.';
    case 'auth/popup-blocked':
      return 'Tu navegador bloqueó la ventana emergente. Permite popups para continuar.';
    case 'auth/account-exists-with-different-credential':
      return 'Ya existe una cuenta registrada con ese correo usando otro método de acceso (ej. Google o Correo/Contraseña).';
    case 'auth/operation-not-allowed':
      return providerLabel
        ? `El acceso con ${providerLabel} aún debe activarse en Firebase Authentication (Proveedores de acceso). Puedes ingresar mientras tanto con Google o tu correo.`
        : 'El proveedor Correo/Contraseña aún no está habilitado en Authentication.';
    case 'auth/too-many-requests':
      return 'Demasiados intentos seguidos. Espera un momento antes de intentar nuevamente.';
    default:
      return error instanceof Error
        ? error.message
        : 'No fue posible iniciar sesión. Intenta nuevamente.';
  }
}

function resolvePromoEmbedUrl(rawUrl: string): {
  kind: 'iframe' | 'video' | 'none';
  src: string;
} {
  const clean = (rawUrl || '').trim();
  if (!clean) return { kind: 'none', src: '' };
  try {
    const u = new URL(clean);
    if (u.hostname.includes('youtube.com')) {
      const vid = u.searchParams.get('v');
      if (vid) return { kind: 'iframe', src: `https://www.youtube.com/embed/${vid}` };
      if (u.pathname.startsWith('/embed/')) return { kind: 'iframe', src: clean };
    }
    if (u.hostname === 'youtu.be') {
      const vid = u.pathname.replace(/^\//, '');
      if (vid) return { kind: 'iframe', src: `https://www.youtube.com/embed/${vid}` };
    }
    if (u.hostname.includes('vimeo.com')) {
      const vid = u.pathname.replace(/^\//, '').split('/')[0];
      if (vid) return { kind: 'iframe', src: `https://player.vimeo.com/video/${vid}` };
    }
    if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(u.pathname)) {
      return { kind: 'video', src: clean };
    }
  } catch {
    return { kind: 'none', src: '' };
  }
  return { kind: 'none', src: '' };
}

type ShowcaseTabId = 'trial_7d' | 'alerts_180' | 'didu_ia' | 'checklist_pdf';

export function AuthPage({
  onAuthenticated,
  onAdminAccessAuthenticated,
  wompiReturnSuccess = false,
  maintenanceMode = false,
  maintenanceMessage = '',
  allowNewRegistrations = true,
  appConfig = DEFAULT_APP_GLOBAL_CONFIG,
  newsArticles = DEMO_NEWS,
  globalTaxYears = DEFAULT_GLOBAL_TAX_YEARS,
  taxCalendars = [],
  registeredUsersCount = 0,
}: AuthPageProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState(() => {
    try {
      return localStorage.getItem(REMEMBERED_EMAIL_KEY) || '';
    } catch {
      return '';
    }
  });
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSending, setResetSending] = useState(false);
  const [resetStatus, setResetStatus] = useState<{
    ok: boolean;
    msg: string;
  } | null>(null);
  const [submittingMethod, setSubmittingMethod] = useState<
    'google' | 'apple' | 'microsoft' | 'facebook' | 'email' | null
  >(null);
  const authLockRef = useRef(false);
  const authCardRef = useRef<HTMLDivElement>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [policyOpen, setPolicyOpen] = useState(false);
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [selectedPublicArticle, setSelectedPublicArticle] =
    useState<NewsArticle | null>(null);
  const [serverPolicy, setServerPolicy] = useState<{
    maintenanceMode?: boolean;
    maintenanceMessage?: string;
    allowNewRegistrations?: boolean;
  } | null>(null);
  const [liveSocialAuth, setLiveSocialAuth] = useState<{
    googleEnabled?: boolean;
    appleEnabled?: boolean;
    microsoftEnabled?: boolean;
    microsoftTenantId?: string;
    facebookEnabled?: boolean;
  } | null>(null);

  const [showcaseTab, setShowcaseTab] = useState<ShowcaseTabId>('trial_7d');
  const [previewAutoDebit, setPreviewAutoDebit] = useState(true);
  const [kpiTick, setKpiTick] = useState(0);
  const [seasonClockNow, setSeasonClockNow] = useState<number>(() => Date.now());

  useEffect(() => {
    const start = Date.now();
    const timer = window.setInterval(() => {
      const progress = Math.min(1, (Date.now() - start) / 900);
      setKpiTick(progress);
      if (progress >= 1) window.clearInterval(timer);
    }, 30);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const tick = window.setInterval(() => setSeasonClockNow(Date.now()), 15_000);
    return () => window.clearInterval(tick);
  }, []);

  useEffect(() => {
    fetch('/api/public/social-auth-config')
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          d: {
            googleEnabled?: boolean;
            appleEnabled?: boolean;
            microsoftEnabled?: boolean;
            microsoftTenantId?: string;
            facebookEnabled?: boolean;
          } | null
        ) => {
          if (d) setLiveSocialAuth(d);
        }
      )
      .catch(() => {});
  }, []);

  const enabledGoogle =
    liveSocialAuth?.googleEnabled ?? appConfig.socialAuthConfig?.googleEnabled ?? true;
  const enabledApple = false; // Oculto hasta activar Apple Developer para iOS
  const enabledMicrosoft =
    liveSocialAuth?.microsoftEnabled ?? appConfig.socialAuthConfig?.microsoftEnabled ?? true;
  const enabledFacebook =
    liveSocialAuth?.facebookEnabled ?? appConfig.socialAuthConfig?.facebookEnabled ?? true;
  const resolvedMsTenant =
    liveSocialAuth?.microsoftTenantId || appConfig.socialAuthConfig?.microsoftTenantId || 'common';
  const hasAnySocialProvider =
    enabledGoogle || enabledApple || enabledMicrosoft || enabledFacebook;

  // Contador Oficial de Temporada de Declaraciones DIAN (100% dinámico + reinicio automático anual)
  const declarationSeason = useMemo(() => {
    const nowDate = new Date(seasonClockNow);
    const currentYear = nowDate.getFullYear();

    const parseIsoLocal = (iso?: string): Date | null => {
      if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso.trim())) return null;
      const [y, m, d] = iso.trim().split('-').map(Number);
      const dt = new Date(y, m - 1, d, 0, 0, 0, 0);
      return Number.isNaN(dt.getTime()) ? null : dt;
    };

    const customStart = parseIsoLocal(appConfig.declarationSeasonStartISO);
    const customEnd = parseIsoLocal(appConfig.declarationSeasonEndISO);

    let startDt = customStart || new Date(currentYear, 7, 12, 0, 0, 0, 0); // 12 de agosto
    let endDt = customEnd || new Date(currentYear, 9, 24, 23, 59, 59, 999); // 24 de octubre

    if (endDt.getTime() < startDt.getTime()) {
      endDt = new Date(startDt.getFullYear(), 9, 24, 23, 59, 59, 999);
    }

    // Reinicio automático al año siguiente al finalizar el último vencimiento del año
    if (seasonClockNow > endDt.getTime()) {
      const nextYear = nowDate.getFullYear() + (nowDate.getMonth() >= endDt.getMonth() ? 1 : 0);
      const rolledYear = Math.max(startDt.getFullYear() + 1, nextYear);
      startDt = new Date(rolledYear, startDt.getMonth(), startDt.getDate(), 0, 0, 0, 0);
      endDt = new Date(rolledYear, endDt.getMonth(), endDt.getDate(), 23, 59, 59, 999);
    }

    const isActiveWindow =
      seasonClockNow >= startDt.getTime() && seasonClockNow <= endDt.getTime();
    const targetMs = isActiveWindow ? endDt.getTime() : startDt.getTime();
    const diffMs = Math.max(0, targetMs - seasonClockNow);

    const days = Math.floor(diffMs / (24 * 60 * 60 * 1000));
    const hours = Math.floor((diffMs % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));
    const minutes = Math.floor((diffMs % (60 * 60 * 1000)) / (60 * 1000));

    const fmtEs = (d: Date) =>
      d.toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });

    return {
      isActiveWindow,
      seasonYear: startDt.getFullYear(),
      taxableYearLabel: startDt.getFullYear() - 1,
      days,
      hours,
      minutes,
      startFormatted: fmtEs(startDt),
      endFormatted: fmtEs(endDt),
    };
  }, [seasonClockNow, appConfig.declarationSeasonStartISO, appConfig.declarationSeasonEndISO]);

  useEffect(() => {
    void fetch('/api/admin-auth/status')
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            policy?: {
              maintenanceMode?: boolean;
              maintenanceMessage?: string;
              allowNewRegistrations?: boolean;
            };
          } | null
        ) => {
          if (data?.policy) {
            setServerPolicy(data.policy);
          }
        }
      )
      .catch(() => {});
  }, []);

  const effectiveMaintenanceMode =
    maintenanceMode || Boolean(serverPolicy?.maintenanceMode);
  const effectiveMaintenanceMessage =
    maintenanceMessage || serverPolicy?.maintenanceMessage || '';
  const effectiveAllowRegistrations =
    allowNewRegistrations &&
    (serverPolicy?.allowNewRegistrations !== undefined
      ? serverPolicy.allowNewRegistrations
      : true);

  const isAuthBusy = submittingMethod !== null;

  const monthlyPrice = appConfig.monthlyPriceCop || 5000;
  const annualPrice = appConfig.annualPriceCop || 50000;
  const rentaPrepPrice = appConfig.rentaPrepPriceCop || 220000;
  const appointmentPrice = appConfig.singleAppointmentPriceCop || 75000;

  const autoFiscal = useMemo(() => getAutoFiscalYears(), []);
  const masterTax = useMemo(
    () => resolveMasterTaxParameters(appConfig, globalTaxYears, taxCalendars),
    [appConfig, globalTaxYears, taxCalendars]
  );

  const effectiveActiveCalYear = masterTax.filingCalendarYear;

  const activeTopes = useMemo(
    () =>
      getActiveTopesSummary(
        globalTaxYears,
        taxCalendars,
        effectiveActiveCalYear
      ),
    [globalTaxYears, taxCalendars, effectiveActiveCalYear]
  );

  // Dual UVT y topes sincronizados dinámicamente desde la Configuración Anual Maestra del Administrador
  const uvtCurrYear = masterTax.filingCalendarYear;
  const uvtPrevYear = masterTax.taxableYear;
  const uvtPrevValue = masterTax.uvtTaxableValue;
  const uvtCurrValue = masterTax.uvtFilingValue;
  const sanctionCurr = {
    ...getFormattedSanctionForYear(uvtCurrYear, uvtCurrValue),
    exact: masterTax.minSanctionExactCop,
    rounded: masterTax.minSanctionCop,
  };
  void autoFiscal;
  const totalPublicUsers = Math.max(
    0,
    (registeredUsersCount || 0) + (appConfig.publicUserCounterBase || 0)
  );
  const sb = appConfig.siteBuilder;
  const defaultSectionOrder: SiteBuilderSectionId[] = [
    'proposito',
    'topes',
    'experiencia',
    'planes',
    'video',
    'noticias',
  ];
  const sectionOrder =
    sb?.layoutOrder && sb.layoutOrder.length > 0
      ? sb.layoutOrder
      : defaultSectionOrder;
  const hiddenSections = new Set<SiteBuilderSectionId>(
    sb?.hiddenSections || []
  );

  const visiblePublicNews = newsArticles
    .filter((n) => n.isPublished !== false)
    .slice(0, 4);
  const publicNewsLockMap = getNewsLockMap(visiblePublicNews, false);
  const promoMedia = resolvePromoEmbedUrl(appConfig.promoVideoUrl || '');

  const scrollToAuthRegister = () => {
    setMode('register');
    setErrorMsg(null);
    authCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (authLockRef.current || isAuthBusy) return;
    setErrorMsg(null);

    if (mode === 'register' && !effectiveAllowRegistrations) {
      setErrorMsg(
        'El registro de cuentas nuevas está pausado temporalmente por el Administrador.'
      );
      return;
    }

    if (!email.trim() || !password) {
      setErrorMsg('Completa tu correo electrónico o usuario y contraseña.');
      return;
    }

    const cleanInputUser = email.trim().toLowerCase();
    if (
      mode === 'login' &&
      cleanInputUser === 'administrador' &&
      password === 'Contador.2027'
    ) {
      authLockRef.current = true;
      setSubmittingMethod('email');
      try {
        const res = await fetch('/api/admin-auth/direct-login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: email.trim(),
            password,
          }),
        });
        const data = (await res.json()) as {
          token?: string;
          email?: string;
          error?: string;
        };
        if (!res.ok || !data.token || !data.email) {
          throw new Error(
            data.error || 'No se pudo iniciar la sesión administrativa.'
          );
        }
        onAdminAccessAuthenticated?.(data.token, data.email);
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'No fue posible validar las credenciales administrativas.'
        );
      } finally {
        authLockRef.current = false;
        setSubmittingMethod(null);
      }
      return;
    }

    if (mode === 'register' && fullName.trim().length < 2) {
      setErrorMsg('Ingresa tu nombre completo (mínimo 2 caracteres).');
      return;
    }

    authLockRef.current = true;
    setSubmittingMethod('email');
    try {
      const {
        browserLocalPersistence,
        browserSessionPersistence,
        createUserWithEmailAndPassword,
        setPersistence,
        signInWithEmailAndPassword,
        updateProfile,
      } = await import('firebase/auth');

      await setPersistence(
        auth,
        rememberMe ? browserLocalPersistence : browserSessionPersistence
      );

      try {
        if (rememberMe) {
          localStorage.setItem(REMEMBERED_EMAIL_KEY, email.trim());
        } else {
          localStorage.removeItem(REMEMBERED_EMAIL_KEY);
        }
      } catch {
        // Ignorar si localStorage no está disponible
      }

      if (mode === 'register') {
        const credential = await createUserWithEmailAndPassword(
          auth,
          email.trim(),
          password
        );
        await updateProfile(credential.user, {
          displayName: fullName.trim().slice(0, 120),
        });
        await ensureUserProfile(credential.user, fullName.trim());
      } else {
        const credential = await signInWithEmailAndPassword(
          auth,
          email.trim(),
          password
        );
        await ensureUserProfile(credential.user);
      }
      onAuthenticated();
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      authLockRef.current = false;
      setSubmittingMethod(null);
    }
  };

  const handlePasswordReset = async () => {
    const targetEmail = (resetEmail || email).trim();
    if (!targetEmail || !targetEmail.includes('@')) {
      setResetStatus({
        ok: false,
        msg: 'Ingresa tu correo electrónico registrado para enviarte el enlace de recuperación.',
      });
      return;
    }
    setResetSending(true);
    setResetStatus(null);
    try {
      const { sendPasswordResetEmail } = await import('firebase/auth');
      await sendPasswordResetEmail(auth, targetEmail).catch(() => {});
      await fetch('/api/public/password-recovery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: targetEmail }),
      }).catch(() => {});
      setResetStatus({
        ok: true,
        msg: `Enviamos las instrucciones de recuperación segura a ${targetEmail}. Revisa tu bandeja principal.`,
      });
    } catch (err) {
      setResetStatus({
        ok: false,
        msg: mapFirebaseAuthError(err),
      });
    } finally {
      setResetSending(false);
    }
  };

  const handleOAuthProviderLogin = async (
    providerKind: 'google' | 'apple' | 'microsoft' | 'facebook'
  ) => {
    if (authLockRef.current || isAuthBusy) return;
    setErrorMsg(null);
    authLockRef.current = true;
    setSubmittingMethod(providerKind);
    try {
      const {
        browserLocalPersistence,
        browserSessionPersistence,
        setPersistence,
        signInWithPopup,
      } = await import('firebase/auth');
      await setPersistence(
        auth,
        rememberMe ? browserLocalPersistence : browserSessionPersistence
      );
      const provider =
        providerKind === 'google'
          ? googleProvider
          : providerKind === 'apple'
            ? createAppleProvider()
            : providerKind === 'microsoft'
              ? createMicrosoftProvider(resolvedMsTenant)
              : facebookProvider;
      if (Capacitor.isNativePlatform()) {
        if (providerKind === 'google') {
          const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
          const { GoogleAuthProvider, signInWithCredential } = await import('firebase/auth');
          const nativeRes = await FirebaseAuthentication.signInWithGoogle();
          const idToken = nativeRes.credential?.idToken;
          if (!idToken) {
            throw new Error('Google no devolvió un token válido. Intenta nuevamente.');
          }
          const googleCred = GoogleAuthProvider.credential(idToken);
          const credential = await signInWithCredential(auth, googleCred);
          await ensureUserProfile(credential.user);
          onAuthenticated();
          return;
        }
        throw new Error('En la app Android usa Continuar con Google o tu correo electrónico y contraseña.');
      }
      const credential = await signInWithPopup(auth, provider);
      await ensureUserProfile(credential.user);
      onAuthenticated();
    } catch (err) {
      const label =
        providerKind === 'google'
          ? 'Google'
          : providerKind === 'apple'
            ? 'Apple ID'
            : providerKind === 'microsoft'
              ? 'Microsoft / Hotmail'
              : 'Facebook';
      setErrorMsg(mapFirebaseAuthError(err, label));
    } finally {
      authLockRef.current = false;
      setSubmittingMethod(null);
    }
  };

  const uvtHistoryList = masterTax.uvtHistory3Years;

  const cms = appConfig.cmsTexts || {};

  const topesChartData = useMemo(() => {
    const palette = ['#6D28D9', '#10B981', '#0EA5E9', '#F59E0B', '#EC4899'];
    return masterTax.thresholdsList.map((t, idx) => ({
      name: `${t.shortLabel} (${t.uvtCount.toLocaleString('es-CO')} UVT)`,
      vigenciaActual: Number((t.copCurrent / 1_000_000).toFixed(1)),
      anioAnterior: Number((t.copPrevCompare / 1_000_000).toFixed(1)),
      color: palette[idx % palette.length],
    }));
  }, [masterTax.thresholdsList]);

  const deductionPieData = useMemo(() => {
    const palette = ['#6D28D9', '#10B981', '#0EA5E9', '#F59E0B', '#EC4899'];
    return masterTax.thresholdsList.map((t, idx) => ({
      name: `${t.shortLabel} (${t.uvtCount.toLocaleString('es-CO')} UVT)`,
      value: t.uvtCount,
      color: palette[idx % palette.length],
    }));
  }, [masterTax.thresholdsList]);

  const showcaseTabs: {
    id: ShowcaseTabId;
    label: string;
    badge: string;
    title: string;
    description: string;
    bullets: string[];
  }[] = [
    {
      id: 'trial_7d',
      label: 'Prueba Gratis 7 Días',
      badge: 'Activación Automática',
      title: 'Regístrate, completa tu perfil y disfruta 7 días Premium sin tarjeta',
      description:
        'Al registrarte y completar tu correo, WhatsApp (+57) y Cédula o NIT se activa automáticamente tu período de prueba de 7 días con alertas y herramientas completas.',
      bullets: [
        'Cálculo automático de tu fecha límite exacta según tus últimos 2 dígitos de cédula o NIT',
        'Alertas automáticas activas desde el día de tu registro por Correo y WhatsApp',
        'Acceso total a las 5 herramientas inteligentes y DIDU IA',
      ],
    },
    {
      id: 'alerts_180',
      label: 'Alertas Inteligentes',
      badge: 'Todo el Año',
      title: 'Alertas automáticas desde el registro para usuarios Premium y Prueba',
      description:
        'Tus alertas inician desde que te registras con escala progresiva: 180, 150 y 120 días (1/mes), 90 días (3/mes), 60 días (4/mes), 30 días (6/mes) y 4 alertas el día del vencimiento.',
      bullets: [
        'Exclusivo para Personas Naturales en Colombia · Activación y pausa bajo tu control',
        'Si se pasa la fecha límite, las alertas cambian a modo extemporaneidad automáticamente',
        'Al confirmar tu declaración presentada se silencian, y puedes reactivarlas si hubo error',
      ],
    },
    {
      id: 'didu_ia',
      label: 'DIDU IA Dual',
      badge: 'Asistente Tributario',
      title: 'Asistente cercano en Modo Rápido y Modo Experto para Personas Naturales',
      description:
        'Consulta dudas sobre topes, deducciones del Art. 387 ET, aportes AFC/FVP o factura electrónica con respuestas claras, paso a paso y actualizadas con la normativa vigente.',
      bullets: [
        'Modo Rápido para respuestas concisas y accionables al instante',
        'Modo Experto Tributario con análisis normativo y plan de optimización',
        'Acompañamiento opcional 1 a 1 con Contador Público con más de 6 años de experiencia',
      ],
    },
    {
      id: 'checklist_pdf',
      label: 'Checklist PDF',
      badge: 'Perfiles + Bóveda',
      title: 'Checklist inteligente por perfil tributario e imprimible en PDF',
      description:
        'Selecciona tus perfiles (Asalariado, Independiente, Comerciante, Exterior, Inversionista, etc.) para generar tu guía de documentos con errores frecuentes a evitar y sello oficial TRIBUTCALEND.',
      bullets: [
        'Instrucciones detalladas por certificado y advertencias de errores comunes por perfil',
        'Formato de impresión limpio con sello oficial TRIBUTCALEND y datos del contribuyente',
        'Bóveda anual Mis Declaraciones con carga múltiple de archivos y control de cumplimiento',
      ],
    },
  ];

  const activeShowcase =
    showcaseTabs.find((t) => t.id === showcaseTab) || showcaseTabs[0];

  const renderSection = (sectionId: SiteBuilderSectionId) => {
    if (hiddenSections.has(sectionId)) return null;

    switch (sectionId) {
      case 'proposito':
        return (
          <section
            key="proposito"
            className="tc-glass-card rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch"
          >
            <div className="tc-fade-up lg:col-span-6 p-7 sm:p-10 flex flex-col justify-center space-y-4 bg-gradient-to-br from-white via-[#F8FAFC] to-[#F5F3FF]/60">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#4C1D95]">
                <HeartHandshake className="h-4 w-4 text-[#6D28D9] tc-icon-3d" />
                <span>Nuestra Historia y Propósito</span>
              </div>
              <h2 className="tc-heading-balance text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
                {sb?.whyBornTitle ||
                  appConfig.whyBornTitle ||
                  '¿Por qué nació TRIBUTCALEND?'}
              </h2>
              <p className="text-sm text-[#334155] leading-relaxed whitespace-pre-line">
                {sb?.whyBornBody ||
                  appConfig.whyBornBody ||
                  'Nació como un calendario tributario autónomo para que ningún trabajador independiente, asalariado, pensionado o emprendedor Persona Natural en Colombia vuelva a pagar sanciones por olvido o desorden documental. Integramos alertas automáticas desde el registro durante todo el año y respaldo de Contador Público con más de 6 años de experiencia.'}
              </p>
              <div className="pt-2 flex flex-wrap gap-4 text-xs font-semibold text-[#4C1D95]">
                <span>Calendario Tributario {uvtCurrYear}</span>
                <span aria-hidden="true">·</span>
                <span>Cobertura Nacional Colombia</span>
                <span aria-hidden="true">·</span>
                <span>100% Independiente</span>
              </div>
            </div>
            <div className="lg:col-span-6 relative min-h-[260px] bg-[#F5F3FF]">
              <img
                src={appConfig.whyBornMediaUrl || flagshipHeroCrystal}
                alt="Arquitectura financiera y calendario tributario TRIBUTCALEND"
                className="w-full h-full object-cover"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
              <div
                className="absolute inset-0 bg-gradient-to-t from-[#2E1065]/40 via-transparent to-transparent pointer-events-none"
                aria-hidden="true"
              />
            </div>
          </section>
        );
      case 'topes':
        return (
          <section
            key="topes"
            id="topes-vigentes"
            className="tc-glass-card w-full rounded-3xl p-6 sm:p-8 lg:p-10 space-y-8"
          >
            {/* 3 Pilares 3D de Ancho Completo */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {[
                {
                  badge: 'Pilar 01 · Cero Sanciones',
                  title: 'Alertas a prueba de olvidos',
                  body: 'Recibe recordatorios preventivos por WhatsApp y correo electrónico durante todo el año y crea tus propias alertas personalizadas para nunca pagar la sanción mínima DIAN.',
                  accent: 'from-[#6D28D9] to-[#4C1D95]',
                },
                {
                  badge: 'Pilar 02 · Ahorro Legal',
                  title: 'Planificación tributaria todo el año',
                  body: 'No esperes al último día. Organiza tus soportes deducibles, verifica tus topes en UVT y controla tus declaraciones históricas con indicadores claros de cumplimiento.',
                  accent: 'from-[#10B981] to-[#047857]',
                },
                {
                  badge: 'Pilar 03 · Inteligencia Fiscal',
                  title: 'Asistente IA Tributario 24/7',
                  body: 'Conversa con DIDU IA para resolver dudas concretas sobre tu renta de Persona Natural con base legal en el Estatuto Tributario y escalamiento directo a Contador Público.',
                  accent: 'from-[#D97706] to-[#B45309]',
                },
              ].map((pillar) => (
                <div
                  key={pillar.title}
                  className="tc-glass-card rounded-3xl p-6 border border-[#DDD6FE] hover:border-[#6D28D9] flex flex-col justify-between space-y-3"
                >
                  <span
                    className={`inline-flex self-start rounded-full bg-gradient-to-r ${pillar.accent} px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white shadow-sm`}
                  >
                    {pillar.badge}
                  </span>
                  <h3 className="tc-display-sans text-lg font-extrabold text-[#0F172A]">
                    {pillar.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#334155] leading-relaxed">
                    {pillar.body}
                  </p>
                </div>
              ))}
            </div>

            {/* Tabla Oficial UVT Últimos 3 Años + Sanción Mínima */}
            <div className="rounded-3xl border border-[#DDD6FE] bg-gradient-to-br from-[#F5F3FF]/70 via-white to-[#ECFDF5]/40 p-5 sm:p-6 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#4C1D95]">
                    <Calculator className="h-4 w-4 text-[#6D28D9]" />
                    <span>
                      Histórico Oficial UVT · Últimos 3 Años y Sanción Mínima ({masterTax.minSanctionUvt} UVT)
                    </span>
                  </div>
                  <h2 className="tc-display-sans text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
                    {cms.topes_title ||
                      sb?.topesTitle ||
                      `Topes Oficiales Declaración de Renta (AG ${uvtPrevYear} vs AG ${uvtPrevYear - 1})`}
                  </h2>
                  <p className="text-xs sm:text-sm text-[#334155] leading-relaxed">
                    {cms.topes_subtitle ||
                      sb?.topesSubtitle ||
                      `Recuerda la regla de oro en Colombia: los topes de obligación (${masterTax.thresholds.ingresos.uvtCount.toLocaleString('es-CO')} y ${masterTax.thresholds.patrimonio.uvtCount.toLocaleString('es-CO')} UVT) se calculan con la UVT del Año Gravable (${uvtPrevYear}: ${formatCOP(uvtPrevValue)}), mientras la sanción mínima (${masterTax.minSanctionUvt} UVT = ${formatCOP(masterTax.minSanctionCop)}) se liquida con la UVT del Año Calendario en que presentas (${uvtCurrYear}: ${formatCOP(uvtCurrValue)}).`}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {uvtHistoryList.map((row, idx) => {
                  const isCurrent = idx === uvtHistoryList.length - 1;
                  return (
                    <div
                      key={row.year}
                      className={`rounded-2xl p-4 border transition-all ${
                        isCurrent
                          ? 'tc-elven-gold-border bg-white shadow-md'
                          : 'border-[#E2E8F0] bg-white/90'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold uppercase tracking-wider text-[#4C1D95]">
                          UVT {row.year}
                        </span>
                        {isCurrent ? (
                          <span className="tc-elven-gold-badge rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase">
                            Presentación {uvtCurrYear}
                          </span>
                        ) : row.isTaxableYear ? (
                          <span className="rounded-full bg-[#EDE9FE] text-[#4C1D95] px-2.5 py-0.5 text-[10px] font-extrabold uppercase">
                            Base Topes AG {uvtPrevYear}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1.5 font-tabular text-2xl font-extrabold text-[#2E1065]">
                        {formatCOP(row.uvtValue)}
                      </p>
                      <p className="mt-1 text-[11px] font-bold text-red-700 font-tabular">
                        Sanción mínima ({masterTax.minSanctionUvt} UVT): {formatCOP(row.minSanctionCop)} COP
                      </p>
                      <p className="mt-0.5 text-[10px] text-[#64748B]">
                        {row.label || `Resolución Oficial DIAN ${row.year}`}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 5 Tarjetas de Topes Oficiales con Paletas Pastel Armoniosas */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {[
                {
                  label: 'Patrimonio Bruto',
                  uvt: `${masterTax.thresholds.patrimonio.uvtCount.toLocaleString('es-CO')} UVT`,
                  cop: masterTax.thresholds.patrimonio.copCurrent,
                  prevCop: masterTax.thresholds.patrimonio.copPrevCompare,
                  hint: `A dic 31 de ${uvtPrevYear}`,
                  color: '#5B21B6',
                  cardBg: 'from-[#F5F3FF] via-[#EDE9FE]/80 to-white',
                  borderColor: '#C4B5FD',
                  iconBg: 'bg-[#EDE9FE] text-[#5B21B6]',
                },
                {
                  label: 'Ingresos Brutos',
                  uvt: `${masterTax.thresholds.ingresos.uvtCount.toLocaleString('es-CO')} UVT`,
                  cop: masterTax.thresholds.ingresos.copCurrent,
                  prevCop: masterTax.thresholds.ingresos.copPrevCompare,
                  hint: 'Salarios, honorarios y rentas',
                  color: '#6D28D9',
                  cardBg: 'from-[#FAF5FF] via-[#F3E8FF]/80 to-white',
                  borderColor: '#D8B4FE',
                  iconBg: 'bg-[#F3E8FF] text-[#6D28D9]',
                },
                {
                  label: 'Tarjetas de Crédito',
                  uvt: `${masterTax.thresholds.tarjeta.uvtCount.toLocaleString('es-CO')} UVT`,
                  cop: masterTax.thresholds.tarjeta.copCurrent,
                  prevCop: masterTax.thresholds.tarjeta.copPrevCompare,
                  hint: 'Consumos anuales con tarjeta',
                  color: '#0369A1',
                  cardBg: 'from-[#F0F9FF] via-[#E0F2FE]/80 to-white',
                  borderColor: '#BAE6FD',
                  iconBg: 'bg-[#E0F2FE] text-[#0369A1]',
                },
                {
                  label: 'Compras y Consumos',
                  uvt: `${masterTax.thresholds.compras.uvtCount.toLocaleString('es-CO')} UVT`,
                  cop: masterTax.thresholds.compras.copCurrent,
                  prevCop: masterTax.thresholds.compras.copPrevCompare,
                  hint: 'Facturación total a tu cédula',
                  color: '#B45309',
                  cardBg: 'from-[#FFFBEB] via-[#FEF3C7]/75 to-white',
                  borderColor: '#FDE68A',
                  iconBg: 'bg-[#FEF3C7] text-[#B45309]',
                },
                {
                  label: 'Consignaciones',
                  uvt: `${masterTax.thresholds.consignaciones.uvtCount.toLocaleString('es-CO')} UVT`,
                  cop: masterTax.thresholds.consignaciones.copCurrent,
                  prevCop: masterTax.thresholds.consignaciones.copPrevCompare,
                  hint: 'Bancos, billeteras y CDT',
                  color: '#BE185D',
                  cardBg: 'from-[#FFF1F2] via-[#FCE7F3]/75 to-white',
                  borderColor: '#FBCFE8',
                  iconBg: 'bg-[#FCE7F3] text-[#BE185D]',
                },
              ].map((tope) => (
                <div
                  key={tope.label}
                  className={`tc-card-float rounded-3xl p-5 space-y-2 border bg-gradient-to-br ${tope.cardBg} shadow-[0_14px_30px_-20px_rgba(46,16,101,0.28)] hover:-translate-y-1 transition-all`}
                  style={{ borderColor: tope.borderColor }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="rounded-full bg-white/90 px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide shadow-2xs"
                      style={{ color: tope.color }}
                    >
                      {tope.uvt}
                    </span>
                    <span className={`tc-icon-3d h-8 w-8 rounded-xl ${tope.iconBg}`}>
                      <CalendarDays className="h-4 w-4" />
                    </span>
                  </div>
                  <p className="text-xs font-extrabold text-[#0F172A] pt-0.5">{tope.label}</p>
                  <p className="font-tabular text-xl font-black text-[#2E1065] tracking-tight">
                    {formatCOP(tope.cop)}
                  </p>
                  <p className="font-tabular text-[10px] font-bold text-[#475569]">
                    AG {uvtPrevYear - 1}: {formatCOP(tope.prevCop)}
                  </p>
                  <p className="text-[11px] text-[#64748B] leading-snug">{tope.hint}</p>
                </div>
              ))}
            </div>

            {/* Gráficos Multicolor Full-Width: Barras Comparativas + Donut */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-4 border-t border-[#E2E8F0]">
              <div className="lg:col-span-7 rounded-2xl border border-[#E2E8F0] bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
                    <BarChart3 className="h-4 w-4 text-[#6D28D9]" />
                    <span>
                      Comparativa Multicolor de Topes (Millones COP · AG {uvtPrevYear} vs AG {uvtPrevYear - 1})
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-[10px] font-bold">
                    <span className="inline-flex items-center gap-1 text-[#6D28D9]">
                      <span className="h-2.5 w-2.5 rounded-sm bg-[#6D28D9]" />
                      AG {uvtPrevYear} (Actual)
                    </span>
                    <span className="inline-flex items-center gap-1 text-[#94A3B8]">
                      <span className="h-2.5 w-2.5 rounded-sm bg-[#CBD5E1]" />
                      AG {uvtPrevYear - 1} (Anterior)
                    </span>
                  </div>
                </div>
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={topesChartData} barGap={6}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#334155' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#334155' }} unit="M" />
                      <Tooltip formatter={(val) => [`$${Number(val ?? 0)}M COP`, '']} />
                      <Bar dataKey="anioAnterior" name={`AG ${uvtPrevYear - 1}`} fill="#CBD5E1" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="vigenciaActual" name={`AG ${uvtPrevYear}`} radius={[8, 8, 0, 0]}>
                        {topesChartData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="lg:col-span-5 rounded-2xl border border-[#E2E8F0] bg-white p-5 flex flex-col justify-between">
                <div>
                  <p className="text-xs font-bold text-[#0F172A] mb-1">
                    Distribución Visual de los 5 Topes Legales (UVT)
                  </p>
                  <p className="text-[11px] text-[#64748B] mb-2">
                    Con superar tan solo uno de estos 5 topes debes presentar Declaración de Renta Persona Natural.
                  </p>
                </div>
                <div className="h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={deductionPieData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={42}
                        outerRadius={74}
                        paddingAngle={4}
                      >
                        {deductionPieData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(val) => [`${Number(val ?? 0).toLocaleString('es-CO')} UVT`, '']} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-[10px] font-bold text-[#334155] justify-center pt-2">
                  {deductionPieData.map((d) => (
                    <span key={d.name} className="inline-flex items-center gap-1.5">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: d.color }}
                      />
                      {d.name}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </section>
        );
      case 'experiencia':
        return (
          <section
            key="experiencia"
            id="experiencia-flagship"
            className="tc-glass-card rounded-3xl p-6 sm:p-8 space-y-6"
          >
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-1.5 max-w-2xl">
                <p className="text-xs font-bold uppercase tracking-wider text-[#4C1D95]">
                  Arquitectura de Calendario Tributario Inteligente
                </p>
                <h2 className="tc-heading-balance text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
                  {sb?.showcaseTitle ||
                    'Explora todo lo que obtienes desde tu primer día de registro'}
                </h2>
              </div>
              <button
                type="button"
                onClick={scrollToAuthRegister}
                className="tc-btn-3d px-5 py-2.5 text-xs font-bold whitespace-nowrap self-start md:self-auto"
              >
                Crear cuenta gratis ahora
              </button>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              {showcaseTabs.map((tab) => {
                const active = tab.id === showcaseTab;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setShowcaseTab(tab.id)}
                    className={`rounded-2xl px-4 py-3 text-left transition-all border ${
                      active
                        ? 'bg-[#4C1D95] text-white border-[#4C1D95] shadow-md'
                        : 'bg-[#F8FAFC] text-[#0F172A] border-[#E2E8F0] hover:border-[#DDD6FE]'
                    }`}
                  >
                    <p
                      className={`text-[10px] font-bold uppercase tracking-wider ${
                        active ? 'text-[#DDD6FE]' : 'text-[#6D28D9]'
                      }`}
                    >
                      {tab.badge}
                    </p>
                    <p className="text-xs sm:text-sm font-extrabold mt-0.5">
                      {tab.label}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF]/45 p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-7 space-y-3">
                <h3 className="text-xl font-extrabold text-[#2E1065]">
                  {activeShowcase.title}
                </h3>
                <p className="text-sm text-[#334155] leading-relaxed">
                  {activeShowcase.description}
                </p>
                <ul className="space-y-2 pt-1">
                  {activeShowcase.bullets.map((b) => (
                    <li
                      key={b}
                      className="flex items-start gap-2.5 text-xs sm:text-sm text-[#0F172A] font-medium"
                    >
                      <CheckCircle2 className="h-4 w-4 text-[#6D28D9] shrink-0 mt-0.5" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="lg:col-span-5 rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-4 shadow-xs">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#4C1D95] text-white shrink-0 tc-icon-3d">
                    {showcaseTab === 'trial_7d' && <Sparkles className="h-5 w-5" />}
                    {showcaseTab === 'alerts_180' && <BellRing className="h-5 w-5" />}
                    {showcaseTab === 'didu_ia' && <Bot className="h-5 w-5" />}
                    {showcaseTab === 'checklist_pdf' && <FileText className="h-5 w-5" />}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-[#4C1D95]">
                      Vista Previa del Módulo
                    </p>
                    <p className="text-sm font-extrabold text-[#0F172A]">
                      {activeShowcase.label}
                    </p>
                  </div>
                </div>
                <div className="space-y-2 text-xs text-[#334155] bg-[#F8FAFC] rounded-xl p-3.5 border border-[#E2E8F0]">
                  {showcaseTab === 'trial_7d' && (
                    <>
                      <p className="font-bold text-[#0F172A]">Activación al registrarte:</p>
                      <p>1. Correo verificado · 2. WhatsApp (+57) · 3. Cédula o NIT.</p>
                      <p className="text-[#4C1D95] font-semibold">
                        Se activa automáticamente al completar tu perfil, sin cobro previo.
                      </p>
                    </>
                  )}
                  {showcaseTab === 'alerts_180' && (
                    <>
                      <p className="font-bold text-[#0F172A]">Escala automática Premium & Prueba:</p>
                      <p>180/150/120d (1/mes) · 90d (3/mes) · 60d (4/mes) · 30d (6/mes) · Día 0 (4 alertas).</p>
                      <p className="text-[#4C1D95] font-semibold">
                        Puedes pausarlas o reactivarlas en cualquier momento; cambian automáticamente si vence el plazo.
                      </p>
                    </>
                  )}
                  {showcaseTab === 'didu_ia' && (
                    <>
                      <p className="font-bold text-[#0F172A]">Modos de Consulta DIDU IA:</p>
                      <p>Modo Rápido (claridad inmediata) · Modo Experto Tributario (soporte técnico ET).</p>
                      <p className="text-[#4C1D95] font-semibold">
                        Entrenado continuamente con la normativa tributaria anual vigente.
                      </p>
                    </>
                  )}
                  {showcaseTab === 'checklist_pdf' && (
                    <>
                      <p className="font-bold text-[#0F172A]">Guía por Perfil Imprimible:</p>
                      <p>Instrucciones paso a paso y errores a evitar según tus perfiles, con sello oficial TRIBUTCALEND.</p>
                      <p className="text-[#4C1D95] font-semibold">
                        Compatible con descarga PDF desde cualquier dispositivo.
                      </p>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={scrollToAuthRegister}
                  className="tc-btn-3d-secondary w-full py-2.5 text-xs font-bold"
                >
                  Ingresar y usar este módulo →
                </button>
              </div>
            </div>
          </section>
        );
      case 'planes':
        return (
          <section
            key="planes"
            id="planes-publicos"
            className="space-y-6 pt-4 border-t border-[#E2E8F0]"
          >
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div className="max-w-3xl space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-wider text-[#4C1D95]">
                  Planes Transparentes en Pesos Colombianos (COP)
                </p>
                <h2 className="tc-heading-balance text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
                  {sb?.plansTitle ||
                    'Elige el nivel de control que necesita tu Calendario Tributario'}
                </h2>
                <p className="text-sm text-[#334155]">
                  {sb?.plansSubtitle ||
                    'Cambia de plan en cualquier momento, activa o pausa el débito automático cuando quieras, o cancela en 1 clic sin llamadas ni permanencias.'}
                </p>
              </div>

              <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF]/70 px-4 py-3 flex items-center gap-3 shrink-0">
                <RefreshCw className="h-4 w-4 text-[#4C1D95]" />
                <div className="text-xs">
                  <p className="font-bold text-[#2E1065]">Autogestión Total</p>
                  <p className="text-[#334155]">
                    Débito automático: <strong>{previewAutoDebit ? 'Activo' : 'Manual'}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewAutoDebit((v) => !v)}
                  className="rounded-full bg-white border border-[#DDD6FE] px-3 py-1 text-[11px] font-bold text-[#4C1D95] hover:bg-[#F5F3FF]"
                >
                  Probar toggle
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
              {/* 1. Plan Gratuito */}
              <div className="rounded-3xl border border-[#CBD5E1] bg-[#F8FAFC] p-6 flex flex-col justify-between space-y-5 shadow-[0_12px_28px_-18px_rgba(15,23,42,0.16)] hover:-translate-y-1 transition-all">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#334155]">
                      Plan Gratuito
                    </span>
                    <span className="rounded-full bg-[#334155] px-2.5 py-0.5 text-[10px] font-bold text-white">
                      Base Permanente
                    </span>
                  </div>
                  <p className="mt-3 font-tabular text-3xl font-black text-[#0F172A]">
                    $0{' '}
                    <span className="text-sm font-semibold text-[#475569]">COP</span>
                  </p>
                  <p className="mt-1.5 text-xs text-[#334155] leading-relaxed">
                    Acceso continuo para consultar noticias tributarias, centro de conocimiento y configurar tu perfil fiscal.
                  </p>
                  <ul className="mt-4 space-y-2 text-xs text-[#0F172A]">
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#334155] shrink-0" />
                      <span>Activación automática al vencer la prueba si no eliges Premium</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#334155] shrink-0" />
                      <span>Noticias y Conocimiento Tributario actualizado</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#334155] shrink-0" />
                      <span>Conservación permanente de tu cuenta y datos</span>
                    </li>
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={scrollToAuthRegister}
                  className="tc-btn-3d-secondary w-full rounded-full py-3 text-xs font-extrabold"
                >
                  Crear Cuenta Gratuita
                </button>
              </div>

              {/* 2. Prueba Gratuita 7 Días Automática */}
              <div className="tc-card-float rounded-3xl border border-[#60A5FA]/50 bg-gradient-to-br from-[#1E3A8A] via-[#1D4ED8] to-[#3B82F6] p-6 flex flex-col justify-between space-y-5 text-white shadow-[0_22px_44px_-18px_rgba(30,58,138,0.55)] hover:-translate-y-1 transition-all">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#DBEAFE]">
                      Prueba 7 Días
                    </span>
                    <span className="rounded-full border border-white/35 bg-white/20 px-2.5 py-0.5 text-[10px] font-extrabold text-white backdrop-blur-xs">
                      Automática al Registrarte
                    </span>
                  </div>
                  <p className="mt-3 font-tabular text-3xl font-black text-white">
                    7 Días{' '}
                    <span className="text-sm font-semibold text-[#DBEAFE]">100% Gratis</span>
                  </p>
                  <p className="mt-1.5 text-xs text-[#EFF6FF] leading-relaxed">
                    Todo usuario nuevo recibe acceso total tipo Premium por 7 días sin tarjeta. Al finalizar pasa a Plan Gratuito automáticamente.
                  </p>
                  <ul className="mt-4 space-y-2 text-xs text-white">
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#93C5FD] shrink-0" />
                      <span>Alertas omnicanal (Correo, WhatsApp y Push en tu dispositivo)</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#93C5FD] shrink-0" />
                      <span>5 Herramientas Inteligentes + Detector ilimitado</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#93C5FD] shrink-0" />
                      <span>DIDU IA 24/7 + Bóveda Mis Declaraciones y Checklist PDF</span>
                    </li>
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={scrollToAuthRegister}
                  className="w-full rounded-full bg-white py-3 text-xs font-extrabold text-[#1E3A8A] shadow-md hover:bg-[#EFF6FF] transition-all"
                >
                  Activar 7 Días Gratis Ahora
                </button>
              </div>

              {/* 3. Plan Premium Mensual — MÁS POPULAR */}
              <div className="tc-vip-sheen tc-card-float tc-pulse-gold rounded-3xl border-2 border-[#7C3AED] bg-gradient-to-br from-[#2E1065] via-[#4C1D95] to-[#6D28D9] p-6 flex flex-col justify-between space-y-5 text-white relative shadow-[0_28px_56px_-18px_rgba(46,16,101,0.68)] hover:-translate-y-1.5 transition-all">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#EDE9FE]">
                      Premium Mensual
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#10B981] px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white shadow-sm">
                      <Crown className="h-3 w-3" />
                      <span>Más Popular</span>
                    </span>
                  </div>
                  <div className="mt-3 flex items-baseline gap-2">
                    <p className="font-tabular text-4xl font-black text-white">
                      {formatCOP(monthlyPrice)}
                    </p>
                    <span className="text-xs font-bold text-[#DDD6FE]">COP / mes</span>
                  </div>
                  <p className="mt-1 text-[11px] font-semibold text-[#C4B5FD]">
                    Cancela en 1 clic sin permanencias · Protección todo el año
                  </p>
                  <ul className="mt-4 space-y-2 text-xs text-white">
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#6EE7B7] shrink-0" />
                      <span>Alertas automáticas + personalizadas (Correo, WhatsApp y Push)</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#6EE7B7] shrink-0" />
                      <span>Consultas ilimitadas en el Detector y 5 Herramientas</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#6EE7B7] shrink-0" />
                      <span>DIDU IA 24/7 + Bóveda AG y Checklist ampliado PDF</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#6EE7B7] shrink-0" />
                      <span>Suscripción segura con renovación automática vía Google Play</span>
                    </li>
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={scrollToAuthRegister}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-white py-3.5 text-xs font-extrabold text-[#2E1065] shadow-lg hover:bg-[#F5F3FF] transition-all"
                >
                  <Crown className="h-4 w-4 text-[#6D28D9]" />
                  <span>Activar Premium ({formatCOP(monthlyPrice)}/mes)</span>
                </button>
              </div>

              {/* 4. Plan Premium Anual */}
              <div className="tc-card-float rounded-3xl border border-[#C4B5FD] bg-gradient-to-b from-white via-[#FAF5FF] to-[#F5F3FF] p-6 flex flex-col justify-between space-y-5 shadow-[0_18px_38px_-20px_rgba(76,29,149,0.28)] hover:-translate-y-1 transition-all">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#4C1D95]">
                      Premium Anual
                    </span>
                    <span className="rounded-full bg-[#065F46] px-2.5 py-0.5 text-[10px] font-extrabold text-white">
                      Ahorras 2 meses
                    </span>
                  </div>
                  <p className="mt-3 font-tabular text-3xl font-black text-[#2E1065]">
                    {formatCOP(annualPrice)}{' '}
                    <span className="text-sm font-semibold text-[#475569]">/ año</span>
                  </p>
                  <p className="mt-1.5 text-xs text-[#334155] leading-relaxed">
                    Un solo pago anual con cobertura ininterrumpida durante 365 días para tus impuestos y soportes.
                  </p>
                  <ul className="mt-4 space-y-2 text-xs text-[#0F172A]">
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#6D28D9] shrink-0" />
                      <span>Todos los beneficios Premium durante 12 meses</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#6D28D9] shrink-0" />
                      <span>Historial multi-año de declaraciones y alertas ilimitadas</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#6D28D9] shrink-0" />
                      <span>Prioridad en soporte y acompañamiento preventivo</span>
                    </li>
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={scrollToAuthRegister}
                  className="tc-btn-3d w-full rounded-full py-3 text-xs font-extrabold"
                >
                  Elegir Plan Anual
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* 5. Elaboración Completa de Declaración de Renta */}
              <div className="tc-glass-card tc-card-float rounded-3xl border-2 border-[#6D28D9]/45 bg-gradient-to-br from-white via-[#F5F3FF]/65 to-white p-6 flex flex-col justify-between space-y-5 lg:col-span-2 hover:-translate-y-1 transition-all">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#2E1065]">
                      Elaboración Completa de Declaración de Renta
                    </span>
                    <span className="rounded-full bg-[#4C1D95] px-3 py-1 text-[10px] font-extrabold text-white uppercase tracking-wider">
                      Contador Público Certificado · Entrega 24h
                    </span>
                  </div>
                  <p className="mt-3 font-tabular text-3xl font-black text-[#2E1065]">
                    {formatCOP(rentaPrepPrice)}{' '}
                    <span className="text-sm font-medium text-[#475569]">COP · Servicio llave en mano</span>
                  </p>
                  <p className="mt-1 text-xs sm:text-sm text-[#334155]">
                    Elaboración integral realizada por <strong>Contador Público Certificado de TRIBUTCALEND</strong> (más de 6 años de experiencia), optimizando legalmente tu Declaración de Renta Persona Natural.
                  </p>
                  <ul className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-[#0F172A]">
                    <li className="flex items-center gap-2">
                      <FileCheck2 className="h-4 w-4 text-[#6D28D9] shrink-0" />
                      <span>Revisión completa de exógena DIAN, patrimonio y deducciones legales</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#6D28D9] shrink-0" />
                      <span>Entrega de borrador en 24h para tu aprobación antes de presentar</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#6D28D9] shrink-0" />
                      <span>Acompañamiento personalizado hasta el acuse de recibo DIAN</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#6D28D9] shrink-0" />
                      <span>Guardado automático en tu bóveda Mis Declaraciones</span>
                    </li>
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={scrollToAuthRegister}
                  className="tc-btn-3d w-full sm:w-auto self-start inline-flex items-center justify-center gap-2 rounded-full px-7 py-3 text-xs font-extrabold"
                >
                  <FileCheck2 className="h-4 w-4" />
                  <span>Solicitar Elaboración Completa de Renta</span>
                </button>
              </div>

              {/* 6. Cita Única 1 a 1 con Contador Público */}
              <div className="tc-glass-card rounded-3xl border border-[#CBD5E1] bg-white p-6 flex flex-col justify-between space-y-5 hover:-translate-y-1 transition-all">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#4C1D95]">
                      Cita Única 1 a 1
                    </span>
                    <span className="text-[11px] font-bold text-[#475569]">
                      Sesión Profesional
                    </span>
                  </div>
                  <p className="mt-3 font-tabular text-3xl font-black text-[#0F172A]">
                    {formatCOP(appointmentPrice)}{' '}
                    <span className="text-sm font-medium text-[#475569]">COP</span>
                  </p>
                  <p className="mt-1 text-xs text-[#334155]">
                    Revisión personalizada de topes, deducciones o sanciones con Contador Público con más de 6 años de experiencia.
                  </p>
                  <ul className="mt-4 space-y-2 text-xs text-[#0F172A]">
                    <li className="flex items-center gap-2">
                      <PhoneCall className="h-4 w-4 text-[#6D28D9] shrink-0" />
                      <span>Atención Virtual (Google Meet) o Presencial</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#6D28D9] shrink-0" />
                      <span>Código de reserva oficial y confirmación inmediata</span>
                    </li>
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={scrollToAuthRegister}
                  className="tc-btn-3d-secondary w-full rounded-full py-3 text-xs font-extrabold"
                >
                  Agendar Cita Única 1 a 1
                </button>
              </div>
            </div>
          </section>
        );
      case 'video':
        return (
          <section
            key="video"
            className="tc-glass-card rounded-3xl p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
          >
            <div className="lg:col-span-5 space-y-3">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#4C1D95]">
                <PlayCircle className="h-4 w-4 text-[#6D28D9] tc-icon-3d" />
                <span>Conoce TRIBUTCALEND</span>
              </div>
              <h2 className="tc-heading-balance text-2xl font-extrabold text-[#0F172A]">
                {sb?.videoTitle || 'Tu calendario tributario todo el año, sin tecnicismos'}
              </h2>
              <p className="text-sm text-[#334155] leading-relaxed">
                {sb?.videoSubtitle ||
                  'Descubre cómo operan las alertas preventivas automáticas desde tu registro, nuestro Checklist PDF por perfiles, la bóveda anual y las 5 herramientas tributarias.'}
              </p>
              <button
                type="button"
                onClick={scrollToAuthRegister}
                className="tc-btn-3d-secondary inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold"
              >
                <span>Crear cuenta gratis</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <div className="lg:col-span-7">
              {promoMedia.kind === 'iframe' ? (
                <div className="aspect-video w-full overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-sm">
                  <iframe
                    src={promoMedia.src}
                    title="Video promocional TRIBUTCALEND"
                    className="h-full w-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              ) : promoMedia.kind === 'video' ? (
                <div className="aspect-video w-full overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-sm">
                  <video
                    src={promoMedia.src}
                    controls
                    playsInline
                    className="h-full w-full object-contain"
                  />
                </div>
              ) : (
                <div className="aspect-video w-full rounded-2xl border border-[#DDD6FE] bg-gradient-to-br from-[#F5F3FF] via-white to-[#F8FAFC] p-6 sm:p-8 flex flex-col items-center justify-center text-center space-y-3">
                  <div className="tc-iridescent-surface flex h-14 w-14 items-center justify-center rounded-2xl text-white shadow-md tc-icon-3d">
                    <PlayCircle className="h-7 w-7" />
                  </div>
                  <h3 className="text-base font-bold text-[#0F172A]">
                    <span className="tc-tornazol-text font-black tracking-wider">TRIBUTCALEND</span>
        <div className="tc-exogena-promo tc-star-glow mt-5 text-white p-4 text-left">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="inline-block rounded-full bg-[#D4AF37] text-[#1E0B4B] text-[10px] font-black uppercase px-2.5 py-0.5 mb-1">
                Producto sugerido · Popular
              </span>
              <h3 className="text-sm sm:text-base font-black">
                ¿No sabes si debes declarar renta? Analizamos tu Exógena DIAN
              </h3>
              <p className="text-[11px] text-violet-100 mt-0.5">
                Sube tu exógena (sin entregar tu clave DIAN) y descubre al instante qué topes superaste con reporte PDF oficial.
              </p>
            </div>
            <div className="rounded-xl bg-white/10 border border-white/20 px-3 py-2 text-right shrink-0">
              <div className="text-[10px] font-bold text-[#FDE68A]">Premium: $5.000</div>
              <div className="text-xs font-black">Estándar: $10.000</div>
            </div>
          </div>
        </div> · Calendario Tributario Inteligente {uvtCurrYear}
                  </h3>
                  <p className="text-xs text-[#334155] max-w-md leading-relaxed">
                    Calcula fechas exactas por los últimos 2 dígitos de tu cédula/NIT, verifica tus topes con Dual UVT y protege tu patrimonio todo el año.
                  </p>
                </div>
              )}
            </div>
          </section>
        );
      case 'noticias':
        return (
          <section
            key="noticias"
            id="noticias-publicas"
            className="space-y-6 pt-4 border-t border-[#E2E8F0]"
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#4C1D95] flex items-center gap-1.5">
                  <Newspaper className="h-4 w-4 text-[#6D28D9] tc-icon-3d" />
                  <span>Noticias y Actualidad Tributaria</span>
                </p>
                <h2 className="mt-1 text-2xl font-extrabold text-[#0F172A]">
                  {sb?.newsTitle ||
                    'Mantente al día con la normativa DIAN y tus finanzas'}
                </h2>
              </div>
              <button
                type="button"
                onClick={scrollToAuthRegister}
                className="text-xs font-bold text-[#4C1D95] hover:underline self-start sm:self-auto"
              >
                Crea una cuenta para recibir alertas por correo y WhatsApp →
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {visiblePublicNews.map((article) => {
                const isLocked = Boolean(publicNewsLockMap[article.id]);
                return (
                  <button
                    key={article.id}
                    type="button"
                    onClick={() => setSelectedPublicArticle(article)}
                    className="tc-glass-card text-left rounded-2xl p-5 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-bold text-[#4C1D95]">
                          {article.category}
                        </span>
                        {isLocked ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#4C1D95]">
                            <Lock className="h-3 w-3" />
                            Premium
                          </span>
                        ) : (
                          <span className="text-[#64748B]">{article.readTime}</span>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-[#0F172A] leading-snug">
                        {article.title}
                      </h3>
                      <p className="text-xs text-[#334155] line-clamp-2 leading-relaxed">
                        {article.summary}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[#6D28D9]">
                      <span>{isLocked ? 'Ver vista previa' : 'Leer análisis completo'}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        );
      default:
        return null;
    }
  };

  return (
    <div className="min-h-[100dvh] w-full bg-white text-[#0F172A] flex flex-col justify-between hero-lavender-aura overflow-x-hidden">
      {/* Header Full-Width Empresarial */}
      <header className="w-full px-4 sm:px-8 lg:px-12 xl:px-16 py-4 flex items-center justify-between gap-4 border-b border-[#E2E8F0] bg-white/90 backdrop-blur-md sticky top-0 z-30">
        <div className="shrink-0">
          <Logo logoUrl={appConfig.logoUrl} />
        </div>

        <nav
          aria-label="Navegación principal"
          className="hidden md:flex items-center gap-7 text-xs font-semibold text-[#334155]"
        >
          <a
            href="#topes-vigentes"
            className="hover:text-[#4C1D95] transition-colors whitespace-nowrap"
          >
            Topes y UVT
          </a>
          <a
            href="#planes-publicos"
            className="hover:text-[#4C1D95] transition-colors whitespace-nowrap"
          >
            Planes y Asesoría
          </a>
          <a
            href="#noticias-publicas"
            className="hover:text-[#4C1D95] transition-colors whitespace-nowrap"
          >
            Noticias DIAN
          </a>
        </nav>

        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          {appConfig.showPublicUserCounter && totalPublicUsers > 0 && (
            <span className="hidden xl:inline-flex items-center gap-1.5 rounded-full border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-1 text-[11px] font-bold text-[#4C1D95] font-tabular">
              <Users className="h-3.5 w-3.5 text-[#6D28D9]" />
              <span>{totalPublicUsers.toLocaleString('es-CO')} contribuyentes</span>
            </span>
          )}
          <PwaInstallButton compact />
          <span className="hidden lg:inline-flex items-center gap-1.5 text-xs font-semibold text-[#4C1D95] whitespace-nowrap">
            <ShieldCheck className="h-4 w-4 text-[#10B981]" />
            <span>Exclusivo Personas Naturales · Colombia y Exterior</span>
          </span>
        </div>
      </header>

      <main className="w-full px-4 sm:px-8 lg:px-12 xl:px-16 py-8 sm:py-10 space-y-14">
        {/* Hero Monumental Full-Width TRIBUTCALEND + Reloj de Arena Esmeralda Líquida + Acceso */}
        <section className="space-y-10 animate-tc-step-enter">
          <div className="w-full text-center space-y-4">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#4C1D95] flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1">
              <span>Control y Planeación Tributaria</span>
              <span className="inline-flex items-center justify-center rounded-lg border border-[#D4AF37]/70 bg-gradient-to-b from-[#2E1065] to-[#4C1D95] px-2.5 py-0.5 font-tabular text-sm font-black tracking-wider text-[#FBF5B7] shadow-[0_6px_16px_-6px_rgba(46,16,101,0.55)]">
                {uvtCurrYear}
              </span>
              <span>· Exclusivo Personas Naturales (Colombia y Exterior)</span>
            </p>
            <h1 className="tc-brand-display tc-iridescent-text text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-widest leading-[1.06]">
              {cms.brand_title || sb?.brandTitle || 'TRIBUTCALEND'}
            </h1>
            <p className="tc-display-sans text-lg sm:text-2xl font-bold text-[#0F172A] max-w-4xl mx-auto">
              {cms.hero_subtitle ||
                sb?.heroSubtitle ||
                'Mantén tus impuestos al día, evita sanciones por olvido y optimiza tu Declaración de Renta todo el año'}
            </p>
            <p className="text-sm sm:text-base text-[#334155] leading-relaxed max-w-3xl mx-auto">
              {cms.hero_description ||
                sb?.heroDescription ||
                'Diseñada para personas del común en Colombia y en el exterior: recibe alertas preventivas automáticas y personalizadas, verifica tus topes oficiales en UVT y recibe orientación tributaria clara las 24 horas.'}
            </p>

            {/* Indicadores clave Full-Width */}
            <div
              className={`grid grid-cols-1 sm:grid-cols-2 ${
                appConfig.showPublicUserCounter && totalPublicUsers > 0
                  ? 'lg:grid-cols-4'
                  : 'lg:grid-cols-4'
              } gap-4 w-full pt-3 text-left`}
            >
              <div className="tc-glass-card rounded-2xl p-4 border-l-4 border-l-[#10B981]">
                <p className="font-tabular text-xl font-extrabold text-[#047857]">
                  7 Días Gratis
                </p>
                <p className="text-xs font-semibold text-[#334155] mt-0.5">
                  Prueba Premium al registrarte y verificar tu correo
                </p>
              </div>
              <div className="tc-glass-card rounded-2xl p-4 border-l-4 border-l-[#DC2626]">
                <p className="font-tabular text-xl font-extrabold text-[#991B1B]">
                  {sanctionCurr.roundedLabel}
                </p>
                <p className="text-xs font-semibold text-[#334155] mt-0.5">
                  Sanción mínima (10 UVT {uvtCurrYear}) que puedes evitar
                </p>
              </div>
              <div className="tc-glass-card rounded-2xl p-4 border-l-4 border-l-[#6D28D9]">
                <p className="font-tabular text-xl font-extrabold text-[#4C1D95]">
                  {formatCOP(monthlyPrice)} / mes
                </p>
                <p className="text-xs font-semibold text-[#334155] mt-0.5">
                  Plan Premium Mensual · Costo de lanzamiento
                </p>
              </div>
              <div className="tc-glass-card tc-elven-gold-border rounded-2xl p-4">
                <p className="font-tabular text-xl font-extrabold text-[#2E1065]">
                  {appConfig.showPublicUserCounter && totalPublicUsers > 0
                    ? `+${Math.round(totalPublicUsers * kpiTick).toLocaleString('es-CO')}`
                    : `AG ${uvtPrevYear} · Cal ${uvtCurrYear}`}
                </p>
                <p className="text-xs font-semibold text-[#334155] mt-0.5">
                  {appConfig.showPublicUserCounter && totalPublicUsers > 0
                    ? 'Personas Naturales protegidas en vivo'
                    : '100% Persona Natural (Colombia y Exterior)'}
                </p>
              </div>
            </div>
          </div>

          {/* Grid Full-Width 12 columnas: Contador Oficial de Temporada + Esfera Líquida + Tarjeta Auth */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-between tc-glass-card rounded-3xl border border-[#DDD6FE] p-6 sm:p-8 space-y-6 bg-gradient-to-br from-white via-[#F5F3FF]/50 to-[#F8FAFC]">
              <div className="flex flex-col md:flex-row items-center gap-7">
                <div className="shrink-0 flex flex-col items-center gap-3">
                  <LiquidSphereClock
                    daysRemainingRaw={declarationSeason.days}
                    size={224}
                    label={
                      declarationSeason.isActiveWindow
                        ? 'FIN TEMPORADA'
                        : 'INICIO RENTA'
                    }
                    dueDateText={
                      declarationSeason.isActiveWindow
                        ? `Cierre: ${declarationSeason.endFormatted}`
                        : `Inicio: ${declarationSeason.startFormatted}`
                    }
                  />
                  {/* Reloj Regresivo Oficial: Días · Horas · Minutos */}
                  <div className="w-full rounded-2xl border border-[#DDD6FE] bg-white/95 px-3.5 py-2.5 shadow-xs">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-center text-[#4C1D95] mb-1.5">
                      {declarationSeason.isActiveWindow
                        ? `Periodo Activo ${declarationSeason.seasonYear} · Cierre DIAN`
                        : `Inicio Temporada Renta ${declarationSeason.seasonYear}`}
                    </p>
                    <div className="grid grid-cols-3 gap-2 text-center font-tabular">
                      <div className="rounded-xl bg-[#F5F3FF] px-2 py-1.5">
                        <p className="text-lg font-black text-[#2E1065] leading-none">
                          {declarationSeason.days}
                        </p>
                        <p className="text-[9px] font-bold uppercase text-[#6D28D9] mt-0.5">
                          Días
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#F5F3FF] px-2 py-1.5">
                        <p className="text-lg font-black text-[#2E1065] leading-none">
                          {String(declarationSeason.hours).padStart(2, '0')}
                        </p>
                        <p className="text-[9px] font-bold uppercase text-[#6D28D9] mt-0.5">
                          Horas
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#F5F3FF] px-2 py-1.5">
                        <p className="text-lg font-black text-[#2E1065] leading-none">
                          {String(declarationSeason.minutes).padStart(2, '0')}
                        </p>
                        <p className="text-[9px] font-bold uppercase text-[#6D28D9] mt-0.5">
                          Minutos
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="space-y-3.5 text-center md:text-left">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[10px] font-extrabold uppercase tracking-wider ${
                      declarationSeason.isActiveWindow
                        ? 'bg-[#065F46] text-white'
                        : 'bg-[#4C1D95] text-white'
                    }`}
                  >
                    <CalendarDays className="h-3.5 w-3.5" />
                    <span>
                      {declarationSeason.isActiveWindow
                        ? `Periodo de Declaraciones Activo · AG ${declarationSeason.taxableYearLabel}`
                        : `Cuenta Regresiva Oficial · Temporada ${declarationSeason.seasonYear}`}
                    </span>
                  </span>
                  <h2 className="tc-display-sans text-2xl sm:text-3xl font-extrabold text-[#0F172A] leading-tight">
                    ¿Cómo funciona TRIBUTCALEND paso a paso?
                  </h2>
                  <p className="text-xs sm:text-sm text-[#334155] leading-relaxed">
                    {declarationSeason.isActiveWindow ? (
                      <>
                        El periodo oficial de declaraciones de renta ante la DIAN está <strong>activo</strong> hasta el <strong>{declarationSeason.endFormatted}</strong>. Regístrate hoy para ver tu fecha exacta por últimos 2 dígitos de cédula y activar tus alertas omnicanal.
                      </>
                    ) : (
                      <>
                        Faltan exactamente <strong>{declarationSeason.days} días, {declarationSeason.hours} horas y {declarationSeason.minutes} minutos</strong> para el inicio oficial de declaraciones de renta ({declarationSeason.startFormatted} – {declarationSeason.endFormatted}). Al cerrar el último vencimiento, el conteo se reinicia automáticamente para el año siguiente.
                      </>
                    )}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 text-left">
                    <div className="rounded-xl bg-white/95 border border-[#DDD6FE] p-3">
                      <p className="text-[10px] font-extrabold text-[#4C1D95] uppercase">Paso 1</p>
                      <p className="text-xs font-bold text-[#0F172A] mt-0.5">Regístrate gratis</p>
                      <p className="text-[11px] text-[#475569] mt-0.5">Recibes 7 días automáticos con acceso total tipo Premium.</p>
                    </div>
                    <div className="rounded-xl bg-white/95 border border-[#BAE6FD] p-3">
                      <p className="text-[10px] font-extrabold text-[#1D4ED8] uppercase">Paso 2</p>
                      <p className="text-xs font-bold text-[#0F172A] mt-0.5">Activa tus alertas</p>
                      <p className="text-[11px] text-[#475569] mt-0.5">Correo, WhatsApp y notificaciones nativas en tu dispositivo.</p>
                    </div>
                    <div className="rounded-xl bg-white/95 border border-[#A7F3D0] p-3">
                      <p className="text-[10px] font-extrabold text-[#047857] uppercase">Paso 3</p>
                      <p className="text-xs font-bold text-[#0F172A] mt-0.5">Declara sin estrés</p>
                      <p className="text-[11px] text-[#475569] mt-0.5">DIDU IA, Checklist PDF, Detector y Bóveda anual.</p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#E2E8F0]">
                <div className="rounded-2xl border border-[#DDD6FE] bg-white/95 p-4 space-y-1">
                  <div className="flex items-center gap-2">
                    <Award className="h-4 w-4 text-[#4C1D95]" />
                    <p className="text-xs font-bold text-[#4C1D95]">
                      ¿Por qué nace TRIBUTCALEND?
                    </p>
                  </div>
                  <p className="text-xs text-[#334155] leading-relaxed">
                    Miles de Personas Naturales pagan sanciones evitables cada año por desconocer sus topes o fechas DIAN. Aquí tienes claridad, control y respaldo todo el año.
                  </p>
                </div>
                <div className="rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF]/75 p-4 space-y-1">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-[#1D4ED8]" />
                    <p className="text-xs font-bold text-[#1E3A8A]">
                      7 Días de Prueba Gratuita Automática
                    </p>
                  </div>
                  <p className="text-xs text-[#1E3A8A] leading-relaxed">
                    Al crear tu cuenta recibes automáticamente 7 días con acceso completo tipo Premium. Al terminar sin pago confirmado, pasas al Plan Gratuito sin perder tus datos.
                  </p>
                </div>
              </div>
            </div>

            <div
              ref={authCardRef}
              className="lg:col-span-5 flex flex-col justify-center"
            >
              <div className="tc-glass-card w-full rounded-3xl p-7 sm:p-8 border border-[#DDD6FE]">
                {wompiReturnSuccess && (
                  <div className="mb-5 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] p-3.5 text-xs text-[#2E1065] flex items-start gap-2.5">
                    <CheckCircle2 className="h-4 w-4 text-[#6D28D9] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">¡Gracias por confirmar tu pago!</p>
                      <p className="mt-0.5 leading-relaxed text-[#334155]">
                        Inicia sesión para verificar automáticamente tu transacción y disfrutar tu acceso inmediato en TRIBUTCALEND.
                      </p>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 p-1 rounded-xl bg-[#F5F3FF] mb-6 border border-[#DDD6FE]">
                  <button
                    type="button"
                    disabled={isAuthBusy}
                    onClick={() => {
                      setMode('login');
                      setErrorMsg(null);
                    }}
                    className={`flex-1 py-2 px-3 rounded-lg text-sm font-semibold transition-all whitespace-nowrap disabled:cursor-not-allowed ${
                      mode === 'login'
                        ? 'bg-white text-[#2E1065] shadow-sm'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    Iniciar sesión
                  </button>
                  <button
                    type="button"
                    disabled={isAuthBusy}
                    onClick={() => {
                      setMode('register');
                      setErrorMsg(null);
                    }}
                    className={`flex-1 py-2 px-3 rounded-lg text-sm font-semibold transition-all whitespace-nowrap disabled:cursor-not-allowed ${
                      mode === 'register'
                        ? 'bg-white text-[#2E1065] shadow-sm'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    Crear cuenta
                  </button>
                </div>

                <div className="mb-5">
                  <h2 className="text-xl font-bold text-[#0F172A]">
                    {mode === 'login'
                      ? 'Bienvenido de nuevo'
                      : 'Crea tu cuenta gratuita'}
                  </h2>
                  <p className="mt-1 text-sm text-[#64748B]">
                    {mode === 'login'
                      ? 'Ingresa con tu correo, usuario o cuenta vinculada.'
                      : 'Regístrate y comienza a planear tu declaración sin sanciones.'}
                  </p>
                </div>

                {effectiveMaintenanceMode && (
                  <div className="mb-5 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] p-3.5 text-xs text-[#2E1065] flex items-start gap-2.5">
                    <AlertTriangle className="h-4 w-4 text-[#4C1D95] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">Plataforma en mantenimiento programado</p>
                      <p className="mt-0.5 leading-relaxed text-[#334155]">
                        {effectiveMaintenanceMessage ||
                          'Estamos realizando actualizaciones tributarias en TRIBUTCALEND. Solo el Administrador tiene acceso operativo en este momento.'}
                      </p>
                    </div>
                  </div>
                )}

                {mode === 'register' && !effectiveAllowRegistrations && (
                  <div className="mb-5 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] p-3 text-xs text-[#2E1065]">
                    Los registros nuevos están temporalmente pausados por Administración. Si ya tienes cuenta, usa <strong>Iniciar sesión</strong>.
                  </div>
                )}

                {errorMsg && (
                  <div
                    role="alert"
                    className="mb-5 flex items-start gap-2.5 rounded-xl border border-[#4C1D95]/30 bg-[#F5F3FF] px-3.5 py-3 text-xs text-[#2E1065]"
                  >
                    <AlertCircle className="h-4 w-4 text-[#4C1D95] shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {hasAnySocialProvider && (
                  <>
                    <div className="space-y-2.5">
                      {enabledGoogle && (
                        <button
                          type="button"
                          disabled={isAuthBusy}
                          aria-busy={submittingMethod === 'google'}
                          onClick={() => void handleOAuthProviderLogin('google')}
                          className="tc-btn-3d-secondary w-full flex items-center justify-center gap-2.5 rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap"
                        >
                          {submittingMethod === 'google' ? (
                            <Loader2 className="h-4 w-4 animate-spin text-[#4C1D95] shrink-0" />
                          ) : (
                            <svg
                              className="h-4 w-4 shrink-0"
                              viewBox="0 0 24 24"
                              aria-hidden="true"
                            >
                              <path
                                fill="#4285F4"
                                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                              />
                              <path
                                fill="#34A853"
                                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                              />
                              <path
                                fill="#FBBC05"
                                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                              />
                              <path
                                fill="#EA4335"
                                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                              />
                            </svg>
                          )}
                          <span>
                            {submittingMethod === 'google'
                              ? 'Procesando...'
                              : mode === 'register'
                                ? 'Registrarse con Google'
                                : 'Continuar con Google'}
                          </span>
                        </button>
                      )}

                      {(enabledApple || enabledMicrosoft || enabledFacebook) && (
                        <div className={`grid gap-2.5 ${[enabledApple, enabledMicrosoft, enabledFacebook].filter(Boolean).length === 1 ? "grid-cols-1" : [enabledApple, enabledMicrosoft, enabledFacebook].filter(Boolean).length === 2 ? "grid-cols-2" : "grid-cols-1 sm:grid-cols-3"}`}>
                          {enabledApple && (
                            <button
                              type="button"
                              disabled={isAuthBusy}
                              aria-busy={submittingMethod === 'apple'}
                              onClick={() => void handleOAuthProviderLogin('apple')}
                              className="tc-btn-3d-secondary flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold disabled:opacity-60"
                            >
                              {submittingMethod === 'apple' ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0F172A]" />
                              ) : (
                                <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                                  <path
                                    fill="#0F172A"
                                    d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09ZM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25Z"
                                  />
                                </svg>
                              )}
                              <span>Apple ID</span>
                            </button>
                          )}
                          {enabledMicrosoft && (
                            <button
                              type="button"
                              disabled={isAuthBusy}
                              aria-busy={submittingMethod === 'microsoft'}
                              onClick={() => void handleOAuthProviderLogin('microsoft')}
                              className="tc-btn-3d-secondary flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold disabled:opacity-60"
                            >
                              {submittingMethod === 'microsoft' ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#4C1D95]" />
                              ) : (
                                <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 21 21" aria-hidden="true">
                                  <rect x="1" y="1" width="9" height="9" fill="#F25022" />
                                  <rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
                                  <rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
                                  <rect x="11" y="11" width="9" height="9" fill="#FFB900" />
                                </svg>
                              )}
                              <span>Microsoft</span>
                            </button>
                          )}
                          {enabledFacebook && (
                            <button
                              type="button"
                              disabled={isAuthBusy}
                              aria-busy={submittingMethod === 'facebook'}
                              onClick={() => void handleOAuthProviderLogin('facebook')}
                              className="tc-btn-3d-secondary flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold disabled:opacity-60"
                            >
                              {submittingMethod === 'facebook' ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1877F2]" />
                              ) : (
                                <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                                  <path
                                    fill="#1877F2"
                                    d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.41c0-3.025 1.792-4.697 4.533-4.697 1.312 0 2.686.236 2.686.236v2.97h-1.514c-1.491 0-1.956.93-1.956 1.886v2.268h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073z"
                                  />
                                </svg>
                              )}
                              <span>Facebook</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="my-5 flex items-center gap-3">
                      <div className="h-px flex-1 bg-[#E2E8F0]" />
                      <span className="text-xs text-[#64748B]">o con tu correo</span>
                      <div className="h-px flex-1 bg-[#E2E8F0]" />
                    </div>
                  </>
                )}

                <form onSubmit={handleEmailSubmit} className="space-y-4">
                  {mode === 'register' && (
                    <div>
                      <label
                        htmlFor="auth-fullname"
                        className="block text-xs font-semibold text-[#0F172A] mb-1.5"
                      >
                        Nombre completo (Persona Natural · solo letras)
                      </label>
                      <div className="relative">
                        <UserIcon className="h-4 w-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="auth-fullname"
                          type="text"
                          autoComplete="name"
                          value={fullName}
                          onChange={(e) =>
                            setFullName(
                              e.target.value.replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s'-]/g, '')
                            )
                          }
                          placeholder="Ej. Laura Gómez"
                          maxLength={120}
                          required
                          className="w-full rounded-xl border border-[#E2E8F0] bg-white pl-10 pr-4 py-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B]/70 focus:border-[#4C1D95] focus:outline-none focus:ring-2 focus:ring-[#4C1D95]/15"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="auth-email"
                      className="block text-xs font-semibold text-[#0F172A] mb-1.5"
                    >
                      Correo electrónico o Usuario
                    </label>
                    <div className="relative">
                      <Mail className="h-4 w-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-email"
                        type="text"
                        autoComplete="username"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="nombre@correo.com o usuario"
                        maxLength={254}
                        required
                        className="w-full rounded-xl border border-[#E2E8F0] bg-white pl-10 pr-4 py-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B]/70 focus:border-[#4C1D95] focus:outline-none focus:ring-2 focus:ring-[#4C1D95]/15"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="auth-password"
                      className="block text-xs font-semibold text-[#0F172A] mb-1.5"
                    >
                      Contraseña
                    </label>
                    <div className="relative">
                      <Lock className="h-4 w-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Mínimo 6 caracteres"
                        minLength={6}
                        required
                        className="w-full rounded-xl border border-[#E2E8F0] bg-white pl-10 pr-10 py-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B]/70 focus:border-[#4C1D95] focus:outline-none focus:ring-2 focus:ring-[#4C1D95]/15"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={
                          showPassword
                            ? 'Ocultar contraseña'
                            : 'Mostrar contraseña'
                        }
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A]"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={rememberMe}
                      onClick={() => setRememberMe((prev) => !prev)}
                      className="inline-flex items-center gap-2 text-[#334155] hover:text-[#0F172A] font-medium"
                    >
                      <span
                        className={`flex h-4 w-4 items-center justify-center rounded border transition-colors ${
                          rememberMe
                            ? 'border-[#4C1D95] bg-[#4C1D95] text-white'
                            : 'border-[#CBD5E1] bg-white'
                        }`}
                      >
                        {rememberMe && <Check className="h-3 w-3" />}
                      </span>
                      <span>Recordar sesión</span>
                    </button>

                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => {
                          setResetEmail(email.includes('@') ? email : '');
                          setResetStatus(null);
                          setForgotOpen((prev) => !prev);
                        }}
                        className="font-semibold text-[#4C1D95] hover:underline"
                      >
                        ¿Olvidaste tu contraseña?
                      </button>
                    )}
                  </div>

                  {forgotOpen && (
                    <div className="rounded-2xl border border-[#DDD6FE] bg-[#F8FAFC] p-3.5 space-y-2.5">
                      <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
                        <KeyRound className="h-4 w-4 text-[#4C1D95]" />
                        <span>Recuperar acceso por correo electrónico</span>
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="email"
                          value={resetEmail}
                          onChange={(e) => setResetEmail(e.target.value)}
                          placeholder="tu-correo@ejemplo.com"
                          className="flex-1 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#4C1D95] focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={resetSending}
                          onClick={() => void handlePasswordReset()}
                          className="tc-btn-3d inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold disabled:opacity-60 whitespace-nowrap"
                        >
                          {resetSending && (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          )}
                          <span>Enviar enlace</span>
                        </button>
                      </div>
                      {resetStatus && (
                        <p className="text-[11px] leading-relaxed text-[#4C1D95] font-medium">
                          {resetStatus.msg}
                        </p>
                      )}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isAuthBusy}
                    aria-busy={submittingMethod === 'email'}
                    className="tc-btn-3d w-full inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    {isAuthBusy && (
                      <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                    )}
                    <span>
                      {isAuthBusy
                        ? 'Procesando...'
                        : mode === 'login'
                          ? 'Ingresar a la plataforma'
                          : 'Crear cuenta gratis'}
                    </span>
                    {!isAuthBusy && <ArrowRight className="h-4 w-4" />}
                  </button>
                </form>

                <p className="mt-4 text-center text-[11px] text-[#64748B]">
                  Al usar TRIBUTCALEND aceptas nuestra{' '}
                  <button
                    type="button"
                    onClick={() => setPolicyOpen(true)}
                    className="font-semibold text-[#4C1D95] underline hover:text-[#2E1065]"
                  >
                    Política de Tratamiento de Datos Personales
                  </button>
                  .
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Secciones dinámicas ordenables y editables desde el Constructor Visual del SuperAdmin */}
        {sectionOrder.map((secId) => renderSection(secId))}
      </main>

      <footer className="w-full px-4 sm:px-8 lg:px-12 xl:px-16 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#64748B] border-t border-[#E2E8F0]">
        <span>
          {appConfig.legalFooterText ||
            'TRIBUTCALEND · Control y Planeación Tributaria Exclusiva para Personas Naturales (Colombia y Exterior)'}
        </span>
        <div className="flex flex-wrap items-center justify-center gap-4">
          <button
            type="button"
            onClick={() => setPolicyOpen(true)}
            className="font-semibold text-[#4C1D95] hover:underline"
          >
            Política de Tratamiento de Datos (Ley 1581 de 2012)
          </button>
          <span aria-hidden="true" className="text-[#E2E8F0]">
            ·
          </span>
          <button
            type="button"
            onClick={() => setAdminModalOpen(true)}
            className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#64748B] hover:text-[#4C1D95] transition-colors"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[#4C1D95]/75" />
            <span>Acceso Administrador</span>
          </button>
        </div>
      </footer>

      <DataPolicyModal
        open={policyOpen}
        onClose={() => setPolicyOpen(false)}
      />

      <AdminAccessModal
        open={adminModalOpen}
        onClose={() => setAdminModalOpen(false)}
        onAdminTokenSuccess={(token, adminEmail) =>
          onAdminAccessAuthenticated?.(token, adminEmail)
        }
        onGoogleAdminSuccess={onAuthenticated}
      />

      <NewsModal
        article={selectedPublicArticle}
        isLocked={
          selectedPublicArticle
            ? Boolean(publicNewsLockMap[selectedPublicArticle.id])
            : false
        }
        onUpgrade={scrollToAuthRegister}
        onClose={() => setSelectedPublicArticle(null)}
      />

      <CustomFloatingChatbot
        enabled={Boolean(appConfig.customChatbotEnabled)}
        htmlCode={appConfig.customChatbotHtml}
        title={appConfig.customChatbotTitle}
      />
    </div>
  );
}
