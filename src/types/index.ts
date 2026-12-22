export type MenuSectionId =
  | 'inicio'
  | 'calendario'
  | 'vencimientos'
  | 'noticias'
  | 'inteligencia'
  | 'asistente-ia'
  | 'conocimiento' | 'planeador' | 'entrenamiento'
  | 'debo-declarar'
  | 'declaraciones'
  | 'documentos'
  | 'suscripcion'
  | 'ayuda'
  | 'quienes-somos'
  | 'contacto'
  | 'configuracion'
  | 'admin';

export type TaxpayerType = 'persona_natural';
export type TaxRegime = 'ordinario';
export type IvaPeriodicity = 'bimestral' | 'cuatrimestral';
export type TaxResponsibility = 'renta' | 'iva' | 'retencion' | 'exogena';

export type DocumentType = 'CC' | 'CE' | 'PPT' | 'PASAPORTE' | 'NIT';

export interface CustomUserAlert {
  id: string;
  label: string;
  taxYear?: number;
  dateISO: string;
  timeHHMM: string;
  frequency?: string;
  channels: ('email' | 'whatsapp')[];
  active: boolean;
  notes?: string;
}

export type TaxpayerSubProfile =
  | 'asalariado'
  | 'independiente'
  | 'comerciante'
  | 'pensionado'
  | 'rentista_capital';

export type NewsletterFrequency =
  | 'diario'
  | 'cada_3_dias'
  | 'semanal'
  | 'quincenal'
  | 'mensual';

export interface FiscalProfile {
  fullName: string;
  firstName?: string;
  lastName?: string;
  documentType?: DocumentType;
  documentNumber?: string;
  lastNitDigits: string;
  address?: string;
  department?: string;
  city?: string;
  country?: string;
  ciiuCodes?: string[];
  email?: string;
  phone?: string;
  whatsapp?: string;
  notifyEmail?: boolean;
  notifyWhatsapp?: boolean;
  newsletterOptIn?: boolean;
  newsletterFrequency?: NewsletterFrequency;
  taxpayerType: TaxpayerType;
  subProfiles?: TaxpayerSubProfile[];
  regime: TaxRegime;
  ivaPeriodicity: IvaPeriodicity;
  responsibilities: TaxResponsibility[];
  rutCodes?: string[];
  rutFileName?: string;
  rutIssuedDate?: string;
  dataPolicyAccepted?: boolean;
  dataPolicyAcceptedAt?: string;
  alegraConsentAccepted?: boolean;
  alegraConsentAcceptedAt?: string;
  alegraBillingTarget?: 'self' | 'third_party';
  alegraThirdPartyName?: string;
  alegraThirdPartyDocument?: string;
  alegraThirdPartyEmail?: string;
  completedObligationIds: string[];
  customAlerts?: CustomUserAlert[];
  updatedAt: string;
}

export type SimulationViewMode = 'admin' | 'free' | 'trial_7d' | 'trial_15d' | 'premium';

export interface ProfileCompletenessReport {
  percentage: number;
  isComplete: boolean;
  missingFields: string[];
  completedFields: string[];
}

export type SubscriptionTier =
  | 'free'
  | 'trial_7d'
  | 'trial_15d'
  | 'premium_monthly'
  | 'premium_annual';

