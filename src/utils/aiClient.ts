import {
  runDiduCognitiveChat,
  runDiduCognitiveDiagnosis,
} from './diduCognitiveEngine';
import type {
  AiChatMessage,
  AiKnowledgeEntry,
  FiscalProfile,
  RutExtractionResult,
  TaxYear,
} from '../types';

export async function analyzeRutFileWithAi(
  file: File
): Promise<RutExtractionResult> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  const fileBase64 = btoa(binary);

  const response = await fetch('/api/ai/analyze-rut', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fileBase64,
      mimeType: file.type,
      fileName: file.name,
    }),
  });

  const data = (await response.json()) as RutExtractionResult & {
    error?: string;
  };
  if (!response.ok) {
    throw new Error(
      data.error || 'No se pudo analizar el archivo RUT con Gemini.'
    );
  }

  return data;
}

export interface AiTaxChatResponse {
  reply: string;
  title?: string;
  normRefs?: string[];
  savingsTip?: string;
  supportDoc?: string;
  escalateToAccountant?: boolean;
  escalationSummary?: string;
  followUpSuggestions: string[];
  engineUsed: 'native_contadia' | 'external_api_with_fallback';
}

export async function sendAiTaxChatMessage(params: {
  message: string;
  history: AiChatMessage[];
  fiscalProfile: FiscalProfile;
  taxYear: TaxYear;
  profileLabel?: string;
  activeProfileLabels?: string[];
  uvtValueOverride?: number;
  dueDateStr?: string;
  engineMode?: 'native_contadia' | 'external_api_with_fallback';
  knowledgeBase?: Pick<
    AiKnowledgeEntry,
    'title' | 'legalReference' | 'summary'
  >[];
}): Promise<AiTaxChatResponse> {
  const mode = params.engineMode || 'native_contadia';
  const combinedProfileLabel =
    params.activeProfileLabels && params.activeProfileLabels.length > 0
      ? params.activeProfileLabels.join(' + ')
      : params.profileLabel;

  if (mode === 'native_contadia') {
    await new Promise((r) => setTimeout(r, 380));
    return runDiduCognitiveChat({
      message: params.message,
      profileLabel: combinedProfileLabel,
      fiscalProfile: params.fiscalProfile,
      taxYear: params.taxYear,
      uvtValueOverride: params.uvtValueOverride,
      dueDateStr: params.dueDateStr,
      knowledgeBase: params.knowledgeBase,
    });
  }

  try {
    const response = await fetch('/api/ai/tax-chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: params.message,
        history: params.history,
        knowledgeBase: params.knowledgeBase ?? [],
        profileContext: {
          nombre: params.fiscalProfile.fullName,
          tipo: params.fiscalProfile.taxpayerType,
          regimen: params.fiscalProfile.regime,
          ultimosDigitos: params.fiscalProfile.lastNitDigits,
          ciudad: params.fiscalProfile.city || '',
          ciiu: params.fiscalProfile.ciiuCodes || [],
          responsabilidades: params.fiscalProfile.responsibilities,
          perfilesSeleccionados: params.activeProfileLabels || (combinedProfileLabel ? [combinedProfileLabel] : []),
          anioGravable: params.taxYear,
        },
      }),
    });

    const data = (await response.json()) as {
      reply?: string;
      followUpSuggestions?: string[];
      error?: string;
    };
    if (response.ok && data.reply && data.reply.trim()) {
      const nativeEnrich = runDiduCognitiveChat({
        message: params.message,
        profileLabel: combinedProfileLabel,
        fiscalProfile: params.fiscalProfile,
        taxYear: params.taxYear,
        uvtValueOverride: params.uvtValueOverride,
        dueDateStr: params.dueDateStr,
        knowledgeBase: params.knowledgeBase,
      });
      return {
        reply: data.reply,
        title: nativeEnrich.title,
        normRefs: nativeEnrich.normRefs,
        savingsTip: nativeEnrich.savingsTip,
        supportDoc: nativeEnrich.supportDoc,
        escalateToAccountant: nativeEnrich.escalateToAccountant,
        escalationSummary: nativeEnrich.escalationSummary,
        followUpSuggestions:
          Array.isArray(data.followUpSuggestions) && data.followUpSuggestions.length > 0
            ? data.followUpSuggestions
            : nativeEnrich.followUpSuggestions,
        engineUsed: 'external_api_with_fallback',
      };
    }
  } catch {
    // Fallback silencioso al Motor Nativo Entrenado Contadia (cero errores de cuota)
  }

  return runDiduCognitiveChat({
    message: params.message,
    profileLabel: combinedProfileLabel,
    fiscalProfile: params.fiscalProfile,
    taxYear: params.taxYear,
    uvtValueOverride: params.uvtValueOverride,
    dueDateStr: params.dueDateStr,
    knowledgeBase: params.knowledgeBase,
  });
}

