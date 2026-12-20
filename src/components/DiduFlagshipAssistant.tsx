import { DiduProfileWizard, ACTIVITY_OPTIONS } from './DiduProfileWizard';
import { TaxProfileRecord, evaluateFilingObligation } from '../utils/taxProfileEngine';
import { DiduMarkdown } from './DiduMarkdown';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Brain,
  Check,
  Clock,
  Crown,
  FolderCheck,
  History,
  Loader2,
  Lock,
  MessageCircle,
  MessageSquare,
  PhoneCall,
  Plus,
  RotateCcw,
  Scale,
  Send,
  ShieldCheck,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Zap,
} from 'lucide-react';
import { DiduAvatar } from './DiduAvatar';
import { sendDiduFlagshipMessage, requestAiTaxDiagnosis } from '../utils/aiClient';
import { tryLocalZeroCostAnswer, saveCachedAiAnswer } from '../utils/aiCostOptimizer';
import { DIDU_TAXPAYER_PROFILES } from '../utils/diduCognitiveEngine';
import {
  DEFAULT_AI_KNOWLEDGE_BASE,
  DEFAULT_GLOBAL_TAX_YEARS,
  buildWhatsappUrl,
  calculateDianDeadlines,
  formatCOP,
} from '../utils/taxEngine';
import { UVT_2026 } from '../utils/taxIntelligence2025';
import type {
  AiChatMessage,
  AiKnowledgeEntry,
  AiTaxDiagnosisResult,
  AppGlobalConfig,
  FiscalProfile,
  GlobalTaxYearConfig,
  TaxCalendarTable,
  TaxpayerSubProfile,
  TaxYear,
} from '../types';

const INACTIVITY_LIMIT_SECONDS = 5 * 60; // 5 minutos exactos
const SESSIONS_STORAGE_KEY = 'tc_didu_studio_sessions_v2';

interface SavedDiduSession {
  id: string;
  title: string;
  updatedAt: string;
  messages: AiChatMessage[];
}

const ESCALATION_REGEX =
  /(hablar con un contador|quiero un contador|necesito un contador|no me sirvi[oó]|no entend[ií]|no me ayud[oó]|insatisfech|atenci[oó]n humana|whatsapp|asesor humano|contador p[uú]blico|mal[oa] respuesta)/i;

function highlightFiguresAndBold(text: string) {
  // Split first by **bold**, then inside non-bold highlight $COP, UVT and % figures in royal purple tabular bold
  const boldParts = text.split(/(\*\*[^*]+\*\*)/g);
  return boldParts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      const inner = part.slice(2, -2);
      const isMonetary = /(\$[\d.,]+|\b[\d.,]+\s*UVT\b|\b\d+(?:[.,]\d+)?%)/i.test(
        inner
      );
      return (
        <strong
          key={`b-${idx}`}
          className={
            isMonetary
              ? 'font-tabular font-extrabold text-[#6D28D9]'
              : 'font-bold text-[#0F172A]'
          }
        >
          {inner}
        </strong>
      );
    }

    const figureParts = part.split(
      /(\$[\d.,]+(?:\s*COP)?|\b[\d.,]+\s*UVT\b|\b\d+(?:[.,]\d+)?%)/gi
    );
    return figureParts.map((fp, fIdx) => {
      if (
        /^(\$[\d.,]+(?:\s*COP)?|\b[\d.,]+\s*UVT\b|\b\d+(?:[.,]\d+)?%)$/i.test(
          fp
        )
      ) {
        return (
          <span
            key={`f-${idx}-${fIdx}`}
            className="font-tabular font-extrabold text-[#6D28D9]"
          >
            {fp}
          </span>
        );
      }
      return <span key={`t-${idx}-${fIdx}`}>{fp}</span>;
    });
  });
}

function renderRichText(text: string) {
  const lines = text.split('\n');
  return (
    <div className="space-y-2 tc-justified-ai">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={idx} className="h-1" />;
        }
        const isBullet =
          trimmed.startsWith('- ') ||
          trimmed.startsWith('• ') ||
          trimmed.startsWith('* ');
        if (isBullet) {
          return (
            <div key={idx} className="flex items-start gap-2.5 pl-1 text-left">
              <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#6D28D9] shrink-0" />
              <span className="tc-justified-ai flex-1">
                {highlightFiguresAndBold(trimmed.slice(2))}
              </span>
            </div>
          );
        }
        const isHeading = /^#{1,3}\s+/.test(trimmed);
        if (isHeading) {
          return (
            <h4
              key={idx}
              className="text-xs sm:text-sm font-extrabold text-[#2E1065] pt-1 text-left"
            >
              {highlightFiguresAndBold(trimmed.replace(/^#{1,3}\s+/, ''))}
            </h4>
          );
        }
        return (
          <p key={idx} className="tc-justified-ai">
            {highlightFiguresAndBold(line)}
          </p>
        );
      })}
    </div>
  );
}

const FLAGSHIP_QUICK_CHIPS = [
  {
    label: '¿Debo declarar renta este año?',
    query:
      'Según mi perfil y los topes vigentes en Colombia, ¿cómo verifico si debo declarar renta y cuál es mi fecha límite?',
  },
  {
    label: '¿Qué es deducible y qué no?',
    query:
      'Explícame según mi ocupación qué gastos son deducibles legalmente en mi Declaración de Renta Persona Natural y cuáles NO son deducibles.',
  },
  {
    label: 'Dependientes Ley 2388/2025 + 1% FE',
    query:
      'Explícame cómo combinar dependientes económicos (72 UVT · Ley 2388/2025 hasta 25 años) y el 1% de Factura Electrónica fuera del 40%.',
  },
  {
    label: 'Reducir sanción Art. 640',
    query:
      '¿Cuándo aplica la sanción mínima de 10 UVT y cómo aplico la reducción del 50% o 75% del Art. 640 E.T.?',
  },
] as const;

const STRATEGY_BENEFITS = [
  {
    id: 'afc_fvp',
    title: 'Aportes voluntarios AFC / FVP',
    articleRef: 'Art. 126-1 / 126-4 E.T.',
  },
  {
    id: 'intereses_vivienda',
    title: 'Intereses crédito hipotecario',
    articleRef: 'Art. 119 E.T.',
  },
  {
    id: 'medicina_prepagada',
    title: 'Medicina prepagada y pólizas salud',
    articleRef: 'Art. 387 E.T.',
  },
  {
    id: 'dependientes',
    title: 'Dependientes económicos',
    articleRef: 'Art. 387 & 336-5 · Ley 2388/2025',
  },
  {
    id: 'factura_electronica_1pct',
    title: 'Deducción 1% Factura Electrónica',
    articleRef: 'Art. 336 Num. 5 E.T.',
  },
  {
    id: 'exencion_25',
    title: 'Exención 25% rentas de trabajo',
    articleRef: 'Art. 206 Num. 10 E.T.',
  },
];

