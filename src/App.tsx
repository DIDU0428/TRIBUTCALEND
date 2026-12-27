import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Ban,
  CheckCircle2,
  Crown,
  Lock,
  LogOut,
  Megaphone,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Topbar } from './components/Topbar';
import { RightSidebar, MobileBottomNav } from './components/RightSidebar';
import { NewsModal } from './components/NewsModal';
import { FiscalOnboardingModal } from './components/FiscalOnboardingModal';
import { AdminAccessModal } from './components/AdminAccessModal';
import { FloatingWhatsappButton } from './components/FloatingWhatsappButton';
import { FloatingPqrsButton } from './components/FloatingPqrsButton';
import { CustomFloatingChatbot } from './components/CustomFloatingChatbot';
import { DevicePushActivationModal } from './components/DevicePushActivationModal';
import { Logo } from './components/Logo';
import {
  getDevicePushStatus,
  registerTributcalendServiceWorker,
  showLocalDevicePushNotification,
} from './utils/webPushClient';
import { syncFcmTokenForUser } from './utils/fcmClient';
import {
  playNotificationChime,
  unlockAudioOnFirstGesture,
} from './utils/soundEngine';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { AppStatusBanners } from './components/AppStatusBanners';
import {
  CalendarPage,
  DeadlinesPage,
} from './pages/CalendarAndDeadlinesPages';
import {
  AsistenteTributarioIaPage,
  NewsPage,
  ShouldIDeclarePage,
  TaxIntelligencePage,
} from './pages/AdvisoryAndToolsPages';
import { DeclarationsPage, DocumentsPage } from './pages/FoldersPages';
import {
  AboutUsPage,
  ContactAccountantPage,
  HelpCenterPage,
  KnowledgeCenterPage,
  SubscriptionPage,
} from './pages/SubscriptionAndSupportPages';
import { SettingsPage } from './pages/SettingsPage';
import { WelcomeTourModal } from './components/WelcomeTourModal';
import { TrainingCenterPage } from './pages/TrainingCenterPage';
import { TaxPlannerPage } from './pages/TaxPlannerPage';
import { MustDeclarePage } from './pages/MustDeclarePage';
import { AdminPage } from './pages/AdminPage';
import {
  activateTrial7dOnCompleteProfile,
  ADMIN_EMAIL,
  auth,
  DEFAULT_APP_GLOBAL_CONFIG,
  enforceTrialExpirationIfNeeded,
  enqueueDeadlineAlertsIfNeeded,
  enqueueWelcomeNotifications,
  ensureDefaultUserYearFolders,
  ensureUserProfile,
  getAdminEngineSettings,
  getAppGlobalConfig,
  getPublicUsersCount,
  isAdminAccount,
  listAiKnowledgeEntries,
  listFaqItems,
  listGlobalTaxYears,
  listPublishedNews,
  listTaxCalendars,
  listUserFoldersFromFirestore,
  listUserQueueNotifications,
  markTaxYearAsDeclared,
  markUserInAppNotificationRead,
  reactivateUserAlerts,
  recordUserTelemetry,
  saveUserYearFolderVault,
  silenceUserAlerts,
  subscribeUserInAppNotifications,
  syncCronSubscriberToFirestore,
  syncUserPushStatusToFirestore,
  syncFiscalProfileToFirestore,
  syncSuperAdminUserProfile,
  userConfirmWompiReturnAndActivate,
} from './config/firebase';
import {
  calculateDianDeadlines,
  DEFAULT_GLOBAL_TAX_YEARS,
  evaluateProfileCompleteness,
  getAutoFiscalYears,
  getSubscriptionRemainingDays,
  loadFiscalProfile,
  loadSubscriptionState,
  saveFiscalProfile,
  saveSubscriptionState,
} from './utils/taxEngine';
import { verifyWompiTransactionApi } from './utils/aiClient';
import {
  loadAllYearFolders,
  saveAllYearFolders,
  saveDiagnosticToYearFolder,
} from './utils/yearFolders';
import {
  buildBrandedTributcalendEmailHtml,
  enviarCorreoAppsScript,
} from './utils/appsScriptEngine';
import {
  DEMO_NEWS,
  INITIAL_NOTIFICATIONS,
  INITIAL_RECOMMENDATIONS,
} from './data/demoData';
import { getNewsLockMap } from './utils/newsPaywall';
import type {
  AiKnowledgeEntry,
  AppGlobalConfig,
  CustomUserAlert,
  DeclarationFilingOutcome,
  FaqEntryRecord,
  FiscalProfile,
  GlobalTaxYearConfig,
  MenuSectionId,
  NewsArticle,
  NotificationItem,
  RecommendationItem,
  SimulationViewMode,
  SubscriptionState,
  TaxCalendarTable,
  TaxYear,
  TaxYearFolder,
  ThresholdDiagnosticSaved,
  UserProfile,
  UserTaxFolderRecord,
} from './types';

const LOCAL_ADMIN_SESSION_KEY = 'tributcalend_local_admin_session';