export interface AiNewsletterDraft {
  subject: string;
  headline: string;
  summary: string;
  bodyParagraphs: string[];
  whatsappDigest: string;
}

export async function generateAiMonthlyNewsletter(params: {
  topicHint?: string;
  taxYear: TaxYear;
  preferredModel?: string;
  knowledgeBase?: Pick<
    AiKnowledgeEntry,
    'title' | 'legalReference' | 'summary'
  >[];
}): Promise<AiNewsletterDraft> {
  const response = await fetch('/api/ai/generate-newsletter', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      topicHint: params.topicHint || '',
      taxYear: params.taxYear,
      preferredModel: params.preferredModel,
      knowledgeBase: params.knowledgeBase ?? [],
    }),
  });

  const data = (await response.json()) as Partial<AiNewsletterDraft> & {
    error?: string;
  };
  if (!response.ok) {
    throw new Error(
      data.error || 'No se pudo generar el boletín tributario con Gemini.'
    );
  }

  return {
    subject: data.subject || `Boletín Tributario TRIBUTCALEND · ${params.taxYear}`,
    headline: data.headline || 'Novedades y recordatorios DIAN del mes',
    summary: data.summary || '',
    bodyParagraphs: Array.isArray(data.bodyParagraphs)
      ? data.bodyParagraphs
      : [],
    whatsappDigest: data.whatsappDigest || '',
  };
}

export async function requestAiTaxDiagnosis(params: {
  fiscalProfile: FiscalProfile;
  taxYear: TaxYear;
  estimatedAnnualIncomeCop: number;
  selectedBenefits: string[];
  engineMode?: 'native_contadia' | 'external_api_with_fallback';
  uvtValueOverride?: number;
  knowledgeBase?: Pick<
    AiKnowledgeEntry,
    'title' | 'legalReference' | 'summary'
  >[];
}): Promise<{
  executiveSummary: string;
  optimizationScoreLabel: string;
  keyStrategies: { title: string; impact: string; action: string }[];
  complianceAlerts: string[];
}> {
  if (params.engineMode !== 'external_api_with_fallback') {
    await new Promise((r) => setTimeout(r, 350));
    return runDiduCognitiveDiagnosis(params);
  }

  try {
    const response = await fetch('/api/ai/tax-diagnosis', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: params.fiscalProfile.fullName,
        taxpayerType: params.fiscalProfile.taxpayerType,
        regime: params.fiscalProfile.regime,
        responsibilities: params.fiscalProfile.responsibilities,
        taxYear: params.taxYear,
        estimatedAnnualIncomeCop: params.estimatedAnnualIncomeCop,
        selectedBenefits: params.selectedBenefits,
        knowledgeBase: params.knowledgeBase ?? [],
      }),
    });

    const data = (await response.json()) as {
      executiveSummary?: string;
      optimizationScoreLabel?: string;
      keyStrategies?: { title: string; impact: string; action: string }[];
      complianceAlerts?: string[];
    };
    if (response.ok && data.executiveSummary) {
      return {
        executiveSummary: data.executiveSummary,
        optimizationScoreLabel: data.optimizationScoreLabel || 'Diagnóstico generado',
        keyStrategies: Array.isArray(data.keyStrategies) ? data.keyStrategies : [],
        complianceAlerts: Array.isArray(data.complianceAlerts)
          ? data.complianceAlerts
          : [],
      };
    }
  } catch {
    // Fallback automático al motor nativo Contadia
  }

  return runDiduCognitiveDiagnosis(params);
}

