import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BellRing,
  CalendarClock,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  KeyRound,
  Loader2,
  Mail,
  Megaphone,
  MessageCircle,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Users,
  Volume2,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  adminUpdateUserFullProfile,
  auth,
  createUserInAppNotification,
} from '../../config/firebase';
import { requestAndEnableDevicePush } from '../../utils/webPushClient';
import {
  playDeadlineHeartbeat,
  playNotificationChime,
} from '../../utils/soundEngine';
import { adminComposeNotificationWithGeminiApi } from '../../utils/aiClient';
import {
  ADMIN_PRIMARY_EMAIL,
  OFFICIAL_COLOMBIA_WHATSAPP,
  buildColombiaWaMeUrl,
} from '../../utils/appsScriptEngine';
import { AUTOMATED_ALERT_CADENCE } from '../../utils/taxEngine';
import type {
  AppGlobalConfig,
  CustomNotificationTemplate,
  ManualWhatsappQueueItem,
  UserProfile,
} from '../../types';

interface AdminNotificationsCenterSectionProps {
  users: UserProfile[];
  appConfig: AppGlobalConfig;
  adminBearerToken?: string;
  onSaveAppConfig: (partial: Partial<AppGlobalConfig>) => Promise<void>;
  onFeedback: (msg: string) => void;
  onError: (msg: string) => void;
}

export const MANDATORY_15_NOTIFICATION_TEMPLATES: CustomNotificationTemplate[] = [
  {
    id: 'tpl_welcome',
    name: '1. Bienvenida al Registrarse',
    eventKey: 'welcome',
    isDefault: true,
    emailSubject: '¡Bienvenido a TRIBUTCALEND, {{nombre}}! Tu Calendario Tributario está listo',
    emailBody:
      'Hola {{nombre}},\n\nGracias por registrarte en TRIBUTCALEND. Completa tus últimos 2 dígitos de cédula/NIT para calcular tu fecha exacta de vencimiento DIAN y activar tu experiencia inteligente.',
    whatsappBody:
      '¡Hola {{nombre}}! Bienvenido a TRIBUTCALEND. Ya puedes consultar tu Calendario Tributario Persona Natural y organizar tu Declaración de Renta sin estrés.',
  },
  {
    id: 'tpl_email_verification',
    name: '2. Verificación de Correo Electrónico',
    eventKey: 'email_verification',
    isDefault: true,
    emailSubject: 'Confirma tu correo electrónico en TRIBUTCALEND',
    emailBody:
      'Hola {{nombre}},\n\nConfirma tu dirección de correo electrónico para proteger tu cuenta y garantizar la recepción puntual de tus alertas tributarias.',
    whatsappBody:
      'Hola {{nombre}}, recuerda confirmar tu correo electrónico en TRIBUTCALEND para asegurar la entrega de tus alertas DIAN.',
  },
  {
    id: 'tpl_account_activated',
    name: '3. Activación de Cuenta',
    eventKey: 'account_activated',
    isDefault: true,
    emailSubject: '¡Tu cuenta TRIBUTCALEND ha sido activada con éxito!',
    emailBody:
      'Hola {{nombre}},\n\nTu cuenta está 100% activa. Ya puedes consultar tus fechas DIAN, calcular topes en UVT y preparar tus soportes sin sanciones.',
    whatsappBody:
      '¡Cuenta activada, {{nombre}}! Ya puedes ingresar a TRIBUTCALEND y revisar tu fecha límite DIAN.',
  },
  {
    id: 'tpl_plan_welcome',
    name: '4. Bienvenida al Plan (Prueba o Premium)',
    eventKey: 'plan_welcome',
    isDefault: true,
    emailSubject: '¡Bienvenido a {{plan}} de TRIBUTCALEND, {{nombre}}!',
    emailBody:
      'Hola {{nombre}},\n\nTu acceso {{plan}} ya está activo. Desde hoy tienes alertas automáticas por correo, Push en tu dispositivo y WhatsApp, acceso a DIDU IA 24/7 y bóveda de declaraciones.',
    whatsappBody:
      '¡Excelente, {{nombre}}! Tu plan {{plan}} en TRIBUTCALEND está activo con alertas automáticas durante todo el año.',
  },
  {
    id: 'tpl_trial_ending',
    name: '5. Fin de Prueba (7 Días)',
    eventKey: 'trial_ending',
    isDefault: true,
    emailSubject: 'Tu Prueba Gratuita de 7 días en TRIBUTCALEND está por finalizar',
    emailBody:
      'Hola {{nombre}},\n\nTu periodo de prueba termina pronto. Activa tu Plan Premium ($5.000/mes o $50.000/año) para mantener tus alertas automáticas de vencimiento DIAN activas todo el año.',
    whatsappBody:
      'Hola {{nombre}}, tu Prueba de 7 días en TRIBUTCALEND está por terminar. Pásate a Premium desde $5.000/mes y no pierdas tus alertas automáticas DIAN.',
  },
  {
    id: 'tpl_renewal_reminder',
    name: '6. Recordatorio de Renovación',
    eventKey: 'renewal_reminder',
    isDefault: true,
    emailSubject: 'Recordatorio: tu suscripción Premium TRIBUTCALEND se renovará pronto',
    emailBody:
      'Hola {{nombre}},\n\nTe recordamos que tu suscripción {{plan}} se aproxima a su fecha de renovación. Mantén tu medio de pago al día para no interrumpir tus alertas automáticas.',
    whatsappBody:
      'Hola {{nombre}}, te recordamos que tu Plan Premium TRIBUTCALEND está próximo a renovarse para mantener activas tus alertas DIAN.',
  },
  {
    id: 'tpl_renewal_success',
    name: '7. Renovación Exitosa + Comprobante',
    eventKey: 'renewal_success',
    isDefault: true,
    emailSubject: 'Comprobante de pago · Renovación exitosa en TRIBUTCALEND',
    emailBody:
      'Hola {{nombre}},\n\nConfirmamos el pago exitoso de tu suscripción {{plan}} (Referencia: {{referencia}}). Tus alertas automáticas y herramientas Premium siguen activas.',
    whatsappBody:
      '¡Pago confirmado, {{nombre}}! Tu renovación {{plan}} en TRIBUTCALEND (Ref: {{referencia}}) fue exitosa. Seguimos protegiendo tu calendario DIAN.',
  },
  {
    id: 'tpl_payment_failed',
    name: '8. Fallo de Cobro / Tarjeta Rechazada',
    eventKey: 'payment_failed',
    isDefault: true,
    emailSubject: 'Acción requerida: no pudimos procesar tu cobro en TRIBUTCALEND',
    emailBody:
      'Hola {{nombre}},\n\nTu entidad financiera rechazó el intento de cobro de tu Plan Premium. Actualiza tu medio de pago en Wompi para evitar la pausa de tus alertas automáticas DIAN.',
    whatsappBody:
      'Hola {{nombre}}, hubo un fallo con el cobro de tu Plan Premium TRIBUTCALEND. Actualiza tu tarjeta para mantener activas tus alertas DIAN.',
  },
  {
    id: 'tpl_benefits_suspended',
    name: '9. Suspensión de Beneficios Premium',
    eventKey: 'benefits_suspended',
    isDefault: true,
    emailSubject: 'Tus beneficios Premium y alertas automáticas han sido pausados',
    emailBody:
      'Hola {{nombre}},\n\nAl no registrarse renovación, tus alertas automáticas de vencimiento y beneficios Premium quedaron en pausa. Puedes reactivarlos en cualquier momento desde tu panel.',
    whatsappBody:
      'Hola {{nombre}}, tus beneficios Premium y alertas automáticas en TRIBUTCALEND fueron pausados. Reactiva tu plan para evitar sanciones DIAN.',
  },
  {
    id: 'tpl_plan_changed',
    name: '10. Cambio de Plan',
    eventKey: 'plan_changed',
    isDefault: true,
    emailSubject: 'Confirmación de cambio de plan en TRIBUTCALEND',
    emailBody:
      'Hola {{nombre}},\n\nHemos actualizado exitosamente tu suscripción al plan {{plan}}. Ya puedes disfrutar de tus nuevos beneficios y cobertura tributaria.',
    whatsappBody:
      '¡Listo {{nombre}}! Tu cambio al plan {{plan}} en TRIBUTCALEND quedó aplicado correctamente.',
  },
  {
    id: 'tpl_cancellation_confirmed',
    name: '11. Confirmación de Cancelación',
    eventKey: 'cancellation_confirmed',
    isDefault: true,
    emailSubject: 'Confirmamos la cancelación de tu suscripción en TRIBUTCALEND',
    emailBody:
      'Hola {{nombre}},\n\nTu solicitud de cancelación fue procesada. Recuerda que tus alertas automáticas ya no se enviarán al finalizar el periodo vigente. ¡Siempre serás bienvenido de vuelta!',
    whatsappBody:
      'Hola {{nombre}}, confirmamos la cancelación de tu suscripción en TRIBUTCALEND. Puedes regresar cuando lo necesites.',
  },
  {
    id: 'tpl_deadline_alert',
    name: '12. Alertas Preventivas (180/150/120/90/60/30/Día 0)',
    eventKey: 'deadline_alert',
    isDefault: true,
    emailSubject: 'Alerta TRIBUTCALEND: faltan {{dias}} días para tu vencimiento DIAN ({{fecha_limite}})',
    emailBody:
      'Hola {{nombre}},\n\nTu fecha límite oficial DIAN para los dígitos {{digitos}} es el {{fecha_limite}} (faltan {{dias}} días).\n\nPrepara tus soportes a tiempo y evita la sanción mínima de 10 UVT (Art. 639 E.T.). Si ya presentaste tu declaración, márcala en tu panel para desactivar estas alertas.',
    whatsappBody:
      '⏰ Alerta TRIBUTCALEND: Hola {{nombre}}, faltan {{dias}} días para tu fecha límite DIAN ({{fecha_limite}}, dígitos {{digitos}}). ¡Evita sanciones desde 10 UVT!',
  },
  {
    id: 'tpl_overdue_alert',
    name: '13. Declaración Vencida (Extemporaneidad)',
    eventKey: 'overdue_alert',
    isDefault: true,
    emailSubject: 'URGENTE TRIBUTCALEND: tu fecha límite DIAN ({{fecha_limite}}) ya venció',
    emailBody:
      'Hola {{nombre}},\n\nTu vencimiento DIAN ({{fecha_limite}}) para los dígitos {{digitos}} ya pasó. Cada mes o fracción suma sanción de extemporaneidad (Art. 641 E.T. · 5%/mes, mínimo 10 UVT) e intereses moratorios diarios.\n\nActúa hoy mismo o agenda acompañamiento profesional desde TRIBUTCALEND.',
    whatsappBody:
      '🚨 URGENTE TRIBUTCALEND: Hola {{nombre}}, tu fecha límite DIAN ({{fecha_limite}}) ya venció. Presenta cuanto antes para frenar la sanción Art. 641 E.T. e intereses moratorios.',
  },
  {
    id: 'tpl_biweekly_newsletter',
    name: '14. Boletín Quincenal (Correo)',
    eventKey: 'biweekly_newsletter',
    isDefault: true,
    emailSubject: 'Boletín Quincenal TRIBUTCALEND · Novedades y ahorro legal en Renta',
    emailBody:
      'Hola {{nombre}},\n\nEn este boletín quincenal te compartimos las actualizaciones más importantes para Personas Naturales en Colombia, tips de deducciones legales (1% Factura Electrónica, dependientes Ley 2388/2025) y recordatorios clave de calendario DIAN.',
    whatsappBody:
      'Hola {{nombre}}, ya enviamos a tu correo el nuevo Boletín Quincenal de TRIBUTCALEND con tips para optimizar tu Declaración de Renta.',
  },
  {
    id: 'tpl_news_broadcast',
    name: '15. Noticias y Comunicados (Correo + WhatsApp)',
    eventKey: 'news_broadcast',
    isDefault: true,
    emailSubject: 'Comunicado Tributario TRIBUTCALEND: novedad importante para Personas Naturales',
    emailBody:
      'Hola {{nombre}},\n\nPublicamos una nueva noticia tributaria de alto impacto en TRIBUTCALEND. Ingresa a la sección Noticias para conocer cómo impacta tu bolsillo y tu Declaración de Renta.',
    whatsappBody:
      '📰 Comunicado TRIBUTCALEND: Hola {{nombre}}, publicamos una noticia clave para tu Declaración de Renta Persona Natural. Léela ahora en tu panel.',
  },
];

function hydrateTemplatePreview(text: string, sampleName = 'Usuario Prueba') {
  return text
    .replace(/\{\{nombre\}\}/gi, sampleName)
    .replace(/\{\{plan\}\}/gi, 'Plan Premium Anual')
    .replace(/\{\{referencia\}\}/gi, 'WMP-2026-DEMO')
    .replace(/\{\{dias\}\}/gi, '30')
    .replace(/\{\{fecha_limite\}\}/gi, '19 de agosto de 2026')
    .replace(/\{\{digitos\}\}/gi, '42');
}

interface RealLogRow {
  id: string;
  jobId?: string;
  channel: 'email' | 'whatsapp' | 'push' | 'in_app';
  alertCategory: string;
  recipientEmail: string;
  recipientPhone?: string;
  recipientName?: string;
  subject: string;
  status: 'programada' | 'enviada' | 'entregada' | 'error_credencial' | 'error_entrega';
  lifecycleState?: 'EN COLA' | 'PROCESANDO' | 'ENVIADO' | 'ENTREGADO' | 'ERROR';
  attempts?: number;
  provider: string;
  scheduledForISO?: string;
  executedAtISO: string;
  detail: string;
  waUrl?: string;
}

interface PushDeviceSummary {
  id: string;
  email: string;
  fullName: string;
  updatedAt: string;
}

type CenterSubTab =
  | 'setup'
  | 'wa_queue'
  | 'manual_send'
  | 'scheduler_logs'
  | 'templates'
  | 'diagnostics';
type AudienceSegment = 'specific' | 'premium' | 'trial' | 'free' | 'all';
type OfficialTag = '[ALERTA TRIBUTARIA]' | '[BOLETÍN]' | '[NOTICIA]';