export interface SubscriptionState {
  tier: SubscriptionTier;
  isPremium: boolean;
  isTrialActive?: boolean;
  trialDaysRemaining?: number;
  paymentMethod?: string;
  activatedAt?: string;
  expiresAt?: string;
  lastWompiReference?: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  firstName?: string;
  lastName?: string;
  documentType?: DocumentType;
  plan: 'free' | 'premium';
  isPremium: boolean;
  subscriptionTier?: SubscriptionTier;
  subscriptionStartedAt?: string;
  subscriptionExpiresAt?: string;
  subscriptionSuspendedAt?: string;
  trialStartedAt?: string;
  role: 'user' | 'admin' | 'super_admin';
  isAdmin?: boolean;
  lastNitDigits?: string;
  documentNumber?: string;
  address?: string;
  department?: string;
  city?: string;
  country?: string;
  ciiuCodes?: string[];
  phone?: string;
  whatsapp?: string;
  notifyEmail?: boolean;
  notifyWhatsapp?: boolean;
  newsletterOptIn?: boolean;
  newsletterFrequency?: NewsletterFrequency;
  taxpayerType?: TaxpayerType;
  subProfiles?: TaxpayerSubProfile[];
  regime?: TaxRegime;
  ivaPeriodicity?: IvaPeriodicity;
  responsibilities?: TaxResponsibility[];
  profileCompletionPct?: number;
  dataPolicyAccepted?: boolean;
  dataPolicyAcceptedAt?: string;
  alegraConsentAccepted?: boolean;
  alegraConsentAcceptedAt?: string;
  alegraBillingTarget?: 'self' | 'third_party';
  alegraThirdPartyName?: string;
  alegraThirdPartyDocument?: string;
  alegraThirdPartyEmail?: string;
  rutPdfName?: string;
  rutPdfUrl?: string;
  rutStoragePath?: string;
  rutUpdatedAt?: string;
  rutIssuedDate?: string;
  lastPaymentId?: string;
  lastWompiReference?: string;
  giftReason?: string;
  giftGrantedAt?: string;
  giftDays?: number;
  freeConsultationUsed?: boolean;
  loginCount?: number;
  toolOpenCount?: number;
  pricingViewCount?: number;
  lastActivityAt?: string;
  lastToolOpened?: string;
  accessStatus?: 'active' | 'suspended';
  accessNote?: string;
  declaredTaxYears?: number[];
  declarationOutcomes?: Record<
    number,
    {
      outcome: DeclarationFilingOutcome;
      filingDate?: string;
      formNumber?: string;
      filedOnTime: boolean;
      updatedAtIso?: string;
    }
  >;
  alertsSilenced?: boolean;
  alertsSilencedAt?: string;
  alertsSilencedYears?: number[];
  customAlerts?: CustomUserAlert[];
  autoDebitEnabled?: boolean;
  autoDebitLastUpdatedAt?: string;
  trialAutoActivatedAt?: string;
  pushPermissionStatus?: 'granted' | 'default' | 'denied' | 'unsupported';
  pushSubscribed?: boolean;
  pushDeviceLabel?: string;
  pushEndpoint?: string;
  pushUpdatedAt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InAppNotificationRecord {
  id: string;
  userId: string;
  title: string;
  body: string;
  category: 'official_deadline' | 'overdue_deadline' | 'custom_user' | 'admin_broadcast' | 'system';
  tagLabel?: string;
  read: boolean;
  createdAtIso: string;
  dueDateISO?: string;
  actionSection?: MenuSectionId;
}

export type DeclarationFilingOutcome = 'a_tiempo' | 'sin_sancion' | 'con_sancion';

export type AdminEmployeeRoleTitle =
  | 'Revisor Tributario'
  | 'Gestor de Clientes'
  | 'Soporte'
  | 'Editor Normativo';

export interface AdminEmployeeRecord {
  id: string;
  fullName: string;
  email: string;
  roleTitle: AdminEmployeeRoleTitle;
  permissions: string[];
  active: boolean;
  notes?: string;
  createdAtIso: string;
}

export interface TrainingDocumentRecord {
  id: string;
  title: string;
  year: number;
  category: 'decreto' | 'resolucion' | 'concepto_dian' | 'guia_anual' | 'estrategia';
  fileName?: string;
  contentSummary: string;
  keyRules: string;
  uploadedAtIso: string;
  active: boolean;
}

export type SiteBuilderSectionId =
  | 'hero'
  | 'proposito'
  | 'topes'
  | 'experiencia'
  | 'planes'
  | 'video'
  | 'noticias';

export interface SiteBuilderConfig {
  layoutOrder: SiteBuilderSectionId[];
  hiddenSections: SiteBuilderSectionId[];
  brandTitle: string;
  heroSubtitle: string;
  heroDescription: string;
  calendarPromiseText: string;
  whyBornTitle: string;
  whyBornBody: string;
  plansTitle: string;
  plansSubtitle: string;
  topesTitle?: string;
  topesSubtitle?: string;
  showcaseTitle?: string;
  videoTitle?: string;
  videoSubtitle?: string;
  newsTitle?: string;
}

export type DeadlineUrgency = 'alta' | 'media' | 'normal';

export type SmartDeadlineAlertState =
  | 'presented'
  | 'overdue'
  | 'urgent'
  | 'preventive'
  | 'normal';

export interface TaxDeadlineItem {
  id: string;
  taxYear?: TaxYear;
  title: string;
  obligationType: string;
  taxPeriod: string;
  dueDateISO: string;
  formattedDate: string;
  dueDay: number;
  dueMonth: number;
  dueYear: number;
  lastDigitsGroup: string;
  daysRemaining: number;
  daysRemainingRaw?: number;
  smartAlertState?: SmartDeadlineAlertState;
  urgency: DeadlineUrgency;
  status: 'pendiente' | 'cumplida';
  formCode: string;
  description: string;
  category: TaxResponsibility;
  isOfficialTableDate?: boolean;
}

export type TaxYear = number;

export interface GlobalTaxYearConfig {
  id: string;
  year: number;
  statusLabel: string;
  isActive: boolean;
  uvtValue: number;
  salaryMinCop?: number;
  uvtNote: string;
  normsSummary?: string;
  patrimonioCop: number;
  ingresosCop: number;
  tarjetaCop: number;
  comprasCop: number;
  consignacionesCop: number;
  defaultDeclarationTitle: string;
  defaultFormCode: string;
  updatedBy?: string;
}

export interface TaxCalendarEntry {
  id: string;
  taxYear: number;
  impuesto: string;
  formulario: string;
  digitos: string;
  fechaVencimiento: string; // YYYY-MM-DD
  periodo?: string;
  categoria?: TaxResponsibility;
}

export interface TaxCalendarTable {
  id: string;
  year: number;
  title: string;
  sourceNote: string;
  isPublished: boolean;
  entries: TaxCalendarEntry[];
  updatedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type DeclarationStatus =
  | 'Pendiente'
  | 'En preparación'
  | 'Presentada'
  | 'No obligado a declarar';
export type DeclarationBalanceType = 'pago' | 'saldo_favor' | 'cero';

export type DocumentSubfolderId =
  | '01_rut_identificacion'
  | '02_certificados_soportes'
  | '03_declaraciones_490';

export interface DeclarationEntry {
  id: string;
  formCode: string;
  formNumber?: string;
  title: string;
  periodLabel: string;
  filingDate: string;
  filedOnTime?: boolean;
  notObligatedReason?: string;
  amountCop: number;
  balanceType: DeclarationBalanceType;
  status: DeclarationStatus;
  subfolder?: DocumentSubfolderId;
  receiptPdfName?: string;
  receiptPdfUrl?: string;
  receiptStoragePath?: string;
  receiptPdfDataUrl?: string;
  fileSizeBytes?: number;
  uploadedByRole?: 'user' | 'admin';
  uploadedAt?: string;
}

export type DocumentFolderCategory =
  | 'ingresos_retenciones'
  | 'extractos_bancarios'
  | 'credito_medicina'
  | 'facturas_electronicas'
  | 'rut_actualizado';

export interface YearDocumentItem {
  id: string;
  category: DocumentFolderCategory;
  subfolder?: DocumentSubfolderId;
  categoryLabel: string;
  name: string;
  ready: boolean;
  uploadedFileName?: string;
  uploadedAt?: string;
  fileSizeLabel?: string;
  fileSizeBytes?: number;
  fileUrl?: string;
  storagePath?: string;
  fileDataUrl?: string;
}

export interface ThresholdDiagnosticSaved {
  year: number;
  evaluatedAt: string;
  obligated: boolean;
  exceededLabels: string[];
  valuesCop: {
    patrimonio: number;
    ingresos: number;
    tarjeta: number;
    compras: number;
    consignaciones: number;
  };
}

export type ToolboxAppId =
  | 'verificador_renta'
  | 'residencia'
  | 'optimizador'
  | 'diagnostico_ia'
  | 'sanciones';

export type ChecklistItemStatus = 'pendiente' | 'en_tramite' | 'listo';

export interface TaxYearFolder {
  year: TaxYear;
  createdAt: string;
  statusLabel: string;
  declarations: DeclarationEntry[];
  documents: YearDocumentItem[];
  checklistStates?: Record<string, ChecklistItemStatus>;
  savedDiagnostic?: ThresholdDiagnosticSaved;
}

export type AiKnowledgeCategory =
  | 'beneficios'
  | 'estrategias'
  | 'disposiciones'
  | 'patrimonio'
  | 'deducciones';

export interface AiKnowledgeEntry {
  id: string;
  title: string;
  category: AiKnowledgeCategory;
  legalReference: string;
  summary: string;
  imageUrl?: string;
  videoUrl?: string;
  mediaType?: 'image' | 'video' | 'none';
  sectionType?: 'library' | 'concept';
  isActive: boolean;
  authorUid: string;
}

export interface FaqEntryRecord {
  id: string;
  category: string;
  question: string;
  answer: string;
  imageUrl?: string;
  videoUrl?: string;
  sortOrder?: number;
  isPublished: boolean;
  authorUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ExternalAccountantRecord {
  id: string;
  fullName: string;
  email: string;
  whatsapp: string;
  specialty: string;
  commissionPct: number;
  commissionFixedCop: number;
  isActive: boolean;
  notes: string;
  ownerAdminUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NewsArticle {
  id: string;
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
  isPublished?: boolean;
  isPremiumOnly?: boolean;
  authorUid?: string;
}

export interface UserTaxFolderRecord {
  id: string;
  ownerId: string;
  year: number;
  title: string;
  statusLabel: string;
  notes: string;
  declarations?: DeclarationEntry[];
  documents?: YearDocumentItem[];
  checklistStates?: Record<string, ChecklistItemStatus>;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type NotificationTemplateType =
  | 'welcome'
  | 'email_verification'
  | 'account_activated'
  | 'plan_welcome'
  | 'trial_ending'
  | 'renewal_reminder'
  | 'renewal_success'
  | 'payment_failed'
  | 'benefits_suspended'
  | 'plan_changed'
  | 'cancellation_confirmed'
  | 'premium_activated'
  | 'deadline_alert'
  | 'overdue_alert'
  | 'appointment_confirmed'
  | 'monthly_newsletter'
  | 'biweekly_newsletter'
  | 'news_broadcast'
  | 'renewal_reminder'
  | 'benefits_suspended'
  | 'farewell';

export interface MailQueueRecord {
  id: string;
  to: string;
  message: {
    subject: string;
    text: string;
    html: string;
  };
  templateType: NotificationTemplateType;
  targetUid: string;
  status: 'queued' | 'sent';
  createdBy: string;
  createdAt?: unknown;
}

export interface WhatsappNotificationRecord {
  id: string;
  targetUid: string;
  recipientName: string;
  whatsappNumber: string;
  templateType: NotificationTemplateType;
  messageText: string;
  waUrl: string;
  status: 'pending' | 'sent';
  createdBy: string;
  createdAt?: unknown;
}

export interface WompiPaymentRecord {
  id: string;
  ownerId: string;
  userEmail: string;
  userName: string;
  reference: string;
  transactionId?: string;
  transactionStatus?: string;
  purpose?: 'subscription' | 'appointment' | 'renta_prep';
  verifiedByWompiApi?: boolean;
  planTier: SubscriptionTier;
  amountCop: number;
  source: 'wompi_return' | 'admin_crm' | 'admin_gift';
  status: 'approved';
  createdAt?: unknown;
}

export interface RecommendationItem {
  id: string;
  title: string;
  detail: string;
  targetSection: MenuSectionId;
  completed: boolean;
}

export interface NotificationItem {
  id: string;
  title: string;
  description: string;
  timeLabel: string;
  read: boolean;
  targetSection: MenuSectionId;
}

export interface ConsultationFormInput {
  fullName: string;
  contactChannel: 'whatsapp' | 'email' | 'llamada';
  contactValue: string;
  topic: string;
  notes: string;
}

export interface ConsultationRecord extends ConsultationFormInput {
  id: string;
  ownerId: string;
  status: 'pending' | 'reviewed';
  createdAt?: unknown;
}

export interface RutExtractionResult {
  fullName: string;
  firstName?: string;
  lastName?: string;
  documentType?: DocumentType;
  documentNumber: string;
  lastNitDigits: string;
  address?: string;
  department?: string;
  city?: string;
  ciiuCodes?: string[];
  taxpayerType: TaxpayerType;
  regime: TaxRegime;
  detectedCodes: string[];
  responsibilities: TaxResponsibility[];
  email?: string;
  phone?: string;
  rutIssuedDate?: string;
  summaryNote: string;
}

export interface AiChatMessage {
  role: 'user' | 'model';
  text: string;
  title?: string;
  normRefs?: string[];
  savingsTip?: string;
  supportDoc?: string;
  escalateToAccountant?: boolean;
  escalationSummary?: string;
  followUpSuggestions?: string[];
}

export type CrmStage =
  | 'nuevo_lead'
  | 'contactado'
  | 'diagnostico'
  | 'cliente_activo'
  | 'presentada';

export type CrmPriority = 'alta' | 'media' | 'normal';

export interface CrmClientRecord {
  id: string;
  linkedUid: string;
  fullName: string;
  email: string;
  whatsapp: string;
  documentNumber: string;
  stage: CrmStage;
  priority: CrmPriority;
  serviceType: string;
  estimatedFeeCop: number;
  nextFollowUpDate: string;
  notes: string;
  ownerAdminUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AiTaxDiagnosisResult {
  executiveSummary: string;
  optimizationScoreLabel: string;
  keyStrategies: {
    title: string;
    impact: string;
    action: string;
  }[];
  complianceAlerts: string[];
}

export interface EmailTemplateConfig {
  welcomeSubject: string;
  welcomeBody: string;
  wompiSubject: string;
  wompiBody: string;
  alertSubject: string;
  alertBody: string;
  overdueSubject?: string;
  overdueBody?: string;
  appointmentSubject?: string;
  appointmentBody?: string;
  newsletterSubject?: string;
  newsletterBody?: string;
  farewellSubject?: string;
  farewellBody?: string;
}

export interface WhatsappTemplateConfig {
  welcome: string;
  reminder: string;
  overdue: string;
  appointment: string;
  newsletter: string;
  farewell?: string;
}

export type NotificationAudienceSegment = 'all' | 'free' | 'trial_7d' | 'premium';

export interface NotificationEventRule {
  id: string;
  eventKey:
    | 'welcome'
    | 'deadline_180_0'
    | 'overdue'
    | 'payment_success'
    | 'farewell'
    | 'newsletter';
  label: string;
  dispatchMode: 'automatic' | 'manual';
  channels: ('email' | 'whatsapp')[];
  segments: NotificationAudienceSegment[];
  enabled: boolean;
}

export interface CustomNotificationTemplate {
  id: string;
  name: string;
  eventKey: string;
  emailSubject: string;
  emailBody: string;
  whatsappBody: string;
  isDefault?: boolean;
  updatedAtIso?: string;
}

export interface PqrsRequestRecord {
  id: string;
  radicado: string;
  kind: 'pqrs' | 'contacto';
  pqrsType?: 'peticion' | 'queja' | 'reclamo' | 'sugerencia' | 'soporte';
  uid?: string;
  fullName: string;
  documentNumber?: string;
  email: string;
  whatsapp?: string;
  phone?: string;
  channel: 'whatsapp' | 'email' | 'llamada' | 'plataforma';
  subject: string;
  message: string;
  status: 'nuevo' | 'en_gestion' | 'resuelto';
  adminReply?: string;
  createdAtIso: string;
  updatedAtIso?: string;
}

export type AdminGeminiModelId =
  | 'gemini-2.5-pro'
  | 'gemini-2.5-flash'
  | 'gemini-4-hydrogen'
  | 'gemini-3.1-flash-lite';

export type WhatsappDispatchMode = 'api_auto' | 'direct_wame';
export type WhatsappApiProvider = 'meta_cloud' | 'twilio' | 'callmebot';

export interface AutomationRulesConfig {
  enabled: boolean;
  triggerDaysBefore: number[];
  triggerOverdueDaysAfter: number;
  notifyEmail: boolean;
  notifyWhatsapp: boolean;
  bimonthlyNewsletterEnabled?: boolean;
  bimonthlyNewsletterDays?: number[];
  bimonthlyNewsletterTopic?: string;
  appointmentRemindersEnabled?: boolean;
  appointmentReminderHours?: number[];
  appointmentPaymentReminderLink?: string;
  lastRunAt?: string;
}

export interface EscalatingAlertRule {
  id: string;
  label: string;
  daysBefore: number;
  frequency: 'una_vez' | 'semanal' | 'diario' | 'cada_4h';
  channels: ('email' | 'whatsapp' | 'bell')[];
  active: boolean;
}

export interface CustomPaymentLinkItem {
  id: string;
  title: string;
  amountCop: number;
  url: string;
  visible: boolean;
  description?: string;
}

export interface PublicLeadRecord {
  id: string;
  source: 'landing_eval' | 'landing_contact' | 'chatbot_lead' | 'chatbot_pqr' | 'chatbot_appointment';
  fullName: string;
  email: string;
  phone?: string;
  subject?: string;
  message: string;
  evaluationSummary?: string;
  appointmentDate?: string;
  appointmentSlot?: string;
  status: 'nuevo' | 'en_gestion' | 'resuelto';
  createdAtIso: string;
}

export interface ChatbotLogRecord {
  id: string;
  userName?: string;
  userEmail?: string;
  userPhone?: string;
  intent: 'consulta' | 'lead' | 'pqr' | 'cita';
  transcript: { role: 'user' | 'assistant'; text: string; atIso: string }[];
  status: 'nuevo' | 'atendido';
  createdAtIso: string;
}

export interface ContingencyShiftLog {
  id: string;
  taxYear: number;
  calendarId: string;
  mode: 'shift_days' | 'exact_date';
  daysShifted?: number;
  exactDateIso?: string;
  targetDigits: string[];
  affectedEntriesCount: number;
  notifiedUsersCount: number;
  reason: string;
  executedBy: string;
  executedAtIso: string;
}

export interface AdminEngineSettings {
  appsScriptUrl: string;
  appsScriptSecretToken: string;
  operatingMode: 'test' | 'production';
  adminGeminiModel: AdminGeminiModelId;
  whatsappDispatchMode: WhatsappDispatchMode;
  whatsappApiProvider: WhatsappApiProvider;
  whatsappApiToken: string;
  whatsappPhoneNumberId: string;
  whatsappAccountSid: string;
  whatsappFromNumber: string;
  whatsappClientTemplate: string;
  escalatingAlertRules?: EscalatingAlertRule[];
  alegraEmail?: string;
  alegraApiToken?: string;
  alegraSandbox?: boolean;
  alegraItemId?: string;
  alegraDefaultTaxId?: string;
  updatedAt?: string;
}

export type NotificationAuditChannel = 'email' | 'whatsapp';
export type NotificationAuditDispatchType = 'automatic' | 'manual' | 'test';
export type NotificationAuditStatus = 'entregado' | 'programado' | 'error';

export interface NotificationAuditLogRecord {
  id: string;
  channel: NotificationAuditChannel;
  dispatchType: NotificationAuditDispatchType;
  status: NotificationAuditStatus;
  eventType: string;
  recipientName: string;
  recipientTarget: string;
  subject: string;
  bodyPreview: string;
  htmlBody?: string;
  whatsappMessage?: string;
  waUrl?: string;
  providerDetail: string;
  actorUid?: string;
  createdAtIso: string;
  createdAt?: unknown;
}

export interface PromoCoupon {
  id: string;
  code: string;
  discountPercent: number;
  description: string;
  appliesTo: 'all' | 'monthly' | 'annual' | 'appointment' | 'renta_prep';
  isActive: boolean;
  expiresAt?: string;
}

export interface AdsUtmConfig {
  defaultSource: string;
  defaultMedium: string;
  defaultCampaign: string;
  googleAdsTagId?: string;
  metaPixelId?: string;
}

export interface AppGlobalConfig {
  firmName: string;
  advisorLeadName: string;
  whatsappNumber: string;
  supportEmail: string;
  officeCity: string;
  websiteUrl: string;
  businessHours: string;
  monthlyPriceCop: number;
  annualPriceCop: number;
  singleAppointmentPriceCop?: number;
  rentaPrepPriceCop?: number;
  monthlyWompiUrl?: string;
  annualWompiUrl?: string;
  singleAppointmentWompiUrl?: string;
  rentaPrepWompiUrl?: string;
  activeTaxYear?: TaxYear;
  freeConsultationIncludedInPremium?: boolean;
  promoVideoUrl?: string;
  logoUrl?: string;
  heroImageUrl?: string;
  heroHeadline?: string;
  heroSubheadline?: string;
  whyBornTitle?: string;
  whyBornBody?: string;
  whyBornMediaUrl?: string;
  floatingChatbotEnabled?: boolean;
  paymentLinksVisibility?: {
    monthly: boolean;
    annual: boolean;
    appointment: boolean;
    rentaPrep: boolean;
    cardDebitUi: boolean;
  };
  customPaymentLinks?: CustomPaymentLinkItem[];
  appointmentDays?: string[];
  appointmentSlots?: string[];
  senderName?: string;
  senderEmail?: string;
  smtpHost?: string;
  smtpPort?: number;
  coupons?: PromoCoupon[];
  adsUtmConfig?: AdsUtmConfig;
  aiBillingMode?: 'free_tier' | 'pay_per_use';
  aiDailyLimit?: number;
  diduEngineMode?: 'native_contadia' | 'external_api_with_fallback';
  adminGeminiModel?: AdminGeminiModelId;
  whatsappDispatchMode?: WhatsappDispatchMode;
  whatsappApiProvider?: WhatsappApiProvider;
  bannerEnabled: boolean;
  bannerText: string;
  maintenanceMode?: boolean;
  maintenanceMessage?: string;
  allowNewRegistrations?: boolean;
  disabledModules?: string[];
  emailTemplates?: EmailTemplateConfig;
  whatsappTemplates?: WhatsappTemplateConfig;
  automationRules?: AutomationRulesConfig;
  founderPhotoUrl?: string;
  founderBio?: string;
  googleAppsScriptUrl?: string;
  googleAppsScriptDeploymentId?: string;
  googleAppsScriptLibraryUrl?: string;
  gmailSenderAddress?: string;
  whatsappScheduleHours?: number[];
  whatsappAutomationEnabled?: boolean;
  defaultMeetingUrl?: string;
  autoConfirmEmailEnabled?: boolean;
  guideDownloadUrl?: string;
  uvtPrevYear?: number;
  uvtPrevValue?: number;
  uvtCurrYear?: number;
  uvtCurrValue?: number;
  notificationMatrix?: NotificationEventRule[];
  customNotificationTemplates?: CustomNotificationTemplate[];
  diduFastEngine?: 'gemini' | 'grok';
  diduExpertEngine?: 'gemini' | 'grok';
  diduMasterPrompt?: string;
  diduPdfGuideName?: string;
  diduPdfGuideSummary?: string;
  showPublicUserCounter?: boolean;
  publicUserCounterBase?: number;
  customChatbotEnabled?: boolean;
  customChatbotHtml?: string;
  customChatbotTitle?: string;
  wompiPublicKey?: string;
  wompiAutoDebitEnabled?: boolean;
  wompiEnvironment?: 'sandbox' | 'production';
  companyAddress?: string;
  companyCountry?: string;
  companyPhones?: string;
  legalFooterText?: string;
  socialLinks?: {
    instagram?: string;
    facebook?: string;
    linkedin?: string;
    youtube?: string;
    tiktok?: string;
  };
  socialAuthConfig?: SocialAuthConfig;
  cmsTexts?: Record<string, string>;
  uvtHistory?: UvtHistoryEntry[];
  adminEmployees?: AdminEmployeeRecord[];
  trainingDocuments?: TrainingDocumentRecord[];
  siteBuilder?: SiteBuilderConfig;
  autoSyncFiscalYear?: boolean;
  declarationSeasonStartISO?: string;
  declarationSeasonEndISO?: string;
  wabaPhoneNumberId?: string;
  wabaBusinessAccountId?: string;
  wabaWebhookVerifyToken?: string;
  wabaApprovedTemplates?: string[];
  whatsappManualMode?: boolean;
  emailProvider?: 'smtp' | 'resend' | 'webhook';
  thresholdPatrimonioUvt?: number;
  thresholdIngresosUvt?: number;
  thresholdTarjetasUvt?: number;
  thresholdComprasUvt?: number;
  thresholdConsignacionesUvt?: number;
  minSanctionUvt?: number;
  updatedBy?: string;
}

export interface ManualWhatsappQueueItem {
  id: string;
  recipientUid?: string;
  recipientName: string;
  recipientEmail?: string;
  phoneDigits: string;
  phoneDisplay: string;
  deadlineDate?: string;
  planTier?: string;
  eventLabel: string;
  messageText: string;
  waUrl: string;
  status: 'pendiente' | 'enviado';
  createdAtISO: string;
  sentAtISO?: string;
}

export interface OmnichannelDeliveryLogEntry {
  id: string;
  jobId: string;
  alertKind: 'vencimiento_oficial' | 'alerta_personalizada' | 'prueba_admin';
  channel: 'email' | 'whatsapp' | 'web_push' | 'bell';
  recipientUid?: string;
  recipientName: string;
  recipientTarget: string;
  subject: string;
  status: 'programada' | 'enviada' | 'entregada' | 'error_credencial' | 'error';
  scheduledForIso: string;
  executedAtIso?: string;
  detail: string;
}

export type AdminTaskCategory =
  | 'declaracion'
  | 'cobro'
  | 'soporte'
  | 'actualizacion'
  | 'seguimiento';

export type AdminTaskPriority = 'alta' | 'media' | 'normal';
export type AdminTaskStatus = 'pendiente' | 'en_progreso' | 'completada';

export interface AdminTaskRecord {
  id: string;
  title: string;
  description: string;
  category: AdminTaskCategory;
  priority: AdminTaskPriority;
  status: AdminTaskStatus;
  dueDate: string;
  linkedUid: string;
  linkedClientName: string;
  assigneeName: string;
  ownerAdminUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AdminActivityCategory =
  | 'acceso'
  | 'clientes'
  | 'usuario'
  | 'suscripcion'
  | 'carpeta'
  | 'crm'
  | 'tareas'
  | 'calendario'
  | 'noticias'
  | 'configuracion'
  | 'declaraciones'
  | 'diagnostico';

export interface AdminActivityLogRecord {
  id: string;
  actorUid: string;
  actorEmail: string;
  category: AdminActivityCategory;
  action: string;
  targetLabel: string;
  details: string;
  createdAt?: unknown;
}

export type AppointmentModality = 'virtual_meet' | 'presencial_cartagena';
export type AppointmentStatus =
  | 'confirmada'
  | 'pendiente_pago'
  | 'reprogramada'
  | 'completada'
  | 'cancelada';

export type AppointmentAttendanceStatus =
  | 'pendiente'
  | 'atendida'
  | 'no_atendida'
  | 'reprogramada'
  | 'cancelada';

export type AppointmentPaymentStatus = 'pagada' | 'pendiente_pago';

export interface AccountantAppointmentRecord {
  id: string;
  ownerId: string;
  clientName: string;
  clientEmail: string;
  clientWhatsapp: string;
  contactChannel?: 'whatsapp' | 'email' | 'llamada';
  dateISO: string;
  timeSlot: string;
  modality: AppointmentModality;
  topic: string;
  notes: string;
  feeCop: number;
  confirmationCode: string;
  status: AppointmentStatus;
  paymentMode?: 'pay_now_wompi' | 'pay_after_appointment';
  paymentStatus?: AppointmentPaymentStatus;
  attendanceStatus?: AppointmentAttendanceStatus;
  meetingLink?: string;
  assignedAccountantId?: string;
  assignedAccountantName?: string;
  accountantCommissionCop?: number;
  accountantPayoutStatus?: 'por_pagar' | 'pagada';
  confirmationEmailSent?: boolean;
  wompiTransactionId?: string;
  wompiReference?: string;
  paymentVerified?: boolean;
  serviceKind?: 'appointment' | 'renta_prep';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DiagnosticAuditStep {
  stepNumber: number;
  title: string;
  status: 'ok' | 'warning' | 'fixed' | 'error';
  finding: string;
  remediationApplied: string;
  durationMs: number;
}

export interface DiagnosticAuditRecord {
  id: string;
  actorUid: string;
  actorEmail: string;
  overallStatus: 'healthy' | 'repaired' | 'attention';
  summary: string;
  stepsCount: number;
  steps: DiagnosticAuditStep[];
  createdAt?: unknown;
}

export type PromoVoucherKind =
  | 'discount_pct'
  | 'discount_cop'
  | 'free_days'
  | 'free_consult';

export interface PromoVoucherRecord {
  id: string;
  code: string;
  title: string;
  kind: PromoVoucherKind;
  valueNumber: number;
  appliesTo: 'all' | 'monthly' | 'annual' | 'appointment' | 'renta_prep';
  targetEmail?: string;
  isActive: boolean;
  expiresAt?: string;
  notes?: string;
  ownerAdminUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WebinarEventRecord {
  id: string;
  title: string;
  dateISO: string;
  timeLabel: string;
  meetUrl: string;
  pdfGuideUrl: string;
  description: string;
  targetSegment: string;
  isPublished: boolean;
  ownerAdminUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AlegraInvoiceRecord {
  id: string;
  alegraInvoiceId: string;
  invoiceNumber?: string;
  cufe?: string;
  clientUid?: string;
  clientName: string;
  clientEmail: string;
  clientDocument: string;
  concept: string;
  amountCop: number;
  status: 'emitida' | 'anulada_nota_credito' | 'borrador';
  pdfUrl?: string;
  xmlUrl?: string;
  creditNoteId?: string;
  ownerAdminUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type RefundTicketStatus =
  | 'solicitada'
  | 'en_validacion'
  | 'aprobada'
  | 'reembolsada'
  | 'rechazada';

export interface RefundTicketRecord {
  id: string;
  ticketCode: string;
  appointmentId?: string;
  paymentId?: string;
  clientUid: string;
  clientName: string;
  clientEmail: string;
  amountCop: number;
  reason: string;
  status: RefundTicketStatus;
  validationNotes?: string;
  processedBy?: string;
  ownerAdminUid: string;
  createdAtIso: string;
  updatedAtIso: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UvtHistoryEntry {
  year: number;
  uvtValue: number;
  minSanctionCop: number;
  label?: string;
}

export interface SocialAuthConfig {
  googleEnabled?: boolean;
  microsoftEnabled: boolean;
  microsoftClientId: string;
  microsoftTenantId: string;
  facebookEnabled?: boolean;
  facebookAppId?: string;
  facebookRedirectUri?: string;
  appleEnabled?: boolean;
  appleClientId?: string;
  appleTeamId?: string;
  redirectUri: string;
}