export interface AiGeneratedNewsItem {
  category: string;
  title: string;
  dateLabel: string;
  readTime: string;
  summary: string;
  pocketImpact?: string;
  content: string[];
  mediaType?: 'image' | 'video';
  coverImageUrl?: string;
  videoUrl?: string;
  mediaPrompt?: string;
  isPremiumOnly: boolean;
}

export async function generateAiMonthlyNewsBatch(params: {
  taxYear: TaxYear;
  focusTopic?: string;
  preferredModel?: string;
  knowledgeBase?: Pick<
    AiKnowledgeEntry,
    'title' | 'legalReference' | 'summary'
  >[];
}): Promise<AiGeneratedNewsItem[]> {
  const response = await fetch('/api/ai/generate-news-batch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      taxYear: params.taxYear,
      focusTopic: params.focusTopic || '',
      preferredModel: params.preferredModel,
      knowledgeBase: params.knowledgeBase ?? [],
    }),
  });

  const data = (await response.json()) as {
    articles?: AiGeneratedNewsItem[];
    error?: string;
  };
  if (!response.ok) {
    throw new Error(
      data.error || 'No se pudieron generar noticias tributarias con Gemini.'
    );
  }

  return Array.isArray(data.articles) ? data.articles : [];
}

export async function generateAiNewsArticle(params: {
  topic: string;
  category?: string;
  isPremiumOnly?: boolean;
  preferredModel?: string;
  knowledgeBase?: Pick<
    AiKnowledgeEntry,
    'title' | 'legalReference' | 'summary'
  >[];
}): Promise<AiGeneratedNewsItem> {
  const response = await fetch('/api/ai/generate-news-article', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      topic: params.topic,
      category: params.category || 'Actualidad DIAN',
      isPremiumOnly: params.isPremiumOnly ?? false,
      preferredModel: params.preferredModel,
      knowledgeBase: params.knowledgeBase ?? [],
    }),
  });

  const data = (await response.json()) as Partial<AiGeneratedNewsItem> & {
    error?: string;
  };
  if (!response.ok) {
    throw new Error(
      data.error || 'No se pudo redactar el artículo tributario con Gemini.'
    );
  }

  return {
    category: data.category || 'Actualidad DIAN',
    title: data.title || 'Actualidad Tributaria TRIBUTCALEND',
    dateLabel: data.dateLabel || 'Edición 2026',
    readTime: data.readTime || '4 min lectura',
    summary: data.summary || '',
    pocketImpact: data.pocketImpact || '',
    content: Array.isArray(data.content) ? data.content : [],
    mediaType: data.mediaType === 'video' ? 'video' : 'image',
    coverImageUrl: data.coverImageUrl,
    videoUrl: data.videoUrl,
    mediaPrompt: data.mediaPrompt || '',
    isPremiumOnly: Boolean(data.isPremiumOnly),
  };
}

export async function uploadNewsMediaToServer(file: File): Promise<{
  mediaUrl: string;
  mimeType: string;
}> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  const fileBase64 = btoa(binary);

  const response = await fetch('/api/media/upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fileBase64,
      mimeType: file.type,
      fileName: file.name,
    }),
  });
  const data = (await response.json()) as {
    mediaUrl?: string;
    mimeType?: string;
    error?: string;
  };
  if (!response.ok || !data.mediaUrl) {
    throw new Error(data.error || 'No se pudo cargar el archivo multimedia.');
  }
  return {
    mediaUrl: data.mediaUrl,
    mimeType: data.mimeType || file.type,
  };
}

export interface WompiTransactionVerificationResult {
  verified: boolean;
  status: string;
  transactionId: string;
  reference?: string;
  amountCop?: number;
  currency?: string;
  paymentMethodType?: string;
  environment?: string;
  message?: string;
  error?: string;
}