export function AdminNotificationsCenterSection({
  users,
  appConfig,
  adminBearerToken,
  onSaveAppConfig,
  onFeedback,
  onError,
}: AdminNotificationsCenterSectionProps) {
  const [activeTab, setActiveTab] = useState<CenterSubTab>('setup');

  // ---------- 1. ESTADO DE CONFIGURACIÓN FÁCIL DEL MOTOR (CORREO + WHATSAPP + PUSH + CRON) ----------
  const [emailProvider, setEmailProvider] = useState<'smtp' | 'resend' | 'webhook'>(
    appConfig.emailProvider || 'smtp'
  );
  const [smtpHost, setSmtpHost] = useState(appConfig.smtpHost || 'smtp.gmail.com');
  const [smtpPort, setSmtpPort] = useState(String(appConfig.smtpPort || 587));
  const [smtpUser, setSmtpUser] = useState(appConfig.gmailSenderAddress || ADMIN_PRIMARY_EMAIL);
  const [smtpPass, setSmtpPass] = useState('');
  const [resendApiKey, setResendApiKey] = useState('');
  const [webhookUrl, setWebhookUrl] = useState(appConfig.googleAppsScriptUrl || '');
  const [senderName, setSenderName] = useState(
    appConfig.senderName || 'TRIBUTCALEND Notificaciones'
  );
  const [senderEmail, setSenderEmail] = useState(
    appConfig.senderEmail || ADMIN_PRIMARY_EMAIL
  );
  const [validateEmailTarget, setValidateEmailTarget] = useState(ADMIN_PRIMARY_EMAIL);
  const [emailServerStatus, setEmailServerStatus] = useState<{
    provider: string;
    hasSmtp: boolean;
    hasResend: boolean;
    host?: string;
    port?: number;
  }>({ provider: 'smtp', hasSmtp: false, hasResend: false });
  const [savingEmailConfig, setSavingEmailConfig] = useState(false);
  const [validatingEmail, setValidatingEmail] = useState(false);
  const [emailValidationResult, setEmailValidationResult] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  // Switch Maestro WhatsApp + Credenciales WABA
  const [whatsappManualMode, setWhatsappManualMode] = useState<boolean>(
    appConfig.whatsappManualMode !== false
  );
  const [wabaPhoneId, setWabaPhoneId] = useState(appConfig.wabaPhoneNumberId || '');
  const [wabaBusinessId, setWabaBusinessId] = useState(appConfig.wabaBusinessAccountId || '');
  const [wabaVerifyToken, setWabaVerifyToken] = useState(appConfig.wabaWebhookVerifyToken || '');
  const [wabaTemplatesText, setWabaTemplatesText] = useState(
    (
      appConfig.wabaApprovedTemplates || [
        'tributcalend_vencimiento_dian',
        'tributcalend_alerta_personalizada',
        'tributcalend_bienvenida',
      ]
    ).join(', ')
  );
  const [wabaRuntimeToken, setWabaRuntimeToken] = useState('');
  const [wabaTestPhone, setWabaTestPhone] = useState(OFFICIAL_COLOMBIA_WHATSAPP);
  const [savingWaba, setSavingWaba] = useState(false);
  const [testingWaba, setTestingWaba] = useState(false);
  const [wabaStatusResult, setWabaStatusResult] = useState<{ ok: boolean; text: string } | null>(
    null
  );

  // Motor Automático Cron + Canales + Cadencia
  const [autoCronEnabled, setAutoCronEnabled] = useState(true);
  const [cronChannels, setCronChannels] = useState({
    email: true,
    whatsapp: true,
    push: true,
    in_app: true,
  });
  const [cadenceToggles, setCadenceToggles] = useState({
    d180: true,
    d150: true,
    d120: true,
    d90: true,
    d60: true,
    d30: true,
    d0: true,
    overdue: true,
  });
  const [enrolledSubscribersCount, setEnrolledSubscribersCount] = useState(0);
  const [eligibleSubscribersCount, setEligibleSubscribersCount] = useState(0);
  const [savingAutoRules, setSavingAutoRules] = useState(false);
  const [runningCron, setRunningCron] = useState(false);
  const [cronRunResult, setCronRunResult] = useState<string | null>(null);

  // ---------- 2. COLA WHATSAPP MANUAL ----------
  const [waQueue, setWaQueue] = useState<ManualWhatsappQueueItem[]>([]);
  const [waFilter, setWaFilter] = useState<'pendiente' | 'enviado' | 'todos'>('pendiente');
  const [loadingWaQueue, setLoadingWaQueue] = useState(false);
  const [populatingWaQueue, setPopulatingWaQueue] = useState(false);

  // ---------- 3. ENVÍO MANUAL SEGMENTADO & PRUEBA REAL INMEDIATA ----------
  const [immediateTemplateId, setImmediateTemplateId] = useState<string>('tpl_deadline_alert');
  const [immediateEmail, setImmediateEmail] = useState(ADMIN_PRIMARY_EMAIL);
  const [immediatePhone, setImmediatePhone] = useState(OFFICIAL_COLOMBIA_WHATSAPP);
  const [immediateBusy, setImmediateBusy] = useState(false);
  const [immediateResult, setImmediateResult] = useState<string | null>(null);

  const [manualSegment, setManualSegment] = useState<AudienceSegment>('premium');
  const [manualSpecificEmail, setManualSpecificEmail] = useState(ADMIN_PRIMARY_EMAIL);
  const [manualTag, setManualTag] = useState<OfficialTag>('[ALERTA TRIBUTARIA]');
  const [manualSubject, setManualSubject] = useState(
    'Recordatorio importante de tu Declaración de Renta Persona Natural'
  );
  const [manualBody, setManualBody] = useState(
    'Hola {{nombre}},\n\nTe recordamos revisar tu fecha límite oficial DIAN y tus topes vigentes en UVT directamente en tu panel de TRIBUTCALEND. Si necesitas ayuda, DIDU IA está disponible 24/7.'
  );
  const [manualChEmail, setManualChEmail] = useState(true);
  const [manualChPush, setManualChPush] = useState(true);
  const [manualChWhatsapp, setManualChWhatsapp] = useState(true);
  const [manualChInApp, setManualChInApp] = useState(true);
  const [sendingManualBroadcast, setSendingManualBroadcast] = useState(false);
  const [manualSendFeedback, setManualSendFeedback] = useState<string | null>(null);

  // ---------- 4. PROGRAMADOR EN AMBIENTE REAL (+1 / +2 MIN) & LOGS ----------
  const toLocalDateTimeInput = (ms: number) => {
    const dt = new Date(ms);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
  };
  const [realScheduledLocal, setRealScheduledLocal] = useState<string>(() =>
    toLocalDateTimeInput(Date.now() + 60_000)
  );
  const [realAlertCategory, setRealAlertCategory] = useState<
    'official_deadline' | 'custom_user' | 'admin_test'
  >('official_deadline');
  const [realSubject, setRealSubject] = useState(
    'Prueba Real Omnicanal de Vencimiento DIAN · TRIBUTCALEND'
  );
  const [realMessage, setRealMessage] = useState(
    'Hola, esta es una alerta real programada desde el Centro Omnicanal de TRIBUTCALEND para validar entrega simultánea por Correo, Push Nativo en tu dispositivo, Cola WhatsApp y Campanita.'
  );
  const [realChEmail, setRealChEmail] = useState(true);
  const [realChWhatsapp, setRealChWhatsapp] = useState(true);
  const [realChPush, setRealChPush] = useState(true);
  const [realChInApp, setRealChInApp] = useState(true);
  const [selectedRecipientEmails, setSelectedRecipientEmails] = useState<string[]>([
    ADMIN_PRIMARY_EMAIL,
  ]);
  const [schedulingRealAlert, setSchedulingRealAlert] = useState(false);
  const [enablingAdminPush, setEnablingAdminPush] = useState(false);
  const [realTestStatusMsg, setRealTestStatusMsg] = useState<string | null>(null);

  const [deliveryLogs, setDeliveryLogs] = useState<RealLogRow[]>([]);
  const [pushDevicesCount, setPushDevicesCount] = useState(0);
  const [pushDevices, setPushDevices] = useState<PushDeviceSummary[]>([]);
  const [wabaServerReady, setWabaServerReady] = useState(false);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [retryingLogId, setRetryingLogId] = useState<string | null>(null);

  // ---------- 6. CENTRO DE AUTOCURACIÓN Y DIAGNÓSTICO ----------
  const [diagnosticScanAt, setDiagnosticScanAt] = useState<string | null>(null);
  const [scanningDevices, setScanningDevices] = useState(false);
  const [repairUid, setRepairUid] = useState<string | null>(null);
  const [repairName, setRepairName] = useState('');
  const [repairDocument, setRepairDocument] = useState('');
  const [repairDigits, setRepairDigits] = useState('');
  const [repairWhatsapp, setRepairWhatsapp] = useState('');
  const [repairCity, setRepairCity] = useState('');
  const [repairCountry, setRepairCountry] = useState('Colombia');
  const [savingRepair, setSavingRepair] = useState(false);
  const [resendingUid, setResendingUid] = useState<string | null>(null);

  // ---------- 5. 15 PLANTILLAS MAESTRAS + IA ----------
  const initialTemplates = useMemo(() => {
    const saved = appConfig.customNotificationTemplates || [];
    const byEvent = new Map<string, CustomNotificationTemplate>();
    MANDATORY_15_NOTIFICATION_TEMPLATES.forEach((t) => byEvent.set(t.eventKey, t));
    saved.forEach((t) => {
      if (byEvent.has(t.eventKey)) {
        byEvent.set(t.eventKey, { ...byEvent.get(t.eventKey)!, ...t });
      } else {
        byEvent.set(t.id, t);
      }
    });
    return Array.from(byEvent.values());
  }, [appConfig.customNotificationTemplates]);

  const [templates, setTemplates] = useState<CustomNotificationTemplate[]>(initialTemplates);
  const [selectedId, setSelectedId] = useState<string>(initialTemplates[0]?.id || 'tpl_welcome');
  const selectedTemplate = templates.find((t) => t.id === selectedId) || templates[0];

  const [draftName, setDraftName] = useState(selectedTemplate?.name || '');
  const [draftEventKey, setDraftEventKey] = useState(selectedTemplate?.eventKey || 'welcome');
  const [draftSubject, setDraftSubject] = useState(selectedTemplate?.emailSubject || '');
  const [draftEmailBody, setDraftEmailBody] = useState(selectedTemplate?.emailBody || '');
  const [draftWhatsappBody, setDraftWhatsappBody] = useState(selectedTemplate?.whatsappBody || '');
  const [generatingAi, setGeneratingAi] = useState(false);
  const [savingTemplates, setSavingTemplates] = useState(false);

  const resolveAuthHeader = useCallback(async (): Promise<string> => {
    if (adminBearerToken && adminBearerToken.trim()) {
      return `Bearer ${adminBearerToken.trim()}`;
    }
    try {
      if (auth.currentUser) {
        const tok = await auth.currentUser.getIdToken();
        if (tok) return `Bearer ${tok}`;
      }
    } catch {
      // ignore
    }
    return '';
  }, [adminBearerToken]);

  const fetchServerStatusAndLogs = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const authHeader = await resolveAuthHeader();
      if (!authHeader) return;
      const [logsRes, waRes] = await Promise.all([
        fetch('/api/automation/delivery-logs', { headers: { Authorization: authHeader } }),
        fetch('/api/automation/whatsapp-queue', { headers: { Authorization: authHeader } }),
      ]);
      if (logsRes.ok) {
        const data = (await logsRes.json()) as {
          logs?: RealLogRow[];
          pushSubscriptionsCount?: number;
          pushDevices?: PushDeviceSummary[];
          wabaServerConfigured?: boolean;
          emailProviderStatus?: {
            provider: string;
            hasSmtp: boolean;
            hasResend: boolean;
            host?: string;
            port?: number;
          };
        };
        if (Array.isArray(data.logs)) setDeliveryLogs(data.logs);
        if (typeof data.pushSubscriptionsCount === 'number') {
          setPushDevicesCount(data.pushSubscriptionsCount);
        }
        if (Array.isArray(data.pushDevices)) setPushDevices(data.pushDevices);
        if (typeof data.wabaServerConfigured === 'boolean') {
          setWabaServerReady(data.wabaServerConfigured);
        }
        if (data.emailProviderStatus) {
          setEmailServerStatus(data.emailProviderStatus);
        }
      }
      if (waRes.ok) {
        const waData = (await waRes.json()) as {
          items?: ManualWhatsappQueueItem[];
          queue?: ManualWhatsappQueueItem[];
        };
        const nextWa = waData.items || waData.queue;
        if (Array.isArray(nextWa)) setWaQueue(nextWa);
      }
    } catch {
      // ignore polling hiccup
    } finally {
      setLoadingLogs(false);
    }
  }, [resolveAuthHeader]);

  const fetchAutomationSettings = useCallback(async () => {
    try {
      const authHeader = await resolveAuthHeader();
      if (!authHeader) return;
      const [setRes, emailRes] = await Promise.all([
        fetch('/api/automation/settings', { headers: { Authorization: authHeader } }),
        fetch('/api/email/status', { headers: { Authorization: authHeader } }),
      ]);
      if (setRes.ok) {
        const d = (await setRes.json()) as {
          settings?: {
            autoCronEnabled?: boolean;
            whatsappManualMode?: boolean;
            wabaPhoneNumberId?: string;
            wabaBusinessAccountId?: string;
            wabaWebhookVerifyToken?: string;
            appsScriptUrl?: string;
            enabledChannels?: typeof cronChannels;
            cadenceToggles?: typeof cadenceToggles;
          };
          hasWabaToken?: boolean;
          enrolledSubscribersCount?: number;
          eligibleSubscribersCount?: number;
        };
        if (d.settings) {
          if (typeof d.settings.autoCronEnabled === 'boolean') {
            setAutoCronEnabled(d.settings.autoCronEnabled);
          }
          if (typeof d.settings.whatsappManualMode === 'boolean') {
            setWhatsappManualMode(d.settings.whatsappManualMode);
          }
          if (d.settings.wabaPhoneNumberId) setWabaPhoneId(d.settings.wabaPhoneNumberId);
          if (d.settings.wabaBusinessAccountId) setWabaBusinessId(d.settings.wabaBusinessAccountId);
          if (d.settings.wabaWebhookVerifyToken) {
            setWabaVerifyToken(d.settings.wabaWebhookVerifyToken);
          }
          if (d.settings.enabledChannels) setCronChannels(d.settings.enabledChannels);
          if (d.settings.cadenceToggles) setCadenceToggles(d.settings.cadenceToggles);
        }
        if (typeof d.hasWabaToken === 'boolean') setWabaServerReady(d.hasWabaToken);
        if (typeof d.enrolledSubscribersCount === 'number') {
          setEnrolledSubscribersCount(d.enrolledSubscribersCount);
        }
        if (typeof d.eligibleSubscribersCount === 'number') {
          setEligibleSubscribersCount(d.eligibleSubscribersCount);
        }
      }
      if (emailRes.ok) {
        const e = (await emailRes.json()) as {
          provider?: 'smtp' | 'resend' | 'webhook';
          hasSmtp?: boolean;
          hasResend?: boolean;
          host?: string;
          port?: number;
          user?: string;
          senderName?: string;
          from?: string;
        };
        if (e.provider) setEmailProvider(e.provider);
        if (e.host) setSmtpHost(e.host);
        if (e.port) setSmtpPort(String(e.port));
        if (e.user) setSmtpUser(e.user);
        if (e.senderName) setSenderName(e.senderName);
        if (e.from) setSenderEmail(e.from);
        setEmailServerStatus({
          provider: e.provider || 'smtp',
          hasSmtp: Boolean(e.hasSmtp),
          hasResend: Boolean(e.hasResend),
          host: e.host,
          port: e.port,
        });
      }
    } catch {
      // ignore
    }
  }, [resolveAuthHeader]);

  useEffect(() => {
    void fetchAutomationSettings();
    void fetchServerStatusAndLogs();
    const timer = window.setInterval(() => void fetchServerStatusAndLogs(), 6000);
    return () => window.clearInterval(timer);
  }, [fetchAutomationSettings, fetchServerStatusAndLogs]);

  const allRecipientOptions = useMemo(() => {
    const adminRow = {
      uid: 'admin-self',
      email: ADMIN_PRIMARY_EMAIL,
      phone: OFFICIAL_COLOMBIA_WHATSAPP,
      name: 'Mi Cuenta (Administrador + Premium)',
      planTier: 'premium_annual',
      isPremium: true,
      isTrial: false,
      isFree: false,
    };
    const mappedUsers = users
      .filter((u) => Boolean(u.email))
      .map((u) => {
        const tier = u.subscriptionTier || (u.isPremium || u.plan === 'premium' ? 'premium_annual' : 'free');
        const isTrial = tier === 'trial_7d';
        const isPrem = u.isPremium || u.plan === 'premium' || tier === 'premium_monthly' || tier === 'premium_annual';
        return {
          uid: u.uid,
          email: u.email.trim().toLowerCase(),
          phone: u.whatsapp || u.phone || OFFICIAL_COLOMBIA_WHATSAPP,
          name:
            u.email.trim().toLowerCase() === ADMIN_PRIMARY_EMAIL
              ? `${u.displayName || 'Administrador'} (Admin + Premium)`
              : `${u.displayName || u.email} (${isPrem ? 'Premium' : isTrial ? 'Prueba 7 Días' : 'Gratuito'})`,
          planTier: tier,
          isPremium: isPrem,
          isTrial,
          isFree: !isPrem && !isTrial,
        };
      });
    const hasAdmin = mappedUsers.some((u) => u.email === ADMIN_PRIMARY_EMAIL);
    return hasAdmin ? mappedUsers : [adminRow, ...mappedUsers];
  }, [users]);

  const segmentedRecipients = useMemo(() => {
    if (manualSegment === 'specific') {
      const target = manualSpecificEmail.trim().toLowerCase();
      const found = allRecipientOptions.find((u) => u.email === target);
      return found
        ? [found]
        : target
          ? [
              {
                uid: `manual-${target}`,
                email: target,
                phone: OFFICIAL_COLOMBIA_WHATSAPP,
                name: target,
                planTier: 'manual',
                isPremium: false,
                isTrial: false,
                isFree: false,
              },
            ]
          : [];
    }
    if (manualSegment === 'premium') return allRecipientOptions.filter((u) => u.isPremium);
    if (manualSegment === 'trial') return allRecipientOptions.filter((u) => u.isTrial);
    if (manualSegment === 'free') return allRecipientOptions.filter((u) => u.isFree);
    return allRecipientOptions;
  }, [allRecipientOptions, manualSegment, manualSpecificEmail]);

  const pendingWaCount = useMemo(
    () => waQueue.filter((q) => q.status === 'pendiente').length,
    [waQueue]
  );

  const filteredWaQueue = useMemo(() => {
    if (waFilter === 'todos') return waQueue;
    return waQueue.filter((q) => q.status === waFilter);
  }, [waQueue, waFilter]);

  // ---------- ACCIONES: CORREO REAL ----------
  const handleSaveEmailConfig = async () => {
    setSavingEmailConfig(true);
    setEmailValidationResult(null);
    try {
      const authHeader = await resolveAuthHeader();
      if (!authHeader) {
        onError('Sesión de Super Administrador requerida.');
        return;
      }
      const res = await fetch('/api/email/config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: authHeader,
        },
        body: JSON.stringify({
          provider: emailProvider,
          smtpHost: smtpHost.trim(),
          smtpPort: Number(smtpPort) || 587,
          smtpUser: smtpUser.trim(),
          smtpPass: smtpPass.trim() || undefined,
          resendApiKey: resendApiKey.trim() || undefined,
          webhookUrl: webhookUrl.trim() || undefined,
          senderName: senderName.trim(),
          senderEmail: senderEmail.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        provider?: string;
        hasSmtp?: boolean;
        hasResend?: boolean;
      };
      if (!res.ok || !data.ok) {
        onError(data.error || 'No se pudo guardar la configuración de correo en el servidor.');
        return;
      }
      // Guardar únicamente campos NO secretos en Firestore
      await onSaveAppConfig({
        emailProvider,
        smtpHost: smtpHost.trim(),
        smtpPort: Number(smtpPort) || 587,
        gmailSenderAddress: smtpUser.trim(),
        senderName: senderName.trim(),
        senderEmail: senderEmail.trim(),
        googleAppsScriptUrl: webhookUrl.trim(),
      });
      setSmtpPass('');
      setResendApiKey('');
      setEmailServerStatus({
        provider: data.provider || emailProvider,
        hasSmtp: Boolean(data.hasSmtp),
        hasResend: Boolean(data.hasResend),
        host: smtpHost.trim(),
        port: Number(smtpPort) || 587,
      });
      onFeedback(
        'Configuración de correo guardada de forma segura en el servidor. Ahora haz clic en "Validar Conexión de Correo".'
      );
      void fetchServerStatusAndLogs();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error guardando configuración de correo.');
    } finally {
      setSavingEmailConfig(false);
    }
  };

  const handleValidateEmailConnection = async () => {
    setValidatingEmail(true);
    setEmailValidationResult(null);
    try {
      const authHeader = await resolveAuthHeader();
      if (!authHeader) {
        setEmailValidationResult({ ok: false, text: 'Sesión de Super Administrador requerida.' });
        return;
      }
      const res = await fetch('/api/email/validate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: authHeader,
        },
        body: JSON.stringify({
          to: validateEmailTarget.trim() || ADMIN_PRIMARY_EMAIL,
          provider: emailProvider,
          smtpHost: smtpHost.trim() || undefined,
          smtpPort: Number(smtpPort) || 587,
          smtpUser: smtpUser.trim() || undefined,
          smtpPass: smtpPass.trim() || undefined,
          resendApiKey: resendApiKey.trim() || undefined,
          webhookUrl: webhookUrl.trim() || undefined,
          senderName: senderName.trim() || undefined,
          senderEmail: senderEmail.trim() || undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        provider?: string;
        detail?: string;
        attempts?: number;
        error?: string;
      };
      if (res.ok && data.ok) {
        const msg = `✅ Conexión de correo VALIDADA (${(data.provider || emailProvider).toUpperCase()} · ${data.attempts || 1} intento): ${data.detail || 'Correo real entregado'}`;
        setEmailValidationResult({ ok: true, text: msg });
        onFeedback(msg);
      } else {
        const msg = `❌ Error real del servidor: ${data.detail || data.error || 'No se pudo conectar. Verifica usuario, App Password o API Key.'}`;
        setEmailValidationResult({ ok: false, text: msg });
        onError(msg);
      }
      void fetchServerStatusAndLogs();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error de red validando correo.';
      setEmailValidationResult({ ok: false, text: `❌ ${msg}` });
      onError(msg);
    } finally {
      setValidatingEmail(false);
    }
  };

  // ---------- ACCIONES: WHATSAPP SWITCH MAESTRO & WABA ----------
  const handleSaveWhatsappAndAutomation = async (nextManualMode?: boolean) => {
    const resolvedManual = typeof nextManualMode === 'boolean' ? nextManualMode : whatsappManualMode;
    setSavingWaba(true);
    setSavingAutoRules(true);
    try {
      const authHeader = await resolveAuthHeader();
      const parsedTemplates = wabaTemplatesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      if (authHeader) {
        const res = await fetch('/api/automation/settings', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: authHeader,
          },
          body: JSON.stringify({
            autoCronEnabled,
            whatsappManualMode: resolvedManual,
            wabaPhoneNumberId: wabaPhoneId.replace(/[^0-9]/g, '').trim(),
            wabaBusinessAccountId: wabaBusinessId.replace(/[^0-9]/g, '').trim(),
            wabaWebhookVerifyToken: wabaVerifyToken.trim(),
            wabaAccessToken: wabaRuntimeToken.trim() || undefined,
            appsScriptUrl: webhookUrl.trim() || undefined,
            enabledChannels: cronChannels,
            cadenceToggles,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { hasWabaToken?: boolean };
          if (typeof data.hasWabaToken === 'boolean') setWabaServerReady(data.hasWabaToken);
        }
      }

      await onSaveAppConfig({
        whatsappManualMode: resolvedManual,
        whatsappDispatchMode: resolvedManual ? 'direct_wame' : 'api_auto',
        wabaPhoneNumberId: wabaPhoneId.replace(/[^0-9]/g, '').trim(),
        wabaBusinessAccountId: wabaBusinessId.replace(/[^0-9]/g, '').trim(),
        wabaWebhookVerifyToken: wabaVerifyToken.trim(),
        wabaApprovedTemplates: parsedTemplates,
      });
      setWabaRuntimeToken('');
      setWhatsappManualMode(resolvedManual);
      onFeedback(
        resolvedManual
          ? 'Motor actualizado: WhatsApp en Modo Manual Asistido (Cola wa.me) y reglas automáticas sincronizadas.'
          : 'Motor actualizado: WhatsApp en Modo Automático (Meta WABA Cloud API) con respaldo a Cola Manual.'
      );
      void fetchServerStatusAndLogs();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo guardar la configuración.');
    } finally {
      setSavingWaba(false);
      setSavingAutoRules(false);
    }
  };

  const handleTestWabaConnection = async () => {
    setTestingWaba(true);
    setWabaStatusResult(null);
    try {
      const authHeader = await resolveAuthHeader();
      if (!authHeader) {
        setWabaStatusResult({ ok: false, text: 'Sesión de Super Administrador requerida.' });
        return;
      }
      const res = await fetch('/api/automation/waba-test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: authHeader,
        },
        body: JSON.stringify({
          phoneNumberId: wabaPhoneId.trim(),
          accessToken: wabaRuntimeToken.trim() || undefined,
          testRecipientPhone: wabaTestPhone.trim() || undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        connected?: boolean;
        verifiedName?: string;
        displayPhoneNumber?: string;
        qualityRating?: string;
        testMessageId?: string;
        error?: string;
      };
      if (res.ok && data.connected) {
        const msg = `✅ Meta WABA conectado: ${data.verifiedName} (${data.displayPhoneNumber} · Calidad ${data.qualityRating})${data.testMessageId ? ` · ID ${data.testMessageId}` : ''}`;
        setWabaStatusResult({ ok: true, text: msg });
        onFeedback(msg);
      } else {
        const errMsg = data.error || 'No se pudo conectar con Meta WABA Cloud API.';
        setWabaStatusResult({ ok: false, text: `❌ ${errMsg}` });
        onError(errMsg);
      }
      void fetchServerStatusAndLogs();
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Error validando Meta WABA.';
      setWabaStatusResult({ ok: false, text: `❌ ${errMsg}` });
      onError(errMsg);
    } finally {
      setTestingWaba(false);
    }
  };

  const handleRunDailyCronNow = async (force = false) => {
    setRunningCron(true);
    setCronRunResult(null);
    try {
      const authHeader = await resolveAuthHeader();
      if (!authHeader) {
        onError('Sesión de Super Administrador requerida.');
        return;
      }
      const res = await fetch('/api/automation/run-daily-cron', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: authHeader,
        },
        body: JSON.stringify({ force }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        evaluated?: number;
        eligiblePremiumOrTrial?: number;
        dispatched?: number;
        skippedFree?: number;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        onError(data.error || 'No se pudo ejecutar el ciclo Cron.');
        return;
      }
      const msg = `Ciclo Cron completado: ${data.evaluated || 0} cuentas evaluadas · ${data.eligiblePremiumOrTrial || 0} elegibles (Premium/Prueba 7d) · ${data.dispatched || 0} alertas disparadas · ${data.skippedFree || 0} cuentas Plan Gratis omitidas automáticamente.`;
      setCronRunResult(msg);
      onFeedback(msg);
      void fetchServerStatusAndLogs();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error ejecutando Cron.');
    } finally {
      setRunningCron(false);
    }
  };

  // ---------- SUITE DE PRUEBAS REALES & CUMPLIMIENTO GOOGLE PLAY ----------
  const [testingFcmPush, setTestingFcmPush] = useState(false);
  const [testingSmtpQuick, setTestingSmtpQuick] = useState(false);
  const [quickTestBanner, setQuickTestBanner] = useState<{ ok: boolean; text: string } | null>(null);
  const [playHealth, setPlayHealth] = useState<{
    googlePlayCompliant?: boolean;
    externalCheckoutLinksRemoved?: boolean;
    privacyPolicyReady?: boolean;
    accountDeletionReady?: boolean;
    smtpConfigured?: boolean;
    fcmConfigured?: boolean;
    fcmRegisteredTokensCount?: number;
    cronSecretConfigured?: boolean;
    bogotaSchedule?: string;
    pushSubscriptionsCount?: number;
  } | null>(null);

  const refreshPlayComplianceDiagnostics = useCallback(async () => {
    try {
      const res = await fetch('/api/automation/health-diagnostics');
      if (res.ok) {
        const data = (await res.json()) as NonNullable<typeof playHealth>;
        setPlayHealth(data);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void refreshPlayComplianceDiagnostics();
  }, [refreshPlayComplianceDiagnostics]);

  const handleTestFcmPhonePush = async () => {
    setTestingFcmPush(true);
    setQuickTestBanner(null);
    try {
      const currentUser = auth.currentUser;
      if (currentUser) {
        await requestAndEnableDevicePush({
          uid: currentUser.uid,
          email: currentUser.email || ADMIN_PRIMARY_EMAIL,
          fullName: currentUser.displayName || 'Super Admin TRIBUTCALEND',
        });
      }
      const authHeader = await resolveAuthHeader();
      if (!authHeader) {
        setQuickTestBanner({ ok: false, text: 'Inicia sesión como Super Administrador para probar Push FCM.' });
        return;
      }
      const res = await fetch('/api/push/test-fcm', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: authHeader,
        },
        body: JSON.stringify({
          email: currentUser?.email || ADMIN_PRIMARY_EMAIL,
          title: 'TRIBUTCALEND · Prueba Push FCM en tu Teléfono',
          body: '¡Excelente! Tu teléfono y navegador reciben alertas nativas DIAN en tiempo real.',
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; detail?: string; error?: string };
      if (res.ok && data.ok) {
        playNotificationChime();
        const msg = `✅ Push enviado a tu dispositivo: ${data.detail || 'Entregado correctamente.'}`;
        setQuickTestBanner({ ok: true, text: msg });
        onFeedback(msg);
      } else {
        const msg = `⚠️ ${data.detail || data.error || 'Activa permisos de notificación en tu teléfono e intenta de nuevo.'}`;
        setQuickTestBanner({ ok: false, text: msg });
      }
      void refreshPlayComplianceDiagnostics();
    } catch (err) {
      setQuickTestBanner({
        ok: false,
        text: err instanceof Error ? err.message : 'Error enviando prueba Push FCM.',
      });
    } finally {
      setTestingFcmPush(false);
    }
  };

  const handleTestGmailSmtpQuick = async () => {
    setTestingSmtpQuick(true);
    setQuickTestBanner(null);
    try {
      const authHeader = await resolveAuthHeader();
      if (!authHeader) {
        setQuickTestBanner({ ok: false, text: 'Sesión de Super Administrador requerida.' });
        return;
      }
      const targetEmail = auth.currentUser?.email || ADMIN_PRIMARY_EMAIL;
      const res = await fetch('/api/email/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: authHeader,
        },
        body: JSON.stringify({
          to: targetEmail,
          subject: '[ALERTA TRIBUTARIA] Prueba Real Gmail SMTP · TRIBUTCALEND',
          text: 'Esta es una prueba real enviada desde el servidor SMTP de TRIBUTCALEND. Si lees este correo, tus alertas automáticas de las 8:00 a.m. hora Colombia están 100% operativas.',
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        serverResponse?: string;
        error?: string;
        detail?: string;
      };
      if (res.ok && data.ok) {
        playNotificationChime();
        const msg = `✅ Correo Gmail SMTP enviado a ${targetEmail}: ${data.serverResponse || data.detail || '250 OK'}`;
        setQuickTestBanner({ ok: true, text: msg });
        onFeedback(msg);
      } else {
        const msg = `⚠️ Gmail SMTP no completó el envío: ${data.error || data.detail || data.serverResponse || 'Verifica SMTP_USER y SMTP_PASS (contraseña de aplicación de 16 caracteres) en Secrets.'}`;
        setQuickTestBanner({ ok: false, text: msg });
      }
      void refreshPlayComplianceDiagnostics();
    } catch (err) {
      setQuickTestBanner({
        ok: false,
        text: err instanceof Error ? err.message : 'Error probando Gmail SMTP.',
      });
    } finally {
      setTestingSmtpQuick(false);
    }
  };

  // ---------- ACCIONES: COLA WHATSAPP MANUAL ----------
  const handleMarkWaQueueItemSent = async (item: ManualWhatsappQueueItem, nextStatus: 'enviado' | 'pendiente') => {
    setLoadingWaQueue(true);
    try {
      const authHeader = await resolveAuthHeader();
      if (!authHeader) return;
      const res = await fetch(`/api/automation/whatsapp-queue/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: authHeader,
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (res.ok) {
        setWaQueue((prev) =>
          prev.map((row) =>
            row.id === item.id
              ? {
                  ...row,
                  status: nextStatus,
                  sentAtISO: nextStatus === 'enviado' ? new Date().toISOString() : undefined,
                }
              : row
          )
        );
        onFeedback(
          nextStatus === 'enviado'
            ? `WhatsApp para ${item.recipientName} marcado como ENVIADO.`
            : `WhatsApp para ${item.recipientName} devuelto a PENDIENTE.`
        );
      }
    } finally {
      setLoadingWaQueue(false);
    }
  };

  const handleGenerateWaQueueFromPremiumUsers = async () => {
    const eligible = allRecipientOptions.filter((u) => u.isPremium || u.isTrial);
    if (eligible.length === 0) {
      onError('No hay usuarios Premium o Prueba 7 Días registrados todavía.');
      return;
    }
    setPopulatingWaQueue(true);
    try {
      const authHeader = await resolveAuthHeader();
      if (!authHeader) return;
      let added = 0;
      for (const u of eligible.slice(0, 20)) {
        const msgText = `⏰ Alerta TRIBUTCALEND: Hola ${u.name.split(' (')[0]}, recuerda revisar tu fecha límite oficial DIAN y tus topes vigentes en tu panel de TRIBUTCALEND para evitar sanciones desde 10 UVT. Ingresa ahora en ${window.location.origin}`;
        const res = await fetch('/api/automation/whatsapp-queue', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: authHeader,
          },
          body: JSON.stringify({
            recipientName: u.name.split(' (')[0],
            phone: u.phone || OFFICIAL_COLOMBIA_WHATSAPP,
            recipientEmail: u.email,
            planTier: u.isTrial ? 'Prueba 7 Días' : 'Premium',
            eventLabel: '[ALERTA TRIBUTARIA] Recordatorio Preventivo',
            messageText: msgText,
          }),
        });
        if (res.ok) added += 1;
      }
      onFeedback(`Se agregaron ${added} mensajes listos a la Cola de Envíos WhatsApp Manual.`);
      void fetchServerStatusAndLogs();
    } finally {
      setPopulatingWaQueue(false);
    }
  };

  // ---------- ACCIONES: PRUEBA REAL INMEDIATA (SIN COLA) & ENVÍO SEGMENTADO ----------
  const handleImmediateFullTest = async () => {
    const tpl = templates.find((t) => t.id === immediateTemplateId) || templates[0];
    if (!tpl) return;
    setImmediateBusy(true);
    setImmediateResult(null);
    try {
      const authHeader = await resolveAuthHeader();
      if (!authHeader) {
        onError('Inicia sesión como Super Administrador para disparar pruebas reales.');
        return;
      }
      const renderedSubject = hydrateTemplatePreview(tpl.emailSubject, 'Administrador (Prueba Real)');
      const renderedBody = hydrateTemplatePreview(tpl.emailBody, 'Administrador (Prueba Real)');
      const tag: OfficialTag =
        tpl.eventKey === 'biweekly_newsletter'
          ? '[BOLETÍN]'
          : tpl.eventKey === 'news_broadcast'
            ? '[NOTICIA]'
            : '[ALERTA TRIBUTARIA]';

      const res = await fetch('/api/automation/schedule-real-alert', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: authHeader,
        },
        body: JSON.stringify({
          subject: renderedSubject,
          messageText: renderedBody,
          tagLabel: tag,
          alertCategory: 'admin_test',
          scheduledForISO: new Date().toISOString(),
          channels: ['email', 'push', 'whatsapp', 'in_app'],
          whatsappManualMode,
          recipients: [
            {
              uid: auth.currentUser?.uid || 'admin-self',
              email: immediateEmail.trim() || ADMIN_PRIMARY_EMAIL,
              phone: immediatePhone.trim() || OFFICIAL_COLOMBIA_WHATSAPP,
              name: 'Administrador (Prueba Real)',
              planTier: 'Premium VIP',
              daysRemaining: 15,
            },
          ],
          wabaPhoneNumberId: wabaPhoneId.trim() || undefined,
          wabaAccessToken: wabaRuntimeToken.trim() || undefined,
          appsScriptUrl: webhookUrl.trim() || undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        logs?: RealLogRow[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        const errText = data.error || 'No se pudo enviar la prueba real inmediata.';
        setImmediateResult(`❌ ${errText}`);
        onError(errText);
        return;
      }
      if (auth.currentUser?.uid) {
        void createUserInAppNotification(auth.currentUser.uid, {
          title: renderedSubject,
          body: renderedBody,
          category: 'admin_broadcast',
          tagLabel: tag,
        }).catch(() => {});
      }
      const summary = (data.logs || [])
        .map((l) => `${l.channel.toUpperCase()}: ${l.status === 'entregada' || l.status === 'enviada' ? '✅' : '⚠️'} ${l.detail}`)
        .join(' | ');
      setImmediateResult(summary || '✅ Prueba real inmediata despachada en todos los canales.');
      onFeedback('Prueba Real Inmediata ejecutada. Revisa tu bandeja, tu dispositivo y el Log de Envíos.');
      void fetchServerStatusAndLogs();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error de red enviando prueba inmediata.';
      setImmediateResult(`❌ ${msg}`);
      onError(msg);
    } finally {
      setImmediateBusy(false);
    }
  };

  const handleManualSegmentedSend = async () => {
    const channels: ('email' | 'whatsapp' | 'push' | 'in_app')[] = [];
    if (manualChEmail) channels.push('email');
    if (manualChPush) channels.push('push');
    if (manualChWhatsapp) channels.push('whatsapp');
    if (manualChInApp) channels.push('in_app');
    if (channels.length === 0) {
      onError('Activa al menos un canal de envío.');
      return;
    }
    if (segmentedRecipients.length === 0) {
      onError('No hay destinatarios en el segmento seleccionado.');
      return;
    }
    if (!manualSubject.trim() || !manualBody.trim()) {
      onError('Escribe el asunto y el mensaje de la alerta manual.');
      return;
    }
    setSendingManualBroadcast(true);
    setManualSendFeedback(null);
    try {
      const authHeader = await resolveAuthHeader();
      if (!authHeader) {
        onError('Sesión de Super Administrador requerida.');
        return;
      }
      const res = await fetch('/api/automation/schedule-real-alert', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: authHeader,
        },
        body: JSON.stringify({
          subject: manualSubject.trim(),
          messageText: manualBody.trim(),
          tagLabel: manualTag,
          alertCategory: 'admin_test',
          scheduledForISO: new Date().toISOString(),
          channels,
          whatsappManualMode,
          recipients: segmentedRecipients.map((r) => ({
            uid: r.uid,
            email: r.email,
            phone: r.phone,
            name: r.name.split(' (')[0],
            planTier: r.isPremium ? 'Premium' : r.isTrial ? 'Prueba 7 Días' : 'Gratuito',
          })),
          wabaPhoneNumberId: wabaPhoneId.trim() || undefined,
          wabaAccessToken: wabaRuntimeToken.trim() || undefined,
          appsScriptUrl: webhookUrl.trim() || undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        logs?: RealLogRow[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        onError(data.error || 'Error enviando alerta manual segmentada.');
        return;
      }
      if (manualChInApp) {
        for (const r of segmentedRecipients.slice(0, 40)) {
          if (r.uid && !r.uid.startsWith('manual-') && r.uid !== 'admin-self') {
            void createUserInAppNotification(r.uid, {
              title: manualSubject.trim(),
              body: manualBody.trim(),
              category: 'admin_broadcast',
              tagLabel: manualTag,
            }).catch(() => {});
          }
        }
      }
      const okCount = (data.logs || []).filter((l) => l.status === 'entregada' || l.status === 'enviada').length;
      const msg = `✅ Envío manual completado para ${segmentedRecipients.length} destinatario(s) (${okCount}/${data.logs?.length || 0} entregas registradas con éxito).`;
      setManualSendFeedback(msg);
      onFeedback(msg);
      void fetchServerStatusAndLogs();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error de red enviando alerta manual.');
    } finally {
      setSendingManualBroadcast(false);
    }
  };

  // ---------- ACCIONES: PROGRAMADOR REAL (+1 / +2 MIN) ----------
  const toggleRecipientEmail = (email: string) => {
    const clean = email.trim().toLowerCase();
    setSelectedRecipientEmails((prev) =>
      prev.includes(clean) ? prev.filter((x) => x !== clean) : [...prev, clean]
    );
  };

  const handleEnableAdminDevicePush = async () => {
    setEnablingAdminPush(true);
    try {
      const res = await requestAndEnableDevicePush({
        uid: auth.currentUser?.uid || 'admin-self',
        email: auth.currentUser?.email || ADMIN_PRIMARY_EMAIL,
        fullName: 'Administrador TRIBUTCALEND',
      });
      setRealTestStatusMsg(res.message);
      if (res.ok) onFeedback(res.message);
      else onError(res.message);
      void fetchServerStatusAndLogs();
    } finally {
      setEnablingAdminPush(false);
    }
  };

  const handleScheduleRealOmnichannelAlert = async (immediateNow = false) => {
    const channels: ('email' | 'whatsapp' | 'push' | 'in_app')[] = [];
    if (realChEmail) channels.push('email');
    if (realChWhatsapp) channels.push('whatsapp');
    if (realChPush) channels.push('push');
    if (realChInApp) channels.push('in_app');
    if (channels.length === 0) {
      onError('Selecciona al menos un canal.');
      return;
    }
    const recipients = allRecipientOptions.filter((opt) =>
      selectedRecipientEmails.includes(opt.email)
    );
    if (recipients.length === 0) {
      onError('Selecciona al menos un destinatario.');
      return;
    }
    setSchedulingRealAlert(true);
    setRealTestStatusMsg(null);
    try {
      const authHeader = await resolveAuthHeader();
      if (!authHeader) {
        onError('Inicia sesión de Super Administrador.');
        return;
      }
      const scheduledIso = immediateNow
        ? new Date().toISOString()
        : new Date(realScheduledLocal).toISOString();

      const res = await fetch('/api/automation/schedule-real-alert', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: authHeader,
        },
        body: JSON.stringify({
          subject: realSubject.trim(),
          messageText: realMessage.trim(),
          tagLabel: '[ALERTA TRIBUTARIA]',
          alertCategory: realAlertCategory,
          scheduledForISO: scheduledIso,
          channels,
          whatsappManualMode,
          recipients: recipients.map((r) => ({
            uid: r.uid,
            email: r.email,
            phone: r.phone,
            name: r.name.split(' (')[0],
            planTier: r.isPremium ? 'Premium' : r.isTrial ? 'Prueba 7 Días' : 'Gratuito',
          })),
          wabaPhoneNumberId: wabaPhoneId.trim() || undefined,
          wabaAccessToken: wabaRuntimeToken.trim() || undefined,
          appsScriptUrl: webhookUrl.trim() || undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        immediate?: boolean;
        message?: string;
        error?: string;
        logs?: RealLogRow[];
      };
      if (!res.ok || !data.ok) {
        onError(data.error || 'No se pudo programar la alerta real.');
        return;
      }
      if (data.immediate && realChInApp) {
        for (const r of recipients.slice(0, 40)) {
          const targetUid =
            r.uid === 'admin-self' && auth.currentUser?.uid ? auth.currentUser.uid : r.uid;
          if (targetUid && !targetUid.startsWith('manual-') && targetUid !== 'admin-self') {
            void createUserInAppNotification(targetUid, {
              title: realSubject.trim(),
              body: realMessage.trim(),
              category:
                realAlertCategory === 'official_deadline'
                  ? 'official_deadline'
                  : realAlertCategory === 'custom_user'
                    ? 'custom_user'
                    : 'admin_broadcast',
              tagLabel: '[ALERTA TRIBUTARIA]',
            }).catch(() => {});
          }
        }
      }
      const msg = data.immediate
        ? `Alerta real despachada al instante (${data.logs?.length || channels.length} registros en el log).`
        : data.message || 'Alerta real programada con éxito en el servidor.';
      setRealTestStatusMsg(msg);
      onFeedback(msg);
      void fetchServerStatusAndLogs();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error de red programando alerta.');
    } finally {
      setSchedulingRealAlert(false);
    }
  };

  // ---------- ACCIONES: REINTENTO DE ENVÍO & AUTOCURACIÓN ----------
  const handleRetryDeliveryLog = async (log: RealLogRow) => {
    setRetryingLogId(log.id);
    try {
      const authHeader = await resolveAuthHeader();
      if (!authHeader) {
        onError('Sesión de Super Administrador requerida.');
        return;
      }
      const res = await fetch('/api/automation/retry-delivery', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: authHeader,
        },
        body: JSON.stringify({ logId: log.id }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        detail?: string;
        error?: string;
      };
      if (res.ok && data.ok) {
        onFeedback(`✅ Reintento exitoso (${log.channel.toUpperCase()}): ${data.detail || 'Entregado'}`);
      } else {
        onError(data.error || data.detail || 'El reintento falló. Verifica las credenciales o el dispositivo.');
      }
      void fetchServerStatusAndLogs();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error de red reintentando envío.');
    } finally {
      setRetryingLogId(null);
    }
  };

  const diagnosticAudit = useMemo(() => {
    const pushEmailSet = new Set(pushDevices.map((d) => d.email.trim().toLowerCase()));
    const failedEmailsMap = new Map<string, string>();
    for (const log of deliveryLogs) {
      if (log.status === 'error_entrega' || log.status === 'error_credencial') {
        const em = log.recipientEmail.trim().toLowerCase();
        if (!failedEmailsMap.has(em)) {
          failedEmailsMap.set(em, `${log.channel.toUpperCase()}: ${log.detail}`);
        }
      }
    }

    return users.map((u) => {
      const email = (u.email || '').trim().toLowerCase();
      const issues: string[] = [];
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        issues.push('Correo faltante o inválido');
      }
      const waDigits = (u.whatsapp || u.phone || '').replace(/[^0-9]/g, '');
      if (waDigits.length < 10) {
        issues.push('WhatsApp (+57) faltante o incompleto');
      }
      const docDigits = (u.documentNumber || '').replace(/[^0-9]/g, '');
      const lastTwo = (u.lastNitDigits || '').replace(/[^0-9]/g, '');
      if (docDigits.length < 6 || lastTwo.length !== 2) {
        issues.push('Cédula o últimos 2 dígitos incompletos');
      }
      if (!(u.city || '').trim() || !(u.country || '').trim()) {
        issues.push('Ciudad o País faltante');
      }
      const hasPushDevice = pushEmailSet.has(email) || u.pushSubscribed === true;
      if (u.pushPermissionStatus === 'denied') {
        issues.push('Push bloqueado en dispositivo');
      } else if (!hasPushDevice) {
        issues.push('Sin token Push activo');
      }
      const recentError = failedEmailsMap.get(email);
      if (recentError) {
        issues.push(`Error reciente: ${recentError.slice(0, 70)}`);
      }
      const isPremOrTrial =
        u.isPremium ||
        u.plan === 'premium' ||
        u.subscriptionTier === 'trial_7d' ||
        u.subscriptionTier === 'premium_monthly' ||
        u.subscriptionTier === 'premium_annual';
      return {
        user: u,
        hasPushDevice,
        recentError,
        issues,
        isPremOrTrial,
      };
    });
  }, [users, pushDevices, deliveryLogs]);

  const handleRunDiagnosticsScan = async () => {
    setScanningDevices(true);
    try {
      await fetchServerStatusAndLogs();
      setDiagnosticScanAt(new Date().toLocaleTimeString('es-CO'));
      onFeedback(
        `Diagnóstico completado: ${diagnosticAudit.length} usuarios auditados, ${pushDevicesCount} dispositivo(s) Push activos en servidor.`
      );
    } finally {
      setScanningDevices(false);
    }
  };

  const openRepairEditor = (u: UserProfile) => {
    setRepairUid(u.uid);
    setRepairName(u.displayName || '');
    setRepairDocument(u.documentNumber || '');
    setRepairDigits(u.lastNitDigits || '');
    setRepairWhatsapp(u.whatsapp || u.phone || '');
    setRepairCity(u.city || '');
    setRepairCountry(u.country || 'Colombia');
  };

  const handleSaveRepairedUser = async () => {
    if (!repairUid) return;
    const targetUser = users.find((x) => x.uid === repairUid);
    if (!targetUser) return;
    setSavingRepair(true);
    try {
      const cleanDoc = repairDocument.replace(/[^0-9]/g, '');
      const cleanDigits =
        repairDigits.replace(/[^0-9]/g, '').slice(-2) ||
        (cleanDoc.length >= 2 ? cleanDoc.slice(-2) : '');
      const cleanWa = repairWhatsapp.trim();
      await adminUpdateUserFullProfile(repairUid, {
        displayName: repairName.trim() || targetUser.displayName || targetUser.email,
        documentNumber: cleanDoc,
        lastNitDigits: cleanDigits,
        phone: targetUser.phone || cleanWa,
        whatsapp: cleanWa,
        city: repairCity.trim(),
        country: repairCountry.trim() || 'Colombia',
        plan: targetUser.plan || (targetUser.isPremium ? 'premium' : 'free'),
        isPremium: Boolean(targetUser.isPremium || targetUser.plan === 'premium'),
        subscriptionTier:
          targetUser.subscriptionTier || (targetUser.isPremium ? 'premium_annual' : 'free'),
        subscriptionExpiresAt: targetUser.subscriptionExpiresAt || '',
        role: targetUser.role || 'user',
        taxpayerType: 'persona_natural',
        regime: 'ordinario',
      });
      onFeedback('Ficha del cliente reparada y sincronizada en Firestore correctamente.');
      setRepairUid(null);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo actualizar la ficha del cliente.');
    } finally {
      setSavingRepair(false);
    }
  };

  const handleResendAlertToDiagnosedUser = async (u: UserProfile) => {
    setResendingUid(u.uid);
    try {
      const authHeader = await resolveAuthHeader();
      if (!authHeader) {
        onError('Sesión de Super Administrador requerida.');
        return;
      }
      const subject = 'Verificación de Alerta Omnicanal · TRIBUTCALEND';
      const body = `Hola ${u.displayName || 'Contribuyente'}, verificamos tu ficha tributaria (dígitos ${u.lastNitDigits || 'pendientes'}) y confirmamos que tus alertas automáticas de vencimiento DIAN están operativas.`;
      const res = await fetch('/api/automation/schedule-real-alert', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: authHeader,
        },
        body: JSON.stringify({
          subject,
          messageText: body,
          tagLabel: '[ALERTA TRIBUTARIA]',
          alertCategory: 'admin_test',
          scheduledForISO: new Date().toISOString(),
          channels: ['email', 'push', 'whatsapp', 'in_app'],
          whatsappManualMode,
          recipients: [
            {
              uid: u.uid,
              email: u.email,
              phone: u.whatsapp || u.phone || OFFICIAL_COLOMBIA_WHATSAPP,
              name: u.displayName || u.email,
              planTier: u.isPremium ? 'Premium' : u.subscriptionTier === 'trial_7d' ? 'Prueba 7 Días' : 'Gratuito',
            },
          ],
          wabaPhoneNumberId: wabaPhoneId.trim() || undefined,
          wabaAccessToken: wabaRuntimeToken.trim() || undefined,
          appsScriptUrl: webhookUrl.trim() || undefined,
        }),
      });
      if (res.ok) {
        void createUserInAppNotification(u.uid, {
          title: subject,
          body,
          category: 'admin_broadcast',
          tagLabel: '[ALERTA TRIBUTARIA]',
        }).catch(() => {});
        onFeedback(`Alerta de verificación reenviada por los 4 canales a ${u.email}.`);
        void fetchServerStatusAndLogs();
      } else {
        onError('No se pudo reenviar la alerta al cliente.');
      }
    } finally {
      setResendingUid(null);
    }
  };

  // ---------- ACCIONES: PLANTILLAS ----------
  const selectTemplate = (tpl: CustomNotificationTemplate) => {
    setSelectedId(tpl.id);
    setDraftName(tpl.name);
    setDraftEventKey(tpl.eventKey);
    setDraftSubject(tpl.emailSubject);
    setDraftEmailBody(tpl.emailBody);
    setDraftWhatsappBody(tpl.whatsappBody);
  };

  const persistTemplates = async (nextList: CustomNotificationTemplate[], successText: string) => {
    setSavingTemplates(true);
    try {
      setTemplates(nextList);
      await onSaveAppConfig({ customNotificationTemplates: nextList });
      onFeedback(successText);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudieron guardar las plantillas.');
    } finally {
      setSavingTemplates(false);
    }
  };

  const handleSaveCurrentTemplate = async () => {
    if (!selectedTemplate) return;
    const updated = templates.map((t) =>
      t.id === selectedTemplate.id
        ? {
            ...t,
            name: draftName.trim() || t.name,
            eventKey: draftEventKey.trim() || t.eventKey,
            emailSubject: draftSubject.trim(),
            emailBody: draftEmailBody.trim(),
            whatsappBody: draftWhatsappBody.trim(),
            updatedAtIso: new Date().toISOString(),
          }
        : t
    );
    await persistTemplates(updated, `Plantilla "${draftName}" guardada.`);
  };

  const handleCreateNewTemplate = async () => {
    const newTpl: CustomNotificationTemplate = {
      id: `tpl_custom_${Date.now()}`,
      name: 'Nueva Plantilla Personalizada',
      eventKey: `custom_${Date.now()}`,
      emailSubject: 'Notificación TRIBUTCALEND para {{nombre}}',
      emailBody: 'Hola {{nombre}},\n\nEscribe aquí tu mensaje tributario.',
      whatsappBody: 'Hola {{nombre}}, tienes una actualización importante en TRIBUTCALEND.',
      updatedAtIso: new Date().toISOString(),
    };
    const nextList = [...templates, newTpl];
    selectTemplate(newTpl);
    await persistTemplates(nextList, 'Nueva plantilla creada.');
  };

  const handleCloneTemplate = async () => {
    if (!selectedTemplate) return;
    const cloned: CustomNotificationTemplate = {
      ...selectedTemplate,
      id: `tpl_clone_${Date.now()}`,
      name: `${draftName} (Copia)`,
      eventKey: `${draftEventKey}_copia`,
      isDefault: false,
      updatedAtIso: new Date().toISOString(),
    };
    const nextList = [...templates, cloned];
    selectTemplate(cloned);
    await persistTemplates(nextList, `Plantilla clonada como "${cloned.name}".`);
  };

  const handleDeleteTemplate = async () => {
    if (!selectedTemplate || templates.length <= 1) return;
    const nextList = templates.filter((t) => t.id !== selectedTemplate.id);
    selectTemplate(nextList[0]);
    await persistTemplates(nextList, 'Plantilla eliminada.');
  };

  const handleComposeWithAi = async () => {
    setGeneratingAi(true);
    try {
      const result = await adminComposeNotificationWithGeminiApi({
        model: appConfig.adminGeminiModel || 'gemini-2.5-flash',
        mode: 'reminder',
        topicHint: `Plantilla "${draftName}" (${draftEventKey}). Marca independiente TRIBUTCALEND. Nunca mencionar Formulario 210, F210 ni especialista.`,
        targetSegment: 'Personas Naturales en Colombia (Usuarios Premium y Prueba)',
        authHeader: adminBearerToken ? `Bearer ${adminBearerToken}` : '',
      });
      if (result.ok) {
        if (result.subject) setDraftSubject(result.subject);
        const composedBody =
          result.bodyParagraphs && result.bodyParagraphs.length > 0
            ? result.bodyParagraphs.join('\n\n')
            : result.htmlBody
              ? result.htmlBody.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
              : '';
        if (composedBody) setDraftEmailBody(composedBody);
        if (result.whatsappDigest) setDraftWhatsappBody(result.whatsappDigest);
        onFeedback('Plantilla redactada con IA. Revisa y haz clic en Guardar.');
      } else {
        onError(result.error || 'No pudimos redactar la plantilla con IA.');
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error generando texto con IA.');
    } finally {
      setGeneratingAi(false);
    }
  };

  const emailReady =
    (emailServerStatus.provider === 'smtp' && emailServerStatus.hasSmtp) ||
    (emailServerStatus.provider === 'resend' && emailServerStatus.hasResend) ||
    (emailServerStatus.provider === 'webhook' && Boolean(webhookUrl));

  return (
    <div className="space-y-6">
      {/* CABECERA EJECUTIVA + RADAR DE ESTADO OMNICANAL EN VIVO */}
      <div className="rounded-3xl border border-[#DDD6FE] bg-white p-6 space-y-5 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#E2E8F0] pb-4">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#6D28D9] flex items-center gap-1.5">
              <BellRing className="h-3.5 w-3.5" />
              <span>Motor Omnicanal de Alertas Automáticas · Producción</span>
            </p>
            <h2 className="mt-1 text-xl font-extrabold text-[#0F172A]">
              Centro Avanzado de Notificaciones (Correo · Push Multidispositivo · WhatsApp)
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Configura en segundos las alertas automáticas exclusivas para <strong>Premium y Prueba 7 Días</strong>, valida envíos reales y gestiona tu Cola Manual WhatsApp.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={enablingAdminPush}
              onClick={() => void handleEnableAdminDevicePush()}
              className="tc-btn-3d-secondary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold"
            >
              {enablingAdminPush ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Smartphone className="h-3.5 w-3.5 text-[#4C1D95]" />
              )}
              <span>Activar Push en ESTE Dispositivo</span>
            </button>
            <button
              type="button"
              disabled={runningCron}
              onClick={() => void handleRunDailyCronNow(false)}
              className="tc-btn-3d inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold"
            >
              {runningCron ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              <span>Ejecutar Ciclo Cron Ahora</span>
            </button>
          </div>
        </div>

        {/* SUITE DE PRUEBAS REALES Y CHECKLIST GOOGLE PLAY */}
        <div className="rounded-2xl border border-[#DDD6FE] bg-gradient-to-br from-[#FAF5FF] via-white to-[#F8FAFC] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#4C1D95] flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-[#059669]" />
                <span>Suite de Pruebas Reales &amp; Cumplimiento Google Play Store</span>
              </p>
              <p className="text-xs text-[#475569] mt-0.5">
                Valida en vivo notificaciones Push FCM, correo Gmail SMTP, Cron 8:00 a.m. Colombia y sonido de latido antes de publicar.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void refreshPlayComplianceDiagnostics()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-white px-3 py-1.5 text-[11px] font-bold text-[#4C1D95] hover:bg-[#F5F3FF]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Actualizar diagnóstico</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <button
              type="button"
              disabled={testingFcmPush}
              onClick={() => void handleTestFcmPhonePush()}
              className="tc-btn-3d inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-bold text-white disabled:opacity-60"
            >
              {testingFcmPush ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Smartphone className="h-3.5 w-3.5" />
              )}
              <span>Probar Push FCM en mi teléfono</span>
            </button>

            <button
              type="button"
              disabled={testingSmtpQuick}
              onClick={() => void handleTestGmailSmtpQuick()}
              className="tc-btn-3d-secondary inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-bold text-[#2E1065] disabled:opacity-60"
            >
              {testingSmtpQuick ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Mail className="h-3.5 w-3.5 text-[#4C1D95]" />
              )}
              <span>Probar Correo Gmail SMTP</span>
            </button>

            <button
              type="button"
              disabled={runningCron}
              onClick={() => void handleRunDailyCronNow(true)}
              className="tc-btn-3d-secondary inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-bold text-[#2E1065] disabled:opacity-60"
            >
              {runningCron ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Zap className="h-3.5 w-3.5 text-[#6D28D9]" />
              )}
              <span>Ejecutar Cron de Alertas Ahora</span>
            </button>

            <button
              type="button"
              onClick={() => {
                playDeadlineHeartbeat(15, { force: true });
                setQuickTestBanner({
                  ok: true,
                  text: '🔊 Reproduciendo sonido de latido NORMAL (preventivo, > 2 días para vencimiento).',
                });
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-white px-3 py-2.5 text-xs font-bold text-[#4C1D95] hover:bg-[#F5F3FF]"
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>Latido Normal (&gt;2d)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                playDeadlineHeartbeat(1, { force: true });
                setQuickTestBanner({
                  ok: true,
                  text: '🚨 Reproduciendo sonido de latido URGENTE (≤ 2 días para vencimiento DIAN).',
                });
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-2.5 text-xs font-bold text-[#991B1B] hover:bg-[#FEE2E2]"
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>Latido Urgente (≤2d)</span>
            </button>
          </div>

          {quickTestBanner && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                quickTestBanner.ok
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-amber-200 bg-amber-50 text-amber-900'
              }`}
            >
              {quickTestBanner.text}
            </div>
          )}

          {/* Checklist en vivo de Cumplimiento Google Play Store */}
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 space-y-2">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#0F172A]">
              Checklist de Cumplimiento Google Play Store &amp; PWABuilder
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-[11px]">
              {[
                {
                  ok: playHealth?.externalCheckoutLinksRemoved !== false,
                  label: '0 enlaces externos Wompi en la app (Google Play Billing)',
                },
                {
                  ok: playHealth?.privacyPolicyReady !== false,
                  label: 'Política de Privacidad Ley 1581/2012 accesible',
                },
                {
                  ok: playHealth?.accountDeletionReady !== false,
                  label: 'Eliminación de cuenta y datos activa en Configuración',
                },
                {
                  ok: Boolean(playHealth?.smtpConfigured),
                  label: playHealth?.smtpConfigured
                    ? 'Gmail SMTP configurado (SMTP_USER + SMTP_PASS)'
                    : 'Pendiente cargar SMTP_USER / SMTP_PASS en Secrets',
                },
                {
                  ok: Boolean(playHealth?.fcmConfigured),
                  label: playHealth?.fcmConfigured
                    ? `FCM HTTP v1 activo (${playHealth?.fcmRegisteredTokensCount || 0} token(s))`
                    : 'Web Push VAPID activo · Opcional: cargar FCM_CLIENT_EMAIL + FCM_PRIVATE_KEY',
                },
                {
                  ok: Boolean(playHealth?.cronSecretConfigured),
                  label: playHealth?.cronSecretConfigured
                    ? `Cron protegido (${playHealth?.bogotaSchedule || '08:00 America/Bogota'})`
                    : 'Cron 8:00 AM activo · Recom.: cargar CRON_SECRET en Secrets',
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 font-semibold ${
                    item.ok
                      ? 'border-emerald-200 bg-emerald-50/60 text-emerald-900'
                      : 'border-amber-200 bg-amber-50/60 text-amber-900'
                  }`}
                >
                  {item.ok ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  ) : (
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                  )}
                  <span>{item.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 4 Indicadores de Salud Omnicanal */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div
            className={`rounded-2xl border p-3.5 ${
              emailReady
                ? 'border-emerald-200 bg-emerald-50/50'
                : 'border-amber-200 bg-amber-50/60'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#475569]">
                Canal 1 · Correo Real
              </span>
              <Mail className={`h-4 w-4 ${emailReady ? 'text-emerald-600' : 'text-amber-600'}`} />
            </div>
            <p className="mt-1 text-sm font-extrabold text-[#0F172A]">
              {emailReady
                ? `Activo (${emailServerStatus.provider.toUpperCase()})`
                : 'Configura SMTP / Resend'}
            </p>
            <p className="text-[11px] text-[#64748B] mt-0.5">
              3 reintentos automáticos + Log exacto
            </p>
          </div>

          <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF]/60 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#4C1D95]">
                Canal 2 · Push Multidispositivo
              </span>
              <Smartphone className="h-4 w-4 text-[#6D28D9]" />
            </div>
            <p className="mt-1 text-sm font-extrabold text-[#0F172A] font-tabular">
              {pushDevicesCount} dispositivo(s) activo(s)
            </p>
            <p className="text-[11px] text-[#64748B] mt-0.5">
              Celular, tablet y computador (Web Push)
            </p>
          </div>

          <div
            className={`rounded-2xl border p-3.5 ${
              whatsappManualMode
                ? 'border-emerald-200 bg-emerald-50/40'
                : wabaServerReady
                  ? 'border-emerald-300 bg-emerald-50/70'
                  : 'border-amber-200 bg-amber-50/50'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#065F46]">
                Canal 3 · WhatsApp
              </span>
              <MessageCircle className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-1 text-sm font-extrabold text-[#0F172A]">
              {whatsappManualMode
                ? `Cola Manual (${pendingWaCount} pend.)`
                : wabaServerReady
                  ? 'Meta WABA Automático'
                  : 'WABA sin Token (Usa Cola)'}
            </p>
            <p className="text-[11px] text-[#64748B] mt-0.5">
              Switch Manual wa.me ↔ API Cloud
            </p>
          </div>

          <div className="rounded-2xl border border-[#DDD6FE] bg-white p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#4C1D95]">
                Cron Diario Automático
              </span>
              <Activity className="h-4 w-4 text-[#6D28D9]" />
            </div>
            <p className="mt-1 text-sm font-extrabold text-[#0F172A] font-tabular">
              {autoCronEnabled ? 'ACTIVO' : 'PAUSADO'} · {eligibleSubscribersCount}/{enrolledSubscribersCount} elegibles
            </p>
            <p className="text-[11px] text-[#64748B] mt-0.5">
              Solo Premium y Prueba 7 Días
            </p>
          </div>
        </div>

        {cronRunResult && (
          <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-4 py-3 text-xs font-semibold text-[#2E1065]">
            {cronRunResult}
          </div>
        )}

        {/* Navegación por Sub-Pestañas Limpia y Guiada */}
        <div className="flex flex-wrap gap-2 pt-1">
          {[
            { id: 'setup' as const, label: '1. Configuración Fácil', icon: Settings2 },
            {
              id: 'wa_queue' as const,
              label: `2. Cola WhatsApp Manual${pendingWaCount > 0 ? ` (${pendingWaCount})` : ''}`,
              icon: MessageCircle,
            },
            { id: 'manual_send' as const, label: '3. Prueba Inmediata y Envío Manual', icon: Zap },
            {
              id: 'scheduler_logs' as const,
              label: `4. Programador (+1/+2m) y Log (${deliveryLogs.length})`,
              icon: CalendarClock,
            },
            { id: 'templates' as const, label: `5. Plantillas Maestras (${templates.length})`, icon: Edit3 },
            {
              id: 'diagnostics' as const,
              label: `6. Autocuración y Diagnóstico (${diagnosticAudit.filter((d) => d.issues.length > 0).length})`,
              icon: Wrench,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-extrabold transition-all ${
                  active
                    ? 'bg-gradient-to-r from-[#2E1065] to-[#6D28D9] text-white shadow-md'
                    : 'border border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:border-[#8B5CF6] hover:bg-[#F5F3FF]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ================= TAB 1: CONFIGURACIÓN FÁCIL (CORREO + WHATSAPP + PUSH + CRON) ================= */}
      {activeTab === 'setup' && (
        <div className="space-y-6">
          {/* PASO 1: CORREO ELECTRÓNICO REAL OBLIGATORIO */}
          <div className="rounded-3xl border border-[#DDD6FE] bg-white p-6 space-y-5 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] pb-4">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#6D28D9] flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5" />
                  <span>Paso 1 · Canal Correo Electrónico Obligatorio (Cero Fallos Silenciosos)</span>
                </p>
                <h3 className="text-base font-extrabold text-[#0F172A] mt-0.5">
                  Conecta tu Servidor de Correo Real (SMTP, Resend API o Webhook)
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Incluye hasta 3 reintentos automáticos ante fallos temporales, etiqueta oficial ([ALERTA TRIBUTARIA] / [BOLETÍN] / [NOTICIA]) y botón 3D para abrir TRIBUTCALEND.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[11px] font-bold text-emerald-800">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Secretos blindados solo en el servidor</span>
              </span>
            </div>

            {/* Selector visual del proveedor */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                {
                  id: 'smtp' as const,
                  title: 'SMTP Directo (Recomendado)',
                  desc: 'Gmail (App Password), Zoho, Hostinger o Outlook.',
                },
                {
                  id: 'resend' as const,
                  title: 'Resend API',
                  desc: 'Entrega transaccional de alta velocidad vía API Key.',
                },
                {
                  id: 'webhook' as const,
                  title: 'Webhook / Google Apps Script',
                  desc: 'Despacho vía URL Web App configurada en tu Google Workspace.',
                },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setEmailProvider(opt.id)}
                  className={`rounded-2xl border p-4 text-left transition-all ${
                    emailProvider === opt.id
                      ? 'border-[#4C1D95] bg-[#F5F3FF] ring-2 ring-[#DDD6FE]'
                      : 'border-[#E2E8F0] bg-white hover:border-[#8B5CF6]'
                  }`}
                >
                  <p className="text-xs font-extrabold text-[#0F172A]">{opt.title}</p>
                  <p className="text-[11px] text-[#64748B] mt-1">{opt.desc}</p>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block font-bold text-[#0F172A] mb-1">Nombre Remitente</label>
                <input
                  type="text"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] focus:bg-white focus:border-[#6D28D9] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-bold text-[#0F172A] mb-1">Correo Remitente (From)</label>
                <input
                  type="email"
                  value={senderEmail}
                  onChange={(e) => setSenderEmail(e.target.value)}
                  className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] focus:bg-white focus:border-[#6D28D9] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-bold text-[#0F172A] mb-1">
                  Correo Destino para Validación
                </label>
                <input
                  type="email"
                  value={validateEmailTarget}
                  onChange={(e) => setValidateEmailTarget(e.target.value)}
                  className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] focus:bg-white focus:border-[#6D28D9] focus:outline-none"
                />
              </div>

              {emailProvider === 'smtp' && (
                <>
                  <div>
                    <label className="block font-bold text-[#0F172A] mb-1">Servidor SMTP Host</label>
                    <input
                      type="text"
                      value={smtpHost}
                      onChange={(e) => setSmtpHost(e.target.value)}
                      placeholder="smtp.gmail.com"
                      className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 font-mono text-xs text-[#0F172A]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#0F172A] mb-1">Puerto SMTP</label>
                    <input
                      type="number"
                      value={smtpPort}
                      onChange={(e) => setSmtpPort(e.target.value)}
                      placeholder="587"
                      className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 font-tabular text-xs text-[#0F172A]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#0F172A] mb-1">Usuario SMTP (Correo)</label>
                    <input
                      type="email"
                      value={smtpUser}
                      onChange={(e) => setSmtpUser(e.target.value)}
                      placeholder="didu0428@gmail.com"
                      className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A]"
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-3">
                    <label className="block font-bold text-[#0F172A] mb-1">
                      Contraseña / App Password SMTP {emailServerStatus.hasSmtp ? '(Ya configurada en servidor — ingresa solo si deseas cambiarla)' : '(Obligatoria para activar SMTP)'}
                    </label>
                    <input
                      type="password"
                      value={smtpPass}
                      onChange={(e) => setSmtpPass(e.target.value)}
                      placeholder="Contraseña de aplicación de 16 caracteres (Google / Zoho / Hostinger)"
                      className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 font-mono text-xs text-[#0F172A]"
                    />
                  </div>
                </>
              )}

              {emailProvider === 'resend' && (
                <div className="sm:col-span-2 lg:col-span-3">
                  <label className="block font-bold text-[#0F172A] mb-1">
                    Resend API Key {emailServerStatus.hasResend ? '(Ya configurada en servidor)' : '(re_...)'}
                  </label>
                  <input
                    type="password"
                    value={resendApiKey}
                    onChange={(e) => setResendApiKey(e.target.value)}
                    placeholder="re_xxxxxxxxxxxxxxxxxxxxxxxxxx"
                    className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 font-mono text-xs text-[#0F172A]"
                  />
                </div>
              )}

              {emailProvider === 'webhook' && (
                <div className="sm:col-span-2 lg:col-span-3">
                  <label className="block font-bold text-[#0F172A] mb-1">
                    URL Webhook / Google Apps Script Web App
                  </label>
                  <input
                    type="url"
                    value={webhookUrl}
                    onChange={(e) => setWebhookUrl(e.target.value)}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 font-mono text-xs text-[#0F172A]"
                  />
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                disabled={savingEmailConfig}
                onClick={() => void handleSaveEmailConfig()}
                className="tc-btn-3d-secondary inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold disabled:opacity-60"
              >
                {savingEmailConfig ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4 text-[#4C1D95]" />
                )}
                <span>Guardar Credenciales en Servidor</span>
              </button>
              <button
                type="button"
                disabled={validatingEmail}
                onClick={() => void handleValidateEmailConnection()}
                className="tc-btn-3d inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold disabled:opacity-60"
              >
                {validatingEmail ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                <span>Validar Conexión de Correo (Envío Real)</span>
              </button>
            </div>

            {emailValidationResult && (
              <div
                className={`rounded-2xl border px-4 py-3 text-xs font-semibold ${
                  emailValidationResult.ok
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                    : 'border-red-300 bg-red-50 text-red-900'
                }`}
              >
                {emailValidationResult.text}
              </div>
            )}
          </div>

          {/* PASO 2: WHATSAPP SWITCH MAESTRO (COLA MANUAL WA.ME <-> META WABA API) */}
          <div className="rounded-3xl border border-[#DDD6FE] bg-white p-6 space-y-5 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] pb-4">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#047857] flex items-center gap-1.5">
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>Paso 2 · Interruptor Maestro de WhatsApp</span>
                </p>
                <h3 className="text-base font-extrabold text-[#0F172A] mt-0.5">
                  Modo Manual Asistido (wa.me) vs. WhatsApp Business Cloud API
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  El modo manual está activo por defecto para enviar alertas sin costo de API; cuando desees automatizar 100%, activa el switch de Meta WABA sin cambiar una sola línea de código.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => void handleSaveWhatsappAndAutomation(true)}
                className={`rounded-2xl border-2 p-4 text-left transition-all ${
                  whatsappManualMode
                    ? 'border-emerald-600 bg-emerald-50/70 shadow-sm'
                    : 'border-[#E2E8F0] bg-white hover:border-emerald-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#0F172A]">
                    Modo Manual Asistido (wa.me — Por Defecto)
                  </span>
                  {whatsappManualMode && (
                    <span className="rounded-md bg-emerald-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                      ACTIVO
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#334155] mt-1.5 leading-relaxed">
                  Todas las alertas WhatsApp quedan listas en tu <strong>Cola de Envíos WhatsApp Manual</strong> con botón directo 1-clic y registro de enviado. Cero costos de API.
                </p>
              </button>

              <button
                type="button"
                onClick={() => void handleSaveWhatsappAndAutomation(false)}
                className={`rounded-2xl border-2 p-4 text-left transition-all ${
                  !whatsappManualMode
                    ? 'border-[#4C1D95] bg-[#F5F3FF] shadow-sm'
                    : 'border-[#E2E8F0] bg-white hover:border-[#8B5CF6]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#0F172A]">
                    Modo Automático (Meta WhatsApp Business API)
                  </span>
                  {!whatsappManualMode && (
                    <span className="rounded-md bg-[#4C1D95] px-2 py-0.5 text-[10px] font-extrabold text-white">
                      ACTIVO
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#334155] mt-1.5 leading-relaxed">
                  Envía mensajes automáticos en segundo plano vía Meta Cloud API. Si falta token o expira, respalda automáticamente en tu Cola Manual para no perder ninguna alerta.
                </p>
              </button>
            </div>

            {!whatsappManualMode && (
              <div className="rounded-2xl border border-[#DDD6FE] bg-[#F8FAFC] p-4 space-y-4">
                <div className="flex items-center gap-2 text-xs font-extrabold text-[#2E1065]">
                  <KeyRound className="h-4 w-4 text-[#6D28D9]" />
                  <span>Credenciales Meta WhatsApp Business Cloud API (WABA)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block font-bold text-[#0F172A] mb-1">Phone Number ID</label>
                    <input
                      type="text"
                      value={wabaPhoneId}
                      onChange={(e) => setWabaPhoneId(e.target.value)}
                      placeholder="Ej. 109482716253412"
                      className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 font-mono text-xs text-[#0F172A]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#0F172A] mb-1">
                      Business Account ID (WABA ID)
                    </label>
                    <input
                      type="text"
                      value={wabaBusinessId}
                      onChange={(e) => setWabaBusinessId(e.target.value)}
                      placeholder="Ej. 102938475610293"
                      className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 font-mono text-xs text-[#0F172A]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#0F172A] mb-1">
                      Access Token Meta (Solo memoria del servidor)
                    </label>
                    <input
                      type="password"
                      value={wabaRuntimeToken}
                      onChange={(e) => setWabaRuntimeToken(e.target.value)}
                      placeholder={wabaServerReady ? 'Token ya activo en servidor' : 'EAAG...'}
                      className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 font-mono text-xs text-[#0F172A]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#0F172A] mb-1">Verify Token Webhook</label>
                    <input
                      type="text"
                      value={wabaVerifyToken}
                      onChange={(e) => setWabaVerifyToken(e.target.value)}
                      placeholder="tributcalend_waba_verify"
                      className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 font-mono text-xs text-[#0F172A]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#0F172A] mb-1">
                      Plantillas aprobadas (separadas por coma)
                    </label>
                    <input
                      type="text"
                      value={wabaTemplatesText}
                      onChange={(e) => setWabaTemplatesText(e.target.value)}
                      className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#0F172A] mb-1">
                      Teléfono de prueba (+57...)
                    </label>
                    <input
                      type="text"
                      value={wabaTestPhone}
                      onChange={(e) => setWabaTestPhone(e.target.value)}
                      className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 font-tabular text-xs text-[#0F172A]"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={savingWaba}
                    onClick={() => void handleSaveWhatsappAndAutomation(false)}
                    className="tc-btn-3d-secondary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold"
                  >
                    {savingWaba ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                    <span>Guardar Credenciales WABA</span>
                  </button>
                  <button
                    type="button"
                    disabled={testingWaba}
                    onClick={() => void handleTestWabaConnection()}
                    className="tc-btn-3d inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold"
                  >
                    {testingWaba ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                    <span>Probar Conexión WABA Real</span>
                  </button>
                </div>
                {wabaStatusResult && (
                  <p
                    className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                      wabaStatusResult.ok
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                        : 'border-red-300 bg-red-50 text-red-900'
                    }`}
                  >
                    {wabaStatusResult.text}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* PASO 3: REGLAS DEL MOTOR AUTOMÁTICO (CRON DIARIO + CANALES + CADENCIA + DISPOSITIVOS PUSH) */}
          <div className="rounded-3xl border border-[#DDD6FE] bg-white p-6 space-y-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#6D28D9] flex items-center gap-1.5">
                  <Activity className="h-3.5 w-3.5" />
                  <span>Paso 3 · Motor Automático Diario y Dispositivos Push Suscritos</span>
                </p>
                <h3 className="text-base font-extrabold text-[#0F172A] mt-0.5">
                  Control Total de Canales Activos y Cadencia Progresiva DIAN
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Regla estricta blindada: el Cron evalúa únicamente usuarios <strong>Premium y Prueba 7 Días</strong>. Los usuarios Plan Gratis nunca reciben alertas automáticas de vencimiento.
                </p>
              </div>
              <label className="inline-flex items-center gap-2.5 rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-4 py-2 text-xs font-extrabold text-[#2E1065] cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoCronEnabled}
                  onChange={(e) => setAutoCronEnabled(e.target.checked)}
                  className="h-4 w-4 accent-[#4C1D95]"
                />
                <span>Motor Cron Automático {autoCronEnabled ? 'ENCENDIDO' : 'PAUSADO'}</span>
              </label>
            </div>

            {/* Canales habilitados en automático */}
            <div className="space-y-2">
              <p className="text-xs font-extrabold text-[#0F172A]">
                Canales activos para envíos automáticos:
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                {[
                  { key: 'email' as const, label: 'Correo Electrónico (Obligatorio)' },
                  { key: 'push' as const, label: 'Push Nativo (Celular / Tablet / PC)' },
                  { key: 'whatsapp' as const, label: 'WhatsApp (Cola Manual / WABA)' },
                  { key: 'in_app' as const, label: 'Campanita Interna TRIBUTCALEND' },
                ].map((ch) => (
                  <label
                    key={ch.key}
                    className={`flex items-center gap-2.5 rounded-2xl border p-3 font-bold cursor-pointer ${
                      cronChannels[ch.key]
                        ? 'border-[#4C1D95] bg-[#F5F3FF] text-[#2E1065]'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={cronChannels[ch.key]}
                      onChange={(e) =>
                        setCronChannels((prev) => ({ ...prev, [ch.key]: e.target.checked }))
                      }
                      className="h-4 w-4 accent-[#4C1D95]"
                    />
                    <span>{ch.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Cadencia progresiva interactiva */}
            <div className="space-y-2">
              <p className="text-xs font-extrabold text-[#0F172A]">
                Ventanas de cadencia progresiva activas:
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 text-[11px]">
                {[
                  { key: 'd180' as const, label: '180 días', freq: '1 / mes' },
                  { key: 'd150' as const, label: '150 días', freq: '1 / mes' },
                  { key: 'd120' as const, label: '120 días', freq: '1 / mes' },
                  { key: 'd90' as const, label: '90 días', freq: '3 / mes' },
                  { key: 'd60' as const, label: '60 días', freq: '4 / mes' },
                  { key: 'd30' as const, label: '30 días', freq: '6 / mes' },
                  { key: 'd0' as const, label: 'Día Límite', freq: '4 / día', urgent: true },
                  { key: 'overdue' as const, label: 'Vencida', freq: 'Crítica diaria', urgent: true },
                ].map((c) => {
                  const active = cadenceToggles[c.key];
                  return (
                    <label
                      key={c.key}
                      className={`rounded-xl border p-2.5 cursor-pointer transition-all ${
                        active
                          ? c.urgent
                            ? 'border-red-300 bg-red-50 text-red-900'
                            : 'border-[#8B5CF6] bg-[#F5F3FF] text-[#2E1065]'
                          : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#94A3B8]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-extrabold font-tabular">{c.label}</span>
                        <input
                          type="checkbox"
                          checked={active}
                          onChange={(e) =>
                            setCadenceToggles((prev) => ({ ...prev, [c.key]: e.target.checked }))
                          }
                          className="h-3.5 w-3.5 accent-[#4C1D95]"
                        />
                      </div>
                      <p className="mt-1 text-[10px] font-semibold opacity-90">{c.freq}</p>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                disabled={savingAutoRules}
                onClick={() => void handleSaveWhatsappAndAutomation()}
                className="tc-btn-3d inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold"
              >
                {savingAutoRules ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                <span>Guardar Reglas del Motor Automático</span>
              </button>
              <button
                type="button"
                disabled={runningCron}
                onClick={() => void handleRunDailyCronNow(true)}
                className="tc-btn-3d-secondary inline-flex items-center gap-2 px-4 py-2 text-xs font-bold"
              >
                <Zap className="h-3.5 w-3.5 text-[#4C1D95]" />
                <span>Forzar Prueba Cron en Elegibles Ahora</span>
              </button>
            </div>

            {/* Dispositivos Push Suscritos */}
            <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-extrabold text-[#0F172A] flex items-center gap-1.5">
                  <Smartphone className="h-4 w-4 text-[#4C1D95]" />
                  <span>Dispositivos Push Conectados ({pushDevices.length})</span>
                </p>
                <button
                  type="button"
                  onClick={() => void handleEnableAdminDevicePush()}
                  className="text-xs font-bold text-[#4C1D95] hover:underline"
                >
                  + Registrar este dispositivo ahora
                </button>
              </div>
              {pushDevices.length === 0 ? (
                <p className="text-[11px] text-[#64748B]">
                  Aún no hay dispositivos Push suscritos en este servidor. Haz clic en <strong>"Activar Push en ESTE Dispositivo"</strong> arriba para conectar tu teléfono, tablet o computador ahora mismo.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {pushDevices.slice(0, 9).map((d) => (
                    <div
                      key={d.id}
                      className="rounded-xl border border-[#DDD6FE] bg-white px-3 py-2 text-[11px]"
                    >
                      <p className="font-bold text-[#0F172A] truncate">{d.fullName || d.email}</p>
                      <p className="text-[#64748B] truncate">{d.email}</p>
                      <p className="text-[10px] text-emerald-700 font-semibold mt-0.5">
                        Activo · {new Date(d.updatedAt).toLocaleString('es-CO')}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 2: COLA DE ENVÍOS WHATSAPP MANUAL ================= */}
      {activeTab === 'wa_queue' && (
        <div className="rounded-3xl border border-[#DDD6FE] bg-white p-6 space-y-5 shadow-xs">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#E2E8F0] pb-4">
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
                <MessageCircle className="h-3.5 w-3.5" />
                <span>Canal 3 · Cola de Envíos WhatsApp Manual (Sin Costos de API)</span>
              </p>
              <h3 className="text-lg font-extrabold text-[#0F172A] mt-0.5">
                Bandeja de Despacho Rápido WhatsApp ({pendingWaCount} pendientes)
              </h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                Cada alerta automática o manual genera aquí el mensaje pre-redactado. Haz clic en <strong>"Enviar por WhatsApp Ahora"</strong> y luego en <strong>"Marcar como Enviado"</strong>.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={populatingWaQueue}
                onClick={() => void handleGenerateWaQueueFromPremiumUsers()}
                className="tc-btn-3d inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold"
              >
                {populatingWaQueue ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                <span>Generar Cola Premium/Prueba</span>
              </button>
              <button
                type="button"
                disabled={loadingLogs}
                onClick={() => void fetchServerStatusAndLogs()}
                className="tc-btn-3d-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingLogs ? 'animate-spin' : ''}`} />
                <span>Actualizar</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'pendiente', label: `Pendientes (${waQueue.filter((q) => q.status === 'pendiente').length})` },
                { id: 'enviado', label: `Enviados (${waQueue.filter((q) => q.status === 'enviado').length})` },
                { id: 'todos', label: `Todos (${waQueue.length})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setWaFilter(f.id)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-bold border ${
                  waFilter === f.id
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#334155]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {filteredWaQueue.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-8 text-center space-y-2">
              <MessageCircle className="h-8 w-8 text-emerald-500 mx-auto" />
              <p className="text-sm font-bold text-[#0F172A]">
                No hay mensajes en esta vista de la Cola WhatsApp Manual.
              </p>
              <p className="text-xs text-[#64748B]">
                Usa el botón <strong>"Generar Cola Premium/Prueba"</strong> o dispara una alerta desde la pestaña 3 para ver los mensajes listos aquí.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredWaQueue.map((item) => (
                <div
                  key={item.id}
                  className={`rounded-2xl border p-4 space-y-3 ${
                    item.status === 'enviado'
                      ? 'border-[#E2E8F0] bg-[#F8FAFC]/80'
                      : 'border-emerald-200 bg-emerald-50/30'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold text-[#0F172A]">
                          {item.recipientName}
                        </span>
                        <span className="rounded-md bg-[#F5F3FF] border border-[#DDD6FE] px-2 py-0.5 font-tabular text-[11px] font-bold text-[#4C1D95]">
                          {item.phoneDisplay || `+${item.phoneDigits}`}
                        </span>
                        <span className="rounded-md bg-white border border-[#CBD5E1] px-2 py-0.5 text-[10px] font-bold text-[#334155]">
                          Plan: {item.planTier || 'Premium'}
                        </span>
                        {item.deadlineDate && (
                          <span className="rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 font-tabular text-[10px] font-bold text-amber-900">
                            Vence: {item.deadlineDate}
                          </span>
                        )}
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                            item.status === 'enviado'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {item.status}
                        </span>
                      </div>
                      <p className="text-[11px] font-semibold text-[#64748B]">
                        {item.eventLabel} · Creado: {new Date(item.createdAtISO).toLocaleString('es-CO')}
                        {item.sentAtISO ? ` · Enviado: ${new Date(item.sentAtISO).toLocaleString('es-CO')}` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={item.waUrl || buildColombiaWaMeUrl(item.phoneDigits, item.messageText)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="tc-btn-3d inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>Enviar por WhatsApp Ahora</span>
                      </a>
                      {item.status === 'pendiente' ? (
                        <button
                          type="button"
                          disabled={loadingWaQueue}
                          onClick={() => void handleMarkWaQueueItemSent(item, 'enviado')}
                          className="rounded-xl border border-emerald-300 bg-white px-3.5 py-2 text-xs font-extrabold text-emerald-800 hover:bg-emerald-50 inline-flex items-center gap-1.5"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Marcar como Enviado</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={loadingWaQueue}
                          onClick={() => void handleMarkWaQueueItemSent(item, 'pendiente')}
                          className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold text-[#475569] hover:bg-[#F8FAFC]"
                        >
                          Reabrir
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-xs text-[#334155] whitespace-pre-wrap leading-relaxed">
                    {item.messageText}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 3: PRUEBA REAL INMEDIATA + ENVÍO MANUAL SEGMENTADO ================= */}
      {activeTab === 'manual_send' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* A. PRUEBA REAL INMEDIATA (SIN COLA) */}
          <div className="lg:col-span-5 rounded-3xl border-2 border-emerald-300 bg-emerald-50/35 p-6 space-y-4">
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                <Zap className="h-4 w-4 text-emerald-600" />
                <span>Prueba Real Inmediata (Sin Cola)</span>
              </p>
              <h3 className="text-base font-extrabold text-[#0F172A] mt-0.5">
                Valida Correo + Push + WhatsApp en 1 Clic
              </h3>
              <p className="text-xs text-[#334155] mt-1">
                Selecciona cualquier plantilla oficial y dispárala al instante a tu propio correo, a tu teléfono/PC (Push) y a la Cola WhatsApp.
              </p>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-[#0F172A] mb-1">Plantilla a probar</label>
                <select
                  value={immediateTemplateId}
                  onChange={(e) => setImmediateTemplateId(e.target.value)}
                  className="w-full rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs font-semibold text-[#0F172A]"
                >
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-[#0F172A] mb-1">Tu Correo Real</label>
                <input
                  type="email"
                  value={immediateEmail}
                  onChange={(e) => setImmediateEmail(e.target.value)}
                  className="w-full rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs font-semibold text-[#0F172A]"
                />
              </div>
              <div>
                <label className="block font-bold text-[#0F172A] mb-1">Tu WhatsApp Real (+57)</label>
                <input
                  type="text"
                  value={immediatePhone}
                  onChange={(e) => setImmediatePhone(e.target.value)}
                  className="w-full rounded-xl border border-emerald-300 bg-white px-3 py-2 font-tabular text-xs font-semibold text-[#0F172A]"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={immediateBusy}
              onClick={() => void handleImmediateFullTest()}
              className="w-full tc-btn-3d inline-flex items-center justify-center gap-2 px-5 py-3 text-xs font-extrabold"
            >
              {immediateBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              <span>Enviar Prueba Real Inmediata (Todos los Canales)</span>
            </button>

            {immediateResult && (
              <div className="rounded-2xl border border-emerald-300 bg-white p-3.5 text-[11px] font-semibold text-[#0F172A] leading-relaxed">
                {immediateResult}
              </div>
            )}
          </div>

          {/* B. ENVÍO MANUAL SEGMENTADO DE ALERTAS / BOLETINES / NOTICIAS */}
          <div className="lg:col-span-7 rounded-3xl border border-[#DDD6FE] bg-white p-6 space-y-4 shadow-xs">
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#6D28D9] flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5" />
                <span>Envío Manual Segmentado de Alerta o Comunicado</span>
              </p>
              <h3 className="text-base font-extrabold text-[#0F172A] mt-0.5">
                Envía a un Cliente Específico o por Segmento de Plan
              </h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                Ideal para comunicados urgentes, noticias DIAN, boletines o mensajes directos (incluso a usuarios Plan Gratis cuando tú lo decidas).
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold text-[#0F172A] mb-1">Audiencia destino</label>
                <select
                  value={manualSegment}
                  onChange={(e) => setManualSegment(e.target.value as AudienceSegment)}
                  className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs font-bold text-[#0F172A]"
                >
                  <option value="premium">Solo Usuarios Premium</option>
                  <option value="trial">Solo Prueba Gratuita (7 Días)</option>
                  <option value="free">Solo Plan Gratis (Manual)</option>
                  <option value="all">Todos los Usuarios Registrados</option>
                  <option value="specific">Cliente Específico (por correo)</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-[#0F172A] mb-1">Etiqueta Oficial del Correo</label>
                <select
                  value={manualTag}
                  onChange={(e) => setManualTag(e.target.value as OfficialTag)}
                  className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs font-bold text-[#4C1D95]"
                >
                  <option value="[ALERTA TRIBUTARIA]">[ALERTA TRIBUTARIA]</option>
                  <option value="[BOLETÍN]">[BOLETÍN]</option>
                  <option value="[NOTICIA]">[NOTICIA]</option>
                </select>
              </div>
            </div>

            {manualSegment === 'specific' && (
              <div className="text-xs">
                <label className="block font-bold text-[#0F172A] mb-1">
                  Selecciona o escribe el correo del cliente
                </label>
                <input
                  type="email"
                  list="tc-admin-clients-datalist"
                  value={manualSpecificEmail}
                  onChange={(e) => setManualSpecificEmail(e.target.value)}
                  className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A]"
                />
                <datalist id="tc-admin-clients-datalist">
                  {allRecipientOptions.map((u) => (
                    <option key={u.email} value={u.email}>
                      {u.name}
                    </option>
                  ))}
                </datalist>
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-[#0F172A] mb-1">Asunto</label>
                <input
                  type="text"
                  value={manualSubject}
                  onChange={(e) => setManualSubject(e.target.value)}
                  className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A]"
                />
              </div>
              <div>
                <label className="block font-bold text-[#0F172A] mb-1">Mensaje</label>
                <textarea
                  rows={4}
                  value={manualBody}
                  onChange={(e) => setManualBody(e.target.value)}
                  className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] leading-relaxed"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-[#334155]">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={manualChEmail} onChange={(e) => setManualChEmail(e.target.checked)} className="accent-[#4C1D95]" />
                <span>Correo</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={manualChPush} onChange={(e) => setManualChPush(e.target.checked)} className="accent-[#4C1D95]" />
                <span>Push Dispositivo</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={manualChWhatsapp} onChange={(e) => setManualChWhatsapp(e.target.checked)} className="accent-[#4C1D95]" />
                <span>WhatsApp ({whatsappManualMode ? 'Cola Manual' : 'WABA'})</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={manualChInApp} onChange={(e) => setManualChInApp(e.target.checked)} className="accent-[#4C1D95]" />
                <span>Campanita</span>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-xs font-bold text-[#4C1D95] font-tabular">
                Alcance estimado: {segmentedRecipients.length} destinatario(s)
              </span>
              <button
                type="button"
                disabled={sendingManualBroadcast}
                onClick={() => void handleManualSegmentedSend()}
                className="tc-btn-3d inline-flex items-center gap-2 px-5 py-2.5 text-xs font-extrabold"
              >
                {sendingManualBroadcast ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Megaphone className="h-4 w-4" />
                )}
                <span>Enviar Alerta Manual Ahora</span>
              </button>
            </div>

            {manualSendFeedback && (
              <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-4 py-3 text-xs font-semibold text-[#2E1065]">
                {manualSendFeedback}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= TAB 4: PROGRAMADOR REAL (+1 / +2 MIN) & LOG REAL ================= */}
      {activeTab === 'scheduler_logs' && (
        <div className="space-y-6">
          <div className="rounded-3xl border border-[#DDD6FE] bg-white p-6 space-y-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#6D28D9] flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" />
                  <span>Programador de Prueba en Ambiente Real (+1 / +2 Minutos)</span>
                </p>
                <h3 className="text-base font-extrabold text-[#0F172A] mt-0.5">
                  Programa una Alerta Exacta y Verifica su Entrega Real en Tiempo Real
                </h3>
              </div>
              <div className="flex flex-wrap gap-2">
                {[1, 2, 5].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setRealScheduledLocal(toLocalDateTimeInput(Date.now() + mins * 60_000))}
                    className="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-1.5 text-xs font-extrabold text-[#4C1D95] hover:bg-[#EDE9FE]"
                  >
                    En +{mins} min
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-bold text-[#0F172A] mb-1">Fecha y Hora de Disparo</label>
                <input
                  type="datetime-local"
                  value={realScheduledLocal}
                  onChange={(e) => setRealScheduledLocal(e.target.value)}
                  className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 font-tabular text-xs font-bold text-[#0F172A]"
                />
              </div>
              <div>
                <label className="block font-bold text-[#0F172A] mb-1">Categoría</label>
                <select
                  value={realAlertCategory}
                  onChange={(e) =>
                    setRealAlertCategory(e.target.value as 'official_deadline' | 'custom_user' | 'admin_test')
                  }
                  className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs font-bold text-[#0F172A]"
                >
                  <option value="official_deadline">Vencimiento Oficial DIAN</option>
                  <option value="custom_user">Alerta Personalizada</option>
                  <option value="admin_test">Prueba de Administrador</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold text-[#0F172A] mb-1">Asunto</label>
                <input
                  type="text"
                  value={realSubject}
                  onChange={(e) => setRealSubject(e.target.value)}
                  className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold text-[#0F172A] mb-1">Mensaje</label>
                <textarea
                  rows={3}
                  value={realMessage}
                  onChange={(e) => setRealMessage(e.target.value)}
                  className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <p className="font-bold text-[#0F172A]">Destinatarios ({selectedRecipientEmails.length} seleccionado(s)):</p>
              <div className="flex flex-wrap gap-2 max-h-28 overflow-y-auto p-1">
                {allRecipientOptions.slice(0, 20).map((opt) => {
                  const checked = selectedRecipientEmails.includes(opt.email);
                  return (
                    <button
                      key={opt.email}
                      type="button"
                      onClick={() => toggleRecipientEmail(opt.email)}
                      className={`rounded-xl border px-3 py-1.5 text-[11px] font-bold transition-all ${
                        checked
                          ? 'border-[#4C1D95] bg-[#4C1D95] text-white'
                          : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#334155]'
                      }`}
                    >
                      {opt.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-[#334155]">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={realChEmail} onChange={(e) => setRealChEmail(e.target.checked)} className="accent-[#4C1D95]" />
                  <span>Correo</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={realChPush} onChange={(e) => setRealChPush(e.target.checked)} className="accent-[#4C1D95]" />
                  <span>Push Dispositivo</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={realChWhatsapp} onChange={(e) => setRealChWhatsapp(e.target.checked)} className="accent-[#4C1D95]" />
                  <span>WhatsApp</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={realChInApp} onChange={(e) => setRealChInApp(e.target.checked)} className="accent-[#4C1D95]" />
                  <span>Campanita</span>
                </label>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={schedulingRealAlert}
                  onClick={() => void handleScheduleRealOmnichannelAlert(false)}
                  className="tc-btn-3d inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold"
                >
                  {schedulingRealAlert ? <Loader2 className="h-4 w-4 animate-spin" /> : <CalendarClock className="h-4 w-4" />}
                  <span>Programar Alerta Real</span>
                </button>
                <button
                  type="button"
                  disabled={schedulingRealAlert}
                  onClick={() => void handleScheduleRealOmnichannelAlert(true)}
                  className="tc-btn-3d-secondary inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold"
                >
                  <Send className="h-3.5 w-3.5 text-[#4C1D95]" />
                  <span>Disparar Ya</span>
                </button>
              </div>
            </div>

            {realTestStatusMsg && (
              <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-4 py-3 text-xs font-semibold text-[#2E1065]">
                {realTestStatusMsg}
              </div>
            )}
          </div>

          {/* LOG DE ENVÍOS EN TIEMPO REAL */}
          <div className="rounded-3xl border border-[#DDD6FE] bg-white p-6 space-y-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-[#0F172A]">
                  Log de Envíos en Tiempo Real (Auditoría Exacta del Servidor)
                </h3>
                <p className="text-xs text-[#64748B]">
                  Muestra Destinatario, Correo, Canal, Estado real y Respuesta exacta del servidor (SMTP, Resend, Web Push o Cola WhatsApp). Se actualiza cada 6 segundos.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void fetchServerStatusAndLogs()}
                className="tc-btn-3d-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingLogs ? 'animate-spin' : ''}`} />
                <span>Refrescar Log</span>
              </button>
            </div>

            {deliveryLogs.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-6 text-center text-xs text-[#64748B]">
                Todavía no hay envíos registrados en el log del servidor. Ejecuta una validación de correo o prueba real para ver la auditoría aquí.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-[10px] uppercase tracking-wider text-[#64748B]">
                      <th className="py-2.5 pr-3">Fecha/Hora</th>
                      <th className="py-2.5 pr-3">Destinatario / Correo</th>
                      <th className="py-2.5 pr-3">Canal</th>
                      <th className="py-2.5 pr-3">Estado / Ciclo</th>
                      <th className="py-2.5">Respuesta Exacta del Servidor y Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {deliveryLogs.slice(0, 40).map((log) => {
                      const isOk = log.status === 'entregada' || log.status === 'enviada';
                      const isSched = log.status === 'programada';
                      const isFailed = !isOk && !isSched;
                      const lifecycle =
                        log.lifecycleState ||
                        (log.status === 'entregada'
                          ? 'ENTREGADO'
                          : log.status === 'enviada'
                            ? 'ENVIADO'
                            : isSched
                              ? 'EN COLA'
                              : 'ERROR');
                      const canRetry =
                        isFailed && (log.channel === 'email' || log.channel === 'push');
                      return (
                        <tr key={log.id} className="align-top">
                          <td className="py-2.5 pr-3 font-tabular whitespace-nowrap text-[11px] text-[#475569]">
                            {new Date(log.executedAtISO).toLocaleString('es-CO')}
                          </td>
                          <td className="py-2.5 pr-3">
                            <p className="font-bold text-[#0F172A]">{log.recipientName || 'Usuario'}</p>
                            <p className="text-[11px] text-[#64748B]">{log.recipientEmail}</p>
                            <p className="text-[10px] text-[#4C1D95] truncate max-w-[220px]">
                              {log.subject}
                            </p>
                          </td>
                          <td className="py-2.5 pr-3 whitespace-nowrap">
                            <span className="rounded-md bg-[#F5F3FF] border border-[#DDD6FE] px-2 py-0.5 text-[10px] font-extrabold uppercase text-[#4C1D95]">
                              {log.channel}
                            </span>
                            <p className="text-[10px] text-[#64748B] mt-0.5">{log.provider}</p>
                          </td>
                          <td className="py-2.5 pr-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                                isOk
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : isSched
                                    ? 'bg-indigo-100 text-indigo-800'
                                    : 'bg-red-100 text-red-800'
                              }`}
                            >
                              {isFailed && <AlertTriangle className="h-3 w-3" />}
                              <span>{lifecycle}</span>
                            </span>
                            {typeof log.attempts === 'number' && log.attempts > 0 && (
                              <p className="text-[10px] text-[#64748B] font-tabular mt-0.5">
                                {log.attempts} intento(s)
                              </p>
                            )}
                          </td>
                          <td className="py-2.5 text-[11px] text-[#334155] leading-relaxed max-w-md space-y-1.5">
                            <p>{log.detail}</p>
                            <div className="flex flex-wrap items-center gap-2">
                              {canRetry && (
                                <button
                                  type="button"
                                  disabled={retryingLogId === log.id}
                                  onClick={() => void handleRetryDeliveryLog(log)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#4C1D95]/30 bg-[#F5F3FF] px-2.5 py-1 text-[11px] font-extrabold text-[#4C1D95] hover:bg-[#EDE9FE] disabled:opacity-60"
                                >
                                  {retryingLogId === log.id ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <RotateCcw className="h-3 w-3" />
                                  )}
                                  <span>Reintentar Envío</span>
                                </button>
                              )}
                              {log.waUrl && (
                                <a
                                  href={log.waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:underline"
                                >
                                  <ExternalLink className="h-3 w-3" />
                                  <span>Abrir en WhatsApp ahora</span>
                                </a>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= TAB 6: AUTOCURACIÓN Y DIAGNÓSTICO DE CLIENTES ================= */}
      {activeTab === 'diagnostics' && (
        <div className="space-y-5">
          <div className="rounded-3xl border border-[#DDD6FE] bg-white p-6 space-y-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#6D28D9] flex items-center gap-1.5">
                  <ShieldAlert className="h-4 w-4" />
                  <span>Centro de Autocuración, Tokens y Reparación de Fichas</span>
                </p>
                <h3 className="text-base font-extrabold text-[#0F172A] mt-0.5">
                  Detecta Correos, WhatsApp (+57), Cédula o Dispositivos Push Incompletos y Repáralos al Instante
                </h3>
                {diagnosticScanAt && (
                  <p className="text-[11px] text-[#64748B] mt-0.5">
                    Último escaneo en vivo: <strong className="font-tabular">{diagnosticScanAt}</strong>
                  </p>
                )}
              </div>
              <button
                type="button"
                disabled={scanningDevices}
                onClick={() => void handleRunDiagnosticsScan()}
                className="tc-btn-3d inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-extrabold"
              >
                {scanningDevices ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                <span>Verificar Tokens y Dispositivos</span>
              </button>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                <p className="text-[10px] font-extrabold uppercase text-[#64748B]">Usuarios Auditados</p>
                <p className="mt-1 text-xl font-extrabold font-tabular text-[#0F172A]">
                  {diagnosticAudit.length}
                </p>
              </div>
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3.5">
                <p className="text-[10px] font-extrabold uppercase text-emerald-800">Fichas 100% Sanas</p>
                <p className="mt-1 text-xl font-extrabold font-tabular text-emerald-900">
                  {diagnosticAudit.filter((d) => d.issues.length === 0).length}
                </p>
              </div>
              <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-3.5">
                <p className="text-[10px] font-extrabold uppercase text-amber-800">Con Datos / Push Pendiente</p>
                <p className="mt-1 text-xl font-extrabold font-tabular text-amber-900">
                  {diagnosticAudit.filter((d) => d.issues.length > 0).length}
                </p>
              </div>
              <div className="rounded-2xl border border-red-200 bg-red-50/50 p-3.5">
                <p className="text-[10px] font-extrabold uppercase text-red-800">Con Error de Entrega Reciente</p>
                <p className="mt-1 text-xl font-extrabold font-tabular text-red-900">
                  {diagnosticAudit.filter((d) => Boolean(d.recentError)).length}
                </p>
              </div>
            </div>

            {repairUid && (
              <div className="rounded-2xl border-2 border-[#6D28D9] bg-[#F5F3FF]/60 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-extrabold text-[#2E1065] flex items-center gap-1.5">
                    <Wrench className="h-4 w-4 text-[#6D28D9]" />
                    <span>Reparando Ficha del Cliente en Firestore</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => setRepairUid(null)}
                    className="text-xs font-bold text-[#64748B] hover:text-[#0F172A]"
                  >
                    Cerrar
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block font-bold text-[#0F172A] mb-1">Nombre completo</label>
                    <input
                      type="text"
                      value={repairName}
                      onChange={(e) => setRepairName(e.target.value)}
                      className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#0F172A] mb-1">Cédula (solo números)</label>
                    <input
                      type="text"
                      value={repairDocument}
                      onChange={(e) => {
                        const clean = e.target.value.replace(/[^0-9]/g, '');
                        setRepairDocument(clean);
                        if (clean.length >= 2) setRepairDigits(clean.slice(-2));
                      }}
                      className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 font-tabular text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#0F172A] mb-1">Últimos 2 dígitos</label>
                    <input
                      type="text"
                      maxLength={2}
                      value={repairDigits}
                      onChange={(e) => setRepairDigits(e.target.value.replace(/[^0-9]/g, '').slice(0, 2))}
                      className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 font-tabular text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#0F172A] mb-1">WhatsApp (+57)</label>
                    <input
                      type="text"
                      value={repairWhatsapp}
                      onChange={(e) => setRepairWhatsapp(e.target.value)}
                      placeholder="+57 300 000 0000"
                      className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 font-tabular text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#0F172A] mb-1">Ciudad</label>
                    <input
                      type="text"
                      value={repairCity}
                      onChange={(e) => setRepairCity(e.target.value)}
                      className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#0F172A] mb-1">País</label>
                    <input
                      type="text"
                      value={repairCountry}
                      onChange={(e) => setRepairCountry(e.target.value)}
                      className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setRepairUid(null)}
                    className="rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#475569]"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={savingRepair}
                    onClick={() => void handleSaveRepairedUser()}
                    className="tc-btn-3d inline-flex items-center gap-1.5 px-5 py-2 text-xs font-extrabold"
                  >
                    {savingRepair ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                    <span>Guardar Ficha en Firestore</span>
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
              {diagnosticAudit.map(({ user: u, issues, hasPushDevice, isPremOrTrial }) => (
                <div
                  key={u.uid}
                  className={`rounded-2xl border p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                    issues.length === 0
                      ? 'border-emerald-200 bg-emerald-50/25'
                      : 'border-amber-200 bg-amber-50/30'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-[#0F172A]">
                        {u.displayName || 'Sin nombre'}
                      </span>
                      <span className="text-xs text-[#64748B]">{u.email}</span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                          isPremOrTrial
                            ? 'bg-[#EDE9FE] text-[#4C1D95]'
                            : 'bg-[#F1F5F9] text-[#475569]'
                        }`}
                      >
                        {u.isPremium ? 'Premium' : u.subscriptionTier === 'trial_7d' ? 'Prueba 7 Días' : 'Gratis'}
                      </span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold ${
                          hasPushDevice
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        Push: {hasPushDevice ? 'Activo' : u.pushPermissionStatus === 'denied' ? 'Bloqueado' : 'Pendiente'}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#475569] font-tabular">
                      CC: {u.documentNumber || '—'} (Dígitos: {u.lastNitDigits || '—'}) · WA: {u.whatsapp || u.phone || '—'} · {u.city || '—'}, {u.country || 'Colombia'}
                    </p>
                    {issues.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {issues.map((iss) => (
                          <span
                            key={iss}
                            className="inline-flex items-center gap-1 rounded-md bg-red-50 border border-red-200 px-2 py-0.5 text-[10px] font-bold text-red-800"
                          >
                            <AlertTriangle className="h-3 w-3 shrink-0" />
                            <span>{iss}</span>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] font-bold text-emerald-700 inline-flex items-center gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Ficha completa y lista para entregas omnicanal.</span>
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openRepairEditor(u)}
                      className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-extrabold text-[#0F172A] hover:border-[#6D28D9] inline-flex items-center gap-1.5"
                    >
                      <Wrench className="h-3.5 w-3.5 text-[#4C1D95]" />
                      <span>Reparar Ficha</span>
                    </button>
                    <button
                      type="button"
                      disabled={resendingUid === u.uid}
                      onClick={() => void handleResendAlertToDiagnosedUser(u)}
                      className="tc-btn-3d-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs font-extrabold"
                    >
                      {resendingUid === u.uid ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="h-3.5 w-3.5 text-[#4C1D95]" />
                      )}
                      <span>Reenviar Alerta</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 5: 15 PLANTILLAS MAESTRAS + REDACTOR IA ================= */}
      {activeTab === 'templates' && (
        <div className="space-y-5">
          {/* Resumen Cadencia */}
          <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF]/50 p-4 space-y-2">
            <p className="text-[11px] font-extrabold text-[#4C1D95]">
              Cadencia oficial aplicada automáticamente a Premium y Prueba 7 Días (se detiene al registrar la declaración presentada):
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
              {AUTOMATED_ALERT_CADENCE.map((tier) => (
                <div
                  key={tier.daysBefore}
                  className={`rounded-xl border p-2 text-[11px] bg-white ${
                    tier.daysBefore === 0 ? 'border-red-300 text-red-800' : 'border-[#DDD6FE] text-[#2E1065]'
                  }`}
                >
                  <p className="font-extrabold font-tabular">{tier.label}</p>
                  <p className="text-[10px] opacity-85">{tier.frequencyLabel}</p>
                </div>
              ))}
              <div className="rounded-xl border border-red-300 bg-red-50 p-2 text-[11px] text-red-900">
                <p className="font-extrabold font-tabular">Vencida (&lt; 0d)</p>
                <p className="text-[10px] opacity-90">Alerta diaria crítica</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-4 rounded-3xl border border-[#DDD6FE] bg-white p-4 space-y-3 shadow-xs">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E2E8F0]">
                <p className="text-xs font-extrabold text-[#0F172A]">
                  Plantillas ({templates.length})
                </p>
                <button
                  type="button"
                  onClick={() => void handleCreateNewTemplate()}
                  className="tc-btn-3d-secondary inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Nueva</span>
                </button>
              </div>
              <div className="max-h-[540px] overflow-y-auto space-y-1.5 pr-1">
                {templates.map((tpl) => {
                  const active = tpl.id === selectedTemplate?.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => selectTemplate(tpl)}
                      className={`w-full text-left rounded-2xl border px-3.5 py-2.5 transition-all ${
                        active
                          ? 'border-[#4C1D95] bg-[#F5F3FF] shadow-xs'
                          : 'border-[#E2E8F0] bg-white hover:border-[#8B5CF6]'
                      }`}
                    >
                      <p className="text-xs font-extrabold text-[#0F172A] truncate">{tpl.name}</p>
                      <p className="text-[10px] font-semibold text-[#6D28D9] truncate">
                        Evento: {tpl.eventKey}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-8 rounded-3xl border border-[#DDD6FE] bg-white p-6 space-y-4 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
                <div className="flex items-center gap-2">
                  <Edit3 className="h-4 w-4 text-[#4C1D95]" />
                  <h3 className="text-sm font-extrabold text-[#0F172A]">Editando: {draftName}</h3>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={generatingAi}
                    onClick={() => void handleComposeWithAi()}
                    className="tc-btn-3d inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold"
                  >
                    {generatingAi ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    <span>Redactar con IA</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCloneTemplate()}
                    className="tc-btn-3d-secondary inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>Clonar</span>
                  </button>
                  {!selectedTemplate?.isDefault && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteTemplate()}
                      className="rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100 inline-flex items-center gap-1"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Eliminar</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-bold text-[#0F172A] mb-1">Nombre</label>
                  <input
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#0F172A] mb-1">Clave de evento</label>
                  <input
                    type="text"
                    value={draftEventKey}
                    onChange={(e) => setDraftEventKey(e.target.value)}
                    className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 font-mono text-xs text-[#4C1D95]"
                  />
                </div>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold text-[#0F172A] mb-1">Asunto del Correo</label>
                  <input
                    type="text"
                    value={draftSubject}
                    onChange={(e) => setDraftSubject(e.target.value)}
                    className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#0F172A] mb-1">
                    Cuerpo del Correo (Variables: {'{{nombre}}'}, {'{{plan}}'}, {'{{dias}}'}, {'{{fecha_limite}}'}, {'{{digitos}}'}, {'{{referencia}}'})
                  </label>
                  <textarea
                    rows={5}
                    value={draftEmailBody}
                    onChange={(e) => setDraftEmailBody(e.target.value)}
                    className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] leading-relaxed"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#0F172A] mb-1">Mensaje de WhatsApp</label>
                  <textarea
                    rows={3}
                    value={draftWhatsappBody}
                    onChange={(e) => setDraftWhatsappBody(e.target.value)}
                    className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] leading-relaxed"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={savingTemplates}
                  onClick={() => void handleSaveCurrentTemplate()}
                  className="tc-btn-3d inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold"
                >
                  {savingTemplates ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  <span>Guardar Plantilla</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