function loadSavedSessions(): SavedDiduSession[] {
  try {
    const raw = localStorage.getItem(SESSIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedDiduSession[]).slice(0, 12) : [];
  } catch {
    return [];
  }
}

function saveSessionsToStorage(sessions: SavedDiduSession[]) {
  try {
    localStorage.setItem(
      SESSIONS_STORAGE_KEY,
      JSON.stringify(sessions.slice(0, 12))
    );
  } catch {
    // ignore quota errors
  }
}

export interface DiduFlagshipAssistantProps {
  fiscalProfile: FiscalProfile;
  selectedTaxYear: TaxYear;
  globalTaxYears: GlobalTaxYearConfig[];
  taxCalendars?: TaxCalendarTable[];
  aiKnowledge: AiKnowledgeEntry[];
  appConfig?: AppGlobalConfig;
  isPremium?: boolean;
  isTrialActive?: boolean;
  prefillQuery?: string;
  onClearPrefillQuery?: () => void;
  onUpgrade?: () => void;
  onOpenContact: (escalationSummary?: string) => void;
}

export function DiduFlagshipAssistant({
  fiscalProfile,
  selectedTaxYear,
  globalTaxYears,
  taxCalendars = [],
  aiKnowledge,
  appConfig,
  isPremium = true,
  isTrialActive = false,
  prefillQuery = '',
  onClearPrefillQuery,
  onUpgrade,
  onOpenContact,
}: DiduFlagshipAssistantProps) {
  const yearCfg =
    globalTaxYears.find((y) => y.year === selectedTaxYear) ||
    globalTaxYears[0] ||
    DEFAULT_GLOBAL_TAX_YEARS[0];
  const uvtValue = yearCfg.uvtValue || UVT_2026;

  const calculatedDeadlines = useMemo(
    () =>
      calculateDianDeadlines(
        fiscalProfile,
        selectedTaxYear,
        new Date(),
        taxCalendars
      ),
    [fiscalProfile, selectedTaxYear, taxCalendars]
  );
  const nextDeadline =
    calculatedDeadlines.find((d) => d.status === 'pendiente') ||
    calculatedDeadlines[0];

  const [aiMode, setAiMode] = useState<'fast' | 'expert'>('fast');
  const [selectedProfiles, setSelectedProfiles] = useState<string[]>(() => {
    const mapSub: Record<TaxpayerSubProfile, string> = {
      asalariado: 'Asalariado',
      independiente: 'Independiente / Prestador de Servicios',
      comerciante: 'Comerciante',
      pensionado: 'Pensionado',
      rentista_capital: 'Rentista de Capital',
    };
    const mapped = (fiscalProfile.subProfiles || [])
      .map((sp) => mapSub[sp])
      .filter(Boolean);
    return mapped.length > 0 ? mapped : [DIDU_TAXPAYER_PROFILES[0]];
  });

  const firstName =
    fiscalProfile.firstName?.trim() ||
    fiscalProfile.fullName?.trim().split(' ')[0] ||
    'Contribuyente';

  const officialWhatsapp = appConfig?.whatsappNumber || '573004267449';
  const [showProfileWizard, setShowProfileWizard] = useState(false);
  const [showInactivityPrompt, setShowInactivityPrompt] = useState(false);
  const [showFarewell, setShowFarewell] = useState(false);
  const [profileJustConfirmed, setProfileJustConfirmed] = useState(false);
  const [savedTaxProfile, setSavedTaxProfile] = useState<TaxProfileRecord | null>(() => {
    try {
      const raw = localStorage.getItem('tributcalend_tax_profile_2025');
      return raw ? (JSON.parse(raw) as TaxProfileRecord) : null;
    } catch {
      return null;
    }
  });
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!showProfileWizard && !showFarewell) setShowInactivityPrompt(true);
    }, 120000);
    return () => window.clearTimeout(timer);
  }, [showProfileWizard, showFarewell]);

  const buildGreetingText = (name: string) => {
    const dueReminder = nextDeadline
      ? `\n\nCalendario activo AG **${selectedTaxYear}** (UVT **${formatCOP(uvtValue)}**): Tu fecha límite DIAN para los dígitos **${fiscalProfile.lastNitDigits}** es el **${nextDeadline.formattedDate}**.`
      : '';
    return (
      `¡Hola **${name}**! Qué alegría acompañarte hoy. Soy **DIDU IA**, tu asistente tributario inteligente de **TRIBUTCALEND**, diseñado exclusivamente para Personas Naturales en Colombia y en el exterior.\n\n` +
      `Para optimizar tu Declaración de Renta al máximo dentro de la ley, cuéntame:\n` +
      `- **¿Cuál es tu ocupación actual y de dónde provienen tus ingresos?** (salario, honorarios, comercio, arriendos, pensión o exterior).\n` +
      `- **¿En qué te puedo ayudar hoy?** (topes UVT, qué gastos son deducibles y cuáles no, dependientes, 1% Factura Electrónica o sanciones).${dueReminder}\n\n` +
      `Por tu seguridad y privacidad, esta conversación se cierra automáticamente tras **5 minutos** de inactividad.`
    );
  };

  const createInitialMessages = (name: string): AiChatMessage[] => [
    {
      role: 'model',
      title: 'DIDU IA · Estudio Tributario Inteligente',
      text: buildGreetingText(name),
      normRefs: ['E.T. Personas Naturales', 'Ley 2277/2022', 'Ley 2388/2025'],
      followUpSuggestions: [
        'Soy asalariado, ¿qué gastos puedo deducir legalmente y cuáles no?',
        'Trabajo independiente, ¿me conviene renta exenta 25% o costos reales?',
        '¿Cómo combino el 40%/1.340 UVT con dependientes y el 1% de Factura Electrónica?',
      ],
    },
  ];

  const [savedSessions, setSavedSessions] = useState<SavedDiduSession[]>(() =>
    loadSavedSessions()
  );
  const [activeSessionId, setActiveSessionId] = useState<string>(
    () => `sess-${Date.now()}`
  );
  const [chatHistory, setChatHistory] = useState<AiChatMessage[]>(() =>
    createInitialMessages(firstName)
  );

  // Typing / progressive reveal state for the latest AI message
  const [streamingMsgIndex, setStreamingMsgIndex] = useState<number | null>(
    null
  );
  const [streamingCharCount, setStreamingCharCount] = useState<number>(0);

  // Feedback per message index (satisfied vs escalate)
  const [messageFeedback, setMessageFeedback] = useState<
    Record<number, 'up' | 'down'>
  >({});

  // 5-minute inactivity auto-close timer
  const [secondsLeft, setSecondsLeft] = useState<number>(
    INACTIVITY_LIMIT_SECONDS
  );
  const [sessionClosedByTimeout, setSessionClosedByTimeout] = useState(false);

  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [estimatedIncomeCop, setEstimatedIncomeCop] = useState(110_000_000);
  const [selectedBenefitIds, setSelectedBenefitIds] = useState<string[]>([
    'exencion_25',
    'factura_electronica_1pct',
  ]);
  const [diagnosisLoading, setDiagnosisLoading] = useState(false);
  const [diagnosisError, setDiagnosisError] = useState<string | null>(null);
  const [diagnosisResult, setDiagnosisResult] =
    useState<AiTaxDiagnosisResult | null>(null);

  const greetingSyncedRef = useRef(false);
  const prefillHandledRef = useRef<string>('');
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  const rentaPrepPriceCop = appConfig?.rentaPrepPriceCop ?? 220000;
  const singleAppointmentPriceCop = appConfig?.singleAppointmentPriceCop ?? 75000;

  const effectiveKnowledge = useMemo(() => {
    if (aiKnowledge.length > 0) return aiKnowledge;
    return DEFAULT_AI_KNOWLEDGE_BASE.map((item, idx) => ({
      ...item,
      id: `default-kb-${idx}`,
      authorUid: 'admin',
    }));
  }, [aiKnowledge]);

  // Sync greeting name once profile finishes loading
  useEffect(() => {
    const cleanName =
      fiscalProfile.firstName?.trim() ||
      fiscalProfile.fullName.trim().split(' ')[0];
    if (!cleanName || greetingSyncedRef.current) return;
    greetingSyncedRef.current = true;
    setChatHistory((prev) => {
      if (prev.length !== 1 || prev[0]?.role !== 'model') return prev;
      return [{ ...prev[0], text: buildGreetingText(cleanName) }];
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fiscalProfile.fullName, fiscalProfile.firstName, selectedTaxYear]);

  // Persist sessions when user has sent at least 1 message
  useEffect(() => {
    const firstUserMsg = chatHistory.find((m) => m.role === 'user');
    if (!firstUserMsg) return;
    const title = firstUserMsg.text.slice(0, 48);
    setSavedSessions((prev) => {
      const next: SavedDiduSession[] = [
        {
          id: activeSessionId,
          title,
          updatedAt: new Date().toISOString(),
          messages: chatHistory,
        },
        ...prev.filter((s) => s.id !== activeSessionId),
      ].slice(0, 12);
      saveSessionsToStorage(next);
      return next;
    });
  }, [chatHistory, activeSessionId]);

  // Progressive smooth word reveal for the latest assistant reply
  useEffect(() => {
    if (streamingMsgIndex === null) return;
    const target = chatHistory[streamingMsgIndex];
    if (!target || target.role !== 'model') {
      setStreamingMsgIndex(null);
      return;
    }
    const fullLen = target.text.length;
    if (streamingCharCount >= fullLen) {
      setStreamingMsgIndex(null);
      return;
    }
    const step = Math.max(8, Math.ceil(fullLen / 45));
    const t = window.setTimeout(() => {
      setStreamingCharCount((c) => Math.min(fullLen, c + step));
    }, 22);
    return () => window.clearTimeout(t);
  }, [streamingMsgIndex, streamingCharCount, chatHistory]);

  // 5-minute inactivity auto-close timer (only active once conversation started)
  const hasUserMessages = chatHistory.some((m) => m.role === 'user');
  useEffect(() => {
    if (!isPremium || !hasUserMessages || sessionClosedByTimeout || chatLoading) {
      return;
    }
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setSessionClosedByTimeout(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isPremium, hasUserMessages, sessionClosedByTimeout, chatLoading]);

  const touchActivity = () => {
    setSecondsLeft(INACTIVITY_LIMIT_SECONDS);
    if (sessionClosedByTimeout) {
      setSessionClosedByTimeout(false);
    }
  };

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [chatHistory, chatLoading, streamingCharCount]);

  const toggleChatProfile = (label: string) => {
    touchActivity();
    setSelectedProfiles((prev) => {
      if (prev.includes(label)) {
        return prev.length > 1 ? prev.filter((p) => p !== label) : prev;
      }
      return [...prev, label];
    });
  };

  const toggleBenefit = (id: string) => {
    setSelectedBenefitIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const buildAccountantWhatsappHref = (summary?: string) =>
    buildWhatsappUrl(
      officialWhatsapp,
      `Hola TRIBUTCALEND, soy ${fiscalProfile.fullName || firstName} (Dígitos ${fiscalProfile.lastNitDigits}). Estaba conversando con DIDU IA y deseo hablar con un Contador Público con más de 6 años de experiencia. ${summary ? `Consulta: ${summary}` : ''}`
    );

  const sendQuery = async (rawQuery: string) => {
    const trimmed = rawQuery.trim();
    if (!trimmed || chatLoading) return;
    touchActivity();

    const userRequestsHuman = ESCALATION_REGEX.test(trimmed);

    const contextualPrompt =
      selectedProfiles.length > 0
        ? `[Perfil contribuyente: ${selectedProfiles.join(' + ')}] ${trimmed}`
        : trimmed;

    const userMsg: AiChatMessage = { role: 'user', text: trimmed };
    const nextHistory = [...chatHistory, userMsg];
    setChatHistory(nextHistory);
    setChatInput('');
    setChatLoading(true);

    try {
      const activeTrainingDocs = (appConfig?.trainingDocuments || [])
        .filter(
          (doc) =>
            doc.active && (doc.contentSummary?.trim() || doc.keyRules?.trim())
        )
        .map((doc) => ({
          title: doc.title,
          year: doc.year,
          category: doc.category,
          content: [doc.contentSummary, doc.keyRules]
            .filter(Boolean)
            .join('\n'),
        }));

      const cacheProfileKey =
        savedTaxProfile?.primaryActivities?.join(',') ||
        fiscalProfile?.regime ||
        'general';
      const zeroCostHit = tryLocalZeroCostAnswer(
        contextualPrompt,
        cacheProfileKey,
        selectedTaxYear
      );

      const res = zeroCostHit
        ? {
            reply: zeroCostHit.answer,
            mode: aiMode,
            normRefs:
              zeroCostHit.source === 'faq_local'
                ? ['Estatuto Tributario · Art. 592, 594-3 y 868', 'TRIBUTCALEND · Caché local (0 tokens)']
                : ['DIDU IA · Respuesta en caché local (0 tokens)'],
            modelUsed: zeroCostHit.source === 'faq_local' ? 'local-faq' : 'local-cache',
            savingsTip: undefined,
            supportDoc: undefined,
            followUpSuggestions: [] as string[],
            shouldEscalate: false,
            requiresAccountant: false,
          }
        : await sendDiduFlagshipMessage({
            message: contextualPrompt,
            mode: aiMode,
            history: chatHistory,
            fiscalProfile,
            taxYear: selectedTaxYear,
            masterPrompt: appConfig?.diduMasterPrompt,
            trainingDocuments: activeTrainingDocs,
            knowledgeBase: effectiveKnowledge.map((k) => ({
              title: k.title,
              legalReference: k.legalReference,
              summary: k.summary,
            })),
          });

      if (!zeroCostHit && res.reply) {
        saveCachedAiAnswer(
          contextualPrompt,
          cacheProfileKey,
          selectedTaxYear,
          res.reply
        );
      }

      const replyMessage: AiChatMessage = {
        role: 'model',
        title:
          res.mode === 'expert'
            ? 'DIDU IA · Análisis Experto Tributario'
            : 'DIDU IA · Respuesta Inteligente',
        text: res.reply,
        normRefs: res.normRefs,
        savingsTip: res.savingsTip,
        supportDoc: res.supportDoc,
        followUpSuggestions: res.followUpSuggestions,
        escalateToAccountant: userRequestsHuman,
        escalationSummary: userRequestsHuman
          ? `El contribuyente solicitó apoyo directo de Contador Público: "${trimmed}"`
          : undefined,
      };

      const updated = [...nextHistory, replyMessage];
      setChatHistory(updated);
      setStreamingMsgIndex(updated.length - 1);
      setStreamingCharCount(0);
    } catch {
      const fallbackMsg: AiChatMessage = {
        role: 'model',
        title: 'DIDU IA · Conexión Directa con Contador Público',
        text:
          'Para revisar tus soportes o casos especiales con precisión absoluta, puedes conectarte de inmediato por WhatsApp con un **Contador Público con más de 6 años de experiencia** de TRIBUTCALEND.',
        escalateToAccountant: true,
        escalationSummary: `Consulta tributaria: ${trimmed}`,
      };
      setChatHistory([...nextHistory, fallbackMsg]);
    } finally {
      setChatLoading(false);
    }
  };

  useEffect(() => {
    const trimmedPrefill = prefillQuery.trim();
    if (!trimmedPrefill || !isPremium) return;
    if (prefillHandledRef.current === trimmedPrefill) return;
    prefillHandledRef.current = trimmedPrefill;
    void sendQuery(trimmedPrefill);
    onClearPrefillQuery?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefillQuery, isPremium]);

  const handleSendForm = async (e: FormEvent) => {
    e.preventDefault();
    await sendQuery(chatInput);
  };

  const handleStartNewConversation = () => {
    setActiveSessionId(`sess-${Date.now()}`);
    setChatHistory(createInitialMessages(firstName));
    setMessageFeedback({});
    setStreamingMsgIndex(null);
    setSecondsLeft(INACTIVITY_LIMIT_SECONDS);
    setSessionClosedByTimeout(false);
  };

  const handleLoadSession = (sess: SavedDiduSession) => {
    setActiveSessionId(sess.id);
    setChatHistory(sess.messages);
    setMessageFeedback({});
    setStreamingMsgIndex(null);
    setSecondsLeft(INACTIVITY_LIMIT_SECONDS);
    setSessionClosedByTimeout(false);
  };

  const handleDeleteSession = (id: string) => {
    setSavedSessions((prev) => {
      const next = prev.filter((s) => s.id !== id);
      saveSessionsToStorage(next);
      return next;
    });
    if (id === activeSessionId) {
      handleStartNewConversation();
    }
  };

  const handleGenerateDiagnosis = async () => {
    if (diagnosisLoading) return;
    setDiagnosisLoading(true);
    setDiagnosisError(null);
    try {
      const selectedLabels = STRATEGY_BENEFITS.filter((b) =>
        selectedBenefitIds.includes(b.id)
      ).map((b) => b.title);

      const res = await requestAiTaxDiagnosis({
        fiscalProfile,
        taxYear: selectedTaxYear,
        estimatedAnnualIncomeCop: estimatedIncomeCop,
        selectedBenefits: selectedLabels,
        engineMode: 'external_api_with_fallback',
        uvtValueOverride: uvtValue,
        knowledgeBase: effectiveKnowledge.map((k) => ({
          title: k.title,
          legalReference: k.legalReference,
          summary: k.summary,
        })),
      });
      setDiagnosisResult(res);
    } catch (err) {
      setDiagnosisError(
        err instanceof Error
          ? err.message
          : 'No pudimos generar la estrategia tributaria en este momento.'
      );
    } finally {
      setDiagnosisLoading(false);
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="space-y-6 w-full">
      {/* HERO ESTUDIO DIDU IA CON AVATAR EXPRESIVO */}
      <section className="tc-glass-card tc-elven-gold-border rounded-3xl p-6 sm:p-8 relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5 text-center sm:text-left">
            <div className="relative shrink-0">
              <DiduAvatar
                size="lg"
                mood={
                  chatLoading
                    ? 'thinking'
                    : streamingMsgIndex !== null
                      ? 'speaking'
                      : chatInput.trim().length > 0
                        ? 'listening'
                        : 'idle'
                }
              />
              <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-gradient-to-r from-[#2E1065] to-[#6D28D9] px-3 py-0.5 text-[10px] font-extrabold text-white shadow-md">
                DIDU IA · 24/7
              </span>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#6D28D9]">
                Base Normativa Activa ({effectiveKnowledge.length} normas) · UVT AG {selectedTaxYear}: {formatCOP(uvtValue)}
              </p>
              <h1 className="tc-display-sans tc-heading-balance text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
                Hola, <span className="tc-iridescent-text">{firstName}</span>. Soy DIDU IA
              </h1>
              <p className="text-xs sm:text-sm text-[#334155] max-w-2xl leading-relaxed">
                Tu estudio conversacional de planeación tributaria para Personas Naturales en Colombia y el exterior. Conoce con precisión qué es deducible, optimiza tus impuestos dentro de la ley o conecta al instante con un Contador Público con más de 6 años de experiencia.
              </p>
            </div>
          </div>

          <div className="flex flex-col items-center lg:items-end gap-3 shrink-0">
            {/* Selector Modo Rápido vs Modo Experto Tributario */}
            <div className="inline-flex flex-wrap items-center justify-center gap-1.5 rounded-full border border-[#DDD6FE] bg-[#F5F3FF]/80 p-1.5">
              <button
                type="button"
                onClick={() => setAiMode('fast')}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition-all ${
                  aiMode === 'fast'
                    ? 'tc-btn-3d'
                    : 'text-[#334155] hover:text-[#4C1D95]'
                }`}
              >
                <Zap className="h-3.5 w-3.5" />
                <span>Modo Rápido</span>
              </button>
              <button
                type="button"
                onClick={() => setAiMode('expert')}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition-all ${
                  aiMode === 'expert'
                    ? 'tc-btn-3d'
                    : 'text-[#334155] hover:text-[#4C1D95]'
                }`}
              >
                <Brain className="h-3.5 w-3.5" />
                <span>Modo Experto Tributario</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-center lg:justify-end gap-2">
              <a
                href={buildAccountantWhatsappHref()}
                target="_blank"
                rel="noopener noreferrer"
                className="tc-btn-3d-secondary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-[#047857]"
              >
                <MessageCircle className="h-3.5 w-3.5 text-[#047857]" />
                <span>Hablar con un Contador</span>
              </a>
              <button
                type="button"
                onClick={() =>
                  onOpenContact(
                    `Cita Única con Contador Público (${formatCOP(singleAppointmentPriceCop)} COP)`
                  )
                }
                className="tc-btn-3d-secondary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-[#4C1D95]"
              >
                <PhoneCall className="h-3.5 w-3.5" />
                <span>Cita Única · {formatCOP(singleAppointmentPriceCop)}</span>
              </button>
            </div>
          </div>
        </div>

        {/* 4 Chips de Consulta Rápida */}
        <div className="mt-5 pt-4 border-t border-[#E2E8F0] flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold text-[#64748B] mr-1">
            Consultas sugeridas:
          </span>
          {FLAGSHIP_QUICK_CHIPS.map((chip) => (
            <button
              key={chip.label}
              type="button"
              disabled={!isPremium || chatLoading}
              onClick={() => void sendQuery(chip.query)}
              className="tc-btn-3d-secondary px-3.5 py-1.5 text-xs font-bold disabled:opacity-50"
            >
              {chip.label}
            </button>
          ))}
        </div>
      </section>

      {!isPremium ? (
        <div className="tc-glass-card rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 border-b border-[#E2E8F0] pb-6">
            <div className="flex items-start gap-4">
              <DiduAvatar size={64} mood="idle" />
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-1 text-[11px] font-bold text-[#4C1D95]">
                    <Lock className="h-3 w-3" />
                    <span>Disponible con Prueba 7 Días o Plan Premium</span>
                  </span>
                  {isTrialActive && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1 text-[11px] font-bold text-[#047857]">
                      Prueba 7 Días activa
                    </span>
                  )}
                </div>
                <h2 className="text-xl font-bold text-[#0F172A]">
                  Desbloquea a DIDU IA 24/7 ($5.000/mes lanzamiento o $50.000/año)
                </h2>
                <p className="text-xs sm:text-sm text-[#334155] max-w-2xl leading-relaxed">
                  Completa tu Perfil Fiscal para activar 7 días gratis 100% Premium o suscríbete al Plan Premium Mensual ($5.000 COP) para conversar ilimitadamente con DIDU IA.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              {onUpgrade && (
                <button
                  type="button"
                  onClick={onUpgrade}
                  className="tc-btn-3d min-h-[44px] inline-flex items-center gap-2 px-5 py-3 text-xs font-bold whitespace-nowrap"
                >
                  <Crown className="h-4 w-4" />
                  <span>Activar Premium ($5.000/mes)</span>
                </button>
              )}
              <a
                href={buildAccountantWhatsappHref()}
                target="_blank"
                rel="noopener noreferrer"
                className="tc-btn-3d-secondary min-h-[44px] inline-flex items-center gap-2 px-4 py-3 text-xs font-bold whitespace-nowrap text-[#047857]"
              >
                <MessageCircle className="h-4 w-4" />
                <span>WhatsApp Contador</span>
              </a>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* ESTUDIO CONVERSACIONAL FULL-WIDTH (HISTORIAL LATERAL + CHAT AI) */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
            {/* Sidebar de Historial de Conversaciones */}
            <aside className="xl:col-span-3 tc-glass-card rounded-3xl p-4 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-[#2E1065]">
                    <History className="h-4 w-4 text-[#6D28D9]" />
                    <span>Historial DIDU IA</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleStartNewConversation}
                    className="tc-btn-3d inline-flex items-center gap-1 px-3 py-1.5 text-[11px]"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Nueva</span>
                  </button>
                </div>

                {savedSessions.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#DDD6FE] bg-[#F5F3FF]/40 p-4 text-[11px] text-[#64748B] leading-relaxed">
                    Tus consultas con DIDU IA aparecerán guardadas aquí para retomarlas cuando quieras.
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-[26rem] overflow-y-auto pr-1">
                    {savedSessions.map((sess) => {
                      const isActive = sess.id === activeSessionId;
                      return (
                        <div
                          key={sess.id}
                          className={`group rounded-2xl border p-2.5 flex items-center justify-between gap-2 transition-all ${
                            isActive
                              ? 'border-[#6D28D9] bg-[#F5F3FF] text-[#2E1065]'
                              : 'border-[#E2E8F0] bg-white hover:border-[#DDD6FE]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleLoadSession(sess)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <p className="text-xs font-bold truncate">
                              {sess.title}
                            </p>
                            <p className="text-[10px] text-[#64748B] font-tabular">
                              {new Date(sess.updatedAt).toLocaleDateString('es-CO')} ·{' '}
                              {sess.messages.length} msgs
                            </p>
                          </button>
                          <button
                            type="button"
                            aria-label="Eliminar conversación"
                            onClick={() => handleDeleteSession(sess.id)}
                            className="p-1 rounded-full text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEF2F2] transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5]/60 p-3.5 space-y-2 text-[11px]">
                <p className="font-bold text-[#065F46]">
                  ¿Necesitas revisión humana?
                </p>
                <p className="text-[#334155] leading-snug">
                  Conecta directo por WhatsApp con un Contador Público con más de 6 años de experiencia.
                </p>
                <a
                  href={buildAccountantWhatsappHref()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="tc-btn-3d w-full inline-flex items-center justify-center gap-1.5 py-2 text-[11px]"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>Ir a WhatsApp Contador</span>
                </a>
              </div>
            </aside>

            {/* Consola Conversacional Principal */}
            <div className="xl:col-span-9 tc-glass-card rounded-3xl overflow-hidden flex flex-col">
              <div className="px-5 sm:px-6 py-4 bg-white border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <DiduAvatar
                    size={44}
                    mood={
                      chatLoading
                        ? 'thinking'
                        : streamingMsgIndex !== null
                          ? 'speaking'
                          : chatInput.trim().length > 0
                            ? 'listening'
                            : 'idle'
                    }
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-extrabold text-[#0F172A]">
                        Consola Conversacional DIDU IA
                      </h2>
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#DDD6FE] bg-[#F5F3FF] px-2.5 py-0.5 text-[10px] font-bold text-[#4C1D95]">
                        {aiMode === 'expert'
                          ? 'Modo Experto Tributario'
                          : 'Modo Rápido'}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#64748B]">
                      Perfil activo:{' '}
                      <strong className="text-[#4C1D95]">
                        {selectedProfiles.join(' + ')}
                      </strong>{' '}
                      · AG {selectedTaxYear} · Dígitos {fiscalProfile.lastNitDigits}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {hasUserMessages && !sessionClosedByTimeout && (
                    <span
                      title="Cierre automático por inactividad (5 minutos)"
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-tabular text-[11px] font-bold ${
                        secondsLeft <= 60
                          ? 'border-[#FCA5A5] bg-[#FEF2F2] text-[#991B1B]'
                          : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]'
                      }`}
                    >
                      <Clock className="h-3 w-3" />
                      <span>Cierre: {formatTimer(secondsLeft)}</span>
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={handleStartNewConversation}
                    className="tc-btn-3d-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Nueva consulta</span>
                  </button>
                </div>
              </div>

              {/* Selector de Ocupación / Perfil Tributario en Vivo */}
              <div className="px-5 sm:px-6 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] space-y-2">
                <p className="text-[11px] font-bold text-[#4C1D95]">
                  Tu ocupación y fuentes de ingreso activas (DIDU optimiza deducciones según tu perfil):
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {DIDU_TAXPAYER_PROFILES.map((profileLabel) => {
                    const selected = selectedProfiles.includes(profileLabel);
                    return (
                      <button
                        key={profileLabel}
                        type="button"
                        onClick={() => toggleChatProfile(profileLabel)}
                        className={`min-h-[32px] rounded-full px-3 py-1 text-[11px] font-bold border transition-all inline-flex items-center gap-1.5 ${
                          selected
                            ? 'border-[#4C1D95] bg-[#4C1D95] text-white shadow-xs'
                            : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:border-[#6D28D9]/40 hover:text-[#4C1D95]'
                        }`}
                      >
                        {selected && (
                          <Check className="h-3 w-3 shrink-0 text-[#DDD6FE]" />
                        )}
                        <span>{profileLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Hilo de mensajes */}
              <div
                ref={chatScrollRef}
                className="p-5 sm:p-6 space-y-5 max-h-[34rem] min-h-[22rem] overflow-y-auto bg-white flex-1"
              >
                {chatHistory.map((msg, index) => {
                  const isCurrentlyStreaming = streamingMsgIndex === index;
                  const visibleText = isCurrentlyStreaming
                    ? msg.text.slice(0, streamingCharCount)
                    : msg.text;
                  const fb = messageFeedback[index];

                  return (
                    <div
                      key={index}
                      className={`flex flex-col ${
                        msg.role === 'user' ? 'items-end' : 'items-start'
                      } gap-2.5`}
                    >
                      {msg.role === 'user' ? (
                        <div className="max-w-2xl rounded-3xl rounded-br-md tc-iridescent-surface px-4 py-3 text-xs sm:text-[13px] font-medium text-white shadow-sm">
                          {msg.text}
                        </div>
                      ) : (
                        <div className="w-full max-w-4xl rounded-3xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 sm:p-5 space-y-3 shadow-xs">
                          <div className="flex items-start gap-3">
                            <DiduAvatar
                              size={36}
                              mood={isCurrentlyStreaming ? 'speaking' : 'idle'}
                              showAura={isCurrentlyStreaming}
                            />
                            <div className="min-w-0 flex-1 space-y-2.5">
                              {msg.title && (
                                <h3 className="text-xs sm:text-sm font-extrabold text-[#2E1065]">
                                  {msg.title}
                                </h3>
                              )}
                              <div className="text-xs sm:text-[13.5px] text-[#0F172A] leading-relaxed">
                                <DiduMarkdown text={visibleText} />
                                {isCurrentlyStreaming && (
                                  <span className="inline-block ml-1 h-3.5 w-1.5 bg-[#6D28D9] animate-pulse align-middle rounded-full" />
                                )}
                              </div>

                              {!isCurrentlyStreaming &&
                                msg.normRefs &&
                                msg.normRefs.length > 0 && (
                                  <div className="flex flex-wrap gap-1.5 pt-1">
                                    {msg.normRefs.map((ref, rIdx) => (
                                      <span
                                        key={rIdx}
                                        className="inline-flex items-center gap-1 rounded-full border border-[#DDD6FE] bg-white px-2.5 py-0.5 text-[10px] font-bold text-[#4C1D95]"
                                      >
                                        <Scale className="h-2.5 w-2.5 shrink-0" />
                                        <span>{ref}</span>
                                      </span>
                                    ))}
                                  </div>
                                )}

                              {!isCurrentlyStreaming &&
                                (msg.savingsTip || msg.supportDoc) && (
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                                    {msg.savingsTip && (
                                      <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF]/75 p-3 text-[11px] text-[#2E1065]">
                                        <p className="font-bold flex items-center gap-1 text-[#4C1D95]">
                                          <Sparkles className="h-3 w-3 shrink-0" />
                                          <span>Tip legal de optimización:</span>
                                        </p>
                                        <p className="mt-1 leading-snug text-[#334155] tc-justified-ai">
                                          {highlightFiguresAndBold(msg.savingsTip)}
                                        </p>
                                      </div>
                                    )}
                                    {msg.supportDoc && (
                                      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-3 text-[11px] text-[#0F172A]">
                                        <p className="font-bold flex items-center gap-1 text-[#047857]">
                                          <FolderCheck className="h-3 w-3 shrink-0" />
                                          <span>Soporte documental sugerido:</span>
                                        </p>
                                        <p className="mt-1 leading-snug text-[#334155] tc-justified-ai">
                                          {msg.supportDoc}
                                        </p>
                                      </div>
                                    )}
                                  </div>
                                )}

                              {/* Escalamiento Inteligente a Contador Público vía WhatsApp */}
                              {!isCurrentlyStreaming &&
                                (msg.escalateToAccountant || fb === 'down') && (
                                  <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5]/80 p-4 flex flex-col gap-3">
                                    <div className="space-y-0.5">
                                      <p className="text-xs font-extrabold text-[#065F46] flex items-center gap-1.5">
                                        <ShieldCheck className="h-4 w-4 shrink-0" />
                                        <span>
                                          Atención Humana Directa · Contador Público con más de 6 años de experiencia
                                        </span>
                                      </p>
                                      <p className="text-[11px] text-[#334155]">
                                        {msg.escalationSummary ||
                                          'Conecta directamente por WhatsApp para revisar tu caso a profundidad o agenda tu Cita Única.'}
                                      </p>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                      <a
                                        href={buildAccountantWhatsappHref(
                                          msg.escalationSummary
                                        )}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="tc-btn-3d inline-flex items-center justify-center gap-1.5 px-4 py-2 text-[11px] font-bold whitespace-nowrap"
                                      >
                                        <MessageCircle className="h-3.5 w-3.5" />
                                        <span>Hablar con un Contador por WhatsApp</span>
                                      </a>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onOpenContact(msg.escalationSummary)
                                        }
                                        className="tc-btn-3d-secondary inline-flex items-center justify-center gap-1.5 px-4 py-2 text-[11px] font-bold whitespace-nowrap"
                                      >
                                        <PhoneCall className="h-3.5 w-3.5 text-[#6D28D9]" />
                                        <span>
                                          Agendar Cita Única (
                                          {formatCOP(singleAppointmentPriceCop)})
                                        </span>
                                      </button>
                                    </div>
                                  </div>
                                )}

                              {/* Barra compacta de satisfacción bajo cada respuesta real */}
                              {!isCurrentlyStreaming && index > 0 && (
                                <div className="pt-2 border-t border-[#E2E8F0]/80 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                  <div className="flex items-center gap-2 text-[#64748B]">
                                    <span>¿Te fue útil esta respuesta?</span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setMessageFeedback((p) => ({
                                          ...p,
                                          [index]: 'up',
                                        }))
                                      }
                                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-bold border transition-colors ${
                                        fb === 'up'
                                          ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
                                          : 'border-[#E2E8F0] bg-white hover:border-[#A7F3D0]'
                                      }`}
                                    >
                                      <ThumbsUp className="h-3 w-3" />
                                      <span>Sí</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setMessageFeedback((p) => ({
                                          ...p,
                                          [index]: 'down',
                                        }))
                                      }
                                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-bold border transition-colors ${
                                        fb === 'down'
                                          ? 'border-[#FCA5A5] bg-[#FEF2F2] text-[#991B1B]'
                                          : 'border-[#E2E8F0] bg-white hover:border-[#FCA5A5]'
                                      }`}
                                    >
                                      <ThumbsDown className="h-3 w-3" />
                                      <span>Necesito un Contador</span>
                                    </button>
                                  </div>
                                  <a
                                    href={buildAccountantWhatsappHref()}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 font-bold text-[#047857] hover:underline"
                                  >
                                    <MessageCircle className="h-3 w-3" />
                                    <span>WhatsApp Contador</span>
                                  </a>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      )}

                      {!isCurrentlyStreaming &&
                        msg.role === 'model' &&
                        msg.followUpSuggestions &&
                        msg.followUpSuggestions.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 max-w-4xl pl-1">
                            {msg.followUpSuggestions.map((sug, sIdx) => (
                              <button
                                key={sIdx}
                                type="button"
                                disabled={chatLoading || sessionClosedByTimeout}
                                onClick={() => void sendQuery(sug)}
                                className="inline-flex items-center gap-1.5 rounded-full border border-[#DDD6FE] bg-white px-3.5 py-1.5 text-[11px] font-semibold text-[#4C1D95] hover:bg-[#F5F3FF] disabled:opacity-50 text-left transition-colors"
                              >
                                <ArrowRight className="h-3 w-3 shrink-0 text-[#6D28D9]" />
                                <span>{sug}</span>
                              </button>
                            ))}
                          </div>
                        )}
                    </div>
                  );
                })}

                {chatLoading && (
                  <div className="flex justify-start">
                    <div className="inline-flex items-center gap-3 rounded-full border border-[#DDD6FE] bg-[#F5F3FF]/80 px-4 py-2.5 text-xs text-[#2E1065] shadow-xs">
                      <DiduAvatar size="xs" mood="thinking" />
                      <Loader2 className="h-4 w-4 animate-spin text-[#6D28D9]" />
                      <span>
                        DIDU IA está redactando tu análisis en{' '}
                        <strong>
                          {aiMode === 'expert'
                            ? 'Modo Experto Tributario'
                            : 'Modo Rápido'}
                        </strong>
                        ...
                      </span>
                    </div>
                  </div>
                )}

                {sessionClosedByTimeout && (
                  <div className="rounded-3xl border border-[#DDD6FE] bg-gradient-to-r from-[#F5F3FF] to-[#ECFDF5] p-5 text-center space-y-3">
                    <p className="text-sm font-extrabold text-[#2E1065]">
                      Sesión cerrada automáticamente tras 5 minutos de inactividad
                    </p>
                    <p className="text-xs text-[#334155] max-w-lg mx-auto">
                      ¡Gracias por conversar con DIDU IA, {firstName}! Tu historial quedó guardado a la izquierda. Cuando quieras volver a consultarme, inicia una nueva sesión con un clic.
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2.5">
                      <button
                        type="button"
                        onClick={handleStartNewConversation}
                        className="tc-btn-3d px-5 py-2.5 text-xs"
                      >
                        Iniciar nueva conversación
                      </button>
                      <a
                        href={buildAccountantWhatsappHref()}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="tc-btn-3d-secondary inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold text-[#047857]"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>Hablar con un Contador</span>
                      </a>
                    </div>
                  </div>
                )}
              </div>

              {showProfileWizard && (
                <div className="mb-3">
                  <DiduProfileWizard
                    taxYear={2025}
                    initialProfile={savedTaxProfile}
                    whatsappUrl={buildAccountantWhatsappHref('Revisión personalizada de mi perfil tributario AG 2025')}
                    onClose={() => setShowProfileWizard(false)}
                    onComplete={(profile) => {
                      setSavedTaxProfile(profile);
                      try {
                        localStorage.setItem('tributcalend_tax_profile_2025', JSON.stringify(profile));
                      } catch {}
                      setShowProfileWizard(false);
                      setShowFarewell(false);
                      setProfileJustConfirmed(true);
                    }}
                  />
                </div>
              )}

              {showInactivityPrompt && !showFarewell && (
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2 text-xs text-[#2E1065]">
                  <span className="font-semibold">¿Puedo ayudarte en algo más con tu declaración?</span>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowInactivityPrompt(false)}
                      className="rounded-full bg-[#4C1D95] px-2.5 py-1 text-[11px] font-semibold text-white"
                    >
                      Sí, otra consulta
                    </button>
                    <button
                      type="button"
                      onClick={() => { setShowInactivityPrompt(false); setShowFarewell(true); }}
                      className="rounded-full border border-violet-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#4C1D95]"
                    >
                      No, gracias
                    </button>
                    <a
                      href={buildAccountantWhatsappHref('No quedé conforme con la orientación automática y deseo hablar con un contador.')}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-full bg-[#059669] px-2.5 py-1 text-[11px] font-semibold text-white"
                    >
                      Hablar con Contador
                    </a>
                  </div>
                </div>
              )}

              {showFarewell && (
                <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                  <span>¡Gracias por confiar en <strong>TRIBUTCALEND</strong>! Aquí estaré cuando me necesites.</span>
                  <button
                    type="button"
                    onClick={() => setShowFarewell(false)}
                    className="rounded-full bg-[#059669] px-2.5 py-1 text-[11px] font-semibold text-white"
                  >
                    Nueva consulta
                  </button>
                </div>
              )}
              {savedTaxProfile && !showProfileWizard && (
                <div className="mb-2 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2.5 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {profileJustConfirmed
                      ? '¡Listo! Tu perfil tributario quedó configurado como: '
                      : 'Perfil activo en DIDU IA: '}
                    <strong>
                      {savedTaxProfile.primaryActivities
                        .map((id) => ACTIVITY_OPTIONS.find((o) => o.id === id)?.label || id)
                        .join(', ')}
                    </strong>
                    {profileJustConfirmed
                      ? '. Desde ahora todas mis respuestas, beneficios y estrategias se adaptarán a tu perfil.'
                      : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowProfileWizard(true)}
                    className="rounded-full border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    Editar perfil
                  </button>
                </div>
              )}
              <form
                onSubmit={handleSendForm}
                className="p-4 border-t border-[#E2E8F0] bg-white flex items-center gap-3"
              >
                <MessageSquare className="h-4 w-4 text-[#4C1D95] shrink-0 hidden sm:block" />
                <input
                  type="text"
                  disabled={chatLoading || sessionClosedByTimeout}
                  value={chatInput}
                  onChange={(e) => {
                    touchActivity();
                    setChatInput(e.target.value);
                  }}
                  placeholder={
                    sessionClosedByTimeout
                      ? 'Sesión cerrada por inactividad · Haz clic en "Iniciar nueva conversación"'
                      : 'Cuéntame tu ocupación o pregúntame sobre topes, deducciones legales, factura electrónica o sanciones...'
                  }
                  className="flex-1 min-h-[44px] rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-sm text-[#0F172A] focus:bg-white focus:border-[#6D28D9] focus:outline-none disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={
                    chatLoading || sessionClosedByTimeout || !chatInput.trim()
                  }
                  className="tc-btn-3d min-h-[44px] inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold disabled:opacity-50 whitespace-nowrap"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Enviar</span>
                </button>
              </form>
            </div>
          </div>

          {/* CONSTRUCTOR DE ESTRATEGIA TRIBUTARIA PERSONALIZADA */}
          <div className="tc-glass-card rounded-3xl p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <p className="text-xs font-bold text-[#4C1D95] flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-[#6D28D9]" />
                  <span>Constructor de Estrategia Legal con DIDU IA</span>
                </p>
                <h2 className="mt-1 text-lg font-bold text-[#0F172A]">
                  Hoja de ruta personalizada según tus ingresos y beneficios legales
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="number"
                  min={0}
                  step={2000000}
                  value={estimatedIncomeCop}
                  onChange={(e) =>
                    setEstimatedIncomeCop(
                      Math.max(0, Number(e.target.value) || 0)
                    )
                  }
                  aria-label="Ingresos anuales estimados"
                  className="min-h-[44px] font-tabular rounded-full border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-bold text-[#0F172A] w-44"
                />
                <button
                  type="button"
                  onClick={() => void handleGenerateDiagnosis()}
                  disabled={diagnosisLoading}
                  className="tc-btn-3d min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-bold disabled:opacity-60 whitespace-nowrap"
                >
                  {diagnosisLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  <span>
                    {diagnosisLoading
                      ? 'Calculando estrategia...'
                      : diagnosisResult
                        ? 'Actualizar estrategia DIDU'
                        : 'Generar Estrategia con DIDU'}
                  </span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {STRATEGY_BENEFITS.map((benefit) => {
                const active = selectedBenefitIds.includes(benefit.id);
                return (
                  <button
                    key={benefit.id}
                    type="button"
                    onClick={() => toggleBenefit(benefit.id)}
                    className={`text-left rounded-2xl border p-3.5 transition-all flex items-start gap-2.5 ${
                      active
                        ? 'border-[#6D28D9] bg-[#F5F3FF]/80'
                        : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                        active
                          ? 'border-[#4C1D95] bg-[#4C1D95] text-white'
                          : 'border-[#CBD5E1] bg-white'
                      }`}
                    >
                      {active && <Check className="h-3 w-3" />}
                    </span>
                    <div>
                      <p className="text-xs font-bold text-[#0F172A]">
                        {benefit.title}
                      </p>
                      <p className="text-[11px] text-[#4C1D95]">
                        {benefit.articleRef}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {diagnosisError && (
              <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-4 py-3 text-xs font-medium text-[#2E1065]">
                {diagnosisError}
              </div>
            )}

            {diagnosisResult && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF]/65 p-5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#4C1D95]">
                      Resultado de estrategia tributaria
                    </span>
                    <span className="rounded-full bg-white border border-[#DDD6FE] px-3 py-1 text-xs font-bold text-[#4C1D95]">
                      {diagnosisResult.optimizationScoreLabel}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-[#0F172A] leading-relaxed tc-justified-ai">
                    {highlightFiguresAndBold(diagnosisResult.executiveSummary)}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {diagnosisResult.keyStrategies.map((strat, idx) => (
                    <div
                      key={idx}
                      className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-bold text-[#0F172A]">
                          {strat.title}
                        </h3>
                        <span className="rounded-full bg-[#F5F3FF] px-2.5 py-0.5 text-[10px] font-bold text-[#4C1D95] shrink-0">
                          {strat.impact}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#334155] leading-relaxed tc-justified-ai">
                        {highlightFiguresAndBold(strat.action)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