export async function verifyWompiTransactionApi(params: {
  transactionId: string;
  expectedAmountCop?: number;
}): Promise<WompiTransactionVerificationResult> {
  const response = await fetch('/api/wompi/verify-transaction', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      transactionId: params.transactionId,
      expectedAmountCop: params.expectedAmountCop,
    }),
  });
  const data = (await response.json()) as Partial<WompiTransactionVerificationResult>;
  return {
    verified: Boolean(data.verified),
    status: data.status || (response.ok ? 'UNKNOWN' : 'ERROR'),
    transactionId: data.transactionId || params.transactionId,
    reference: data.reference,
    amountCop: data.amountCop,
    currency: data.currency,
    paymentMethodType: data.paymentMethodType,
    environment: data.environment,
    message: data.message,
    error: data.error,
  };
}

export interface AiDiagnosticRepairReport {
  rootCause: string;
  severity: 'alta' | 'media' | 'baja';
  affectedComponents: string[];
  technicalSummary: string;
  recommendedProfilePatch: {
    lastNitDigits?: string;
    taxpayerType?: 'persona_natural';
    regime?: 'ordinario';
    ivaPeriodicity?: 'bimestral' | 'cuatrimestral';
    responsibilities?: ('renta' | 'iva' | 'retencion' | 'exogena')[];
    rutIssuedDate?: string;
  };
  actionSteps: string[];
}

export async function requestAdminAiDiagnosticRepair(params: {
  userProfile: Record<string, unknown>;
  fiscalSummary: Record<string, unknown>;
  calendarSummary: Record<string, unknown>;
  deadlinesSummary: Record<string, unknown>[];
  issueNotes: string;
  adminToken?: string;
}): Promise<AiDiagnosticRepairReport> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (params.adminToken) {
    headers.Authorization = `Bearer ${params.adminToken}`;
  }

  const response = await fetch('/api/ai/diagnostic-repair', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      userProfile: params.userProfile,
      fiscalSummary: params.fiscalSummary,
      calendarSummary: params.calendarSummary,
      deadlinesSummary: params.deadlinesSummary,
      issueNotes: params.issueNotes,
    }),
  });

  const data = (await response.json()) as Partial<AiDiagnosticRepairReport> & {
    error?: string;
  };
  if (!response.ok) {
    throw new Error(
      data.error || 'No se pudo completar el diagnóstico tributario con Gemini.'
    );
  }

  return {
    rootCause: data.rootCause || 'Sin causa raíz especificada.',
    severity:
      data.severity === 'alta' || data.severity === 'baja' ? data.severity : 'media',
    affectedComponents: Array.isArray(data.affectedComponents)
      ? data.affectedComponents
      : [],
    technicalSummary: data.technicalSummary || '',
    recommendedProfilePatch:
      data.recommendedProfilePatch && typeof data.recommendedProfilePatch === 'object'
        ? data.recommendedProfilePatch
        : {},
    actionSteps: Array.isArray(data.actionSteps) ? data.actionSteps : [],
  };
}

export interface AiUsageStatsResponse {
  date: string;
  requestCount: number;
  estimatedTokens: number;
  model: string;
  fallbackModel: string;
  freeTierDailyAllowance: number;
  remainingFreeEst: number;
}

export async function fetchAiUsageStats(): Promise<AiUsageStatsResponse> {
  const response = await fetch('/api/ai/usage');
  if (!response.ok) {
    throw new Error('No se pudo consultar el medidor de uso de Gemini.');
  }
  return (await response.json()) as AiUsageStatsResponse;
}

export interface AutomationEventDispatchResponse {
  ok: boolean;
  smtpSent: boolean;
  appsScriptOk: boolean;
  appsScriptStatus: number;
  appsScriptJson: Record<string, unknown> | null;
  looksLikeHtmlLogin: boolean;
  responsePreview: string;
  error?: string;
  timestamp: string;
}