function MainApp() {
  const [authReady, setAuthReady] = useState(false);
  const [sessionStartedAt, setSessionStartedAt] = useState<Date>(
    () => new Date()
  );
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [fiscalProfile, setFiscalProfile] = useState<FiscalProfile | null>(
    null
  );
  const [subscription, setSubscription] = useState<SubscriptionState>({
    tier: 'free',
    isPremium: false,
  });

  const [globalTaxYears, setGlobalTaxYears] = useState<GlobalTaxYearConfig[]>(
    DEFAULT_GLOBAL_TAX_YEARS
  );
  const [taxCalendars, setTaxCalendars] = useState<TaxCalendarTable[]>([]);
  const [userAssignedFolders, setUserAssignedFolders] = useState<
    UserTaxFolderRecord[]
  >([]);
  const [aiKnowledge, setAiKnowledge] = useState<AiKnowledgeEntry[]>([]);
  const [faqItems, setFaqItems] = useState<FaqEntryRecord[]>([]);
  const [remoteNews, setRemoteNews] = useState<NewsArticle[]>([]);
  const [appConfig, setAppConfig] = useState<AppGlobalConfig>(
    DEFAULT_APP_GLOBAL_CONFIG
  );

  const [selectedTaxYear, setSelectedTaxYear] = useState<TaxYear>(
    () => getAutoFiscalYears().taxableYear
  );
  const [registeredUsersCount, setRegisteredUsersCount] = useState<number>(0);
  const [yearFolders, setYearFolders] = useState<Record<TaxYear, TaxYearFolder>>(
    {}
  );
  const [needsOnboarding, setNeedsOnboarding] = useState(false);

  const [activeSection, setActiveSection] = useState<MenuSectionId>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const secParam = params.get('section') as MenuSectionId | null;
      const allowedDeepLinks: MenuSectionId[] = [
        'inicio',
        'calendario',
        'vencimientos',
        'debo-declarar',
        'inteligencia',
        'declaraciones',
        'documentos',
        'asistente-ia',
      'planeador',
        'suscripcion',
        'contacto',
        'configuracion',
      ];
      if (secParam && allowedDeepLinks.includes(secParam)) {
        return secParam;
      }
      return localStorage.getItem(LOCAL_ADMIN_SESSION_KEY)
        ? 'admin'
        : 'inicio';
    } catch {
      return 'inicio';
    }
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [notifications, setNotifications] = useState<NotificationItem[]>(
    INITIAL_NOTIFICATIONS
  );
  const [liveToast, setLiveToast] = useState<NotificationItem | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [recommendations, setRecommendations] = useState<RecommendationItem[]>(
    INITIAL_RECOMMENDATIONS
  );

  const [selectedNews, setSelectedNews] = useState<NewsArticle | null>(null);
  const [diduPrefillQuery, setDiduPrefillQuery] = useState<string>('');
  const [contactPrefillTopic, setContactPrefillTopic] = useState<string>('');
  const [adminSession, setAdminSession] = useState<{
    token: string;
    email: string;
  } | null>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_ADMIN_SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { token?: string; email?: string };
      if (parsed && typeof parsed.token === 'string' && parsed.token.length > 0) {
        return {
          token: parsed.token,
          email: parsed.email || ADMIN_EMAIL,
        };
      }
      return null;
    } catch {
      return null;
    }
  });
  const [adminAccessModalOpen, setAdminAccessModalOpen] = useState(false);
  const [simulationMode, setSimulationMode] =
    useState<SimulationViewMode>('admin');
  const pricingTrackedSessionRef = useRef(false);

  const [wompiTransactionIdFromUrl, setWompiTransactionIdFromUrl] = useState<
    string | null
  >(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('id') || params.get('transaction_id') || null;
    } catch {
      return null;
    }
  });
  const [wompiAutoVerifiedMsg, setWompiAutoVerifiedMsg] = useState<
    string | null
  >(null);
  const wompiProcessedTxRef = useRef<string | null>(null);

  const [wompiReturnSuccess, setWompiReturnSuccess] = useState<boolean>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return (
        params.get('pago') === 'exitoso' ||
        Boolean(params.get('id') || params.get('transaction_id'))
      );
    } catch {
      return false;
    }
  });
  const [unsubscribeBannerMsg, setUnsubscribeBannerMsg] = useState<
    string | null
  >(null);
  const [lockedModalSection, setLockedModalSection] =
    useState<MenuSectionId | null>(null);
  const trialExpiredHandledRef = useRef(false);

  useEffect(() => {
    unlockAudioOnFirstGesture();
  }, []);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('unsubscribe') === '1') {
        const emailParam = (params.get('email') || '').trim();
        void fetch(
          `/api/public/unsubscribe?email=${encodeURIComponent(emailParam)}`
        )
          .then(async (r) => {
            const d = (await r.json().catch(() => ({}))) as {
              message?: string;
            };
            setUnsubscribeBannerMsg(
              d.message ||
                'Tu preferencia de cancelación de boletines fue registrada. Ya no recibirás correos informativos.'
            );
          })
          .catch(() => {
            setUnsubscribeBannerMsg(
              'Tu solicitud de cancelación de boletín fue registrada.'
            );
          });
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete('unsubscribe');
        cleanUrl.searchParams.delete('email');
        window.history.replaceState(
          {},
          '',
          `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`
        );
      }
    } catch {
      // Ignorar si no es posible leer searchParams
    }
  }, []);

  const handleDismissWompiBanner = useCallback(() => {
    setWompiReturnSuccess(false);
    setWompiTransactionIdFromUrl(null);
    setWompiAutoVerifiedMsg(null);
    try {
      const url = new URL(window.location.href);
      let changed = false;
      for (const key of ['pago', 'id', 'transaction_id']) {
        if (url.searchParams.has(key)) {
          url.searchParams.delete(key);
          changed = true;
        }
      }
      if (changed) {
        const nextUrl = `${url.pathname}${url.search}${url.hash}`;
        window.history.replaceState({}, '', nextUrl);
      }
    } catch {
      // Ignorar si history.replaceState no está disponible
    }
  }, []);

  useEffect(() => {
    try {
      if (adminSession) {
        localStorage.setItem(
          LOCAL_ADMIN_SESSION_KEY,
          JSON.stringify(adminSession)
        );
      } else {
        localStorage.removeItem(LOCAL_ADMIN_SESSION_KEY);
      }
    } catch {
      // Ignorar si localStorage no está disponible
    }
  }, [adminSession]);

  const standaloneAdminProfile: UserProfile | null = useMemo(() => {
    if (!adminSession) return null;
    return {
      uid: auth.currentUser?.uid || 'admin',
      email: adminSession.email || ADMIN_EMAIL,
      displayName: 'ALDAIR MERCADO NAVARRO',
      plan: 'premium',
      isPremium: true,
      subscriptionTier: 'premium_annual',
      role: 'super_admin',
      isAdmin: true,
      lastNitDigits: '27',
    };
  }, [adminSession]);

  const activeUserProfile = userProfile || standaloneAdminProfile;

  const isSuperAdmin = useMemo(
    () =>
      Boolean(
        activeUserProfile &&
          (activeUserProfile.email.toLowerCase().trim() === ADMIN_EMAIL ||
            activeUserProfile.role === 'super_admin')
      ) || Boolean(adminSession),
    [activeUserProfile, adminSession]
  );

  const isAdmin = useMemo(
    () => isSuperAdmin || isAdminAccount(activeUserProfile),
    [isSuperAdmin, activeUserProfile]
  );

  const effectiveAdminMode = isSuperAdmin && simulationMode === 'admin';

  const refreshGlobalYears = useCallback(
    async (adminOverride?: boolean) => {
      const years = await listGlobalTaxYears(adminOverride ?? isAdmin);
      const activeList =
        adminOverride ?? isAdmin ? years : years.filter((y) => y.isActive);
      const safeList =
        activeList.length > 0 ? activeList : DEFAULT_GLOBAL_TAX_YEARS;
      setGlobalTaxYears(safeList);
      const preferredYear = appConfig.activeTaxYear
        ? appConfig.activeTaxYear - 1
        : new Date().getFullYear() - 1;
      setSelectedTaxYear((prev) =>
        safeList.some((y) => y.year === prev)
          ? prev
          : safeList.some((y) => y.year === preferredYear)
            ? preferredYear
            : safeList[0].year
      );
      if (auth.currentUser) {
        const assigned = await listUserFoldersFromFirestore(
          auth.currentUser.uid
        );
        setUserAssignedFolders(assigned);
        setYearFolders(
          loadAllYearFolders(auth.currentUser.uid, safeList, assigned)
        );
      }
    },
    [isAdmin, appConfig.activeTaxYear]
  );

  useEffect(() => {
    const activeCalYear = appConfig.activeTaxYear;
    if (!activeCalYear || activeCalYear < 2024) return;
    const targetTaxableYear = activeCalYear - 1;
    if (globalTaxYears.some((y) => y.year === targetTaxableYear)) {
      setSelectedTaxYear(targetTaxableYear);
    }
  }, [appConfig.activeTaxYear, globalTaxYears]);

  const refreshAiKnowledge = useCallback(
    async (adminOverride?: boolean) => {
      const entries = await listAiKnowledgeEntries(adminOverride ?? isAdmin);
      setAiKnowledge(entries);
    },
    [isAdmin]
  );

  const refreshNews = useCallback(
    async (adminOverride?: boolean) => {
      const articles = await listPublishedNews(adminOverride ?? isAdmin);
      setRemoteNews(articles);
    },
    [isAdmin]
  );

  const refreshFaqItems = useCallback(
    async (adminOverride?: boolean) => {
      const list = await listFaqItems(adminOverride ?? isAdmin);
      setFaqItems(list);
    },
    [isAdmin]
  );

  const pushLiveNotification = useCallback(
    (payload: {
      id?: string;
      title: string;
      description: string;
      timeLabel?: string;
      targetSection?: MenuSectionId;
      triggerDesktopPush?: boolean;
    }) => {
      const item: NotificationItem = {
        id: payload.id || `live-${Date.now()}`,
        title: payload.title,
        description: payload.description,
        timeLabel: payload.timeLabel || 'Ahora',
        read: false,
        targetSection: payload.targetSection || 'inicio',
      };
      setNotifications((prev) => {
        if (prev.some((n) => n.id === item.id)) return prev;
        return [item, ...prev].slice(0, 20);
      });
      playNotificationChime();
      setLiveToast(item);
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setLiveToast(null);
      }, 6500);

      if (payload.triggerDesktopPush && typeof window !== 'undefined' && 'Notification' in window) {
        try {
          if (window.Notification.permission === 'granted') {
            new window.Notification(item.title, { body: item.description });
          } else if (window.Notification.permission === 'default') {
            void window.Notification.requestPermission().then((perm) => {
              if (perm === 'granted') {
                new window.Notification(item.title, { body: item.description });
              }
            });
          }
        } catch {
          // Navegador bloquea notificaciones en iframe sin permisos
        }
      }
    },
    []
  );

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{
        title?: string;
        description?: string;
        targetSection?: MenuSectionId;
        timeLabel?: string;
        triggerDesktopPush?: boolean;
      }>).detail;
      if (!detail?.title) return;
      pushLiveNotification({
        title: detail.title,
        description: detail.description || 'Actualización recibida en tiempo real.',
        targetSection: detail.targetSection || 'noticias',
        timeLabel: detail.timeLabel || 'En vivo',
        triggerDesktopPush: detail.triggerDesktopPush ?? true,
      });
    };
    window.addEventListener('tc-live-alert', handler);
    return () => window.removeEventListener('tc-live-alert', handler);
  }, [pushLiveNotification]);

  const refreshAppConfig = useCallback(async () => {
    const cfg = await getAppGlobalConfig();
    setAppConfig(cfg);
  }, []);

  const refreshTaxCalendars = useCallback(
    async (adminOverride?: boolean) => {
      const calendars = await listTaxCalendars(adminOverride ?? isAdmin);
      setTaxCalendars(calendars);
    },
    [isAdmin]
  );

  useEffect(() => {
    if (!adminSession) return;
    void Promise.all([
      refreshGlobalYears(true),
      refreshTaxCalendars(true),
      refreshAiKnowledge(true),
      refreshFaqItems(true),
      refreshNews(true),
      refreshAppConfig(),
    ]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminSession]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        setUserProfile(null);
        setFiscalProfile(null);
        setUserAssignedFolders([]);
        setNeedsOnboarding(false);
        try {
          if (!localStorage.getItem(LOCAL_ADMIN_SESSION_KEY)) {
            setActiveSection('inicio');
          }
        } catch {
          setActiveSection('inicio');
        }
        setAuthReady(true);
        return;
      }

      setSessionStartedAt(new Date());

      const superAdminEmailMatch =
        (firebaseUser.email || '').toLowerCase().trim() === ADMIN_EMAIL;

      let resolvedProfile: UserProfile;
      try {
        resolvedProfile = superAdminEmailMatch
          ? await syncSuperAdminUserProfile(firebaseUser)
          : await ensureUserProfile(firebaseUser);
        if (!superAdminEmailMatch) {
          resolvedProfile = await enforceTrialExpirationIfNeeded(
            resolvedProfile,
            window.location.origin
          );
        }
      } catch (err) {
        console.error('Error cargando perfil de usuario:', err);
        resolvedProfile = {
          uid: firebaseUser.uid,
          email: firebaseUser.email || '',
          displayName:
            firebaseUser.displayName ||
            (superAdminEmailMatch ? 'ALDAIR MERCADO NAVARRO' : 'Contribuyente'),
          plan: superAdminEmailMatch ? 'premium' : 'free',
          isPremium: superAdminEmailMatch,
          role: superAdminEmailMatch ? 'super_admin' : 'user',
          isAdmin: superAdminEmailMatch,
        };
      }

      const adminFlag = superAdminEmailMatch || isAdminAccount(resolvedProfile);
      setUserProfile(resolvedProfile);
      if (superAdminEmailMatch) {
        setSimulationMode('premium');
        setActiveSection((prev) => (prev === 'admin' ? 'inicio' : prev));
      } else if (!adminFlag) {
        setActiveSection((prev) => (prev === 'admin' ? 'inicio' : prev));
        void recordUserTelemetry(firebaseUser.uid, 'login');
      }

      // Reconciliar suscripción local con el estado asignado en Firestore (p. ej. por Administrador)
      const localSub = loadSubscriptionState(firebaseUser.uid);
      if (resolvedProfile.subscriptionTier) {
        const syncedSub: SubscriptionState = {
          tier: resolvedProfile.subscriptionTier,
          isPremium: resolvedProfile.subscriptionTier !== 'free',
          expiresAt: resolvedProfile.subscriptionExpiresAt,
          activatedAt: localSub.activatedAt,
          paymentMethod: localSub.paymentMethod,
        };
        setSubscription(syncedSub);
        saveSubscriptionState(firebaseUser.uid, syncedSub);
      } else {
        setSubscription(localSub);
      }

      const [years, calendars, kb, faqs, news, assigned, globalCfg] =
        await Promise.all([
          listGlobalTaxYears(adminFlag),
          listTaxCalendars(adminFlag),
          listAiKnowledgeEntries(adminFlag),
          listFaqItems(adminFlag),
          listPublishedNews(adminFlag),
          ensureDefaultUserYearFolders(firebaseUser.uid),
          getAppGlobalConfig(),
        ]);

      const visibleYears = adminFlag
        ? years
        : years.filter((y) => y.isActive);
      const finalYears =
        visibleYears.length > 0 ? visibleYears : DEFAULT_GLOBAL_TAX_YEARS;

      setGlobalTaxYears(finalYears);
      setTaxCalendars(calendars);
      setAiKnowledge(kb);
      setFaqItems(faqs);
      setRemoteNews(news);
      setUserAssignedFolders(assigned);
      setAppConfig(globalCfg);

      // Sincronizar cola de notificaciones reales + noticias recientes para el usuario
      void listUserQueueNotifications(firebaseUser.uid)
        .then((queueItems) => {
          const latestPublished = news.filter((n) => n.isPublished !== false)[0];
          const newsNotif: NotificationItem[] = latestPublished
            ? [
                {
                  id: `news-alert-${latestPublished.id}`,
                  title: `Nueva noticia: ${latestPublished.title}`,
                  description:
                    latestPublished.pocketImpact || latestPublished.summary,
                  timeLabel: 'Actualidad',
                  read: false,
                  targetSection: 'noticias',
                },
              ]
            : [];
          const combined = [...queueItems, ...newsNotif];
          if (combined.length > 0) {
            setNotifications((prev) => {
              const merged = [...combined, ...prev];
              const seen = new Set<string>();
              return merged.filter((item) => {
                if (seen.has(item.id)) return false;
                seen.add(item.id);
                return true;
              });
            });
          }
        })
        .catch(() => {});

      const preferredYear =
        globalCfg?.activeTaxYear
          ? globalCfg.activeTaxYear - 1
          : new Date().getFullYear() - 1;
      setSelectedTaxYear((prev) =>
        finalYears.some((y) => y.year === preferredYear)
          ? preferredYear
          : finalYears.some((y) => y.year === prev)
            ? prev
            : finalYears[0].year
      );
      setYearFolders(
        loadAllYearFolders(firebaseUser.uid, finalYears, assigned)
      );

      if (finalYears.some((y) => !assigned.some((a) => a.year === y.year))) {
        void ensureDefaultUserYearFolders(
          firebaseUser.uid,
          finalYears.map((y) => y.year)
        )
          .then((refreshedFolders) => {
            if (refreshedFolders.length > 0) {
              setUserAssignedFolders(refreshedFolders);
            }
          })
          .catch(() => {});
      }

      const savedFiscal = loadFiscalProfile(firebaseUser.uid);
      const hasFirestoreFiscal = Boolean(
        resolvedProfile.documentNumber ||
          resolvedProfile.lastNitDigits ||
          resolvedProfile.whatsapp ||
          resolvedProfile.city ||
          (resolvedProfile.customAlerts && resolvedProfile.customAlerts.length > 0)
      );

      if (savedFiscal || hasFirestoreFiscal) {
        const pick = (a?: string, b?: string) => (a && a.trim() ? a.trim() : (b || '').trim());
        const nameParts = (
          pick(savedFiscal?.fullName, resolvedProfile.displayName) || ''
        ).split(/\s+/);
        const mergedFiscal: FiscalProfile = {
          fullName: pick(savedFiscal?.fullName, resolvedProfile.displayName),
          firstName: pick(savedFiscal?.firstName, resolvedProfile.firstName) || nameParts[0] || '',
          lastName:
            pick(savedFiscal?.lastName, resolvedProfile.lastName) ||
            nameParts.slice(1).join(' ') ||
            '',
          documentType: savedFiscal?.documentType || resolvedProfile.documentType || 'CC',
          documentNumber: pick(savedFiscal?.documentNumber, resolvedProfile.documentNumber),
          lastNitDigits:
            pick(savedFiscal?.lastNitDigits, resolvedProfile.lastNitDigits) ||
            pick(savedFiscal?.documentNumber, resolvedProfile.documentNumber)
              .replace(/[^0-9]/g, '')
              .slice(-2),
          email: pick(savedFiscal?.email, resolvedProfile.email),
          phone: pick(savedFiscal?.phone, resolvedProfile.phone),
          whatsapp: pick(savedFiscal?.whatsapp, resolvedProfile.whatsapp),
          address: pick(savedFiscal?.address, resolvedProfile.address),
          department: pick(savedFiscal?.department, resolvedProfile.department),
          city: pick(savedFiscal?.city, resolvedProfile.city),
          country: pick(savedFiscal?.country, resolvedProfile.country) || 'Colombia',
          ciiuCodes:
            savedFiscal?.ciiuCodes && savedFiscal.ciiuCodes.length > 0
              ? savedFiscal.ciiuCodes
              : resolvedProfile.ciiuCodes || [],
          notifyEmail: savedFiscal?.notifyEmail ?? resolvedProfile.notifyEmail ?? true,
          notifyWhatsapp:
            savedFiscal?.notifyWhatsapp ?? Boolean(resolvedProfile.notifyWhatsapp),
          newsletterOptIn:
            savedFiscal?.newsletterOptIn ?? resolvedProfile.newsletterOptIn ?? true,
          newsletterFrequency:
            savedFiscal?.newsletterFrequency ||
            resolvedProfile.newsletterFrequency ||
            'quincenal',
          taxpayerType: 'persona_natural',
          subProfiles:
            savedFiscal?.subProfiles && savedFiscal.subProfiles.length > 0
              ? savedFiscal.subProfiles
              : resolvedProfile.subProfiles || [],
          regime: 'ordinario',
          ivaPeriodicity:
            savedFiscal?.ivaPeriodicity ||
            resolvedProfile.ivaPeriodicity ||
            'bimestral',
          responsibilities:
            savedFiscal?.responsibilities && savedFiscal.responsibilities.length > 0
              ? savedFiscal.responsibilities
              : resolvedProfile.responsibilities || ['renta'],
          rutIssuedDate: pick(savedFiscal?.rutIssuedDate, resolvedProfile.rutIssuedDate),
          rutFileName: pick(savedFiscal?.rutFileName, resolvedProfile.rutPdfName),
          dataPolicyAccepted: Boolean(
            savedFiscal?.dataPolicyAccepted || resolvedProfile.dataPolicyAccepted
          ),
          dataPolicyAcceptedAt:
            savedFiscal?.dataPolicyAcceptedAt || resolvedProfile.dataPolicyAcceptedAt,
          alegraConsentAccepted: Boolean(
            savedFiscal?.alegraConsentAccepted || resolvedProfile.alegraConsentAccepted
          ),
          alegraConsentAcceptedAt:
            savedFiscal?.alegraConsentAcceptedAt ||
            resolvedProfile.alegraConsentAcceptedAt,
          alegraBillingTarget:
            savedFiscal?.alegraBillingTarget ||
            resolvedProfile.alegraBillingTarget ||
            'self',
          alegraThirdPartyName: pick(
            savedFiscal?.alegraThirdPartyName,
            resolvedProfile.alegraThirdPartyName
          ),
          alegraThirdPartyDocument: pick(
            savedFiscal?.alegraThirdPartyDocument,
            resolvedProfile.alegraThirdPartyDocument
          ),
          alegraThirdPartyEmail: pick(
            savedFiscal?.alegraThirdPartyEmail,
            resolvedProfile.alegraThirdPartyEmail
          ),
          customAlerts:
            savedFiscal?.customAlerts && savedFiscal.customAlerts.length > 0
              ? savedFiscal.customAlerts
              : resolvedProfile.customAlerts || [],
          completedObligationIds: savedFiscal?.completedObligationIds || [],
          updatedAt: savedFiscal?.updatedAt || new Date().toISOString(),
        };
        const checkReport = evaluateProfileCompleteness(mergedFiscal);
        setFiscalProfile(mergedFiscal);
        saveFiscalProfile(firebaseUser.uid, mergedFiscal);
        setNeedsOnboarding(!adminFlag && !checkReport.isComplete && !savedFiscal);
      } else {
        setFiscalProfile(null);
        setNeedsOnboarding(!adminFlag);
      }

      setAuthReady(true);
    });

    return unsubscribe;
  }, []);

  useEffect(() => {
    if (
      !userProfile ||
      !auth.currentUser ||
      !wompiTransactionIdFromUrl ||
      wompiProcessedTxRef.current === wompiTransactionIdFromUrl
    ) {
      return;
    }
    wompiProcessedTxRef.current = wompiTransactionIdFromUrl;
    const txId = wompiTransactionIdFromUrl;

    void (async () => {
      try {
        const verification = await verifyWompiTransactionApi({
          transactionId: txId,
        });
        if (!verification.verified) return;

        const annualThreshold = appConfig.annualPriceCop || 50000;
        const planTier: 'premium_monthly' | 'premium_annual' =
          (verification.amountCop ?? 0) >= annualThreshold
            ? 'premium_annual'
            : 'premium_monthly';
        const refToSave = verification.reference || verification.transactionId || txId;
        const officialWa = (appConfig.whatsappNumber || '573004267449').replace(
          /[^0-9]/g,
          ''
        );

        const res = await userConfirmWompiReturnAndActivate({
          userProfile,
          fiscalProfile: fiscalProfile || undefined,
          planTier,
          reference: refToSave,
          transactionId: verification.transactionId || txId,
          transactionStatus: verification.status,
          verifiedByWompiApi: true,
          appUrl: window.location.origin,
          adminWhatsappNumber: officialWa,
        });

        const nextSub: SubscriptionState = {
          tier: planTier,
          isPremium: true,
          paymentMethod: 'wompi',
          activatedAt: new Date().toISOString(),
          expiresAt: res.expiresAt,
          lastWompiReference: refToSave,
        };
        setSubscription(nextSub);
        saveSubscriptionState(userProfile.uid, nextSub);
        setUserProfile((prev) =>
          prev
            ? {
                ...prev,
                plan: 'premium',
                isPremium: true,
                subscriptionTier: planTier,
                subscriptionStartedAt: nextSub.activatedAt,
                subscriptionExpiresAt: res.expiresAt,
                lastPaymentId: res.paymentId,
                lastWompiReference: refToSave,
              }
            : prev
        );
        setWompiReturnSuccess(true);
        setWompiAutoVerifiedMsg(
          `Pago Wompi ${refToSave} verificado automáticamente (${planTier === 'premium_annual' ? 'Premium Anual' : 'Premium Mensual'}).`
        );
        setWompiTransactionIdFromUrl(null);
        try {
          const url = new URL(window.location.href);
          for (const key of ['pago', 'id', 'transaction_id']) {
            url.searchParams.delete(key);
          }
          window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
        } catch {
          // Ignorar error de URL
        }
        setActiveSection('inicio');
      } catch (err) {
        console.warn('Verificación automática Wompi en retorno falló:', err);
      }
    })();
  }, [
    userProfile,
    wompiTransactionIdFromUrl,
    appConfig.annualPriceCop,
    appConfig.whatsappNumber,
    fiscalProfile,
  ]);

  const effectiveSubscription: SubscriptionState = useMemo(() => {
    if (simulationMode === 'free') {
      return { tier: 'free', isPremium: false, isTrialActive: false };
    }
    if (simulationMode === 'trial_7d' || simulationMode === 'trial_15d') {
      const future = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      return {
        tier: 'trial_7d',
        isPremium: true,
        isTrialActive: true,
        trialDaysRemaining: 7,
        paymentMethod: 'Simulación Admin',
        expiresAt: future.toISOString(),
      };
    }
    if (simulationMode === 'premium') {
      const future = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
      return {
        tier: 'premium_annual',
        isPremium: true,
        paymentMethod: 'Simulación Admin',
        expiresAt: future.toISOString(),
      };
    }

    if (
      subscription.tier === 'trial_7d' ||
      subscription.tier === 'trial_15d'
    ) {
      const expMs = subscription.expiresAt ? new Date(subscription.expiresAt).getTime() : 0;
      const isExpiredNow = !expMs || Number.isNaN(expMs) || Date.now() >= expMs;
      const remaining = isExpiredNow ? 0 : Math.max(1, getSubscriptionRemainingDays(subscription.expiresAt));
      if (isExpiredNow && !isSuperAdmin) {
        return {
          tier: 'free',
          isPremium: false,
          isTrialActive: false,
          trialDaysRemaining: 0,
          expiresAt: subscription.expiresAt,
        };
      }
      return {
        ...subscription,
        isPremium: true,
        isTrialActive: true,
        trialDaysRemaining:
          remaining || (subscription.tier === 'trial_7d' ? 7 : 15),
      };
    }

    if (subscription.isPremium && subscription.expiresAt && !isSuperAdmin) {
      const paidExpMs = new Date(subscription.expiresAt).getTime();
      if (!paidExpMs || Number.isNaN(paidExpMs) || Date.now() >= paidExpMs) {
        return {
          tier: 'free',
          isPremium: false,
          expiresAt: subscription.expiresAt,
          lastWompiReference: subscription.lastWompiReference,
        };
      }
    }

    return subscription;
  }, [simulationMode, subscription, isSuperAdmin]);

  const isTrialActive = Boolean(effectiveSubscription.isTrialActive);

  const isPaidPremium =
    simulationMode === 'free' ||
    simulationMode === 'trial_7d' ||
    simulationMode === 'trial_15d'
      ? false
      : simulationMode === 'premium'
        ? true
        : (effectiveSubscription.isPremium && !isTrialActive) || isSuperAdmin;

  const effectiveIsPremium = isPaidPremium || isTrialActive;

  useEffect(() => {
    if (
      !activeUserProfile ||
      isSuperAdmin ||
      trialExpiredHandledRef.current ||
      (subscription.tier !== 'trial_7d' && subscription.tier !== 'trial_15d')
    ) {
      return;
    }
    const remaining = getSubscriptionRemainingDays(subscription.expiresAt);
    if (remaining > 0) return;

    trialExpiredHandledRef.current = true;
    const downgraded: SubscriptionState = {
      tier: 'free',
      isPremium: false,
      isTrialActive: false,
      trialDaysRemaining: 0,
      expiresAt: subscription.expiresAt,
    };
    setSubscription(downgraded);
    saveSubscriptionState(activeUserProfile.uid, downgraded);

    pushLiveNotification({
      id: `trial-expired-${activeUserProfile.uid}`,
      title: 'Tu Prueba Cortesía 7 Días ha finalizado',
      description:
        'Tu cuenta regresó al Plan Gratuito. Activa Plan Mensual ($5.000) o Anual ($50.000) para recuperar tus fechas DIAN exactas y DIDU 24/7.',
      timeLabel: 'Prueba vencida',
      targetSection: 'suscripcion',
    });

    if (activeUserProfile.email) {
      void getAdminEngineSettings()
        .then((engine) =>
          enviarCorreoAppsScript(
            {
              to: activeUserProfile.email,
              subject:
                'Tu Prueba Cortesía 7 Días en TRIBUTCALEND ha finalizado — Reactiva Premium',
              textBody: `Hola ${activeUserProfile.displayName || ''}, tu período de cortesía de 7 días con acceso 100% Premium ha terminado y tu cuenta pasó al Plan Gratuito. Activa el Plan Mensual ($5.000 COP) o Anual ($50.000 COP) para recuperar tus fechas DIAN exactas y DIDU 24/7.`,
              htmlBody: buildBrandedTributcalendEmailHtml({
                headline: 'Tu Prueba Cortesía 7 Días finalizó',
                paragraphs: [
                  `Hola ${activeUserProfile.displayName || 'contribuyente'},`,
                  'Tu período de cortesía de 7 días con acceso 100% Premium ha terminado y tu cuenta pasó al Plan Gratuito.',
                  'Para conservar tu calendario exacto DIAN, DIDU 24/7 y las 5 herramientas inteligentes, activa el Plan Mensual ($5.000 COP) o Anual ($50.000 COP).',
                ],
                badgeText: 'TRIBUTCALEND · PLAN PREMIUM',
                ctaLabel: 'Reactivar Plan Premium',
                ctaUrl: window.location.origin,
              }),
              eventType: 'trial_expirado',
            },
            engine
          )
        )
        .catch(() => {});
    }
  }, [
    activeUserProfile,
    isSuperAdmin,
    subscription.tier,
    subscription.expiresAt,
    pushLiveNotification,
  ]);

  const effectiveNews: NewsArticle[] = useMemo(() => {
    const published = remoteNews.filter((n) => n.isPublished !== false);
    return published.length > 0 ? published : DEMO_NEWS;
  }, [remoteNews]);

  const newsLockMap = useMemo(
    () => getNewsLockMap(effectiveNews, effectiveIsPremium),
    [effectiveNews, effectiveIsPremium]
  );

  const effectiveFiscalProfile: FiscalProfile = useMemo(
    () =>
      fiscalProfile || {
        fullName: activeUserProfile?.displayName || '',
        documentNumber: activeUserProfile?.documentNumber || '',
        lastNitDigits: activeUserProfile?.lastNitDigits || '27',
        email: activeUserProfile?.email || '',
        phone: activeUserProfile?.phone || '',
        whatsapp: activeUserProfile?.whatsapp || '',
        notifyEmail: activeUserProfile?.notifyEmail ?? true,
        notifyWhatsapp: Boolean(activeUserProfile?.notifyWhatsapp),
        taxpayerType: activeUserProfile?.taxpayerType || 'persona_natural',
        regime: activeUserProfile?.regime || 'ordinario',
        ivaPeriodicity: activeUserProfile?.ivaPeriodicity || 'bimestral',
        responsibilities: activeUserProfile?.responsibilities || ['renta'],
        rutIssuedDate: activeUserProfile?.rutIssuedDate || '',
        dataPolicyAccepted: Boolean(activeUserProfile?.dataPolicyAccepted),
        dataPolicyAcceptedAt: activeUserProfile?.dataPolicyAcceptedAt,
        alegraConsentAccepted: activeUserProfile?.alegraConsentAccepted,
        alegraConsentAcceptedAt: activeUserProfile?.alegraConsentAcceptedAt,
        completedObligationIds: [],
        updatedAt: new Date().toISOString(),
      },
    [fiscalProfile, activeUserProfile]
  );

  const profileCompleteness = useMemo(
    () => evaluateProfileCompleteness(effectiveFiscalProfile),
    [effectiveFiscalProfile]
  );

  const calculatedDeadlines = useMemo(
    () =>
      calculateDianDeadlines(
        effectiveFiscalProfile,
        selectedTaxYear,
        new Date(),
        taxCalendars
      ),
    [effectiveFiscalProfile, selectedTaxYear, taxCalendars]
  );

  useEffect(() => {
    void getPublicUsersCount()
      .then((count) => {
        if (count > 0) setRegisteredUsersCount(count);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (appConfig.autoSyncFiscalYear !== false) {
      const autoTaxable = getAutoFiscalYears().taxableYear;
      if (globalTaxYears.some((y) => y.year === autoTaxable)) {
        setSelectedTaxYear((prev) => prev || autoTaxable);
      }
    }
  }, [appConfig.autoSyncFiscalYear, globalTaxYears]);

  useEffect(() => {
    void registerTributcalendServiceWorker();
    // Cargar configuración pública de UVT y topes editados por Admin para visitantes de la Homepage
    void fetch('/api/public/tax-config')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { ok?: boolean; config?: Partial<AppGlobalConfig> } | null) => {
        if (data?.ok && data.config && Object.keys(data.config).length > 0) {
          setAppConfig((prev) => ({ ...prev, ...data.config }));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!userProfile || !auth.currentUser || calculatedDeadlines.length === 0) {
      return;
    }
    const isEligibleForAutoAlerts =
      effectiveSubscription.isPremium ||
      effectiveSubscription.tier === 'trial_7d' ||
      userProfile.plan === 'premium' ||
      userProfile.subscriptionTier === 'trial_7d';

    // Sincronizar vencimiento con Firestore (cron_subscribers/{uid}) y motor Cron del servidor
    const primaryDeadline = calculatedDeadlines[0];
    if (primaryDeadline?.dueDateISO) {
      const hasFiledActive = Boolean(
        userProfile.declaredTaxYears?.includes(selectedTaxYear)
      );
      const subscriberPayload = {
        uid: userProfile.uid,
        email: userProfile.email,
        phone: effectiveFiscalProfile.whatsapp || userProfile.whatsapp || userProfile.phone || '',
        fullName: effectiveFiscalProfile.fullName || userProfile.displayName || 'Contribuyente',
        plan: effectiveSubscription.isPremium ? ('premium' as const) : ('free' as const),
        subscriptionTier: effectiveSubscription.tier || userProfile.subscriptionTier || 'free',
        deadlineISO: primaryDeadline.dueDateISO,
        taxYear: selectedTaxYear,
        hasFiled: hasFiledActive || Boolean(userProfile.alertsSilenced),
      };
      void syncCronSubscriberToFirestore(subscriberPayload).catch(() => {});

      void auth.currentUser
        .getIdToken()
        .then((tok) => {
          if (!tok) return;
          return fetch('/api/automation/sync-subscriber', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${tok}`,
            },
            body: JSON.stringify(subscriberPayload),
          });
        })
        .catch(() => {});
    }

    // Regla estricta: las alertas automáticas de vencimiento solo se disparan para Premium y Prueba 7 Días
    if (!isEligibleForAutoAlerts) {
      return;
    }

    void enqueueDeadlineAlertsIfNeeded({
      userProfile,
      fiscalProfile: effectiveFiscalProfile,
      deadlines: calculatedDeadlines,
      appUrl: window.location.origin,
    }).catch(() => {});
  }, [
    userProfile,
    effectiveFiscalProfile,
    calculatedDeadlines,
    effectiveSubscription.isPremium,
    effectiveSubscription.tier,
    selectedTaxYear,
  ]);

  // Motor real en tiempo real para Alertas Personalizadas del Usuario (Correo + WhatsApp + Push + Campanita)
  useEffect(() => {
    if (!activeUserProfile || !effectiveFiscalProfile.customAlerts?.length) return;
    const STORAGE_KEY = `tc_fired_custom_alerts_${activeUserProfile.uid}`;

    const checkAndFireDueAlerts = async () => {
      const now = new Date();
      let firedMap: Record<string, string> = {};
      try {
        firedMap = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') as Record<string, string>;
      } catch {
        firedMap = {};
      }

      const activeAlerts = (effectiveFiscalProfile.customAlerts || []).filter((a) => a.active);
      for (const al of activeAlerts) {
        if (!al.dateISO || !/^\d{4}-\d{2}-\d{2}$/.test(al.dateISO)) continue;
        const hhmm = al.timeHHMM && /^\d{2}:\d{2}$/.test(al.timeHHMM) ? al.timeHHMM : '09:00';
        const scheduledDt = new Date(`${al.dateISO}T${hhmm}:00`);
        if (Number.isNaN(scheduledDt.getTime())) continue;

        const diffMs = now.getTime() - scheduledDt.getTime();
        // Dispara si ya llegó la hora programada (ventana de 0 a 15 minutos) y aún no se ha disparado hoy
        const fireKey = `${al.id}_${al.dateISO}_${hhmm}`;
        if (diffMs >= 0 && diffMs <= 15 * 60 * 1000 && !firedMap[fireKey]) {
          firedMap[fireKey] = now.toISOString();
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(firedMap));
          } catch {
            // ignore storage errors
          }

          pushLiveNotification({
            id: `custom-due-${fireKey}`,
            title: `Alerta Personalizada: ${al.label}`,
            description: `Recordatorio programado para ${al.dateISO} ${hhmm} (AG ${al.taxYear}).`,
            timeLabel: 'Ahora',
            targetSection: 'calendario',
          });

          void showLocalDevicePushNotification({
            title: `TRIBUTCALEND · ${al.label}`,
            body: `Tu alerta personalizada de AG ${al.taxYear} (${al.dateISO} ${hhmm}) está activa ahora.`,
            tag: fireKey,
            url: '/',
          });

          try {
            const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : '';
            if (idToken) {
              await fetch('/api/alerts/dispatch-custom', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${idToken}`,
                },
                body: JSON.stringify({
                  alertId: al.id,
                  label: al.label,
                  message: `Hola ${effectiveFiscalProfile.fullName || 'contribuyente'}, tu alerta personalizada "${al.label}" (AG ${al.taxYear}) programada para ${al.dateISO} a las ${hhmm} se ha activado en TRIBUTCALEND.`,
                  channels: [...(al.channels || ['email']), 'push'],
                  whatsapp: effectiveFiscalProfile.whatsapp,
                  fullName: effectiveFiscalProfile.fullName,
                  wabaPhoneNumberId: appConfig.wabaPhoneNumberId,
                }),
              });
            }
          } catch {
            // El push local y la campanita ya se entregaron
          }
        }
      }
    };

    void checkAndFireDueAlerts();
    const timer = window.setInterval(() => void checkAndFireDueAlerts(), 30_000);
    return () => window.clearInterval(timer);
  }, [
    activeUserProfile,
    effectiveFiscalProfile.customAlerts,
    effectiveFiscalProfile.fullName,
    effectiveFiscalProfile.whatsapp,
    appConfig.wabaPhoneNumberId,
    pushLiveNotification,
  ]);

  // Sincronización en tiempo real de la Campanita (Firestore users/{uid}/notifications + Buzón del Servidor /api/alerts/in-app) y estado Push
  useEffect(() => {
    if (!activeUserProfile || !auth.currentUser) return;
    const uid = activeUserProfile.uid;

    // 1. Sincronizar estado actual de permisos Push y token FCM del dispositivo hacia Firestore
    void getDevicePushStatus()
      .then((st) => {
        if (auth.currentUser && uid) {
          void syncUserPushStatusToFirestore(uid, {
            pushPermissionStatus: st.permission,
            pushSubscribed: st.subscribed,
            pushDeviceLabel: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 120) : '',
            pushEndpoint: st.endpoint,
          });
          if (st.permission === 'granted') {
            void syncFcmTokenForUser({
              uid,
              email: activeUserProfile.email,
              fullName: effectiveFiscalProfile.fullName || activeUserProfile.displayName,
            }).catch(() => {});
          }
        }
      })
      .catch(() => {});

    // 2. Listener en tiempo real en Firestore users/{uid}/notifications
    const unsubFirestore = subscribeUserInAppNotifications(uid, (records) => {
      if (records.length === 0) return;
      setNotifications((prev) => {
        const byId = new Map(prev.map((n) => [n.id, n]));
        for (const rec of records) {
          const existing = byId.get(rec.id);
          byId.set(rec.id, {
            id: rec.id,
            title: rec.title,
            description: rec.body,
            timeLabel: new Date(rec.createdAtIso).toLocaleTimeString('es-CO', {
              hour: '2-digit',
              minute: '2-digit',
            }),
            read: existing ? existing.read || rec.read : rec.read,
            targetSection: rec.actionSection || 'calendario',
          });
        }
        return Array.from(byId.values()).slice(0, 40);
      });
    });

    // 3. Sincronización con el buzón del servidor /api/alerts/in-app (Cron + Admin Omnicanal)
    const fetchServerInApp = async () => {
      try {
        const idToken = await auth.currentUser?.getIdToken();
        if (!idToken) return;
        const res = await fetch('/api/alerts/in-app', {
          headers: { Authorization: `Bearer ${idToken}` },
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          items?: {
            id: string;
            title: string;
            body: string;
            read: boolean;
            createdAtISO: string;
          }[];
        };
        if (!Array.isArray(data.items) || data.items.length === 0) return;
        setNotifications((prev) => {
          const byId = new Map(prev.map((n) => [n.id, n]));
          for (const srv of data.items!) {
            const existing = byId.get(srv.id);
            byId.set(srv.id, {
              id: srv.id,
              title: srv.title,
              description: srv.body,
              timeLabel: new Date(srv.createdAtISO).toLocaleTimeString('es-CO', {
                hour: '2-digit',
                minute: '2-digit',
              }),
              read: existing ? existing.read || srv.read : srv.read,
              targetSection: 'calendario',
            });
          }
          return Array.from(byId.values()).slice(0, 40);
        });
      } catch {
        // ignore transient network errors
      }
    };

    void fetchServerInApp();
    const pollTimer = window.setInterval(() => void fetchServerInApp(), 25_000);
    return () => {
      unsubFirestore();
      window.clearInterval(pollTimer);
    };
  }, [activeUserProfile]);

  const filteredDeadlines = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return calculatedDeadlines;
    return calculatedDeadlines.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.obligationType.toLowerCase().includes(q) ||
        item.formCode.toLowerCase().includes(q) ||
        item.formattedDate.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
    );
  }, [calculatedDeadlines, searchQuery]);

  const handleOnboardingComplete = async (newFiscal: FiscalProfile) => {
    if (!activeUserProfile) return;
    saveFiscalProfile(activeUserProfile.uid, newFiscal);
    setFiscalProfile(newFiscal);
    setNeedsOnboarding(false);

    const report = evaluateProfileCompleteness(newFiscal);
    const updatedUser: UserProfile = {
      ...activeUserProfile,
      displayName: newFiscal.fullName,
      firstName: newFiscal.firstName,
      lastName: newFiscal.lastName,
      lastNitDigits: newFiscal.lastNitDigits,
      documentNumber: newFiscal.documentNumber,
      city: newFiscal.city,
      country: newFiscal.country || 'Colombia',
      phone: newFiscal.phone,
      whatsapp: newFiscal.whatsapp,
      notifyEmail: newFiscal.notifyEmail,
      notifyWhatsapp: newFiscal.notifyWhatsapp,
      rutIssuedDate: newFiscal.rutIssuedDate,
      profileCompletionPct: report.percentage,
      dataPolicyAccepted: newFiscal.dataPolicyAccepted,
      dataPolicyAcceptedAt: newFiscal.dataPolicyAcceptedAt,
      alegraConsentAccepted: newFiscal.alegraConsentAccepted,
      alegraConsentAcceptedAt: newFiscal.alegraConsentAcceptedAt,
    };
    if (userProfile) {
      setUserProfile(updatedUser);
    }

    if (auth.currentUser) {
      try {
        const trialRes = await activateTrial7dOnCompleteProfile({
          userProfile: updatedUser,
          fiscalProfile: newFiscal,
          profileCompletionPct: report.percentage,
          appUrl: window.location.origin,
        });
        if (trialRes.updatedProfile) {
          setUserProfile(trialRes.updatedProfile);
        }
        if (trialRes.activated) {
          const expDate =
            trialRes.updatedProfile?.subscriptionExpiresAt ||
            new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
          const trialSub: SubscriptionState = {
            tier: 'trial_7d',
            isPremium: true,
            isTrialActive: true,
            trialDaysRemaining: 7,
            activatedAt: new Date().toISOString(),
            expiresAt: expDate,
          };
          setSubscription(trialSub);
          saveSubscriptionState(activeUserProfile.uid, trialSub);
          pushLiveNotification({
            id: `trial-7d-${activeUserProfile.uid}`,
            title: '¡Prueba Gratuita de 7 Días Activada!',
            description:
              'Completaste tu perfil tributario al 100%. Disfruta 7 días con calendario exacto, 5 herramientas DIAN, Checklist PDF y DIDU IA.',
            timeLabel: 'Prueba 7D',
            targetSection: 'inicio',
          });
        } else if (newFiscal.notifyEmail !== false || newFiscal.notifyWhatsapp) {
          void enqueueWelcomeNotifications({
            userProfile: trialRes.updatedProfile || updatedUser,
            appUrl: window.location.origin,
            whatsappOverride: newFiscal.whatsapp,
          }).catch(() => {});
        }
      } catch (err) {
        console.warn('No se pudo sincronizar perfil en Firestore:', err);
      }
    }
  };

  const handleFiscalProfileUpdated = (updatedFiscal: FiscalProfile) => {
    if (!activeUserProfile) return;
    saveFiscalProfile(activeUserProfile.uid, updatedFiscal);
    setFiscalProfile(updatedFiscal);
  };

  const handleToggleDeadlineCompleted = (id: string) => {
    if (!activeUserProfile) return;
    const current = effectiveFiscalProfile.completedObligationIds || [];
    const exists = current.includes(id);
    const nextIds = exists
      ? current.filter((item) => item !== id)
      : [...current, id];

    const updatedFiscal: FiscalProfile = {
      ...effectiveFiscalProfile,
      completedObligationIds: nextIds,
      updatedAt: new Date().toISOString(),
    };
    saveFiscalProfile(activeUserProfile.uid, updatedFiscal);
    setFiscalProfile(updatedFiscal);
  };

  const handleUpdateFolder = (year: TaxYear, updated: TaxYearFolder) => {
    if (!activeUserProfile) return;
    const nextFolders = {
      ...yearFolders,
      [year]: updated,
    };
    setYearFolders(nextFolders);
    saveAllYearFolders(activeUserProfile.uid, nextFolders);
    if (auth.currentUser) {
      void saveUserYearFolderVault(
        activeUserProfile.uid,
        updated,
        activeUserProfile.uid,
        isAdmin
      ).catch((err) => {
        console.warn('No se pudo sincronizar carpeta anual en Firestore:', err);
      });
    }
  };

  const handleSaveDiagnostic = (
    year: TaxYear,
    diagnostic: ThresholdDiagnosticSaved
  ) => {
    if (!activeUserProfile) return;
    const nextFolders = saveDiagnosticToYearFolder(
      activeUserProfile.uid,
      yearFolders,
      year,
      diagnostic
    );
    setYearFolders(nextFolders);
  };

  const handleAddRentaToCalendar = () => {
    if (!activeUserProfile) return;
    if (effectiveFiscalProfile.responsibilities.includes('renta')) return;
    const nextFiscal: FiscalProfile = {
      ...effectiveFiscalProfile,
      responsibilities: [...effectiveFiscalProfile.responsibilities, 'renta'],
      updatedAt: new Date().toISOString(),
    };
    saveFiscalProfile(activeUserProfile.uid, nextFiscal);
    setFiscalProfile(nextFiscal);
  };

  const handleMarkDeclarationFiled = useCallback(
    (
      year: TaxYear,
      opts?: {
        outcome?: DeclarationFilingOutcome;
        formNumber?: string;
        filingDate?: string;
        filedOnTime?: boolean;
      }
    ) => {
      if (!activeUserProfile) return;
      const folder = yearFolders[year];
      if (folder) {
        const filedDateStr = opts?.filingDate || new Date().toISOString().slice(0, 10);
        const updatedDecls = folder.declarations.map((d) =>
          d.formCode.includes('210') ||
          d.formCode.includes('260') ||
          d.formCode.toLowerCase().includes('renta') ||
          folder.declarations.length === 1
            ? {
                ...d,
                status: 'Presentada' as const,
                filingDate: filedDateStr,
                formNumber: opts?.formNumber || d.formNumber,
              }
            : d
        );
        const updatedFolder: TaxYearFolder = {
          ...folder,
          declarations: updatedDecls,
        };
        const nextFolders = { ...yearFolders, [year]: updatedFolder };
        setYearFolders(nextFolders);
        saveAllYearFolders(activeUserProfile.uid, nextFolders);
        if (auth.currentUser) {
          void saveUserYearFolderVault(
            activeUserProfile.uid,
            updatedFolder,
            activeUserProfile.uid,
            isAdmin
          ).catch((err) => {
            console.warn('No se pudo sincronizar declaración presentada:', err);
          });
        }
      }

      const yearDeadlines = calculateDianDeadlines(
        effectiveFiscalProfile,
        year,
        new Date(),
        taxCalendars
      );
      const completedSet = new Set(
        effectiveFiscalProfile.completedObligationIds || []
      );
      for (const dl of yearDeadlines) {
        completedSet.add(dl.id);
      }
      const nextFiscal: FiscalProfile = {
        ...effectiveFiscalProfile,
        completedObligationIds: Array.from(completedSet),
        updatedAt: new Date().toISOString(),
      };
      saveFiscalProfile(activeUserProfile.uid, nextFiscal);
      setFiscalProfile(nextFiscal);

      const resolvedOutcome: DeclarationFilingOutcome = opts?.outcome || 'a_tiempo';
      const resolvedOnTime =
        opts?.filedOnTime !== undefined ? opts.filedOnTime : resolvedOutcome === 'a_tiempo';
      const outcomePayload = {
        outcome: resolvedOutcome,
        filingDate: opts?.filingDate || new Date().toISOString().slice(0, 10),
        formNumber: opts?.formNumber || '',
        filedOnTime: resolvedOnTime,
      };

      const optimisticYears = Array.from(
        new Set([...(activeUserProfile.declaredTaxYears || []), year])
      ).sort((a, b) => a - b);
      const optimisticOutcomes = {
        ...(activeUserProfile.declarationOutcomes || {}),
        [year]: {
          ...outcomePayload,
          updatedAtIso: new Date().toISOString(),
        },
      };
      setUserProfile((prev) =>
        prev
          ? {
              ...prev,
              declaredTaxYears: optimisticYears,
              declarationOutcomes: optimisticOutcomes,
            }
          : prev
      );

      if (auth.currentUser) {
        const report = evaluateProfileCompleteness(nextFiscal);
        void syncFiscalProfileToFirestore(
          activeUserProfile.uid,
          nextFiscal,
          report.percentage
        ).catch(() => {});

        void markTaxYearAsDeclared(
          activeUserProfile.uid,
          activeUserProfile.declaredTaxYears || [],
          year,
          outcomePayload,
          activeUserProfile.declarationOutcomes
        ).then(({ declaredTaxYears, declarationOutcomes }) => {
          setUserProfile((prev) =>
            prev ? { ...prev, declaredTaxYears, declarationOutcomes } : prev
          );
        });
      }

      const outcomeText =
        resolvedOutcome === 'a_tiempo'
          ? 'Cumplimiento a tiempo (sin sanción)'
          : resolvedOutcome === 'sin_sancion'
            ? 'Presentada sin sanción'
            : 'Presentada con sanción de extemporaneidad';

      pushLiveNotification({
        title: `¡Declaración AG ${year} marcada como Presentada!`,
        description: `${outcomeText}. Las alertas automáticas para este año fueron detenidas. Si la marcaste por error, puedes reactivarlas en cualquier momento.`,
        timeLabel: 'Cumplida',
        targetSection: 'declaraciones',
      });
    },
    [
      activeUserProfile,
      yearFolders,
      isAdmin,
      effectiveFiscalProfile,
      taxCalendars,
      pushLiveNotification,
    ]
  );

  const handleSilenceAlerts = useCallback(
    (year: TaxYear) => {
      if (!activeUserProfile) return;
      const nextSilencedYears = Array.from(
        new Set([...(activeUserProfile.alertsSilencedYears || []), year])
      ).sort((a, b) => a - b);
      setUserProfile((prev) =>
        prev
          ? {
              ...prev,
              alertsSilenced: true,
              alertsSilencedAt: new Date().toISOString(),
              alertsSilencedYears: nextSilencedYears,
            }
          : prev
      );
      if (auth.currentUser) {
        void silenceUserAlerts(
          activeUserProfile.uid,
          year,
          activeUserProfile.alertsSilencedYears || []
        ).catch(() => {});
      }
      pushLiveNotification({
        title: `Alertas pausadas para AG ${year}`,
        description:
          'Has silenciado temporalmente tus alertas automáticas. Puedes reactivarlas cuando desees desde el inicio.',
        timeLabel: 'Pausadas',
        targetSection: 'inicio',
      });
    },
    [activeUserProfile, pushLiveNotification]
  );

  const handleReactivateAlerts = useCallback(
    (year: TaxYear) => {
      if (!activeUserProfile) return;
      const yearDeadlines = calculateDianDeadlines(
        effectiveFiscalProfile,
        year,
        new Date(),
        taxCalendars
      );
      const yearIds = new Set(yearDeadlines.map((d) => d.id));
      const nextCompleted = (effectiveFiscalProfile.completedObligationIds || []).filter(
        (id) => !yearIds.has(id)
      );
      const nextFiscal: FiscalProfile = {
        ...effectiveFiscalProfile,
        completedObligationIds: nextCompleted,
        updatedAt: new Date().toISOString(),
      };
      saveFiscalProfile(activeUserProfile.uid, nextFiscal);
      setFiscalProfile(nextFiscal);

      const nextDeclaredYears = (activeUserProfile.declaredTaxYears || []).filter(
        (y) => y !== year
      );
      const nextSilencedYears = (activeUserProfile.alertsSilencedYears || []).filter(
        (y) => y !== year
      );
      const nextOutcomes = { ...(activeUserProfile.declarationOutcomes || {}) };
      delete nextOutcomes[year];

      setUserProfile((prev) =>
        prev
          ? {
              ...prev,
              declaredTaxYears: nextDeclaredYears,
              alertsSilenced: false,
              alertsSilencedYears: nextSilencedYears,
              declarationOutcomes: nextOutcomes,
            }
          : prev
      );

      if (auth.currentUser) {
        const report = evaluateProfileCompleteness(nextFiscal);
        void syncFiscalProfileToFirestore(
          activeUserProfile.uid,
          nextFiscal,
          report.percentage
        ).catch(() => {});
        void reactivateUserAlerts(
          activeUserProfile.uid,
          year,
          activeUserProfile.declaredTaxYears || [],
          activeUserProfile.alertsSilencedYears || [],
          activeUserProfile.declarationOutcomes
        ).catch(() => {});
      }

      pushLiveNotification({
        title: `Alertas automáticas reactivadas (AG ${year})`,
        description:
          'Tu radar preventivo DIAN por WhatsApp y Correo Electrónico vuelve a estar activo para protegerte de sanciones.',
        timeLabel: 'Reactivadas',
        targetSection: 'inicio',
      });
    },
    [activeUserProfile, effectiveFiscalProfile, taxCalendars, pushLiveNotification]
  );

  const handleUpdateCustomAlerts = useCallback(
    (nextAlerts: CustomUserAlert[]) => {
      if (!activeUserProfile || !effectiveFiscalProfile) return;
      const updatedFiscal: FiscalProfile = {
        ...effectiveFiscalProfile,
        customAlerts: nextAlerts.slice(0, 20),
        updatedAt: new Date().toISOString(),
      };
      setFiscalProfile(updatedFiscal);
      saveFiscalProfile(activeUserProfile.uid, updatedFiscal);
      setUserProfile((prev) =>
        prev ? { ...prev, customAlerts: updatedFiscal.customAlerts } : prev
      );
      if (auth.currentUser) {
        const report = evaluateProfileCompleteness(updatedFiscal);
        void syncFiscalProfileToFirestore(
          activeUserProfile.uid,
          updatedFiscal,
          report.percentage
        ).catch(() => {});
      }
      pushLiveNotification({
        title: 'Alertas personalizadas actualizadas',
        description: `Tienes ${nextAlerts.length} alerta(s) adicional(es) programada(s) en tu cuenta TRIBUTCALEND.`,
        timeLabel: 'Ahora',
        targetSection: 'inicio',
      });
    },
    [activeUserProfile, effectiveFiscalProfile, pushLiveNotification]
  );

  const handleActivatePlan = (nextSub: SubscriptionState) => {
    if (!activeUserProfile) return;
    setSubscription(nextSub);
    saveSubscriptionState(activeUserProfile.uid, nextSub);
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch {
      // Ignorar si no había sesión Firebase Auth activa
    }
    try {
      localStorage.removeItem(LOCAL_ADMIN_SESSION_KEY);
    } catch {
      // Ignorar error de almacenamiento
    }
    setUserProfile(null);
    setAdminSession(null);
    setSimulationMode('admin');
    setFiscalProfile(null);
    setUserAssignedFolders([]);
    setNeedsOnboarding(false);
    setActiveSection('inicio');
    setSearchQuery('');
    setMobileMenuOpen(false);
  };

  const handleToggleRecommendation = (id: string) => {
    setRecommendations((prev) =>
      prev.map((rec) =>
        rec.id === id ? { ...rec, completed: !rec.completed } : rec
      )
    );
  };

  const handleMarkNotificationRead = (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
    if (activeUserProfile?.uid && id.startsWith('inapp_')) {
      void markUserInAppNotificationRead(activeUserProfile.uid, id);
    }
    if (auth.currentUser && id.startsWith('inapp-')) {
      void auth.currentUser
        .getIdToken()
        .then((tok) =>
          fetch(`/api/alerts/in-app/${encodeURIComponent(id)}`, {
            method: 'PATCH',
            headers: { Authorization: `Bearer ${tok}` },
          })
        )
        .catch(() => {});
    }
  };

  const handleToggleNotificationRead = (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: !n.read } : n))
    );
  };

  const handleMarkAllNotificationsRead = () => {
    setNotifications((prev) => {
      prev.forEach((n) => {
        if (!n.read && activeUserProfile?.uid && n.id.startsWith('inapp_')) {
          void markUserInAppNotificationRead(activeUserProfile.uid, n.id);
        }
        if (!n.read && auth.currentUser && n.id.startsWith('inapp-')) {
          void auth.currentUser
            .getIdToken()
            .then((tok) =>
              fetch(`/api/alerts/in-app/${encodeURIComponent(n.id)}`, {
                method: 'PATCH',
                headers: { Authorization: `Bearer ${tok}` },
              })
            )
            .catch(() => {});
        }
      });
      return prev.map((n) => ({ ...n, read: true }));
    });
  };

  const disabledModules = effectiveAdminMode
    ? []
    : appConfig.disabledModules || [];

  const LOCKED_FREE_SECTIONS: MenuSectionId[] = useMemo(
    () => [
      'calendario',
      'vencimientos',
      'documentos',
      'declaraciones',
      'inteligencia',
      'debo-declarar',
      'asistente-ia',
      'planeador',
    ],
    []
  );

  const navigateSafely = useCallback(
    (sec: MenuSectionId) => {
      if (sec === 'admin' && !isSuperAdmin) return;
      if (sec === 'admin') {
        setSimulationMode('admin');
      }
      if (
        !effectiveIsPremium &&
        !effectiveAdminMode &&
        LOCKED_FREE_SECTIONS.includes(sec)
      ) {
        setLockedModalSection(sec);
        return;
      }
      setActiveSection(sec);
    },
    [effectiveIsPremium, effectiveAdminMode, isSuperAdmin, LOCKED_FREE_SECTIONS]
  );

  const isFreeGateBlocked =
    !effectiveIsPremium &&
    !effectiveAdminMode &&
    LOCKED_FREE_SECTIONS.includes(activeSection);

  const safeSection: MenuSectionId =
    (activeSection === 'admin' && !isSuperAdmin) ||
    (!effectiveAdminMode && disabledModules.includes(activeSection)) ||
    isFreeGateBlocked
      ? 'inicio'
      : activeSection;

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [safeSection]);

  useEffect(() => {
    if (
      authReady &&
      safeSection === 'suscripcion' &&
      activeUserProfile &&
      !isAdmin &&
      !pricingTrackedSessionRef.current
    ) {
      pricingTrackedSessionRef.current = true;
      void recordUserTelemetry(activeUserProfile.uid, 'pricing_view');
    }
  }, [authReady, safeSection, activeUserProfile, isAdmin]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-white hero-lavender-aura flex flex-col items-center justify-center p-6">
        <div className="h-12 w-12 rounded-2xl border-4 border-[#F4EEFF] border-t-[#5b21b6] animate-spin" />
        <p className="mt-4 text-sm font-semibold text-[#17133F]">
          Cargando TRIBUTCALEND...
        </p>
      </div>
    );
  }

  if (!activeUserProfile) {
    return (
      <AuthPage
        wompiReturnSuccess={wompiReturnSuccess}
        maintenanceMode={Boolean(appConfig.maintenanceMode)}
        maintenanceMessage={appConfig.maintenanceMessage}
        allowNewRegistrations={appConfig.allowNewRegistrations !== false}
        appConfig={appConfig}
        newsArticles={effectiveNews}
        globalTaxYears={globalTaxYears}
        taxCalendars={taxCalendars}
        registeredUsersCount={registeredUsersCount}
        onAuthenticated={() => setActiveSection('inicio')}
        onAdminAccessAuthenticated={(token, email) => {
          setAdminSession({ token, email });
          setSimulationMode('admin');
          setActiveSection('admin');
        }}
      />
    );
  }

  // Bloqueo de acceso por suspensión individual del usuario o Modo Mantenimiento global (no aplica a Admin)
  if (!isAdmin && activeUserProfile.accessStatus === 'suspended') {
    return (
      <div className="min-h-screen bg-white flex flex-col justify-between p-6">
        <header className="max-w-3xl w-full mx-auto flex items-center justify-between">
          <Logo />
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="tc-btn-3d-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
          >
            <LogOut className="h-3.5 w-3.5 text-[#4C1D95]" />
            <span>Cerrar sesión</span>
          </button>
        </header>

        <main className="max-w-lg w-full mx-auto my-auto rounded-3xl border border-[#DDD6FE] bg-white p-8 text-center shadow-xl space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F5F3FF] border border-[#DDD6FE] text-[#4C1D95]">
            <Ban className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-bold text-[#0F172A]">
            Acceso pausado por Administración
          </h1>
          <p className="text-sm text-[#334155] leading-relaxed">
            {userProfile?.accessNote ||
              'Tu cuenta presenta una restricción temporal de acceso. Comunícate con nuestro equipo de soporte TRIBUTCALEND para validar y reactivar tu ingreso.'}
          </p>
          <p className="text-xs font-semibold text-[#4C1D95]">
            Soporte: {appConfig.supportEmail}
          </p>
        </main>

        <footer className="max-w-3xl w-full mx-auto flex items-center justify-between text-xs text-[#64748B]">
          <span>TRIBUTCALEND · Gestión Tributaria Inteligente</span>
          <span>Soporte: {appConfig.supportEmail}</span>
        </footer>
      </div>
    );
  }

  if (!isAdmin && appConfig.maintenanceMode) {
    return (
      <div className="min-h-screen bg-white flex flex-col justify-between p-6">
        <header className="max-w-3xl w-full mx-auto flex items-center justify-between">
          <Logo logoUrl={appConfig.logoUrl} />
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="tc-btn-3d-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
          >
            <LogOut className="h-3.5 w-3.5 text-[#4C1D95]" />
            <span>Cerrar sesión</span>
          </button>
        </header>

        <main className="max-w-lg w-full mx-auto my-auto rounded-3xl border border-[#DDD6FE] bg-white p-8 text-center shadow-xl space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F5F3FF] border border-[#DDD6FE] text-[#4C1D95]">
            <Wrench className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-bold text-[#17133F]">
            Plataforma en mantenimiento programado
          </h1>
          <p className="text-sm text-[#5E5A80] leading-relaxed">
            {appConfig.maintenanceMessage ||
              'Estamos actualizando calendarios y mejoras tributarias en TRIBUTCALEND. Muy pronto volverá a estar disponible para todos los contribuyentes.'}
          </p>
        </main>

        <footer className="max-w-3xl w-full mx-auto flex items-center justify-between text-xs text-[#5E5A80]">
          <span>TRIBUTCALEND · Gestión Tributaria Inteligente</span>
          <button
            type="button"
            onClick={() => setAdminAccessModalOpen(true)}
            className="inline-flex items-center gap-1 text-[11px] font-medium hover:text-[#321080]"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Acceso Administrador</span>
          </button>
        </footer>

        <AdminAccessModal
          open={adminAccessModalOpen}
          onClose={() => setAdminAccessModalOpen(false)}
          onAdminTokenSuccess={(token, email) => {
            setAdminSession({ token, email });
            setActiveSection('admin');
          }}
          onGoogleAdminSuccess={() => setActiveSection('admin')}
        />
      </div>
    );
  }

  const displayUserProfile: UserProfile = {
    ...activeUserProfile,
    displayName: effectiveFiscalProfile.fullName || activeUserProfile.displayName,
    lastNitDigits:
      effectiveFiscalProfile.lastNitDigits || activeUserProfile.lastNitDigits,
    plan: effectiveIsPremium ? 'premium' : 'free',
    isPremium: effectiveIsPremium,
  };

  const currentYearDecls = yearFolders[selectedTaxYear]?.declarations ?? [];
  const filedDeclarationsCount = currentYearDecls.filter(
    (d) => d.status === 'Presentada'
  ).length;

  const nextPendingDeadline =
    calculatedDeadlines.find((d) => d.status === 'pendiente') ||
    calculatedDeadlines[0] ||
    null;

  // Ventana estrictamente obligatoria al 100% si el perfil no está completo (solo contribuyentes)
  const shouldShowProfileGateModal =
    !isAdmin && (needsOnboarding || !profileCompleteness.isComplete);

  const navOrder: { id: MenuSectionId; label: string }[] = [
    { id: 'inicio', label: 'Inicio' },
    { id: 'calendario', label: 'Vencimientos' },
    { id: 'declaraciones', label: 'Mis Declaraciones' },
    { id: 'documentos', label: 'Checklist Documentos' },
    { id: 'inteligencia', label: 'Herramientas' },
    { id: 'asistente-ia', label: 'Asistente DIDU' },
    { id: 'noticias', label: 'Noticias' },
    { id: 'conocimiento', label: 'Conocimiento' },
    { id: 'suscripcion', label: 'Planes' },
    { id: 'ayuda', label: 'Ayuda' },
    { id: 'quienes-somos', label: 'Nosotros' },
    { id: 'contacto', label: 'Cita Contador' },
    { id: 'configuracion', label: 'Configuración' },
  ].filter(
    (s) => effectiveAdminMode || !disabledModules.includes(s.id)
  ) as { id: MenuSectionId; label: string }[];

  const currentNavIdx = navOrder.findIndex(
    (item) =>
      item.id === safeSection ||
      (safeSection === 'vencimientos' && item.id === 'calendario') ||
      (safeSection === 'debo-declarar' && item.id === 'inteligencia')
  );
  const prevSectionItem =
    currentNavIdx > 0 ? navOrder[currentNavIdx - 1] : null;
  const nextSectionItem =
    currentNavIdx >= 0 && currentNavIdx < navOrder.length - 1
      ? navOrder[currentNavIdx + 1]
      : null;

  return (
    <div className="min-h-[100dvh] bg-white text-[#17133F]">
      <Topbar
        userProfile={displayUserProfile}
        subscription={effectiveSubscription}
        sessionStartedAt={sessionStartedAt}
        isAdmin={effectiveAdminMode}
        isSuperAdmin={isSuperAdmin}
        simulationMode={simulationMode}
        onChangeSimulationMode={(mode) => {
          setSimulationMode(mode);
          if (mode === 'admin') {
            setActiveSection('admin');
          } else {
            setActiveSection('inicio');
          }
        }}
        profileCompletionPct={profileCompleteness.percentage}
        logoUrl={appConfig.logoUrl}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        notifications={notifications}
        onMarkNotificationRead={handleMarkNotificationRead}
        onToggleNotificationRead={handleToggleNotificationRead}
        onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
        onTriggerTestNotification={() =>
          pushLiveNotification({
            title: 'Alerta de prueba en tiempo real',
            description:
              'Tus notificaciones en vivo de vencimientos DIAN, noticias y alertas tempranas (<180d) están funcionando correctamente.',
            timeLabel: 'Prueba OK',
            targetSection: 'calendario',
            triggerDesktopPush: true,
          })
        }
        onNavigate={navigateSafely}
        onLogout={handleLogout}
        onToggleMobileMenu={() => setMobileMenuOpen((prev) => !prev)}
      />

      <div className="pt-14 lg:pt-16 min-h-[100dvh] flex bg-white">
        <main className="flex-1 min-w-0 px-3.5 sm:px-6 lg:px-8 py-5 sm:py-6 pb-20 lg:pb-8 bg-white flex flex-col justify-between">
          <div className="max-w-6xl w-full mx-auto space-y-6">
            {unsubscribeBannerMsg && (
              <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-4 py-3 flex items-center justify-between gap-3 text-xs text-[#2E1065]">
                <span className="font-semibold">{unsubscribeBannerMsg}</span>
                <button
                  type="button"
                  onClick={() => setUnsubscribeBannerMsg(null)}
                  className="rounded-lg px-2 py-1 font-bold hover:bg-white"
                >
                  Cerrar
                </button>
              </div>
            )}

            {/* Enfoque exclusivo Personas Naturales Colombia y Exterior */}
            {!effectiveAdminMode && (
              <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF]/80 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#4C1D95]">
                <span className="font-semibold">
                  TRIBUTCALEND · Plataforma especializada en{' '}
                  <strong>Personas Naturales del Régimen Ordinario</strong> en Colombia y en el exterior.
                </span>
              </div>
            )}
            {isSuperAdmin && simulationMode !== 'admin' && (
              <div className="rounded-2xl border border-[#8B5CF6] bg-[#F5F3FF] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
                <div className="flex items-center gap-2.5 text-xs text-[#2E1065]">
                  <ShieldCheck className="h-4 w-4 text-[#4C1D95] shrink-0" />
                  <span>
                    <strong>
                      Modo Simulación{' '}
                      {simulationMode === 'free'
                        ? 'Cliente Gratis ($0)'
                        : simulationMode === 'trial_7d' ||
                            simulationMode === 'trial_15d'
                          ? 'Prueba Cortesía 7D'
                          : 'Cliente Premium ($5.000/$50.000)'}
                      :
                    </strong>{' '}
                    estás validando la experiencia exacta del contribuyente sin salir de tu sesión administrativa.
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSimulationMode('free')}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold border transition-colors ${
                      simulationMode === 'free'
                        ? 'border-[#4C1D95] bg-[#4C1D95] text-white'
                        : 'border-[#DDD6FE] bg-white text-[#0F172A] hover:bg-white'
                    }`}
                  >
                    Simular Cliente Gratis
                  </button>
                  <button
                    type="button"
                    onClick={() => setSimulationMode('trial_7d')}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold border transition-colors ${
                      simulationMode === 'trial_7d' ||
                      simulationMode === 'trial_15d'
                        ? 'border-[#6D28D9] bg-[#6D28D9] text-white'
                        : 'border-[#DDD6FE] bg-white text-[#0F172A] hover:bg-white'
                    }`}
                  >
                    Simular Prueba 7D
                  </button>
                  <button
                    type="button"
                    onClick={() => setSimulationMode('premium')}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold border transition-colors ${
                      simulationMode === 'premium'
                        ? 'border-[#2E1065] bg-[#2E1065] text-white'
                        : 'border-[#DDD6FE] bg-white text-[#0F172A] hover:bg-white'
                    }`}
                  >
                    Simular Cliente Premium
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSimulationMode('admin');
                      setActiveSection('admin');
                    }}
                    className="tc-btn-3d inline-flex items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-bold whitespace-nowrap"
                  >
                    <span>Vista Admin</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
            {/* Mensaje elegante de agradecimiento tras retorno exitoso desde Wompi (?pago=exitoso) */}
            {wompiReturnSuccess && (
              <div
                role="status"
                className="relative overflow-hidden rounded-3xl border border-[#8B5CF6] bg-gradient-to-r from-[#F5F3FF] via-white to-[#F5F3FF] p-5 sm:p-6 shadow-md"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl tc-iridescent-surface text-white shadow-md">
                      <Sparkles className="h-5 w-5" />
                    </div>
                    <div className="space-y-1">
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#4C1D95]">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Pago registrado en Wompi Colombia</span>
                      </div>
                      <h2 className="text-base sm:text-lg font-bold text-[#0F172A]">
                        {wompiAutoVerifiedMsg
                          ? '¡Pago Verificado y Acceso Premium Activo!'
                          : '¡Gracias por mejorar tu experiencia en TRIBUTCALEND!'}
                      </h2>
                      <p className="text-xs sm:text-sm text-[#334155] leading-relaxed max-w-2xl">
                        {wompiAutoVerifiedMsg ||
                          'Tu comprobante de Wompi está siendo verificado automáticamente para activar tu acceso Premium en TRIBUTCALEND.'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setActiveSection('suscripcion')}
                      className="tc-btn-3d inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold whitespace-nowrap"
                    >
                      <span>Ver mi suscripción</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={handleDismissWompiBanner}
                      aria-label="Cerrar mensaje de pago exitoso"
                      className="tc-btn-3d-secondary inline-flex items-center gap-1 rounded-xl px-3.5 py-2.5 text-xs font-semibold"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Entendido</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Aviso global configurable desde Administración */}
            {appConfig.bannerEnabled && appConfig.bannerText.trim().length > 0 && (
              <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-4 py-3 flex items-center gap-3 text-xs text-[#2E1065]">
                <Megaphone className="h-4 w-4 text-[#4C1D95] shrink-0" />
                <span className="font-medium">{appConfig.bannerText}</span>
              </div>
            )}

            {/* Banner global de avance obligatorio cuando el perfil está incompleto */}
            {!profileCompleteness.isComplete && !isAdmin && (
              <div className="rounded-2xl border border-[#8B5CF6] bg-[#F5F3FF] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white border border-[#DDD6FE] text-[#4C1D95]">
                    <AlertTriangle className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs sm:text-sm font-bold text-[#0F172A]">
                        Avance de tu perfil tributario obligatorio:{' '}
                        <span className="font-tabular text-[#4C1D95]">
                          {profileCompleteness.percentage}%
                        </span>
                      </p>
                    </div>
                    <p className="mt-0.5 text-xs text-[#334155]">
                      Completa los requisitos pendientes para asegurar tus fechas DIAN y desbloquear 7 días gratis:{' '}
                      <strong>
                        {profileCompleteness.missingFields.join(', ')}
                      </strong>
                      .
                    </p>
                    <div className="mt-2 h-1.5 w-full max-w-md rounded-full bg-white border border-[#DDD6FE] overflow-hidden">
                      <div
                        className="h-full rounded-full tc-iridescent-surface transition-all"
                        style={{ width: `${profileCompleteness.percentage}%` }}
                      />
                    </div>
                  </div>
                </div>

                {safeSection !== 'configuracion' ? (
                  <button
                    type="button"
                    onClick={() => setActiveSection('configuracion')}
                    className="tc-btn-3d inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold whitespace-nowrap shrink-0"
                  >
                    <span>Completar perfil ahora</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#4C1D95] shrink-0">
                    <CheckCircle2 className="h-4 w-4" />
                    Editando abajo
                  </span>
                )}
              </div>
            )}

            {safeSection === 'inicio' && (
              <AppStatusBanners
                userProfile={displayUserProfile}
                deadlines={calculatedDeadlines as Array<{ title?: string; name?: string; dueDate?: string; date?: string; description?: string; hasFiled?: boolean }>}
                onGoToProfile={() => setActiveSection('configuracion')}
              />
            )}

            {safeSection === 'inicio' && (
              <DashboardPage
                currentUserUid={displayUserProfile.uid}
                fiscalProfile={effectiveFiscalProfile}
                subscription={effectiveSubscription}
                isPremium={effectiveIsPremium}
                selectedTaxYear={selectedTaxYear}
                availableYears={globalTaxYears
                  .map((y) => y.year)
                  .sort((a, b) => a - b)}
                globalTaxYears={globalTaxYears}
                taxCalendars={taxCalendars}
                appConfig={appConfig}
                allDeadlines={calculatedDeadlines}
                filteredDeadlines={filteredDeadlines}
                searchQuery={searchQuery}
                onClearSearch={() => setSearchQuery('')}
                onToggleDeadlineCompleted={handleToggleDeadlineCompleted}
                onSelectTaxYear={(yr) => {
                  setSelectedTaxYear(yr);
                  pushLiveNotification({
                    id: `tax-year-home-${yr}-${Date.now()}`,
                    title: `Vigencia activa: Año Gravable ${yr}`,
                    description: `Confirmado: tu fecha límite DIAN y tus alertas automáticas quedaron vinculadas al Año Gravable ${yr}.`,
                    timeLabel: 'Ahora',
                    targetSection: 'inicio',
                  });
                }}
                declaredTaxYears={displayUserProfile.declaredTaxYears || []}
                declarationOutcomes={displayUserProfile.declarationOutcomes}
                alertsSilenced={
                  Boolean(displayUserProfile.alertsSilenced) ||
                  (displayUserProfile.alertsSilencedYears || []).includes(selectedTaxYear)
                }
                onMarkDeclarationFiled={handleMarkDeclarationFiled}
                onSilenceAlerts={handleSilenceAlerts}
                onReactivateAlerts={handleReactivateAlerts}
                onUpdateCustomAlerts={handleUpdateCustomAlerts}
                onAskDiduOverdue={(query) => {
                  setDiduPrefillQuery(query);
                  navigateSafely('asistente-ia');
                }}
                news={effectiveNews}
                onSelectNews={setSelectedNews}
                recommendations={recommendations}
                onToggleRecommendation={handleToggleRecommendation}
                filedDeclarationsCount={filedDeclarationsCount}
                totalDeclarationsCount={currentYearDecls.length}
                onNavigate={navigateSafely}
              />
            )}

            {safeSection === 'calendario' && (
              <CalendarPage
                deadlines={calculatedDeadlines}
                fiscalProfile={effectiveFiscalProfile}
                selectedTaxYear={selectedTaxYear}
                availableYears={globalTaxYears.map((y) => y.year).sort((a, b) => a - b)}
                yearFolders={yearFolders}
                isPremium={effectiveIsPremium}
                onUpgrade={() => setActiveSection('suscripcion')}
                onSelectTaxYear={(yr) => {
                  setSelectedTaxYear(yr);
                  pushLiveNotification({
                    id: `tax-year-cal-${yr}-${Date.now()}`,
                    title: `Vigencia activa: Año Gravable ${yr}`,
                    description: `Confirmado: tus fechas DIAN y alertas automáticas quedaron vinculadas al Año Gravable ${yr}.`,
                    timeLabel: 'Ahora',
                    targetSection: 'calendario',
                  });
                }}
                onToggleDeadlineCompleted={handleToggleDeadlineCompleted}
              />
            )}

            {safeSection === 'vencimientos' && (
              <DeadlinesPage
                deadlines={filteredDeadlines}
                searchQuery={searchQuery}
                yearFolders={yearFolders}
                isPremium={effectiveIsPremium}
                onUpgrade={() => setActiveSection('suscripcion')}
                onClearSearch={() => setSearchQuery('')}
                onToggleDeadlineCompleted={handleToggleDeadlineCompleted}
              />
            )}

            {safeSection === 'noticias' && (
              <NewsPage
                articles={effectiveNews}
                isPremium={effectiveIsPremium}
                onSelectArticle={setSelectedNews}
                onNavigateUpgrade={() => setActiveSection('suscripcion')}
                onAskDidu={(q) => {
                  setDiduPrefillQuery(q);
                  navigateSafely('asistente-ia');
                }}
              />
            )}

            {safeSection === 'inteligencia' && (
              <TaxIntelligencePage
                fiscalProfile={effectiveFiscalProfile}
                selectedTaxYear={selectedTaxYear}
                globalTaxYears={globalTaxYears}
                taxCalendars={taxCalendars}
                aiKnowledge={aiKnowledge}
                appConfig={appConfig}
                isPremium={effectiveIsPremium}
                isTrialActive={isTrialActive}
                onSaveDiagnostic={handleSaveDiagnostic}
                onAddRentaToCalendar={handleAddRentaToCalendar}
                onToolOpen={(toolId) => {
                  if (activeUserProfile && !isAdmin) {
                    void recordUserTelemetry(
                      activeUserProfile.uid,
                      'tool_open',
                      toolId
                    );
                  }
                }}
                onUpgrade={() => setActiveSection('suscripcion')}
                onOpenContact={(prefillTopic) => {
                  if (prefillTopic) setContactPrefillTopic(prefillTopic);
                  setActiveSection('contacto');
                }}
                onOpenChecklist={() => setActiveSection('documentos')}
              />
            )}

            {safeSection === 'asistente-ia' && (
              <AsistenteTributarioIaPage
                fiscalProfile={effectiveFiscalProfile}
                selectedTaxYear={selectedTaxYear}
                globalTaxYears={globalTaxYears}
                taxCalendars={taxCalendars}
                aiKnowledge={aiKnowledge}
                appConfig={appConfig}
                isPremium={effectiveIsPremium}
                isTrialActive={isTrialActive}
                prefillQuery={diduPrefillQuery}
                onClearPrefillQuery={() => setDiduPrefillQuery('')}
                onUpgrade={() => setActiveSection('suscripcion')}
                onOpenContact={(summary) => {
                  if (summary) setContactPrefillTopic(summary);
                  setActiveSection('contacto');
                }}
              />
            )}

            {safeSection === 'debo-declarar' && (
              <ShouldIDeclarePage
                selectedTaxYear={selectedTaxYear}
                globalTaxYears={globalTaxYears}
                taxCalendars={taxCalendars}
                fiscalProfile={effectiveFiscalProfile}
                appConfig={appConfig}
                onSaveDiagnostic={handleSaveDiagnostic}
                onAddRentaToCalendar={handleAddRentaToCalendar}
                onOpenContact={(prefillTopic) => {
                  if (prefillTopic) setContactPrefillTopic(prefillTopic);
                  setActiveSection('contacto');
                }}
              />
            )}

            {safeSection === 'declaraciones' && (
              <DeclarationsPage
                userProfile={displayUserProfile}
                fiscalProfile={effectiveFiscalProfile}
                selectedTaxYear={selectedTaxYear}
                globalTaxYears={globalTaxYears}
                userAssignedFolders={userAssignedFolders}
                isAdmin={effectiveAdminMode}
                isPremium={effectiveIsPremium}
                onUpgrade={() => setActiveSection('suscripcion')}
                onSelectTaxYear={(yr) => {
                  setSelectedTaxYear(yr);
                  pushLiveNotification({
                    id: `tax-year-decl-${yr}-${Date.now()}`,
                    title: `Declaración activa: Año Gravable ${yr}`,
                    description: `Confirmado: seleccionaste la declaración del Año Gravable ${yr}. Tus alertas automáticas están sincronizadas con esta vigencia.`,
                    timeLabel: 'Ahora',
                    targetSection: 'declaraciones',
                  });
                }}
                folders={yearFolders}
                onUpdateFolder={handleUpdateFolder}
                onOpenContact={() => setActiveSection('contacto')}
                onOpenAdminYears={() => effectiveAdminMode && setActiveSection('admin')}
              />
            )}

            {safeSection === 'documentos' && (
              <DocumentsPage
                userProfile={displayUserProfile}
                fiscalProfile={effectiveFiscalProfile}
                selectedTaxYear={selectedTaxYear}
                globalTaxYears={globalTaxYears}
                userAssignedFolders={userAssignedFolders}
                isAdmin={effectiveAdminMode}
                isPremium={effectiveIsPremium}
                appConfig={appConfig}
                onUpgrade={() => setActiveSection('suscripcion')}
                onSelectTaxYear={(yr) => {
                  setSelectedTaxYear(yr);
                  pushLiveNotification({
                    id: `tax-year-docs-${yr}-${Date.now()}`,
                    title: `Soportes activos: Año Gravable ${yr}`,
                    description: `Vigencia ${yr} confirmada para tu checklist y alertas automáticas DIAN.`,
                    timeLabel: 'Ahora',
                    targetSection: 'documentos',
                  });
                }}
                folders={yearFolders}
                onUpdateFolder={handleUpdateFolder}
                onProfileUpdated={setUserProfile}
                onOpenContact={() => setActiveSection('contacto')}
              />
            )}

            {safeSection === 'suscripcion' && (
              <SubscriptionPage
                subscription={effectiveSubscription}
                userProfile={displayUserProfile}
                fiscalProfile={effectiveFiscalProfile}
                appConfig={appConfig}
                wompiReturnSuccess={wompiReturnSuccess}
                wompiTransactionIdFromUrl={wompiTransactionIdFromUrl}
                onVerifiedRedirectHome={() => {
                  handleDismissWompiBanner();
                  setActiveSection('inicio');
                }}
                onActivatePlan={handleActivatePlan}
                onProfileUpdated={setUserProfile}
                onOpenContact={(topicPrefill) => {
                  if (topicPrefill) setContactPrefillTopic(topicPrefill);
                  setActiveSection('contacto');
                }}
              />
            )}

            <WelcomeTourModal onOpenTraining={() => navigateSafely('conocimiento')} />
          {safeSection === 'debo-declarar' && <MustDeclarePage isPremium={isPaidPremium} isTrial={isTrialActive} isAdmin={isAdmin} userName={fiscalProfile?.fullName || ''} userDocumentId={fiscalProfile?.documentNumber || ''} />}
        {safeSection === 'planeador' && <TaxPlannerPage isAdmin={isAdmin} />}
          {safeSection === 'conocimiento' && (
              <div className="space-y-8">
<TrainingCenterPage />
<KnowledgeCenterPage
                aiKnowledge={aiKnowledge}
                selectedTaxYear={selectedTaxYear}
                globalTaxYears={globalTaxYears}
                onOpenAssistant={() => navigateSafely('asistente-ia')}
                onOpenTools={() => navigateSafely('inteligencia')}
                onAskDidu={(q) => {
                  setDiduPrefillQuery(q);
                  navigateSafely('asistente-ia');
                }}
              />
</div>
            )}

            {safeSection === 'ayuda' && (
              <HelpCenterPage
                faqItems={faqItems}
                onOpenContact={() => setActiveSection('contacto')}
              />
            )}

            {safeSection === 'quienes-somos' && (
              <AboutUsPage
                appConfig={appConfig}
                onOpenContact={() => setActiveSection('contacto')}
                onUpgrade={() => setActiveSection('suscripcion')}
              />
            )}

            {safeSection === 'contacto' && (
              <ContactAccountantPage
                userProfile={displayUserProfile}
                fiscalProfile={effectiveFiscalProfile}
                appConfig={appConfig}
                isPremium={effectiveIsPremium}
                prefillTopic={contactPrefillTopic}
              />
            )}

            {safeSection === 'configuracion' && (
              <SettingsPage
                userProfile={displayUserProfile}
                fiscalProfile={effectiveFiscalProfile}
                onProfileUpdated={setUserProfile}
                onFiscalProfileUpdated={handleFiscalProfileUpdated}
                onLogout={handleLogout}
              />
            )}

            {safeSection === 'admin' && isSuperAdmin && (
              <AdminPage
                currentAdmin={displayUserProfile}
                adminBearerToken={adminSession?.token || null}
                globalTaxYears={globalTaxYears}
                taxCalendars={taxCalendars}
                aiKnowledge={aiKnowledge}
                newsArticles={remoteNews}
                faqItems={faqItems}
                appConfig={appConfig}
                simulationMode={simulationMode}
                onChangeSimulationMode={(mode) => {
                  setSimulationMode(mode);
                  if (mode === 'admin') {
                    setActiveSection('admin');
                  } else {
                    setActiveSection('inicio');
                  }
                }}
                onRefreshGlobalYears={() => refreshGlobalYears(true)}
                onRefreshTaxCalendars={() => refreshTaxCalendars(true)}
                onRefreshAiKnowledge={() => refreshAiKnowledge(true)}
                onRefreshFaqItems={() => refreshFaqItems(true)}
                onRefreshNews={() => refreshNews(true)}
                onRefreshAppConfig={refreshAppConfig}
                onSwitchToClientPreview={() => {
                  setSimulationMode('free');
                  setActiveSection('inicio');
                }}
                onExitAdminMode={
                  adminSession
                    ? () => {
                        setAdminSession(null);
                        setSimulationMode('admin');
                        setActiveSection('inicio');
                      }
                    : undefined
                }
              />
            )}

            {/* Navegación Inteligente Anterior / Siguiente */}
            {safeSection !== 'admin' && (prevSectionItem || nextSectionItem) && (
              <nav
                aria-label="Navegación entre módulos"
                className="flex items-center justify-between gap-3 pt-4 border-t border-[#E2E8F0]"
              >
                {prevSectionItem ? (
                  <button
                    type="button"
                    onClick={() => navigateSafely(prevSectionItem.id)}
                    className="tc-btn-3d-secondary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Anterior: {prevSectionItem.label}</span>
                  </button>
                ) : (
                  <span />
                )}
                {nextSectionItem && (
                  <button
                    type="button"
                    onClick={() => navigateSafely(nextSectionItem.id)}
                    className="tc-btn-3d inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold"
                  >
                    <span>Siguiente: {nextSectionItem.label}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </nav>
            )}
          </div>

          <footer className="max-w-6xl w-full mx-auto mt-8 pt-5 pb-2 border-t border-[#E2E8F0] flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#64748B]">
            <span>TRIBUTCALEND · Gestión Tributaria Inteligente</span>
            {effectiveAdminMode && (
              <button
                type="button"
                onClick={() => {
                  setSimulationMode('admin');
                  setActiveSection('admin');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#4C1D95] hover:text-[#2E1065] transition-colors"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Super Panel Admin</span>
              </button>
            )}
          </footer>
        </main>

        <RightSidebar
          activeSection={safeSection}
          onSelectSection={navigateSafely}
          subscription={effectiveSubscription}
          isAdmin={effectiveAdminMode}
          isSuperAdmin={isSuperAdmin}
          simulationMode={simulationMode}
          wompiMonthlyUrl={appConfig.monthlyWompiUrl}
          disabledModules={disabledModules}
          profileCompletionPct={profileCompleteness.percentage}
          onLogout={handleLogout}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />
      </div>

      <MobileBottomNav
        activeSection={safeSection}
        onSelectSection={(sec) => {
          navigateSafely(sec);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenDrawer={() => setMobileMenuOpen(true)}
      />

      {activeUserProfile && (
        <DevicePushActivationModal
          uid={activeUserProfile.uid}
          email={activeUserProfile.email}
          fullName={effectiveFiscalProfile.fullName || activeUserProfile.displayName}
          isEligiblePlan={
            effectiveSubscription.isPremium ||
            effectiveSubscription.tier === 'trial_7d' ||
            activeUserProfile.plan === 'premium' ||
            activeUserProfile.subscriptionTier === 'trial_7d'
          }
          onActivated={() =>
            pushLiveNotification({
              id: `push-activated-${Date.now()}`,
              title: 'Alertas nativas activadas en este dispositivo',
              description:
                'Ya estás conectado al motor Push de TRIBUTCALEND. Recibirás alertas automáticas de tus vencimientos DIAN.',
              timeLabel: 'Ahora',
              targetSection: 'inicio',
            })
          }
        />
      )}

      {liveToast && (
        <div
          role="status"
          className="fixed bottom-16 lg:bottom-6 left-4 right-4 sm:left-6 sm:right-auto sm:w-96 z-50 rounded-2xl border border-[#8B5CF6] bg-white p-4 shadow-[0_20px_45px_-16px_rgba(46,16,101,0.32)] animate-tc-step-enter"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#4C1D95]">
                Notificación en vivo · {liveToast.timeLabel}
              </p>
              <p className="mt-0.5 text-xs font-bold text-[#0F172A]">
                {liveToast.title}
              </p>
              <p className="mt-1 text-[11px] text-[#334155] line-clamp-2">
                {liveToast.description}
              </p>
              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    handleMarkNotificationRead(liveToast.id);
                    navigateSafely(liveToast.targetSection);
                    setLiveToast(null);
                  }}
                  className="tc-btn-3d rounded-lg px-2.5 py-1 text-[11px] font-bold"
                >
                  Abrir ahora
                </button>
                <button
                  type="button"
                  onClick={() => setLiveToast(null)}
                  className="text-[11px] font-semibold text-[#64748B] hover:text-[#0F172A]"
                >
                  Cerrar
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLiveToast(null)}
              aria-label="Cerrar notificación"
              className="rounded-lg p-1 text-[#64748B] hover:bg-[#F8FAFC]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Modal 3D RBAC estricto Plan Gratis */}
      {lockedModalSection && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/50 backdrop-blur-xs">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-lg rounded-3xl border border-[#DDD6FE] bg-white p-6 sm:p-7 shadow-2xl space-y-5 animate-tc-step-enter"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl tc-iridescent-surface text-white shadow-sm">
                  <Lock className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#4C1D95]">
                    Acceso Plan Gratuito · Módulo Protegido
                  </p>
                  <h2 className="text-lg font-extrabold text-[#0F172A]">
                    Desbloquea tu plataforma tributaria completa
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLockedModalSection(null)}
                aria-label="Cerrar aviso de suscripción"
                className="tc-btn-3d-secondary rounded-xl p-2"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs sm:text-sm text-[#334155] leading-relaxed">
              En el Plan Gratuito cuentas con tu <strong>Tablero Principal</strong>, <strong>Noticias Tributarias</strong>, <strong>Centro de Conocimiento</strong> y <strong>Soporte</strong>. Para ingresar a Calendario DIAN, Checklist PDF, Mis Declaraciones, las 5 Herramientas Inteligentes, el <strong>Planeador Fiscal</strong>, el <strong>Centro de Entrenamiento</strong> y <strong>DIDU IA</strong>, activa tu Prueba Gratuita de 7 Días o suscríbete desde $5.000 COP/mes.
            </p>

            <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] p-4 space-y-1.5 text-xs text-[#2E1065]">
              <p className="font-bold flex items-center gap-1.5">
                <Crown className="h-4 w-4 text-[#6D28D9]" />
                <span>Incluye Prueba Gratuita de 7 Días (1 sola vez)</span>
              </p>
              <p className="text-[#334155]">
                Completa tu Correo + WhatsApp (+57) + Documento en Configuración para desbloquear automáticamente 7 días sin costo.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 justify-end">
              {!activeUserProfile.trialStartedAt && (
                <button
                  type="button"
                  onClick={() => {
                    setLockedModalSection(null);
                    setActiveSection('configuracion');
                  }}
                  className="tc-btn-3d-secondary rounded-xl px-4 py-2.5 text-xs font-bold"
                >
                  Completar Perfil (7 Días Gratis)
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setLockedModalSection(null);
                  setActiveSection('suscripcion');
                }}
                className="tc-btn-3d inline-flex items-center justify-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-bold"
              >
                <Sparkles className="h-4 w-4" />
                <span>Ver Planes desde $5.000/mes</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {!effectiveAdminMode && (
        <>
          <FloatingPqrsButton
            userProfile={displayUserProfile}
            fiscalProfile={effectiveFiscalProfile}
          />
          <FloatingWhatsappButton
            userName={displayUserProfile.displayName}
            fiscalProfile={effectiveFiscalProfile}
            nextDeadline={nextPendingDeadline}
            isPremium={effectiveIsPremium}
            whatsappNumber={appConfig.whatsappNumber}
          />
          <CustomFloatingChatbot
            enabled={Boolean(appConfig.customChatbotEnabled)}
            htmlCode={appConfig.customChatbotHtml || ''}
            title={appConfig.customChatbotTitle || 'Asistente TRIBUTCALEND'}
          />
        </>
      )}

      {shouldShowProfileGateModal && (
        <FiscalOnboardingModal
          initialFullName={activeUserProfile.displayName}
          userEmail={activeUserProfile.email}
          initialNitDigits={activeUserProfile.lastNitDigits}
          existingProfile={fiscalProfile || undefined}
          completionPercentage={
            needsOnboarding ? 0 : profileCompleteness.percentage
          }
          onComplete={handleOnboardingComplete}
          onLogout={handleLogout}
        />
      )}

      <NewsModal
        article={selectedNews}
        isLocked={selectedNews ? Boolean(newsLockMap[selectedNews.id]) : false}
        onUpgrade={() => setActiveSection('suscripcion')}
        onClose={() => setSelectedNews(null)}
      />

      <AdminAccessModal
        open={adminAccessModalOpen}
        onClose={() => setAdminAccessModalOpen(false)}
        onAdminTokenSuccess={(token, email) => {
          setAdminSession({ token, email });
          setSimulationMode('admin');
          setActiveSection('admin');
        }}
        onGoogleAdminSuccess={() => {
          setSimulationMode('admin');
          setActiveSection('admin');
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