export async function dispatchAutomationEventApi(params: {
  scriptUrl?: string;
  secretToken?: string;
  eventType: string;
  dispatchType?: 'manual' | 'automatic' | 'test';
  toEmail: string;
  toName?: string;
  whatsappNumber?: string;
  subject: string;
  textBody: string;
  htmlBody?: string;
  whatsappMessage?: string;
  variables?: Record<string, string>;
  senderEmail?: string;
  authHeader?: string | null;
}): Promise<AutomationEventDispatchResponse> {
  const { authHeader, ...payload } = params;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (authHeader) {
    headers.Authorization = authHeader;
  }
  const response = await fetch('/api/automation/dispatch-event', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = (await response.json().catch(() => ({}))) as Partial<AutomationEventDispatchResponse>;
  return {
    ok: Boolean(data.ok),
    smtpSent: Boolean(data.smtpSent),
    appsScriptOk: Boolean(data.appsScriptOk),
    appsScriptStatus: Number(data.appsScriptStatus || response.status),
    appsScriptJson: data.appsScriptJson ?? null,
    looksLikeHtmlLogin: Boolean(data.looksLikeHtmlLogin),
    responsePreview: String(data.responsePreview || ''),
    error: data.error,
    timestamp: data.timestamp || new Date().toISOString(),
  };
}

export interface AppsScriptPingResponse {
  ok: boolean;
  status: number;
  dispatchedUrl?: string;
  appsScriptJson?: Record<string, unknown> | null;
  looksLikeHtmlLogin?: boolean;
  responsePreview?: string;
  error?: string;
  timestamp?: string;
}

export async function testAppsScriptConnectionApi(params: {
  scriptUrl?: string;
  secretToken?: string;
  testEmail?: string;
  authHeader: string;
}): Promise<AppsScriptPingResponse> {
  const response = await fetch('/api/automation/test-apps-script', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: params.authHeader,
    },
    body: JSON.stringify({
      scriptUrl: params.scriptUrl,
      secretToken: params.secretToken,
      testEmail: params.testEmail,
    }),
  });
  const data = (await response.json().catch(() => ({}))) as Partial<AppsScriptPingResponse>;
  return {
    ok: Boolean(data.ok),
    status: Number(data.status || response.status),
    dispatchedUrl: data.dispatchedUrl,
    appsScriptJson: data.appsScriptJson ?? null,
    looksLikeHtmlLogin: Boolean(data.looksLikeHtmlLogin),
    responsePreview: data.responsePreview,
    error: data.error,
    timestamp: data.timestamp,
  };
}

export interface AdminGeminiComposeResponse {
  ok: boolean;
  modelUsed: string;
  latencyMs: number;
  subject?: string;
  headline?: string;
  preheader?: string;
  bodyParagraphs?: string[];
  htmlBody?: string;
  whatsappDigest?: string;
  ctaLabel?: string;
  response?: Record<string, unknown>;
  checkedAt?: string;
  error?: string;
}

export async function adminComposeNotificationWithGeminiApi(params: {
  model: string;
  mode: 'test_connection' | 'newsletter' | 'announcement' | 'reminder' | 'suggested_reply';
  topicHint?: string;
  targetSegment?: string;
  knowledgeBase?: Pick<AiKnowledgeEntry, 'title' | 'legalReference' | 'summary'>[];
  authHeader: string;
}): Promise<AdminGeminiComposeResponse> {
  const response = await fetch('/api/ai/admin-compose-notification', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: params.authHeader,
    },
    body: JSON.stringify({
      model: params.model,
      mode: params.mode,
      topicHint: params.topicHint,
      targetSegment: params.targetSegment,
      knowledgeBase: params.knowledgeBase ?? [],
    }),
  });
  const data = (await response.json().catch(() => ({}))) as Partial<AdminGeminiComposeResponse>;
  if (!response.ok || !data.ok) {
    throw new Error(data.error || 'No se pudo conectar con el motor Gemini del Administrador.');
  }
  return {
    ok: true,
    modelUsed: data.modelUsed || params.model,
    latencyMs: Number(data.latencyMs || 0),
    subject: data.subject,
    headline: data.headline,
    preheader: data.preheader,
    bodyParagraphs: Array.isArray(data.bodyParagraphs) ? data.bodyParagraphs : [],
    htmlBody: data.htmlBody,
    whatsappDigest: data.whatsappDigest,
    ctaLabel: data.ctaLabel,
    response: data.response,
    checkedAt: data.checkedAt,
  };
}

export interface WhatsappApiDispatchResponse {
  ok: boolean;
  provider: 'meta_cloud' | 'twilio' | 'callmebot' | 'direct_wame';
  fallbackToDirectLink?: boolean;
  waUrl?: string;
  detail?: string;
  status?: number;
  toNumber?: string;
  responseJson?: Record<string, unknown>;
  responsePreview?: string;
  error?: string;
}

export async function dispatchWhatsappBusinessApi(params: {
  provider: 'meta_cloud' | 'twilio' | 'callmebot' | 'direct_wame';
  toNumber: string;
  messageText: string;
  phoneNumberId?: string;
  accountSid?: string;
  fromNumber?: string;
  apiToken?: string;
  authHeader: string;
}): Promise<WhatsappApiDispatchResponse> {
  const { authHeader, ...payload } = params;
  const response = await fetch('/api/automation/dispatch-whatsapp', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: authHeader,
    },
    body: JSON.stringify(payload),
  });
  const data = (await response.json().catch(() => ({}))) as Partial<WhatsappApiDispatchResponse>;
  return {
    ok: Boolean(data.ok),
    provider: data.provider || params.provider,
    fallbackToDirectLink: Boolean(data.fallbackToDirectLink),
    waUrl: data.waUrl,
    detail: data.detail,
    status: data.status ?? response.status,
    toNumber: data.toNumber,
    responseJson: data.responseJson,
    responsePreview: data.responsePreview,
    error: data.error,
  };
}

export interface GeneratedKnowledgeEntryDraft {
  ok: boolean;
  entryType: 'knowledge' | 'faq';
  title: string;
  question: string;
  category: string;
  legalReference: string;
  summary: string;
  modelUsed?: string;
  error?: string;
}

export async function generateKnowledgeEntryWithGeminiApi(params: {
  topic: string;
  entryType: 'knowledge' | 'faq';
  category?: string;
  model?: string;
  authHeader: string;
}): Promise<GeneratedKnowledgeEntryDraft> {
  const response = await fetch('/api/ai/generate-knowledge-entry', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: params.authHeader,
    },
    body: JSON.stringify({
      topic: params.topic,
      entryType: params.entryType,
      category: params.category,
      model: params.model,
      preferredModel: params.model,
    }),
  });
  const data = (await response.json().catch(() => ({}))) as Partial<GeneratedKnowledgeEntryDraft> & {
    faqQuestion?: string;
    faqAnswer?: string;
  };
  if (!response.ok || !data.ok) {
    throw new Error(data.error || 'No se pudo generar el contenido normativo con Gemini IA.');
  }
  return {
    ok: true,
    entryType: data.entryType || params.entryType,
    title: data.title || params.topic,
    question: data.question || data.faqQuestion || params.topic,
    category: data.category || params.category || 'beneficios',
    legalReference: data.legalReference || 'Estatuto Tributario Colombia',
    summary:
      params.entryType === 'faq'
        ? data.faqAnswer || data.summary || ''
        : data.summary || data.faqAnswer || '',
    modelUsed: data.modelUsed,
  };
}

export async function sendAppointmentConfirmationEmailApi(params: {
  toEmail: string;
  clientName: string;
  confirmationCode: string;
  dateISO: string;
  timeSlot: string;
  modality: string;
  topic: string;
  feeCop: number;
  paymentMode?: string;
  meetingLink?: string;
  appsScriptUrl?: string;
  secretToken?: string;
  gmailSender?: string;
}): Promise<{ ok: boolean; sent: boolean; provider: string; detail?: string }> {
  const response = await fetch('/api/appointments/send-confirmation', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = (await response.json().catch(() => ({}))) as {
    ok?: boolean;
    sent?: boolean;
    provider?: string;
    detail?: string;
  };
  return {
    ok: Boolean(data.ok),
    sent: Boolean(data.sent),
    provider: data.provider || 'apps_script',
    detail: data.detail,
  };
}

export async function testAlegraConnectionApi(params: {
  alegraEmail: string;
  alegraApiToken: string;
  alegraSandbox?: boolean;
  authHeader: string;
}): Promise<{
  ok: boolean;
  sandbox?: boolean;
  companyName?: string;
  identification?: string;
  email?: string;
  error?: string;
}> {
  const { authHeader, ...payload } = params;
  const response = await fetch('/api/alegra/test-connection', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: authHeader,
    },
    body: JSON.stringify(payload),
  });
  return (await response.json().catch(() => ({ ok: false, error: 'Error parseando respuesta' }))) as {
    ok: boolean;
    sandbox?: boolean;
    companyName?: string;
    identification?: string;
    email?: string;
    error?: string;
  };
}

export async function createAlegraInvoiceApi(params: {
  alegraEmail: string;
  alegraApiToken: string;
  alegraSandbox?: boolean;
  clientName: string;
  clientDocument: string;
  clientDocumentType?: string;
  clientEmail?: string;
  clientPhone?: string;
  clientCity?: string;
  clientAddress?: string;
  concept: string;
  amountCop: number;
  itemId?: string;
  stampDian?: boolean;
  authHeader: string;
}): Promise<{
  ok: boolean;
  alegraInvoiceId?: string;
  invoiceNumber?: string;
  cufe?: string;
  pdfUrl?: string;
  xmlUrl?: string;
  status?: string;
  error?: string;
}> {
  const { authHeader, ...payload } = params;
  const response = await fetch('/api/alegra/create-invoice', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: authHeader,
    },
    body: JSON.stringify(payload),
  });
  return (await response.json().catch(() => ({ ok: false, error: 'Error conectando con Alegra' }))) as {
    ok: boolean;
    alegraInvoiceId?: string;
    invoiceNumber?: string;
    cufe?: string;
    pdfUrl?: string;
    xmlUrl?: string;
    status?: string;
    error?: string;
  };
}

export async function createAlegraCreditNoteApi(params: {
  alegraEmail: string;
  alegraApiToken: string;
  alegraInvoiceId: string;
  amountCop: number;
  reason?: string;
  authHeader: string;
}): Promise<{
  ok: boolean;
  creditNoteId?: string;
  number?: string;
  status?: string;
  error?: string;
}> {
  const { authHeader, ...payload } = params;
  const response = await fetch('/api/alegra/credit-note', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: authHeader,
    },
    body: JSON.stringify(payload),
  });
  return (await response.json().catch(() => ({ ok: false, error: 'Error conectando con Alegra' }))) as {
    ok: boolean;
    creditNoteId?: string;
    number?: string;
    status?: string;
    error?: string;
  };
}

export interface AdminAiEnginesStatus {
  ok: boolean;
  geminiConfigured: boolean;
  geminiEnvConfigured?: boolean;
  grokConfigured: boolean;
  fastEngine: 'gemini' | 'grok';
  expertEngine: 'gemini' | 'grok';
  fastModel: string;
  expertModel: string;
  grokModel: string;
  masterPrompt: string;
  pdfGuideName: string;
  pdfGuideSummary: string;
  pdfGuideChars: number;
  updatedAtIso?: string;
  error?: string;
}

export async function fetchAdminAiEnginesConfig(
  authHeader: string
): Promise<AdminAiEnginesStatus> {
  const response = await fetch('/api/admin/ai-engines', {
    headers: { Authorization: authHeader },
  });
  return (await response.json().catch(() => ({ ok: false, geminiConfigured: false, grokConfigured: false }))) as AdminAiEnginesStatus;
}

export async function saveAdminAiEnginesConfig(params: {
  authHeader: string;
  geminiApiKey?: string;
  grokApiKey?: string;
  clearGrokKey?: boolean;
  clearGeminiOverride?: boolean;
  fastEngine?: 'gemini' | 'grok';
  expertEngine?: 'gemini' | 'grok';
  fastModel?: string;
  expertModel?: string;
  grokModel?: string;
  masterPrompt?: string;
  pdfGuideName?: string;
  pdfGuideText?: string;
  pdfGuideSummary?: string;
  pdfFileBase64?: string;
}): Promise<AdminAiEnginesStatus> {
  const { authHeader, ...payload } = params;
  const response = await fetch('/api/admin/ai-engines', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: authHeader,
    },
    body: JSON.stringify(payload),
  });
  return (await response.json().catch(() => ({ ok: false }))) as AdminAiEnginesStatus;
}

export interface DiduFlagshipResponse {
  ok: boolean;
  mode: 'fast' | 'expert';
  reply: string;
  normRefs: string[];
  savingsTip: string;
  supportDoc: string;
  followUpSuggestions: string[];
}

export async function sendDiduFlagshipMessage(params: {
  message: string;
  mode: 'fast' | 'expert';
  history: AiChatMessage[];
  fiscalProfile: FiscalProfile;
  taxYear: TaxYear;
  masterPrompt?: string;
  trainingDocuments?: Array<{
    title: string;
    year: number;
    category: string;
    content: string;
  }>;
  knowledgeBase?: Pick<AiKnowledgeEntry, 'title' | 'legalReference' | 'summary'>[];
}): Promise<DiduFlagshipResponse> {
  try {
    const response = await fetch('/api/ai/didu-flagship', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: params.message,
        mode: params.mode,
        history: params.history,
        masterPrompt: params.masterPrompt || '',
        trainingDocuments: params.trainingDocuments ?? [],
        knowledgeBase: params.knowledgeBase ?? [],
        profileContext: {
          nombre: params.fiscalProfile.fullName,
          tipo: params.fiscalProfile.taxpayerType,
          regimen: params.fiscalProfile.regime,
          ultimosDigitos: params.fiscalProfile.lastNitDigits,
          ciudad: params.fiscalProfile.city || '',
          responsabilidades: params.fiscalProfile.responsibilities,
          anioGravable: params.taxYear,
        },
      }),
    });
    const data = (await response.json()) as Partial<DiduFlagshipResponse>;
    if (response.ok && data.ok && data.reply) {
      return {
        ok: true,
        mode: data.mode === 'expert' ? 'expert' : 'fast',
        reply: data.reply,
        normRefs: Array.isArray(data.normRefs) ? data.normRefs : [],
        savingsTip: data.savingsTip || '',
        supportDoc: data.supportDoc || '',
        followUpSuggestions: Array.isArray(data.followUpSuggestions) ? data.followUpSuggestions : [],
      };
    }
  } catch {
    // Fallback silencioso al motor cognitivo local sin mencionar proveedores
  }

  const localRes = runDiduCognitiveChat({
    message: params.message,
    fiscalProfile: params.fiscalProfile,
    taxYear: params.taxYear,
    knowledgeBase: params.knowledgeBase,
  });
  return {
    ok: true,
    mode: params.mode,
    reply: localRes.reply,
    normRefs: localRes.normRefs || [],
    savingsTip: localRes.savingsTip || '',
    supportDoc: localRes.supportDoc || '',
    followUpSuggestions: localRes.followUpSuggestions || [],
  };
}

export async function submitPublicPqrsOrContact(params: {
  kind: 'pqrs' | 'contacto';
  fullName: string;
  email: string;
  phone?: string;
  channel: 'whatsapp' | 'email' | 'llamada' | 'plataforma';
  subject: string;
  message: string;
}): Promise<{ ok: boolean; radicado?: string; error?: string }> {
  const response = await fetch('/api/public/pqrs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return (await response.json().catch(() => ({ ok: false, error: 'Error conectando con soporte.' }))) as {
    ok: boolean;
    radicado?: string;
    error?: string;
  };
}

export async function fetchAdminPqrsList(authHeader: string) {
  const response = await fetch('/api/admin/pqrs', {
    headers: { Authorization: authHeader },
  });
  return (await response.json().catch(() => ({ ok: false, items: [] }))) as {
    ok: boolean;
    items: import('../types').PqrsRequestRecord[];
  };
}

export async function updateAdminPqrsStatus(params: {
  authHeader: string;
  id: string;
  status: 'nuevo' | 'en_gestion' | 'resuelto';
  adminReply?: string;
}) {
  const response = await fetch('/api/admin/pqrs', {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: params.authHeader,
    },
    body: JSON.stringify({
      id: params.id,
      status: params.status,
      adminReply: params.adminReply,
    }),
  });
  return (await response.json().catch(() => ({ ok: false, items: [] }))) as {
    ok: boolean;
    items: import('../types').PqrsRequestRecord[];
  };
}





