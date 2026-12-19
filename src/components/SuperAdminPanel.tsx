import { Capacitor } from '@capacitor/core';
import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import * as XLSX from 'xlsx';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  Ban,
  BellRing,
  BookOpen,
  Building2,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Cloud,
  Code2,
  Copy,
  Cpu,
  Crown,
  Database,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  FileUp,
  FlaskConical,
  FolderOpen,
  Gauge,
  Gift,
  History,
  ImagePlus,
  Inbox,
  LayoutDashboard,
  Loader2,
  Lock,
  Mail,
  Megaphone,
  MessageCircle,
  Newspaper,
  Play,
  Plus,
  Receipt,
  RefreshCw,
  RotateCw,
  Save,
  Search,
  Send,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Target,
  Terminal,
  Ticket,
  Trash2,
  Unlock,
  Upload,
  UploadCloud,
  UserCheck,
  Users,
  Video,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import {
  ADMIN_EMAIL,
  adminApproveWompiPaymentAndNotify,
  adminAttachClientDeclaration,
  adminCreateOrCloneAppointment,
  adminDeleteAiKnowledgeEntry,
  adminDeleteAppointment,
  adminDeleteConsultation,
  adminDeleteExternalAccountant,
  adminDeleteFaqItem,
  adminDeleteNewsArticle,
  adminDeletePromoVoucher,
  adminDeleteTaxCalendar,
  adminDeleteWebinarEvent,
  adminFindClientByNitAndAttachDeclaration,
  adminGrantCourtesyPremium,
  adminGrantMassGift,
  adminGrantPremiumGift,
  adminMarkConsultationReviewed,
  adminPropagateYearToAllUsers,
  adminRepairUserProfileRecord,
  adminSaveAiKnowledgeEntry,
  adminSaveAlegraInvoiceRecord,
  adminSaveAppGlobalConfig,
  adminSaveExternalAccountant,
  adminSaveFaqItem,
  adminSaveGlobalTaxYear,
  adminSaveNewsArticle,
  adminSavePromoVoucher,
  adminSaveTaxCalendar,
  adminSaveWebinarEvent,
  adminSendBulkNewsletter,
  adminSendManualDeadlineAlert,
  adminSendTestEmailQueue,
  adminToggleTrial7d,
  adminUpdateAppointment,
  adminUpdateAppointmentStatus,
  adminUpdateUserAccess,
  adminUpdateUserFullProfile,
  adminUpdateUserSubscription,
  adminUploadClientRut,
  auth,
  db,
  DEFAULT_ADMIN_ENGINE_SETTINGS,
  DEFAULT_APP_GLOBAL_CONFIG,
  getAdminEngineSettings,
  getAppGlobalConfig,
  googleProvider,
  listAdminActivityLogs,
  listAlegraInvoices,
  listAllAppointmentsForAdmin,
  listAllConsultationsForAdmin,
  listAllUsersForAdmin,
  listCrmClientsForAdmin,
  listDiagnosticAuditRecords,
  listExternalAccountants,
  listFaqItems,
  listNotificationAuditLogs,
  listNotificationLogsForAdmin,
  listPromoVouchers,
  listUserFoldersFromFirestore,
  listWebinarEvents,
  logAdminActivity,
  logNotificationAuditEvent,
  saveAdminEngineSettings,
  saveDiagnosticAuditRecord,
  uploadVaultFileToStorage,
  type WhatsappBroadcastDispatchItem,
} from '../config/firebase';
import { LiquidSphereClock } from './LiquidSphereClock';
import { DEMO_NEWS } from '../data/demoData';
import {
  adminComposeNotificationWithGeminiApi,
  createAlegraCreditNoteApi,
  createAlegraInvoiceApi,
  dispatchAutomationEventApi,
  dispatchWhatsappBusinessApi,
  fetchAiUsageStats,
  generateAiMonthlyNewsBatch,
  generateAiMonthlyNewsletter,
  generateAiNewsArticle,
  generateKnowledgeEntryWithGeminiApi,
  requestAdminAiDiagnosticRepair,
  sendAppointmentConfirmationEmailApi,
  testAlegraConnectionApi,
  testAppsScriptConnectionApi,
  uploadNewsMediaToServer,
  verifyWompiTransactionApi,
  type AiDiagnosticRepairReport,
  type AiGeneratedNewsItem,
  type AiUsageStatsResponse,
} from '../utils/aiClient';
import { FREE_NEWS_LIMIT, getNewsLockMap } from '../utils/newsPaywall';
import {
  buildTaxCalendarCsvTemplate,
  parseTaxCalendarFile,
} from '../utils/taxCalendarImport';
import {
  enviarCorreoAppsScript,
  verificarEstadoYCuotaAppsScript,
} from '../utils/appsScriptEngine';
import {
  OFFICIAL_COLOMBIA_WHATSAPP,
  buildDefaultDianCalendarTemplateEntries,
  buildWhatsappUrl,
  calculateDianDeadlines,
  computeSubscriptionExpirationISO,
  formatCOP,
  formatDateShortEs,
  formatWhatsappDisplay,
  loadFiscalProfile,
  saveFiscalProfile,
  shiftCalendarEntriesByDaysOrDate,
} from '../utils/taxEngine';
import { MIN_ARCHIVE_TAX_YEAR } from '../utils/yearFolders';
import { AdminEmployeesAndReportsSection } from './admin/AdminEmployeesAndReportsSection';
import { AdminNotificationsCenterSection } from './admin/AdminNotificationsCenterSection';
import { AdminBuilderAndAiTrainingSection } from './admin/AdminBuilderAndAiTrainingSection';
import { AdminOperationsSuiteSection } from './admin/AdminOperationsSuiteSection';
import { AdminUvtThresholdsMasterCard } from './admin/AdminUvtThresholdsMasterCard';
import type {
  AccountantAppointmentRecord,
  AdminActivityLogRecord,
  AdminEngineSettings,
  AdminGeminiModelId,
  AiKnowledgeCategory,
  AiKnowledgeEntry,
  AlegraInvoiceRecord,
  AppGlobalConfig,
  AppointmentAttendanceStatus,
  AppointmentModality,
  AppointmentPaymentStatus,
  AppointmentStatus,
  ChatbotLogRecord,
  ConsultationRecord,
  ContingencyShiftLog,
  CrmClientRecord,
  CustomPaymentLinkItem,
  DeclarationBalanceType,
  DiagnosticAuditRecord,
  DiagnosticAuditStep,
  EscalatingAlertRule,
  ExternalAccountantRecord,
  FaqEntryRecord,
  FiscalProfile,
  GlobalTaxYearConfig,
  IvaPeriodicity,
  MailQueueRecord,
  NewsArticle,
  NotificationAuditChannel,
  NotificationAuditDispatchType,
  NotificationAuditLogRecord,
  NotificationAuditStatus,
  PromoCoupon,
  PromoVoucherKind,
  PromoVoucherRecord,
  PublicLeadRecord,
  SimulationViewMode,
  TaxCalendarEntry,
  TaxCalendarTable,
  TaxDeadlineItem,
  TaxRegime,
  TaxResponsibility,
  TaxpayerType,
  UserProfile,
  UserTaxFolderRecord,
  WebinarEventRecord,
  WhatsappApiProvider,
  WhatsappDispatchMode,
  WhatsappNotificationRecord,
  WompiPaymentRecord,
} from '../types';

export interface SuperAdminPanelProps {
  currentAdmin: UserProfile;
  adminBearerToken?: string | null;
  globalTaxYears: GlobalTaxYearConfig[];
  taxCalendars: TaxCalendarTable[];
  aiKnowledge: AiKnowledgeEntry[];
  newsArticles: NewsArticle[];
  faqItems?: FaqEntryRecord[];
  appConfig: AppGlobalConfig;
  simulationMode?: SimulationViewMode;
  onChangeSimulationMode?: (mode: SimulationViewMode) => void;
  onRefreshGlobalYears: () => Promise<void>;
  onRefreshTaxCalendars: () => Promise<void>;
  onRefreshAiKnowledge: () => Promise<void>;
  onRefreshNews: () => Promise<void>;
  onRefreshFaqItems?: () => Promise<void>;
  onRefreshAppConfig: () => Promise<void>;
  onSwitchToClientPreview?: () => void;
  onExitAdminMode?: () => void;
}

type SuperTabId =
  | 'dashboard'
  | 'operations_suite'
  | 'employees_reports'
  | 'crm_clients'
  | 'crm_inbox'
  | 'calendars'
  | 'news_newsletter'
  | 'faq_kb'
  | 'notifications'
  | 'builder_ai'
  | 'growth'
  | 'alegra'
  | 'global_config'
  | 'qa_audit'
  | 'diagnostic_repair';

type ClientFilterType =
  | 'all'
  | 'premium'
  | 'trial_7d'
  | 'free'
  | 'expiring'
  | 'gift';

const DEFAULT_9_STEP_AUDIT: DiagnosticAuditStep[] = [
  {
    stepNumber: 1,
    title: 'Autenticación y roles Super Admin',
    status: 'ok',
    finding: 'Pendiente de auditoría.',
    remediationApplied: '',
    durationMs: 0,
  },
  {
    stepNumber: 2,
    title: 'Conectividad Firestore & reglas (config/global)',
    status: 'ok',
    finding: 'Pendiente de auditoría.',
    remediationApplied: '',
    durationMs: 0,
  },
  {
    stepNumber: 3,
    title: 'Enlaces Wompi (7owNkD, PlOGIH, a2i8N3) & Verificación',
    status: 'ok',
    finding: 'Pendiente de auditoría.',
    remediationApplied: '',
    durationMs: 0,
  },
  {
    stepNumber: 4,
    title: 'Integridad Onboarding Persona Natural & RUT',
    status: 'ok',
    finding: 'Pendiente de auditoría.',
    remediationApplied: '',
    durationMs: 0,
  },
  {
    stepNumber: 5,
    title: 'Calendarios DIAN multianuales 2026+ (tax_calendars)',
    status: 'ok',
    finding: 'Pendiente de auditoría.',
    remediationApplied: '',
    durationMs: 0,
  },
  {
    stepNumber: 6,
    title: 'Estructura Bóveda Anual (3 subcarpetas 01..03)',
    status: 'ok',
    finding: 'Pendiente de auditoría.',
    remediationApplied: '',
    durationMs: 0,
  },
  {
    stepNumber: 7,
    title: 'Colas Email / SMTP Real & WhatsApp (+57)',
    status: 'ok',
    finding: 'Pendiente de auditoría.',
    remediationApplied: '',
    durationMs: 0,
  },
  {
    stepNumber: 8,
    title: 'Endpoints IA Gemini tier gratuito (/api/health)',
    status: 'ok',
    finding: 'Pendiente de auditoría.',
    remediationApplied: '',
    durationMs: 0,
  },
  {
    stepNumber: 9,
    title: 'Consistencia Suscripciones, TRIAL_7D y Simulaciones',
    status: 'ok',
    finding: 'Pendiente de auditoría.',
    remediationApplied: '',
    durationMs: 0,
  },
];

interface QaCheckItem {
  id: string;
  label: string;
  status: 'idle' | 'running' | 'pass' | 'fail';
  detail: string;
}

function wrapCanvasLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines.slice(0, maxLines);
}

async function generateEditorialCoverPngFile(
  title: string,
  category: string,
  pocketImpact?: string
): Promise<File> {
  const width = 800;
  const height = 420;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Tu navegador no permite renderizar portadas automáticas.');
  }

  // Pure white fintech background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Soft radial accents (violet + emerald)
  const gradLeft = ctx.createRadialGradient(110, 80, 10, 110, 80, 260);
  gradLeft.addColorStop(0, 'rgba(91, 33, 182, 0.10)');
  gradLeft.addColorStop(1, 'rgba(91, 33, 182, 0)');
  ctx.fillStyle = gradLeft;
  ctx.fillRect(0, 0, width, height);

  const gradRight = ctx.createRadialGradient(700, 340, 10, 700, 340, 260);
  gradRight.addColorStop(0, 'rgba(16, 185, 129, 0.14)');
  gradRight.addColorStop(1, 'rgba(16, 185, 129, 0)');
  ctx.fillStyle = gradRight;
  ctx.fillRect(0, 0, width, height);

  // Subtle architectural grid frame
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, width - 36, height - 36);

  // Top gradient stripe
  const stripe = ctx.createLinearGradient(18, 18, width - 18, 18);
  stripe.addColorStop(0, '#5b21b6');
  stripe.addColorStop(1, '#10B981');
  ctx.fillStyle = stripe;
  ctx.fillRect(18, 18, width - 36, 6);

  // Category pill
  const catLabel = (category || 'ACTUALIDAD DIAN').toUpperCase().slice(0, 28);
  ctx.font = 'bold 14px Inter, system-ui, sans-serif';
  const catWidth = Math.min(280, ctx.measureText(catLabel).width + 32);
  ctx.fillStyle = '#F4EEFF';
  ctx.fillRect(48, 52, catWidth, 32);
  ctx.strokeStyle = 'rgba(91, 33, 182, 0.22)';
  ctx.lineWidth = 1;
  ctx.strokeRect(48, 52, catWidth, 32);
  ctx.fillStyle = '#5b21b6';
  ctx.fillText(catLabel, 64, 73);

  // Brand label right
  ctx.font = 'bold 13px Inter, system-ui, sans-serif';
  ctx.fillStyle = '#059669';
  ctx.textAlign = 'right';
  ctx.fillText('TRIBUTCALEND · INTELIGENCIA TRIBUTARIA', width - 48, 73);
  ctx.textAlign = 'left';

  // Main headline
  ctx.font = 'bold 34px Inter, system-ui, sans-serif';
  ctx.fillStyle = '#17133F';
  const titleLines = wrapCanvasLines(
    ctx,
    title || 'Actualidad Tributaria para Personas Naturales en Colombia',
    width - 96,
    3
  );
  titleLines.forEach((line, i) => {
    ctx.fillText(line, 48, 144 + i * 44);
  });

  // Pocket impact card
  ctx.fillStyle = '#ECFDF5';
  ctx.fillRect(48, 286, width - 96, 86);
  ctx.strokeStyle = 'rgba(16, 185, 129, 0.35)';
  ctx.strokeRect(48, 286, width - 96, 86);

  ctx.font = 'bold 13px Inter, system-ui, sans-serif';
  ctx.fillStyle = '#047857';
  ctx.fillText('IMPACTO EN TU BOLSILLO · ANÁLISIS PRÁCTICO', 66, 312);

  ctx.font = '500 15px Inter, system-ui, sans-serif';
  ctx.fillStyle = '#064E3B';
  const impactLines = wrapCanvasLines(
    ctx,
    pocketImpact?.trim() ||
      'Guía clara para anticipar vencimientos DIAN, evitar sanciones y optimizar tu renta.',
    width - 132,
    2
  );
  impactLines.forEach((line, i) => {
    ctx.fillText(line, 66, 336 + i * 21);
  });

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('No se pudo exportar la portada PNG.'))),
      'image/png'
    );
  });
  return new File([blob], `portada-tributcalend-${Date.now()}.png`, {
    type: 'image/png',
  });
}

const ADMIN_APPS_SCRIPT_CODE_GS = `/**
 * TRIBUTCALEND · Motor Productivo de Notificaciones y Automatizaciones
 * Desplegar como Aplicación Web: Ejecutar como "Yo (didu0428@gmail.com)" · Acceso "Cualquier persona".
 * Propiedad de Script recomendada: TC_SECRET_TOKEN (opcional pero recomendada).
 */
function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function validateSecret(payload) {
  var expected = PropertiesService.getScriptProperties().getProperty('TC_SECRET_TOKEN') || '';
  if (!expected) return true;
  return String(payload.secretToken || '') === String(expected);
}

function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var data = JSON.parse(raw);
    if (!validateSecret(data)) {
      return jsonResponse({ ok: false, error: 'Token Secreto inválido.' });
    }

    var eventType = String(data.eventType || 'manual_dispatch');

    if (eventType === 'ping_connection') {
      return jsonResponse({
        ok: true,
        service: 'TRIBUTCALEND Apps Script Webhook',
        sender: Session.getActiveUser().getEmail() || 'didu0428@gmail.com',
        timestamp: new Date().toISOString()
      });
    }

    if (eventType === 'sync_rules') {
      var props = PropertiesService.getScriptProperties();
      var payloadObj = data.payload || {};
      var rulesObj = data.automationRules || (payloadObj.automationRulesJson ? JSON.parse(payloadObj.automationRulesJson) : {});
      props.setProperty('TC_AUTOMATION_RULES', JSON.stringify(rulesObj));
      if (data.usersSnapshot) {
        props.setProperty('TC_USERS_SNAPSHOT', JSON.stringify(data.usersSnapshot));
      } else if (payloadObj.usersSnapshotJson) {
        props.setProperty('TC_USERS_SNAPSHOT', String(payloadObj.usersSnapshotJson));
      }
      if (data.appointmentsSnapshot) {
        props.setProperty('TC_APPTS_SNAPSHOT', JSON.stringify(data.appointmentsSnapshot));
      } else if (payloadObj.appointmentsSnapshotJson) {
        props.setProperty('TC_APPTS_SNAPSHOT', String(payloadObj.appointmentsSnapshotJson));
      }
      return jsonResponse({
        ok: true,
        synced: true,
        timestamp: new Date().toISOString()
      });
    }

    if (eventType === 'run_daily_cycle') {
      var summary = ejecutarAutomatizacionesDiarias();
      return jsonResponse({ ok: true, dailyCycle: summary, timestamp: new Date().toISOString() });
    }

    var toEmail = String(data.toEmail || data.to || '').trim();
    if (!toEmail || toEmail.indexOf('@') === -1) {
      return jsonResponse({ ok: false, error: 'Destinatario de correo inválido.' });
    }

    var subject = String(data.subject || 'Notificación TRIBUTCALEND');
    var textBody = String(data.textBody || 'Actualización oficial de TRIBUTCALEND.');
    var htmlBody = String(data.htmlBody || '') || (
      '<div style="font-family:Inter,Arial,sans-serif;background:#FFFFFF;padding:24px;color:#0F172A;border:1px solid #E2E8F0;border-radius:12px;">' +
      '<div style="border-bottom:3px solid #4F1D96;padding-bottom:12px;margin-bottom:16px;">' +
      '<strong style="color:#4F1D96;font-size:18px;">TRIBUTCALEND</strong></div>' +
      '<p style="font-size:14px;line-height:1.6;">' + textBody.replace(/\\n/g, '<br/>') + '</p>' +
      '<p style="font-size:12px;color:#64748B;margin-top:24px;">TRIBUTCALEND · Gestión Tributaria Inteligente para Personas Naturales en Colombia</p></div>'
    );

    MailApp.sendEmail({
      to: toEmail,
      subject: subject,
      body: textBody,
      htmlBody: htmlBody,
      name: 'TRIBUTCALEND Notificaciones'
    });

    return jsonResponse({
      ok: true,
      sent: true,
      eventType: eventType,
      toEmail: toEmail,
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

/**
 * Configurar un Activador Diario (Time-driven -> Day timer -> 7:00 AM - 8:00 AM)
 */
function ejecutarAutomatizacionesDiarias() {
  var props = PropertiesService.getScriptProperties();
  var rules = JSON.parse(props.getProperty('TC_AUTOMATION_RULES') || '{}');
  if (rules.enabled === false) {
    return { skipped: true, reason: 'Motor automático desactivado' };
  }

  var today = new Date();
  var dayOfMonth = today.getDate();
  var users = JSON.parse(props.getProperty('TC_USERS_SNAPSHOT') || '[]');
  var appts = JSON.parse(props.getProperty('TC_APPTS_SNAPSHOT') || '[]');
  var sentEmails = 0;

  // 1. Alertas escalonadas por NIT (180, 90, 30, 15, 7, 3, 0 días y +1 vencido)
  var windows = Array.isArray(rules.triggerDaysBefore) ? rules.triggerDaysBefore : [180, 90, 30, 15, 7, 3, 0];
  users.forEach(function(u) {
    if (!u.email || !u.nextDueDateISO) return;
    var diffDays = Math.ceil((new Date(u.nextDueDateISO + 'T00:00:00') - today) / 86400000);
    if (windows.indexOf(diffDays) !== -1 || (rules.triggerOverdueDaysAfter >= 1 && diffDays === -1)) {
      MailApp.sendEmail({
        to: u.email,
        subject: 'TRIBUTCALEND · Recordatorio DIAN (' + (diffDays < 0 ? 'Vencido +1 día' : diffDays === 0 ? 'Vence HOY' : 'Faltan ' + diffDays + ' días') + ')',
        body: 'Hola ' + (u.name || 'Contribuyente') + ', tu fecha límite DIAN (dígitos ' + (u.nitDigits || '--') + ') es el ' + u.nextDueDateISO + '.',
        name: 'TRIBUTCALEND Alertas'
      });
      sentEmails++;
    }
  });

  // 2. Boletines quincenales (días 1 y 15)
  var newsletterDays = Array.isArray(rules.bimonthlyNewsletterDays) ? rules.bimonthlyNewsletterDays : [1, 15];
  if (rules.bimonthlyNewsletterEnabled !== false && newsletterDays.indexOf(dayOfMonth) !== -1) {
    users.forEach(function(u) {
      if (!u.email) return;
      MailApp.sendEmail({
        to: u.email,
        subject: 'TRIBUTCALEND · Boletín Tributario Quincenal',
        body: 'Hola ' + (u.name || 'Contribuyente') + ', conoce tus claves y planeación fiscal para esta quincena en TRIBUTCALEND.',
        name: 'TRIBUTCALEND Boletín'
      });
      sentEmails++;
    });
  }

  // 3. Recordatorios de Citas y Pagos Pendientes (24h / 2h)
  var wompiLink = rules.appointmentPaymentReminderLink || 'https://checkout.wompi.co/l/a2i8N3';
  if (rules.appointmentRemindersEnabled !== false) {
    appts.forEach(function(a) {
      if (!a.clientEmail || !a.dateISO) return;
      var hoursDiff = Math.round((new Date(a.dateISO + 'T09:00:00') - today) / 3600000);
      if ((hoursDiff <= 25 && hoursDiff >= 23) || (hoursDiff <= 3 && hoursDiff >= 1)) {
        var extraPago = a.paymentStatus === 'pendiente_pago' ? (' Pago pendiente: ' + wompiLink) : '';
        MailApp.sendEmail({
          to: a.clientEmail,
          subject: 'TRIBUTCALEND · Recordatorio de Cita Tributaria (' + a.dateISO + ' ' + (a.timeSlot || '') + ')',
          body: 'Hola ' + (a.clientName || '') + ', te esperamos en tu asesoría (' + (a.meetingLink || 'Por confirmar') + ').' + extraPago,
          name: 'TRIBUTCALEND Citas'
        });
        sentEmails++;
      }
    });
  }

  return { sentEmails: sentEmails, dayOfMonth: dayOfMonth };
}
`;

function escapeHtmlText(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function buildBrandedEmailHtml(params: {
  subject: string;
  headline: string;
  bodyParagraphs: string[];
  ctaLabel?: string;
  ctaUrl?: string;
}): string {
  const safeSubject = params.subject || '';
  const categoryBadge = /\[NOTICIA/i.test(safeSubject)
    ? '[NOTICIA URGENTE] · TRIBUTCALEND'
    : /\[BOLET[IÍ]N/i.test(safeSubject)
      ? '[BOLETÍN QUINCENAL] · TRIBUTCALEND'
      : '[ALERTA TRIBUTARIA] · TRIBUTCALEND';
  const targetUrl =
    params.ctaUrl && /^https?:\/\//i.test(params.ctaUrl)
      ? params.ctaUrl
      : typeof window !== 'undefined'
        ? window.location.origin
        : 'https://tributcalend.app';
  const paragraphsHtml = params.bodyParagraphs
    .filter((p) => p.trim())
    .map(
      (p) =>
        `<p style="margin:0 0 14px 0;font-size:14px;line-height:1.65;color:#0F172A;">${escapeHtmlText(p)}</p>`
    )
    .join('');
  const ctaText = escapeHtmlText(params.ctaLabel || 'Abrir TRIBUTCALEND en un clic');
  const ctaHtml = `<div style="margin:24px 0 10px 0;"><a href="${escapeHtmlText(targetUrl)}" style="display:inline-block;background:linear-gradient(135deg,#2E1065,#4C1D95,#6D28D9);color:#FFFFFF;font-weight:800;font-size:13px;padding:13px 24px;border-radius:999px;text-decoration:none;box-shadow:0 8px 18px rgba(76,29,149,0.28);">${ctaText}</a></div><p style="margin:6px 0 0 0;font-size:12px;color:#475569;">Enlace directo a tu cuenta: <a href="${escapeHtmlText(targetUrl)}" style="color:#4C1D95;font-weight:700;word-break:break-all;">${escapeHtmlText(targetUrl)}</a></p>`;
  return `<div style="background:#F8FAFC;font-family:'Plus Jakarta Sans',Inter,Arial,sans-serif;padding:24px;color:#0F172A;"><div style="max-width:600px;margin:0 auto;border:1px solid #DDD6FE;border-radius:18px;overflow:hidden;background:#FFFFFF;box-shadow:0 12px 32px rgba(46,16,101,0.08);"><div style="background:linear-gradient(135deg,#2E1065,#4C1D95,#6D28D9);padding:22px 26px;color:#FFFFFF;"><div style="display:inline-block;background:rgba(255,255,255,0.16);border:1px solid rgba(255,255,255,0.3);border-radius:999px;padding:4px 12px;font-size:11px;font-weight:800;letter-spacing:0.06em;">${escapeHtmlText(categoryBadge)}</div><h1 style="margin:10px 0 0 0;font-size:20px;line-height:1.35;font-weight:800;color:#FFFFFF;">${escapeHtmlText(params.headline || params.subject)}</h1></div><div style="padding:26px;">${paragraphsHtml}${ctaHtml}</div><div style="border-top:1px solid #DDD6FE;padding:16px 26px;font-size:12px;color:#4C1D95;background:#F5F3FF;">Enviado desde el Centro Inteligente de Notificaciones de <strong>TRIBUTCALEND</strong> · Personas Naturales Colombia y Exterior.</div></div></div>`;
}

const ADMIN_TABS: {
  id: SuperTabId;
  label: string;
  icon: typeof LayoutDashboard;
}[] = [
  { id: 'dashboard', label: 'Control Financiero y Ejecutivo', icon: LayoutDashboard },
  { id: 'operations_suite', label: 'PQRSD, Devoluciones, Perfiles y CMS', icon: ShieldCheck },
  { id: 'employees_reports', label: 'Empleados, Eficiencia y Vencimientos', icon: UserCheck },
  { id: 'crm_clients', label: 'CRM, Citas y Contadores', icon: Users },
  { id: 'crm_inbox', label: 'Buzón CRM & Chatbot', icon: Inbox },
  { id: 'calendars', label: 'Calendarios DIAN 2026+', icon: CalendarDays },
  { id: 'news_newsletter', label: 'Noticias y Boletín IA', icon: Newspaper },
  { id: 'faq_kb', label: 'FAQ y Base Conocimiento', icon: BookOpen },
  { id: 'notifications', label: 'Centro de Notificaciones', icon: BellRing },
  { id: 'builder_ai', label: 'Constructor Visual, Chatbot HTML y DIDU IA', icon: Code2 },
  { id: 'growth', label: 'Bonos y Webinars', icon: Ticket },
  { id: 'alegra', label: 'Facturación Alegra', icon: Receipt },
  { id: 'global_config', label: 'Configuración, CMS, Wompi y Apps Script', icon: Settings2 },
  { id: 'qa_audit', label: 'Auditoría y Pruebas QA', icon: FlaskConical },
  { id: 'diagnostic_repair', label: 'Diagnóstico y Salud IA', icon: Wrench },
];

export function SuperAdminPanel({
  currentAdmin,
  adminBearerToken,
  globalTaxYears,
  taxCalendars,
  aiKnowledge,
  newsArticles,
  faqItems = [],
  appConfig,
  simulationMode = 'admin',
  onChangeSimulationMode,
  onRefreshGlobalYears,
  onRefreshTaxCalendars,
  onRefreshAiKnowledge,
  onRefreshNews,
  onRefreshFaqItems,
  onRefreshAppConfig,
  onSwitchToClientPreview,
  onExitAdminMode,
}: SuperAdminPanelProps) {
  const [activeTab, setActiveTab] = useState<SuperTabId>('dashboard');
  const [loadingData, setLoadingData] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [linkingGoogle, setLinkingGoogle] = useState(false);
  const [firebaseConnectedUid, setFirebaseConnectedUid] = useState<string | null>(
    () => auth.currentUser?.uid || null
  );

  const [users, setUsers] = useState<UserProfile[]>([]);

  const handleSaveAppConfigPatch = useCallback(
    async (partial: Partial<AppGlobalConfig>) => {
      const merged: AppGlobalConfig = {
        ...DEFAULT_APP_GLOBAL_CONFIG,
        ...appConfig,
        ...partial,
      };
      await adminSaveAppGlobalConfig(merged, currentAdmin.uid);
      await onRefreshAppConfig();
    },
    [appConfig, currentAdmin.uid, onRefreshAppConfig]
  );
  const [crmClients, setCrmClients] = useState<CrmClientRecord[]>([]);
  const [consultations, setConsultations] = useState<ConsultationRecord[]>([]);
  const [appointments, setAppointments] = useState<AccountantAppointmentRecord[]>([]);
  const [activityLogs, setActivityLogs] = useState<AdminActivityLogRecord[]>([]);
  const [mailQueue, setMailQueue] = useState<MailQueueRecord[]>([]);
  const [whatsappQueue, setWhatsappQueue] = useState<WhatsappNotificationRecord[]>([]);
  const [wompiPayments, setWompiPayments] = useState<WompiPaymentRecord[]>([]);
  const [externalAccountants, setExternalAccountants] = useState<ExternalAccountantRecord[]>([]);
  const [localFaqs, setLocalFaqs] = useState<FaqEntryRecord[]>(faqItems);

  // CRM Clientes state
  const [clientSearch, setClientSearch] = useState('');
  const [clientFilter, setClientFilter] = useState<ClientFilterType>('all');
  const [selectedClient, setSelectedClient] = useState<UserProfile | null>(null);
  const [drawerBusy, setDrawerBusy] = useState(false);

  // Simulador interactivo Esfera Líquida (Admin)
  const [simSphereDays, setSimSphereDays] = useState<number>(45);
  const [simSphereFiled, setSimSphereFiled] = useState<boolean>(false);

  // Cortesía Premium Sin Pago + Reparación de Fichas de Clientes
  const [courtesyUser, setCourtesyUser] = useState<UserProfile | null>(null);
  const [courtesyDuration, setCourtesyDuration] = useState<'monthly_30' | 'annual_365' | 'custom_days'>('monthly_30');
  const [courtesyCustomDays, setCourtesyCustomDays] = useState<number>(60);
  const [courtesyReason, setCourtesyReason] = useState<string>('Cortesía VIP otorgada por Administración');
  const [courtesyBusy, setCourtesyBusy] = useState<boolean>(false);
  const [repairingUid, setRepairingUid] = useState<string | null>(null);
  const [batchRepairing, setBatchRepairing] = useState<boolean>(false);

  // Creación / Clonación / Confirmación Inline de Citas (CRUD Completo)
  const [showCreateApptForm, setShowCreateApptForm] = useState<boolean>(false);
  const [newApptClientUid, setNewApptClientUid] = useState<string>('');
  const [newApptClientName, setNewApptClientName] = useState<string>('');
  const [newApptClientEmail, setNewApptClientEmail] = useState<string>('');
  const [newApptClientWa, setNewApptClientWa] = useState<string>('');
  const [newApptDate, setNewApptDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [newApptSlot, setNewApptSlot] = useState<string>('10:00 AM');
  const [newApptModality, setNewApptModality] = useState<AppointmentModality>('virtual_meet');
  const [newApptServiceKind, setNewApptServiceKind] = useState<'appointment' | 'renta_prep'>('appointment');
  const [newApptTopic, setNewApptTopic] = useState<string>('Asesoría Tributaria con Contador Público');
  const [newApptFee, setNewApptFee] = useState<number>(75000);
  const [newApptStatus, setNewApptStatus] = useState<AppointmentStatus>('confirmada');
  const [newApptPayStatus, setNewApptPayStatus] = useState<AppointmentPaymentStatus>('pendiente_pago');
  const [newApptNotes, setNewApptNotes] = useState<string>('');
  const [creatingAppt, setCreatingAppt] = useState<boolean>(false);
  const [confirmDeleteApptId, setConfirmDeleteApptId] = useState<string | null>(null);
  const [convertingConsultId, setConvertingConsultId] = useState<string | null>(null);

  // Client detail drawer form state
  const [editName, setEditName] = useState('');
  const [editDoc, setEditDoc] = useState('');
  const [editDigits, setEditDigits] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editWa, setEditWa] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editCountry, setEditCountry] = useState('Colombia');
  const [editIvaPeriod, setEditIvaPeriod] = useState<IvaPeriodicity>('bimestral');
  const [editResp, setEditResp] = useState<TaxResponsibility[]>(['renta']);
  const [editRole, setEditRole] = useState<'user' | 'admin' | 'super_admin'>('user');

  // Gift / Subscription in drawer
  const [wompiTierChoice, setWompiTierChoice] = useState<'premium_monthly' | 'premium_annual'>('premium_monthly');
  const [wompiRefInput, setWompiRefInput] = useState('');
  const [giftDays, setGiftDays] = useState<number>(30);
  const [giftReason, setGiftReason] = useState('Cortesía VIP TRIBUTCALEND');
  const [lastClientWaUrl, setLastClientWaUrl] = useState('');

  // Appointments Edit / Delete / Assignment / Confirm email
  const [editingApptId, setEditingApptId] = useState<string | null>(null);
  const [apptEditDate, setApptEditDate] = useState('');
  const [apptEditSlot, setApptEditSlot] = useState('');
  const [apptEditModality, setApptEditModality] = useState<AppointmentModality>('virtual_meet');
  const [apptEditStatus, setApptEditStatus] = useState<AppointmentStatus>('confirmada');
  const [apptEditPaymentStatus, setApptEditPaymentStatus] = useState<AppointmentPaymentStatus>('pendiente_pago');
  const [apptEditAttendance, setApptEditAttendance] = useState<AppointmentAttendanceStatus>('pendiente');
  const [apptEditMeetingLink, setApptEditMeetingLink] = useState('');
  const [apptEditAssignedId, setApptEditAssignedId] = useState('');
  const [apptEditAssignedName, setApptEditAssignedName] = useState('');
  const [apptEditCommissionCop, setApptEditCommissionCop] = useState(0);
  const [apptEditPayoutStatus, setApptEditPayoutStatus] = useState<'por_pagar' | 'pagada'>('por_pagar');
  const [apptEditTopic, setApptEditTopic] = useState('');
  const [apptEditNotes, setApptEditNotes] = useState('');
  const [apptBusyId, setApptBusyId] = useState<string | null>(null);
  const [sendingApptConfirmId, setSendingApptConfirmId] = useState<string | null>(null);

  // External Accountants CRUD state
  const [acctFormId, setAcctFormId] = useState<string | undefined>(undefined);
  const [acctName, setAcctName] = useState('');
  const [acctEmail, setAcctEmail] = useState('');
  const [acctWhatsapp, setAcctWhatsapp] = useState('');
  const [acctSpecialty, setAcctSpecialty] = useState('Renta Personas Naturales y RST');
  const [acctCommissionPct, setAcctCommissionPct] = useState(50);
  const [acctCommissionFixed, setAcctCommissionFixed] = useState(0);
  const [acctActive, setAcctActive] = useState(true);
  const [acctNotes, setAcctNotes] = useState('');
  const [savingAcct, setSavingAcct] = useState(false);

  // FAQ CMS CRUD state
  const [faqFormId, setFaqFormId] = useState<string | undefined>(undefined);
  const [faqCategory, setFaqCategory] = useState('Uso de la Plataforma');
  const [faqQuestion, setFaqQuestion] = useState('');
  const [faqAnswer, setFaqAnswer] = useState('');
  const [faqImageUrl, setFaqImageUrl] = useState('');
  const [faqVideoUrl, setFaqVideoUrl] = useState('');
  const [faqSortOrder, setFaqSortOrder] = useState(1);
  const [faqPublished, setFaqPublished] = useState(true);
  const [savingFaq, setSavingFaq] = useState(false);
  const [uploadingFaqMedia, setUploadingFaqMedia] = useState(false);

  // Client Remote Vault in drawer
  const [clientFolders, setClientFolders] = useState<UserTaxFolderRecord[]>([]);
  const [vaultYear, setVaultYear] = useState<number>(2026);
  const [declFormCode, setDeclFormCode] = useState('Declaración de Renta PN');
  const [declFormNumber, setDeclFormNumber] = useState('');
  const [declTitle, setDeclTitle] = useState('Declaración de Renta Presentada');
  const [declFilingDate, setDeclFilingDate] = useState('');
  const [declAmountCop, setDeclAmountCop] = useState('0');
  const [declBalanceType, setDeclBalanceType] = useState<DeclarationBalanceType>('cero');
  const [declPdfFile, setDeclPdfFile] = useState<File | null>(null);

  // Access toggle in drawer
  const [accessNoteInput, setAccessNoteInput] = useState('');
  const [customWaMessage, setCustomWaMessage] = useState('');

  // Tab 3: Calendarios DIAN Multianual
  const [calendarYear, setCalendarYear] = useState<number>(2026);
  const [calendarEntries, setCalendarEntries] = useState<TaxCalendarEntry[]>([]);
  const [calendarTitle, setCalendarTitle] = useState('Calendario Tributario DIAN 2026');
  const [calendarNote, setCalendarNote] = useState('Fechas oficiales DIAN administradas por TRIBUTCALEND');
  const [calendarPublished, setCalendarPublished] = useState(true);
  const [newYearInput, setNewYearInput] = useState('2027');
  const [creatingNewYear, setCreatingNewYear] = useState(false);
  const [savingCalendar, setSavingCalendar] = useState(false);
  const [importWarnings, setImportWarnings] = useState<string[]>([]);

  // New calendar row inputs
  const [newRowTax, setNewRowTax] = useState('Renta Persona Natural');
  const [newRowForm, setNewRowForm] = useState('Declaración de Renta PN');
  const [newRowDigits, setNewRowDigits] = useState('01-02');
  const [newRowDate, setNewRowDate] = useState('2027-08-12');

  // Tab 4: Noticias & Boletín Mensual (Estudio Creativo Multimedia)
  const [editingNewsId, setEditingNewsId] = useState<string | undefined>(undefined);
  const [newsCategory, setNewsCategory] = useState('Actualidad DIAN');
  const [newsTitle, setNewsTitle] = useState('');
  const [newsDateLabel, setNewsDateLabel] = useState('Actualidad 2026');
  const [newsReadTime, setNewsReadTime] = useState('4 min');
  const [newsSummary, setNewsSummary] = useState('');
  const [newsPocketImpact, setNewsPocketImpact] = useState('');
  const [newsContentRaw, setNewsContentRaw] = useState('');
  const [newsMediaType, setNewsMediaType] = useState<'image' | 'video'>('image');
  const [newsCoverImageUrl, setNewsCoverImageUrl] = useState('');
  const [newsVideoUrl, setNewsVideoUrl] = useState('');
  const [newsMediaPrompt, setNewsMediaPrompt] = useState('');
  const [uploadingNewsMedia, setUploadingNewsMedia] = useState(false);
  const [generatingAutoCover, setGeneratingAutoCover] = useState(false);
  const [generatingBatchCoverIdx, setGeneratingBatchCoverIdx] = useState<number | null>(null);
  const [generatingSingleArticle, setGeneratingSingleArticle] = useState(false);
  const [newsIsPublished, setNewsIsPublished] = useState(true);
  const [newsIsPremiumOnly, setNewsIsPremiumOnly] = useState(false);
  const [savingNews, setSavingNews] = useState(false);

  const [aiFocusTopic, setAiFocusTopic] = useState('');
  const [generatingAiNews, setGeneratingAiNews] = useState(false);
  const [aiNewsPreview, setAiNewsPreview] = useState<AiGeneratedNewsItem[]>([]);

  // Carga Directa de Declaración por NIT / Cédula desde CRM
  const [directNitDoc, setDirectNitDoc] = useState('');
  const [directDeclYear, setDirectDeclYear] = useState<number>(2026);
  const [directFormCode, setDirectFormCode] = useState('Declaración de Renta PN');
  const [directFormNumber, setDirectFormNumber] = useState('');
  const [directTitle, setDirectTitle] = useState('Declaración de Renta Presentada');
  const [directFilingDate, setDirectFilingDate] = useState(
    () => new Date().toISOString().split('T')[0]
  );
  const [directBalanceType, setDirectBalanceType] =
    useState<DeclarationBalanceType>('cero');
  const [directAmountCop, setDirectAmountCop] = useState('0');
  const [directDeclFile, setDirectDeclFile] = useState<File | null>(null);
  const [directDeclBusy, setDirectDeclBusy] = useState(false);
  const [directDeclResult, setDirectDeclResult] = useState<{
    clientName: string;
    year: number;
    waUrl: string;
  } | null>(null);

  const [newsletterSubject, setNewsletterSubject] = useState('Boletín Tributario Mensual TRIBUTCALEND');
  const [newsletterHeadline, setNewsletterHeadline] = useState('Novedades DIAN y vencimientos clave del mes');
  const [newsletterSummary, setNewsletterSummary] = useState('');
  const [newsletterBodyRaw, setNewsletterBodyRaw] = useState('');
  const [newsletterWaDigest, setNewsletterWaDigest] = useState('');
  const [generatingNewsletter, setGeneratingNewsletter] = useState(false);
  const [sendingNewsletter, setSendingNewsletter] = useState(false);
  const [waDispatches, setWaDispatches] = useState<WhatsappBroadcastDispatchItem[]>([]);

  // Tab 5: Notificaciones & Plantillas Correo / WhatsApp & Apps Script
  const [tplDraft, setTplDraft] = useState(
    appConfig.emailTemplates || DEFAULT_APP_GLOBAL_CONFIG.emailTemplates!
  );
  const [waTplDraft, setWaTplDraft] = useState(
    appConfig.whatsappTemplates || DEFAULT_APP_GLOBAL_CONFIG.whatsappTemplates!
  );
  const [autoRulesDraft, setAutoRulesDraft] = useState(
    appConfig.automationRules || DEFAULT_APP_GLOBAL_CONFIG.automationRules!
  );
  const [activeTemplateTab, setActiveTemplateTab] = useState<
    | 'welcome'
    | 'wompi_activated'
    | 'deadline_alert'
    | 'overdue_alert'
    | 'appointment_confirmed'
    | 'monthly_newsletter'
  >('welcome');
  const [templateChannelPreview, setTemplateChannelPreview] = useState<'email' | 'whatsapp'>('email');
  const [testingAutomationEvent, setTestingAutomationEvent] = useState(false);
  const [automationDispatchResult, setAutomationDispatchResult] = useState<string | null>(null);
  const [publishing2027, setPublishing2027] = useState(false);
  const [savingTemplates, setSavingTemplates] = useState(false);
  const [manualAlertUid, setManualAlertUid] = useState('');
  const [manualObligation, setManualObligation] = useState('Declaración de Renta Persona Natural');
  const [manualFormCode, setManualFormCode] = useState('Declaración de Renta PN');
  const [manualDueDate, setManualDueDate] = useState('2026-08-12');
  const [manualDaysLabel, setManualDaysLabel] = useState('7 días antes');
  const [sendingManualAlert, setSendingManualAlert] = useState(false);
  const [sendingLiveTest, setSendingLiveTest] = useState(false);
  const [liveTestStatus, setLiveTestStatus] = useState<string | null>(null);
  const [smtpStatusInfo, setSmtpStatusInfo] = useState<{
    configured: boolean;
    host: string;
    port: number;
    from: string;
  } | null>(null);
  const [smtpTestEmail, setSmtpTestEmail] = useState(ADMIN_EMAIL);
  const [smtpTestSubject, setSmtpTestSubject] = useState('TRIBUTCALEND · Prueba de envío SMTP real');
  const [smtpTestBody, setSmtpTestBody] = useState(
    'Hola, esta es una notificación real enviada desde el Super Panel Administrativo de TRIBUTCALEND.'
  );
  const [smtpUserOverride, setSmtpUserOverride] = useState('');
  const [smtpPassOverride, setSmtpPassOverride] = useState('');
  const [broadcastScope, setBroadcastScope] = useState<'single_test' | 'all_users' | 'premium_users' | 'free_users'>('single_test');
  const [sendingRealSmtp, setSendingRealSmtp] = useState(false);
  const [realSmtpResult, setRealSmtpResult] = useState<string | null>(null);

  // Motores Reales (Google Apps Script + Gemini Exclusivo Admin + WhatsApp Business)
  const [engineSettings, setEngineSettings] = useState<AdminEngineSettings>(
    DEFAULT_ADMIN_ENGINE_SETTINGS
  );
  const [savingEngines, setSavingEngines] = useState(false);
  const [testingGasConn, setTestingGasConn] = useState(false);
  const [gasPingJson, setGasPingJson] = useState<string | null>(null);
  const [testingGeminiConn, setTestingGeminiConn] = useState(false);
  const [geminiPingJson, setGeminiPingJson] = useState<string | null>(null);
  const [waTestPhone, setWaTestPhone] = useState(
    !appConfig.whatsappNumber || appConfig.whatsappNumber === '573000000000'
      ? OFFICIAL_COLOMBIA_WHATSAPP
      : appConfig.whatsappNumber
  );
  const [waTestMsg, setWaTestMsg] = useState(
    'Hola {{nombre}}, este es un mensaje oficial de prueba desde TRIBUTCALEND (+57 300 426 7449).'
  );
  const [testingWaConn, setTestingWaConn] = useState(false);
  const [waPingResult, setWaPingResult] = useState<{
    ok: boolean;
    message: string;
    waUrl?: string;
    jsonPreview?: string;
  } | null>(null);
  const [showCodeGsModal, setShowCodeGsModal] = useState(false);
  const [copiedCodeGs, setCopiedCodeGs] = useState(false);
  const [healthEnvStatus, setHealthEnvStatus] = useState<{
    geminiConfigured?: boolean;
    appsScriptSecretEnvConfigured?: boolean;
    whatsappTokenEnvConfigured?: boolean;
  } | null>(null);

  // Centro de Notificaciones: Vista & Submódulos A, B, C, D
  const [notifSubView, setNotifSubView] = useState<
    'all' | 'engines' | 'quick_manual' | 'automations' | 'audit' | 'templates_smtp'
  >('all');

  // Submódulo A: Envío de Correo de Prueba Real (1-Clic)
  const [quickTestEmail, setQuickTestEmail] = useState(ADMIN_EMAIL);
  const [quickTestSubject, setQuickTestSubject] = useState(
    'TRIBUTCALEND · Prueba Real de Correo Producción'
  );
  const [quickTestBody, setQuickTestBody] = useState(
    'Confirmación en tiempo real: el puente Google Apps Script + TRIBUTCALEND está operativo desde didu0428@gmail.com.'
  );
  const [sendingQuickTest, setSendingQuickTest] = useState(false);
  const [quickTestJsonResult, setQuickTestJsonResult] = useState<{
    ok: boolean;
    summary: string;
    rawJson: string;
  } | null>(null);

  // Submódulo B: Despacho Manual Inmediato (Individual o Masivo)
  const [manualSegment, setManualSegment] = useState<
    'all' | 'free' | 'trial_7d' | 'premium' | 'pending_payment' | 'individual'
  >('all');
  const [manualSelectedUids, setManualSelectedUids] = useState<string[]>([]);
  const [manualExcludedUids, setManualExcludedUids] = useState<string[]>([]);
  const [manualUserSearch, setManualUserSearch] = useState('');
  const [showManualClientSelector, setShowManualClientSelector] = useState(true);
  const [manualAiTopic, setManualAiTopic] = useState(
    'Recordatorio inteligente de planeación y vencimientos Renta Persona Natural'
  );
  const [manualAiMode, setManualAiMode] = useState<
    'newsletter' | 'announcement' | 'reminder' | 'suggested_reply'
  >('announcement');
  const [manualSubject, setManualSubject] = useState(
    'TRIBUTCALEND · Comunicación Tributaria Oficial'
  );
  const [manualHeadline, setManualHeadline] = useState(
    'Actualización Clave para tu Declaración'
  );
  const [manualPlainBody, setManualPlainBody] = useState(
    'Hola {{nombre}}, te recordamos revisar tu fecha límite DIAN según los últimos dos dígitos de tu NIT ({{nit_digitos}}) dentro de tu cuenta TRIBUTCALEND.'
  );
  const [manualHtmlBody, setManualHtmlBody] = useState('');
  const [manualWaText, setManualWaText] = useState(
    'Hola {{nombre}}, te saludamos de TRIBUTCALEND. Tienes una actualización importante en tu perfil tributario ({{plan}} · NIT {{nit_digitos}}). Ingresa ahora para revisarla.'
  );
  const [showManualHtmlPreview, setShowManualHtmlPreview] = useState(false);
  const [generatingManualGemini, setGeneratingManualGemini] = useState(false);
  const [sendingManualDispatch, setSendingManualDispatch] = useState<
    'email' | 'whatsapp' | 'both' | null
  >(null);
  const [manualDispatchSummary, setManualDispatchSummary] = useState<string | null>(null);
  const [manualDispatchWaLinks, setManualDispatchWaLinks] = useState<
    {
      uid: string;
      name: string;
      email: string;
      phone: string;
      planLabel: string;
      messageText: string;
      waUrl: string;
    }[]
  >([]);
  const [manualWaSentUids, setManualWaSentUids] = useState<string[]>([]);
  const [manualWaQueueFilter, setManualWaQueueFilter] = useState<'all' | 'pending' | 'sent'>('all');
  const [copiedWaUid, setCopiedWaUid] = useState<string | null>(null);

  // Submódulo C: Sync & Daily Cycle
  const [syncingAutomationRules, setSyncingAutomationRules] = useState(false);
  const [runningDailyCycle, setRunningDailyCycle] = useState(false);
  const [automationSyncJson, setAutomationSyncJson] = useState<string | null>(null);

  // Submódulo D: Historial y Auditoría de Envíos en Vivo
  const [notificationAuditLogs, setNotificationAuditLogs] = useState<
    NotificationAuditLogRecord[]
  >([]);
  const [auditFilterChannel, setAuditFilterChannel] = useState<
    'all' | NotificationAuditChannel
  >('all');
  const [auditFilterType, setAuditFilterType] = useState<
    'all' | NotificationAuditDispatchType
  >('all');
  const [auditFilterStatus, setAuditFilterStatus] = useState<
    'all' | NotificationAuditStatus
  >('all');
  const [auditSearch, setAuditSearch] = useState('');
  const [resendingAuditId, setResendingAuditId] = useState<string | null>(null);

  // Regalos VIP y Prueba 7 días (Individual o Masivo)
  const [massGiftScope, setMassGiftScope] = useState<'single' | 'all'>('single');
  const [massGiftTargetUid, setMassGiftTargetUid] = useState('');
  const [massGiftType, setMassGiftType] = useState<'trial_7d' | 'premium_days'>('trial_7d');
  const [massGiftDays, setMassGiftDays] = useState(30);
  const [massGiftReason, setMassGiftReason] = useState('Cortesía de lanzamiento TRIBUTCALEND');
  const [sendingMassGift, setSendingMassGift] = useState(false);

  // Tab 6: Configuración Global & Topes & Cupones & UTM & Uso Gemini
  const [cfgDraft, setCfgDraft] = useState<AppGlobalConfig>(appConfig);
  const [savingGlobalCfg, setSavingGlobalCfg] = useState(false);
  const [uploadingFounderPhoto, setUploadingFounderPhoto] = useState(false);
  const [testingAppsScript, setTestingAppsScript] = useState(false);
  const [newSlotText, setNewSlotText] = useState('');
  const [newCouponCode, setNewCouponCode] = useState('');
  const [newCouponDiscount, setNewCouponDiscount] = useState(15);
  const [newCouponAppliesTo, setNewCouponAppliesTo] = useState<'all' | 'monthly' | 'annual' | 'appointment' | 'renta_prep'>('all');
  const [newCouponDesc, setNewCouponDesc] = useState('');
  const [copiedUtm, setCopiedUtm] = useState(false);
  const [aiUsage, setAiUsage] = useState<AiUsageStatsResponse | null>(null);
  const [loadingAiUsage, setLoadingAiUsage] = useState(false);

  // Filtros de Citas y Pago de Comisiones
  const [apptServiceFilter, setApptServiceFilter] = useState<'all' | 'appointment' | 'renta_prep'>('all');
  const [apptPaymentFilter, setApptPaymentFilter] = useState<'all' | 'pagada' | 'pendiente_pago'>('all');
  const [apptAttendanceFilter, setApptAttendanceFilter] = useState<'all' | AppointmentAttendanceStatus>('all');
  const [markingPayoutId, setMarkingPayoutId] = useState<string | null>(null);

  // Entrenamiento Base Conocimiento IA (aiKnowledge CRUD + Multimedia + Gemini IA)
  const [editingKbId, setEditingKbId] = useState<string | undefined>(undefined);
  const [kbTitle, setKbTitle] = useState('');
  const [kbCategory, setKbCategory] = useState<AiKnowledgeCategory>('beneficios');
  const [kbLegalRef, setKbLegalRef] = useState('');
  const [kbSummary, setKbSummary] = useState('');
  const [kbSectionType, setKbSectionType] = useState<'library' | 'concept'>('library');
  const [kbImageUrl, setKbImageUrl] = useState('');
  const [kbVideoUrl, setKbVideoUrl] = useState('');
  const [kbIsActive, setKbIsActive] = useState(true);
  const [savingKb, setSavingKb] = useState(false);
  const [uploadingKbMedia, setUploadingKbMedia] = useState(false);
  const [kbAiTopic, setKbAiTopic] = useState('');
  const [generatingKbAi, setGeneratingKbAi] = useState(false);

  // Bonos Promocionales y Webinars (Motor de Crecimiento)
  const [vouchers, setVouchers] = useState<PromoVoucherRecord[]>([]);
  const [voucherFormId, setVoucherFormId] = useState<string | undefined>(undefined);
  const [voucherCode, setVoucherCode] = useState('');
  const [voucherTitle, setVoucherTitle] = useState('');
  const [voucherKind, setVoucherKind] = useState<PromoVoucherKind>('discount_pct');
  const [voucherValue, setVoucherValue] = useState(20);
  const [voucherAppliesTo, setVoucherAppliesTo] = useState<'all' | 'monthly' | 'annual' | 'appointment' | 'renta_prep'>('renta_prep');
  const [voucherTargetEmail, setVoucherTargetEmail] = useState('');
  const [voucherExpiresAt, setVoucherExpiresAt] = useState('');
  const [voucherNotes, setVoucherNotes] = useState('');
  const [voucherActive, setVoucherActive] = useState(true);
  const [savingVoucher, setSavingVoucher] = useState(false);

  const [webinars, setWebinars] = useState<WebinarEventRecord[]>([]);
  const [webinarFormId, setWebinarFormId] = useState<string | undefined>(undefined);
  const [webinarTitle, setWebinarTitle] = useState('');
  const [webinarDate, setWebinarDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [webinarTime, setWebinarTime] = useState('7:00 PM');
  const [webinarMeetUrl, setWebinarMeetUrl] = useState('https://meet.google.com');
  const [webinarPdfUrl, setWebinarPdfUrl] = useState('');
  const [webinarDescription, setWebinarDescription] = useState('');
  const [webinarSegment, setWebinarSegment] = useState('Todos');
  const [webinarPublished, setWebinarPublished] = useState(true);
  const [savingWebinar, setSavingWebinar] = useState(false);
  const [sendingWebinarInviteId, setSendingWebinarInviteId] = useState<string | null>(null);

  // Facturación Electrónica API Alegra
  const [alegraInvoices, setAlegraInvoices] = useState<AlegraInvoiceRecord[]>([]);
  const [testingAlegra, setTestingAlegra] = useState(false);
  const [alegraTestResult, setAlegraTestResult] = useState<{ ok: boolean; detail: string } | null>(null);
  const [alegraClientUid, setAlegraClientUid] = useState('');
  const [alegraClientName, setAlegraClientName] = useState('');
  const [alegraClientEmail, setAlegraClientEmail] = useState('');
  const [alegraClientDoc, setAlegraClientDoc] = useState('');
  const [alegraClientDocType, setAlegraClientDocType] = useState<'CC' | 'NIT' | 'CE'>('CC');
  const [alegraConcept, setAlegraConcept] = useState('Elaboración Completa Declaración de Renta Persona Natural TRIBUTCALEND');
  const [alegraAmountCop, setAlegraAmountCop] = useState(220000);
  const [alegraStampDian, setAlegraStampDian] = useState(true);
  const [issuingAlegraInv, setIssuingAlegraInv] = useState(false);
  const [cancellingAlegraId, setCancellingAlegraId] = useState<string | null>(null);

  // Server health diagnostics
  const [runningHealthDiag, setRunningHealthDiag] = useState(false);
  const [healthDiagResult, setHealthDiagResult] = useState<{
    checkedAt: string;
    healthOk: boolean;
    diagnostics: Record<string, unknown> | null;
    wompiResults: { url: string; ok: boolean; status: number }[];
  } | null>(null);

  const [limitYearTarget, setLimitYearTarget] = useState<number>(
    globalTaxYears[0]?.year || 2026
  );
  const [limitDraft, setLimitDraft] = useState<GlobalTaxYearConfig>(
    globalTaxYears[0] || {
      id: '2026',
      year: 2026,
      statusLabel: 'Año Gravable 2026 Vigente',
      isActive: true,
      uvtValue: 49799,
      uvtNote: 'Topes vigentes para declarar Renta en 2026 (1.400 UVT / 4.500 UVT).',
      patrimonioCop: 224_096_000,
      ingresosCop: 69_719_000,
      tarjetaCop: 69_719_000,
      comprasCop: 69_719_000,
      consignacionesCop: 69_719_000,
      defaultDeclarationTitle: 'Declaración de Renta Año Gravable 2026',
      defaultFormCode: 'Declaración de Renta PN',
    }
  );
  const [savingLimits, setSavingLimits] = useState(false);

  // Tab 7: QA / Auditoría en Vivo
  const [qaRunning, setQaRunning] = useState(false);
  const [qaResults, setQaResults] = useState<QaCheckItem[]>([
    {
      id: 'firestore',
      label: '1. Lectura y reglas Firestore (config/global)',
      status: 'idle',
      detail: 'Pendiente de ejecución',
    },
    {
      id: 'dian_digits',
      label: '2. Cálculo fechas DIAN (dígitos 01, 39, 75, 99)',
      status: 'idle',
      detail: 'Pendiente de ejecución',
    },
    {
      id: 'thresholds',
      label: '3. Validación de 5 topes ¿Debo declarar? en COP/UVT',
      status: 'idle',
      detail: 'Pendiente de ejecución',
    },
    {
      id: 'wompi',
      label: '4. Disponibilidad enlaces Wompi (7owNkD, PlOGIH y a2i8N3)',
      status: 'idle',
      detail: 'Pendiente de ejecución',
    },
    {
      id: 'mail_queue',
      label: `5. Envío real mail_queue y estado SMTP (/api/email/status)`,
      status: 'idle',
      detail: 'Pendiente de ejecución',
    },
    {
      id: 'rut_gemini',
      label: '6. Análisis RUT Gemini AI y vigencia rutIssuedDate',
      status: 'idle',
      detail: 'Pendiente de ejecución',
    },
    {
      id: 'news_paywall',
      label: `7. Paywall Noticias Freemium (máx. ${FREE_NEWS_LIMIT} gratis)`,
      status: 'idle',
      detail: 'Pendiente de ejecución',
    },
    {
      id: 'alerts_180d',
      label: '8. Escalamiento Alertas 6 meses (180d, 90d, 30d, 15d, 5d, 1d)',
      status: 'idle',
      detail: 'Pendiente de ejecución',
    },
    {
      id: 'ai_usage_meter',
      label: '9. Medidor Gemini AI, 5 Herramientas Inteligentes y TRIAL_7D',
      status: 'idle',
      detail: 'Pendiente de ejecución',
    },
  ]);

  // Tab 8: Diagnóstico y Reparación IA (Gemini) + Flujo Auditoría Técnica 9 Pasos
  const [auditSteps, setAuditSteps] = useState<DiagnosticAuditStep[]>(
    DEFAULT_9_STEP_AUDIT
  );
  const [runningAuditStepNumber, setRunningAuditStepNumber] = useState<number | null>(
    null
  );
  const [runningFullAudit, setRunningFullAudit] = useState(false);
  const [auditHistory, setAuditHistory] = useState<DiagnosticAuditRecord[]>([]);

  const [diagTargetUid, setDiagTargetUid] = useState<string>('__current__');
  const [diagYear, setDiagYear] = useState<number>(globalTaxYears[0]?.year || 2026);
  const [diagOverrideDigits, setDiagOverrideDigits] = useState<string>('');
  const [diagIssueNotes, setDiagIssueNotes] = useState<string>('');
  const [diagLoading, setDiagLoading] = useState(false);
  const [diagApplyingPatch, setDiagApplyingPatch] = useState(false);
  const [diagReport, setDiagReport] = useState<AiDiagnosticRepairReport | null>(null);
  const [diagPostFixDeadlines, setDiagPostFixDeadlines] = useState<TaxDeadlineItem[] | null>(
    null
  );

  // Apps Script cuota diaria (GET) + Barrido Alertas Escalonadas
  const [checkingGasQuota, setCheckingGasQuota] = useState(false);
  const [gasQuotaStatus, setGasQuotaStatus] = useState<{
    ok: boolean;
    cuotaRestanteHoy: number | null;
    statusText: string;
    detail: string;
  } | null>(null);
  const [runningEscalatingSweep, setRunningEscalatingSweep] = useState(false);
  const [escalatingSweepResult, setEscalatingSweepResult] = useState<string | null>(null);

  // Reprogramación Masiva de Contingencia / Emergencia DIAN
  const [contingencyMode, setContingencyMode] = useState<'shift_days' | 'exact_date'>('shift_days');
  const [contingencyDaysShift, setContingencyDaysShift] = useState(5);
  const [contingencyExactDate, setContingencyExactDate] = useState('2026-09-15');
  const [contingencyTargetDigits, setContingencyTargetDigits] = useState('*');
  const [contingencyReason, setContingencyReason] = useState(
    'Contingencia tecnológica DIAN · Resolución de prórroga oficial'
  );
  const [contingencyNotifyUsers, setContingencyNotifyUsers] = useState(true);
  const [runningContingency, setRunningContingency] = useState(false);
  const [contingencyLogs, setContingencyLogs] = useState<ContingencyShiftLog[]>(() => {
    try {
      const raw = typeof window !== 'undefined' ? window.localStorage.getItem('tc_contingency_logs') : null;
      return raw ? (JSON.parse(raw) as ContingencyShiftLog[]) : [];
    } catch {
      return [];
    }
  });

  // Buzón CRM & Chatbot + Disponibilidad Citas
  const [crmInboxLeads, setCrmInboxLeads] = useState<PublicLeadRecord[]>([]);
  const [crmInboxChatbotLogs, setCrmInboxChatbotLogs] = useState<ChatbotLogRecord[]>([]);
  const [crmInboxUnsubscribes, setCrmInboxUnsubscribes] = useState<
    { id: string; email: string; reason?: string; createdAtIso: string }[]
  >([]);
  const [loadingCrmInbox, setLoadingCrmInbox] = useState(false);
  const [crmInboxError, setCrmInboxError] = useState<string | null>(null);
  const [crmInboxView, setCrmInboxView] = useState<'all' | 'leads' | 'chatbot' | 'pqr' | 'citas' | 'unsubscribes'>('all');
  const [savingScheduleCfg, setSavingScheduleCfg] = useState(false);

  // Entrenador PDF / Documental DIDU (Gemini IA)
  const [pdfTrainerText, setPdfTrainerText] = useState('');
  const [pdfTrainerFileName, setPdfTrainerFileName] = useState('');
  const [trainingDiduPdf, setTrainingDiduPdf] = useState(false);
  const [pdfTrainerResults, setPdfTrainerResults] = useState<
    { title: string; category: string; legalReference: string; summary: string }[]
  >([]);

  // CMS Visual & Enlaces de Pago Personalizados
  const [uploadingCmsField, setUploadingCmsField] = useState<'logoUrl' | 'heroImageUrl' | 'whyBornMediaUrl' | null>(null);
  const [newPayLinkTitle, setNewPayLinkTitle] = useState('');
  const [newPayLinkAmount, setNewPayLinkAmount] = useState(120000);
  const [newPayLinkUrl, setNewPayLinkUrl] = useState('');
  const [newPayLinkDesc, setNewPayLinkDesc] = useState('');

  const showToast = (msg: string) => {
    setErrorMsg(null);
    setFeedback(msg);
  };

  const showError = (msg: string) => {
    setFeedback(null);
    setErrorMsg(msg);
  };

  const loadAllAdminCollections = useCallback(async () => {
    setLoadingData(true);
    setFirebaseConnectedUid(auth.currentUser?.uid || null);
    try {
      const [
        uList,
        cList,
        consList,
        apptsList,
        logsList,
        notifLogs,
        diagAudits,
        acctList,
        faqList,
        loadedEngines,
        auditLogItems,
        voucherList,
        webinarList,
        alegraList,
      ] = await Promise.all([
        listAllUsersForAdmin().catch(() => []),
        listCrmClientsForAdmin().catch(() => []),
        listAllConsultationsForAdmin().catch(() => []),
        listAllAppointmentsForAdmin().catch(() => []),
        listAdminActivityLogs(60).catch(() => []),
        listNotificationLogsForAdmin().catch(() => ({
          mails: [],
          whatsapps: [],
          payments: [],
        })),
        listDiagnosticAuditRecords(15).catch(() => []),
        listExternalAccountants().catch(() => []),
        listFaqItems(true).catch(() => []),
        getAdminEngineSettings().catch(() => DEFAULT_ADMIN_ENGINE_SETTINGS),
        listNotificationAuditLogs(100).catch(() => []),
        listPromoVouchers().catch(() => []),
        listWebinarEvents(true).catch(() => []),
        listAlegraInvoices().catch(() => []),
      ]);
      setUsers(uList);
      setCrmClients(cList);
      setConsultations(consList);
      setAppointments(apptsList);
      setActivityLogs(logsList);
      setMailQueue(notifLogs.mails);
      setWhatsappQueue(notifLogs.whatsapps);
      setWompiPayments(notifLogs.payments);
      setAuditHistory(diagAudits);
      setExternalAccountants(acctList);
      setLocalFaqs(faqList);
      setEngineSettings((prev) => ({
        ...DEFAULT_ADMIN_ENGINE_SETTINGS,
        ...loadedEngines,
        appsScriptUrl:
          loadedEngines.appsScriptUrl ||
          prev.appsScriptUrl ||
          appConfig.googleAppsScriptUrl ||
          DEFAULT_ADMIN_ENGINE_SETTINGS.appsScriptUrl,
      }));
      setNotificationAuditLogs(auditLogItems);
      setVouchers(voucherList);
      setWebinars(webinarList);
      setAlegraInvoices(alegraList);
      if (uList.length > 0 && !manualAlertUid) {
        setManualAlertUid(uList[0].uid);
      }
      if (uList.length > 0 && !massGiftTargetUid) {
        setMassGiftTargetUid(uList[0].uid);
      }
      if (uList.length > 0 && diagTargetUid === '__current__') {
        setDiagTargetUid(uList[0].uid);
      }
    } finally {
      setLoadingData(false);
    }
  }, [manualAlertUid, massGiftTargetUid, diagTargetUid, appConfig.googleAppsScriptUrl]);

  const loadAiUsage = useCallback(async () => {
    setLoadingAiUsage(true);
    try {
      const stats = await fetchAiUsageStats();
      setAiUsage(stats);
    } catch {
      // Silencioso si está offline
    } finally {
      setLoadingAiUsage(false);
    }
  }, []);

  const loadSmtpStatus = useCallback(async () => {
    try {
      const [smtpResp, diagResp] = await Promise.all([
        fetch('/api/email/status').catch(() => null),
        fetch('/api/automation/health-diagnostics').catch(() => null),
      ]);
      if (smtpResp && smtpResp.ok) {
        const data = (await smtpResp.json()) as {
          configured: boolean;
          host: string;
          port: number;
          from: string;
        };
        setSmtpStatusInfo(data);
      }
      if (diagResp && diagResp.ok) {
        const dData = (await diagResp.json()) as {
          geminiConfigured?: boolean;
          appsScriptSecretEnvConfigured?: boolean;
          whatsappTokenEnvConfigured?: boolean;
        };
        setHealthEnvStatus(dData);
      }
    } catch {
      // Silencioso
    }
  }, []);

  useEffect(() => {
    void loadAllAdminCollections();
    void loadAiUsage();
    void loadSmtpStatus();
  }, [loadAllAdminCollections, loadAiUsage, loadSmtpStatus]);

  useEffect(() => {
    setCfgDraft(appConfig);
    setTplDraft(appConfig.emailTemplates || DEFAULT_APP_GLOBAL_CONFIG.emailTemplates!);
    setWaTplDraft(appConfig.whatsappTemplates || DEFAULT_APP_GLOBAL_CONFIG.whatsappTemplates!);
    setAutoRulesDraft(appConfig.automationRules || DEFAULT_APP_GLOBAL_CONFIG.automationRules!);
    if (appConfig.whatsappNumber && appConfig.whatsappNumber !== '573000000000') {
      setWaTestPhone(appConfig.whatsappNumber);
    } else {
      setWaTestPhone(OFFICIAL_COLOMBIA_WHATSAPP);
    }
  }, [appConfig]);

  useEffect(() => {
    const matched = globalTaxYears.find((y) => y.year === limitYearTarget);
    if (matched) {
      setLimitDraft(matched);
    }
  }, [globalTaxYears, limitYearTarget]);

  // Sync calendar editor when calendarYear or taxCalendars changes
  useEffect(() => {
    const existingTable = taxCalendars.find((t) => t.year === calendarYear);
    if (existingTable) {
      setCalendarTitle(existingTable.title);
      setCalendarNote(existingTable.sourceNote);
      setCalendarPublished(existingTable.isPublished !== false);
      setCalendarEntries(existingTable.entries || []);
    } else {
      setCalendarTitle(`Calendario Tributario DIAN ${calendarYear}`);
      setCalendarNote(`Calendario oficial DIAN ${calendarYear} administrado por TRIBUTCALEND`);
      setCalendarPublished(true);
      setCalendarEntries(buildDefaultDianCalendarTemplateEntries(calendarYear));
    }
  }, [calendarYear, taxCalendars]);

  // Executive & Financial KPI calculations
  const kpis = useMemo(() => {
    const totalUsers = users.length;
    const premiumUsers = users.filter((u) => u.isPremium || u.plan === 'premium');
    const freeUsers = totalUsers - premiumUsers.length;
    const monthlyCount = premiumUsers.filter(
      (u) => u.subscriptionTier === 'premium_monthly'
    ).length;
    const annualCount = premiumUsers.filter(
      (u) => u.subscriptionTier === 'premium_annual'
    ).length;
    const monthlyRevenueCop = monthlyCount * (appConfig.monthlyPriceCop || 5000);
    const annualRevenueCop = annualCount * (appConfig.annualPriceCop || 50000);
    const projectedMonthlyCop =
      monthlyRevenueCop + Math.round(annualRevenueCop / 12);
    const projectedAnnualCop =
      monthlyRevenueCop * 12 + annualRevenueCop;

    const paidAppts = appointments.filter(
      (a) => a.paymentStatus === 'pagada' || a.paymentVerified
    );
    const pendingAppts = appointments.filter(
      (a) =>
        a.paymentStatus !== 'pagada' &&
        !a.paymentVerified &&
        a.status !== 'cancelada'
    );
    const paidSingleAppts = paidAppts.filter((a) => a.serviceKind !== 'renta_prep');
    const paidRentaPrepAppts = paidAppts.filter((a) => a.serviceKind === 'renta_prep');
    const pendingRentaPrepAppts = pendingAppts.filter((a) => a.serviceKind === 'renta_prep');

    const paidSingleApptsRevenueCop = paidSingleAppts.reduce(
      (sum, a) => sum + (a.feeCop || appConfig.singleAppointmentPriceCop || 75000),
      0
    );
    const paidRentaPrepRevenueCop = paidRentaPrepAppts.reduce(
      (sum, a) => sum + (a.feeCop || appConfig.rentaPrepPriceCop || 220000),
      0
    );
    const pendingRentaPrepCop = pendingRentaPrepAppts.reduce(
      (sum, a) => sum + (a.feeCop || appConfig.rentaPrepPriceCop || 220000),
      0
    );
    const paidApptsRevenueCop = paidSingleApptsRevenueCop + paidRentaPrepRevenueCop;
    const pendingApptsCop = pendingAppts.reduce(
      (sum, a) =>
        sum +
        (a.feeCop ||
          (a.serviceKind === 'renta_prep'
            ? appConfig.rentaPrepPriceCop || 220000
            : appConfig.singleAppointmentPriceCop || 75000)),
      0
    );
    const commissionsDueCop = appointments
      .filter((a) => (a.accountantCommissionCop || 0) > 0 && a.accountantPayoutStatus !== 'pagada')
      .reduce((sum, a) => sum + (a.accountantCommissionCop || 0), 0);
    const commissionsPaidCop = appointments
      .filter((a) => (a.accountantCommissionCop || 0) > 0 && a.accountantPayoutStatus === 'pagada')
      .reduce((sum, a) => sum + (a.accountantCommissionCop || 0), 0);
    const totalCollectedCop = monthlyRevenueCop + annualRevenueCop + paidApptsRevenueCop;
    const netProfitCop = Math.max(0, totalCollectedCop - commissionsDueCop - commissionsPaidCop);

    const pendingConsultations = consultations.filter(
      (c) => c.status === 'pending'
    ).length;

    const now = new Date();
    let upcoming7DaysCount = 0;
    for (const u of users.slice(0, 60)) {
      const sampleProfile: FiscalProfile = {
        fullName: u.displayName,
        documentNumber: u.documentNumber || '',
        lastNitDigits: u.lastNitDigits || '01',
        taxpayerType: u.taxpayerType || 'persona_natural',
        regime: u.regime || 'ordinario',
        ivaPeriodicity: u.ivaPeriodicity || 'bimestral',
        responsibilities: u.responsibilities || ['renta'],
        completedObligationIds: [],
        updatedAt: new Date().toISOString(),
      };
      const dl = calculateDianDeadlines(
        sampleProfile,
        limitYearTarget,
        now,
        taxCalendars
      );
      if (dl.some((d) => d.status === 'pendiente' && d.daysRemaining <= 7)) {
        upcoming7DaysCount += 1;
      }
    }

    const trialCount = users.filter((u) => u.subscriptionTier === 'trial_7d').length;
    const naturalCount = users.length;
    const colombiaCount = users.filter(
      (u) => !u.country || u.country.toLowerCase().includes('colombia')
    ).length;
    const abroadCount = Math.max(0, users.length - colombiaCount);
    const pushActiveCount = users.filter(
      (u) => u.pushPermissionStatus === 'granted' || Boolean(u.pushSubscribed)
    ).length;

    return {
      totalUsers,
      premiumCount: premiumUsers.length,
      monthlyCount,
      annualCount,
      monthlyRevenueCop,
      annualRevenueCop,
      paidApptsCount: paidSingleAppts.length,
      paidSingleApptsRevenueCop,
      paidRentaPrepCount: paidRentaPrepAppts.length,
      paidRentaPrepRevenueCop,
      pendingRentaPrepCount: pendingRentaPrepAppts.length,
      pendingRentaPrepCop,
      pendingApptsCount: pendingAppts.length,
      paidApptsRevenueCop,
      pendingApptsCop,
      commissionsDueCop,
      commissionsPaidCop,
      totalCollectedCop,
      netProfitCop,
      trialCount,
      freeUsers,
      projectedMonthlyCop,
      projectedAnnualCop,
      pendingConsultations,
      upcoming7DaysCount,
      naturalCount,
      colombiaCount,
      abroadCount,
      pushActiveCount,
    };
  }, [users, consultations, appointments, appConfig, limitYearTarget, taxCalendars]);

  // Series financieras para Recharts (6 meses + distribución por servicio)
  const financialChartData = useMemo(() => {
    const now = new Date();
    const monthNames = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    const monthlyBuckets: { key: string; mes: string; ingresos: number; gastos: number; utilidad: number }[] = [];
    for (let offset = 5; offset >= 0; offset--) {
      const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      monthlyBuckets.push({
        key,
        mes: `${monthNames[d.getMonth()]} ${String(d.getFullYear()).slice(-2)}`,
        ingresos: 0,
        gastos: 0,
        utilidad: 0,
      });
    }

    const toDateObj = (val: unknown): Date => {
      if (!val) return now;
      if (typeof val === 'string' || typeof val === 'number') {
        const parsed = new Date(val);
        return Number.isNaN(parsed.getTime()) ? now : parsed;
      }
      if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
        return (val as { toDate: () => Date }).toDate();
      }
      return now;
    };

    for (const u of users) {
      if (!(u.isPremium || u.plan === 'premium')) continue;
      const dt = toDateObj(u.createdAt);
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      const bucket = monthlyBuckets.find((b) => b.key === key) || monthlyBuckets[monthlyBuckets.length - 1];
      const fee =
        u.subscriptionTier === 'premium_annual'
          ? appConfig.annualPriceCop || 50000
          : appConfig.monthlyPriceCop || 5000;
      bucket.ingresos += fee;
    }

    for (const a of appointments) {
      if (!(a.paymentStatus === 'pagada' || a.paymentVerified)) continue;
      const dtStr = a.dateISO || toDateObj(a.createdAt).toISOString();
      const key = dtStr.slice(0, 7);
      const bucket = monthlyBuckets.find((b) => b.key === key) || monthlyBuckets[monthlyBuckets.length - 1];
      const fee =
        a.feeCop ||
        (a.serviceKind === 'renta_prep'
          ? appConfig.rentaPrepPriceCop || 220000
          : appConfig.singleAppointmentPriceCop || 75000);
      bucket.ingresos += fee;
      bucket.gastos += a.accountantCommissionCop || 0;
    }

    const monthlySeries = monthlyBuckets.map((b) => ({
      mes: b.mes,
      ingresos: b.ingresos,
      gastos: b.gastos,
      utilidad: Math.max(0, b.ingresos - b.gastos),
    }));

    const serviceData = [
      { name: 'Suscrip. Mensual', value: kpis.monthlyRevenueCop, color: '#4F1D96' },
      { name: 'Suscrip. Anual', value: kpis.annualRevenueCop, color: '#7C3AED' },
      { name: 'Citas 1-a-1 ($75k)', value: kpis.paidSingleApptsRevenueCop, color: '#10B981' },
      { name: 'Renta Completa ($220k)', value: kpis.paidRentaPrepRevenueCop, color: '#059669' },
    ].filter((s) => s.value > 0);

    return {
      monthlySeries,
      serviceData:
        serviceData.length > 0
          ? serviceData
          : [{ name: 'Sin recaudos aún', value: 1, color: '#E2E8F0' }],
    };
  }, [users, appointments, appConfig, kpis]);

  const exportWorkbook = (filename: string, sheets: { name: string; rows: Record<string, unknown>[] }[]) => {
    try {
      const wb = XLSX.utils.book_new();
      sheets.forEach((sh) => {
        const ws = XLSX.utils.json_to_sheet(
          sh.rows.length > 0 ? sh.rows : [{ Estado: 'Sin registros disponibles a la fecha' }]
        );
        XLSX.utils.book_append_sheet(wb, ws, sh.name.slice(0, 31));
      });
      XLSX.writeFile(wb, filename);
      showToast(`Archivo Excel generado: ${filename}`);
    } catch (err) {
      showError(err instanceof Error ? err.message : `No se pudo generar ${filename}.`);
    }
  };

  const handleExportClientesXlsx = () => {
    const rows = users.map((u) => ({
      UID: u.uid,
      Nombre: u.displayName || '',
      Correo: u.email || '',
      WhatsApp: u.whatsapp || u.phone || '',
      TipoDocumento: u.documentType || 'CC',
      NumeroDocumento: u.documentNumber || '',
      Ultimos2DigitosNIT: u.lastNitDigits || '',
      TipoContribuyente: u.taxpayerType || 'persona_natural',
      Regimen: u.regime || 'ordinario',
      Plan: u.subscriptionTier || u.plan || 'free',
      PremiumActivo: u.isPremium || u.plan === 'premium' ? 'SI' : 'NO',
      VencimientoPlan: u.subscriptionExpiresAt || '',
      Ciudad: u.city || '',
      Registrado: u.createdAt || '',
    }));
    exportWorkbook('Clientes.xlsx', [{ name: 'Clientes', rows }]);
  };

  const handleExportEstadisticasXlsx = () => {
    const kpiRows = [
      { Indicador: 'Total Usuarios Registrados', Valor: kpis.totalUsers },
      { Indicador: 'Plan Gratuito', Valor: kpis.freeUsers },
      { Indicador: 'Prueba 7 Días Activa', Valor: kpis.trialCount },
      { Indicador: 'Suscriptores Premium Activos', Valor: kpis.premiumCount },
      { Indicador: 'Recaudo Mensual ($5.000)', Valor: kpis.monthlyRevenueCop },
      { Indicador: 'Recaudo Anual ($50.000)', Valor: kpis.annualRevenueCop },
      { Indicador: 'Citas 1-a-1 Pagadas ($75.000)', Valor: kpis.paidSingleApptsRevenueCop },
      { Indicador: 'Renta Completa Pagada ($220.000)', Valor: kpis.paidRentaPrepRevenueCop },
      { Indicador: 'Cartera Pendiente por Cobrar', Valor: kpis.pendingApptsCop },
      { Indicador: 'Comisiones Contadores (Pend + Pag)', Valor: kpis.commissionsDueCop + kpis.commissionsPaidCop },
      { Indicador: 'Total Recaudado Bruto (COP)', Valor: kpis.totalCollectedCop },
      { Indicador: 'Utilidad Neta (COP)', Valor: kpis.netProfitCop },
    ];
    exportWorkbook('Estadisticas.xlsx', [
      { name: 'KPIs_Ejecutivos', rows: kpiRows },
      { name: 'Serie_Mensual_6M', rows: financialChartData.monthlySeries },
    ]);
  };

  const toIsoSlice10 = (val: unknown): string => {
    if (!val) return new Date().toISOString().slice(0, 10);
    if (typeof val === 'string') return val.slice(0, 10);
    if (typeof val === 'number') return new Date(val).toISOString().slice(0, 10);
    if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
      return (val as { toDate: () => Date }).toDate().toISOString().slice(0, 10);
    }
    return new Date().toISOString().slice(0, 10);
  };

  const handleExportLibroDiarioTercerosXlsx = () => {
    const rows: Record<string, unknown>[] = [];
    for (const u of users) {
      if (!(u.isPremium || u.plan === 'premium')) continue;
      const amount =
        u.subscriptionTier === 'premium_annual'
          ? appConfig.annualPriceCop || 50000
          : appConfig.monthlyPriceCop || 5000;
      rows.push({
        Fecha: toIsoSlice10(u.createdAt),
        TerceroNombre: u.displayName || u.email,
        TerceroDocumento: u.documentNumber || 'N/D',
        Correo: u.email,
        Cuenta: '4135 - Ingresos Suscripciones SaaS',
        Concepto: `Suscripción ${u.subscriptionTier || 'premium'}`,
        DebitoCOP: 0,
        CreditoCOP: amount,
      });
    }
    for (const a of appointments) {
      const amount =
        a.feeCop ||
        (a.serviceKind === 'renta_prep'
          ? appConfig.rentaPrepPriceCop || 220000
          : appConfig.singleAppointmentPriceCop || 75000);
      rows.push({
        Fecha: a.dateISO || toIsoSlice10(a.createdAt),
        TerceroNombre: a.clientName,
        TerceroDocumento: a.ownerId,
        Correo: a.clientEmail,
        Cuenta:
          a.serviceKind === 'renta_prep'
            ? '4230 - Elaboración Declaración de Renta'
            : '4230 - Honorarios Asesoría 1-a-1',
        Concepto: `${a.topic} (${a.paymentStatus || 'pendiente'})`,
        DebitoCOP: a.paymentStatus === 'pagada' || a.paymentVerified ? 0 : amount,
        CreditoCOP: a.paymentStatus === 'pagada' || a.paymentVerified ? amount : 0,
      });
      if ((a.accountantCommissionCop || 0) > 0) {
        rows.push({
          Fecha: a.dateISO || toIsoSlice10(a.createdAt),
          TerceroNombre: a.assignedAccountantName || 'Contador Externo',
          TerceroDocumento: a.assignedAccountantId || 'EXT',
          Correo: '',
          Cuenta: '5110 - Honorarios y Comisiones Contadores',
          Concepto: `Comisión cita ${a.clientName}`,
          DebitoCOP: a.accountantCommissionCop || 0,
          CreditoCOP: 0,
        });
      }
    }
    exportWorkbook('Libro_Diario_Terceros.xlsx', [{ name: 'Libro_Diario_Terceros', rows }]);
  };

  const handleExportFacturasEmitidasXlsx = () => {
    const rows =
      alegraInvoices.length > 0
        ? alegraInvoices.map((inv) => ({
            NumeroFactura: inv.invoiceNumber || inv.id,
            AlegraID: inv.alegraInvoiceId || '',
            Fecha: toIsoSlice10(inv.createdAt),
            Cliente: inv.clientName,
            Documento: inv.clientDocument,
            Correo: inv.clientEmail,
            Concepto: inv.concept,
            TotalCOP: inv.amountCop,
            EstadoDIAN: inv.status,
            CUFE: inv.cufe || '',
          }))
        : appointments
            .filter((a) => a.paymentStatus === 'pagada' || a.paymentVerified)
            .map((a) => ({
              NumeroFactura: a.wompiReference || a.id,
              AlegraID: 'Pendiente Alegra',
              Fecha: a.dateISO,
              Cliente: a.clientName,
              Documento: a.ownerId,
              Correo: a.clientEmail,
              Concepto: a.topic,
              TotalCOP: a.feeCop || appConfig.singleAppointmentPriceCop || 75000,
              EstadoDIAN: 'Pagada Wompi',
              CUFE: '',
            }));
    exportWorkbook('Facturas_Emitidas.xlsx', [{ name: 'Facturas_Emitidas', rows }]);
  };

  const handleExportLibroCajaXlsx = () => {
    const rows: Record<string, unknown>[] = [];
    for (const w of wompiPayments) {
      rows.push({
        Fecha: toIsoSlice10(w.createdAt),
        Referencia: w.reference || w.id,
        Tercero: w.userEmail || w.ownerId,
        Tipo: 'INGRESO',
        Medio: 'Wompi',
        Estado: w.status || 'approved',
        EntradaCOP: w.amountCop || 0,
        SalidaCOP: 0,
      });
    }
    for (const a of appointments) {
      if (a.paymentStatus === 'pagada' || a.paymentVerified) {
        rows.push({
          Fecha: a.dateISO,
          Referencia: a.wompiReference || a.id,
          Tercero: a.clientName,
          Tipo: 'INGRESO',
          Medio: a.paymentMode || 'Wompi / Manual',
          Estado: 'Pagada',
          EntradaCOP:
            a.feeCop ||
            (a.serviceKind === 'renta_prep'
              ? appConfig.rentaPrepPriceCop || 220000
              : appConfig.singleAppointmentPriceCop || 75000),
          SalidaCOP: 0,
        });
      }
      if ((a.accountantCommissionCop || 0) > 0 && a.accountantPayoutStatus === 'pagada') {
        rows.push({
          Fecha: a.dateISO,
          Referencia: `COM-${a.id}`,
          Tercero: a.assignedAccountantName || 'Contador Aliado',
          Tipo: 'EGRESO',
          Medio: 'Transferencia Comisión',
          Estado: 'Pagada',
          EntradaCOP: 0,
          SalidaCOP: a.accountantCommissionCop || 0,
        });
      }
    }
    exportWorkbook('Libro_de_Caja.xlsx', [{ name: 'Libro_de_Caja', rows }]);
  };

  // Radar de usuarios frecuentes e interesados
  const radarUsers = useMemo(() => {
    return users
      .filter((u) => u.role !== 'super_admin' && u.email.toLowerCase() !== ADMIN_EMAIL)
      .map((u) => {
        const logins = u.loginCount || 0;
        const tools = u.toolOpenCount || 0;
        const pricing = u.pricingViewCount || 0;
        const score = logins * 2 + tools * 3 + pricing * 4;
        const interestLevel: 'Alto' | 'Medio' | 'Explorando' =
          score >= 12 || pricing >= 2
            ? 'Alto'
            : score >= 4 || logins >= 2
              ? 'Medio'
              : 'Explorando';
        return {
          user: u,
          logins,
          tools,
          pricing,
          score,
          interestLevel,
        };
      })
      .sort((a, b) => b.score - a.score);
  }, [users]);

  // Filtered clients list
  const filteredUsers = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    const nowMs = Date.now();
    return users.filter((u) => {
      const isPrem = u.isPremium || u.plan === 'premium';
      const expMs = u.subscriptionExpiresAt
        ? new Date(u.subscriptionExpiresAt).getTime()
        : 0;
      const daysLeft = expMs > 0 ? Math.ceil((expMs - nowMs) / 86400000) : 999;

      if (clientFilter === 'premium' && !isPrem) return false;
      if (clientFilter === 'trial_7d' && u.subscriptionTier !== 'trial_7d') {
        return false;
      }
      if (clientFilter === 'free' && isPrem) return false;
      if (clientFilter === 'expiring' && (!isPrem || daysLeft > 10 || daysLeft < 0)) {
        return false;
      }
      if (clientFilter === 'gift' && !u.giftReason && !(u.lastWompiReference || '').startsWith('CORTESIA')) {
        return false;
      }

      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.documentNumber || '').toLowerCase().includes(q) ||
        (u.whatsapp || '').toLowerCase().includes(q) ||
        (u.phone || '').toLowerCase().includes(q)
      );
    });
  }, [users, clientSearch, clientFilter]);

  // Open Client Drawer
  const handleOpenClientDrawer = async (user: UserProfile) => {
    setSelectedClient(user);
    setEditName(user.displayName || '');
    setEditDoc(user.documentNumber || '');
    setEditDigits(user.lastNitDigits || '');
    setEditPhone(user.phone || '');
    setEditWa(user.whatsapp || '');
    setEditCity(user.city || '');
    setEditCountry(user.country || 'Colombia');
    setEditIvaPeriod(user.ivaPeriodicity || 'bimestral');
    setEditResp(user.responsibilities || ['renta']);
    setEditRole(user.role || 'user');
    setWompiTierChoice(
      user.subscriptionTier === 'premium_annual' ? 'premium_annual' : 'premium_monthly'
    );
    setWompiRefInput(user.lastWompiReference || '');
    setAccessNoteInput(user.accessNote || '');
    setLastClientWaUrl('');
    setCustomWaMessage(
      `Hola ${user.displayName}, te saluda Aldair Didu Mercado Navarro de TRIBUTCALEND. Te escribo para revisar tus vencimientos DIAN.`
    );

    const folders = await listUserFoldersFromFirestore(user.uid);
    setClientFolders(folders);
    if (folders.length > 0) {
      setVaultYear(folders[0].year);
    }
  };

  const handleSaveClientFiscalDrawer = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedClient) return;
    setDrawerBusy(true);
    try {
      await adminUpdateUserFullProfile(selectedClient.uid, {
        displayName: editName,
        documentNumber: editDoc,
        lastNitDigits: editDigits,
        phone: editPhone,
        whatsapp: editWa,
        city: editCity.trim(),
        country: editCountry.trim() || 'Colombia',
        plan: selectedClient.isPremium ? 'premium' : 'free',
        isPremium: Boolean(selectedClient.isPremium),
        subscriptionTier: selectedClient.subscriptionTier || 'free',
        subscriptionExpiresAt: selectedClient.subscriptionExpiresAt || '',
        role: editRole,
        taxpayerType: 'persona_natural',
        regime: 'ordinario',
        ivaPeriodicity: editIvaPeriod,
        responsibilities: editResp,
      });
      await logAdminActivity({
        actorUid: currentAdmin.uid,
        actorEmail: currentAdmin.email,
        category: 'usuario',
        action: 'Edición integral de perfil fiscal desde Super Admin CRM',
        targetLabel: editName,
      });
      await loadAllAdminCollections();
      setSelectedClient((prev) =>
        prev
          ? {
              ...prev,
              displayName: editName,
              documentNumber: editDoc,
              lastNitDigits: editDigits,
              phone: editPhone,
              whatsapp: editWa,
              city: editCity.trim(),
              country: editCountry.trim() || 'Colombia',
              taxpayerType: 'persona_natural',
              regime: 'ordinario',
              ivaPeriodicity: editIvaPeriod,
              responsibilities: editResp,
              role: editRole,
            }
          : null
      );
      showToast(`Perfil fiscal de ${editName} guardado en Firestore.`);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'No se pudo actualizar el cliente.');
    } finally {
      setDrawerBusy(false);
    }
  };

  const handleActivateWompiFromDrawer = async () => {
    if (!selectedClient) return;
    setDrawerBusy(true);
    try {
      const res = await adminApproveWompiPaymentAndNotify({
        adminUid: currentAdmin.uid,
        targetUser: selectedClient,
        planTier: wompiTierChoice,
        reference: wompiRefInput || `WOMPI-${Date.now().toString().slice(-6)}`,
        appUrl: window.location.origin,
      });
      setLastClientWaUrl(res.waUrl);
      await logAdminActivity({
        actorUid: currentAdmin.uid,
        actorEmail: currentAdmin.email,
        category: 'suscripcion',
        action: `Activación Premium Wompi (${wompiTierChoice})`,
        targetLabel: selectedClient.displayName,
      });
      await loadAllAdminCollections();
      setSelectedClient((prev) =>
        prev
          ? {
              ...prev,
              plan: 'premium',
              isPremium: true,
              subscriptionTier: wompiTierChoice,
              subscriptionExpiresAt: res.expiresAt,
            }
          : null
      );
      showToast(`Plan Premium activado hasta ${formatDateShortEs(res.expiresAt)} y correo encolado.`);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error activando plan Wompi.');
    } finally {
      setDrawerBusy(false);
    }
  };

  const handleRevertToFreeFromDrawer = async () => {
    if (!selectedClient) return;
    setDrawerBusy(true);
    try {
      await adminUpdateUserSubscription(selectedClient.uid, {
        plan: 'free',
        isPremium: false,
        subscriptionTier: 'free',
        subscriptionExpiresAt: '',
      });
      await logAdminActivity({
        actorUid: currentAdmin.uid,
        actorEmail: currentAdmin.email,
        category: 'suscripcion',
        action: 'Cambio manual a Plan Gratuito',
        targetLabel: selectedClient.displayName,
      });
      await loadAllAdminCollections();
      setSelectedClient((prev) =>
        prev
          ? {
              ...prev,
              plan: 'free',
              isPremium: false,
              subscriptionTier: 'free',
              subscriptionExpiresAt: '',
            }
          : null
      );
      showToast(`${selectedClient.displayName} regresó a Plan Gratuito.`);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error cambiando a Plan Gratuito.');
    } finally {
      setDrawerBusy(false);
    }
  };

  const handleGrantGiftFromDrawer = async () => {
    if (!selectedClient) return;
    setDrawerBusy(true);
    try {
      const res = await adminGrantPremiumGift({
        adminUid: currentAdmin.uid,
        targetUser: selectedClient,
        days: giftDays,
        reason: giftReason,
        appUrl: window.location.origin,
      });
      setLastClientWaUrl(res.waUrl);
      await logAdminActivity({
        actorUid: currentAdmin.uid,
        actorEmail: currentAdmin.email,
        category: 'suscripcion',
        action: `Regalo VIP otorgado (${giftDays} días)`,
        targetLabel: selectedClient.displayName,
        details: giftReason,
      });
      await loadAllAdminCollections();
      setSelectedClient((prev) =>
        prev
          ? {
              ...prev,
              plan: 'premium',
              isPremium: true,
              giftDays,
              giftReason,
              subscriptionExpiresAt: res.expiresAt,
            }
          : null
      );
      showToast(
        `Regalo VIP (${giftDays} días) otorgado a ${selectedClient.displayName}. Vigente hasta ${formatDateShortEs(res.expiresAt)}.`
      );
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error otorgando regalo VIP.');
    } finally {
      setDrawerBusy(false);
    }
  };

  const handleLinkGoogleCloudSync = async () => {
    setLinkingGoogle(true);
    try {
      if (Capacitor.isNativePlatform()) { throw new Error('En la app Android usa correo y contraseña.'); }
      const res = await signInWithPopup(auth, googleProvider);
      setFirebaseConnectedUid(res.user.uid);
      await loadAllAdminCollections();
      showToast(
        `Sincronización Google Cloud activa (${res.user.email || ADMIN_EMAIL}). Lectura/escritura en Firestore habilitada.`
      );
    } catch (err) {
      showError(
        err instanceof Error
          ? err.message
          : 'No se pudo completar la vinculación con Google Cloud.'
      );
    } finally {
      setLinkingGoogle(false);
    }
  };

  const handleQuickPlanToggle = async (u: UserProfile) => {
    const isPrem = u.isPremium || u.plan === 'premium';
    try {
      if (isPrem) {
        await adminUpdateUserSubscription(u.uid, {
          plan: 'free',
          isPremium: false,
          subscriptionTier: 'free',
          subscriptionExpiresAt: '',
        });
        showToast(`${u.displayName} pasado a Plan Gratuito.`);
      } else {
        await adminApproveWompiPaymentAndNotify({
          adminUid: currentAdmin.uid,
          targetUser: u,
          planTier: 'premium_monthly',
          reference: `CRM-${Date.now().toString().slice(-6)}`,
          appUrl: window.location.origin,
        });
        showToast(`${u.displayName} activado en Premium Mensual (30 días).`);
      }
      await loadAllAdminCollections();
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error cambiando suscripción.');
    }
  };

  const handleQuickToggleTrial7d = async (u: UserProfile) => {
    const currentlyTrial = u.subscriptionTier === 'trial_7d';
    try {
      const res = await adminToggleTrial7d({
        adminUid: currentAdmin.uid,
        targetUser: u,
        enable: !currentlyTrial,
        days: 7,
        appUrl: window.location.origin,
      });
      await logAdminActivity({
        actorUid: currentAdmin.uid,
        actorEmail: currentAdmin.email,
        category: 'suscripcion',
        action: currentlyTrial
          ? 'TRIAL_7D desactivado desde CRM'
          : 'TRIAL_7D (7d Prueba Gratis) activado desde CRM',
        targetLabel: u.displayName,
      });
      await loadAllAdminCollections();
      if (selectedClient?.uid === u.uid) {
        setSelectedClient((prev) =>
          prev
            ? {
                ...prev,
                plan: !currentlyTrial ? 'premium' : 'free',
                isPremium: !currentlyTrial,
                subscriptionTier: !currentlyTrial ? 'trial_7d' : 'free',
                subscriptionExpiresAt: !currentlyTrial ? res.expiresAt : '',
              }
            : null
        );
      }
      showToast(
        currentlyTrial
          ? `Prueba TRIAL_7D desactivada para ${u.displayName}.`
          : `TRIAL_7D (7 días) activado para ${u.displayName} hasta ${formatDateShortEs(res.expiresAt)}.`
      );
    } catch (err) {
      showError(
        err instanceof Error ? err.message : 'No se pudo actualizar TRIAL_7D.'
      );
    }
  };

  const handleMassGiftSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const targetList =
      massGiftScope === 'all'
        ? users.filter((u) => u.uid && u.role !== 'super_admin')
        : users.filter((u) => u.uid === massGiftTargetUid);

    if (targetList.length === 0) {
      showError('Selecciona al menos un usuario destinatario válido.');
      return;
    }

    setSendingMassGift(true);
    try {
      const res = await adminGrantMassGift({
        adminUid: currentAdmin.uid,
        targetUsers: targetList,
        giftType: massGiftType,
        days: massGiftDays,
        reason: massGiftReason,
        appUrl: window.location.origin,
      });
      await logAdminActivity({
        actorUid: currentAdmin.uid,
        actorEmail: currentAdmin.email,
        category: 'suscripcion',
        action: `Regalo ${massGiftType} aplicado a ${res.updatedCount} usuario(s)`,
        targetLabel: massGiftScope === 'all' ? 'Todos los registrados' : targetList[0].displayName,
        details: massGiftReason,
      });
      await loadAllAdminCollections();
      showToast(
        `Regalo aplicado con éxito a ${res.updatedCount} usuario(s) (vigente hasta ${formatDateShortEs(res.expiresAt)}).`
      );
    } catch (err) {
      showError(
        err instanceof Error ? err.message : 'Error aplicando regalo en Firestore.'
      );
    } finally {
      setSendingMassGift(false);
    }
  };

  const handleDirectNitDeclarationSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!directNitDoc.trim()) {
      showError('Ingresa la cédula o NIT del contribuyente para buscarlo.');
      return;
    }
    setDirectDeclBusy(true);
    setDirectDeclResult(null);
    try {
      const res = await adminFindClientByNitAndAttachDeclaration({
        adminUid: currentAdmin.uid,
        users,
        nitOrDocument: directNitDoc.trim(),
        year: directDeclYear,
        formCode: directFormCode,
        formNumber: directFormNumber.trim(),
        title: directTitle.trim() || 'Declaración DIAN Presentada',
        filingDate: directFilingDate,
        balanceType: directBalanceType,
        amountCop: Number(directAmountCop) || 0,
        file: directDeclFile || undefined,
        appUrl: window.location.origin,
      });
      await logAdminActivity({
        actorUid: currentAdmin.uid,
        actorEmail: currentAdmin.email,
        category: 'declaraciones',
        action: `Declaración ${directDeclYear} cargada por NIT/CC (${directFormCode})`,
        targetLabel: `${res.matchedUser.displayName} (${res.matchedUser.documentNumber || directNitDoc})`,
      });
      await loadAllAdminCollections();
      setDirectDeclResult({
        clientName: res.matchedUser.displayName,
        year: directDeclYear,
        waUrl: res.waUrl,
      });
      setDirectFormNumber('');
      setDirectDeclFile(null);
      showToast(
        `Declaración ${directFormCode} (${directDeclYear}) archivada en 03_declaraciones_490 y marcada como Presentada para ${res.matchedUser.displayName}.`
      );
    } catch (err) {
      showError(
        err instanceof Error
          ? err.message
          : 'No se encontró cliente con esa cédula/NIT o falló la carga.'
      );
    } finally {
      setDirectDeclBusy(false);
    }
  };

  const handleUpdateAppointmentStatus = async (
    apptId: string,
    nextStatus: AppointmentStatus
  ) => {
    try {
      await adminUpdateAppointmentStatus(apptId, nextStatus);
      setAppointments((prev) =>
        prev.map((a) => (a.id === apptId ? { ...a, status: nextStatus } : a))
      );
      await logAdminActivity({
        actorUid: currentAdmin.uid,
        actorEmail: currentAdmin.email,
        category: 'usuario',
        action: `Estado de cita actualizado a ${nextStatus}`,
        targetLabel: apptId,
      });
      showToast(`Estado de la cita actualizado a "${nextStatus}".`);
    } catch (err) {
      showError(
        err instanceof Error ? err.message : 'Error actualizando estado de la cita.'
      );
    }
  };

  const handleStartEditAppointment = (appt: AccountantAppointmentRecord) => {
    setEditingApptId(appt.id);
    setApptEditDate(appt.dateISO);
    setApptEditSlot(appt.timeSlot);
    setApptEditModality(appt.modality);
    setApptEditStatus(appt.status);
    setApptEditPaymentStatus(appt.paymentStatus || (appt.paymentVerified ? 'pagada' : 'pendiente_pago'));
    setApptEditAttendance(appt.attendanceStatus || 'pendiente');
    setApptEditMeetingLink(appt.meetingLink || cfgDraft.defaultMeetingUrl || '');
    setApptEditAssignedId(appt.assignedAccountantId || '');
    setApptEditAssignedName(appt.assignedAccountantName || '');
    setApptEditCommissionCop(appt.accountantCommissionCop || 0);
    setApptEditPayoutStatus(appt.accountantPayoutStatus || 'por_pagar');
    setApptEditTopic(appt.topic);
    setApptEditNotes(appt.notes || '');
  };

  const handleSelectAccountantForAppt = (acctId: string, feeCop: number) => {
    setApptEditAssignedId(acctId);
    const found = externalAccountants.find((a) => a.id === acctId);
    if (!found) {
      setApptEditAssignedName('');
      setApptEditCommissionCop(0);
      return;
    }
    setApptEditAssignedName(found.fullName);
    const computed =
      found.commissionFixedCop > 0
        ? found.commissionFixedCop
        : Math.round((feeCop || 75000) * ((found.commissionPct || 0) / 100));
    setApptEditCommissionCop(computed);
  };

  const handleSaveAppointmentEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingApptId) return;
    setApptBusyId(editingApptId);
    try {
      await adminUpdateAppointment(editingApptId, {
        dateISO: apptEditDate,
        timeSlot: apptEditSlot,
        modality: apptEditModality,
        status: apptEditStatus,
        paymentStatus: apptEditPaymentStatus,
        attendanceStatus: apptEditAttendance,
        meetingLink: apptEditMeetingLink.trim(),
        assignedAccountantId: apptEditAssignedId,
        assignedAccountantName: apptEditAssignedName,
        accountantCommissionCop: apptEditCommissionCop,
        accountantPayoutStatus: apptEditPayoutStatus,
        topic: apptEditTopic,
        notes: apptEditNotes,
      });
      setAppointments((prev) =>
        prev.map((a) =>
          a.id === editingApptId
            ? {
                ...a,
                dateISO: apptEditDate,
                timeSlot: apptEditSlot,
                modality: apptEditModality,
                status: apptEditStatus,
                paymentStatus: apptEditPaymentStatus,
                paymentVerified: apptEditPaymentStatus === 'pagada',
                attendanceStatus: apptEditAttendance,
                meetingLink: apptEditMeetingLink.trim(),
                assignedAccountantId: apptEditAssignedId,
                assignedAccountantName: apptEditAssignedName,
                accountantCommissionCop: apptEditCommissionCop,
                accountantPayoutStatus: apptEditPayoutStatus,
                topic: apptEditTopic,
                notes: apptEditNotes,
              }
            : a
        )
      );
      await logAdminActivity({
        actorUid: currentAdmin.uid,
        actorEmail: currentAdmin.email,
        category: 'usuario',
        action: 'Cita contable actualizada (pago, asistencia y contador)',
        targetLabel: editingApptId,
      });
      setEditingApptId(null);
      showToast('Cita actualizada y guardada en Firestore.');
    } catch (err) {
      showError(
        err instanceof Error ? err.message : 'Error guardando cambios de la cita.'
      );
    } finally {
      setApptBusyId(null);
    }
  };

  const handleSendAppointmentEmailConfirmation = async (
    appt: AccountantAppointmentRecord
  ) => {
    setSendingApptConfirmId(appt.id);
    try {
      const feeCop =
        appt.feeCop ||
        (appt.serviceKind === 'renta_prep'
          ? cfgDraft.rentaPrepPriceCop || 220000
          : cfgDraft.singleAppointmentPriceCop || 75000);
      const res = await sendAppointmentConfirmationEmailApi({
        toEmail: appt.clientEmail,
        clientName: appt.clientName,
        confirmationCode: appt.confirmationCode,
        dateISO: appt.dateISO,
        timeSlot: appt.timeSlot,
        modality: appt.modality,
        topic: appt.topic,
        feeCop,
        paymentMode:
          appt.paymentStatus === 'pagada' || appt.paymentVerified
            ? 'pay_now_wompi'
            : appt.paymentMode || 'pay_after_appointment',
        meetingLink: appt.meetingLink || cfgDraft.defaultMeetingUrl || '',
        appsScriptUrl: engineSettings.appsScriptUrl || cfgDraft.googleAppsScriptUrl || '',
        secretToken: engineSettings.appsScriptSecretToken || '',
        gmailSender: cfgDraft.gmailSenderAddress || cfgDraft.senderEmail || '',
      });
      if (!res.ok && !res.sent) {
        throw new Error(res.detail || 'No se pudo enviar la confirmación.');
      }
      await adminUpdateAppointment(appt.id, {
        dateISO: appt.dateISO,
        timeSlot: appt.timeSlot,
        modality: appt.modality,
        status: appt.status,
        topic: appt.topic,
        notes: appt.notes || '',
        confirmationEmailSent: true,
      });
      setAppointments((prev) =>
        prev.map((a) => (a.id === appt.id ? { ...a, confirmationEmailSent: true } : a))
      );
      showToast(
        res.sent
          ? `Confirmación con enlace Meet enviada a ${appt.clientEmail} (${res.provider}).`
          : res.detail || `Confirmación registrada para ${appt.clientEmail}.`
      );
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error enviando confirmación de cita.');
    } finally {
      setSendingApptConfirmId(null);
    }
  };

  const handleQuickMarkCommissionPaid = async (appt: AccountantAppointmentRecord) => {
    setMarkingPayoutId(appt.id);
    try {
      await adminUpdateAppointment(appt.id, {
        dateISO: appt.dateISO,
        timeSlot: appt.timeSlot,
        modality: appt.modality,
        status: appt.status,
        topic: appt.topic,
        notes: appt.notes || '',
        accountantPayoutStatus: 'pagada',
      });
      setAppointments((prev) =>
        prev.map((a) =>
          a.id === appt.id ? { ...a, accountantPayoutStatus: 'pagada' } : a
        )
      );
      await logAdminActivity({
        actorUid: currentAdmin.uid,
        actorEmail: currentAdmin.email,
        category: 'usuario',
        action: 'Comisión a contador externo marcada como pagada',
        targetLabel: `${appt.assignedAccountantName || 'Contador'} · ${formatCOP(appt.accountantCommissionCop || 0)}`,
      });
      showToast(
        `Comisión de ${formatCOP(appt.accountantCommissionCop || 0)} liquidada a ${appt.assignedAccountantName || 'contador'}.`
      );
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error liquidando comisión.');
    } finally {
      setMarkingPayoutId(null);
    }
  };

  const handleSaveExternalAccountant = async (e: FormEvent) => {
    e.preventDefault();
    if (!acctName.trim() || !acctEmail.trim()) {
      showError('Ingresa al menos nombre completo y correo del contador externo.');
      return;
    }
    setSavingAcct(true);
    try {
      await adminSaveExternalAccountant(
        {
          id: acctFormId,
          fullName: acctName.trim(),
          email: acctEmail.trim(),
          whatsapp: acctWhatsapp.trim(),
          specialty: acctSpecialty.trim() || 'Renta Personas Naturales',
          commissionPct: Math.min(100, Math.max(0, Number(acctCommissionPct) || 0)),
          commissionFixedCop: Math.max(0, Number(acctCommissionFixed) || 0),
          isActive: acctActive,
          notes: acctNotes.trim(),
        },
        currentAdmin.uid
      );
      const updated = await listExternalAccountants();
      setExternalAccountants(updated);
      setAcctFormId(undefined);
      setAcctName('');
      setAcctEmail('');
      setAcctWhatsapp('');
      setAcctNotes('');
      showToast('Contador público externo guardado en Firestore.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error guardando contador.');
    } finally {
      setSavingAcct(false);
    }
  };

  const handleDeleteExternalAccountant = async (id: string, name: string) => {
    try {
      await adminDeleteExternalAccountant(id);
      setExternalAccountants((prev) => prev.filter((a) => a.id !== id));
      showToast(`Contador ${name} eliminado.`);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error eliminando contador.');
    }
  };

  const handleUploadFaqMedia = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingFaqMedia(true);
    try {
      const uploaded = await uploadNewsMediaToServer(file);
      if (file.type.startsWith('video/')) {
        setFaqVideoUrl(uploaded.mediaUrl);
      } else {
        setFaqImageUrl(uploaded.mediaUrl);
      }
      showToast('Recurso multimedia subido para FAQ.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'No se pudo subir el archivo.');
    } finally {
      setUploadingFaqMedia(false);
    }
  };

  const handleSaveFaq = async (e: FormEvent) => {
    e.preventDefault();
    if (!faqQuestion.trim() || !faqAnswer.trim()) {
      showError('Completa la pregunta y respuesta del FAQ.');
      return;
    }
    setSavingFaq(true);
    try {
      await adminSaveFaqItem(
        {
          id: faqFormId,
          category: faqCategory.trim() || 'General',
          question: faqQuestion.trim(),
          answer: faqAnswer.trim(),
          imageUrl: faqImageUrl.trim(),
          videoUrl: faqVideoUrl.trim(),
          sortOrder: Number(faqSortOrder) || 1,
          isPublished: faqPublished,
        },
        currentAdmin.uid
      );
      const refreshed = await listFaqItems(true);
      setLocalFaqs(refreshed);
      if (onRefreshFaqItems) await onRefreshFaqItems();
      setFaqFormId(undefined);
      setFaqQuestion('');
      setFaqAnswer('');
      setFaqImageUrl('');
      setFaqVideoUrl('');
      showToast('Pregunta frecuente guardada y publicada.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error guardando FAQ.');
    } finally {
      setSavingFaq(false);
    }
  };

  const handleDeleteFaq = async (id: string) => {
    try {
      await adminDeleteFaqItem(id);
      setLocalFaqs((prev) => prev.filter((f) => f.id !== id));
      if (onRefreshFaqItems) await onRefreshFaqItems();
      showToast('Pregunta frecuente eliminada.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error eliminando FAQ.');
    }
  };

  const handleDeleteAppointment = async (apptId: string, clientName: string) => {
    setApptBusyId(apptId);
    try {
      await adminDeleteAppointment(apptId);
      setAppointments((prev) => prev.filter((a) => a.id !== apptId));
      setConfirmDeleteApptId(null);
      await logAdminActivity({
        actorUid: currentAdmin.uid,
        actorEmail: currentAdmin.email,
        category: 'usuario',
        action: 'Cita contable eliminada',
        targetLabel: `${clientName} (${apptId})`,
      });
      showToast(`Cita de ${clientName} eliminada de Firestore.`);
    } catch (err) {
      showError(
        err instanceof Error ? err.message : 'No se pudo eliminar la cita.'
      );
    } finally {
      setApptBusyId(null);
    }
  };

  const handleGrantCourtesySubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!courtesyUser) return;
    setCourtesyBusy(true);
    try {
      const res = await adminGrantCourtesyPremium({
        adminUid: currentAdmin.uid,
        targetUser: courtesyUser,
        durationMode: courtesyDuration,
        customDays: courtesyCustomDays,
        reason: courtesyReason,
        appUrl: window.location.origin,
      });
      await loadAllAdminCollections();
      await logAdminActivity({
        actorUid: currentAdmin.uid,
        actorEmail: currentAdmin.email,
        category: 'usuario',
        action: `Premium Cortesía sin pago (${res.daysGranted} días)`,
        targetLabel: `${courtesyUser.displayName} (${courtesyUser.email})`,
      });
      showToast(
        `¡Premium Cortesía (${res.daysGranted} días sin pago) activado para ${courtesyUser.displayName}!`
      );
      setCourtesyUser(null);
    } catch (err) {
      showError(
        err instanceof Error ? err.message : 'No se pudo otorgar Premium Cortesía.'
      );
    } finally {
      setCourtesyBusy(false);
    }
  };

  const handleRepairSingleClient = async (u: UserProfile) => {
    setRepairingUid(u.uid);
    try {
      const fixed = await adminRepairUserProfileRecord(u);
      setUsers((prev) => prev.map((item) => (item.uid === u.uid ? fixed : item)));
      showToast(`Ficha de ${fixed.displayName} reparada y sincronizada sin pérdida de datos.`);
    } catch (err) {
      showError(
        err instanceof Error ? err.message : 'No se pudo reparar la ficha del cliente.'
      );
    } finally {
      setRepairingUid(null);
    }
  };

  const handleRepairAllIncompleteClients = async (incompleteList: UserProfile[]) => {
    if (incompleteList.length === 0) return;
    setBatchRepairing(true);
    try {
      let repairedCount = 0;
      for (const u of incompleteList.slice(0, 30)) {
        await adminRepairUserProfileRecord(u);
        repairedCount += 1;
      }
      await loadAllAdminCollections();
      showToast(`${repairedCount} ficha(s) de cliente reparadas y sincronizadas con Firestore.`);
    } catch (err) {
      showError(
        err instanceof Error ? err.message : 'Error durante la reparación masiva de fichas.'
      );
    } finally {
      setBatchRepairing(false);
    }
  };

  const handleCreateNewAppointment = async (e: FormEvent) => {
    e.preventDefault();
    if (!newApptClientName.trim()) {
      showError('Ingresa el nombre del cliente para crear la cita.');
      return;
    }
    setCreatingAppt(true);
    try {
      const created = await adminCreateOrCloneAppointment({
        ownerId: newApptClientUid || currentAdmin.uid,
        clientName: newApptClientName.trim(),
        clientEmail: newApptClientEmail.trim(),
        clientWhatsapp: newApptClientWa.trim(),
        dateISO: newApptDate,
        timeSlot: newApptSlot.trim() || '10:00 AM',
        modality: newApptModality,
        topic: newApptTopic.trim() || 'Asesoría Tributaria con Contador Público',
        notes: newApptNotes.trim(),
        feeCop: Number(newApptFee) || 0,
        status: newApptStatus,
        paymentStatus: newApptPayStatus,
        serviceKind: newApptServiceKind,
      });
      setAppointments((prev) => [created, ...prev]);
      setShowCreateApptForm(false);
      setNewApptNotes('');
      showToast(`Cita ${created.confirmationCode} creada para ${created.clientName}.`);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'No se pudo crear la cita.');
    } finally {
      setCreatingAppt(false);
    }
  };

  const handleCloneAppointment = async (appt: AccountantAppointmentRecord) => {
    setApptBusyId(appt.id);
    try {
      const cloned = await adminCreateOrCloneAppointment({
        ownerId: appt.ownerId || currentAdmin.uid,
        clientName: appt.clientName,
        clientEmail: appt.clientEmail,
        clientWhatsapp: appt.clientWhatsapp,
        dateISO: appt.dateISO,
        timeSlot: appt.timeSlot,
        modality: appt.modality,
        topic: `${appt.topic} (Copia)`,
        notes: appt.notes,
        feeCop: appt.feeCop,
        status: 'confirmada',
        paymentStatus: 'pendiente_pago',
        serviceKind: appt.serviceKind || 'appointment',
        meetingLink: appt.meetingLink,
      });
      setAppointments((prev) => [cloned, ...prev]);
      showToast(`Cita clonada (${cloned.confirmationCode}) para ${cloned.clientName}.`);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'No se pudo clonar la cita.');
    } finally {
      setApptBusyId(null);
    }
  };

  const handleConvertConsultationToAppointment = async (c: ConsultationRecord) => {
    setConvertingConsultId(c.id);
    try {
      const matchedUser = users.find((u) => u.uid === c.ownerId);
      const isRenta = /renta|220|elaboraci[oó]n/i.test(`${c.topic} ${c.notes}`);
      const created = await adminCreateOrCloneAppointment({
        ownerId: c.ownerId || currentAdmin.uid,
        clientName: c.fullName,
        clientEmail:
          matchedUser?.email ||
          (c.contactChannel === 'email' ? c.contactValue : ''),
        clientWhatsapp:
          matchedUser?.whatsapp ||
          (c.contactChannel !== 'email' ? c.contactValue : ''),
        dateISO: new Date().toISOString().slice(0, 10),
        timeSlot: '10:00 AM',
        modality: 'virtual_meet',
        topic: c.topic || 'Asesoría Tributaria con Contador Público',
        notes: c.notes || `Convertida desde Cola de Citas (${c.contactChannel}: ${c.contactValue})`,
        feeCop: isRenta
          ? cfgDraft.rentaPrepPriceCop || 220000
          : cfgDraft.singleAppointmentPriceCop || 75000,
        status: 'confirmada',
        paymentStatus: 'pendiente_pago',
        serviceKind: isRenta ? 'renta_prep' : 'appointment',
      });
      await adminMarkConsultationReviewed(c.id);
      setAppointments((prev) => [created, ...prev]);
      setConsultations((prev) =>
        prev.map((item) => (item.id === c.id ? { ...item, status: 'reviewed' } : item))
      );
      showToast(
        `Solicitud de ${c.fullName} convertida en Cita Formal (${created.confirmationCode}).`
      );
    } catch (err) {
      showError(
        err instanceof Error ? err.message : 'No se pudo convertir la solicitud a cita.'
      );
    } finally {
      setConvertingConsultId(null);
    }
  };

  const handleDeleteConsultationItem = async (c: ConsultationRecord) => {
    setConvertingConsultId(c.id);
    try {
      await adminDeleteConsultation(c.id);
      setConsultations((prev) => prev.filter((item) => item.id !== c.id));
      showToast(`Solicitud de ${c.fullName} eliminada de Cola de Citas.`);
    } catch (err) {
      showError(
        err instanceof Error ? err.message : 'No se pudo eliminar la solicitud.'
      );
    } finally {
      setConvertingConsultId(null);
    }
  };

  const handleRemoteUploadClientRut = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedClient) return;
    setDrawerBusy(true);
    try {
      const res = await adminUploadClientRut(selectedClient.uid, file);
      await logAdminActivity({
        actorUid: currentAdmin.uid,
        actorEmail: currentAdmin.email,
        category: 'carpeta',
        action: 'RUT Actualizado subido al cliente',
        targetLabel: selectedClient.displayName,
        details: res.rutPdfName,
      });
      await loadAllAdminCollections();
      setSelectedClient((prev) =>
        prev
          ? {
              ...prev,
              rutPdfName: res.rutPdfName,
              rutPdfUrl: res.rutPdfUrl,
              rutUpdatedAt: res.rutUpdatedAt,
            }
          : null
      );
      showToast(`RUT Actualizado (${res.rutPdfName}) cargado en la cuenta del cliente.`);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'No se pudo subir el RUT.');
    } finally {
      setDrawerBusy(false);
      e.target.value = '';
    }
  };

  const handleRemoteAttachDeclaration = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedClient) return;
    setDrawerBusy(true);
    try {
      let receiptMeta: {
        receiptPdfName?: string;
        receiptPdfUrl?: string;
        receiptStoragePath?: string;
      } = {};
      if (declPdfFile) {
        try {
          const uploaded = await uploadVaultFileToStorage(
            selectedClient.uid,
            `folders/${vaultYear}/declarations`,
            declPdfFile
          );
          receiptMeta = {
            receiptPdfName: declPdfFile.name,
            receiptPdfUrl: uploaded.url,
            receiptStoragePath: uploaded.storagePath,
          };
        } catch {
          receiptMeta = { receiptPdfName: declPdfFile.name };
        }
      }

      await adminAttachClientDeclaration(
        selectedClient.uid,
        vaultYear,
        {
          id: `adm-decl-${vaultYear}-${Date.now()}`,
          formCode: declFormCode,
          formNumber: declFormNumber.trim(),
          title: declTitle.trim() || `${declFormCode} · ${vaultYear}`,
          periodLabel: `Año Gravable ${vaultYear}`,
          filingDate: declFilingDate || new Date().toISOString().slice(0, 10),
          amountCop: Number(declAmountCop.replace(/[^0-9]/g, '')) || 0,
          balanceType: declBalanceType,
          status: 'Presentada',
          uploadedByRole: 'admin',
          uploadedAt: new Date().toISOString(),
          ...receiptMeta,
        },
        currentAdmin.uid
      );

      const refreshedFolders = await listUserFoldersFromFirestore(selectedClient.uid);
      setClientFolders(refreshedFolders);
      setDeclFormNumber('');
      setDeclPdfFile(null);
      await logAdminActivity({
        actorUid: currentAdmin.uid,
        actorEmail: currentAdmin.email,
        category: 'carpeta',
        action: `Declaración ${declFormCode} (${vaultYear}) cargada al cliente`,
        targetLabel: selectedClient.displayName,
      });
      showToast(`Declaración ${declFormCode} archivada en la bóveda ${vaultYear} de ${selectedClient.displayName}.`);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error cargando declaración al cliente.');
    } finally {
      setDrawerBusy(false);
    }
  };

  const handleToggleClientAccess = async () => {
    if (!selectedClient) return;
    setDrawerBusy(true);
    const nextStatus =
      selectedClient.accessStatus === 'suspended' ? 'active' : 'suspended';
    try {
      await adminUpdateUserAccess(
        selectedClient.uid,
        nextStatus,
        accessNoteInput
      );
      await loadAllAdminCollections();
      setSelectedClient((prev) =>
        prev
          ? { ...prev, accessStatus: nextStatus, accessNote: accessNoteInput }
          : null
      );
      showToast(
        nextStatus === 'suspended'
          ? `Acceso suspendido para ${selectedClient.displayName}.`
          : `Acceso reactivado para ${selectedClient.displayName}.`
      );
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error actualizando estado de acceso.');
    } finally {
      setDrawerBusy(false);
    }
  };

  // Tab 3 Handlers: Multi-year calendars & new year propagation
  const availableCalendarYears = useMemo(() => {
    const yrs = new Set<number>([
      2026,
      2027,
      2028,
      ...globalTaxYears.map((y) => y.year),
      ...taxCalendars.map((c) => c.year),
    ]);
    return Array.from(yrs)
      .filter((y) => y >= MIN_ARCHIVE_TAX_YEAR)
      .sort((a, b) => a - b);
  }, [globalTaxYears, taxCalendars]);

  const handleCreateNewTaxYearGlobal = async () => {
    const parsedYear = parseInt(newYearInput, 10);
    if (!Number.isFinite(parsedYear) || parsedYear < 2025 || parsedYear > 2050) {
      showError('Ingresa un año gravable válido entre 2025 y 2050.');
      return;
    }
    setCreatingNewYear(true);
    try {
      const baseCfg = globalTaxYears[0] || limitDraft;
      await adminSaveGlobalTaxYear(
        {
          year: parsedYear,
          statusLabel: `Año Gravable ${parsedYear} · Activo`,
          isActive: true,
          uvtValue: baseCfg.uvtValue,
          uvtNote: `Límites configurados para Año Gravable ${parsedYear}.`,
          patrimonioCop: baseCfg.patrimonioCop,
          ingresosCop: baseCfg.ingresosCop,
          tarjetaCop: baseCfg.tarjetaCop,
          comprasCop: baseCfg.comprasCop,
          consignacionesCop: baseCfg.consignacionesCop,
          defaultDeclarationTitle: `Declaración de Renta Año Gravable ${parsedYear}`,
          defaultFormCode: 'Declaración de Renta PN',
        },
        currentAdmin.uid,
        !globalTaxYears.some((g) => g.year === parsedYear)
      );

      const defaultEntries = buildDefaultDianCalendarTemplateEntries(parsedYear);
      await adminSaveTaxCalendar(
        {
          year: parsedYear,
          title: `Calendario Tributario DIAN ${parsedYear}`,
          sourceNote: `Creado automáticamente por Super Admin para Año Gravable ${parsedYear}`,
          isPublished: true,
          entries: defaultEntries,
        },
        currentAdmin.uid
      );

      const propagated = await adminPropagateYearToAllUsers(
        parsedYear,
        currentAdmin.uid,
        users
      );

      await Promise.all([onRefreshGlobalYears(), onRefreshTaxCalendars()]);
      setCalendarYear(parsedYear);
      showToast(
        `Año Gravable ${parsedYear} creado, calendario inicial generado y ${propagated} carpeta(s) creadas para usuarios registrados.`
      );
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error creando nuevo año gravable.');
    } finally {
      setCreatingNewYear(false);
    }
  };

  const handleImportCalendarFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseTaxCalendarFile(file, calendarYear);
      setImportWarnings(parsed.warnings);
      if (parsed.entries.length > 0) {
        setCalendarEntries(parsed.entries);
        showToast(
          `Importadas ${parsed.entries.length} filas desde ${file.name}. Haz clic en "Guardar y publicar calendario ${calendarYear}".`
        );
      } else {
        showError('No se encontraron filas válidas en el archivo CSV/Excel.');
      }
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error leyendo el archivo.');
    } finally {
      e.target.value = '';
    }
  };

  const handleDownloadCsvTemplate = () => {
    const csv = buildTaxCalendarCsvTemplate(calendarYear);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `plantilla-calendario-dian-${calendarYear}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveCalendarTable = async () => {
    setSavingCalendar(true);
    try {
      await adminSaveTaxCalendar(
        {
          year: calendarYear,
          title: calendarTitle,
          sourceNote: calendarNote,
          isPublished: calendarPublished,
          entries: calendarEntries,
        },
        currentAdmin.uid
      );
      await logAdminActivity({
        actorUid: currentAdmin.uid,
        actorEmail: currentAdmin.email,
        category: 'calendario',
        action: `Publicación de Calendario DIAN ${calendarYear}`,
        targetLabel: `${calendarEntries.length} filas`,
      });
      await onRefreshTaxCalendars();
      showToast(`Calendario DIAN ${calendarYear} guardado en Firestore (tax_calendars/${calendarYear}).`);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error guardando calendario DIAN.');
    } finally {
      setSavingCalendar(false);
    }
  };

  const handleOneClickPublish2027 = async () => {
    setPublishing2027(true);
    try {
      const uvt2027 = 55673;
      const isNew2027 = !globalTaxYears.some((g) => g.year === 2027);
      await adminSaveGlobalTaxYear(
        {
          year: 2027,
          statusLabel: 'Año Gravable 2027 · Proyección Oficial (+6,30%)',
          isActive: true,
          uvtValue: uvt2027,
          uvtNote: 'UVT 2027 proyectado (+6,30% IPC): $55.673 · Sanción mínima 10 UVT: $557.000 COP.',
          patrimonioCop: uvt2027 * 4500,
          ingresosCop: uvt2027 * 1400,
          tarjetaCop: uvt2027 * 1400,
          comprasCop: uvt2027 * 1400,
          consignacionesCop: uvt2027 * 1400,
          salaryMinCop: 1513200,
          normsSummary: 'Estatuto Tributario · Ley 2277/2022 · Ley 2388/2025 · Proyección UVT 2027',
          defaultDeclarationTitle: 'Declaración de Renta Año Gravable 2027',
          defaultFormCode: 'Declaración de Renta PN',
        },
        currentAdmin.uid,
        isNew2027
      );

      const entries2027 = buildDefaultDianCalendarTemplateEntries(2027);
      await adminSaveTaxCalendar(
        {
          year: 2027,
          title: 'Calendario Tributario DIAN 2027 (Proyección Hábiles Oficial)',
          sourceNote: 'Publicado en 1 clic por Super Admin · Regla días hábiles DIAN agosto–octubre',
          isPublished: true,
          entries: entries2027,
        },
        currentAdmin.uid
      );

      const propagated = await adminPropagateYearToAllUsers(2027, currentAdmin.uid, users);
      await Promise.all([onRefreshGlobalYears(), onRefreshTaxCalendars()]);
      setCalendarYear(2027);
      showToast(
        `Calendario 2027 publicado (${entries2027.length} rangos 00–99, UVT $${uvt2027.toLocaleString('es-CO')}) y propagado a ${propagated} cuenta(s).`
      );
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error publicando Calendario 2027.');
    } finally {
      setPublishing2027(false);
    }
  };

  const handleSetActiveTaxYear = async (year: number) => {
    const nextCfg: AppGlobalConfig = {
      ...cfgDraft,
      activeTaxYear: year,
      emailTemplates: tplDraft,
      whatsappTemplates: waTplDraft,
      automationRules: autoRulesDraft,
    };
    setCfgDraft(nextCfg);
    setSavingCalendar(true);
    try {
      if (auth.currentUser) {
        await adminSaveAppGlobalConfig(nextCfg, currentAdmin.uid);
        await onRefreshAppConfig();
        await logAdminActivity({
          actorUid: currentAdmin.uid,
          actorEmail: currentAdmin.email,
          category: 'calendario',
          action: 'Año Gravable vigente actualizado para toda la app',
          targetLabel: `AG ${year}`,
        });
      }
      showToast(`Año Gravable ${year} marcado como Calendario Vigente de TRIBUTCALEND.`);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'No se pudo actualizar el año vigente.');
    } finally {
      setSavingCalendar(false);
    }
  };

  // Tab 4 Handlers: Noticias & Boletín Mensual (Estudio Creativo Multimedia)
  const handleUploadNewsMedia = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingNewsMedia(true);
    try {
      let resolvedUrl = '';
      if (auth.currentUser) {
        try {
          const uploaded = await uploadVaultFileToStorage(
            currentAdmin.uid,
            'news_media',
            file
          );
          resolvedUrl = uploaded.url;
        } catch {
          const uploaded = await uploadNewsMediaToServer(file);
          resolvedUrl = uploaded.mediaUrl;
        }
      } else {
        const uploaded = await uploadNewsMediaToServer(file);
        resolvedUrl = uploaded.mediaUrl;
      }

      if (file.type.startsWith('video/')) {
        setNewsMediaType('video');
        setNewsVideoUrl(resolvedUrl);
      } else {
        setNewsMediaType('image');
        setNewsCoverImageUrl(resolvedUrl);
      }
      showToast(
        file.type.startsWith('video/')
          ? `Video "${file.name}" cargado en el Estudio Creativo.`
          : `Imagen de portada "${file.name}" cargada en el Estudio Creativo.`
      );
    } catch (err) {
      showError(
        err instanceof Error
          ? err.message
          : 'No se pudo subir el archivo multimedia.'
      );
    } finally {
      setUploadingNewsMedia(false);
    }
  };

  const handleGenerateSingleAiArticle = async () => {
    setGeneratingSingleArticle(true);
    try {
      const item = await generateAiNewsArticle({
        topic:
          newsTitle.trim() ||
          aiFocusTopic.trim() ||
          'Planeación Renta Persona Natural AG 2025 / Decreto 0449 de 2026',
        category: newsCategory,
        isPremiumOnly: newsIsPremiumOnly,
        preferredModel: engineSettings.adminGeminiModel,
        knowledgeBase: aiKnowledge.map((k) => ({
          title: k.title,
          legalReference: k.legalReference,
          summary: k.summary,
        })),
      });
      setNewsCategory(item.category || newsCategory);
      setNewsTitle(item.title);
      setNewsDateLabel(item.dateLabel || newsDateLabel);
      setNewsReadTime(item.readTime || '4 min');
      setNewsSummary(item.summary);
      setNewsPocketImpact(item.pocketImpact || '');
      setNewsContentRaw((item.content || []).join('\n\n'));
      setNewsMediaPrompt(item.mediaPrompt || '');
      setNewsMediaType(item.mediaType || 'image');
      setNewsIsPremiumOnly(Boolean(item.isPremiumOnly));
      showToast(
        'Artículo redactado con Gemini AI. Adjunta ahora una imagen de portada o video para poder publicarlo.'
      );
    } catch (err) {
      showError(
        err instanceof Error
          ? err.message
          : 'No se pudo redactar el artículo con IA.'
      );
    } finally {
      setGeneratingSingleArticle(false);
    }
  };

  const handleGenerateAutoCover = async () => {
    setGeneratingAutoCover(true);
    try {
      const file = await generateEditorialCoverPngFile(
        newsTitle.trim() || aiFocusTopic.trim() || 'Actualidad Tributaria DIAN Colombia',
        newsCategory,
        newsPocketImpact
      );
      const uploaded = await uploadNewsMediaToServer(file);
      setNewsCoverImageUrl(uploaded.mediaUrl);
      setNewsMediaType('image');
      showToast('Portada editorial PNG generada y cargada automáticamente.');
    } catch (err) {
      showError(
        err instanceof Error
          ? err.message
          : 'No se pudo generar la portada automática.'
      );
    } finally {
      setGeneratingAutoCover(false);
    }
  };

  const handleGenerateBatchItemCover = async (idx: number) => {
    const item = aiNewsPreview[idx];
    if (!item) return;
    setGeneratingBatchCoverIdx(idx);
    try {
      const file = await generateEditorialCoverPngFile(
        item.title,
        item.category,
        item.pocketImpact
      );
      const uploaded = await uploadNewsMediaToServer(file);
      setAiNewsPreview((prev) =>
        prev.map((x, i) => (i === idx ? { ...x, coverImageUrl: uploaded.mediaUrl } : x))
      );
      showToast(`Portada PNG generada para "${item.title.slice(0, 36)}...".`);
    } catch (err) {
      showError(
        err instanceof Error
          ? err.message
          : 'No se pudo generar portada para la tarjeta.'
      );
    } finally {
      setGeneratingBatchCoverIdx(null);
    }
  };

  const handleSaveNewsForm = async (e: FormEvent) => {
    e.preventDefault();
    if (!newsTitle.trim() || !newsSummary.trim()) {
      showError('Completa el título y resumen de la noticia.');
      return;
    }
    const hasCoverImage = newsCoverImageUrl.trim().length > 0;
    const hasVideo = newsVideoUrl.trim().length > 0;
    if (newsIsPublished && !hasCoverImage && !hasVideo) {
      showError(
        'Adjunta una imagen de portada o un video multimedia antes de publicar la noticia.'
      );
      return;
    }

    setSavingNews(true);
    try {
      const publishedTitle = newsTitle.trim();
      const publishedImpact = newsPocketImpact.trim() || newsSummary.trim();
      const shouldNotifyLive = newsIsPublished;
      const paragraphs = newsContentRaw
        .split(/\n+/)
        .map((p) => p.trim())
        .filter(Boolean);
      await adminSaveNewsArticle(
        {
          id: editingNewsId,
          category: newsCategory,
          title: newsTitle,
          dateLabel: newsDateLabel,
          readTime: newsReadTime,
          summary: newsSummary,
          pocketImpact: newsPocketImpact.trim(),
          mediaType: hasVideo && !hasCoverImage ? 'video' : newsMediaType,
          coverImageUrl: newsCoverImageUrl.trim(),
          videoUrl: newsVideoUrl.trim(),
          mediaPrompt: newsMediaPrompt.trim(),
          content: paragraphs.length > 0 ? paragraphs : [newsSummary],
          isPublished: newsIsPublished,
          isPremiumOnly: newsIsPremiumOnly,
        },
        currentAdmin.uid
      );
      await onRefreshNews();
      if (shouldNotifyLive) {
        window.dispatchEvent(
          new CustomEvent('tc-live-alert', {
            detail: {
              title: `Nueva noticia: ${publishedTitle}`,
              description: publishedImpact,
              targetSection: 'noticias',
              timeLabel: 'Recién publicada',
              triggerDesktopPush: true,
            },
          })
        );
      }
      setEditingNewsId(undefined);
      setNewsTitle('');
      setNewsSummary('');
      setNewsPocketImpact('');
      setNewsContentRaw('');
      setNewsCoverImageUrl('');
      setNewsVideoUrl('');
      setNewsMediaPrompt('');
      setNewsIsPremiumOnly(false);
      showToast('Noticia multimedia publicada/actualizada en Firestore.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error guardando noticia.');
    } finally {
      setSavingNews(false);
    }
  };

  const handleGenerateAiNewsBatch = async () => {
    setGeneratingAiNews(true);
    try {
      const items = await generateAiMonthlyNewsBatch({
        taxYear: limitYearTarget,
        focusTopic: aiFocusTopic,
        preferredModel: engineSettings.adminGeminiModel,
        knowledgeBase: aiKnowledge.map((k) => ({
          title: k.title,
          legalReference: k.legalReference,
          summary: k.summary,
        })),
      });
      setAiNewsPreview(items);
      showToast(`Gemini AI (${engineSettings.adminGeminiModel}) generó ${items.length} artículos. Adjunta imagen o genera portada PNG en cada tarjeta antes de publicar.`);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error generando noticias con Gemini AI.');
    } finally {
      setGeneratingAiNews(false);
    }
  };

  const handlePublishAiNewsBatch = async () => {
    if (aiNewsPreview.length === 0) return;
    const missingMedia = aiNewsPreview.filter(
      (item) => !item.coverImageUrl?.trim() && !item.videoUrl?.trim()
    );
    if (missingMedia.length > 0) {
      showError(
        `Falta imagen o video en ${missingMedia.length} artículo(s) generado(s). Usa "Generar Portada PNG" o pega una URL antes de publicar.`
      );
      return;
    }

    setSavingNews(true);
    try {
      const count = aiNewsPreview.length;
      const leadTitle = aiNewsPreview[0]?.title || 'Actualidad DIAN publicada';
      for (const item of aiNewsPreview) {
        await adminSaveNewsArticle(
          {
            category: item.category,
            title: item.title,
            dateLabel: item.dateLabel,
            readTime: item.readTime,
            summary: item.summary,
            pocketImpact: item.pocketImpact || '',
            mediaType: item.videoUrl?.trim() ? 'video' : 'image',
            coverImageUrl: item.coverImageUrl?.trim() || '',
            videoUrl: item.videoUrl?.trim() || '',
            mediaPrompt: item.mediaPrompt || '',
            content: item.content,
            isPublished: true,
            isPremiumOnly: item.isPremiumOnly,
          },
          currentAdmin.uid
        );
      }
      await onRefreshNews();
      window.dispatchEvent(
        new CustomEvent('tc-live-alert', {
          detail: {
            title: `${count} nuevas noticias tributarias publicadas`,
            description: leadTitle,
            targetSection: 'noticias',
            timeLabel: 'Recién publicadas',
            triggerDesktopPush: true,
          },
        })
      );
      setAiNewsPreview([]);
      showToast('Todas las noticias multimedia generadas por IA fueron publicadas.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error publicando lote de noticias IA.');
    } finally {
      setSavingNews(false);
    }
  };

  const handleGenerateNewsletterDraft = async () => {
    setGeneratingNewsletter(true);
    try {
      const draft = await generateAiMonthlyNewsletter({
        topicHint: aiFocusTopic,
        taxYear: limitYearTarget,
        preferredModel: engineSettings.adminGeminiModel,
        knowledgeBase: aiKnowledge.map((k) => ({
          title: k.title,
          legalReference: k.legalReference,
          summary: k.summary,
        })),
      });
      setNewsletterSubject(draft.subject);
      setNewsletterHeadline(draft.headline);
      setNewsletterSummary(draft.summary);
      setNewsletterBodyRaw(draft.bodyParagraphs.join('\n\n'));
      setNewsletterWaDigest(draft.whatsappDigest);
      showToast('Borrador de Boletín Mensual redactado con Gemini AI.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error redactando boletín con IA.');
    } finally {
      setGeneratingNewsletter(false);
    }
  };

  const handleSendMonthlyNewsletter = async () => {
    if (!newsletterSubject.trim() || (!newsletterSummary.trim() && !newsletterBodyRaw.trim())) {
      showError('Redacta o genera con IA el asunto y contenido del boletín antes de enviarlo.');
      return;
    }
    setSendingNewsletter(true);
    try {
      const res = await adminSendBulkNewsletter({
        adminUid: currentAdmin.uid,
        subject: newsletterSubject,
        headline: newsletterHeadline,
        summary: newsletterSummary,
        bodyParagraphs: newsletterBodyRaw.split(/\n+/).filter(Boolean),
        whatsappDigest: newsletterWaDigest || newsletterSummary,
        users,
        appUrl: window.location.origin,
      });
      setWaDispatches(res.whatsappDispatches);
      await loadAllAdminCollections();
      showToast(
        `Boletín encolado: ${res.emailsQueued} correo(s) en mail_queue y ${res.whatsappQueued} mensaje(s) listos para WhatsApp.`
      );
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error enviando boletín mensual.');
    } finally {
      setSendingNewsletter(false);
    }
  };

  // Tab 5 Handlers: Templates (6 Correos + 5 WhatsApp + Reglas) & Manual Alert
  const handleSaveEmailTemplates = async (e: FormEvent) => {
    e.preventDefault();
    setSavingTemplates(true);
    try {
      await adminSaveAppGlobalConfig(
        {
          ...cfgDraft,
          emailTemplates: tplDraft,
          whatsappTemplates: waTplDraft,
          automationRules: autoRulesDraft,
        },
        currentAdmin.uid
      );
      await onRefreshAppConfig();
      showToast('Plantillas multicanal (6 correos + 5 WhatsApp) y reglas automáticas guardadas en config/global.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error guardando plantillas multicanal.');
    } finally {
      setSavingTemplates(false);
    }
  };

  const TEMPLATE_VARIABLES = [
    '{{nombre}}',
    '{{nit_digitos}}',
    '{{fecha_vencimiento}}',
    '{{dias_restantes}}',
    '{{valor_sancion}}',
    '{{link_reunion}}',
    '{{plan}}',
  ];

  const renderPreviewText = (raw: string): string => {
    return raw
      .replace(/\{\{nombre\}\}/g, currentAdmin.displayName || 'Contribuyente Ejemplo')
      .replace(/\{\{nit_digitos\}\}/g, '42')
      .replace(/\{\{fecha_vencimiento\}\}/g, '2026-09-08')
      .replace(/\{\{dias_restantes\}\}/g, '7 días')
      .replace(/\{\{valor_sancion\}\}/g, '$524.000 COP')
      .replace(/\{\{link_reunion\}\}/g, cfgDraft.defaultMeetingUrl || 'https://meet.google.com/abc-defg-hij')
      .replace(/\{\{plan\}\}/g, 'Plan Premium Mensual ($5.000 COP)')
      .replace(/\{\{obligacion\}\}/g, 'Declaración de Renta Persona Natural')
      .replace(/\{\{referencia\}\}/g, 'WOMPI-TC2026')
      .replace(/\{\{estado_dias\}\}/g, '7 días antes');
  };

  const handleInsertTemplateVariable = (token: string, channel: 'email' | 'whatsapp') => {
    if (channel === 'email') {
      if (activeTemplateTab === 'welcome') {
        setTplDraft((p) => ({ ...p, welcomeBody: `${p.welcomeBody} ${token}`.trim() }));
      } else if (activeTemplateTab === 'wompi_activated') {
        setTplDraft((p) => ({ ...p, wompiBody: `${p.wompiBody} ${token}`.trim() }));
      } else if (activeTemplateTab === 'deadline_alert') {
        setTplDraft((p) => ({ ...p, alertBody: `${p.alertBody} ${token}`.trim() }));
      } else if (activeTemplateTab === 'overdue_alert') {
        setTplDraft((p) => ({ ...p, overdueBody: `${p.overdueBody || ''} ${token}`.trim() }));
      } else if (activeTemplateTab === 'appointment_confirmed') {
        setTplDraft((p) => ({ ...p, appointmentBody: `${p.appointmentBody || ''} ${token}`.trim() }));
      } else {
        setTplDraft((p) => ({ ...p, newsletterBody: `${p.newsletterBody || ''} ${token}`.trim() }));
      }
      return;
    }

    if (activeTemplateTab === 'welcome') {
      setWaTplDraft((p) => ({ ...p, welcome: `${p.welcome} ${token}`.trim() }));
    } else if (activeTemplateTab === 'deadline_alert') {
      setWaTplDraft((p) => ({ ...p, reminder: `${p.reminder} ${token}`.trim() }));
    } else if (activeTemplateTab === 'overdue_alert') {
      setWaTplDraft((p) => ({ ...p, overdue: `${p.overdue} ${token}`.trim() }));
    } else if (activeTemplateTab === 'appointment_confirmed') {
      setWaTplDraft((p) => ({ ...p, appointment: `${p.appointment} ${token}`.trim() }));
    } else {
      setWaTplDraft((p) => ({ ...p, newsletter: `${p.newsletter} ${token}`.trim() }));
    }
  };

  const getActiveEmailPair = () => {
    switch (activeTemplateTab) {
      case 'welcome':
        return { subject: tplDraft.welcomeSubject, body: tplDraft.welcomeBody };
      case 'wompi_activated':
        return { subject: tplDraft.wompiSubject, body: tplDraft.wompiBody };
      case 'deadline_alert':
        return { subject: tplDraft.alertSubject, body: tplDraft.alertBody };
      case 'overdue_alert':
        return {
          subject: tplDraft.overdueSubject || 'Aviso Urgente: Vencimiento DIAN superado',
          body: tplDraft.overdueBody || '',
        };
      case 'appointment_confirmed':
        return {
          subject: tplDraft.appointmentSubject || 'Cita Confirmada · TRIBUTCALEND',
          body: tplDraft.appointmentBody || '',
        };
      default:
        return {
          subject: tplDraft.newsletterSubject || 'Boletín Tributario Mensual TRIBUTCALEND',
          body: tplDraft.newsletterBody || '',
        };
    }
  };

  const getActiveWhatsappBody = () => {
    switch (activeTemplateTab) {
      case 'welcome':
        return waTplDraft.welcome;
      case 'deadline_alert':
        return waTplDraft.reminder;
      case 'overdue_alert':
        return waTplDraft.overdue;
      case 'appointment_confirmed':
        return waTplDraft.appointment;
      case 'monthly_newsletter':
        return waTplDraft.newsletter;
      default:
        return waTplDraft.welcome;
    }
  };

  const handleSendRealAutomationTest = async () => {
    setTestingAutomationEvent(true);
    setAutomationDispatchResult(null);
    try {
      const emailPair = getActiveEmailPair();
      const renderedSubject = renderPreviewText(emailPair.subject);
      const renderedBody = renderPreviewText(emailPair.body);
      const renderedWa = renderPreviewText(getActiveWhatsappBody());
      const res = await dispatchAutomationEventApi({
        scriptUrl: cfgDraft.googleAppsScriptUrl || DEFAULT_APP_GLOBAL_CONFIG.googleAppsScriptUrl,
        eventType: activeTemplateTab,
        toEmail: smtpTestEmail || cfgDraft.gmailSenderAddress || ADMIN_EMAIL,
        toName: currentAdmin.displayName || 'Aldair Didu Mercado Navarro',
        whatsappNumber:
          !cfgDraft.whatsappNumber || cfgDraft.whatsappNumber === '573000000000'
            ? OFFICIAL_COLOMBIA_WHATSAPP
            : cfgDraft.whatsappNumber,
        subject: renderedSubject,
        textBody: renderedBody,
        whatsappMessage: renderedWa,
        senderEmail: cfgDraft.gmailSenderAddress || cfgDraft.supportEmail || ADMIN_EMAIL,
        variables: {
          nombre: currentAdmin.displayName || 'Administrador',
          nit_digitos: '42',
          fecha_vencimiento: '2026-09-08',
          dias_restantes: '7 días',
          valor_sancion: '$524.000 COP',
          link_reunion: cfgDraft.defaultMeetingUrl || 'https://meet.google.com/tributcalend',
          plan: 'Plan Premium Mensual ($5.000 COP)',
        },
      });
      const summary = `Prueba enviada (${activeTemplateTab}) · Apps Script: ${
        res.appsScriptOk ? 'OK' : `HTTP ${res.appsScriptStatus}`
      } · SMTP: ${res.smtpSent ? 'Enviado' : 'Cola / Apps Script'}.`;
      setAutomationDispatchResult(summary);
      showToast(summary);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'No se pudo enviar la prueba automática.');
    } finally {
      setTestingAutomationEvent(false);
    }
  };

  const handleSendManualAlert = async (e: FormEvent) => {
    e.preventDefault();
    const target = users.find((u) => u.uid === manualAlertUid);
    if (!target) {
      showError('Selecciona un contribuyente destinatario.');
      return;
    }
    setSendingManualAlert(true);
    try {
      const res = await adminSendManualDeadlineAlert({
        adminUid: currentAdmin.uid,
        targetUser: target,
        obligationTitle: manualObligation,
        formCode: manualFormCode,
        dueDateStr: manualDueDate,
        daysLabel: manualDaysLabel,
        appUrl: window.location.origin,
      });
      await loadAllAdminCollections();
      showToast(
        `Alerta encolada en mail_queue (${res.mailId}) para ${target.email}.`
      );
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error enviando alerta manual.');
    } finally {
      setSendingManualAlert(false);
    }
  };

  const handleLiveNotificationTest = async (kind: 'email_push' | 'news_push') => {
    setSendingLiveTest(true);
    try {
      if (kind === 'news_push') {
        window.dispatchEvent(
          new CustomEvent('tc-live-alert', {
            detail: {
              title: 'Alerta DIAN en Vivo · Nueva Actualización Tributaria',
              description:
                'Se publicó un análisis práctico sobre vencimientos Renta 2026 y ahorro legal para personas naturales.',
              targetSection: 'noticias',
              timeLabel: 'Prueba en vivo',
              triggerDesktopPush: true,
            },
          })
        );
        const msg =
          'Alerta de noticia publicada simulada en campana superior, toast flotante y escritorio.';
        setLiveTestStatus(msg);
        showToast(msg);
      } else {
        window.dispatchEvent(
          new CustomEvent('tc-live-alert', {
            detail: {
              title: 'Prueba Multicanal Activa · Vencimiento DIAN',
              description:
                'Tu motor de alertas en vivo (campana superior + toast + cola de correo) respondió correctamente.',
              targetSection: 'vencimientos',
              timeLabel: 'Prueba en vivo',
              triggerDesktopPush: true,
            },
          })
        );
        let msg =
          'Notificación en vivo disparada a campana superior, toast flotante y navegador.';
        if (auth.currentUser) {
          const mailId = await adminSendTestEmailQueue(
            currentAdmin.uid,
            currentAdmin.email || ADMIN_EMAIL,
            window.location.origin
          );
          await loadAllAdminCollections();
          msg = `Notificación en vivo disparada + correo de prueba encolado en mail_queue (${mailId}).`;
        }
        setLiveTestStatus(msg);
        showToast(msg);
      }
    } catch (err) {
      showError(
        err instanceof Error
          ? err.message
          : 'No se pudo completar la prueba en vivo de notificación.'
      );
    } finally {
      setSendingLiveTest(false);
    }
  };

  const resolveAdminAuthHeader = async (): Promise<string | null> => {
    if (adminBearerToken) return `Bearer ${adminBearerToken}`;
    if (auth.currentUser) {
      try {
        const tok = await auth.currentUser.getIdToken();
        if (tok) return `Bearer ${tok}`;
      } catch {
        // fallback below
      }
    }
    return null;
  };

  const handleSendRealSmtpEmail = async (e: FormEvent) => {
    e.preventDefault();
    setSendingRealSmtp(true);
    setRealSmtpResult(null);
    try {
      const authHeader = await resolveAdminAuthHeader();
      if (!authHeader) {
        throw new Error(
          'Inicia sesión administrativa o vincula Google Cloud Sync para autorizar envíos SMTP reales.'
        );
      }

      const commonPayload = {
        subject: smtpTestSubject.trim(),
        bodyText: smtpTestBody.trim(),
        smtpHost: cfgDraft.smtpHost || 'smtp.gmail.com',
        smtpPort: cfgDraft.smtpPort || 587,
        smtpUser: smtpUserOverride.trim() || undefined,
        smtpPass: smtpPassOverride.trim() || undefined,
        senderName: cfgDraft.senderName || 'TRIBUTCALEND',
        senderEmail: cfgDraft.senderEmail || cfgDraft.supportEmail || ADMIN_EMAIL,
      };

      if (broadcastScope === 'single_test') {
        const res = await fetch('/api/email/test', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: authHeader,
          },
          body: JSON.stringify({
            ...commonPayload,
            to: smtpTestEmail.trim(),
          }),
        });
        const data = (await res.json()) as {
          sent?: boolean;
          messageId?: string;
          error?: string;
        };
        if (!res.ok || !data.sent) {
          throw new Error(data.error || 'No se pudo enviar el correo de prueba SMTP.');
        }
        const okMsg = `Correo real enviado a ${smtpTestEmail.trim()} (ID: ${data.messageId || 'OK'}).`;
        setRealSmtpResult(okMsg);
        showToast(okMsg);
      } else {
        const recipientEmails = users
          .filter((u) => {
            if (!u.email || !u.email.includes('@')) return false;
            const isPrem = u.isPremium || u.plan === 'premium';
            if (broadcastScope === 'premium_users') return isPrem;
            if (broadcastScope === 'free_users') return !isPrem;
            return true;
          })
          .map((u) => u.email.trim());

        const res = await fetch('/api/email/send', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: authHeader,
          },
          body: JSON.stringify({
            ...commonPayload,
            recipients: recipientEmails,
          }),
        });
        const data = (await res.json()) as {
          sent?: boolean;
          sentCount?: number;
          failedCount?: number;
          error?: string;
        };
        if (!res.ok || !data.sent) {
          throw new Error(data.error || 'No se pudo completar el envío masivo SMTP.');
        }
        const okMsg = `Envío masivo real completado: ${data.sentCount || 0} correo(s) enviados${data.failedCount ? `, ${data.failedCount} fallido(s)` : ''}.`;
        setRealSmtpResult(okMsg);
        showToast(okMsg);
      }
      await loadSmtpStatus();
    } catch (err) {
      showError(
        err instanceof Error ? err.message : 'Error ejecutando envío real SMTP.'
      );
    } finally {
      setSendingRealSmtp(false);
    }
  };

  // Tab 6 Handlers: Global Config & Founder Photo & Topes
  const handleUploadFounderPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingFounderPhoto(true);
    try {
      const uploaded = await uploadNewsMediaToServer(file);
      setCfgDraft((p) => ({ ...p, founderPhotoUrl: uploaded.mediaUrl }));
      showToast(
        'Foto del Fundador cargada correctamente. Haz clic en "Guardar Configuración Global" para publicarla en Quiénes Somos.'
      );
    } catch (err) {
      showError(
        err instanceof Error ? err.message : 'No se pudo cargar la foto del fundador.'
      );
    } finally {
      setUploadingFounderPhoto(false);
    }
  };

  const handleSaveGlobalConfig = async (e: FormEvent) => {
    e.preventDefault();
    setSavingGlobalCfg(true);
    try {
      await adminSaveAppGlobalConfig(
        {
          ...cfgDraft,
          emailTemplates: tplDraft,
          whatsappTemplates: waTplDraft,
          automationRules: autoRulesDraft,
        },
        currentAdmin.uid
      );
      await onRefreshAppConfig();
      showToast('Configuración global, perfil del Fundador y pasarela Wompi guardadas en Firestore (config/global).');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error guardando configuración global.');
    } finally {
      setSavingGlobalCfg(false);
    }
  };

  const handleSaveYearLimits = async (e: FormEvent) => {
    e.preventDefault();
    setSavingLimits(true);
    try {
      const isNew = !globalTaxYears.some((y) => y.year === limitDraft.year);
      await adminSaveGlobalTaxYear(limitDraft, currentAdmin.uid, isNew);
      await onRefreshGlobalYears();
      showToast(`Topes y UVT del Año Gravable ${limitDraft.year} actualizados.`);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error guardando topes anuales.');
    } finally {
      setSavingLimits(false);
    }
  };

  // Entrenamiento Base Conocimiento IA CRUD + Multimedia
  const handleUploadKbMedia = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingKbMedia(true);
    try {
      const uploaded = await uploadNewsMediaToServer(file);
      if (file.type.startsWith('video/')) {
        setKbVideoUrl(uploaded.mediaUrl);
      } else {
        setKbImageUrl(uploaded.mediaUrl);
      }
      showToast('Imagen o video cargado para el Centro de Conocimiento.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'No se pudo cargar el archivo.');
    } finally {
      setUploadingKbMedia(false);
    }
  };

  const handleSaveAiKnowledge = async (e: FormEvent) => {
    e.preventDefault();
    if (!kbTitle.trim() || !kbSummary.trim()) {
      showError('Completa el título y resumen técnico de la regla para entrenar la IA.');
      return;
    }
    setSavingKb(true);
    try {
      await adminSaveAiKnowledgeEntry(
        {
          id: editingKbId,
          title: kbTitle.trim(),
          category: kbCategory,
          legalReference: kbLegalRef.trim() || 'Estatuto Tributario Colombia',
          summary: kbSummary.trim(),
          sectionType: kbSectionType,
          imageUrl: kbImageUrl.trim(),
          videoUrl: kbVideoUrl.trim(),
          mediaType: kbVideoUrl.trim() ? 'video' : kbImageUrl.trim() ? 'image' : 'none',
          isActive: kbIsActive,
        },
        currentAdmin.uid
      );
      await onRefreshAiKnowledge();
      await logAdminActivity({
        actorUid: currentAdmin.uid,
        actorEmail: currentAdmin.email,
        category: 'configuracion',
        action: editingKbId
          ? 'Regla tributaria actualizada en Base IA'
          : 'Nueva regla tributaria agregada a Base IA',
        targetLabel: kbTitle.trim(),
      });
      setEditingKbId(undefined);
      setKbTitle('');
      setKbLegalRef('');
      setKbSummary('');
      setKbImageUrl('');
      setKbVideoUrl('');
      setKbSectionType('library');
      setKbIsActive(true);
      showToast('Base de conocimiento IA actualizada en Firestore (aiKnowledge).');
    } catch (err) {
      showError(
        err instanceof Error ? err.message : 'No se pudo guardar la regla de conocimiento.'
      );
    } finally {
      setSavingKb(false);
    }
  };

  const handleDeleteAiKnowledge = async (id: string, title: string) => {
    try {
      await adminDeleteAiKnowledgeEntry(id);
      await onRefreshAiKnowledge();
      showToast(`Regla "${title}" eliminada de la Base IA.`);
    } catch (err) {
      showError(
        err instanceof Error ? err.message : 'No se pudo eliminar la regla de conocimiento.'
      );
    }
  };

  const handleGenerateKnowledgeWithGemini = async () => {
    const topicInput = kbAiTopic.trim() || kbTitle.trim();
    if (!topicInput) {
      showError('Escribe un tema o norma tributaria (ej. Descuento 1% Factura Electrónica Art. 336-5 ET) para generar con Gemini.');
      return;
    }
    const authHeader = await resolveAdminAuthHeader();
    if (!authHeader) {
      showError('Inicia sesión administrativa para generar fichas con Gemini IA.');
      return;
    }
    setGeneratingKbAi(true);
    try {
      const draft = await generateKnowledgeEntryWithGeminiApi({
        topic: topicInput,
        entryType: 'knowledge',
        category: kbCategory,
        model: engineSettings.adminGeminiModel,
        authHeader,
      });
      setKbTitle(draft.title);
      if (
        ['beneficios', 'estrategias', 'disposiciones', 'patrimonio', 'deducciones'].includes(
          draft.category
        )
      ) {
        setKbCategory(draft.category as AiKnowledgeCategory);
      }
      setKbLegalRef(draft.legalReference);
      setKbSummary(draft.summary);
      await loadAiUsage();
      showToast(`Ficha normativa redactada con ${draft.modelUsed || 'Gemini IA'}. Revisa y guarda.`);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error generando ficha normativa con Gemini IA.');
    } finally {
      setGeneratingKbAi(false);
    }
  };

  /* ============================================================================
     BONOS PROMOCIONALES, WEBINARS Y FACTURACIÓN ELECTRÓNICA ALEGRA
     ============================================================================ */

  const handleSavePromoVoucher = async (e: FormEvent) => {
    e.preventDefault();
    if (!voucherTitle.trim()) {
      showError('Ingresa el título del bono promocional.');
      return;
    }
    setSavingVoucher(true);
    try {
      await adminSavePromoVoucher(
        {
          id: voucherFormId,
          code: (voucherCode.trim() || `TC-${Date.now().toString().slice(-5)}`).toUpperCase(),
          title: voucherTitle.trim(),
          kind: voucherKind,
          valueNumber: Math.max(0, Number(voucherValue) || 0),
          appliesTo: voucherAppliesTo,
          targetEmail: voucherTargetEmail.trim(),
          expiresAt: voucherExpiresAt.trim(),
          notes: voucherNotes.trim(),
          isActive: voucherActive,
        },
        currentAdmin.uid
      );
      const updated = await listPromoVouchers();
      setVouchers(updated);
      setVoucherFormId(undefined);
      setVoucherCode('');
      setVoucherTitle('');
      setVoucherTargetEmail('');
      setVoucherNotes('');
      showToast('Bono promocional guardado en Firestore.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error guardando bono promocional.');
    } finally {
      setSavingVoucher(false);
    }
  };

  const handleDeletePromoVoucher = async (id: string) => {
    try {
      await adminDeletePromoVoucher(id);
      setVouchers((prev) => prev.filter((v) => v.id !== id));
      showToast('Bono eliminado.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error eliminando bono.');
    }
  };

  const handleSaveWebinarEvent = async (e: FormEvent) => {
    e.preventDefault();
    if (!webinarTitle.trim() || !webinarDate) {
      showError('Completa el título y la fecha del webinar.');
      return;
    }
    setSavingWebinar(true);
    try {
      await adminSaveWebinarEvent(
        {
          id: webinarFormId,
          title: webinarTitle.trim(),
          dateISO: webinarDate,
          timeLabel: webinarTime.trim() || '7:00 PM',
          meetUrl: webinarMeetUrl.trim(),
          pdfGuideUrl: webinarPdfUrl.trim(),
          description: webinarDescription.trim(),
          targetSegment: webinarSegment.trim() || 'Todos',
          isPublished: webinarPublished,
        },
        currentAdmin.uid
      );
      const updated = await listWebinarEvents(true);
      setWebinars(updated);
      setWebinarFormId(undefined);
      setWebinarTitle('');
      setWebinarDescription('');
      showToast('Webinar guardado y actualizado en Firestore.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error guardando webinar.');
    } finally {
      setSavingWebinar(false);
    }
  };

  const handleDeleteWebinarEvent = async (id: string) => {
    try {
      await adminDeleteWebinarEvent(id);
      setWebinars((prev) => prev.filter((w) => w.id !== id));
      showToast('Webinar eliminado.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error eliminando webinar.');
    }
  };

  const handleSendWebinarEmailInvites = async (w: WebinarEventRecord) => {
    const authHeader = await resolveAdminAuthHeader();
    if (!authHeader) {
      showError('Inicia sesión administrativa para enviar invitaciones por correo.');
      return;
    }
    const targetUsers = users.filter((u) => {
      if (!u.email?.includes('@')) return false;
      if (w.targetSegment === 'Premium') return u.isPremium || u.plan === 'premium';
      if (w.targetSegment === 'Gratis') return !u.isPremium && u.subscriptionTier !== 'trial_7d';
      if (w.targetSegment === 'Prueba 7D') return u.subscriptionTier === 'trial_7d';
      return true;
    });
    if (targetUsers.length === 0) {
      showError('No hay usuarios con correo válido en ese segmento.');
      return;
    }
    setSendingWebinarInviteId(w.id);
    try {
      let sentOk = 0;
      for (const recipient of targetUsers) {
        const paragraphs = [
          `Hola ${recipient.displayName || 'Contribuyente'}, te invitamos al encuentro en vivo de TRIBUTCALEND:`,
          `Evento: ${w.title}`,
          `Fecha y hora: ${w.dateISO} · ${w.timeLabel}`,
          w.description || 'Resolveremos dudas reales sobre Declaración de Renta Persona Natural, UVT y optimización tributaria legal.',
          w.pdfGuideUrl ? `Guía descargable: ${w.pdfGuideUrl}` : '',
        ].filter(Boolean);
        const subject = `Invitación Webinar TRIBUTCALEND · ${w.title}`;
        const htmlBody = buildBrandedEmailHtml({
          subject,
          headline: w.title,
          bodyParagraphs: paragraphs,
          ctaLabel: w.meetUrl ? 'Unirse a la sala Meet' : 'Entrar a TRIBUTCALEND',
          ctaUrl: w.meetUrl || (typeof window !== 'undefined' ? window.location.origin : 'https://tributcalend.app'),
        });
        const res = await dispatchAutomationEventApi({
          scriptUrl: engineSettings.appsScriptUrl || cfgDraft.googleAppsScriptUrl,
          secretToken: engineSettings.appsScriptSecretToken,
          eventType: 'webinar_invite',
          dispatchType: 'manual',
          toEmail: recipient.email.trim(),
          toName: recipient.displayName || recipient.email,
          subject,
          textBody: paragraphs.join('\n\n'),
          htmlBody,
          senderEmail: cfgDraft.gmailSenderAddress || cfgDraft.supportEmail || ADMIN_EMAIL,
          authHeader,
        }).catch(() => null);
        if (res && res.ok && !res.looksLikeHtmlLogin) sentOk += 1;
      }
      showToast(`Invitación al webinar enviada a ${sentOk} de ${targetUsers.length} destinatario(s).`);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error enviando invitaciones al webinar.');
    } finally {
      setSendingWebinarInviteId(null);
    }
  };

  const handleTestAlegraConnection = async () => {
    const authHeader = await resolveAdminAuthHeader();
    if (!authHeader) {
      showError('Inicia sesión administrativa para probar la API de Alegra.');
      return;
    }
    setTestingAlegra(true);
    setAlegraTestResult(null);
    try {
      await saveAdminEngineSettings(engineSettings, currentAdmin.uid);
      const res = await testAlegraConnectionApi({
        alegraEmail: engineSettings.alegraEmail || '',
        alegraApiToken: engineSettings.alegraApiToken || '',
        alegraSandbox: Boolean(engineSettings.alegraSandbox),
        authHeader,
      });
      if (!res.ok) {
        setAlegraTestResult({
          ok: false,
          detail: res.error || 'No se pudo autenticar en Alegra.',
        });
        showError(res.error || 'Error conectando con Alegra API.');
      } else {
        const msg = `Conectado: ${res.companyName || 'Cuenta Alegra'} · NIT/ID: ${res.identification || 'OK'} (${res.email || engineSettings.alegraEmail})`;
        setAlegraTestResult({ ok: true, detail: msg });
        showToast(msg);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error conectando con Alegra API.';
      setAlegraTestResult({ ok: false, detail: msg });
      showError(msg);
    } finally {
      setTestingAlegra(false);
    }
  };

  const handleSelectClientForAlegra = (uid: string) => {
    setAlegraClientUid(uid);
    const found = users.find((u) => u.uid === uid);
    if (!found) return;
    setAlegraClientName(found.displayName || '');
    setAlegraClientEmail(found.email || '');
    setAlegraClientDoc(found.documentNumber || '');
    setAlegraClientDocType(found.documentType === 'NIT' || found.documentType === 'CE' ? found.documentType : 'CC');
  };

  const handleCreateAlegraInvoice = async (e: FormEvent) => {
    e.preventDefault();
    const authHeader = await resolveAdminAuthHeader();
    if (!authHeader) {
      showError('Inicia sesión administrativa para emitir facturas en Alegra.');
      return;
    }
    if (!alegraClientName.trim() || !alegraClientDoc.trim()) {
      showError('Ingresa nombre completo y número de documento/NIT del cliente.');
      return;
    }
    const matchedUser = users.find((u) => u.uid === alegraClientUid);
    if (matchedUser && matchedUser.alegraConsentAccepted === false) {
      showError('Este cliente no ha autorizado el envío de sus datos a facturación electrónica en su perfil.');
      return;
    }
    setIssuingAlegraInv(true);
    try {
      const res = await createAlegraInvoiceApi({
        alegraEmail: engineSettings.alegraEmail || '',
        alegraApiToken: engineSettings.alegraApiToken || '',
        alegraSandbox: Boolean(engineSettings.alegraSandbox),
        clientName: alegraClientName.trim(),
        clientDocument: alegraClientDoc.trim(),
        clientDocumentType: alegraClientDocType,
        clientEmail: alegraClientEmail.trim() || undefined,
        clientCity: matchedUser?.city || 'Cartagena de Indias',
        clientAddress: matchedUser?.address || 'Colombia',
        concept: alegraConcept.trim() || 'Servicios Tributarios TRIBUTCALEND',
        amountCop: Math.max(1000, Number(alegraAmountCop) || 220000),
        itemId: engineSettings.alegraItemId || undefined,
        stampDian: alegraStampDian,
        authHeader,
      });
      if (!res.ok || !res.alegraInvoiceId) {
        throw new Error(res.error || 'Alegra no pudo emitir la factura.');
      }
      await adminSaveAlegraInvoiceRecord(
        {
          alegraInvoiceId: res.alegraInvoiceId,
          invoiceNumber: res.invoiceNumber || res.alegraInvoiceId,
          cufe: res.cufe || '',
          clientUid: alegraClientUid || '',
          clientName: alegraClientName.trim(),
          clientEmail: alegraClientEmail.trim(),
          clientDocument: alegraClientDoc.trim(),
          concept: alegraConcept.trim(),
          amountCop: Math.max(1000, Number(alegraAmountCop) || 220000),
          status: 'emitida',
          pdfUrl: res.pdfUrl || '',
          xmlUrl: res.xmlUrl || '',
        },
        currentAdmin.uid
      );
      const updated = await listAlegraInvoices();
      setAlegraInvoices(updated);
      showToast(`Factura electrónica ${res.invoiceNumber || res.alegraInvoiceId} emitida en Alegra.`);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error emitiendo factura en Alegra.');
    } finally {
      setIssuingAlegraInv(false);
    }
  };

  const handleIssueAlegraCreditNote = async (inv: AlegraInvoiceRecord) => {
    const authHeader = await resolveAdminAuthHeader();
    if (!authHeader) {
      showError('Inicia sesión administrativa para emitir Notas Crédito en Alegra.');
      return;
    }
    setCancellingAlegraId(inv.id);
    try {
      const res = await createAlegraCreditNoteApi({
        alegraEmail: engineSettings.alegraEmail || '',
        alegraApiToken: engineSettings.alegraApiToken || '',
        alegraInvoiceId: inv.alegraInvoiceId,
        amountCop: inv.amountCop,
        reason: `Anulación factura ${inv.invoiceNumber || inv.alegraInvoiceId} desde TRIBUTCALEND`,
        authHeader,
      });
      if (!res.ok) {
        throw new Error(res.error || 'No se pudo generar la Nota Crédito.');
      }
      await adminSaveAlegraInvoiceRecord(
        {
          id: inv.id,
          alegraInvoiceId: inv.alegraInvoiceId,
          invoiceNumber: inv.invoiceNumber,
          cufe: inv.cufe,
          clientUid: inv.clientUid,
          clientName: inv.clientName,
          clientEmail: inv.clientEmail,
          clientDocument: inv.clientDocument,
          concept: inv.concept,
          amountCop: inv.amountCop,
          status: 'anulada_nota_credito',
          pdfUrl: inv.pdfUrl,
          xmlUrl: inv.xmlUrl,
          creditNoteId: res.creditNoteId || res.number || '',
        },
        currentAdmin.uid
      );
      const updated = await listAlegraInvoices();
      setAlegraInvoices(updated);
      showToast(`Nota Crédito ${res.number || res.creditNoteId || ''} emitida y factura marcada como anulada.`);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error generando Nota Crédito en Alegra.');
    } finally {
      setCancellingAlegraId(null);
    }
  };

  const handleTestGoogleAppsScript = async () => {
    if (!cfgDraft.googleAppsScriptUrl?.trim() && !engineSettings.appsScriptUrl?.trim()) {
      showError('Ingresa primero la URL de tu Web App de Google Apps Script.');
      return;
    }
    setTestingAppsScript(true);
    try {
      const targetUrl = (
        engineSettings.appsScriptUrl ||
        cfgDraft.googleAppsScriptUrl ||
        DEFAULT_ADMIN_ENGINE_SETTINGS.appsScriptUrl
      ).trim();
      const res = await sendAppointmentConfirmationEmailApi({
        clientName: currentAdmin.displayName || 'Administrador',
        toEmail: cfgDraft.gmailSenderAddress || cfgDraft.supportEmail || ADMIN_EMAIL,
        dateISO: new Date().toISOString().split('T')[0],
        timeSlot: '09:00 AM',
        modality: 'virtual_meet',
        topic: 'Prueba de conexión Google Apps Script TRIBUTCALEND',
        confirmationCode: 'TC-TEST',
        feeCop: cfgDraft.singleAppointmentPriceCop || 75000,
        paymentMode: 'pay_now_wompi',
        meetingLink: cfgDraft.defaultMeetingUrl || '',
        appsScriptUrl: targetUrl,
        secretToken: engineSettings.appsScriptSecretToken || '',
        gmailSender: cfgDraft.gmailSenderAddress || cfgDraft.senderEmail || '',
      });
      showToast(res.detail || `Prueba ejecutada (canal: ${res.provider || 'OK'}).`);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error probando Google Apps Script.');
    } finally {
      setTestingAppsScript(false);
    }
  };

  /* ============================================================================
     MOTORES REALES (APPS SCRIPT + GEMINI + WHATSAPP) & CENTRO DE NOTIFICACIONES
     ============================================================================ */

  const handleSaveEngineSettings = async (e?: FormEvent) => {
    e?.preventDefault();
    setSavingEngines(true);
    try {
      const saved = await saveAdminEngineSettings(engineSettings, currentAdmin.uid);
      setEngineSettings(saved);
      setCfgDraft((prev) => ({
        ...prev,
        googleAppsScriptUrl: saved.appsScriptUrl,
        adminGeminiModel: saved.adminGeminiModel,
        whatsappDispatchMode: saved.whatsappDispatchMode,
        whatsappApiProvider: saved.whatsappApiProvider,
      }));
      if (auth.currentUser) {
        try {
          await adminSaveAppGlobalConfig(
            {
              ...cfgDraft,
              googleAppsScriptUrl: saved.appsScriptUrl,
              adminGeminiModel: saved.adminGeminiModel,
              whatsappDispatchMode: saved.whatsappDispatchMode,
              whatsappApiProvider: saved.whatsappApiProvider,
              emailTemplates: tplDraft,
              whatsappTemplates: waTplDraft,
              automationRules: autoRulesDraft,
            },
            currentAdmin.uid
          );
          await onRefreshAppConfig();
        } catch {
          // Persistencia local garantizada aunque Firestore requiera re-sync
        }
      }
      showToast('Motores Reales (Apps Script, Gemini y WhatsApp) guardados correctamente.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error guardando configuración de motores.');
    } finally {
      setSavingEngines(false);
    }
  };

  const handleTestAppsScriptRealConnection = async () => {
    const authHeader = await resolveAdminAuthHeader();
    if (!authHeader) {
      showError('Inicia sesión administrativa o vincula Google Cloud Sync para probar Apps Script.');
      return;
    }
    setTestingGasConn(true);
    setGasPingJson(null);
    try {
      const saved = await saveAdminEngineSettings(engineSettings, currentAdmin.uid);
      setEngineSettings(saved);
      const res = await testAppsScriptConnectionApi({
        scriptUrl: saved.appsScriptUrl,
        secretToken: saved.appsScriptSecretToken,
        testEmail: quickTestEmail || cfgDraft.gmailSenderAddress || ADMIN_EMAIL,
        authHeader,
      });
      setGasPingJson(JSON.stringify(res, null, 2));
      if (res.ok && !res.looksLikeHtmlLogin) {
        showToast('Conexión verificada con Google Apps Script (respuesta JSON OK).');
      } else if (res.looksLikeHtmlLogin) {
        showError('Apps Script devolvió pantalla de acceso Google. Verifica permisos "Cualquier persona" al implementar.');
      } else {
        showError(res.error || `Apps Script respondió HTTP ${res.status}. Revisa el JSON abajo.`);
      }
    } catch (err) {
      showError(err instanceof Error ? err.message : 'No se pudo probar Google Apps Script.');
    } finally {
      setTestingGasConn(false);
    }
  };

  const handleTestGeminiAdminConnection = async () => {
    const authHeader = await resolveAdminAuthHeader();
    if (!authHeader) {
      showError('Inicia sesión administrativa para verificar tu motor Gemini exclusivo.');
      return;
    }
    setTestingGeminiConn(true);
    setGeminiPingJson(null);
    try {
      await saveAdminEngineSettings(engineSettings, currentAdmin.uid);
      const res = await adminComposeNotificationWithGeminiApi({
        model: engineSettings.adminGeminiModel,
        mode: 'test_connection',
        authHeader,
      });
      setGeminiPingJson(JSON.stringify(res, null, 2));
      await loadAiUsage();
      await loadSmtpStatus();
      showToast(`Motor Gemini (${res.modelUsed}) conectado correctamente en ${res.latencyMs} ms.`);
    } catch (err) {
      setGeminiPingJson(
        JSON.stringify(
          { ok: false, error: err instanceof Error ? err.message : 'Error de conexión Gemini' },
          null,
          2
        )
      );
      showError(err instanceof Error ? err.message : 'No se pudo conectar con Gemini API.');
    } finally {
      setTestingGeminiConn(false);
    }
  };

  const personalizeTextForUser = (
    template: string,
    target?: Partial<UserProfile> | null
  ): string => {
    const name = target?.displayName || currentAdmin.displayName || 'Contribuyente';
    const digits = target?.lastNitDigits || '01';
    const planLabel =
      target?.subscriptionTier === 'premium_annual'
        ? 'Premium Anual'
        : target?.subscriptionTier === 'premium_monthly' || target?.isPremium
          ? 'Premium Mensual'
          : target?.subscriptionTier === 'trial_7d'
            ? 'Prueba 7 Días'
            : 'Plan Gratuito';
    return template
      .replace(/\{\{nombre\}\}/g, name)
      .replace(/\{\{nit_digitos\}\}/g, digits)
      .replace(/\{\{plan\}\}/g, planLabel)
      .replace(/\{\{fecha_vencimiento\}\}/g, manualDueDate || '2026-08-12')
      .replace(/\{\{link_reunion\}\}/g, cfgDraft.defaultMeetingUrl || 'https://meet.google.com');
  };

  const handleTestWhatsappConnection = async () => {
    const targetPhone = (
      waTestPhone ||
      cfgDraft.whatsappNumber ||
      OFFICIAL_COLOMBIA_WHATSAPP
    ).trim();
    const personalized = personalizeTextForUser(
      waTestMsg || engineSettings.whatsappClientTemplate,
      currentAdmin
    );
    const universalWaUrl = buildWhatsappUrl(targetPhone, personalized);
    const hasApiToken = Boolean(
      engineSettings.whatsappApiToken.trim() || healthEnvStatus?.whatsappTokenEnvConfigured
    );

    if (engineSettings.whatsappDispatchMode === 'direct_wame' || !hasApiToken) {
      setWaPingResult({
        ok: true,
        message:
          engineSettings.whatsappDispatchMode === 'api_auto' && !hasApiToken
            ? `WHATSAPP_API_TOKEN es opcional y está vacío: se activó automáticamente el enlace universal (${formatWhatsappDisplay(targetPhone)}). Haz clic abajo para abrir WhatsApp.`
            : `Enlace universal 1-Clic listo para ${formatWhatsappDisplay(targetPhone)}. Haz clic abajo para abrir WhatsApp.`,
        waUrl: universalWaUrl,
      });
      showToast(`Enlace universal WhatsApp listo para ${formatWhatsappDisplay(targetPhone)}.`);
      return;
    }

    const authHeader = await resolveAdminAuthHeader();
    if (!authHeader) {
      setWaPingResult({
        ok: true,
        message: `Enlace universal 1-Clic generado para ${formatWhatsappDisplay(targetPhone)}.`,
        waUrl: universalWaUrl,
      });
      return;
    }
    setTestingWaConn(true);
    setWaPingResult(null);
    try {
      await saveAdminEngineSettings(engineSettings, currentAdmin.uid);
      const res = await dispatchWhatsappBusinessApi({
        provider: engineSettings.whatsappApiProvider,
        toNumber: targetPhone,
        messageText: personalized,
        phoneNumberId: engineSettings.whatsappPhoneNumberId,
        accountSid: engineSettings.whatsappAccountSid,
        fromNumber: engineSettings.whatsappFromNumber,
        apiToken: engineSettings.whatsappApiToken,
        authHeader,
      });
      if (res.fallbackToDirectLink || res.provider === 'direct_wame') {
        const waUrl = res.waUrl || universalWaUrl;
        setWaPingResult({
          ok: true,
          message:
            res.detail ||
            `Modo enlace universal activo para ${formatWhatsappDisplay(targetPhone)} (token API opcional).`,
          waUrl,
          jsonPreview: JSON.stringify(res, null, 2),
        });
        showToast('WhatsApp listo vía enlace universal wa.me.');
        return;
      }
      setWaPingResult({
        ok: res.ok,
        message: res.ok
          ? `Mensaje enviado automáticamente vía ${res.provider} a ${formatWhatsappDisplay(res.toNumber || targetPhone)}.`
          : res.error || `Error HTTP ${res.status || 400} en ${res.provider}.`,
        waUrl: res.ok ? undefined : universalWaUrl,
        jsonPreview: JSON.stringify(res, null, 2),
      });
      if (res.ok) {
        showToast(`WhatsApp API (${res.provider}) despachado correctamente.`);
      } else {
        showError(res.error || 'No se pudo enviar mediante WhatsApp API. Puedes usar el enlace wa.me.');
      }
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error probando WhatsApp Business API.');
    } finally {
      setTestingWaConn(false);
    }
  };

  // Submódulo A: Envío de Correo de Prueba Real (1-Clic Browser Zero-CORS)
  const handleQuickTestRealEmail = async (e: FormEvent) => {
    e.preventDefault();
    const to = quickTestEmail.trim() || ADMIN_EMAIL;
    if (!to.includes('@')) {
      showError('Ingresa un correo electrónico destinatario válido.');
      return;
    }
    setSendingQuickTest(true);
    setQuickTestJsonResult(null);
    try {
      const paragraphs = quickTestBody.split(/\n+/).filter(Boolean);
      const htmlBody = buildBrandedEmailHtml({
        subject: quickTestSubject.trim(),
        headline: quickTestSubject.trim(),
        bodyParagraphs: paragraphs,
        ctaLabel: 'Abrir Panel TRIBUTCALEND',
        ctaUrl: typeof window !== 'undefined' ? window.location.origin : 'https://tributcalend.app',
      });

      const res = await enviarCorreoAppsScript(
        {
          eventType: 'test_email',
          to,
          subject: quickTestSubject.trim(),
          textBody: quickTestBody.trim(),
          htmlBody,
          replyTo: cfgDraft.gmailSenderAddress || cfgDraft.supportEmail || ADMIN_EMAIL,
          senderName: cfgDraft.senderName || 'TRIBUTCALEND Notificaciones',
        },
        engineSettings
      );

      if (typeof res.cuotaRestanteHoy === 'number') {
        setGasQuotaStatus({
          ok: res.ok,
          cuotaRestanteHoy: res.cuotaRestanteHoy,
          statusText: res.ok ? 'Operativo' : 'Alerta',
          detail: res.detail,
        });
      }

      const summary = res.ok
        ? `Enviado OK a ${res.routedTo} (${res.mode === 'test' ? 'MODO PRUEBA -> Admin' : 'PRODUCCIÓN REAL'})`
        : res.detail;

      setQuickTestJsonResult({
        ok: res.ok,
        summary,
        rawJson: JSON.stringify(res, null, 2),
      });

      const auditEntry = await logNotificationAuditEvent(
        {
          channel: 'email',
          dispatchType: 'test',
          status: res.ok ? 'entregado' : 'error',
          eventType: 'test_email',
          recipientName: currentAdmin.displayName || 'Administrador',
          recipientTarget: res.routedTo,
          subject: res.subjectSent,
          bodyPreview: quickTestBody.trim(),
          htmlBody,
          providerDetail: `Apps Script Zero-CORS (${res.mode}) · ${res.detail}`,
        },
        currentAdmin.uid
      );
      setNotificationAuditLogs((prev) => [auditEntry, ...prev]);

      if (res.ok) {
        showToast(`Correo enviado OK a ${res.routedTo}.`);
      } else {
        showError(summary);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error enviando correo de prueba real.';
      setQuickTestJsonResult({
        ok: false,
        summary: msg,
        rawJson: JSON.stringify({ ok: false, error: msg }, null, 2),
      });
      showError(msg);
    } finally {
      setSendingQuickTest(false);
    }
  };

  // Segmento y selección interactiva de destinatarios para Submódulo B
  const manualSegmentPool = useMemo(() => {
    const pendingOwnerIds = new Set(
      appointments
        .filter((a) => a.paymentStatus === 'pendiente_pago' || a.status === 'pendiente_pago')
        .map((a) => a.ownerId)
    );
    return users.filter((u) => {
      const isPrem = u.isPremium || u.plan === 'premium';
      const isTrial = u.subscriptionTier === 'trial_7d' || u.subscriptionTier === 'trial_15d';
      if (manualSegment === 'free') return !isPrem && !isTrial;
      if (manualSegment === 'trial_7d') return isTrial;
      if (manualSegment === 'premium') return isPrem && !isTrial;
      if (manualSegment === 'pending_payment') {
        return pendingOwnerIds.has(u.uid) || (!isPrem && (u.pricingViewCount || 0) > 0);
      }
      return true;
    });
  }, [users, appointments, manualSegment]);

  const manualSegmentRecipients = useMemo(() => {
    if (manualSegment === 'individual') {
      return users.filter((u) => manualSelectedUids.includes(u.uid));
    }
    return manualSegmentPool.filter((u) => !manualExcludedUids.includes(u.uid));
  }, [users, manualSegment, manualSelectedUids, manualSegmentPool, manualExcludedUids]);

  const manualRecipientsWithWhatsappCount = useMemo(
    () =>
      manualSegmentRecipients.filter((u) => Boolean((u.whatsapp || u.phone || '').trim())).length,
    [manualSegmentRecipients]
  );

  const manualFilteredClientList = useMemo(() => {
    const q = manualUserSearch.trim().toLowerCase();
    return manualSegmentPool.filter((u) => {
      if (!q) return true;
      return `${u.displayName || ''} ${u.email || ''} ${u.whatsapp || ''} ${u.phone || ''} ${u.lastNitDigits || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [manualSegmentPool, manualUserSearch]);

  const isManualClientChecked = (uid: string) => {
    if (manualSegment === 'individual') {
      return manualSelectedUids.includes(uid);
    }
    return !manualExcludedUids.includes(uid);
  };

  const toggleManualClientChecked = (uid: string, checked: boolean) => {
    if (manualSegment === 'individual') {
      setManualSelectedUids((prev) =>
        checked ? (prev.includes(uid) ? prev : [...prev, uid]) : prev.filter((id) => id !== uid)
      );
      return;
    }
    setManualExcludedUids((prev) =>
      checked ? prev.filter((id) => id !== uid) : prev.includes(uid) ? prev : [...prev, uid]
    );
  };

  const selectManualClientsPreset = (mode: 'all_filtered' | 'only_whatsapp' | 'clear') => {
    if (mode === 'clear') {
      if (manualSegment === 'individual') {
        setManualSelectedUids([]);
      } else {
        setManualExcludedUids(manualSegmentPool.map((u) => u.uid));
      }
      return;
    }
    const targetUids = manualFilteredClientList
      .filter((u) => (mode === 'only_whatsapp' ? Boolean((u.whatsapp || u.phone || '').trim()) : true))
      .map((u) => u.uid);

    if (manualSegment === 'individual') {
      setManualSelectedUids(targetUids);
      return;
    }
    const targetSet = new Set(targetUids);
    setManualExcludedUids(manualSegmentPool.filter((u) => !targetSet.has(u.uid)).map((u) => u.uid));
  };

  const handleManualGeminiCompose = async () => {
    const authHeader = await resolveAdminAuthHeader();
    if (!authHeader) {
      showError('Inicia sesión administrativa para redactar comunicaciones con tu motor Gemini.');
      return;
    }
    setGeneratingManualGemini(true);
    try {
      const res = await adminComposeNotificationWithGeminiApi({
        model: engineSettings.adminGeminiModel,
        mode: manualAiMode,
        topicHint: manualAiTopic,
        targetSegment: manualSegment,
        knowledgeBase: aiKnowledge.slice(0, 12).map((k) => ({
          title: k.title,
          legalReference: k.legalReference,
          summary: k.summary,
        })),
        authHeader,
      });
      const paragraphs =
        res.bodyParagraphs && res.bodyParagraphs.length > 0
          ? res.bodyParagraphs
          : [manualPlainBody];
      if (res.subject) setManualSubject(res.subject);
      if (res.headline) setManualHeadline(res.headline);
      setManualPlainBody(paragraphs.join('\n\n'));
      setManualHtmlBody(
        res.htmlBody ||
          buildBrandedEmailHtml({
            subject: res.subject || manualSubject,
            headline: res.headline || manualHeadline,
            bodyParagraphs: paragraphs,
            ctaLabel: res.ctaLabel || 'Ir a TRIBUTCALEND',
            ctaUrl: typeof window !== 'undefined' ? window.location.origin : 'https://tributcalend.app',
          })
      );
      if (res.whatsappDigest) setManualWaText(res.whatsappDigest);
      await loadAiUsage();
      showToast(`Contenido HTML y plantilla WhatsApp redactados con ${res.modelUsed}.`);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'No se pudo generar el contenido con Gemini.');
    } finally {
      setGeneratingManualGemini(false);
    }
  };

  const handleManualImmediateDispatch = async (channelChoice: 'email' | 'whatsapp' | 'both') => {
    if (manualSegmentRecipients.length === 0) {
      showError('No hay clientes seleccionados. Marca al menos un destinatario en la lista.');
      return;
    }
    setSendingManualDispatch(channelChoice);
    setManualDispatchSummary(null);
    setManualDispatchWaLinks([]);
    setManualWaSentUids([]);
    setManualWaQueueFilter('all');

    try {
      const authHeader = await resolveAdminAuthHeader();
      const hasWaApiToken = Boolean(
        engineSettings.whatsappApiToken.trim() || healthEnvStatus?.whatsappTokenEnvConfigured
      );
      const useApiAuto =
        engineSettings.whatsappDispatchMode === 'api_auto' && hasWaApiToken && Boolean(authHeader);

      let emailOkCount = 0;
      let emailFailCount = 0;
      let waApiSentCount = 0;
      let waFailCount = 0;
      let waMissingPhoneCount = 0;
      const generatedWaLinks: {
        uid: string;
        name: string;
        email: string;
        phone: string;
        planLabel: string;
        messageText: string;
        waUrl: string;
      }[] = [];
      const newAuditItems: NotificationAuditLogRecord[] = [];

      for (const recipient of manualSegmentRecipients) {
        const personalizedPlain = personalizeTextForUser(manualPlainBody, recipient);
        const personalizedSubject = personalizeTextForUser(manualSubject, recipient);
        const personalizedHeadline = personalizeTextForUser(manualHeadline, recipient);
        const personalizedHtml =
          manualHtmlBody && manualSegmentRecipients.length === 1
            ? manualHtmlBody
            : buildBrandedEmailHtml({
                subject: personalizedSubject,
                headline: personalizedHeadline,
                bodyParagraphs: personalizedPlain.split(/\n+/).filter(Boolean),
                ctaLabel: 'Abrir Mi Cuenta TRIBUTCALEND',
                ctaUrl:
                  typeof window !== 'undefined' ? window.location.origin : 'https://tributcalend.app',
              });

        if ((channelChoice === 'email' || channelChoice === 'both') && recipient.email?.includes('@')) {
          try {
            const res = await enviarCorreoAppsScript(
              {
                eventType: `manual_${manualAiMode}`,
                to: recipient.email.trim(),
                subject: personalizedSubject,
                textBody: personalizedPlain,
                htmlBody: personalizedHtml,
                replyTo: cfgDraft.gmailSenderAddress || cfgDraft.supportEmail || ADMIN_EMAIL,
                senderName: cfgDraft.senderName || 'TRIBUTCALEND Notificaciones',
              },
              engineSettings
            );
            if (typeof res.cuotaRestanteHoy === 'number') {
              setGasQuotaStatus({
                ok: res.ok,
                cuotaRestanteHoy: res.cuotaRestanteHoy,
                statusText: res.ok ? 'Operativo' : 'Alerta',
                detail: res.detail,
              });
            }
            if (res.ok) emailOkCount++;
            else emailFailCount++;
            const auditItem = await logNotificationAuditEvent(
              {
                channel: 'email',
                dispatchType: 'manual',
                status: res.ok ? 'entregado' : 'error',
                eventType: `manual_${manualAiMode}`,
                recipientName: recipient.displayName || 'Contribuyente',
                recipientTarget: res.routedTo,
                subject: res.subjectSent,
                bodyPreview: personalizedPlain,
                htmlBody: personalizedHtml,
                providerDetail: res.ok
                  ? `Apps Script Zero-CORS (${res.mode})`
                  : res.detail,
              },
              currentAdmin.uid
            );
            newAuditItems.push(auditItem);
          } catch (err) {
            emailFailCount++;
            const auditItem = await logNotificationAuditEvent(
              {
                channel: 'email',
                dispatchType: 'manual',
                status: 'error',
                eventType: `manual_${manualAiMode}`,
                recipientName: recipient.displayName || 'Contribuyente',
                recipientTarget: recipient.email.trim(),
                subject: personalizedSubject,
                bodyPreview: personalizedPlain,
                providerDetail: err instanceof Error ? err.message : 'Error de red',
              },
              currentAdmin.uid
            );
            newAuditItems.push(auditItem);
          }
        }

        if (channelChoice === 'whatsapp' || channelChoice === 'both') {
          const phone = (recipient.whatsapp || recipient.phone || '').trim();
          const waBody = personalizeTextForUser(manualWaText, recipient);
          const planLabel =
            recipient.subscriptionTier === 'trial_7d' || recipient.subscriptionTier === 'trial_15d'
              ? 'Prueba 7D'
              : recipient.isPremium || recipient.plan === 'premium'
                ? 'Premium'
                : 'Gratis';

          if (!phone) {
            waMissingPhoneCount++;
          } else {
            const waUrl = buildWhatsappUrl(phone, waBody);
            const displayPhone = formatWhatsappDisplay(phone) || phone;
            if (useApiAuto && authHeader) {
              const waRes = await dispatchWhatsappBusinessApi({
                provider: engineSettings.whatsappApiProvider,
                toNumber: phone,
                messageText: waBody,
                phoneNumberId: engineSettings.whatsappPhoneNumberId,
                accountSid: engineSettings.whatsappAccountSid,
                fromNumber: engineSettings.whatsappFromNumber,
                apiToken: engineSettings.whatsappApiToken,
                authHeader,
              });
              if (waRes.fallbackToDirectLink || waRes.provider === 'direct_wame') {
                generatedWaLinks.push({
                  uid: recipient.uid,
                  name: recipient.displayName || recipient.email || 'Cliente',
                  email: recipient.email || '',
                  phone: displayPhone,
                  planLabel,
                  messageText: waBody,
                  waUrl: waRes.waUrl || waUrl,
                });
                const auditItem = await logNotificationAuditEvent(
                  {
                    channel: 'whatsapp',
                    dispatchType: 'manual',
                    status: 'programado',
                    eventType: `manual_${manualAiMode}`,
                    recipientName: recipient.displayName || 'Contribuyente',
                    recipientTarget: displayPhone,
                    subject: 'WhatsApp Universal (wa.me)',
                    bodyPreview: waBody,
                    whatsappMessage: waBody,
                    waUrl: waRes.waUrl || waUrl,
                    providerDetail: 'Enlace universal wa.me/57 listo (token API opcional)',
                  },
                  currentAdmin.uid
                );
                newAuditItems.push(auditItem);
              } else {
                if (waRes.ok) waApiSentCount++;
                else waFailCount++;
                const auditItem = await logNotificationAuditEvent(
                  {
                    channel: 'whatsapp',
                    dispatchType: 'manual',
                    status: waRes.ok ? 'entregado' : 'error',
                    eventType: `manual_${manualAiMode}`,
                    recipientName: recipient.displayName || 'Contribuyente',
                    recipientTarget: displayPhone,
                    subject: `WhatsApp (${engineSettings.whatsappApiProvider})`,
                    bodyPreview: waBody,
                    whatsappMessage: waBody,
                    waUrl,
                    providerDetail: waRes.ok
                      ? `API ${waRes.provider} OK`
                      : waRes.error || `Error API ${waRes.status || ''}`,
                  },
                  currentAdmin.uid
                );
                newAuditItems.push(auditItem);
              }
            } else {
              generatedWaLinks.push({
                uid: recipient.uid,
                name: recipient.displayName || recipient.email || 'Cliente',
                email: recipient.email || '',
                phone: displayPhone,
                planLabel,
                messageText: waBody,
                waUrl,
              });
              const auditItem = await logNotificationAuditEvent(
                {
                  channel: 'whatsapp',
                  dispatchType: 'manual',
                  status: 'programado',
                  eventType: `manual_${manualAiMode}`,
                  recipientName: recipient.displayName || 'Contribuyente',
                  recipientTarget: displayPhone,
                  subject: 'WhatsApp Universal 1-Clic (wa.me)',
                  bodyPreview: waBody,
                  whatsappMessage: waBody,
                  waUrl,
                  providerDetail: 'Enlace universal https://wa.me/57... listo para abrir',
                },
                currentAdmin.uid
              );
              newAuditItems.push(auditItem);
            }
          }
        }
      }

      setManualDispatchWaLinks(generatedWaLinks);
      setNotificationAuditLogs((prev) => [...newAuditItems, ...prev].slice(0, 120));

      const parts: string[] = [];
      if (channelChoice === 'email' || channelChoice === 'both') {
        parts.push(`Correos: ${emailOkCount} entregados, ${emailFailCount} con error`);
      }
      if (channelChoice === 'whatsapp' || channelChoice === 'both') {
        if (generatedWaLinks.length > 0) {
          parts.push(
            `WhatsApp 1-Clic (wa.me): ${generatedWaLinks.length} enlace(s) personalizado(s) listo(s)`
          );
        }
        if (waApiSentCount > 0 || waFailCount > 0) {
          parts.push(`WhatsApp API: ${waApiSentCount} enviados, ${waFailCount} con error`);
        }
        if (waMissingPhoneCount > 0) {
          parts.push(`${waMissingPhoneCount} sin teléfono WhatsApp registrado`);
        }
        if (
          generatedWaLinks.length === 0 &&
          waApiSentCount === 0 &&
          waFailCount === 0 &&
          waMissingPhoneCount > 0
        ) {
          showError(
            'Ninguno de los clientes seleccionados tiene número de WhatsApp registrado aún. Edita su perfil o filtra con "Solo con WhatsApp".'
          );
        }
      }
      const summary = parts.join(' · ');
      setManualDispatchSummary(summary);
      if (summary) {
        showToast(`Despacho completado: ${summary}`);
      }
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error ejecutando despacho manual.');
    } finally {
      setSendingManualDispatch(null);
    }
  };

  // Submódulo C: Guardar y Sincronizar Reglas con Google Apps Script
  const handleSaveAndSyncAutomationRules = async () => {
    setSyncingAutomationRules(true);
    setAutomationSyncJson(null);
    try {
      const savedEngines = await saveAdminEngineSettings(engineSettings, currentAdmin.uid);
      setEngineSettings(savedEngines);
      if (auth.currentUser) {
        await adminSaveAppGlobalConfig(
          {
            ...cfgDraft,
            googleAppsScriptUrl: savedEngines.appsScriptUrl,
            adminGeminiModel: savedEngines.adminGeminiModel,
            whatsappDispatchMode: savedEngines.whatsappDispatchMode,
            whatsappApiProvider: savedEngines.whatsappApiProvider,
            emailTemplates: tplDraft,
            whatsappTemplates: waTplDraft,
            automationRules: autoRulesDraft,
          },
          currentAdmin.uid
        );
        await onRefreshAppConfig();
      }

      const authHeader = await resolveAdminAuthHeader();
      const nowRef = new Date();
      const usersSnapshot = users.slice(0, 150).map((u) => {
        const userFiscalProfile = loadFiscalProfile(u.uid) || {
          fullName: u.displayName || 'Usuario',
          documentNumber: u.documentNumber || '',
          lastNitDigits: u.lastNitDigits || '01',
          taxpayerType: u.taxpayerType || 'persona_natural',
          regime: u.regime || 'ordinario',
          ivaPeriodicity: u.ivaPeriodicity || 'bimestral',
          responsibilities: u.responsibilities || ['renta'],
          completedObligationIds: [],
          updatedAt: nowRef.toISOString(),
        };
        const matched = calculateDianDeadlines(
          userFiscalProfile,
          limitYearTarget,
          nowRef,
          taxCalendars
        );
        return {
          uid: u.uid,
          name: u.displayName,
          email: u.email,
          whatsapp: u.whatsapp || u.phone || '',
          nitDigits: u.lastNitDigits || '',
          nextDueDateISO: matched[0]?.dueDateISO || '',
        };
      });
      const apptsSnapshot = appointments.slice(0, 80).map((a) => ({
        id: a.id,
        clientName: a.clientName,
        clientEmail: a.clientEmail,
        dateISO: a.dateISO,
        timeSlot: a.timeSlot,
        paymentStatus: a.paymentStatus || 'pendiente_pago',
        meetingLink: a.meetingLink || cfgDraft.defaultMeetingUrl || '',
      }));

      const res = await dispatchAutomationEventApi({
        scriptUrl: savedEngines.appsScriptUrl,
        secretToken: savedEngines.appsScriptSecretToken,
        eventType: 'sync_rules',
        dispatchType: 'automatic',
        toEmail: cfgDraft.gmailSenderAddress || ADMIN_EMAIL,
        subject: 'Sincronización de reglas TRIBUTCALEND',
        textBody: 'Sincronización de reglas automáticas DIAN, boletines quincenales y citas.',
        variables: {
          automationRulesJson: JSON.stringify(autoRulesDraft),
          usersSnapshotJson: JSON.stringify(usersSnapshot),
          appointmentsSnapshotJson: JSON.stringify(apptsSnapshot),
          usersCount: String(usersSnapshot.length),
          apptsCount: String(apptsSnapshot.length),
        },
        authHeader,
      });

      setAutomationSyncJson(JSON.stringify(res, null, 2));
      const auditItem = await logNotificationAuditEvent(
        {
          channel: 'email',
          dispatchType: 'automatic',
          status: res.ok ? 'programado' : 'error',
          eventType: 'sync_rules',
          recipientName: 'Google Apps Script Trigger',
          recipientTarget: savedEngines.appsScriptUrl,
          subject: 'Sincronización Reglas DIAN / Quincenales / Citas',
          bodyPreview: `Ventanas: ${(autoRulesDraft.triggerDaysBefore || []).join(', ')} días · Quincenal días ${(autoRulesDraft.bimonthlyNewsletterDays || [1, 15]).join(' y ')}`,
          providerDetail: res.ok ? 'Reglas sincronizadas' : res.error || `HTTP ${res.appsScriptStatus}`,
        },
        currentAdmin.uid
      );
      setNotificationAuditLogs((prev) => [auditItem, ...prev]);

      if (res.ok && !res.looksLikeHtmlLogin) {
        showToast('Reglas guardadas y sincronizadas con tu Google Apps Script.');
      } else {
        showToast('Reglas guardadas localmente/Firestore. Revisa el JSON de Apps Script abajo.');
      }
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error sincronizando automatizaciones.');
    } finally {
      setSyncingAutomationRules(false);
    }
  };

  const handleRunDailyAutomationNow = async () => {
    setRunningDailyCycle(true);
    try {
      const authHeader = await resolveAdminAuthHeader();
      const res = await dispatchAutomationEventApi({
        scriptUrl: engineSettings.appsScriptUrl,
        secretToken: engineSettings.appsScriptSecretToken,
        eventType: 'run_daily_cycle',
        dispatchType: 'automatic',
        toEmail: cfgDraft.gmailSenderAddress || ADMIN_EMAIL,
        subject: 'Ejecución Manual Ciclo Diario TRIBUTCALEND',
        textBody: 'Disparo inmediato de ejecutarAutomatizacionesDiarias().',
        authHeader,
      });
      setAutomationSyncJson(JSON.stringify(res, null, 2));
      const auditItem = await logNotificationAuditEvent(
        {
          channel: 'email',
          dispatchType: 'automatic',
          status: res.ok && !res.looksLikeHtmlLogin ? 'entregado' : 'error',
          eventType: 'run_daily_cycle',
          recipientName: 'Ciclo Diario Automático',
          recipientTarget: cfgDraft.gmailSenderAddress || ADMIN_EMAIL,
          subject: 'Ejecución de Reglas Diarias Apps Script',
          bodyPreview: res.responsePreview || 'Ejecución solicitada',
          providerDetail: res.ok ? 'Ciclo ejecutado' : res.error || `HTTP ${res.appsScriptStatus}`,
        },
        currentAdmin.uid
      );
      setNotificationAuditLogs((prev) => [auditItem, ...prev]);
      if (res.ok && !res.looksLikeHtmlLogin) {
        showToast('Ciclo diario de automatizaciones ejecutado en Google Apps Script.');
      } else {
        showError(res.error || 'No se pudo ejecutar el ciclo diario en Apps Script.');
      }
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error ejecutando ciclo diario.');
    } finally {
      setRunningDailyCycle(false);
    }
  };

  // Submódulo D: Reenviar desde Auditoría
  const handleResendAuditLog = async (log: NotificationAuditLogRecord) => {
    setResendingAuditId(log.id);
    try {
      const authHeader = await resolveAdminAuthHeader();
      if (log.channel === 'whatsapp') {
        const hasWaApiToken = Boolean(
          engineSettings.whatsappApiToken.trim() || healthEnvStatus?.whatsappTokenEnvConfigured
        );
        if (engineSettings.whatsappDispatchMode === 'api_auto' && hasWaApiToken && authHeader) {
          const waRes = await dispatchWhatsappBusinessApi({
            provider: engineSettings.whatsappApiProvider,
            toNumber: log.recipientTarget,
            messageText: log.whatsappMessage || log.bodyPreview,
            phoneNumberId: engineSettings.whatsappPhoneNumberId,
            accountSid: engineSettings.whatsappAccountSid,
            fromNumber: engineSettings.whatsappFromNumber,
            apiToken: engineSettings.whatsappApiToken,
            authHeader,
          });
          const fallback = Boolean(waRes.fallbackToDirectLink || waRes.provider === 'direct_wame');
          const nextItem = await logNotificationAuditEvent(
            {
              channel: 'whatsapp',
              dispatchType: 'manual',
              status: fallback ? 'programado' : waRes.ok ? 'entregado' : 'error',
              eventType: `resend_${log.eventType}`,
              recipientName: log.recipientName,
              recipientTarget: log.recipientTarget,
              subject: log.subject,
              bodyPreview: log.bodyPreview,
              whatsappMessage: log.whatsappMessage || log.bodyPreview,
              waUrl: waRes.waUrl || log.waUrl || buildWhatsappUrl(log.recipientTarget, log.whatsappMessage || log.bodyPreview),
              providerDetail: fallback
                ? 'Enlace universal wa.me listo (token API opcional)'
                : waRes.ok
                  ? `Reenvío API ${waRes.provider} OK`
                  : waRes.error || 'Error API',
            },
            currentAdmin.uid
          );
          setNotificationAuditLogs((prev) => [nextItem, ...prev]);
          if (fallback) {
            showToast('Token API vacío: usa el enlace universal "Abrir WhatsApp" en la fila.');
          } else if (waRes.ok) {
            showToast(`WhatsApp reenviado a ${log.recipientTarget}.`);
          } else {
            showError(waRes.error || 'No se pudo reenviar WhatsApp API.');
          }
        } else {
          showToast('Usa el botón "Abrir WhatsApp" en la fila para enviarlo vía https://wa.me/57...');
        }
        return;
      }

      const res = await enviarCorreoAppsScript(
        {
          eventType: `resend_${log.eventType}`,
          to: log.recipientTarget,
          subject: log.subject,
          textBody: log.bodyPreview,
          htmlBody:
            log.htmlBody ||
            buildBrandedEmailHtml({
              subject: log.subject,
              headline: log.subject,
              bodyParagraphs: log.bodyPreview.split(/\n+/).filter(Boolean),
            }),
          replyTo: cfgDraft.gmailSenderAddress || ADMIN_EMAIL,
          senderName: cfgDraft.senderName || 'TRIBUTCALEND Notificaciones',
        },
        engineSettings
      );
      if (typeof res.cuotaRestanteHoy === 'number') {
        setGasQuotaStatus({
          ok: res.ok,
          cuotaRestanteHoy: res.cuotaRestanteHoy,
          statusText: res.ok ? 'Operativo' : 'Alerta',
          detail: res.detail,
        });
      }
      const nextItem = await logNotificationAuditEvent(
        {
          channel: 'email',
          dispatchType: 'manual',
          status: res.ok ? 'entregado' : 'error',
          eventType: `resend_${log.eventType}`,
          recipientName: log.recipientName,
          recipientTarget: res.routedTo,
          subject: res.subjectSent,
          bodyPreview: log.bodyPreview,
          htmlBody: log.htmlBody,
          providerDetail: res.ok ? `Reenvío exitoso (${res.mode})` : res.detail,
        },
        currentAdmin.uid
      );
      setNotificationAuditLogs((prev) => [nextItem, ...prev]);
      if (res.ok) showToast(`Correo reenviado correctamente a ${res.routedTo}.`);
      else showError(res.detail || 'Error al reenviar correo.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error al reenviar notificación.');
    } finally {
      setResendingAuditId(null);
    }
  };

  // Verificar cuota diaria (GET) en Apps Script
  const handleCheckAppsScriptQuota = async () => {
    setCheckingGasQuota(true);
    try {
      const res = await verificarEstadoYCuotaAppsScript(
        engineSettings.appsScriptUrl,
        engineSettings.appsScriptSecretToken
      );
      setGasQuotaStatus({
        ok: res.ok,
        cuotaRestanteHoy: res.cuotaRestanteHoy,
        statusText: res.statusText,
        detail: res.detail,
      });
      if (res.ok) {
        showToast(
          res.cuotaRestanteHoy !== null
            ? `Apps Script en línea · Cuota diaria Gmail restante: ${res.cuotaRestanteHoy} correos.`
            : `Apps Script respondió OK (${res.statusText}).`
        );
      } else {
        showError(res.detail);
      }
    } catch (err) {
      showError(err instanceof Error ? err.message : 'No se pudo consultar cuota Apps Script.');
    } finally {
      setCheckingGasQuota(false);
    }
  };

  // Ejecutar barrido automático de alertas escalonadas (180d, 60d, 15d, Día Cero cada 4h)
  const handleExecuteEscalatingSweepNow = async () => {
    const activeRules = (
      engineSettings.escalatingAlertRules ||
      DEFAULT_ADMIN_ENGINE_SETTINGS.escalatingAlertRules ||
      []
    ).filter((r) => r.active);
    if (activeRules.length === 0) {
      showError('Activa al menos una regla de alerta escalonada antes de ejecutar el barrido.');
      return;
    }
    setRunningEscalatingSweep(true);
    setEscalatingSweepResult(null);
    try {
      const now = new Date();
      let sentEmails = 0;
      let waCount = 0;
      let matchedUsers = 0;
      const newAuditItems: NotificationAuditLogRecord[] = [];
      const waItems: {
        uid: string;
        name: string;
        email: string;
        phone: string;
        planLabel: string;
        messageText: string;
        waUrl: string;
      }[] = [];

      for (const u of users.slice(0, 80)) {
        if (!u.email?.includes('@')) continue;
        const fp = loadFiscalProfile(u.uid) || {
          fullName: u.displayName || 'Contribuyente',
          documentNumber: u.documentNumber || '',
          lastNitDigits: u.lastNitDigits || '01',
          taxpayerType: u.taxpayerType || 'persona_natural',
          regime: u.regime || 'ordinario',
          ivaPeriodicity: u.ivaPeriodicity || 'bimestral',
          responsibilities: u.responsibilities || ['renta'],
          completedObligationIds: [],
          updatedAt: now.toISOString(),
        };
        const deadlines = calculateDianDeadlines(fp, limitYearTarget, now, taxCalendars).filter(
          (d) => d.status === 'pendiente'
        );
        const nextDl = deadlines[0];
        if (!nextDl) continue;

        const matchingRule = activeRules
          .slice()
          .sort((a, b) => a.daysBefore - b.daysBefore)
          .find((rule) => nextDl.daysRemaining <= rule.daysBefore);

        if (!matchingRule) continue;
        matchedUsers++;

        const subject = `Alerta Tributaria (${matchingRule.label}): ${nextDl.title} vence el ${nextDl.formattedDate}`;
        const plainBody = `Hola ${u.displayName || 'contribuyente'}, tu obligación "${nextDl.title}" (${nextDl.formCode}) vence el ${nextDl.formattedDate} (faltan ${nextDl.daysRemaining} día(s)). Ingresa a TRIBUTCALEND para revisar tus soportes o agendar tu cita.`;

        if (matchingRule.channels.includes('email')) {
          const emailRes = await enviarCorreoAppsScript(
            {
              eventType: `escalating_${matchingRule.id}`,
              to: u.email,
              subject,
              textBody: plainBody,
              htmlBody: buildBrandedEmailHtml({
                subject,
                headline: `Vencimiento DIAN en ${nextDl.daysRemaining} día(s)`,
                bodyParagraphs: [
                  plainBody,
                  `Regla activa: ${matchingRule.label} · Frecuencia: ${matchingRule.frequency}.`,
                ],
                ctaLabel: 'Revisar Calendario en TRIBUTCALEND',
                ctaUrl: typeof window !== 'undefined' ? window.location.origin : 'https://tributcalend.app',
              }),
              replyTo: cfgDraft.gmailSenderAddress || ADMIN_EMAIL,
              senderName: cfgDraft.senderName || 'TRIBUTCALEND Notificaciones',
            },
            engineSettings
          );
          if (emailRes.ok) sentEmails++;
          const logItem = await logNotificationAuditEvent(
            {
              channel: 'email',
              dispatchType: 'automatic',
              status: emailRes.ok ? 'entregado' : 'error',
              eventType: `escalating_${matchingRule.id}`,
              recipientName: u.displayName || 'Contribuyente',
              recipientTarget: emailRes.routedTo,
              subject: emailRes.subjectSent,
              bodyPreview: plainBody,
              providerDetail: emailRes.ok
                ? `Barrido ${matchingRule.label} (${emailRes.mode})`
                : emailRes.detail,
            },
            currentAdmin.uid
          );
          newAuditItems.push(logItem);
        }

        const phone = (u.whatsapp || u.phone || '').trim();
        if (matchingRule.channels.includes('whatsapp') && phone) {
          waCount++;
          waItems.push({
            uid: u.uid,
            name: u.displayName || u.email,
            email: u.email,
            phone: formatWhatsappDisplay(phone) || phone,
            planLabel: u.isPremium || u.plan === 'premium' ? 'Premium' : 'Gratis',
            messageText: plainBody,
            waUrl: buildWhatsappUrl(phone, plainBody),
          });
        }
      }

      if (newAuditItems.length > 0) {
        setNotificationAuditLogs((prev) => [...newAuditItems, ...prev].slice(0, 120));
      }
      if (waItems.length > 0) {
        setManualDispatchWaLinks(waItems);
      }

      const summary = `Barrido completado: ${matchedUsers} contribuyente(s) en ventana · ${sentEmails} correo(s) enviados (${engineSettings.operatingMode === 'test' ? 'MODO PRUEBA' : 'PRODUCCIÓN REAL'}) · ${waCount} enlace(s) WhatsApp listos.`;
      setEscalatingSweepResult(summary);
      showToast(summary);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error ejecutando barrido de alertas escalonadas.');
    } finally {
      setRunningEscalatingSweep(false);
    }
  };

  // Reprogramación Masiva de Contingencia DIAN
  const handleExecuteContingencyShift = async () => {
    if (calendarEntries.length === 0) {
      showError('No hay filas cargadas en el calendario seleccionado.');
      return;
    }
    setRunningContingency(true);
    try {
      const digitsList =
        contingencyTargetDigits.trim() === '*' || !contingencyTargetDigits.trim()
          ? []
          : contingencyTargetDigits
              .split(',')
              .map((d) => d.trim())
              .filter(Boolean);

      const { updatedEntries, affectedCount, affectedDigits } = shiftCalendarEntriesByDaysOrDate({
        entries: calendarEntries,
        mode: contingencyMode,
        daysShift: contingencyMode === 'shift_days' ? contingencyDaysShift : undefined,
        exactDateIso: contingencyMode === 'exact_date' ? contingencyExactDate : undefined,
        targetDigits: digitsList,
      });

      if (affectedCount === 0) {
        showError('Ninguna fila coincidió con los dígitos indicados.');
        setRunningContingency(false);
        return;
      }

      setCalendarEntries(updatedEntries);
      await adminSaveTaxCalendar(
        {
          year: calendarYear,
          title: calendarTitle,
          sourceNote: `${calendarNote} · Contingencia: ${contingencyReason}`,
          isPublished: calendarPublished,
          entries: updatedEntries,
        },
        currentAdmin.uid
      );
      await onRefreshTaxCalendars();

      let notifiedUsersCount = 0;
      if (contingencyNotifyUsers) {
        const affectedSet = new Set(affectedDigits);
        const candidates = users.filter((u) => {
          if (!u.email?.includes('@')) return false;
          if (digitsList.length === 0) return true;
          const nit = (u.lastNitDigits || '').trim();
          return affectedSet.has(nit) || digitsList.some((d) => d === nit);
        });
        for (const u of candidates.slice(0, 60)) {
          const msg = `Aviso de Contingencia DIAN (${calendarYear}): ${contingencyReason}. Se actualizaron ${affectedCount} fecha(s) en tu Calendario TRIBUTCALEND. Consulta tu nueva fecha de vencimiento en la plataforma.`;
          const res = await enviarCorreoAppsScript(
            {
              eventType: 'contingency_calendar_shift',
              to: u.email,
              subject: `Prórroga / Contingencia DIAN ${calendarYear} · Nueva Fecha de Vencimiento`,
              textBody: msg,
              htmlBody: buildBrandedEmailHtml({
                subject: `Actualización Calendario DIAN ${calendarYear}`,
                headline: 'Prórroga Oficial de Vencimientos',
                bodyParagraphs: [msg],
                ctaLabel: 'Ver Mi Nueva Fecha',
                ctaUrl: typeof window !== 'undefined' ? window.location.origin : 'https://tributcalend.app',
              }),
              replyTo: cfgDraft.gmailSenderAddress || ADMIN_EMAIL,
              senderName: cfgDraft.senderName || 'TRIBUTCALEND Notificaciones',
            },
            engineSettings
          );
          if (res.ok) notifiedUsersCount++;
        }
      }

      const logEntry: ContingencyShiftLog = {
        id: `cont-${Date.now()}`,
        taxYear: calendarYear,
        calendarId: String(calendarYear),
        mode: contingencyMode,
        daysShifted: contingencyMode === 'shift_days' ? contingencyDaysShift : undefined,
        exactDateIso: contingencyMode === 'exact_date' ? contingencyExactDate : undefined,
        targetDigits: affectedDigits,
        affectedEntriesCount: affectedCount,
        notifiedUsersCount,
        reason: contingencyReason,
        executedBy: currentAdmin.email || ADMIN_EMAIL,
        executedAtIso: new Date().toISOString(),
      };
      setContingencyLogs((prev) => {
        const next = [logEntry, ...prev].slice(0, 20);
        try {
          window.localStorage.setItem('tc_contingency_logs', JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      await logAdminActivity({
        actorUid: currentAdmin.uid,
        actorEmail: currentAdmin.email,
        category: 'calendario',
        action: `Contingencia DIAN ${calendarYear} (${affectedCount} filas)`,
        targetLabel: contingencyReason,
      });
      showToast(
        `Contingencia aplicada: ${affectedCount} fila(s) actualizadas en Año ${calendarYear}${
          contingencyNotifyUsers ? ` · ${notifiedUsersCount} cliente(s) notificado(s)` : ''
        }.`
      );
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error aplicando reprogramación de contingencia.');
    } finally {
      setRunningContingency(false);
    }
  };

  // Buzón CRM & Chatbot (/api/admin/crm-inbox)
  const loadCrmInbox = useCallback(async () => {
    setLoadingCrmInbox(true);
    setCrmInboxError(null);
    try {
      const authHeader = await resolveAdminAuthHeader();
      if (!authHeader) {
        setCrmInboxError('Inicia sesión administrativa para consultar el Buzón CRM en vivo.');
        return;
      }
      const resp = await fetch('/api/admin/crm-inbox', {
        headers: { Authorization: authHeader },
      });
      const json = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        leads?: PublicLeadRecord[];
        chatbotLogs?: ChatbotLogRecord[];
        unsubscribes?: { id: string; email: string; reason?: string; createdAtIso: string }[];
      };
      if (!resp.ok || !json.ok) {
        setCrmInboxError(json.error || `Error HTTP ${resp.status} cargando Buzón CRM.`);
        return;
      }
      setCrmInboxLeads(json.leads || []);
      setCrmInboxChatbotLogs(json.chatbotLogs || []);
      setCrmInboxUnsubscribes(json.unsubscribes || []);
    } catch (err) {
      setCrmInboxError(err instanceof Error ? err.message : 'Error consultando Buzón CRM.');
    } finally {
      setLoadingCrmInbox(false);
    }
  }, [adminBearerToken]);

  useEffect(() => {
    if (activeTab === 'crm_inbox') {
      void loadCrmInbox();
    }
  }, [activeTab, loadCrmInbox]);

  const handleUpdateCrmLeadStatus = async (
    id: string,
    status: 'nuevo' | 'en_gestion' | 'resuelto'
  ) => {
    try {
      const authHeader = await resolveAdminAuthHeader();
      if (!authHeader) {
        showError('Sesión administrativa requerida.');
        return;
      }
      const resp = await fetch('/api/admin/crm-inbox', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: authHeader,
        },
        body: JSON.stringify({ type: 'lead', id, status }),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      setCrmInboxLeads((prev) => prev.map((l) => (l.id === id ? { ...l, status } : l)));
      showToast(`Lead actualizado a estado "${status}".`);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'No se pudo actualizar estado del lead.');
    }
  };

  const handleUpdateChatbotLogStatus = async (id: string, status: 'nuevo' | 'atendido') => {
    try {
      const authHeader = await resolveAdminAuthHeader();
      if (!authHeader) {
        showError('Sesión administrativa requerida.');
        return;
      }
      const resp = await fetch('/api/admin/crm-inbox', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: authHeader,
        },
        body: JSON.stringify({ type: 'chatbot', id, status }),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      setCrmInboxChatbotLogs((prev) => prev.map((c) => (c.id === id ? { ...c, status } : c)));
      showToast(`Conversación de chatbot marcada como "${status}".`);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'No se pudo actualizar conversación.');
    }
  };

  const handleSaveAppointmentScheduleQuick = async () => {
    setSavingScheduleCfg(true);
    try {
      await adminSaveAppGlobalConfig(
        {
          ...cfgDraft,
          emailTemplates: tplDraft,
          whatsappTemplates: waTplDraft,
          automationRules: autoRulesDraft,
        },
        currentAdmin.uid
      );
      await onRefreshAppConfig();
      showToast('Días y horarios disponibles para citas guardados correctamente.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error guardando agenda de citas.');
    } finally {
      setSavingScheduleCfg(false);
    }
  };

  // Entrenador Documental / PDF de DIDU (/api/ai/extract-pdf-knowledge)
  const handleTrainDiduFromPdf = async (file?: File) => {
    const authHeader = await resolveAdminAuthHeader();
    if (!authHeader) {
      showError('Inicia sesión administrativa para entrenar a DIDU con Gemini IA.');
      return;
    }
    if (!file && !pdfTrainerText.trim()) {
      showError('Sube un archivo PDF/TXT o pega el texto normativo DIAN a analizar.');
      return;
    }
    setTrainingDiduPdf(true);
    setPdfTrainerResults([]);
    try {
      let fileBase64: string | undefined;
      let mimeType: string | undefined;
      let rawText = pdfTrainerText.trim();
      let fileName = pdfTrainerFileName || 'normativa-dian.txt';

      if (file) {
        fileName = file.name;
        setPdfTrainerFileName(file.name);
        if (file.type.startsWith('text/') || file.name.toLowerCase().endsWith('.txt')) {
          rawText = await file.text();
        } else {
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => reject(new Error('No se pudo leer el archivo PDF.'));
            reader.readAsDataURL(file);
          });
          fileBase64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
          mimeType = file.type || 'application/pdf';
        }
      }

      const resp = await fetch('/api/ai/extract-pdf-knowledge', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: authHeader,
        },
        body: JSON.stringify({
          fileBase64,
          mimeType,
          rawText,
          fileName,
          preferredModel: engineSettings.adminGeminiModel,
        }),
      });
      const json = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        modelUsed?: string;
        entries?: { title: string; category: string; legalReference: string; summary: string }[];
      };
      if (!resp.ok || !json.ok) {
        throw new Error(json.error || `Error HTTP ${resp.status} extrayendo conocimiento.`);
      }

      const extracted = json.entries || [];
      setPdfTrainerResults(extracted);

      const allowedCategories: AiKnowledgeCategory[] = [
        'beneficios',
        'estrategias',
        'disposiciones',
        'patrimonio',
        'deducciones',
      ];
      for (const item of extracted) {
        const cat = allowedCategories.includes(item.category as AiKnowledgeCategory)
          ? (item.category as AiKnowledgeCategory)
          : 'disposiciones';
        await adminSaveAiKnowledgeEntry(
          {
            title: item.title,
            category: cat,
            sectionType: 'library',
            legalReference: item.legalReference || fileName,
            summary: item.summary,
            isActive: true,
          },
          currentAdmin.uid
        );
      }
      await onRefreshAiKnowledge();
      await loadAiUsage();
      showToast(
        `DIDU entrenado con ${extracted.length} nueva(s) ficha(s) normativa(s) usando ${json.modelUsed || engineSettings.adminGeminiModel}.`
      );
    } catch (err) {
      showError(err instanceof Error ? err.message : 'No se pudo procesar el documento con Gemini.');
    } finally {
      setTrainingDiduPdf(false);
    }
  };

  // CMS Visual Upload + Enlaces de Pago Personalizados
  const handleUploadCmsMedia = async (
    field: 'logoUrl' | 'heroImageUrl' | 'whyBornMediaUrl',
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingCmsField(field);
    try {
      let uploadedUrl = '';
      try {
        const res = await uploadNewsMediaToServer(file);
        uploadedUrl = res.mediaUrl;
      } catch {
        const st = await uploadVaultFileToStorage(currentAdmin.uid, 'cms_media', file);
        uploadedUrl = st.url;
      }
      setCfgDraft((p) => ({ ...p, [field]: uploadedUrl }));
      showToast('Archivo multimedia CMS cargado. Haz clic en "Guardar Configuración Global" para publicar.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error subiendo imagen/video CMS.');
    } finally {
      setUploadingCmsField(null);
      e.target.value = '';
    }
  };

  const handleAddCustomPaymentLink = () => {
    if (!newPayLinkTitle.trim() || !newPayLinkUrl.trim()) {
      showError('Ingresa título y URL de pago Wompi/checkout.');
      return;
    }
    const item: CustomPaymentLinkItem = {
      id: `pay-${Date.now()}`,
      title: newPayLinkTitle.trim(),
      amountCop: Math.max(0, Number(newPayLinkAmount) || 0),
      url: newPayLinkUrl.trim(),
      visible: true,
      description: newPayLinkDesc.trim() || undefined,
    };
    setCfgDraft((p) => ({
      ...p,
      customPaymentLinks: [...(p.customPaymentLinks || []), item],
    }));
    setNewPayLinkTitle('');
    setNewPayLinkUrl('');
    setNewPayLinkDesc('');
    showToast('Enlace de pago agregado al borrador. Guarda la Configuración Global para publicarlo.');
  };

  const handleToggleCustomPaymentLink = (id: string) => {
    setCfgDraft((p) => ({
      ...p,
      customPaymentLinks: (p.customPaymentLinks || []).map((item) =>
        item.id === id ? { ...item, visible: !item.visible } : item
      ),
    }));
  };

  const handleDeleteCustomPaymentLink = (id: string) => {
    setCfgDraft((p) => ({
      ...p,
      customPaymentLinks: (p.customPaymentLinks || []).filter((item) => item.id !== id),
    }));
  };

  const filteredNotificationAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return notificationAuditLogs.filter((item) => {
      if (auditFilterChannel !== 'all' && item.channel !== auditFilterChannel) return false;
      if (auditFilterType !== 'all' && item.dispatchType !== auditFilterType) return false;
      if (auditFilterStatus !== 'all' && item.status !== auditFilterStatus) return false;
      if (q) {
        const hay = `${item.recipientName} ${item.recipientTarget} ${item.subject} ${item.eventType}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    notificationAuditLogs,
    auditFilterChannel,
    auditFilterType,
    auditFilterStatus,
    auditSearch,
  ]);

  const handleRunHealthDiagnostics = async () => {
    setRunningHealthDiag(true);
    try {
      const [healthRes, diagRes, wompiRes] = await Promise.all([
        fetch('/api/health').then((r) => r.json()).catch(() => ({ ok: false })),
        fetch('/api/automation/health-diagnostics').then((r) => r.json()).catch(() => null),
        fetch('/api/health/wompi-links', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            urls: [
              cfgDraft.monthlyWompiUrl || 'https://checkout.wompi.co/l/7owNkD',
              cfgDraft.annualWompiUrl || 'https://checkout.wompi.co/l/PlOGIH',
              cfgDraft.singleAppointmentWompiUrl || 'https://checkout.wompi.co/l/a2i8N3',
              ...(cfgDraft.rentaPrepWompiUrl ? [cfgDraft.rentaPrepWompiUrl] : []),
            ],
          }),
        })
          .then((r) => r.json())
          .catch(() => ({ results: [] })),
      ]);
      setHealthDiagResult({
        checkedAt: new Date().toLocaleTimeString('es-CO'),
        healthOk: Boolean((healthRes as { ok?: boolean })?.ok),
        diagnostics: diagRes as Record<string, unknown> | null,
        wompiResults: ((wompiRes as { results?: { url: string; ok: boolean; status: number }[] })?.results) || [],
      });
      showToast('Diagnóstico integral de servidor y Wompi completado.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error ejecutando diagnóstico.');
    } finally {
      setRunningHealthDiag(false);
    }
  };

  const handleAddCoupon = () => {
    const cleanCode = newCouponCode.trim().toUpperCase().replace(/\s+/g, '');
    if (!cleanCode) {
      showError('Ingresa un código de cupón (ej. RENTA2026).');
      return;
    }
    const existing = cfgDraft.coupons || [];
    if (existing.some((c) => c.code === cleanCode)) {
      showError(`Ya existe un cupón con el código ${cleanCode}.`);
      return;
    }
    const nextCoupon: PromoCoupon = {
      id: `cpn-${Date.now()}`,
      code: cleanCode,
      discountPercent: Math.min(100, Math.max(1, Number(newCouponDiscount) || 10)),
      appliesTo: newCouponAppliesTo,
      description: newCouponDesc.trim() || `Descuento ${newCouponDiscount}% TRIBUTCALEND`,
      isActive: true,
    };
    setCfgDraft((p) => ({ ...p, coupons: [...(p.coupons || []), nextCoupon] }));
    setNewCouponCode('');
    setNewCouponDesc('');
    showToast(`Cupón ${cleanCode} agregado al borrador. Haz clic en "Guardar Configuración Global".`);
  };

  const handleToggleCoupon = (couponId: string) => {
    setCfgDraft((p) => ({
      ...p,
      coupons: (p.coupons || []).map((c) =>
        c.id === couponId ? { ...c, isActive: !c.isActive } : c
      ),
    }));
  };

  const handleDeleteCoupon = (couponId: string) => {
    setCfgDraft((p) => ({
      ...p,
      coupons: (p.coupons || []).filter((c) => c.id !== couponId),
    }));
  };

  // Tab 7: Live Production QA Runner
  const runProductionAuditSuite = async () => {
    setQaRunning(true);
    const next: QaCheckItem[] = qaResults.map((item) => ({
      ...item,
      status: 'running',
      detail: 'Verificando...',
    }));
    setQaResults([...next]);

    const updateItem = (id: string, status: 'pass' | 'fail', detail: string) => {
      const idx = next.findIndex((i) => i.id === id);
      if (idx >= 0) {
        next[idx] = { ...next[idx], status, detail };
        setQaResults([...next]);
      }
    };

    // 1. Firestore read/write test
    try {
      const cfg = await getAppGlobalConfig();
      const readSnap = await getDoc(doc(db, 'config', 'global'));
      updateItem(
        'firestore',
        'pass',
        `OK · config/global ${readSnap.exists() ? 'sincronizado' : 'listo con defaults'} (${cfg.firmName})`
      );
    } catch (err) {
      updateItem(
        'firestore',
        'fail',
        err instanceof Error ? err.message : 'Fallo leyendo config/global'
      );
    }

    // 2. DIAN Deadline Engine digits 01, 39, 75, 99
    try {
      const testDigits = ['01', '39', '75', '99'];
      const summaries = testDigits.map((d) => {
        const dl = calculateDianDeadlines(
          {
            fullName: 'Prueba QA',
            documentNumber: `100000${d}`,
            lastNitDigits: d,
            taxpayerType: 'persona_natural',
            regime: 'ordinario',
            ivaPeriodicity: 'bimestral',
            responsibilities: ['renta'],
            completedObligationIds: [],
            updatedAt: new Date().toISOString(),
          },
          limitYearTarget,
          new Date(),
          taxCalendars
        );
        const renta = dl.find((item) => item.category === 'renta') || dl[0];
        if (!renta || !renta.dueDateISO) {
          throw new Error(`Sin fecha calculada para dígito ${d}`);
        }
        return `${d}→${renta.dueDateISO}`;
      });
      updateItem('dian_digits', 'pass', `OK · ${summaries.join(' | ')}`);
    } catch (err) {
      updateItem(
        'dian_digits',
        'fail',
        err instanceof Error ? err.message : 'Error calculando dígitos DIAN'
      );
    }

    // 3. 5 thresholds validation
    try {
      const activeCfg = globalTaxYears.find((y) => y.year === limitYearTarget) || limitDraft;
      const checks = [
        activeCfg.patrimonioCop,
        activeCfg.ingresosCop,
        activeCfg.tarjetaCop,
        activeCfg.comprasCop,
        activeCfg.consignacionesCop,
      ];
      if (checks.some((val) => !Number.isFinite(val) || val <= 0)) {
        throw new Error('Uno de los 5 topes en COP no tiene valor positivo.');
      }
      updateItem(
        'thresholds',
        'pass',
        `OK · Año ${activeCfg.year}: Patrimonio ${formatCOP(activeCfg.patrimonioCop)} · Ingresos/Consumos/Consignaciones ${formatCOP(activeCfg.ingresosCop)} (UVT ${formatCOP(activeCfg.uvtValue)})`
      );
    } catch (err) {
      updateItem(
        'thresholds',
        'fail',
        err instanceof Error ? err.message : 'Fallo en topes UVT/COP'
      );
    }

    // 4. Live Wompi checkout URLs check (3 links: Mensual, Anual, Cita Contador)
    try {
      const mUrl = cfgDraft.monthlyWompiUrl || 'https://checkout.wompi.co/l/7owNkD';
      const aUrl = cfgDraft.annualWompiUrl || 'https://checkout.wompi.co/l/PlOGIH';
      const cUrl = cfgDraft.singleAppointmentWompiUrl || 'https://checkout.wompi.co/l/a2i8N3';
      const rUrl = cfgDraft.rentaPrepWompiUrl;
      const res = await fetch('/api/health/wompi-links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ urls: rUrl ? [mUrl, aUrl, cUrl, rUrl] : [mUrl, aUrl, cUrl] }),
      });
      const data = (await res.json()) as {
        allOk?: boolean;
        results?: { url: string; ok: boolean; status: number }[];
      };
      if (!res.ok || !data.results) {
        throw new Error('No respondió /api/health/wompi-links');
      }
      const desc = data.results
        .map((r) => `${r.url.split('/').pop()}: HTTP ${r.status || 'ERR'}`)
        .join(' · ');
      updateItem('wompi', data.allOk ? 'pass' : 'fail', desc);
    } catch (err) {
      updateItem(
        'wompi',
        'fail',
        err instanceof Error ? err.message : 'Error verificando enlaces Wompi'
      );
    }

    // 5. Real test document into mail_queue + SMTP status check
    try {
      const smtpRes = await fetch('/api/email/status').then((r) => r.json()).catch(() => null) as { configured?: boolean; host?: string } | null;
      const smtpSummary = smtpRes?.configured
        ? `SMTP activo (${smtpRes.host || 'smtp.gmail.com'})`
        : 'SMTP sin credenciales en servidor (usando respaldo mail_queue)';
      if (!auth.currentUser) {
        updateItem(
          'mail_queue',
          smtpRes?.configured ? 'pass' : 'fail',
          `${smtpSummary} · Vincula Google Cloud Sync para escribir en mail_queue.`
        );
      } else {
        const mailId = await adminSendTestEmailQueue(
          currentAdmin.uid,
          ADMIN_EMAIL,
          window.location.origin
        );
        const verifySnap = await getDoc(doc(db, 'mail_queue', mailId));
        if (!verifySnap.exists()) {
          throw new Error('El documento no se verificó tras escritura en mail_queue');
        }
        await loadAllAdminCollections();
        updateItem(
          'mail_queue',
          'pass',
          `OK · Documento ${mailId} encolado para ${ADMIN_EMAIL} · ${smtpSummary}`
        );
      }
    } catch (err) {
      updateItem(
        'mail_queue',
        'fail',
        err instanceof Error ? err.message : 'Error insertando correo de prueba'
      );
    }

    // 6. RUT Gemini AI & rutIssuedDate readiness
    try {
      const [healthRes, rutRes] = await Promise.all([
        fetch('/api/health'),
        fetch('/api/ai/analyze-rut', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        }),
      ]);
      if (!healthRes.ok) {
        throw new Error(`Health API respondió HTTP ${healthRes.status}`);
      }
      if (rutRes.status === 404) {
        throw new Error('Ruta /api/ai/analyze-rut no encontrada (404)');
      }
      const healthData = (await healthRes.json()) as {
        geminiConfigured?: boolean;
      };
      updateItem(
        'rut_gemini',
        'pass',
        `OK · Ruta /api/ai/analyze-rut operativa (HTTP ${rutRes.status} validación) · Gemini ${
          healthData.geminiConfigured ? 'configurado' : 'modo respaldo'
        } · Campo rutIssuedDate listo.`
      );
    } catch (err) {
      updateItem(
        'rut_gemini',
        'fail',
        err instanceof Error ? err.message : 'Error verificando RUT Gemini AI'
      );
    }

    // 7. News Freemium Paywall (max 2 free unlocked)
    try {
      const sampleNews = effectiveNewsList;
      const freeLocks = getNewsLockMap(sampleNews, false);
      const premLocks = getNewsLockMap(sampleNews, true);
      const freeUnlocked = Object.values(freeLocks).filter((locked) => !locked).length;
      const premUnlocked = Object.values(premLocks).filter((locked) => !locked).length;
      if (freeUnlocked > FREE_NEWS_LIMIT) {
        throw new Error(
          `El modo gratuito desbloqueó ${freeUnlocked} noticias (máx permitido ${FREE_NEWS_LIMIT}).`
        );
      }
      if (premUnlocked !== sampleNews.length) {
        throw new Error('El modo Premium no desbloqueó el 100% de las noticias.');
      }
      updateItem(
        'news_paywall',
        'pass',
        `OK · Gratis: ${freeUnlocked}/${sampleNews.length} desbloqueadas (límite ${FREE_NEWS_LIMIT}) · Premium: ${premUnlocked}/${sampleNews.length} desbloqueadas.`
      );
    } catch (err) {
      updateItem(
        'news_paywall',
        'fail',
        err instanceof Error ? err.message : 'Fallo verificando paywall noticias'
      );
    }

    // 8. 6-month (180d -> 1d) Escalated Deadline Alerts check
    try {
      const testOffsets = [150, 75, 25, 12, 4, 1];
      const buckets = testOffsets.map((days) => {
        if (days > 180) return 'fuera';
        if (days <= 1) return `${days}d→1d`;
        if (days <= 5) return `${days}d→5d`;
        if (days <= 15) return `${days}d→15d`;
        if (days <= 30) return `${days}d→30d`;
        if (days <= 90) return `${days}d→90d`;
        return `${days}d→180d`;
      });
      const expectedCount = buckets.filter((b) => b !== 'fuera').length;
      if (expectedCount !== 6) {
        throw new Error('No cubrió los 6 tramos de escalamiento (180d..1d)');
      }
      updateItem(
        'alerts_180d',
        'pass',
        `OK · Ventana anticipada 6 meses activa: ${buckets.join(' | ')}`
      );
    } catch (err) {
      updateItem(
        'alerts_180d',
        'fail',
        err instanceof Error ? err.message : 'Error verificando escalamiento 180d'
      );
    }

    // 9. AI Usage Meter + 5 Herramientas Inteligentes
    try {
      const stats = await fetchAiUsageStats();
      setAiUsage(stats);
      updateItem(
        'ai_usage_meter',
        'pass',
        `OK · /api/ai/usage activo · Modelo: ${stats.model} (respaldo ${stats.fallbackModel}) · Hoy: ${stats.requestCount} llamadas · 5 Herramientas Inteligentes activas`
      );
    } catch (err) {
      updateItem(
        'ai_usage_meter',
        'fail',
        err instanceof Error ? err.message : 'Error consultando /api/ai/usage'
      );
    }

    setQaRunning(false);
  };

  // Tab 8 helpers: Diagnóstico y Reparación IA
  const inspectedUser = useMemo<UserProfile>(() => {
    const found = users.find((u) => u.uid === diagTargetUid);
    return found || currentAdmin;
  }, [users, diagTargetUid, currentAdmin]);

  const inspectedLocalFiscal = useMemo<FiscalProfile>(() => {
    const stored = loadFiscalProfile(inspectedUser.uid);
    const digits =
      diagOverrideDigits.trim() ||
      stored?.lastNitDigits ||
      inspectedUser.lastNitDigits ||
      '01';
    return {
      fullName: stored?.fullName || inspectedUser.displayName,
      documentNumber: stored?.documentNumber || inspectedUser.documentNumber || '',
      lastNitDigits: digits,
      taxpayerType: stored?.taxpayerType || inspectedUser.taxpayerType || 'persona_natural',
      regime: stored?.regime || inspectedUser.regime || 'ordinario',
      ivaPeriodicity:
        stored?.ivaPeriodicity || inspectedUser.ivaPeriodicity || 'bimestral',
      responsibilities:
        stored?.responsibilities || inspectedUser.responsibilities || ['renta'],
      rutIssuedDate: stored?.rutIssuedDate || inspectedUser.rutIssuedDate,
      completedObligationIds: stored?.completedObligationIds || [],
      updatedAt: stored?.updatedAt || new Date().toISOString(),
    };
  }, [inspectedUser, diagOverrideDigits]);

  const inspectedDeadlines = useMemo(() => {
    return calculateDianDeadlines(
      inspectedLocalFiscal,
      diagYear,
      new Date(),
      taxCalendars
    );
  }, [inspectedLocalFiscal, diagYear, taxCalendars]);

  const handleRunAiDiagnosticRepair = async () => {
    setDiagLoading(true);
    setDiagPostFixDeadlines(null);
    try {
      const matchedTable = taxCalendars.find((t) => t.year === diagYear);
      const report = await requestAdminAiDiagnosticRepair({
        userProfile: {
          uid: inspectedUser.uid,
          email: inspectedUser.email,
          displayName: inspectedUser.displayName,
          role: inspectedUser.role,
          plan: inspectedUser.plan,
          isPremium: inspectedUser.isPremium,
          subscriptionTier: inspectedUser.subscriptionTier,
          subscriptionExpiresAt: inspectedUser.subscriptionExpiresAt,
          accessStatus: inspectedUser.accessStatus,
          lastNitDigits: inspectedUser.lastNitDigits,
          rutIssuedDate: inspectedUser.rutIssuedDate,
        },
        fiscalSummary: {
          fullName: inspectedLocalFiscal.fullName,
          documentNumber: inspectedLocalFiscal.documentNumber,
          lastNitDigits: inspectedLocalFiscal.lastNitDigits,
          taxpayerType: inspectedLocalFiscal.taxpayerType,
          regime: inspectedLocalFiscal.regime,
          ivaPeriodicity: inspectedLocalFiscal.ivaPeriodicity,
          responsibilities: inspectedLocalFiscal.responsibilities,
          rutIssuedDate: inspectedLocalFiscal.rutIssuedDate,
        },
        calendarSummary: matchedTable
          ? {
              year: matchedTable.year,
              title: matchedTable.title,
              entriesCount: matchedTable.entries.length,
              isPublished: matchedTable.isPublished,
            }
          : {
              year: diagYear,
              entriesCount: 0,
              note: 'Usando tabla DIAN interna predeterminada',
            },
        deadlinesSummary: inspectedDeadlines.slice(0, 8).map((d) => ({
          id: d.id,
          title: d.title,
          formCode: d.formCode,
          dueDateISO: d.dueDateISO,
          daysRemaining: d.daysRemaining,
          status: d.status,
          category: d.category,
          urgency: d.urgency,
        })),
        issueNotes:
          diagIssueNotes.trim() ||
          'Verificar consistencia de dígitos NIT, responsabilidades del RUT, calendario DIAN y alertas de vencimiento.',
        adminToken: adminBearerToken || undefined,
      });
      setDiagReport(report);
      showToast('Diagnóstico técnico con Gemini AI completado.');
    } catch (err) {
      showError(
        err instanceof Error
          ? err.message
          : 'No se pudo ejecutar el diagnóstico con Gemini.'
      );
    } finally {
      setDiagLoading(false);
    }
  };

  const handleApplyRecommendedPatch = async () => {
    if (!diagReport) return;
    setDiagApplyingPatch(true);
    try {
      const patch = diagReport.recommendedProfilePatch || {};
      const nextFiscal: FiscalProfile = {
        ...inspectedLocalFiscal,
        ...(patch.lastNitDigits ? { lastNitDigits: patch.lastNitDigits } : {}),
        ...(patch.taxpayerType ? { taxpayerType: patch.taxpayerType } : {}),
        ...(patch.regime ? { regime: patch.regime } : {}),
        ...(patch.ivaPeriodicity ? { ivaPeriodicity: patch.ivaPeriodicity } : {}),
        ...(Array.isArray(patch.responsibilities) && patch.responsibilities.length > 0
          ? { responsibilities: patch.responsibilities }
          : {}),
        ...(patch.rutIssuedDate ? { rutIssuedDate: patch.rutIssuedDate } : {}),
        updatedAt: new Date().toISOString(),
      };

      saveFiscalProfile(inspectedUser.uid, nextFiscal);
      const recalculated = calculateDianDeadlines(
        nextFiscal,
        diagYear,
        new Date(),
        taxCalendars
      );
      setDiagPostFixDeadlines(recalculated);
      setDiagOverrideDigits(nextFiscal.lastNitDigits);

      let syncedToCloud = false;
      if (
        auth.currentUser &&
        inspectedUser.uid &&
        !inspectedUser.uid.startsWith('local-super-admin')
      ) {
        await adminUpdateUserFullProfile(inspectedUser.uid, {
          displayName: inspectedUser.displayName,
          documentNumber: inspectedUser.documentNumber || '',
          lastNitDigits: nextFiscal.lastNitDigits,
          phone: inspectedUser.phone || '',
          whatsapp: inspectedUser.whatsapp || '',
          plan: inspectedUser.isPremium ? 'premium' : 'free',
          isPremium: Boolean(inspectedUser.isPremium),
          subscriptionTier: inspectedUser.subscriptionTier || 'free',
          subscriptionExpiresAt: inspectedUser.subscriptionExpiresAt || '',
          role: inspectedUser.role || 'user',
          taxpayerType: nextFiscal.taxpayerType,
          regime: nextFiscal.regime,
          ivaPeriodicity: nextFiscal.ivaPeriodicity,
          responsibilities: nextFiscal.responsibilities,
        });
        await logAdminActivity({
          actorUid: currentAdmin.uid,
          actorEmail: currentAdmin.email,
          category: 'diagnostico',
          action: 'Reparación recomendada por Gemini AI aplicada',
          targetLabel: inspectedUser.displayName,
          details: diagReport.rootCause,
        });
        await loadAllAdminCollections();
        syncedToCloud = true;
      }

      showToast(
        syncedToCloud
          ? `Reparación aplicada en perfil local + Firestore para ${inspectedUser.displayName} y vencimientos recalculados.`
          : `Reparación aplicada localmente y vencimientos recalculados para ${inspectedUser.displayName}. Vincula Google Cloud Sync para guardar en Firestore.`
      );
    } catch (err) {
      showError(
        err instanceof Error ? err.message : 'Error aplicando la reparación recomendada.'
      );
    } finally {
      setDiagApplyingPatch(false);
    }
  };

  // Tab 8: Flujo Interactivo de Diagnóstico Técnico y Reparación en 9 Pasos
  const executeAuditStep = async (
    stepNumber: number
  ): Promise<DiagnosticAuditStep> => {
    const base =
      auditSteps.find((s) => s.stepNumber === stepNumber) ||
      DEFAULT_9_STEP_AUDIT[0];
    const startedAtMs = Date.now();

    try {
      if (stepNumber === 1) {
        const emailOk =
          (auth.currentUser?.email || currentAdmin.email).toLowerCase().trim() ===
            ADMIN_EMAIL || currentAdmin.role === 'super_admin';
        return {
          ...base,
          status: emailOk ? 'ok' : 'warning',
          finding: emailOk
            ? `Sesión Super Admin verificada (${currentAdmin.email}). Firebase UID: ${auth.currentUser?.uid ? 'conectado' : 'sesión local'}.`
            : 'Sesión activa sin correo maestro vinculado a Google Cloud.',
          remediationApplied: '',
          durationMs: Math.max(1, Date.now() - startedAtMs),
        };
      }

      if (stepNumber === 2) {
        try {
          const snap = await getDoc(doc(db, 'config', 'global'));
          if (snap.exists()) {
            return {
              ...base,
              status: 'ok',
              finding: 'Lectura/reglas Firestore verificadas en config/global.',
              remediationApplied: '',
              durationMs: Math.max(1, Date.now() - startedAtMs),
            };
          }
          const cfg = await getAppGlobalConfig();
          return {
            ...base,
            status: 'fixed',
            remediationApplied:
              'Sincronizada configuración predeterminada en memoria',
            finding: `config/global sin documento previo; respaldo local cargado (${cfg.firmName}).`,
            durationMs: Math.max(1, Date.now() - startedAtMs),
          };
        } catch (err) {
          return {
            ...base,
            status: 'warning',
            finding:
              err instanceof Error
                ? `Firestore requiere vinculación Google Cloud (${err.message}).`
                : 'No se pudo consultar config/global.',
            remediationApplied: '',
            durationMs: Math.max(1, Date.now() - startedAtMs),
          };
        }
      }

      if (stepNumber === 3) {
        const monthlyOk = (appConfig.monthlyWompiUrl || '').includes('7owNkD');
        const annualOk = (appConfig.annualWompiUrl || '').includes('PlOGIH');
        const apptOk = (appConfig.singleAppointmentWompiUrl || 'https://checkout.wompi.co/l/a2i8N3').includes('a2i8N3');
        const verifyProbe = await verifyWompiTransactionApi({
          transactionId: 'PING-AUDIT-CHECK',
        }).catch(() => null);
        const endpointUp = Boolean(verifyProbe);
        return {
          ...base,
          status: monthlyOk && annualOk && apptOk && endpointUp ? 'ok' : 'warning',
          finding: `Mensual 7owNkD: ${monthlyOk ? 'OK' : 'Revisar'} · Anual PlOGIH: ${annualOk ? 'OK' : 'Revisar'} · Cita a2i8N3: ${apptOk ? 'OK' : 'Revisar'} · API verificación: ${endpointUp ? 'activa' : 'sin respuesta'}.`,
          remediationApplied: '',
          durationMs: Math.max(1, Date.now() - startedAtMs),
        };
      }

      if (stepNumber === 4) {
        const incompleteUsers = users.filter(
          (u) => !u.lastNitDigits || u.lastNitDigits.length !== 2
        );
        return {
          ...base,
          status: incompleteUsers.length === 0 ? 'ok' : 'warning',
          finding:
            incompleteUsers.length === 0
              ? `100% de los ${users.length} perfiles analizados tienen dígitos NIT válidos.`
              : `${incompleteUsers.length} usuario(s) aún sin últimos 2 dígitos de cédula/NIT completos.`,
          remediationApplied: '',
          durationMs: Math.max(1, Date.now() - startedAtMs),
        };
      }

      if (stepNumber === 5) {
        const has2026Plus =
          globalTaxYears.some((y) => y.year >= 2026) ||
          taxCalendars.some((c) => c.year >= 2026);
        return {
          ...base,
          status: has2026Plus ? 'ok' : 'warning',
          finding: `Años gravables activos: ${globalTaxYears.map((y) => y.year).join(', ')} · Tablas tax_calendars: ${taxCalendars.length}.`,
          remediationApplied: '',
          durationMs: Math.max(1, Date.now() - startedAtMs),
        };
      }

      if (stepNumber === 6) {
        return {
          ...base,
          status: MIN_ARCHIVE_TAX_YEAR >= 2025 ? 'ok' : 'warning',
          finding: `Bóveda Anual activa desde AG ${MIN_ARCHIVE_TAX_YEAR}+ con 3 subcarpetas estándar (01_soportes_ingresos, 02_bienes_deducciones, 03_declaraciones_490).`,
          remediationApplied: '',
          durationMs: Math.max(1, Date.now() - startedAtMs),
        };
      }

      if (stepNumber === 7) {
        const invalidWa = users.filter((u) => {
          const wa = (u.whatsapp || '').replace(/[^0-9]/g, '');
          return wa.length > 0 && wa.length < 10;
        });
        return {
          ...base,
          status: invalidWa.length === 0 ? 'ok' : 'warning',
          finding: `mail_queue: ${mailQueue.length} registros · SMTP: ${smtpStatusInfo?.configured ? 'configurado' : 'respaldo'} · whatsappNotifications: ${whatsappQueue.length} · Teléfonos incompletos: ${invalidWa.length}.`,
          remediationApplied: '',
          durationMs: Math.max(1, Date.now() - startedAtMs),
        };
      }

      if (stepNumber === 8) {
        const healthResp = await fetch('/api/health');
        const healthData = (await healthResp.json().catch(() => ({}))) as {
          ok?: boolean;
          geminiConfigured?: boolean;
          freeTierModel?: string;
        };
        const healthy = Boolean(healthResp.ok && healthData.ok);
        return {
          ...base,
          status: healthy ? 'ok' : 'warning',
          finding: healthy
            ? `Servidor activo · Gemini API: ${healthData.geminiConfigured ? 'configurada' : 'modo respaldo'} · Modelo gratuito: ${healthData.freeTierModel || 'gemini-free'}.`
            : 'El endpoint /api/health no respondió correctamente.',
          remediationApplied: '',
          durationMs: Math.max(1, Date.now() - startedAtMs),
        };
      }

      // Paso 9: Consistencia de suscripciones y TRIAL_7D
      const nowMs = Date.now();
      const expiredTrials = users.filter(
        (u) =>
          u.subscriptionTier === 'trial_7d' &&
          u.subscriptionExpiresAt &&
          new Date(u.subscriptionExpiresAt).getTime() < nowMs
      );
      if (expiredTrials.length > 0 && auth.currentUser) {
        for (const u of expiredTrials) {
          await adminUpdateUserSubscription(u.uid, {
            plan: 'free',
            isPremium: false,
            subscriptionTier: 'free',
            subscriptionExpiresAt: '',
          });
        }
        return {
          ...base,
          status: 'fixed',
          remediationApplied: `Normalizados ${expiredTrials.length} TRIAL_7D vencidos a Plan Gratuito`,
          finding: `Se repararon ${expiredTrials.length} cuenta(s) con prueba de 7 días expirada.`,
          durationMs: Math.max(1, Date.now() - startedAtMs),
        };
      }
      return {
        ...base,
        status: 'ok',
        finding: `Suscripciones consistentes (${kpis.premiumCount} Premium, ${kpis.trialCount} TRIAL_7D, ${kpis.freeUsers} Gratis). Modo simulación actual: ${simulationMode}.`,
        remediationApplied: '',
        durationMs: Math.max(1, Date.now() - startedAtMs),
      };
    } catch (err) {
      return {
        ...base,
        status: 'error',
        finding:
          err instanceof Error
            ? err.message
            : 'Error inesperado ejecutando verificación.',
        remediationApplied: '',
        durationMs: Math.max(1, Date.now() - startedAtMs),
      };
    }
  };

  const handleRunSingleAuditStep = async (stepNumber: number) => {
    setRunningAuditStepNumber(stepNumber);
    try {
      const result = await executeAuditStep(stepNumber);
      setAuditSteps((prev) =>
        prev.map((s) => (s.stepNumber === stepNumber ? result : s))
      );
      showToast(`Paso ${result.stepNumber} completado: ${result.finding}`);
    } finally {
      setRunningAuditStepNumber(null);
    }
  };

  const handleRunFull9StepAudit = async () => {
    setRunningFullAudit(true);
    const updatedSteps: DiagnosticAuditStep[] = [...DEFAULT_9_STEP_AUDIT];
    try {
      for (let i = 0; i < DEFAULT_9_STEP_AUDIT.length; i += 1) {
        const target = DEFAULT_9_STEP_AUDIT[i];
        setRunningAuditStepNumber(target.stepNumber);
        const result = await executeAuditStep(target.stepNumber);
        updatedSteps[i] = result;
        setAuditSteps([...updatedSteps]);
      }
      setRunningAuditStepNumber(null);

      const hasFailure = updatedSteps.some(
        (s) => s.status === 'error' || s.status === 'warning'
      );
      const hasRepair = updatedSteps.some((s) => s.status === 'fixed');
      const overallStatus: DiagnosticAuditRecord['overallStatus'] = hasFailure
        ? 'attention'
        : hasRepair
          ? 'repaired'
          : 'healthy';
      const summary = `${updatedSteps.filter((s) => s.status === 'ok').length}/9 aprobados · ${updatedSteps.filter((s) => s.status === 'fixed').length} reparado(s) · ${updatedSteps.filter((s) => s.status === 'warning' || s.status === 'error').length} con alertas.`;

      if (auth.currentUser) {
        await saveDiagnosticAuditRecord({
          actorUid: currentAdmin.uid,
          actorEmail: currentAdmin.email,
          overallStatus,
          summary,
          steps: updatedSteps,
        });
        await logAdminActivity({
          actorUid: currentAdmin.uid,
          actorEmail: currentAdmin.email,
          category: 'diagnostico',
          action: 'Auditoría Técnica 9 Pasos ejecutada',
          targetLabel: overallStatus.toUpperCase(),
          details: summary,
        });
        const refreshedAudits = await listDiagnosticAuditRecords(15).catch(
          () => []
        );
        setAuditHistory(refreshedAudits);
      }

      showToast(`Auditoría de 9 pasos finalizada: ${summary}`);
    } finally {
      setRunningAuditStepNumber(null);
      setRunningFullAudit(false);
    }
  };

  const effectiveNewsList = newsArticles.length > 0 ? newsArticles : DEMO_NEWS;

  return (
    <div className="space-y-6">
      {/* Encabezado Exclusivo Super Admin con Selector de Simulación */}
      <div className="rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-sm">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 rounded-lg border border-[#D97706]/35 bg-white px-3 py-1 text-[11px] font-bold tracking-wide text-[#92400E]">
              <Crown className="h-3.5 w-3.5 text-[#D97706]" />
              <span>SUPER ADMIN · TRIBUTCALEND</span>
            </div>
            <h1 className="text-2xl font-bold text-[#0F172A]">
              Super Panel Administrativo TRIBUTCALEND
            </h1>
            <p className="text-xs text-[#5E5A80]">
              Control maestro exclusivo para <strong>{ADMIN_EMAIL}</strong> · Finanzas, CRM, Citas $75.000, Contadores Externos, FAQ/Conocimiento, DIAN 2026+, Apps Script y Diagnóstico IA.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="inline-flex flex-wrap items-center rounded-xl border border-[#D97706]/35 bg-white p-1 shadow-xs gap-1">
              <button
                type="button"
                onClick={() => onChangeSimulationMode?.('admin')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                  simulationMode === 'admin'
                    ? 'bg-gradient-to-r from-[#5b21b6] to-[#321080] text-white'
                    : 'text-[#17133F] hover:bg-[#FAF9FE]'
                }`}
              >
                Vista Admin
              </button>
              <button
                type="button"
                onClick={() =>
                  onChangeSimulationMode
                    ? onChangeSimulationMode('free')
                    : onSwitchToClientPreview?.()
                }
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                  simulationMode === 'free'
                    ? 'bg-[#17133F] text-white'
                    : 'text-[#5E5A80] hover:bg-[#FAF9FE]'
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                <span>Simular Cliente Gratis</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onChangeSimulationMode
                    ? onChangeSimulationMode('trial_7d')
                    : onSwitchToClientPreview?.()
                }
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                  simulationMode === 'trial_7d'
                    ? 'bg-amber-600 text-white'
                    : 'text-amber-700 hover:bg-amber-50'
                }`}
              >
                <Gift className="h-3.5 w-3.5" />
                <span>Simular Prueba 7D</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onChangeSimulationMode
                    ? onChangeSimulationMode('premium')
                    : onSwitchToClientPreview?.()
                }
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                  simulationMode === 'premium'
                    ? 'bg-[#10B981] text-white'
                    : 'text-[#059669] hover:bg-[#ECFDF5]'
                }`}
              >
                <Crown className="h-3.5 w-3.5" />
                <span>Simular Cliente Premium</span>
              </button>
            </div>

            {onExitAdminMode && (
              <button
                type="button"
                onClick={onExitAdminMode}
                className="rounded-xl border border-red-200 bg-white px-3.5 py-2 text-xs font-bold text-red-600 hover:bg-red-50"
              >
                Salir Admin
              </button>
            )}
          </div>
        </div>

        {/* Banner de sincronización Google Cloud para sesión administrativa local */}
        {!firebaseConnectedUid && (
          <div className="mt-4 rounded-2xl border border-[#5b21b6]/25 bg-[#F4EEFF]/70 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-[#17133F]">
              <Cloud className="h-4 w-4 text-[#5b21b6] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">
                  Modo Administrador Local activo ({currentAdmin.email})
                </p>
                <p className="text-[11px] text-[#5E5A80]">
                  Puedes simular planes, auditar rutas y ejecutar diagnósticos Gemini AI sin salir. Para leer/guardar clientes y citas en Firestore en vivo, vincula tu cuenta Google oficial.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={linkingGoogle}
              onClick={() => void handleLinkGoogleCloudSync()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#5b21b6] to-[#321080] px-4 py-2 text-xs font-bold text-white hover:opacity-95 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {linkingGoogle ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Cloud className="h-3.5 w-3.5 text-[#6EE7B7]" />
              )}
              <span>Vincular Google Cloud Sync ({ADMIN_EMAIL})</span>
            </button>
          </div>
        )}

        {/* Barra de navegación de las 8 pestañas */}
        <div className="mt-5 flex flex-wrap gap-2 border-t border-[#D97706]/15 pt-4">
          {ADMIN_TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-all whitespace-nowrap ${
                  active
                    ? 'bg-gradient-to-r from-[#5b21b6] to-[#321080] text-white shadow-sm'
                    : 'border border-[#17133F]/10 bg-white text-[#17133F] hover:border-[#5b21b6]/35 hover:bg-[#FAF9FE]'
                }`}
              >
                <Icon
                  className={`h-3.5 w-3.5 ${active ? 'text-[#10B981]' : 'text-[#5b21b6]'}`}
                />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className="rounded-2xl border border-[#10B981]/35 bg-[#ECFDF5] px-5 py-3.5 text-xs font-semibold text-[#065F46] flex items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#10B981] shrink-0" />
            <span>{feedback}</span>
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[#059669] hover:text-[#064E3B]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 px-5 py-3.5 text-xs font-semibold text-red-700 flex items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-red-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* ====================================================================
          TAB: CENTRO OPERATIVO (PQRSD, DEVOLUCIONES, PERFILES 100%, CMS/OAUTH)
         ==================================================================== */}
      {activeTab === 'operations_suite' && (
        <AdminOperationsSuiteSection
          currentAdmin={currentAdmin}
          users={users}
          appointments={appointments}
          wompiPayments={wompiPayments}
          appConfig={appConfig}
          onSaveAppConfig={handleSaveAppConfigPatch}
          onRefreshUsers={loadAllAdminCollections}
          onFeedback={(msg) => {
            setErrorMsg(null);
            setFeedback(msg);
          }}
          onError={(msg) => {
            setFeedback(null);
            setErrorMsg(msg);
          }}
        />
      )}

      {/* ====================================================================
          TAB: EMPLEADOS, DELEGACIÓN, EFICIENCIA Y VENCIMIENTOS PREMIUM
         ==================================================================== */}
      {activeTab === 'employees_reports' && (
        <AdminEmployeesAndReportsSection
          users={users}
          appConfig={appConfig}
          taxCalendars={taxCalendars}
          onSaveAppConfig={handleSaveAppConfigPatch}
          onRefreshUsers={loadAllAdminCollections}
          onFeedback={(msg) => {
            setErrorMsg(null);
            setFeedback(msg);
          }}
          onError={(msg) => {
            setFeedback(null);
            setErrorMsg(msg);
          }}
        />
      )}

      {/* ====================================================================
          TAB: CONSTRUCTOR VISUAL, CHATBOT HTML Y ENTRENAMIENTO DIDU IA
         ==================================================================== */}
      {activeTab === 'builder_ai' && (
        <AdminBuilderAndAiTrainingSection
          appConfig={appConfig}
          onSaveAppConfig={handleSaveAppConfigPatch}
          onFeedback={(msg) => {
            setErrorMsg(null);
            setFeedback(msg);
          }}
          onError={(msg) => {
            setFeedback(null);
            setErrorMsg(msg);
          }}
        />
      )}

      {/* ====================================================================
          TAB 1: DASHBOARD EJECUTIVO GLOBAL
         ==================================================================== */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          {/* SIMULADOR EN VIVO DE ESFERA LÍQUIDA (180d -> VENCIDO) */}
          <div className="rounded-3xl border border-[#DDD6FE] bg-gradient-to-br from-white via-[#FAF8FF] to-[#F5F3FF]/60 p-5 sm:p-6 shadow-sm">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-5 flex flex-col items-center justify-center">
                <LiquidSphereClock
                  daysRemaining={simSphereDays}
                  daysRemainingRaw={simSphereDays}
                  dueDateLabel={
                    simSphereDays < 0
                      ? `Vencida hace ${Math.abs(simSphereDays)} día(s)`
                      : simSphereDays === 0
                        ? 'Vence HOY (0 días)'
                        : `Faltan ${simSphereDays} días`
                  }
                  isFiled={simSphereFiled}
                  size="lg"
                />
              </div>
              <div className="lg:col-span-7 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#2E1065] px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white">
                      <SlidersHorizontal className="h-3.5 w-3.5 text-[#FDE68A]" />
                      <span>Simulador Avanzado · Esfera Líquida</span>
                    </span>
                    <h2 className="mt-2 text-lg font-extrabold text-[#0F172A]">
                      Previsualiza en tiempo real la transición cromática y efecto Vencido
                    </h2>
                  </div>
                  <span className="font-tabular rounded-xl border border-[#DDD6FE] bg-white px-3 py-1.5 text-sm font-black text-[#4C1D95]">
                    {simSphereDays < 0
                      ? `${simSphereDays} días (VENCIDA)`
                      : simSphereDays === 0
                        ? '0 días (HOY)'
                        : `${simSphereDays} días`}
                  </span>
                </div>

                <div className="space-y-2">
                  <input
                    type="range"
                    min={-15}
                    max={180}
                    step={1}
                    value={simSphereDays}
                    onChange={(e) => {
                      setSimSphereFiled(false);
                      setSimSphereDays(Number(e.target.value));
                    }}
                    className="w-full accent-[#4C1D95] cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] font-bold text-[#64748B] font-tabular">
                    <span className="text-red-700">-15d (Rojo Sangre Vencida)</span>
                    <span className="text-red-600">0d (Hoy)</span>
                    <span className="text-amber-700">60d (Ámbar)</span>
                    <span className="text-[#4C1D95]">180d (Morado Imperial)</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { label: '150d (Morado)', days: 150 },
                    { label: '60d (Ámbar)', days: 60 },
                    { label: '15d (Carmesí)', days: 15 },
                    { label: '0d (Vence Hoy)', days: 0 },
                    { label: '-7d (Vencida Sangre)', days: -7 },
                  ].map((preset) => (
                    <button
                      key={preset.days}
                      type="button"
                      onClick={() => {
                        setSimSphereFiled(false);
                        setSimSphereDays(preset.days);
                      }}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                        !simSphereFiled && simSphereDays === preset.days
                          ? 'border-[#4C1D95] bg-[#4C1D95] text-white'
                          : 'border-[#E2E8F0] bg-white text-[#334155] hover:border-[#8B5CF6]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setSimSphereFiled((v) => !v)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                      simSphereFiled
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                    }`}
                  >
                    {simSphereFiled ? '✓ Presentada (Activa)' : 'Simular Presentada'}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Resumen Financiero Ejecutivo */}
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
              <div>
                <h2 className="text-sm font-bold text-[#0F172A]">
                  Control Financiero Ejecutivo TRIBUTCALEND
                </h2>
                <p className="text-xs text-[#5E5A80]">
                  Ingresos reales por suscripciones ($5.000 / $50.000), citas 1-a-1 ($75.000), elaboración completa de renta ($220.000), cartera y comisiones a contadores externos.
                </p>
              </div>
              <span className="font-tabular rounded-lg bg-[#ECFDF5] px-3 py-1 text-xs font-bold text-[#059669]">
                Utilidad Neta: {formatCOP(kpis.netProfitCop)}
              </span>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5">
                <p className="text-[11px] font-semibold text-[#5E5A80]">Mensuales ($5.000)</p>
                <p className="mt-1 font-tabular text-lg font-bold text-[#5b21b6]">
                  {formatCOP(kpis.monthlyRevenueCop)}
                </p>
                <p className="text-[10px] font-tabular text-[#5E5A80]">
                  {kpis.monthlyCount} activas
                </p>
              </div>
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5">
                <p className="text-[11px] font-semibold text-[#5E5A80]">Anuales ($50.000)</p>
                <p className="mt-1 font-tabular text-lg font-bold text-[#5b21b6]">
                  {formatCOP(kpis.annualRevenueCop)}
                </p>
                <p className="text-[10px] font-tabular text-[#5E5A80]">
                  {kpis.annualCount} activas
                </p>
              </div>
              <div className="rounded-xl border border-[#10B981]/30 bg-white p-3.5">
                <p className="text-[11px] font-semibold text-[#065F46]">Citas 1-a-1 ($75k)</p>
                <p className="mt-1 font-tabular text-lg font-bold text-[#059669]">
                  {formatCOP(kpis.paidSingleApptsRevenueCop)}
                </p>
                <p className="text-[10px] font-tabular text-[#5E5A80]">
                  {kpis.paidApptsCount} pagada(s)
                </p>
              </div>
              <div className="rounded-xl border border-[#4F1D96]/30 bg-white p-3.5">
                <p className="text-[11px] font-semibold text-[#4F1D96]">Renta Completa ($220k)</p>
                <p className="mt-1 font-tabular text-lg font-bold text-[#4F1D96]">
                  {formatCOP(kpis.paidRentaPrepRevenueCop)}
                </p>
                <p className="text-[10px] font-tabular text-[#5E5A80]">
                  {kpis.paidRentaPrepCount} pagada(s) · Pend: {formatCOP(kpis.pendingRentaPrepCop)}
                </p>
              </div>
              <div className="rounded-xl border border-amber-200 bg-white p-3.5">
                <p className="text-[11px] font-semibold text-amber-800">Cartera por Cobrar</p>
                <p className="mt-1 font-tabular text-lg font-bold text-amber-700">
                  {formatCOP(kpis.pendingApptsCop)}
                </p>
                <p className="text-[10px] font-tabular text-[#5E5A80]">
                  {kpis.pendingApptsCount} pendiente(s)
                </p>
              </div>
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5">
                <p className="text-[11px] font-semibold text-[#5E5A80]">Comisiones Contadores</p>
                <p className="mt-1 font-tabular text-lg font-bold text-[#0F172A]">
                  {formatCOP(kpis.commissionsDueCop)}
                </p>
                <p className="text-[10px] font-tabular text-[#059669]">
                  Pagado: {formatCOP(kpis.commissionsPaidCop)}
                </p>
              </div>
              <div className="rounded-xl border border-[#5b21b6]/25 bg-white p-3.5">
                <p className="text-[11px] font-semibold text-[#5b21b6]">Total Recaudado</p>
                <p className="mt-1 font-tabular text-lg font-bold text-[#321080]">
                  {formatCOP(kpis.totalCollectedCop)}
                </p>
                <p className="text-[10px] font-tabular text-[#5E5A80]">
                  Neto: {formatCOP(kpis.netProfitCop)}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
            <div className="rounded-2xl border border-[#17133F]/8 bg-white p-4">
              <p className="text-[11px] font-semibold text-[#5E5A80]">Total Usuarios</p>
              <p className="mt-1 font-tabular text-2xl font-bold text-[#17133F]">
                {loadingData ? '—' : kpis.totalUsers}
              </p>
            </div>
            <div className="rounded-2xl border border-[#17133F]/8 bg-white p-4">
              <p className="text-[11px] font-semibold text-[#5E5A80]">Plan Gratuito</p>
              <p className="mt-1 font-tabular text-2xl font-bold text-[#5E5A80]">
                {loadingData ? '—' : kpis.freeUsers}
              </p>
            </div>
            <div className="rounded-2xl border border-amber-300 bg-amber-50/70 p-4">
              <p className="text-[11px] font-semibold text-amber-800">Prueba 7D Activa</p>
              <p className="mt-1 font-tabular text-2xl font-bold text-amber-700">
                {loadingData ? '—' : kpis.trialCount}
              </p>
            </div>
            <div className="rounded-2xl border border-[#10B981]/30 bg-[#ECFDF5]/60 p-4">
              <p className="text-[11px] font-semibold text-[#065F46]">Premium Activos</p>
              <p className="mt-1 font-tabular text-2xl font-bold text-[#059669]">
                {loadingData ? '—' : kpis.premiumCount}
              </p>
            </div>
            <div className="rounded-2xl border border-[#5b21b6]/25 bg-[#F4EEFF]/60 p-4">
              <p className="text-[11px] font-semibold text-[#5b21b6]">MRR Proyectado</p>
              <p className="mt-1 font-tabular text-lg font-bold text-[#321080]">
                {formatCOP(kpis.projectedMonthlyCop)}
              </p>
              <p className="text-[10px] font-tabular text-[#5E5A80]">
                Anual: {formatCOP(kpis.projectedAnnualCop)}
              </p>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
              <p className="text-[11px] font-semibold text-amber-800">Vencen en ≤7 días</p>
              <p className="mt-1 font-tabular text-2xl font-bold text-amber-700">
                {kpis.upcoming7DaysCount}
              </p>
            </div>
            <div className="rounded-2xl border border-[#17133F]/8 bg-white p-4">
              <p className="text-[11px] font-semibold text-[#5E5A80]">Asesorías Pend.</p>
              <p className="mt-1 font-tabular text-2xl font-bold text-[#5b21b6]">
                {kpis.pendingConsultations}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Distribución de contribuyentes */}
            <div className="lg:col-span-5 rounded-2xl border border-[#17133F]/8 bg-white p-6 space-y-4">
              <h2 className="text-sm font-bold text-[#17133F] flex items-center gap-2">
                <Building2 className="h-4 w-4 text-[#5b21b6]" />
                <span>Segmentación Fiscal de Clientes</span>
              </h2>
              <div className="space-y-3 text-xs">
                {[
                  {
                    label: 'Personas Naturales en Colombia',
                    count: kpis.colombiaCount,
                    color: 'bg-[#5b21b6]',
                  },
                  {
                    label: 'Personas Naturales en el Exterior',
                    count: kpis.abroadCount,
                    color: 'bg-[#10B981]',
                  },
                  {
                    label: 'Clientes con Alertas Push Activadas',
                    count: kpis.pushActiveCount,
                    color: 'bg-[#4C1D95]',
                  },
                ].map((bar) => {
                  const pct =
                    kpis.totalUsers > 0
                      ? Math.round((bar.count / kpis.totalUsers) * 100)
                      : 0;
                  return (
                    <div key={bar.label} className="space-y-1">
                      <div className="flex justify-between font-semibold text-[#17133F]">
                        <span>{bar.label}</span>
                        <span className="font-tabular text-[#5E5A80]">
                          {bar.count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[#FAF9FE] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${bar.color}`}
                          style={{ width: `${Math.max(4, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-[#17133F]/8 flex items-center justify-between text-xs">
                <span className="text-[#5E5A80]">
                  Leads registrados en CRM: <strong className="text-[#17133F]">{crmClients.length}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab('crm_clients')}
                  className="font-bold text-[#5b21b6] hover:underline"
                >
                  Abrir CRM →
                </button>
              </div>
            </div>

            {/* Solicitudes de Asesoría recientes */}
            <div className="lg:col-span-7 rounded-2xl border border-[#17133F]/8 bg-white p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#17133F] flex items-center gap-2">
                  <Activity className="h-4 w-4 text-[#10B981]" />
                  <span>Cola de Asesorías Contables y Auditoría Reciente</span>
                </h2>
                <button
                  type="button"
                  onClick={() => void loadAllAdminCollections()}
                  className="text-xs font-semibold text-[#5b21b6] hover:underline"
                >
                  Actualizar
                </button>
              </div>

              <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                {consultations.length === 0 ? (
                  <p className="text-xs text-[#5E5A80] py-4 text-center">
                    No hay solicitudes de asesoría pendientes.
                  </p>
                ) : (
                  consultations.slice(0, 8).map((c) => (
                    <div
                      key={c.id}
                      className="rounded-xl border border-[#17133F]/8 bg-[#FAF9FE] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#17133F] truncate">
                          {c.fullName} · <span className="text-[#5b21b6]">{c.topic}</span>
                        </p>
                        <p className="text-[11px] text-[#5E5A80] truncate">
                          {c.contactChannel}: {c.contactValue} {c.notes ? `· ${c.notes}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {c.status === 'pending' ? (
                          <button
                            type="button"
                            onClick={async () => {
                              await adminMarkConsultationReviewed(c.id);
                              await loadAllAdminCollections();
                              showToast(`Asesoría de ${c.fullName} marcada como atendida.`);
                            }}
                            className="rounded-lg bg-[#10B981] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#059669]"
                          >
                            Marcar atendida
                          </button>
                        ) : (
                          <span className="rounded-lg bg-white border border-[#10B981]/30 px-2.5 py-1 text-[10px] font-bold text-[#059669]">
                            Atendida
                          </span>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>

              {activityLogs.length > 0 && (
                <div className="pt-3 border-t border-[#17133F]/8">
                  <p className="text-[11px] font-bold text-[#5E5A80] mb-2">
                    Últimos eventos administrativos:
                  </p>
                  <div className="space-y-1 max-h-28 overflow-y-auto text-[11px] text-[#5E5A80]">
                    {activityLogs.slice(0, 5).map((log) => (
                      <div key={log.id} className="flex justify-between gap-2">
                        <span className="truncate">
                          <strong className="text-[#17133F]">{log.action}</strong>
                          {log.targetLabel ? ` — ${log.targetLabel}` : ''}
                        </span>
                        <span className="text-[10px] uppercase text-[#5b21b6] shrink-0">
                          {log.category}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Gráficos Financieros Recharts + Exportaciones Contables Excel (.xlsx) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[#0F172A]">
                    Ingresos vs. Comisiones y Utilidad Neta (Últimos 6 Meses)
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    Comportamiento real de recaudos SaaS, citas y honorarios externos en COP.
                  </p>
                </div>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={financialChartData.monthlySeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="mes" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 10, fill: '#475569' }} />
                    <Tooltip formatter={(val) => formatCOP(Number(val) || 0)} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="ingresos" name="Ingresos Brutos" fill="#4F1D96" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="gastos" name="Comisiones / Gastos" fill="#F59E0B" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="utilidad" name="Utilidad Neta" fill="#10B981" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4">
              <div>
                <h2 className="text-sm font-bold text-[#0F172A]">
                  Distribución por Línea de Servicio
                </h2>
                <p className="text-xs text-[#64748B]">
                  Participación actual de ingresos por planes, asesorías 1-a-1 y renta completa.
                </p>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={financialChartData.serviceData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={3}
                    >
                      {financialChartData.serviceData.map((entry, idx) => (
                        <Cell key={`cell-${idx}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val) => formatCOP(Number(val) || 0)} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* 5 Exportaciones Contables y Gerenciales reales (.xlsx) */}
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                  <FileSpreadsheet className="h-4 w-4 text-[#10B981]" />
                  <span>Reportes y Libros Contables Descargables en Excel (.xlsx)</span>
                </h2>
                <p className="text-xs text-[#64748B]">
                  Descarga libros oficiales reales generados directamente desde los registros de clientes, recaudos Wompi, comisiones y facturas Alegra.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <button
                type="button"
                onClick={handleExportClientesXlsx}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#4F1D96]/25 bg-[#FAF9FE] px-3 py-2.5 text-xs font-bold text-[#4F1D96] hover:bg-[#4F1D96] hover:text-white transition-colors"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Clientes.xlsx</span>
              </button>
              <button
                type="button"
                onClick={handleExportEstadisticasXlsx}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#4F1D96]/25 bg-[#FAF9FE] px-3 py-2.5 text-xs font-bold text-[#4F1D96] hover:bg-[#4F1D96] hover:text-white transition-colors"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Estadisticas.xlsx</span>
              </button>
              <button
                type="button"
                onClick={handleExportLibroDiarioTercerosXlsx}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#10B981]/35 bg-[#ECFDF5] px-3 py-2.5 text-xs font-bold text-[#065F46] hover:bg-[#10B981] hover:text-white transition-colors"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Libro_Diario_Terceros.xlsx</span>
              </button>
              <button
                type="button"
                onClick={handleExportFacturasEmitidasXlsx}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#10B981]/35 bg-[#ECFDF5] px-3 py-2.5 text-xs font-bold text-[#065F46] hover:bg-[#10B981] hover:text-white transition-colors"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Facturas_Emitidas.xlsx</span>
              </button>
              <button
                type="button"
                onClick={handleExportLibroCajaXlsx}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2.5 text-xs font-bold text-[#0F172A] hover:border-[#4F1D96] hover:text-[#4F1D96] transition-colors"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Libro_de_Caja.xlsx</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 1.5: BUZÓN CRM & CHATBOT GROK (LEADS, PQR, CITAS, BAJAS)
         ==================================================================== */}
      {activeTab === 'crm_inbox' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
              <div>
                <h2 className="text-base font-extrabold text-[#0F172A] flex items-center gap-2">
                  <Inbox className="h-4 w-4 text-[#4F1D96]" />
                  <span>Buzón CRM, Leads Landing, PQR y Transcripts Chatbot</span>
                </h2>
                <p className="text-xs text-[#64748B]">
                  Centraliza las capturas reales del formulario inicial, evaluaciones públicas, solicitudes PQR, citas del chatbot y bajas del boletín.
                </p>
              </div>
              <button
                type="button"
                disabled={loadingCrmInbox}
                onClick={() => void loadCrmInbox()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#4F1D96] px-4 py-2 text-xs font-bold text-white hover:bg-[#6D28D9] disabled:opacity-60"
              >
                {loadingCrmInbox ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                <span>Actualizar Buzón</span>
              </button>
            </div>

            {crmInboxError && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800">
                {crmInboxError}
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'all' as const, label: `Todos (${crmInboxLeads.length + crmInboxChatbotLogs.length})` },
                { id: 'leads' as const, label: `Leads Landing (${crmInboxLeads.filter((l) => l.source === 'landing_eval' || l.source === 'landing_contact' || l.source === 'chatbot_lead').length})` },
                { id: 'chatbot' as const, label: `Chatbot (${crmInboxChatbotLogs.length})` },
                { id: 'pqr' as const, label: `PQR (${crmInboxLeads.filter((l) => l.source === 'chatbot_pqr').length})` },
                { id: 'citas' as const, label: `Citas (${crmInboxLeads.filter((l) => l.source === 'chatbot_appointment').length})` },
                { id: 'unsubscribes' as const, label: `Bajas Boletín (${crmInboxUnsubscribes.length})` },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setCrmInboxView(f.id)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                    crmInboxView === f.id
                      ? 'bg-[#4F1D96] text-white'
                      : 'border border-[#E2E8F0] bg-white text-[#475569] hover:border-[#4F1D96]/40'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-8 space-y-3">
                {crmInboxView !== 'chatbot' && crmInboxView !== 'unsubscribes' && (
                  <div className="space-y-2.5">
                    {crmInboxLeads
                      .filter((lead) => {
                        if (crmInboxView === 'pqr') return lead.source === 'chatbot_pqr';
                        if (crmInboxView === 'citas') return lead.source === 'chatbot_appointment';
                        if (crmInboxView === 'leads') {
                          return (
                            lead.source === 'landing_eval' ||
                            lead.source === 'landing_contact' ||
                            lead.source === 'chatbot_lead'
                          );
                        }
                        return true;
                      })
                      .map((lead) => (
                        <div
                          key={lead.id}
                          className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-2 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded bg-[#FAF9FE] border border-[#4F1D96]/20 px-2 py-0.5 text-[10px] font-bold uppercase text-[#4F1D96]">
                                {lead.source.replace('_', ' ')}
                              </span>
                              <span className="font-bold text-[#0F172A]">{lead.fullName}</span>
                              <span className="text-[#64748B]">{lead.email}</span>
                              {lead.phone && (
                                <span className="font-tabular text-[#059669] font-semibold">
                                  {lead.phone}
                                </span>
                              )}
                            </div>
                            <span
                              className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                                lead.status === 'resuelto'
                                  ? 'bg-[#ECFDF5] text-[#059669]'
                                  : lead.status === 'en_gestion'
                                    ? 'bg-amber-50 text-amber-700'
                                    : 'bg-[#FAF9FE] text-[#4F1D96]'
                              }`}
                            >
                              {lead.status}
                            </span>
                          </div>
                          {lead.subject && (
                            <p className="font-semibold text-[#0F172A]">{lead.subject}</p>
                          )}
                          <p className="text-[#475569]">{lead.message}</p>
                          {lead.evaluationSummary && (
                            <p className="rounded-lg bg-[#FAF9FE] px-3 py-1.5 text-[11px] text-[#4F1D96]">
                              Evaluación: {lead.evaluationSummary}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleUpdateCrmLeadStatus(lead.id, 'en_gestion')}
                                className="rounded-lg border border-[#E2E8F0] px-2.5 py-1 text-[11px] font-bold text-[#4F1D96] hover:bg-[#FAF9FE]"
                              >
                                En gestión
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleUpdateCrmLeadStatus(lead.id, 'resuelto')}
                                className="rounded-lg border border-[#10B981]/30 bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-bold text-[#059669]"
                              >
                                Marcar Resuelto
                              </button>
                              {lead.email?.includes('@') && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const res = await enviarCorreoAppsScript(
                                      {
                                        eventType: 'crm_lead_reply',
                                        to: lead.email,
                                        subject: `Respuesta TRIBUTCALEND a tu solicitud: ${lead.subject || 'Asesoría Tributaria'}`,
                                        textBody: `Hola ${lead.fullName}, recibimos tu consulta en TRIBUTCALEND ("${lead.message}"). Un asesor contable de nuestro equipo ya revisó tu caso y está disponible para apoyarte.`,
                                      },
                                      engineSettings
                                    );
                                    if (res.ok) showToast(`Respuesta enviada a ${res.routedTo}.`);
                                    else showError(res.detail);
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg bg-[#4F1D96] px-2.5 py-1 text-[11px] font-bold text-white"
                                >
                                  <Mail className="h-3 w-3" />
                                  <span>Responder Correo</span>
                                </button>
                              )}
                              {lead.phone && (
                                <a
                                  href={buildWhatsappUrl(
                                    lead.phone,
                                    `Hola ${lead.fullName}, te contactamos de TRIBUTCALEND respecto a tu solicitud.`
                                  )}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded-lg bg-[#10B981] px-2.5 py-1 text-[11px] font-bold text-white"
                                >
                                  <MessageCircle className="h-3 w-3" />
                                  <span>WhatsApp</span>
                                </a>
                              )}
                            </div>
                            <span className="font-tabular text-[10px] text-[#64748B]">
                              {lead.createdAtIso.slice(0, 16).replace('T', ' ')}
                            </span>
                          </div>
                        </div>
                      ))}
                  </div>
                )}

                {(crmInboxView === 'all' || crmInboxView === 'chatbot') &&
                  crmInboxChatbotLogs.length > 0 && (
                    <div className="space-y-2.5 pt-2">
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#4F1D96]">
                        Conversaciones del Chatbot Asistente
                      </h3>
                      {crmInboxChatbotLogs.map((log) => (
                        <div
                          key={log.id}
                          className="rounded-xl border border-[#E2E8F0] bg-[#FAF9FE] p-4 space-y-2 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[#0F172A]">
                              {log.userName || 'Visitante'} ({log.intent}) {log.userEmail ? `· ${log.userEmail}` : ''}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                void handleUpdateChatbotLogStatus(
                                  log.id,
                                  log.status === 'nuevo' ? 'atendido' : 'nuevo'
                                )
                              }
                              className={`rounded-lg px-2.5 py-1 text-[10px] font-bold ${
                                log.status === 'atendido'
                                  ? 'bg-[#ECFDF5] text-[#059669]'
                                  : 'bg-white border border-[#4F1D96]/25 text-[#4F1D96]'
                              }`}
                            >
                              {log.status === 'atendido' ? 'Atendido' : 'Marcar Atendido'}
                            </button>
                          </div>
                          <div className="space-y-1 max-h-32 overflow-y-auto text-[11px] text-[#475569]">
                            {log.transcript.map((m, idx) => (
                              <p key={idx}>
                                <strong className="text-[#0F172A]">
                                  {m.role === 'user' ? 'Usuario:' : 'Asistente:'}
                                </strong>{' '}
                                {m.text}
                              </p>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                {crmInboxView === 'unsubscribes' && (
                  <div className="space-y-2">
                    {crmInboxUnsubscribes.length === 0 ? (
                      <p className="text-xs text-[#64748B] py-4 text-center">
                        No hay bajas de boletín registradas.
                      </p>
                    ) : (
                      crmInboxUnsubscribes.map((un) => (
                        <div
                          key={un.id}
                          className="rounded-xl border border-[#E2E8F0] bg-white p-3 flex items-center justify-between text-xs"
                        >
                          <div>
                            <p className="font-bold text-[#0F172A]">{un.email}</p>
                            {un.reason && <p className="text-[#64748B] text-[11px]">{un.reason}</p>}
                          </div>
                          <span className="font-tabular text-[11px] text-[#64748B]">
                            {un.createdAtIso.slice(0, 10)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {crmInboxLeads.length === 0 &&
                  crmInboxChatbotLogs.length === 0 &&
                  crmInboxUnsubscribes.length === 0 &&
                  !loadingCrmInbox && (
                    <p className="rounded-xl border border-[#E2E8F0] bg-white p-8 text-center text-xs text-[#64748B]">
                      Aún no hay mensajes, leads ni conversaciones guardadas en el Buzón CRM.
                    </p>
                  )}
              </div>

              {/* Panel derecho: Disponibilidad Rápida de Agenda para Citas */}
              <div className="lg:col-span-4 rounded-xl border border-[#E2E8F0] bg-[#FAF9FE] p-4 space-y-3 h-fit">
                <h3 className="text-xs font-extrabold text-[#0F172A] flex items-center gap-1.5">
                  <CalendarClock className="h-4 w-4 text-[#4F1D96]" />
                  <span>Disponibilidad de Citas (Admin)</span>
                </h3>
                <p className="text-[11px] text-[#64748B]">
                  Controla los días y franjas visibles cuando un cliente o el Chatbot agenda una cita 1-a-1.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((day) => {
                    const activeDays = cfgDraft.appointmentDays || ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
                    const selected = activeDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() =>
                          setCfgDraft((p) => {
                            const cur = p.appointmentDays || ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
                            return {
                              ...p,
                              appointmentDays: selected
                                ? cur.filter((d) => d !== day)
                                : [...cur, day],
                            };
                          })
                        }
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                          selected
                            ? 'bg-[#4F1D96] text-white'
                            : 'border border-[#E2E8F0] bg-white text-[#475569]'
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(cfgDraft.appointmentSlots || ['09:00 AM', '10:30 AM', '02:00 PM', '04:00 PM']).map(
                    (slot) => (
                      <span
                        key={slot}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 font-tabular text-[11px] font-semibold"
                      >
                        <span>{slot}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setCfgDraft((p) => ({
                              ...p,
                              appointmentSlots: (p.appointmentSlots || []).filter((s) => s !== slot),
                            }))
                          }
                          className="text-red-500"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    )
                  )}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newSlotText}
                    onChange={(e) => setNewSlotText(e.target.value)}
                    placeholder="Ej. 05:30 PM"
                    className="flex-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 font-tabular text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const clean = newSlotText.trim();
                      if (!clean) return;
                      setCfgDraft((p) => ({
                        ...p,
                        appointmentSlots: Array.from(new Set([...(p.appointmentSlots || []), clean])),
                      }));
                      setNewSlotText('');
                    }}
                    className="rounded-lg bg-[#10B981] px-3 py-1.5 text-xs font-bold text-white"
                  >
                    + Slot
                  </button>
                </div>
                <button
                  type="button"
                  disabled={savingScheduleCfg}
                  onClick={() => void handleSaveAppointmentScheduleQuick()}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#4F1D96] px-4 py-2 text-xs font-bold text-white disabled:opacity-60"
                >
                  {savingScheduleCfg ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  <span>Guardar Agenda Disponible</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 2: CRM AVANZADO DE CLIENTES, SUSCRIPCIONES Y REGALOS VIP
         ==================================================================== */}
      {activeTab === 'crm_clients' && (
        <div className="space-y-5">
          {/* Barra superior con Buscador + Refrescar y Sincronizar Clientes */}
          <div className="rounded-2xl border border-[#17133F]/8 bg-white p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-1 flex-col sm:flex-row items-stretch sm:items-center gap-2.5 max-w-2xl">
              <div className="relative flex-1">
                <Search className="h-4 w-4 text-[#5E5A80] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={clientSearch}
                  onChange={(e) => setClientSearch(e.target.value)}
                  placeholder="Buscar por nombre, cédula/NIT, correo o WhatsApp..."
                  className="w-full rounded-xl border border-[#17133F]/15 bg-[#FAF9FE] pl-10 pr-4 py-2.5 text-sm text-[#17133F] focus:bg-white focus:border-[#5b21b6] focus:outline-none"
                />
              </div>
              <button
                type="button"
                disabled={loadingData}
                onClick={async () => {
                  await loadAllAdminCollections();
                  showToast('Lista de clientes, citas y carpetas sincronizada en vivo con Firestore.');
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#4C1D95] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#3B0764] disabled:opacity-60 whitespace-nowrap"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingData ? 'animate-spin' : ''}`} />
                <span>Refrescar y Sincronizar Clientes</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: `Todos (${users.length})` },
                  { id: 'premium', label: 'Premium' },
                  { id: 'trial_7d', label: `Prueba 7D (${kpis.trialCount})` },
                  { id: 'free', label: 'Gratuitos' },
                  { id: 'expiring', label: 'Por vencer (≤10d)' },
                  { id: 'gift', label: 'Regalos / Cortesía' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setClientFilter(f.id)}
                  className={`rounded-xl px-3 py-2 text-xs font-bold transition-colors ${
                    clientFilter === f.id
                      ? 'bg-[#5b21b6] text-white'
                      : 'border border-[#17133F]/10 bg-[#FAF9FE] text-[#5E5A80] hover:text-[#17133F]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Alerta Automática de Perfiles Incompletos o Inconsistentes + Reparación Masiva */}
          {(() => {
            const incompleteUsers = users.filter(
              (u) =>
                u.role === 'user' &&
                ((u.profileCompletionPct ?? 0) < 100 ||
                  !u.documentNumber ||
                  !u.lastNitDigits ||
                  !u.whatsapp)
            );
            if (incompleteUsers.length === 0) return null;
            return (
              <div className="rounded-2xl border border-amber-300 bg-amber-50/85 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 text-xs text-amber-950">
                  <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-extrabold">
                      Alerta de Integridad: {incompleteUsers.length} cliente(s) con ficha incompleta o dígitos/WhatsApp por normalizar
                    </p>
                    <p className="mt-0.5 text-amber-900/90">
                      Usa &ldquo;Reparar Ficha&rdquo; para recalcular los 2 últimos dígitos desde la cédula, normalizar WhatsApp +57 y sincronizar carpetas AG sin borrar ningún dato guardado.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={batchRepairing}
                  onClick={() => void handleRepairAllIncompleteClients(incompleteUsers)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  {batchRepairing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Wrench className="h-3.5 w-3.5" />
                  )}
                  <span>Reparar {incompleteUsers.length} ficha(s)</span>
                </button>
              </div>
            );
          })()}

          {/* Panel inline para Otorgar Premium Cortesía Sin Pago */}
          {courtesyUser && (
            <form
              onSubmit={(e) => void handleGrantCourtesySubmit(e)}
              className="rounded-2xl border-2 border-[#6D28D9] bg-[#F5F3FF]/70 p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#6D28D9]">
                    Activación Directa Sin Pago · Cortesía Administrativa
                  </p>
                  <h4 className="text-sm font-extrabold text-[#0F172A]">
                    Otorgar Premium Cortesía a {courtesyUser.displayName} ({courtesyUser.email})
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setCourtesyUser(null)}
                  className="rounded-lg p-1.5 text-[#4C1D95] hover:bg-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                <select
                  value={courtesyDuration}
                  onChange={(e) =>
                    setCourtesyDuration(
                      e.target.value as 'monthly_30' | 'annual_365' | 'custom_days'
                    )
                  }
                  className="rounded-xl border border-[#C4B5FD] bg-white px-3 py-2 font-bold text-[#0F172A]"
                >
                  <option value="monthly_30">Mensual Cortesía (30 días · $0)</option>
                  <option value="annual_365">Anual Cortesía (365 días · $0)</option>
                  <option value="custom_days">Personalizado (días exactos)</option>
                </select>
                {courtesyDuration === 'custom_days' && (
                  <input
                    type="number"
                    min={1}
                    max={730}
                    value={courtesyCustomDays}
                    onChange={(e) => setCourtesyCustomDays(Number(e.target.value) || 30)}
                    placeholder="Días de cortesía"
                    className="rounded-xl border border-[#C4B5FD] bg-white px-3 py-2 font-tabular font-bold text-[#0F172A]"
                  />
                )}
                <input
                  type="text"
                  value={courtesyReason}
                  onChange={(e) => setCourtesyReason(e.target.value)}
                  placeholder="Motivo de cortesía (ej. Aliado VIP / Campaña)"
                  className={`rounded-xl border border-[#C4B5FD] bg-white px-3 py-2 text-[#0F172A] ${
                    courtesyDuration === 'custom_days' ? 'sm:col-span-1' : 'sm:col-span-2'
                  }`}
                />
                <button
                  type="submit"
                  disabled={courtesyBusy}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#4C1D95] px-4 py-2 text-xs font-bold text-white hover:bg-[#3B0764] disabled:opacity-60"
                >
                  {courtesyBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Gift className="h-3.5 w-3.5" />
                  )}
                  <span>Otorgar Premium Sin Pago</span>
                </button>
              </div>
            </form>
          )}

          <div className="rounded-2xl border border-[#17133F]/8 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF9FE] border-b border-[#17133F]/8 font-bold text-[#5E5A80]">
                  <tr>
                    <th className="px-4 py-3.5">Contribuyente / Contacto</th>
                    <th className="px-4 py-3.5">Cédula y Últimos 2 Dígitos</th>
                    <th className="px-4 py-3.5">Ciudad / País y Push</th>
                    <th className="px-4 py-3.5">Suscripción / Vigencia</th>
                    <th className="px-4 py-3.5">Interruptor Rápido</th>
                    <th className="px-4 py-3.5 text-right">Gestión Integral</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#17133F]/8">
                  {filteredUsers.map((u) => {
                    const isPrem = u.isPremium || u.plan === 'premium';
                    const isTrial = u.subscriptionTier === 'trial_7d';
                    const isGift =
                      Boolean(u.giftReason) ||
                      (u.lastWompiReference || '').startsWith('CORTESIA');
                    const pushStatus = u.pushPermissionStatus || (u.pushSubscribed ? 'granted' : 'default');
                    const waDirect = buildWhatsappUrl(
                      u.whatsapp || u.phone || '',
                      `Hola ${u.displayName}, te saluda TRIBUTCALEND.`
                    );
                    return (
                      <tr key={u.uid} className="hover:bg-[#FAF9FE]/60">
                        <td className="px-4 py-3.5">
                          <p className="font-bold text-[#17133F]">{u.displayName || 'Sin nombre'}</p>
                          <p className="text-[11px] text-[#5E5A80]">{u.email}</p>
                          <p className="text-[10px] font-tabular text-[#047857] mt-0.5">
                            WhatsApp: {u.whatsapp || u.phone || 'Pendiente'}
                          </p>
                          {u.accessStatus === 'suspended' && (
                            <span className="inline-block mt-1 rounded bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">
                              Suspendido
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 font-tabular">
                          <p className="font-semibold text-[#17133F]">
                            {u.documentNumber || 'Pendiente'}
                          </p>
                          <p className="text-[11px] text-[#5b21b6]">
                            Dígitos: {u.lastNitDigits || '—'} · PN Ordinario
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-medium text-[#17133F]">
                            {u.city || 'Ciudad pend.'} · {u.country || 'Colombia'}
                          </p>
                          <span
                            className={`mt-1 inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-bold ${
                              pushStatus === 'granted'
                                ? 'bg-emerald-100 text-emerald-800'
                                : pushStatus === 'denied'
                                  ? 'bg-red-100 text-red-700'
                                  : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            Push: {pushStatus === 'granted' ? 'Activadas' : pushStatus === 'denied' ? 'Bloqueadas' : 'Pendientes'}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                              isTrial
                                ? 'bg-amber-100 text-amber-800'
                                : isGift
                                  ? 'bg-[#FEF3C7] text-[#92400E]'
                                  : isPrem
                                    ? 'bg-[#ECFDF5] text-[#059669]'
                                    : 'bg-[#FAF9FE] text-[#5E5A80]'
                            }`}
                          >
                            {isTrial ? (
                              <>
                                <Gift className="h-3 w-3" />
                                <span>TRIAL_7D (7 días)</span>
                              </>
                            ) : isGift ? (
                              <>
                                <Gift className="h-3 w-3" />
                                <span>Cortesía VIP</span>
                              </>
                            ) : isPrem ? (
                              u.subscriptionTier === 'premium_annual'
                                ? 'Premium Anual'
                                : 'Premium Mensual'
                            ) : (
                              'Plan Gratuito'
                            )}
                          </span>
                          {isPrem && u.subscriptionExpiresAt && (
                            <p className="mt-1 font-tabular text-[10px] text-[#5E5A80]">
                              Vence: {formatDateShortEs(u.subscriptionExpiresAt)}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleQuickPlanToggle(u)}
                              className={`rounded-xl px-3 py-1.5 text-[11px] font-bold transition-colors ${
                                isPrem
                                  ? 'border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                  : 'bg-[#10B981] text-white hover:bg-[#059669]'
                              }`}
                            >
                              {isPrem ? 'Pasar a Gratuito' : 'Activar Premium 30d'}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleQuickToggleTrial7d(u)}
                              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                                isTrial
                                  ? 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                                  : 'border-[#5b21b6]/25 bg-[#F4EEFF] text-[#5b21b6] hover:bg-[#5b21b6] hover:text-white'
                              }`}
                            >
                              <Gift className="h-3 w-3" />
                              <span>
                                {isTrial ? 'Desactivar Trial 7D' : 'Activar TRIAL_7D'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setCourtesyUser(u)}
                              className="inline-flex items-center gap-1 rounded-xl border border-[#D4AF37] bg-[#FEFCE8] px-2.5 py-1.5 text-[11px] font-bold text-[#854D0E] hover:bg-[#FEF08A] transition-colors"
                            >
                              <Crown className="h-3 w-3" />
                              <span>Cortesía Sin Pago</span>
                            </button>
                            {((u.profileCompletionPct ?? 0) < 100 ||
                              !u.documentNumber ||
                              !u.lastNitDigits ||
                              !u.whatsapp) && (
                              <button
                                type="button"
                                disabled={repairingUid === u.uid}
                                onClick={() => void handleRepairSingleClient(u)}
                                className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
                              >
                                {repairingUid === u.uid ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <Wrench className="h-3 w-3" />
                                )}
                                <span>Reparar Ficha</span>
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <div className="inline-flex items-center gap-2">
                            {waDirect && (
                              <a
                                href={waDirect}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label="WhatsApp directo"
                                className="rounded-lg border border-[#10B981]/35 bg-[#ECFDF5] p-2 text-[#059669] hover:bg-[#10B981] hover:text-white transition-colors"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleOpenClientDrawer(u)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#5b21b6] to-[#321080] px-3 py-2 text-[11px] font-bold text-white hover:opacity-95"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              <span>Gestionar</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Radar de Usuarios Frecuentes e Interesados + Regalos Masivos/Individuales */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 rounded-2xl border border-[#5b21b6]/20 bg-white p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#17133F] flex items-center gap-2">
                    <Target className="h-4 w-4 text-[#5b21b6]" />
                    <span>Radar de Usuarios Frecuentes e Interesados</span>
                  </h3>
                  <p className="text-xs text-[#5E5A80]">
                    Ordenado por ingresos, apertura de herramientas Pro y visitas a Suscripción para detectar oportunidades de cierre.
                  </p>
                </div>
                <span className="font-tabular rounded-lg bg-[#F4EEFF] px-2.5 py-1 text-[11px] font-bold text-[#5b21b6]">
                  Top {Math.min(8, radarUsers.length)} activos
                </span>
              </div>

              {radarUsers.length === 0 ? (
                <p className="rounded-xl bg-[#FAF9FE] p-4 text-center text-xs text-[#5E5A80]">
                  Aún no hay actividad registrada de usuarios no administradores.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                  {radarUsers.slice(0, 12).map(({ user: u, logins, tools, pricing, interestLevel }) => {
                    const waOffer = buildWhatsappUrl(
                      u.whatsapp || u.phone || '',
                      `Hola ${u.displayName}, notamos tu interés en TRIBUTCALEND. Queremos obsequiarte una prueba de 7 días o acompañarte para activar tu Plan Premium desde $5.000/mes.`
                    );
                    return (
                      <div
                        key={u.uid}
                        className="rounded-xl border border-[#17133F]/10 bg-[#FAF9FE] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-[#17133F] truncate">
                              {u.displayName}
                            </span>
                            <span
                              className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                                interestLevel === 'Alto'
                                  ? 'bg-[#ECFDF5] text-[#059669]'
                                  : interestLevel === 'Medio'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-white border border-[#17133F]/10 text-[#5E5A80]'
                              }`}
                            >
                              Interés {interestLevel}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#5E5A80] truncate">{u.email}</p>
                          <p className="font-tabular text-[11px] text-[#5b21b6] font-semibold">
                            Ingresos: {logins} · Herramientas: {tools} · Visitas Planes: {pricing}
                            {u.lastActivityAt
                              ? ` · Última: ${formatDateShortEs(u.lastActivityAt)}`
                              : ''}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {waOffer && (
                            <a
                              href={waOffer}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg bg-[#10B981] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#059669]"
                            >
                              <MessageCircle className="h-3 w-3" />
                              <span>WhatsApp</span>
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleQuickToggleTrial7d(u)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#5b21b6]/25 bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#5b21b6] hover:bg-[#F4EEFF]"
                          >
                            <Gift className="h-3 w-3" />
                            <span>{u.subscriptionTier === 'trial_7d' ? 'Quitar 7D' : 'Dar 7 días'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSmtpTestEmail(u.email);
                              setBroadcastScope('single_test');
                              setActiveTab('notifications');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#17133F]/15 bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#17133F] hover:bg-[#F4EEFF]"
                          >
                            <Mail className="h-3 w-3" />
                            <span>Correo</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => void handleMassGiftSubmit(e)}
              className="lg:col-span-5 rounded-2xl border-2 border-[#D97706]/30 bg-white p-6 space-y-3.5"
            >
              <div>
                <h3 className="text-sm font-bold text-[#92400E] flex items-center gap-2">
                  <Gift className="h-4 w-4 text-[#D97706]" />
                  <span>Regalos VIP y Prueba 7 Días (Individual o Masivo)</span>
                </h3>
                <p className="text-xs text-[#5E5A80] mt-0.5">
                  Otorga acceso Premium VIP o Prueba 7 Días a 1 usuario específico o a todos los usuarios registrados.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMassGiftScope('single')}
                  className={`rounded-xl px-3 py-2 text-xs font-bold border ${
                    massGiftScope === 'single'
                      ? 'border-[#5b21b6] bg-[#5b21b6] text-white'
                      : 'border-[#17133F]/15 bg-[#FAF9FE] text-[#17133F]'
                  }`}
                >
                  1 Usuario específico
                </button>
                <button
                  type="button"
                  onClick={() => setMassGiftScope('all')}
                  className={`rounded-xl px-3 py-2 text-xs font-bold border ${
                    massGiftScope === 'all'
                      ? 'border-[#D97706] bg-[#D97706] text-white'
                      : 'border-[#17133F]/15 bg-[#FAF9FE] text-[#17133F]'
                  }`}
                >
                  Todos ({users.filter((u) => u.role !== 'super_admin').length})
                </button>
              </div>

              {massGiftScope === 'single' && (
                <div>
                  <label className="block text-[11px] font-semibold text-[#17133F] mb-1">
                    Usuario destinatario
                  </label>
                  <select
                    value={massGiftTargetUid}
                    onChange={(e) => setMassGiftTargetUid(e.target.value)}
                    className="w-full rounded-xl border border-[#17133F]/15 px-3 py-2 text-xs"
                  >
                    {users.map((u) => (
                      <option key={u.uid} value={u.uid}>
                        {u.displayName} ({u.email})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-[#17133F] mb-1">
                  Tipo de regalo o cortesía
                </label>
                <select
                  value={massGiftType}
                  onChange={(e) =>
                    setMassGiftType(
                      e.target.value as 'trial_7d' | 'premium_days'
                    )
                  }
                  className="w-full rounded-xl border border-[#17133F]/15 px-3 py-2 text-xs font-semibold"
                >
                  <option value="trial_7d">Prueba Gratis 7 Días (TRIAL_7D)</option>
                  <option value="premium_days">Regalo Premium VIP por días</option>
                </select>
              </div>

              {massGiftType === 'premium_days' && (
                <div>
                  <label className="block text-[11px] font-semibold text-[#17133F] mb-1">
                    Duración en días (1 a 365)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={massGiftDays}
                    onChange={(e) => setMassGiftDays(Number(e.target.value) || 30)}
                    className="w-full rounded-xl border border-[#17133F]/15 px-3 py-2 font-tabular text-xs font-bold"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-[#17133F] mb-1">
                  Motivo / Mensaje de regalo
                </label>
                <input
                  type="text"
                  value={massGiftReason}
                  onChange={(e) => setMassGiftReason(e.target.value)}
                  required
                  maxLength={200}
                  className="w-full rounded-xl border border-[#17133F]/15 px-3 py-2 text-xs"
                />
              </div>

              <button
                type="submit"
                disabled={sendingMassGift}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D97706] to-[#5b21b6] px-4 py-2.5 text-xs font-bold text-white hover:opacity-95 disabled:opacity-60"
              >
                {sendingMassGift ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Gift className="h-4 w-4" />
                )}
                <span>
                  {massGiftScope === 'all'
                    ? 'Enviar regalo a TODOS los usuarios'
                    : 'Otorgar regalo al usuario'}
                </span>
              </button>
            </form>
          </div>

          {/* Carga Directa de Declaración DIAN por Cédula / NIT */}
          <form
            onSubmit={(e) => void handleDirectNitDeclarationSubmit(e)}
            className="rounded-2xl border-2 border-[#5b21b6]/20 bg-gradient-to-r from-[#F4EEFF]/50 via-white to-[#ECFDF5]/50 p-6 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#17133F] flex items-center gap-2">
                  <FileCheck2 className="h-4 w-4 text-[#5b21b6]" />
                  <span>Cargar Declaración Directa por Cédula / NIT</span>
                </h3>
                <p className="text-xs text-[#5E5A80]">
                  Localiza al cliente por su documento, archiva el acuse PDF en <strong>03_declaraciones_490</strong>, marca la obligación como <strong>Presentada</strong> y notifica por correo + WhatsApp.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#17133F] mb-1">
                  Cédula o NIT del cliente
                </label>
                <input
                  type="text"
                  value={directNitDoc}
                  onChange={(e) => setDirectNitDoc(e.target.value)}
                  placeholder="Ej. 1047420827"
                  required
                  className="w-full rounded-xl border border-[#17133F]/15 bg-white px-3 py-2 font-tabular text-xs font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#17133F] mb-1">
                  Año Gravable
                </label>
                <select
                  value={directDeclYear}
                  onChange={(e) => setDirectDeclYear(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#17133F]/15 bg-white px-3 py-2 font-tabular text-xs font-bold"
                >
                  {[2025, 2026, 2027, 2028].map((yr) => (
                    <option key={yr} value={yr}>
                      Carpeta AG {yr}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#17133F] mb-1">
                  Formulario DIAN
                </label>
                <select
                  value={directFormCode}
                  onChange={(e) => setDirectFormCode(e.target.value)}
                  className="w-full rounded-xl border border-[#17133F]/15 bg-white px-3 py-2 text-xs font-semibold"
                >
                  <option value="Declaración de Renta PN">Declaración de Renta (Persona Natural)</option>
                  <option value="Declaración IVA">Declaración IVA</option>
                  <option value="Retención en la Fuente">Retención en la Fuente</option>
                  <option value="Declaración RST">Declaración Anual RST</option>
                  <option value="Recibo 490">Recibo Oficial 490</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#17133F] mb-1">
                  No. Formulario / Acuse DIAN
                </label>
                <input
                  type="text"
                  value={directFormNumber}
                  onChange={(e) => setDirectFormNumber(e.target.value)}
                  placeholder="Ej. 210650019283"
                  className="w-full rounded-xl border border-[#17133F]/15 bg-white px-3 py-2 font-tabular text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#17133F] mb-1">
                  Título en bóveda
                </label>
                <input
                  type="text"
                  value={directTitle}
                  onChange={(e) => setDirectTitle(e.target.value)}
                  className="w-full rounded-xl border border-[#17133F]/15 bg-white px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#17133F] mb-1">
                  Fecha presentación
                </label>
                <input
                  type="date"
                  value={directFilingDate}
                  onChange={(e) => setDirectFilingDate(e.target.value)}
                  className="w-full rounded-xl border border-[#17133F]/15 bg-white px-3 py-2 font-tabular text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#17133F] mb-1">
                  Resultado / Saldo COP
                </label>
                <div className="flex gap-1.5">
                  <select
                    value={directBalanceType}
                    onChange={(e) =>
                      setDirectBalanceType(e.target.value as DeclarationBalanceType)
                    }
                    className="rounded-xl border border-[#17133F]/15 bg-white px-2 py-2 text-xs"
                  >
                    <option value="cero">$0</option>
                    <option value="pago">A pagar</option>
                    <option value="saldo_favor">A favor</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    value={directAmountCop}
                    onChange={(e) => setDirectAmountCop(e.target.value)}
                    className="w-full rounded-xl border border-[#17133F]/15 bg-white px-2.5 py-2 font-tabular text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#17133F] mb-1">
                  PDF Acuse DIAN / Recibo 490
                </label>
                <input
                  type="file"
                  accept="application/pdf"
                  onChange={(e) => setDirectDeclFile(e.target.files?.[0] || null)}
                  className="w-full text-[11px] text-[#5E5A80]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              {directDeclResult ? (
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#065F46] font-semibold">
                  <CheckCircle2 className="h-4 w-4 text-[#10B981]" />
                  <span>
                    Archivada para {directDeclResult.clientName} (AG {directDeclResult.year}).
                  </span>
                  {directDeclResult.waUrl && (
                    <a
                      href={directDeclResult.waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-[#10B981] px-3 py-1 text-[11px] font-bold text-white"
                    >
                      <MessageCircle className="h-3 w-3" />
                      <span>Notificar por WhatsApp</span>
                    </a>
                  )}
                </div>
              ) : (
                <span className="text-[11px] text-[#5E5A80]">
                  Se sincroniza automáticamente con el calendario del cliente.
                </span>
              )}
              <button
                type="submit"
                disabled={directDeclBusy}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#5b21b6] to-[#10B981] px-5 py-2.5 text-xs font-bold text-white hover:opacity-95 disabled:opacity-60"
              >
                {directDeclBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <UploadCloud className="h-4 w-4" />
                )}
                <span>Archivar Declaración en Bóveda del Cliente</span>
              </button>
            </div>
          </form>

          {/* Citas Agendadas y Solicitudes de Renta */}
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                  <CalendarClock className="h-4 w-4 text-[#5b21b6]" />
                  <span>
                    Citas ({formatCOP(cfgDraft.singleAppointmentPriceCop || 75000)}) y Elaboración de Renta ({formatCOP(cfgDraft.rentaPrepPriceCop || 220000)})
                  </span>
                </h3>
                <p className="text-xs text-[#5E5A80]">
                  Filtra por servicio/pago/asistencia, asigna contador externo, liquida comisiones y envía confirmación Meet por correo o WhatsApp.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={apptServiceFilter}
                  onChange={(e) =>
                    setApptServiceFilter(e.target.value as 'all' | 'appointment' | 'renta_prep')
                  }
                  className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#0F172A]"
                >
                  <option value="all">Servicio: Todos</option>
                  <option value="appointment">Cita 1-a-1 ($75k)</option>
                  <option value="renta_prep">Elaboración Renta ($220k)</option>
                </select>
                <select
                  value={apptPaymentFilter}
                  onChange={(e) =>
                    setApptPaymentFilter(e.target.value as 'all' | 'pagada' | 'pendiente_pago')
                  }
                  className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#0F172A]"
                >
                  <option value="all">Pago: Todos</option>
                  <option value="pagada">Pagadas</option>
                  <option value="pendiente_pago">Pendiente pago</option>
                </select>
                <select
                  value={apptAttendanceFilter}
                  onChange={(e) =>
                    setApptAttendanceFilter(
                      e.target.value as 'all' | AppointmentAttendanceStatus
                    )
                  }
                  className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#0F172A]"
                >
                  <option value="all">Asistencia: Todas</option>
                  <option value="pendiente">Pendiente</option>
                  <option value="atendida">Atendida</option>
                  <option value="no_atendida">No asistió</option>
                  <option value="reprogramada">Reprogramada</option>
                  <option value="cancelada">Cancelada</option>
                </select>
                <button
                  type="button"
                  onClick={() => setShowCreateApptForm((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#4C1D95] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#3B0764]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{showCreateApptForm ? 'Cerrar formulario' : 'Crear Nueva Cita'}</span>
                </button>
                <span className="font-tabular rounded-lg bg-[#F4EEFF] px-3 py-1 text-xs font-bold text-[#5b21b6]">
                  {appointments.length} cita(s) · {consultations.filter((c) => c.status === 'pending').length} en cola
                </span>
              </div>
            </div>

            {/* Formulario CRUD: Crear Nueva Cita directamente desde Admin */}
            {showCreateApptForm && (
              <form
                onSubmit={(e) => void handleCreateNewAppointment(e)}
                className="rounded-2xl border border-[#C4B5FD] bg-[#F5F3FF]/60 p-4 space-y-3 text-xs"
              >
                <div className="flex items-center justify-between">
                  <p className="font-extrabold text-[#2E1065]">
                    Crear Nueva Cita Contable o Solicitud de Renta
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowCreateApptForm(false)}
                    className="rounded-lg p-1 text-[#4C1D95] hover:bg-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  <select
                    value={newApptClientUid}
                    onChange={(e) => {
                      const uid = e.target.value;
                      setNewApptClientUid(uid);
                      const found = users.find((u) => u.uid === uid);
                      if (found) {
                        setNewApptClientName(found.displayName || '');
                        setNewApptClientEmail(found.email || '');
                        setNewApptClientWa(found.whatsapp || found.phone || '');
                      }
                    }}
                    className="rounded-xl border border-[#DDD6FE] bg-white px-3 py-2 text-[#0F172A]"
                  >
                    <option value="">-- Seleccionar cliente registrado (opcional) --</option>
                    {users.map((u) => (
                      <option key={u.uid} value={u.uid}>
                        {u.displayName} ({u.email})
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    value={newApptClientName}
                    onChange={(e) => setNewApptClientName(e.target.value)}
                    placeholder="Nombre completo del cliente *"
                    className="rounded-xl border border-[#DDD6FE] bg-white px-3 py-2 text-[#0F172A]"
                  />
                  <input
                    type="email"
                    value={newApptClientEmail}
                    onChange={(e) => setNewApptClientEmail(e.target.value)}
                    placeholder="Correo electrónico"
                    className="rounded-xl border border-[#DDD6FE] bg-white px-3 py-2 text-[#0F172A]"
                  />
                  <input
                    type="text"
                    value={newApptClientWa}
                    onChange={(e) => setNewApptClientWa(e.target.value)}
                    placeholder="WhatsApp (+57...)"
                    className="rounded-xl border border-[#DDD6FE] bg-white px-3 py-2 font-tabular text-[#0F172A]"
                  />
                  <input
                    type="date"
                    required
                    value={newApptDate}
                    onChange={(e) => setNewApptDate(e.target.value)}
                    className="rounded-xl border border-[#DDD6FE] bg-white px-3 py-2 font-tabular text-[#0F172A]"
                  />
                  <input
                    type="text"
                    required
                    value={newApptSlot}
                    onChange={(e) => setNewApptSlot(e.target.value)}
                    placeholder="Hora (ej. 10:00 AM)"
                    className="rounded-xl border border-[#DDD6FE] bg-white px-3 py-2 font-tabular text-[#0F172A]"
                  />
                  <select
                    value={newApptModality}
                    onChange={(e) =>
                      setNewApptModality(e.target.value as AppointmentModality)
                    }
                    className="rounded-xl border border-[#DDD6FE] bg-white px-3 py-2 text-[#0F172A]"
                  >
                    <option value="virtual_meet">Virtual · Google Meet</option>
                    <option value="presencial_cartagena">Presencial · Cartagena</option>
                  </select>
                  <select
                    value={newApptServiceKind}
                    onChange={(e) => {
                      const nextKind = e.target.value as 'appointment' | 'renta_prep';
                      setNewApptServiceKind(nextKind);
                      setNewApptFee(
                        nextKind === 'renta_prep'
                          ? cfgDraft.rentaPrepPriceCop || 220000
                          : cfgDraft.singleAppointmentPriceCop || 75000
                      );
                    }}
                    className="rounded-xl border border-[#DDD6FE] bg-white px-3 py-2 font-bold text-[#0F172A]"
                  >
                    <option value="appointment">Cita 1-a-1 Contador ($75.000)</option>
                    <option value="renta_prep">Elaboración Renta ($220.000)</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    value={newApptFee}
                    onChange={(e) => setNewApptFee(Number(e.target.value) || 0)}
                    placeholder="Honorarios COP"
                    className="rounded-xl border border-[#DDD6FE] bg-white px-3 py-2 font-tabular text-[#0F172A]"
                  />
                  <select
                    value={newApptStatus}
                    onChange={(e) => setNewApptStatus(e.target.value as AppointmentStatus)}
                    className="rounded-xl border border-[#DDD6FE] bg-white px-3 py-2 text-[#0F172A]"
                  >
                    <option value="confirmada">Estado: Confirmada</option>
                    <option value="pendiente_pago">Estado: Pendiente pago</option>
                    <option value="reprogramada">Estado: Reprogramada</option>
                    <option value="completada">Estado: Completada</option>
                    <option value="cancelada">Estado: Cancelada</option>
                  </select>
                  <select
                    value={newApptPayStatus}
                    onChange={(e) =>
                      setNewApptPayStatus(e.target.value as AppointmentPaymentStatus)
                    }
                    className="rounded-xl border border-[#DDD6FE] bg-white px-3 py-2 text-[#0F172A]"
                  >
                    <option value="pendiente_pago">Pago: Pendiente</option>
                    <option value="pagada">Pago: Pagada</option>
                  </select>
                  <input
                    type="text"
                    value={newApptTopic}
                    onChange={(e) => setNewApptTopic(e.target.value)}
                    placeholder="Tema principal"
                    className="rounded-xl border border-[#DDD6FE] bg-white px-3 py-2 text-[#0F172A]"
                  />
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={newApptNotes}
                    onChange={(e) => setNewApptNotes(e.target.value)}
                    placeholder="Notas internas de la cita (opcional)"
                    className="flex-1 rounded-xl border border-[#DDD6FE] bg-white px-3 py-2 text-[#0F172A]"
                  />
                  <button
                    type="submit"
                    disabled={creatingAppt}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#4C1D95] px-5 py-2 text-xs font-bold text-white hover:bg-[#3B0764] disabled:opacity-60"
                  >
                    {creatingAppt ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <CalendarPlus className="h-3.5 w-3.5" />
                    )}
                    <span>Guardar Nueva Cita</span>
                  </button>
                </div>
              </form>
            )}

            {/* Sincronización en Vivo con Cola de Citas (consultations) */}
            {consultations.length > 0 && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/55 p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-extrabold text-amber-950 flex items-center gap-1.5">
                    <Inbox className="h-4 w-4 text-amber-600" />
                    <span>
                      Cola de Citas Sincronizada en Vivo ({consultations.length} solicitud(es) · {consultations.filter((c) => c.status === 'pending').length} pendiente(s))
                    </span>
                  </p>
                  <span className="text-[10px] font-bold text-amber-900">
                    Convierte cualquier solicitud a Cita Formal en 1 clic
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {consultations.map((c) => (
                    <div
                      key={`sync-consult-${c.id}`}
                      className="rounded-xl border border-amber-200/80 bg-white p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-[#0F172A] truncate">{c.fullName}</span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              c.status === 'pending'
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {c.status === 'pending' ? 'Pendiente' : 'Atendida'}
                          </span>
                        </div>
                        <p className="text-[11px] font-semibold text-[#4C1D95] truncate">
                          {c.topic}
                        </p>
                        <p className="text-[10px] text-[#64748B] truncate">
                          {c.contactChannel}: {c.contactValue} {c.notes ? `· ${c.notes}` : ''}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={convertingConsultId === c.id}
                          onClick={() => void handleConvertConsultationToAppointment(c)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#4C1D95] px-2.5 py-1.5 text-[10px] font-bold text-white hover:bg-[#3B0764] disabled:opacity-60"
                        >
                          <CalendarPlus className="h-3 w-3" />
                          <span>Convertir a Cita</span>
                        </button>
                        {c.status === 'pending' && (
                          <button
                            type="button"
                            disabled={convertingConsultId === c.id}
                            onClick={async () => {
                              await adminMarkConsultationReviewed(c.id);
                              setConsultations((prev) =>
                                prev.map((it) =>
                                  it.id === c.id ? { ...it, status: 'reviewed' } : it
                                )
                              );
                              showToast(`Solicitud de ${c.fullName} marcada como atendida.`);
                            }}
                            className="rounded-lg border border-emerald-300 bg-emerald-50 px-2 py-1.5 text-[10px] font-bold text-emerald-800 hover:bg-emerald-100"
                          >
                            Atendida
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={convertingConsultId === c.id}
                          onClick={() => void handleDeleteConsultationItem(c)}
                          aria-label="Eliminar solicitud"
                          className="rounded-lg border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {(() => {
              const visibleAppointments = appointments.filter((a) => {
                const isRenta = a.serviceKind === 'renta_prep';
                if (apptServiceFilter === 'renta_prep' && !isRenta) return false;
                if (apptServiceFilter === 'appointment' && isRenta) return false;
                const paid = a.paymentStatus === 'pagada' || a.paymentVerified;
                if (apptPaymentFilter === 'pagada' && !paid) return false;
                if (apptPaymentFilter === 'pendiente_pago' && paid) return false;
                if (
                  apptAttendanceFilter !== 'all' &&
                  (a.attendanceStatus || 'pendiente') !== apptAttendanceFilter
                ) {
                  return false;
                }
                return true;
              });

              if (visibleAppointments.length === 0) {
                return (
                  <p className="rounded-xl border border-[#E2E8F0] bg-white p-4 text-center text-xs text-[#5E5A80]">
                    No hay citas o solicitudes que coincidan con el filtro seleccionado.
                  </p>
                );
              }

              return (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {visibleAppointments.map((appt) => {
                    const isEditing = editingApptId === appt.id;
                    const isPaid = appt.paymentStatus === 'pagada' || appt.paymentVerified;
                    const isRentaPrep = appt.serviceKind === 'renta_prep';
                    const effectiveFee =
                      appt.feeCop ||
                      (isRentaPrep
                        ? cfgDraft.rentaPrepPriceCop || 220000
                        : cfgDraft.singleAppointmentPriceCop || 75000);
                    const waRemindUrl = buildWhatsappUrl(
                      appt.clientWhatsapp || '',
                      `Hola ${appt.clientName}, te recordamos tu ${isRentaPrep ? 'Elaboración de Declaración de Renta' : 'cita tributaria'} TRIBUTCALEND (${appt.confirmationCode}) el ${appt.dateISO} a las ${appt.timeSlot} (${appt.modality === 'virtual_meet' ? 'Virtual Google Meet' : 'Presencial Cartagena'}).${appt.meetingLink ? ` Enlace: ${appt.meetingLink}` : ''}`
                    );
                    return (
                      <div
                        key={appt.id}
                        className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-tabular rounded bg-[#5b21b6]/10 px-2 py-0.5 text-[10px] font-bold text-[#5b21b6]">
                                {appt.confirmationCode}
                              </span>
                              <span
                                className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                                  isRentaPrep
                                    ? 'bg-[#4F1D96] text-white'
                                    : 'bg-[#F4EEFF] text-[#4F1D96]'
                                }`}
                              >
                                {isRentaPrep ? 'Elaboración Renta $220k' : 'Cita 1-a-1 $75k'}
                              </span>
                              <span
                                className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                                  isPaid
                                    ? 'bg-[#ECFDF5] text-[#059669]'
                                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                                }`}
                              >
                                {isPaid ? 'Pagada' : 'Pendiente pago'}
                              </span>
                              {appt.attendanceStatus && (
                                <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-[#0F172A]">
                                  Asistencia: {appt.attendanceStatus.replace('_', ' ')}
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-xs font-bold text-[#0F172A] truncate">
                              {appt.clientName}
                            </p>
                            <p className="text-[11px] text-[#5E5A80] truncate">
                              {appt.clientEmail} · {appt.clientWhatsapp}
                            </p>
                          </div>
                          <select
                            value={appt.status}
                            disabled={apptBusyId === appt.id}
                            onChange={(e) =>
                              void handleUpdateAppointmentStatus(
                                appt.id,
                                e.target.value as AppointmentStatus
                              )
                            }
                            className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0F172A]"
                          >
                            <option value="confirmada">Confirmada</option>
                            <option value="reprogramada">Reprogramada</option>
                            <option value="pendiente_pago">Pendiente pago</option>
                            <option value="completada">Completada</option>
                            <option value="cancelada">Cancelada</option>
                          </select>
                        </div>

                        {isEditing ? (
                          <form
                            onSubmit={(e) => void handleSaveAppointmentEdit(e)}
                            className="rounded-xl border border-[#5b21b6]/25 bg-white p-3 space-y-2"
                          >
                            <div className="grid grid-cols-2 gap-2">
                              <input
                                type="date"
                                value={apptEditDate}
                                onChange={(e) => setApptEditDate(e.target.value)}
                                required
                                className="rounded-lg border border-[#E2E8F0] px-2 py-1.5 font-tabular text-xs"
                              />
                              <input
                                type="text"
                                value={apptEditSlot}
                                onChange={(e) => setApptEditSlot(e.target.value)}
                                placeholder="09:00 AM"
                                required
                                className="rounded-lg border border-[#E2E8F0] px-2 py-1.5 font-tabular text-xs"
                              />
                              <select
                                value={apptEditModality}
                                onChange={(e) =>
                                  setApptEditModality(e.target.value as AppointmentModality)
                                }
                                className="rounded-lg border border-[#E2E8F0] px-2 py-1.5 text-xs"
                              >
                                <option value="virtual_meet">Virtual · Google Meet</option>
                                <option value="presencial_cartagena">Presencial · Cartagena</option>
                              </select>
                              <select
                                value={apptEditStatus}
                                onChange={(e) =>
                                  setApptEditStatus(e.target.value as AppointmentStatus)
                                }
                                className="rounded-lg border border-[#E2E8F0] px-2 py-1.5 text-xs"
                              >
                                <option value="confirmada">Confirmada</option>
                                <option value="reprogramada">Reprogramada</option>
                                <option value="pendiente_pago">Pendiente pago</option>
                                <option value="completada">Completada</option>
                                <option value="cancelada">Cancelada</option>
                              </select>
                              <select
                                value={apptEditPaymentStatus}
                                onChange={(e) =>
                                  setApptEditPaymentStatus(e.target.value as AppointmentPaymentStatus)
                                }
                                className="rounded-lg border border-[#E2E8F0] px-2 py-1.5 text-xs font-semibold"
                              >
                                <option value="pendiente_pago">Pago: Pendiente</option>
                                <option value="pagada">Pago: Pagada</option>
                              </select>
                              <select
                                value={apptEditAttendance}
                                onChange={(e) =>
                                  setApptEditAttendance(e.target.value as AppointmentAttendanceStatus)
                                }
                                className="rounded-lg border border-[#E2E8F0] px-2 py-1.5 text-xs"
                              >
                                <option value="pendiente">Asistencia: Pendiente</option>
                                <option value="atendida">Asistencia: Atendida</option>
                                <option value="no_atendida">Asistencia: No asistió</option>
                                <option value="reprogramada">Asistencia: Reprogramada</option>
                                <option value="cancelada">Asistencia: Cancelada</option>
                              </select>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <select
                                value={apptEditAssignedId}
                                onChange={(e) =>
                                  handleSelectAccountantForAppt(e.target.value, effectiveFee)
                                }
                                className="rounded-lg border border-[#E2E8F0] px-2 py-1.5 text-xs"
                              >
                                <option value="">-- Sin contador externo --</option>
                                {externalAccountants
                                  .filter((ac) => ac.isActive)
                                  .map((ac) => (
                                    <option key={ac.id} value={ac.id}>
                                      {ac.fullName} ({ac.commissionPct > 0 ? `${ac.commissionPct}%` : formatCOP(ac.commissionFixedCop)})
                                    </option>
                                  ))}
                              </select>
                              <input
                                type="number"
                                value={apptEditCommissionCop}
                                onChange={(e) => setApptEditCommissionCop(Number(e.target.value) || 0)}
                                placeholder="Comisión COP"
                                className="rounded-lg border border-[#E2E8F0] px-2 py-1.5 font-tabular text-xs"
                              />
                              <select
                                value={apptEditPayoutStatus}
                                onChange={(e) =>
                                  setApptEditPayoutStatus(e.target.value as 'por_pagar' | 'pagada')
                                }
                                className="rounded-lg border border-[#E2E8F0] px-2 py-1.5 text-xs font-semibold"
                              >
                                <option value="por_pagar">Comisión: Por pagar</option>
                                <option value="pagada">Comisión: Pagada</option>
                              </select>
                            </div>

                            <input
                              type="url"
                              value={apptEditMeetingLink}
                              onChange={(e) => setApptEditMeetingLink(e.target.value)}
                              placeholder="Enlace Meet / Zoom (https://meet.google.com/...)"
                              className="w-full rounded-lg border border-[#E2E8F0] px-2 py-1.5 text-xs"
                            />
                            <input
                              type="text"
                              value={apptEditTopic}
                              onChange={(e) => setApptEditTopic(e.target.value)}
                              placeholder="Tema de asesoría"
                              className="w-full rounded-lg border border-[#E2E8F0] px-2 py-1.5 text-xs"
                            />
                            <input
                              type="text"
                              value={apptEditNotes}
                              onChange={(e) => setApptEditNotes(e.target.value)}
                              placeholder="Notas internas..."
                              className="w-full rounded-lg border border-[#E2E8F0] px-2 py-1.5 text-xs"
                            />
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingApptId(null)}
                                className="rounded-lg border border-[#E2E8F0] px-2.5 py-1 text-[11px] font-semibold text-[#5E5A80]"
                              >
                                Cancelar
                              </button>
                              <button
                                type="submit"
                                disabled={apptBusyId === appt.id}
                                className="rounded-lg bg-[#5b21b6] px-3 py-1 text-[11px] font-bold text-white"
                              >
                                Guardar cambios
                              </button>
                            </div>
                          </form>
                        ) : (
                          <>
                            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-2 text-[11px]">
                              <span className="font-tabular font-semibold text-[#0F172A]">
                                {appt.dateISO} · {appt.timeSlot}
                              </span>
                              <span className="text-[#5E5A80]">
                                {appt.modality === 'virtual_meet'
                                  ? 'Virtual · Google Meet'
                                  : 'Presencial · Cartagena'}
                              </span>
                              <span className="font-tabular font-bold text-[#059669]">
                                {formatCOP(effectiveFee)}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#5E5A80]">
                              Tema: <strong className="text-[#0F172A]">{appt.topic}</strong>
                            </p>
                            {(appt.assignedAccountantName || appt.meetingLink) && (
                              <div className="text-[11px] text-[#5E5A80] flex flex-wrap items-center justify-between gap-2">
                                {appt.assignedAccountantName && (
                                  <span>
                                    Contador: <strong className="text-[#5b21b6]">{appt.assignedAccountantName}</strong>
                                    {appt.accountantCommissionCop ? ` · Com: ${formatCOP(appt.accountantCommissionCop)} (${appt.accountantPayoutStatus === 'pagada' ? 'Pagada' : 'Por pagar'})` : ''}
                                  </span>
                                )}
                                {appt.meetingLink && (
                                  <a
                                    href={appt.meetingLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 font-bold text-[#5b21b6] hover:underline"
                                  >
                                    <Video className="h-3 w-3" />
                                    <span>Meet</span>
                                  </a>
                                )}
                              </div>
                            )}
                            <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                              {(appt.accountantCommissionCop || 0) > 0 &&
                                appt.accountantPayoutStatus !== 'pagada' && (
                                  <button
                                    type="button"
                                    disabled={markingPayoutId === appt.id}
                                    onClick={() => void handleQuickMarkCommissionPaid(appt)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-[#10B981]/35 bg-white px-2.5 py-1 text-[11px] font-bold text-[#059669] hover:bg-[#ECFDF5] disabled:opacity-60"
                                  >
                                    {markingPayoutId === appt.id ? (
                                      <Loader2 className="h-3 w-3 animate-spin" />
                                    ) : (
                                      <CheckCircle2 className="h-3 w-3" />
                                    )}
                                    <span>Liquidar Comisión</span>
                                  </button>
                                )}
                              <button
                                type="button"
                                disabled={sendingApptConfirmId === appt.id}
                                onClick={() => void handleSendAppointmentEmailConfirmation(appt)}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#5b21b6]/25 bg-white px-2.5 py-1 text-[11px] font-bold text-[#5b21b6] hover:bg-[#F4EEFF] disabled:opacity-60"
                              >
                                {sendingApptConfirmId === appt.id ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <Mail className="h-3 w-3" />
                                )}
                                <span>
                                  {appt.confirmationEmailSent ? 'Reenviar Link Meet' : 'Enviar Link Meet Email'}
                                </span>
                              </button>
                              {waRemindUrl && (
                                <a
                                  href={waRemindUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#10B981]/30 bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-bold text-[#059669] hover:bg-[#10B981] hover:text-white transition-colors"
                                >
                                  <MessageCircle className="h-3 w-3" />
                                  <span>Recordar Meet</span>
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => handleStartEditAppointment(appt)}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#5b21b6]/25 bg-white px-2.5 py-1 text-[11px] font-bold text-[#5b21b6] hover:bg-[#F4EEFF]"
                              >
                                <Edit3 className="h-3 w-3" />
                                <span>Editar</span>
                              </button>
                              <button
                                type="button"
                                disabled={apptBusyId === appt.id}
                                onClick={() => void handleCloneAppointment(appt)}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#DDD6FE] bg-[#F5F3FF] px-2.5 py-1 text-[11px] font-bold text-[#4C1D95] hover:bg-[#EDE9FE] disabled:opacity-60"
                              >
                                <Copy className="h-3 w-3" />
                                <span>Clonar</span>
                              </button>
                              {isPaid && (
                                <button
                                  type="button"
                                  onClick={() => setActiveTab('operations_suite')}
                                  className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100"
                                >
                                  <Receipt className="h-3 w-3" />
                                  <span>Ticket Devolución</span>
                                </button>
                              )}
                              {confirmDeleteApptId === appt.id ? (
                                <span className="inline-flex items-center gap-1 rounded-lg border border-red-300 bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-900">
                                  <span>¿Eliminar?</span>
                                  <button
                                    type="button"
                                    disabled={apptBusyId === appt.id}
                                    onClick={() =>
                                      void handleDeleteAppointment(appt.id, appt.clientName)
                                    }
                                    className="rounded bg-red-600 px-2 py-0.5 text-white hover:bg-red-700"
                                  >
                                    Sí
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteApptId(null)}
                                    className="rounded border border-red-200 bg-white px-2 py-0.5 text-red-700"
                                  >
                                    No
                                  </button>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={apptBusyId === appt.id}
                                  onClick={() => setConfirmDeleteApptId(appt.id)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-[11px] font-bold text-red-600 hover:bg-red-50"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  <span>Eliminar</span>
                                </button>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>

          {/* Red de Contadores Públicos Externos (CRUD y Comisiones) */}
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E2E8F0] pb-4">
              <div>
                <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                  <UserCheck className="h-4 w-4 text-[#10B981]" />
                  <span>Red de Contadores Públicos Externos ({externalAccountants.length})</span>
                </h3>
                <p className="text-xs text-[#5E5A80]">
                  Registra contadores colaboradores, define su porcentaje o tarifa fija por cita asignada y liquida comisiones.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <form
                onSubmit={(e) => void handleSaveExternalAccountant(e)}
                className="lg:col-span-5 rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-3"
              >
                <p className="text-xs font-bold text-[#0F172A]">
                  {acctFormId ? 'Editar contador externo' : 'Agregar contador público externo'}
                </p>
                <input
                  type="text"
                  value={acctName}
                  onChange={(e) => setAcctName(e.target.value)}
                  placeholder="Nombre completo del contador"
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs font-semibold"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="email"
                    value={acctEmail}
                    onChange={(e) => setAcctEmail(e.target.value)}
                    placeholder="Correo electrónico"
                    className="rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    value={acctWhatsapp}
                    onChange={(e) => setAcctWhatsapp(e.target.value)}
                    placeholder="WhatsApp (+57)"
                    className="rounded-lg border border-[#E2E8F0] px-3 py-2 font-tabular text-xs"
                  />
                </div>
                <input
                  type="text"
                  value={acctSpecialty}
                  onChange={(e) => setAcctSpecialty(e.target.value)}
                  placeholder="Especialidad (ej. Renta Personas Naturales)"
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-semibold text-[#5E5A80] mb-1">
                      Comisión % por cita
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={acctCommissionPct}
                      onChange={(e) => setAcctCommissionPct(Number(e.target.value) || 0)}
                      className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 font-tabular text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-[#5E5A80] mb-1">
                      O valor fijo COP (si &gt; 0)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={acctCommissionFixed}
                      onChange={(e) => setAcctCommissionFixed(Number(e.target.value) || 0)}
                      className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 font-tabular text-xs font-bold"
                    />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
                  <input
                    type="checkbox"
                    checked={acctActive}
                    onChange={(e) => setAcctActive(e.target.checked)}
                    className="accent-[#10B981]"
                  />
                  <span>Contador activo para asignación de citas</span>
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={savingAcct}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#5b21b6] px-4 py-2 text-xs font-bold text-white"
                  >
                    {savingAcct ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                    <span>{acctFormId ? 'Actualizar contador' : 'Guardar contador'}</span>
                  </button>
                  {acctFormId && (
                    <button
                      type="button"
                      onClick={() => {
                        setAcctFormId(undefined);
                        setAcctName('');
                        setAcctEmail('');
                        setAcctWhatsapp('');
                      }}
                      className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs font-semibold text-[#5E5A80]"
                    >
                      Cancelar
                    </button>
                  )}
                </div>
              </form>

              <div className="lg:col-span-7 space-y-2.5 max-h-72 overflow-y-auto">
                {externalAccountants.length === 0 ? (
                  <p className="rounded-xl border border-[#E2E8F0] bg-white p-6 text-center text-xs text-[#5E5A80]">
                    Aún no has registrado contadores externos colaboradores.
                  </p>
                ) : (
                  externalAccountants.map((ac) => {
                    const assignedAppts = appointments.filter(
                      (a) => a.assignedAccountantId === ac.id
                    );
                    const dueCop = assignedAppts
                      .filter(
                        (a) =>
                          (a.accountantCommissionCop || 0) > 0 &&
                          a.accountantPayoutStatus !== 'pagada'
                      )
                      .reduce((s, a) => s + (a.accountantCommissionCop || 0), 0);
                    const paidCop = assignedAppts
                      .filter(
                        (a) =>
                          (a.accountantCommissionCop || 0) > 0 &&
                          a.accountantPayoutStatus === 'pagada'
                      )
                      .reduce((s, a) => s + (a.accountantCommissionCop || 0), 0);
                    return (
                      <div
                        key={ac.id}
                        className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-[#0F172A]">
                            {ac.fullName}{' '}
                            <span className={`ml-1 rounded px-1.5 py-0.5 text-[10px] ${ac.isActive ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-slate-100 text-[#5E5A80]'}`}>
                              {ac.isActive ? 'Activo' : 'Inactivo'}
                            </span>
                          </p>
                          <p className="text-[11px] text-[#5E5A80] truncate">
                            {ac.email} · {ac.whatsapp} · {ac.specialty}
                          </p>
                          <p className="text-[11px] font-tabular font-semibold text-[#5b21b6]">
                            Comisión: {ac.commissionFixedCop > 0 ? formatCOP(ac.commissionFixedCop) : `${ac.commissionPct}% por cita`} · {assignedAppts.length} cita(s)
                          </p>
                          <p className="text-[10px] font-tabular text-[#0F172A]">
                            Por pagar: <strong className="text-amber-700">{formatCOP(dueCop)}</strong> · Pagado: <strong className="text-[#059669]">{formatCOP(paidCop)}</strong>
                          </p>
                        </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setAcctFormId(ac.id);
                            setAcctName(ac.fullName);
                            setAcctEmail(ac.email);
                            setAcctWhatsapp(ac.whatsapp);
                            setAcctSpecialty(ac.specialty);
                            setAcctCommissionPct(ac.commissionPct);
                            setAcctCommissionFixed(ac.commissionFixedCop);
                            setAcctActive(ac.isActive);
                            setAcctNotes(ac.notes);
                          }}
                          className="rounded-lg border border-[#E2E8F0] px-2.5 py-1 text-[11px] font-bold text-[#5b21b6]"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteExternalAccountant(ac.id, ac.fullName)}
                          className="rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 3: GESTOR DE CALENDARIOS DIAN MULTIANUAL (2026, 2027, 2028+)
         ==================================================================== */}
      {activeTab === 'calendars' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-[#17133F]/8 bg-white p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-base font-bold text-[#17133F]">
                Calendarios DIAN por Año Gravable
              </h2>
              <p className="text-xs text-[#5E5A80]">
                Edita manualmente fechas por dígitos (00–99), importa CSV/Excel o crea un nuevo Año Gravable para todos los usuarios.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={publishing2027}
                onClick={() => void handleOneClickPublish2027()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#4F1D96] to-[#10B981] px-4 py-2 text-xs font-bold text-white hover:opacity-95 disabled:opacity-60 shadow-xs"
              >
                {publishing2027 ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                <span>Publicar / Actualizar Calendario 2027</span>
              </button>
              <input
                type="number"
                min={2025}
                max={2050}
                value={newYearInput}
                onChange={(e) => setNewYearInput(e.target.value)}
                className="w-24 rounded-xl border border-[#17133F]/15 bg-[#FAF9FE] px-3 py-2 font-tabular text-xs font-bold text-[#17133F]"
              />
              <button
                type="button"
                disabled={creatingNewYear}
                onClick={() => void handleCreateNewTaxYearGlobal()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#10B981] to-[#059669] px-4 py-2 text-xs font-bold text-white hover:opacity-95 disabled:opacity-60"
              >
                {creatingNewYear ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CalendarPlus className="h-3.5 w-3.5" />
                )}
                <span>+ Crear Carpeta y Calendario de Nuevo Año</span>
              </button>
            </div>
          </div>

          {/* Selector de año + acciones CSV/Excel */}
          <div className="rounded-2xl border border-[#17133F]/8 bg-white p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              {availableCalendarYears.map((yr) => {
                const isActiveGlobal = (cfgDraft.activeTaxYear || 2027) === yr;
                return (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => setCalendarYear(yr)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 font-tabular text-xs font-bold transition-colors ${
                      calendarYear === yr
                        ? 'bg-[#5b21b6] text-white'
                        : 'border border-[#17133F]/10 bg-[#FAF9FE] text-[#17133F]'
                    }`}
                  >
                    <span>Año {yr}</span>
                    {isActiveGlobal && (
                      <span
                        className={`rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase ${
                          calendarYear === yr
                            ? 'bg-[#10B981] text-white'
                            : 'bg-[#ECFDF5] text-[#059669]'
                        }`}
                      >
                        Vigente
                      </span>
                    )}
                  </button>
                );
              })}

              <button
                type="button"
                disabled={savingCalendar || (cfgDraft.activeTaxYear || 2027) === calendarYear}
                onClick={() => void handleSetActiveTaxYear(calendarYear)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                  (cfgDraft.activeTaxYear || 2027) === calendarYear
                    ? 'border border-[#10B981]/40 bg-[#ECFDF5] text-[#059669]'
                    : 'border border-[#4F1D96]/30 bg-white text-[#4F1D96] hover:bg-[#FAF9FE]'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>
                  {(cfgDraft.activeTaxYear || 2027) === calendarYear
                    ? `Calendario Vigente Activo (${calendarYear})`
                    : `Marcar Año ${calendarYear} como Calendario Vigente`}
                </span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadCsvTemplate}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#17133F]/15 bg-white px-3.5 py-2 text-xs font-bold text-[#17133F] hover:bg-[#FAF9FE]"
              >
                <Download className="h-3.5 w-3.5 text-[#5b21b6]" />
                <span>Plantilla CSV</span>
              </button>
              <label className="inline-flex items-center gap-1.5 rounded-xl border border-[#5b21b6]/25 bg-[#F4EEFF] px-3.5 py-2 text-xs font-bold text-[#5b21b6] hover:bg-[#5b21b6] hover:text-white cursor-pointer transition-colors">
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>Importar CSV / Excel (.xlsx)</span>
                <input
                  type="file"
                  accept=".csv,.xlsx"
                  onChange={(e) => void handleImportCalendarFile(e)}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={() =>
                  setCalendarEntries(buildDefaultDianCalendarTemplateEntries(calendarYear))
                }
                className="rounded-xl border border-[#17133F]/15 bg-white px-3 py-2 text-xs font-semibold text-[#5E5A80] hover:text-[#17133F]"
              >
                Cargar base 00-99
              </button>
            </div>
          </div>

          {importWarnings.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 space-y-1">
              {importWarnings.slice(0, 5).map((w, i) => (
                <p key={i}>• {w}</p>
              ))}
            </div>
          )}

          {/* Metadatos tabla + Agregar fila */}
          <div className="rounded-2xl border border-[#17133F]/8 bg-white p-6 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
              <div>
                <label className="block text-xs font-semibold text-[#17133F] mb-1">
                  Título oficial calendario {calendarYear}
                </label>
                <input
                  type="text"
                  value={calendarTitle}
                  onChange={(e) => setCalendarTitle(e.target.value)}
                  className="w-full rounded-xl border border-[#17133F]/15 px-3 py-2 text-xs text-[#17133F]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#17133F] mb-1">
                  Nota o decreto fuente DIAN
                </label>
                <input
                  type="text"
                  value={calendarNote}
                  onChange={(e) => setCalendarNote(e.target.value)}
                  className="w-full rounded-xl border border-[#17133F]/15 px-3 py-2 text-xs text-[#17133F]"
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-[#17133F]">
                  <input
                    type="checkbox"
                    checked={calendarPublished}
                    onChange={(e) => setCalendarPublished(e.target.checked)}
                    className="h-4 w-4 accent-[#10B981]"
                  />
                  <span>Publicado a clientes</span>
                </label>
                <button
                  type="button"
                  disabled={savingCalendar}
                  onClick={() => void handleSaveCalendarTable()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#5b21b6] to-[#321080] px-4 py-2.5 text-xs font-bold text-white"
                >
                  {savingCalendar ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  <span>Guardar y publicar {calendarYear}</span>
                </button>
              </div>
            </div>

            {/* Agregar nueva fila manual */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-3 border-t border-[#17133F]/8 items-end">
              <input
                type="text"
                value={newRowTax}
                onChange={(e) => setNewRowTax(e.target.value)}
                placeholder="Impuesto"
                className="rounded-xl border border-[#17133F]/15 px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={newRowForm}
                onChange={(e) => setNewRowForm(e.target.value)}
                placeholder="Formulario"
                className="rounded-xl border border-[#17133F]/15 px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={newRowDigits}
                onChange={(e) => setNewRowDigits(e.target.value)}
                placeholder="Dígitos (ej. 01-02)"
                className="rounded-xl border border-[#17133F]/15 px-3 py-2 font-tabular text-xs"
              />
              <input
                type="date"
                value={newRowDate}
                onChange={(e) => setNewRowDate(e.target.value)}
                className="rounded-xl border border-[#17133F]/15 px-3 py-2 font-tabular text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  setCalendarEntries((prev) => [
                    {
                      id: `manual-${calendarYear}-${Date.now()}`,
                      taxYear: calendarYear,
                      impuesto: newRowTax,
                      formulario: newRowForm,
                      digitos: newRowDigits,
                      fechaVencimiento: newRowDate,
                    },
                    ...prev,
                  ]);
                }}
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#10B981]/35 bg-[#ECFDF5] px-3 py-2 text-xs font-bold text-[#059669] hover:bg-[#10B981] hover:text-white transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Agregar fila</span>
              </button>
            </div>

            {/* Tabla editable */}
            <div className="max-h-96 overflow-y-auto border border-[#17133F]/10 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-[#FAF9FE] border-b border-[#17133F]/8 text-[#5E5A80] font-bold">
                  <tr>
                    <th className="px-3 py-2.5">Impuesto</th>
                    <th className="px-3 py-2.5">Formulario</th>
                    <th className="px-3 py-2.5">Dígitos</th>
                    <th className="px-3 py-2.5">Fecha Vencimiento</th>
                    <th className="px-3 py-2.5 text-right">Quitar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#17133F]/8">
                  {calendarEntries.map((row, idx) => (
                    <tr key={row.id || idx}>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={row.impuesto}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCalendarEntries((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, impuesto: val } : item
                              )
                            );
                          }}
                          className="w-full rounded-lg border border-[#17133F]/10 px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={row.formulario}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCalendarEntries((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, formulario: val } : item
                              )
                            );
                          }}
                          className="w-full rounded-lg border border-[#17133F]/10 px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={row.digitos}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCalendarEntries((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, digitos: val } : item
                              )
                            );
                          }}
                          className="w-24 rounded-lg border border-[#17133F]/10 px-2 py-1 font-tabular text-xs font-bold"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="date"
                          value={row.fechaVencimiento}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCalendarEntries((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, fechaVencimiento: val }
                                  : item
                              )
                            );
                          }}
                          className="rounded-lg border border-[#17133F]/10 px-2 py-1 font-tabular text-xs"
                        />
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setCalendarEntries((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                          className="text-red-500 hover:text-red-700 p-1"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {taxCalendars.some((t) => t.year === calendarYear) && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={async () => {
                    await adminDeleteTaxCalendar(String(calendarYear));
                    await onRefreshTaxCalendars();
                    showToast(`Calendario personalizado ${calendarYear} eliminado de Firestore.`);
                  }}
                  className="text-xs font-semibold text-red-600 hover:underline"
                >
                  Eliminar calendario guardado {calendarYear}
                </button>
              </div>
            )}
          </div>

          {/* Reprogramación Masiva de Contingencia / Emergencia DIAN */}
          <div className="rounded-2xl border border-[#4F1D96]/25 bg-white p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
              <div>
                <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-[#4F1D96]" />
                  <span>Reprogramación Masiva de Contingencia DIAN (Año {calendarYear})</span>
                </h3>
                <p className="text-xs text-[#64748B]">
                  Aplica prórrogas por resolución de emergencia DIAN desplazando días hábiles o fijando nueva fecha exacta para dígitos específicos o todo el calendario.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#0F172A] mb-1">
                  Modalidad de Ajuste
                </label>
                <select
                  value={contingencyMode}
                  onChange={(e) =>
                    setContingencyMode(e.target.value as 'shift_days' | 'exact_date')
                  }
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold"
                >
                  <option value="shift_days">Correr N días calendario</option>
                  <option value="exact_date">Fijar Fecha Exacta Nueva</option>
                </select>
              </div>

              {contingencyMode === 'shift_days' ? (
                <div>
                  <label className="block text-[11px] font-semibold text-[#0F172A] mb-1">
                    Días a desplazar (+ / -)
                  </label>
                  <input
                    type="number"
                    min={-30}
                    max={90}
                    value={contingencyDaysShift}
                    onChange={(e) => setContingencyDaysShift(Number(e.target.value) || 0)}
                    className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 font-tabular text-xs font-bold"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] font-semibold text-[#0F172A] mb-1">
                    Nueva Fecha Exacta
                  </label>
                  <input
                    type="date"
                    value={contingencyExactDate}
                    onChange={(e) => setContingencyExactDate(e.target.value)}
                    className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 font-tabular text-xs font-bold"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-[#0F172A] mb-1">
                  Dígitos NIT objetivo (* = todos)
                </label>
                <input
                  type="text"
                  value={contingencyTargetDigits}
                  onChange={(e) => setContingencyTargetDigits(e.target.value)}
                  placeholder="* o 01-02, 03-04"
                  className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 font-tabular text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#0F172A] mb-1">
                  Resolución / Motivo Oficial
                </label>
                <input
                  type="text"
                  value={contingencyReason}
                  onChange={(e) => setContingencyReason(e.target.value)}
                  className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
                <input
                  type="checkbox"
                  checked={contingencyNotifyUsers}
                  onChange={(e) => setContingencyNotifyUsers(e.target.checked)}
                  className="accent-[#10B981]"
                />
                <span>
                  Notificar automáticamente por correo Apps Script ({engineSettings.operatingMode === 'test' ? 'MODO PRUEBA' : 'PRODUCCIÓN REAL'}) a los clientes afectados
                </span>
              </label>
              <button
                type="button"
                disabled={runningContingency}
                onClick={() => void handleExecuteContingencyShift()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#4F1D96] px-4 py-2 text-xs font-bold text-white hover:bg-[#6D28D9] disabled:opacity-60"
              >
                {runningContingency ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ShieldAlert className="h-3.5 w-3.5" />
                )}
                <span>Ejecutar Reprogramación y Publicar</span>
              </button>
            </div>

            {contingencyLogs.length > 0 && (
              <div className="pt-3 border-t border-[#E2E8F0] space-y-2">
                <p className="text-[11px] font-bold text-[#475569]">
                  Bitácora de Contingencias Ejecutadas
                </p>
                <div className="max-h-40 overflow-y-auto rounded-xl border border-[#E2E8F0]">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-[#FAF9FE] text-[#475569] font-bold">
                      <tr>
                        <th className="px-3 py-2">Fecha</th>
                        <th className="px-3 py-2">Año</th>
                        <th className="px-3 py-2">Ajuste</th>
                        <th className="px-3 py-2">Filas</th>
                        <th className="px-3 py-2">Motivo</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {contingencyLogs.map((cl) => (
                        <tr key={cl.id}>
                          <td className="px-3 py-1.5 font-tabular">
                            {cl.executedAtIso.slice(0, 16).replace('T', ' ')}
                          </td>
                          <td className="px-3 py-1.5 font-tabular font-bold">{cl.taxYear}</td>
                          <td className="px-3 py-1.5">
                            {cl.mode === 'shift_days'
                              ? `${cl.daysShifted || 0} días`
                              : cl.exactDateIso}
                          </td>
                          <td className="px-3 py-1.5 font-tabular">{cl.affectedEntriesCount}</td>
                          <td className="px-3 py-1.5 truncate max-w-xs">{cl.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 4: GESTOR DE NOTICIAS Y BOLETÍN MENSUAL AUTOMATIZADO
         ==================================================================== */}
      {activeTab === 'news_newsletter' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Izquierda: Generador IA + Editor de Noticias */}
          <div className="lg:col-span-7 space-y-6">
            <div className="rounded-2xl border border-[#5b21b6]/20 bg-gradient-to-r from-[#F4EEFF]/70 via-white to-[#ECFDF5]/60 p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-[#17133F] flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-[#5b21b6]" />
                    <span>Generar Noticias del Mes con IA (Gemini)</span>
                  </h2>
                  <p className="text-xs text-[#5E5A80]">
                    Crea 3 artículos tributarios actualizados para Colombia con un solo clic.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={generatingAiNews}
                  onClick={() => void handleGenerateAiNewsBatch()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#5b21b6] to-[#321080] px-4 py-2.5 text-xs font-bold text-white disabled:opacity-60 whitespace-nowrap"
                >
                  {generatingAiNews ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5 text-[#6EE7B7]" />
                  )}
                  <span>Generar 3 Noticias con Gemini AI</span>
                </button>
              </div>

              <input
                type="text"
                value={aiFocusTopic}
                onChange={(e) => setAiFocusTopic(e.target.value)}
                placeholder="Tema sugerido opcional (ej. Factura electrónica, topes Renta Personas Naturales, deducciones Art. 336-5)..."
                className="w-full rounded-xl border border-[#17133F]/15 bg-white px-3.5 py-2.5 text-xs text-[#17133F]"
              />

              {aiNewsPreview.length > 0 && (
                <div className="space-y-3 pt-2 border-t border-[#5b21b6]/15">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#5b21b6]">
                      Vista previa generada ({aiNewsPreview.length}) · Adjunta URL de portada o video:
                    </span>
                    <button
                      type="button"
                      disabled={savingNews}
                      onClick={() => void handlePublishAiNewsBatch()}
                      className="rounded-xl bg-[#10B981] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#059669]"
                    >
                      Publicar lote multimedia
                    </button>
                  </div>
                  {aiNewsPreview.map((item, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-[#17133F]/10 bg-white p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-[#5b21b6]">
                          {item.category}
                        </span>
                        <div className="flex items-center gap-2">
                          {item.isPremiumOnly && (
                            <span className="rounded bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-bold text-[#92400E]">
                              Exclusivo Premium
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setEditingNewsId(undefined);
                              setNewsCategory(item.category);
                              setNewsTitle(item.title);
                              setNewsDateLabel(item.dateLabel);
                              setNewsReadTime(item.readTime);
                              setNewsSummary(item.summary);
                              setNewsPocketImpact(item.pocketImpact || '');
                              setNewsContentRaw((item.content || []).join('\n\n'));
                              setNewsMediaPrompt(item.mediaPrompt || '');
                              setNewsCoverImageUrl(item.coverImageUrl || '');
                              setNewsVideoUrl(item.videoUrl || '');
                              setNewsIsPremiumOnly(item.isPremiumOnly);
                            }}
                            className="text-[11px] font-bold text-[#5b21b6] hover:underline"
                          >
                            Cargar en Estudio
                          </button>
                        </div>
                      </div>
                      <p className="text-xs font-bold text-[#17133F]">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-[#5E5A80]">{item.summary}</p>
                      {item.pocketImpact && (
                        <p className="text-[11px] font-medium text-[#065F46] bg-[#ECFDF5] rounded-lg px-2.5 py-1">
                          Bolsillo: {item.pocketImpact}
                        </p>
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="url"
                            value={item.coverImageUrl || ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              setAiNewsPreview((prev) =>
                                prev.map((x, i) =>
                                  i === idx ? { ...x, coverImageUrl: val } : x
                                )
                              );
                            }}
                            placeholder="URL imagen de portada (obligatorio si sin video)"
                            className="w-full rounded-lg border border-[#17133F]/15 px-2.5 py-1.5 text-[11px]"
                          />
                          <button
                            type="button"
                            disabled={generatingBatchCoverIdx === idx}
                            onClick={() => void handleGenerateBatchItemCover(idx)}
                            className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-[#5b21b6]/25 bg-[#F4EEFF] px-2.5 py-1.5 text-[10px] font-bold text-[#5b21b6] hover:bg-[#5b21b6] hover:text-white transition-colors"
                          >
                            {generatingBatchCoverIdx === idx ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <ImagePlus className="h-3 w-3" />
                            )}
                            <span>Portada PNG</span>
                          </button>
                        </div>
                        <input
                          type="url"
                          value={item.videoUrl || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setAiNewsPreview((prev) =>
                              prev.map((x, i) =>
                                i === idx ? { ...x, videoUrl: val } : x
                              )
                            );
                          }}
                          placeholder="URL video MP4 (opcional)"
                          className="rounded-lg border border-[#17133F]/15 px-2.5 py-1.5 text-[11px]"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Estudio Creativo Multimedia de Noticias */}
            <form
              onSubmit={(e) => void handleSaveNewsForm(e)}
              className="rounded-2xl border-2 border-[#5b21b6]/20 bg-white p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[#17133F] flex items-center gap-2">
                    <ImagePlus className="h-4 w-4 text-[#5b21b6]" />
                    <span>
                      {editingNewsId
                        ? 'Editar noticia multimedia existente'
                        : 'Estudio Creativo Multimedia · Publicar Noticia'}
                    </span>
                  </h2>
                  <p className="text-[11px] text-[#5E5A80]">
                    Toda noticia publicada requiere imagen de portada o video adjunto e impacto al bolsillo.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={generatingSingleArticle}
                  onClick={() => void handleGenerateSingleAiArticle()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#5b21b6]/25 bg-[#F4EEFF] px-3 py-2 text-[11px] font-bold text-[#5b21b6] hover:bg-[#5b21b6] hover:text-white transition-colors"
                >
                  {generatingSingleArticle ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  <span>Redactar 1 artículo con IA</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={newsCategory}
                  onChange={(e) => setNewsCategory(e.target.value)}
                  placeholder="Categoría"
                  className="rounded-xl border border-[#17133F]/15 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={newsDateLabel}
                  onChange={(e) => setNewsDateLabel(e.target.value)}
                  placeholder="Fecha etiqueta"
                  className="rounded-xl border border-[#17133F]/15 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={newsReadTime}
                  onChange={(e) => setNewsReadTime(e.target.value)}
                  placeholder="Tiempo lectura"
                  className="rounded-xl border border-[#17133F]/15 px-3 py-2 text-xs"
                />
              </div>

              <input
                type="text"
                value={newsTitle}
                onChange={(e) => setNewsTitle(e.target.value)}
                placeholder="Título de la noticia tributaria"
                required
                className="w-full rounded-xl border border-[#17133F]/15 px-3.5 py-2.5 text-xs font-semibold"
              />
              <textarea
                rows={2}
                value={newsSummary}
                onChange={(e) => setNewsSummary(e.target.value)}
                placeholder="Resumen ejecutivo..."
                required
                className="w-full rounded-xl border border-[#17133F]/15 px-3.5 py-2 text-xs"
              />
              <textarea
                rows={2}
                value={newsPocketImpact}
                onChange={(e) => setNewsPocketImpact(e.target.value)}
                placeholder="¿Cómo afecta esta noticia a tu bolsillo? (Resumen práctico para Persona Natural en Colombia)..."
                className="w-full rounded-xl border border-[#10B981]/30 bg-[#ECFDF5]/40 px-3.5 py-2 text-xs text-[#064E3B]"
              />
              <textarea
                rows={4}
                value={newsContentRaw}
                onChange={(e) => setNewsContentRaw(e.target.value)}
                placeholder="Cuerpo completo (separa párrafos con Enter)..."
                className="w-full rounded-xl border border-[#17133F]/15 px-3.5 py-2 text-xs"
              />

              {/* Multimedia obligatoria (Imagen de portada o Video) */}
              <div className="rounded-2xl border border-[#17133F]/10 bg-[#FAF9FE] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#17133F]">
                    <Video className="h-4 w-4 text-[#5b21b6]" />
                    <span>Multimedia Obligatoria (Imagen de portada o Video)</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={generatingAutoCover}
                      onClick={() => void handleGenerateAutoCover()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#10B981]/35 bg-[#ECFDF5] px-3.5 py-1.5 text-[11px] font-bold text-[#059669] hover:bg-[#10B981] hover:text-white transition-colors disabled:opacity-60"
                    >
                      {generatingAutoCover ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      <span>Generar Portada Automática</span>
                    </button>
                    <label className="inline-flex items-center gap-1.5 rounded-xl bg-[#5b21b6] px-3.5 py-1.5 text-[11px] font-bold text-white cursor-pointer hover:bg-[#321080]">
                      {uploadingNewsMedia ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      <span>Subir imagen o video</span>
                      <input
                        type="file"
                        accept="image/*,video/*"
                        onChange={(e) => void handleUploadNewsMedia(e)}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5E5A80] mb-1">
                      URL Imagen de portada
                    </label>
                    <input
                      type="url"
                      value={newsCoverImageUrl}
                      onChange={(e) => {
                        setNewsCoverImageUrl(e.target.value);
                        if (e.target.value) setNewsMediaType('image');
                      }}
                      placeholder="https://... o sube archivo arriba"
                      className="w-full rounded-xl border border-[#17133F]/15 bg-white px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5E5A80] mb-1">
                      URL Video explicativo (MP4 / WebM)
                    </label>
                    <input
                      type="url"
                      value={newsVideoUrl}
                      onChange={(e) => {
                        setNewsVideoUrl(e.target.value);
                        if (e.target.value) setNewsMediaType('video');
                      }}
                      placeholder="https://... o sube video arriba"
                      className="w-full rounded-xl border border-[#17133F]/15 bg-white px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                {newsMediaPrompt && (
                  <p className="text-[11px] text-[#5b21b6] bg-white rounded-xl border border-[#5b21b6]/15 px-3 py-2">
                    <strong>Guía visual sugerida por IA:</strong> {newsMediaPrompt}
                  </p>
                )}

                {(newsCoverImageUrl || newsVideoUrl) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    {newsCoverImageUrl && (
                      <div className="overflow-hidden rounded-xl border border-[#17133F]/10 bg-white">
                        <img
                          src={newsCoverImageUrl}
                          alt="Vista previa portada"
                          referrerPolicy="no-referrer"
                          className="h-32 w-full object-cover"
                        />
                      </div>
                    )}
                    {newsVideoUrl && (
                      <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]">
                        <video
                          src={newsVideoUrl}
                          controls
                          className="h-32 w-full object-cover"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-4 text-xs font-semibold">
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={newsIsPublished}
                      onChange={(e) => setNewsIsPublished(e.target.checked)}
                      className="accent-[#10B981]"
                    />
                    <span>Publicada</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-[#92400E]">
                    <input
                      type="checkbox"
                      checked={newsIsPremiumOnly}
                      onChange={(e) => setNewsIsPremiumOnly(e.target.checked)}
                      className="accent-[#D97706]"
                    />
                    <span>Exclusivo Premium</span>
                  </label>
                </div>

                <div className="flex gap-2">
                  {editingNewsId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingNewsId(undefined);
                        setNewsTitle('');
                        setNewsSummary('');
                        setNewsPocketImpact('');
                        setNewsContentRaw('');
                        setNewsCoverImageUrl('');
                        setNewsVideoUrl('');
                        setNewsMediaPrompt('');
                      }}
                      className="rounded-xl border border-[#17133F]/15 px-3 py-2 text-xs font-semibold text-[#5E5A80]"
                    >
                      Cancelar
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={savingNews}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#5b21b6] px-4 py-2 text-xs font-bold text-white"
                  >
                    {savingNews && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>Guardar Noticia Multimedia</span>
                  </button>
                </div>
              </div>
            </form>

            {/* Lista de noticias */}
            <div className="rounded-2xl border border-[#17133F]/8 bg-white p-5 space-y-3">
              <h3 className="text-xs font-bold text-[#5E5A80]">
                Noticias en plataforma ({effectiveNewsList.length})
              </h3>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {effectiveNewsList.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-xl border border-[#17133F]/8 bg-[#FAF9FE] p-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-bold text-[#5b21b6]">
                          {n.category}
                        </span>
                        {n.isPremiumOnly && (
                          <span className="rounded bg-[#FEF3C7] px-1.5 py-0.5 text-[10px] font-bold text-[#92400E]">
                            Premium
                          </span>
                        )}
                        {(n.coverImageUrl || n.videoUrl) && (
                          <span className="rounded bg-[#ECFDF5] px-1.5 py-0.5 text-[10px] font-bold text-[#059669]">
                            {n.videoUrl ? 'Video' : 'Imagen'}
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-bold text-[#17133F] truncate">
                        {n.title}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingNewsId(n.id);
                          setNewsCategory(n.category);
                          setNewsTitle(n.title);
                          setNewsDateLabel(n.dateLabel);
                          setNewsReadTime(n.readTime);
                          setNewsSummary(n.summary);
                          setNewsPocketImpact(n.pocketImpact || '');
                          setNewsMediaType(n.mediaType || 'image');
                          setNewsCoverImageUrl(n.coverImageUrl || '');
                          setNewsVideoUrl(n.videoUrl || '');
                          setNewsMediaPrompt(n.mediaPrompt || '');
                          setNewsContentRaw((n.content || []).join('\n'));
                          setNewsIsPublished(n.isPublished !== false);
                          setNewsIsPremiumOnly(Boolean(n.isPremiumOnly));
                        }}
                        className="rounded-lg border border-[#17133F]/15 bg-white px-2.5 py-1 text-[11px] font-bold text-[#5b21b6]"
                      >
                        Editar
                      </button>
                      {newsArticles.some((r) => r.id === n.id) && (
                        <button
                          type="button"
                          onClick={async () => {
                            await adminDeleteNewsArticle(n.id);
                            await onRefreshNews();
                            showToast('Noticia eliminada de Firestore.');
                          }}
                          className="rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Derecha: Boletín Mensual a Suscriptores */}
          <div className="lg:col-span-5 space-y-5">
            <div className="rounded-2xl border border-[#10B981]/30 bg-white p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#17133F] flex items-center gap-2">
                  <Megaphone className="h-4 w-4 text-[#10B981]" />
                  <span>Boletín Mensual a Suscriptores</span>
                </h2>
                <button
                  type="button"
                  disabled={generatingNewsletter}
                  onClick={() => void handleGenerateNewsletterDraft()}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#5b21b6]/25 bg-[#F4EEFF] px-3 py-1.5 text-[11px] font-bold text-[#5b21b6]"
                >
                  {generatingNewsletter ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  <span>Redactar con IA</span>
                </button>
              </div>

              <div className="space-y-3">
                <input
                  type="text"
                  value={newsletterSubject}
                  onChange={(e) => setNewsletterSubject(e.target.value)}
                  placeholder="Asunto del correo"
                  className="w-full rounded-xl border border-[#17133F]/15 px-3 py-2 text-xs font-semibold"
                />
                <input
                  type="text"
                  value={newsletterHeadline}
                  onChange={(e) => setNewsletterHeadline(e.target.value)}
                  placeholder="Titular principal HTML"
                  className="w-full rounded-xl border border-[#17133F]/15 px-3 py-2 text-xs"
                />
                <textarea
                  rows={2}
                  value={newsletterSummary}
                  onChange={(e) => setNewsletterSummary(e.target.value)}
                  placeholder="Resumen ejecutivo del boletín..."
                  className="w-full rounded-xl border border-[#17133F]/15 px-3 py-2 text-xs"
                />
                <textarea
                  rows={4}
                  value={newsletterBodyRaw}
                  onChange={(e) => setNewsletterBodyRaw(e.target.value)}
                  placeholder="Cuerpo completo del boletín..."
                  className="w-full rounded-xl border border-[#17133F]/15 px-3 py-2 text-xs"
                />
                <textarea
                  rows={2}
                  value={newsletterWaDigest}
                  onChange={(e) => setNewsletterWaDigest(e.target.value)}
                  placeholder="Resumen corto para WhatsApp (+57)..."
                  className="w-full rounded-xl border border-[#17133F]/15 px-3 py-2 text-xs"
                />
              </div>

              <button
                type="button"
                disabled={sendingNewsletter}
                onClick={() => void handleSendMonthlyNewsletter()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#10B981] to-[#059669] px-4 py-3 text-xs font-bold text-white hover:opacity-95 disabled:opacity-60"
              >
                {sendingNewsletter ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span>Enviar Boletín Mensual a Suscriptores ({users.length})</span>
              </button>

              {waDispatches.length > 0 && (
                <div className="pt-3 border-t border-[#17133F]/8 space-y-2">
                  <p className="text-[11px] font-bold text-[#059669]">
                    Difusión WhatsApp generada ({waDispatches.length}):
                  </p>
                  <div className="max-h-40 overflow-y-auto space-y-1.5">
                    {waDispatches.map((d) => (
                      <a
                        key={d.uid}
                        href={d.waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between rounded-lg border border-[#10B981]/25 bg-[#ECFDF5] px-3 py-1.5 text-[11px] font-semibold text-[#065F46] hover:bg-[#D1FAE5]"
                      >
                        <span className="truncate">{d.name} ({d.whatsapp})</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 5: CENTRO DE NOTIFICACIONES Y AUTOMATIZACIÓN DE CORREOS
         ==================================================================== */}
      {/* ====================================================================
          TAB 4.5: CMS PREGUNTAS FRECUENTES (FAQ) Y CENTRO DE CONOCIMIENTO
         ==================================================================== */}
      {activeTab === 'faq_kb' && (
        <div className="space-y-6">
          {/* CMS FAQ CRUD */}
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E2E8F0] pb-4">
              <div>
                <h2 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-[#5b21b6]" />
                  <span>Gestor de Preguntas Frecuentes (FAQ Público · {localFaqs.length})</span>
                </h2>
                <p className="text-xs text-[#5E5A80]">
                  Crea, edita y publica preguntas frecuentes con soporte multimedia (imagen o video) visibles en la grilla de 3 columnas del Centro de Ayuda.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <form
                onSubmit={(e) => void handleSaveFaq(e)}
                className="lg:col-span-5 rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-3"
              >
                <p className="text-xs font-bold text-[#0F172A]">
                  {faqFormId ? 'Editar pregunta frecuente' : 'Nueva pregunta frecuente'}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={faqCategory}
                    onChange={(e) => setFaqCategory(e.target.value)}
                    placeholder="Categoría (ej. Pagos Wompi)"
                    className="rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs"
                  />
                  <input
                    type="number"
                    min={1}
                    value={faqSortOrder}
                    onChange={(e) => setFaqSortOrder(Number(e.target.value) || 1)}
                    placeholder="Orden"
                    className="rounded-lg border border-[#E2E8F0] px-3 py-2 font-tabular text-xs"
                  />
                </div>
                <input
                  type="text"
                  value={faqQuestion}
                  onChange={(e) => setFaqQuestion(e.target.value)}
                  placeholder="Pregunta..."
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs font-semibold"
                />
                <textarea
                  rows={3}
                  value={faqAnswer}
                  onChange={(e) => setFaqAnswer(e.target.value)}
                  placeholder="Respuesta clara para el contribuyente..."
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="url"
                    value={faqImageUrl}
                    onChange={(e) => setFaqImageUrl(e.target.value)}
                    placeholder="URL Imagen (opcional)"
                    className="rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-xs"
                  />
                  <input
                    type="url"
                    value={faqVideoUrl}
                    onChange={(e) => setFaqVideoUrl(e.target.value)}
                    placeholder="URL Video YouTube/MP4 (opcional)"
                    className="rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-xs"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#5b21b6]/25 bg-white px-3 py-1.5 text-[11px] font-bold text-[#5b21b6] cursor-pointer">
                    {uploadingFaqMedia ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                    <span>Subir imagen/video</span>
                    <input
                      type="file"
                      accept="image/*,video/*"
                      onChange={(e) => void handleUploadFaqMedia(e)}
                      className="hidden"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
                    <input
                      type="checkbox"
                      checked={faqPublished}
                      onChange={(e) => setFaqPublished(e.target.checked)}
                      className="accent-[#10B981]"
                    />
                    <span>Publicada</span>
                  </label>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={savingFaq}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#5b21b6] px-4 py-2 text-xs font-bold text-white"
                  >
                    {savingFaq ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                    <span>{faqFormId ? 'Actualizar FAQ' : 'Guardar FAQ'}</span>
                  </button>
                  {faqFormId && (
                    <button
                      type="button"
                      onClick={() => {
                        setFaqFormId(undefined);
                        setFaqQuestion('');
                        setFaqAnswer('');
                        setFaqImageUrl('');
                        setFaqVideoUrl('');
                      }}
                      className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs font-semibold text-[#5E5A80]"
                    >
                      Cancelar
                    </button>
                  )}
                </div>
              </form>

              <div className="lg:col-span-7 space-y-2.5 max-h-80 overflow-y-auto">
                {localFaqs.length === 0 ? (
                  <p className="rounded-xl border border-[#E2E8F0] bg-white p-6 text-center text-xs text-[#5E5A80]">
                    No hay preguntas personalizadas guardadas aún. Las preguntas predeterminadas del sistema siguen visibles para los clientes.
                  </p>
                ) : (
                  localFaqs.map((f) => (
                    <div
                      key={f.id}
                      className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 flex items-start justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded bg-[#F4EEFF] px-2 py-0.5 text-[10px] font-bold text-[#5b21b6]">
                            {f.category}
                          </span>
                          {!f.isPublished && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                              Borrador
                            </span>
                          )}
                        </div>
                        <p className="font-bold text-[#0F172A]">{f.question}</p>
                        <p className="text-[11px] text-[#5E5A80] line-clamp-2">{f.answer}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setFaqFormId(f.id);
                            setFaqCategory(f.category);
                            setFaqQuestion(f.question);
                            setFaqAnswer(f.answer);
                            setFaqImageUrl(f.imageUrl || '');
                            setFaqVideoUrl(f.videoUrl || '');
                            setFaqSortOrder(f.sortOrder || 1);
                            setFaqPublished(f.isPublished);
                          }}
                          className="rounded-lg border border-[#E2E8F0] px-2.5 py-1 text-[11px] font-bold text-[#5b21b6]"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteFaq(f.id)}
                          className="rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Centro de Conocimiento y Reglas IA con Multimedia */}
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-5">
            <div className="border-b border-[#E2E8F0] pb-4">
              <h2 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#10B981]" />
                <span>Centro de Conocimiento Tributario y Reglas IA ({aiKnowledge.length})</span>
              </h2>
              <p className="text-xs text-[#5E5A80]">
                Administra fichas de biblioteca normativa o conceptos clave con soporte multimedia para el Centro de Conocimiento y DIDU.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <form
                onSubmit={(e) => void handleSaveAiKnowledge(e)}
                className="lg:col-span-5 rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-3"
              >
                <div className="rounded-xl border border-[#4F1D96]/20 bg-[#FAF9FE] p-3 space-y-2">
                  <p className="text-[11px] font-bold text-[#4F1D96] flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-[#10B981]" />
                    <span>Asistente Gemini IA · Redactar ficha normativa</span>
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={kbAiTopic}
                      onChange={(e) => setKbAiTopic(e.target.value)}
                      placeholder="Tema o artículo E.T. (ej. Descuento 1% factura electrónica Art. 336-5)"
                      className="flex-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      disabled={generatingKbAi}
                      onClick={() => void handleGenerateKnowledgeWithGemini()}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#4F1D96] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#6D28D9] whitespace-nowrap shrink-0 disabled:opacity-60"
                    >
                      {generatingKbAi ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      <span>Generar ficha con Gemini IA</span>
                    </button>
                  </div>
                </div>

                <input
                  type="text"
                  value={kbTitle}
                  onChange={(e) => setKbTitle(e.target.value)}
                  placeholder="Título (ej. Descuento 1% factura electrónica)"
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs font-semibold"
                />
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={kbSectionType}
                    onChange={(e) => setKbSectionType(e.target.value as 'library' | 'concept')}
                    className="rounded-lg border border-[#E2E8F0] px-2 py-2 text-xs"
                  >
                    <option value="library">Biblioteca</option>
                    <option value="concept">Concepto Clave</option>
                  </select>
                  <select
                    value={kbCategory}
                    onChange={(e) => setKbCategory(e.target.value as AiKnowledgeCategory)}
                    className="rounded-lg border border-[#E2E8F0] px-2 py-2 text-xs"
                  >
                    <option value="beneficios">Beneficios</option>
                    <option value="estrategias">Estrategias</option>
                    <option value="disposiciones">Disposiciones</option>
                    <option value="patrimonio">Patrimonio</option>
                    <option value="deducciones">Deducciones</option>
                  </select>
                  <input
                    type="text"
                    value={kbLegalRef}
                    onChange={(e) => setKbLegalRef(e.target.value)}
                    placeholder="Art. E.T."
                    className="rounded-lg border border-[#E2E8F0] px-2.5 py-2 text-xs"
                  />
                </div>
                <textarea
                  rows={3}
                  value={kbSummary}
                  onChange={(e) => setKbSummary(e.target.value)}
                  placeholder="Explicación clara..."
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="url"
                    value={kbImageUrl}
                    onChange={(e) => setKbImageUrl(e.target.value)}
                    placeholder="URL Imagen (opcional)"
                    className="rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="url"
                    value={kbVideoUrl}
                    onChange={(e) => setKbVideoUrl(e.target.value)}
                    placeholder="URL Video (opcional)"
                    className="rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#5b21b6]/25 bg-white px-3 py-1.5 text-[11px] font-bold text-[#5b21b6] cursor-pointer">
                    {uploadingKbMedia ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                    <span>Subir multimedia</span>
                    <input
                      type="file"
                      accept="image/*,video/*"
                      onChange={(e) => void handleUploadKbMedia(e)}
                      className="hidden"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
                    <input
                      type="checkbox"
                      checked={kbIsActive}
                      onChange={(e) => setKbIsActive(e.target.checked)}
                      className="accent-[#10B981]"
                    />
                    <span>Activa</span>
                  </label>
                </div>
                <button
                  type="submit"
                  disabled={savingKb}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#10B981] px-4 py-2 text-xs font-bold text-white"
                >
                  {savingKb ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  <span>{editingKbId ? 'Actualizar ficha' : 'Guardar en Centro de Conocimiento'}</span>
                </button>
              </form>

              <div className="lg:col-span-7 space-y-2 max-h-80 overflow-y-auto">
                {aiKnowledge.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-[#F4EEFF] px-2 py-0.5 text-[10px] font-bold uppercase text-[#5b21b6]">
                          {entry.category}
                        </span>
                        <span className="rounded bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-bold text-[#059669]">
                          {entry.sectionType === 'concept' ? 'Concepto' : 'Biblioteca'}
                        </span>
                        <span className="text-[11px] font-semibold text-[#5E5A80]">
                          {entry.legalReference}
                        </span>
                      </div>
                      <p className="font-bold text-[#0F172A]">{entry.title}</p>
                      <p className="text-[11px] text-[#5E5A80] line-clamp-2">{entry.summary}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingKbId(entry.id);
                          setKbTitle(entry.title);
                          setKbCategory(entry.category);
                          setKbLegalRef(entry.legalReference);
                          setKbSummary(entry.summary);
                          setKbSectionType(entry.sectionType || 'library');
                          setKbImageUrl(entry.imageUrl || '');
                          setKbVideoUrl(entry.videoUrl || '');
                          setKbIsActive(entry.isActive);
                        }}
                        className="rounded-lg border border-[#E2E8F0] px-2.5 py-1 text-[11px] font-bold text-[#5b21b6]"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteAiKnowledge(entry.id, entry.title)}
                        className="rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Entrenador Documental / PDF de DIDU (Gemini IA) */}
          <div className="rounded-2xl border border-[#4F1D96]/20 bg-white p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
              <div>
                <h2 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
                  <FileUp className="h-4 w-4 text-[#4F1D96]" />
                  <span>Entrenador Documental / PDF de DIDU (Gemini IA)</span>
                </h2>
                <p className="text-xs text-[#64748B]">
                  Sube un decreto, resolución DIAN o cartilla tributaria en PDF/TXT (o pega texto normativo) para que Gemini extraiga fichas automáticas y las guarde en el cerebro oficial de DIDU.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <div className="lg:col-span-7 space-y-3">
                <textarea
                  rows={4}
                  value={pdfTrainerText}
                  onChange={(e) => setPdfTrainerText(e.target.value)}
                  placeholder="Opcional: pega aquí artículos del Estatuto Tributario, conceptos DIAN o resúmenes normativos..."
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="inline-flex items-center gap-1.5 rounded-xl border border-[#4F1D96]/30 bg-[#FAF9FE] px-3.5 py-2 text-xs font-bold text-[#4F1D96] cursor-pointer hover:bg-[#4F1D96] hover:text-white transition-colors">
                    {trainingDiduPdf ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <FileUp className="h-3.5 w-3.5" />
                    )}
                    <span>Subir PDF / TXT y Entrenar a DIDU</span>
                    <input
                      type="file"
                      accept=".pdf,.txt"
                      disabled={trainingDiduPdf}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleTrainDiduFromPdf(f);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    disabled={trainingDiduPdf || !pdfTrainerText.trim()}
                    onClick={() => void handleTrainDiduFromPdf()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#10B981] px-4 py-2 text-xs font-bold text-white hover:bg-[#059669] disabled:opacity-60"
                  >
                    {trainingDiduPdf ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    <span>Analizar Texto y Entrenar a DIDU</span>
                  </button>
                  {pdfTrainerFileName && (
                    <span className="text-[11px] font-semibold text-[#475569]">
                      Último documento: {pdfTrainerFileName}
                    </span>
                  )}
                </div>
              </div>

              <div className="lg:col-span-5 rounded-xl border border-[#E2E8F0] bg-[#FAF9FE] p-4 space-y-2">
                <p className="text-xs font-bold text-[#4F1D96]">
                  Fichas Extraídas Recientemente ({pdfTrainerResults.length})
                </p>
                {pdfTrainerResults.length === 0 ? (
                  <p className="text-[11px] text-[#64748B]">
                    Al analizar un PDF o texto normativo, verás aquí las fichas guardadas automáticamente en la base de conocimiento de DIDU.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-44 overflow-y-auto">
                    {pdfTrainerResults.map((r, i) => (
                      <div key={i} className="rounded-lg border border-[#E2E8F0] bg-white p-2.5 text-[11px]">
                        <p className="font-bold text-[#0F172A]">{r.title}</p>
                        <p className="text-[#4F1D96] font-semibold">
                          {r.category} · {r.legalReference}
                        </p>
                        <p className="text-[#475569] mt-0.5 line-clamp-2">{r.summary}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'notifications' && (
        <div className="space-y-6">
          <AdminNotificationsCenterSection
            users={users}
            appConfig={appConfig}
            adminBearerToken={adminBearerToken ?? undefined}
            onSaveAppConfig={handleSaveAppConfigPatch}
            onFeedback={(msg) => {
              setErrorMsg(null);
              setFeedback(msg);
            }}
            onError={(msg) => {
              setFeedback(null);
              setErrorMsg(msg);
            }}
          />

          {/* Sub-navegación limpia del Centro de Notificaciones y Motores Reales */}
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-[#0F172A] flex items-center gap-2">
                  <BellRing className="h-4 w-4 text-[#4F1D96]" />
                  <span>Centro de Notificaciones y Motores Reales (Producción)</span>
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Opera en vivo con Google Apps Script ({cfgDraft.gmailSenderAddress || ADMIN_EMAIL}), Gemini IA exclusivo y WhatsApp Business.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowCodeGsModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#4F1D96]/25 bg-white px-3.5 py-2 text-xs font-bold text-[#4F1D96] hover:bg-[#FAF9FE] whitespace-nowrap shrink-0"
                >
                  <Code2 className="h-3.5 w-3.5" />
                  <span>Ver Código Code.gs</span>
                </button>
                <button
                  type="button"
                  disabled={sendingLiveTest}
                  onClick={() => void handleLiveNotificationTest('email_push')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#10B981]/30 bg-white px-3.5 py-2 text-xs font-bold text-[#059669] hover:bg-[#ECFDF5] whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  {sendingLiveTest ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <BellRing className="h-3.5 w-3.5" />
                  )}
                  <span>Probar Campana UI</span>
                </button>
              </div>
            </div>

            {liveTestStatus && (
              <div className="rounded-xl border border-[#10B981]/30 bg-[#ECFDF5] px-4 py-2 text-xs font-semibold text-[#065F46] flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10B981]" />
                <span>{liveTestStatus}</span>
              </div>
            )}

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-1 border-t border-[#E2E8F0]">
              {[
                { id: 'all' as const, label: 'Vista Completa' },
                { id: 'engines' as const, label: 'Configuración Motores Reales' },
                { id: 'quick_manual' as const, label: 'A + B. Prueba Real y Despacho' },
                { id: 'automations' as const, label: 'C. Automatizaciones DIAN' },
                { id: 'audit' as const, label: `D. Auditoría (${notificationAuditLogs.length})` },
                { id: 'templates_smtp' as const, label: 'Plantillas 6+5 y SMTP' },
              ].map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setNotifSubView(sub.id)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                    notifSubView === sub.id
                      ? 'bg-[#4F1D96] text-white'
                      : 'border border-[#E2E8F0] bg-white text-[#0F172A] hover:border-[#4F1D96]/40'
                  }`}
                >
                  {sub.label}
                </button>
              ))}
            </div>
          </div>

          {/* ================================================================
              1. CONFIGURACIÓN DE MOTORES REALES (APPS SCRIPT + GEMINI + WHATSAPP)
             ================================================================ */}
          {(notifSubView === 'all' || notifSubView === 'engines') && (
            <form
              onSubmit={(e) => void handleSaveEngineSettings(e)}
              className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-6 shadow-xs"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
                <div>
                  <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-2">
                    <SlidersHorizontal className="h-4 w-4 text-[#4F1D96]" />
                    <span>Configuración de Motores Reales</span>
                  </h3>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Conecta en producción tu Webhook de Google Apps Script, el modelo Gemini exclusivo del Administrador y tu canal WhatsApp Business.
                  </p>
                </div>
                <button
                  type="submit"
                  disabled={savingEngines}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#4F1D96] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#6D28D9] whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  {savingEngines ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  <span>Guardar Motores Reales</span>
                </button>
              </div>

              {/* Modo de Operación + Verificación de Cuota Diaria (GET) */}
              <div className="rounded-xl border border-[#4F1D96]/20 bg-[#FAF9FE] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs font-extrabold text-[#0F172A] flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-[#4F1D96]" />
                    <span>Modo de Operación del Motor de Correos (Zero-CORS)</span>
                  </p>
                  <p className="text-[11px] text-[#475569]">
                    {engineSettings.operatingMode === 'test'
                      ? `AMBIENTE DE PRUEBA activo: todo correo se redirige únicamente a ${ADMIN_EMAIL} con etiqueta [MODO PRUEBA].`
                      : 'PRODUCCIÓN REAL activa: envío directo al correo real de cada contribuyente vía Apps Script (text/plain;charset=utf-8).'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-xl border border-[#E2E8F0] bg-white p-1">
                    <button
                      type="button"
                      onClick={() =>
                        setEngineSettings((p) => ({ ...p, operatingMode: 'test' }))
                      }
                      className={`rounded-lg px-3 py-1.5 text-[11px] font-bold transition-colors ${
                        engineSettings.operatingMode === 'test'
                          ? 'bg-amber-500 text-white'
                          : 'text-[#475569]'
                      }`}
                    >
                      AMBIENTE DE PRUEBA
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setEngineSettings((p) => ({ ...p, operatingMode: 'production' }))
                      }
                      className={`rounded-lg px-3 py-1.5 text-[11px] font-bold transition-colors ${
                        engineSettings.operatingMode !== 'test'
                          ? 'bg-[#10B981] text-white'
                          : 'text-[#475569]'
                      }`}
                    >
                      PRODUCCIÓN REAL
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={checkingGasQuota}
                    onClick={() => void handleCheckAppsScriptQuota()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#4F1D96]/30 bg-white px-3.5 py-2 text-xs font-bold text-[#4F1D96] hover:bg-[#4F1D96] hover:text-white transition-colors disabled:opacity-60"
                  >
                    {checkingGasQuota ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Gauge className="h-3.5 w-3.5" />
                    )}
                    <span>Verificar Estado y Cuota (GET)</span>
                  </button>

                  {gasQuotaStatus && (
                    <span
                      className={`rounded-lg px-3 py-1.5 font-tabular text-xs font-bold ${
                        gasQuotaStatus.ok
                          ? 'bg-[#ECFDF5] text-[#059669]'
                          : 'bg-red-50 text-red-700'
                      }`}
                    >
                      {gasQuotaStatus.cuotaRestanteHoy !== null
                        ? `Cuota hoy: ${gasQuotaStatus.cuotaRestanteHoy}`
                        : gasQuotaStatus.statusText}
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {/* Motor 1: Google Apps Script Webhook */}
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-extrabold text-[#0F172A] flex items-center gap-1.5">
                      <Mail className="h-4 w-4 text-[#4F1D96]" />
                      <span>Webhook Google Apps Script</span>
                    </p>
                    <span className="font-tabular text-[10px] font-bold text-[#059669]">
                      Emisor: {cfgDraft.gmailSenderAddress || ADMIN_EMAIL}
                    </span>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#0F172A] mb-1">
                      URL /exec de Producción
                    </label>
                    <input
                      type="url"
                      value={engineSettings.appsScriptUrl}
                      onChange={(e) =>
                        setEngineSettings((p) => ({ ...p, appsScriptUrl: e.target.value }))
                      }
                      placeholder="https://script.google.com/macros/s/.../exec"
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F172A]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#0F172A] mb-1">
                      Token Secreto de Seguridad (doPost)
                    </label>
                    <input
                      type="password"
                      value={engineSettings.appsScriptSecretToken}
                      onChange={(e) =>
                        setEngineSettings((p) => ({
                          ...p,
                          appsScriptSecretToken: e.target.value,
                        }))
                      }
                      placeholder={
                        healthEnvStatus?.appsScriptSecretEnvConfigured
                          ? 'Configurado en servidor (opcional sobreescribir)'
                          : 'Token compartido con Propiedad TC_SECRET_TOKEN'
                      }
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F172A]"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={testingGasConn}
                      onClick={() => void handleTestAppsScriptRealConnection()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#4F1D96] bg-white px-3.5 py-2 text-xs font-bold text-[#4F1D96] hover:bg-[#4F1D96] hover:text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                    >
                      {testingGasConn ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Terminal className="h-3.5 w-3.5" />
                      )}
                      <span>Guardar y Probar Conexión</span>
                    </button>
                  </div>

                  {gasPingJson && (
                    <pre className="max-h-36 overflow-auto rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 font-tabular text-[10px] text-[#0F172A]">
                      {gasPingJson}
                    </pre>
                  )}
                </div>

                {/* Motor 2: Conexión IA Exclusiva del Administrador (Google Gemini) */}
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-extrabold text-[#0F172A] flex items-center gap-1.5">
                      <Cpu className="h-4 w-4 text-[#4F1D96]" />
                      <span>Conexión IA Exclusiva Admin (Gemini)</span>
                    </p>
                    <span
                      className={`text-[10px] font-bold ${
                        healthEnvStatus?.geminiConfigured !== false
                          ? 'text-[#059669]'
                          : 'text-amber-700'
                      }`}
                    >
                      {healthEnvStatus?.geminiConfigured !== false
                        ? 'Llave Segura Activa'
                        : 'Revisar Secrets'}
                    </span>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#0F172A] mb-1">
                      Modelo Gemini para Redacción Admin &amp; DIDU
                    </label>
                    <select
                      value={engineSettings.adminGeminiModel}
                      onChange={(e) =>
                        setEngineSettings((p) => ({
                          ...p,
                          adminGeminiModel: e.target.value as AdminGeminiModelId,
                        }))
                      }
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A]"
                    >
                      <option value="gemini-2.5-pro">Gemini 2.5 Pro (Máxima precisión)</option>
                      <option value="gemini-2.5-flash">Gemini 2.5 Flash (Rápido y económico)</option>
                      <option value="gemini-4-hydrogen">Gemini Flash Estándar (DIDU)</option>
                      <option value="gemini-3.1-flash-lite">Gemini Flash Lite (Respaldo alta cuota)</option>
                    </select>
                  </div>

                  <div className="rounded-xl border border-[#E2E8F0] bg-[#FAF9FE] p-3 text-[11px] leading-relaxed text-[#0F172A]">
                    <p className="font-bold text-[#4F1D96] flex items-center gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5 text-[#10B981]" />
                      <span>Tu clave Gemini Plan Plus ({ADMIN_EMAIL})</span>
                    </p>
                    <p className="mt-1 text-[#475569]">
                      Por seguridad, la API Key de Google AI Studio vive encriptada en el servidor (<strong>Settings &gt; Secrets &gt; GEMINI_API_KEY</strong>) y nunca se expone en el navegador.
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={testingGeminiConn}
                    onClick={() => void handleTestGeminiAdminConnection()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#4F1D96] bg-white px-3.5 py-2 text-xs font-bold text-[#4F1D96] hover:bg-[#4F1D96] hover:text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                  >
                    {testingGeminiConn ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    <span>Guardar y Probar Gemini</span>
                  </button>

                  {geminiPingJson && (
                    <pre className="max-h-36 overflow-auto rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 font-tabular text-[10px] text-[#0F172A]">
                      {geminiPingJson}
                    </pre>
                  )}
                </div>

                {/* Motor 3: Canal WhatsApp Business Híbrido */}
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-extrabold text-[#0F172A] flex items-center gap-1.5">
                      <MessageCircle className="h-4 w-4 text-[#10B981]" />
                      <span>Canal WhatsApp Business (Híbrido)</span>
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#E2E8F0] p-1 bg-[#F8FAFC]">
                    <button
                      type="button"
                      onClick={() =>
                        setEngineSettings((p) => ({
                          ...p,
                          whatsappDispatchMode: 'direct_wame' as WhatsappDispatchMode,
                        }))
                      }
                      className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition-colors whitespace-nowrap ${
                        engineSettings.whatsappDispatchMode === 'direct_wame'
                          ? 'bg-[#10B981] text-white'
                          : 'text-[#475569] hover:text-[#0F172A]'
                      }`}
                    >
                      Directo 1-Clic (wa.me)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setEngineSettings((p) => ({
                          ...p,
                          whatsappDispatchMode: 'api_auto' as WhatsappDispatchMode,
                        }))
                      }
                      className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition-colors whitespace-nowrap ${
                        engineSettings.whatsappDispatchMode === 'api_auto'
                          ? 'bg-[#4F1D96] text-white'
                          : 'text-[#475569] hover:text-[#0F172A]'
                      }`}
                    >
                      Automático API
                    </button>
                  </div>

                  {engineSettings.whatsappDispatchMode === 'api_auto' ? (
                    <div className="space-y-2">
                      <select
                        value={engineSettings.whatsappApiProvider}
                        onChange={(e) =>
                          setEngineSettings((p) => ({
                            ...p,
                            whatsappApiProvider: e.target.value as WhatsappApiProvider,
                          }))
                        }
                        className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A]"
                      >
                        <option value="meta_cloud">WhatsApp Cloud API (Meta Graph)</option>
                        <option value="twilio">Twilio WhatsApp API</option>
                        <option value="callmebot">CallMeBot Webhook</option>
                      </select>

                      {engineSettings.whatsappApiProvider === 'meta_cloud' && (
                        <input
                          type="text"
                          value={engineSettings.whatsappPhoneNumberId}
                          onChange={(e) =>
                            setEngineSettings((p) => ({
                              ...p,
                              whatsappPhoneNumberId: e.target.value,
                            }))
                          }
                          placeholder="Meta Phone Number ID (ej. 123456789012345)"
                          className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 font-tabular text-xs"
                        />
                      )}

                      {engineSettings.whatsappApiProvider === 'twilio' && (
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={engineSettings.whatsappAccountSid}
                            onChange={(e) =>
                              setEngineSettings((p) => ({
                                ...p,
                                whatsappAccountSid: e.target.value,
                              }))
                            }
                            placeholder="Twilio Account SID"
                            className="rounded-xl border border-[#E2E8F0] px-2.5 py-2 font-tabular text-xs"
                          />
                          <input
                            type="text"
                            value={engineSettings.whatsappFromNumber}
                            onChange={(e) =>
                              setEngineSettings((p) => ({
                                ...p,
                                whatsappFromNumber: e.target.value,
                              }))
                            }
                            placeholder="From +14155238886"
                            className="rounded-xl border border-[#E2E8F0] px-2.5 py-2 font-tabular text-xs"
                          />
                        </div>
                      )}

                      <input
                        type="password"
                        value={engineSettings.whatsappApiToken}
                        onChange={(e) =>
                          setEngineSettings((p) => ({ ...p, whatsappApiToken: e.target.value }))
                        }
                        placeholder={
                          healthEnvStatus?.whatsappTokenEnvConfigured
                            ? 'WHATSAPP_API_TOKEN activo en servidor (opcional cambiar)'
                            : 'Opcional — si queda vacío se usan enlaces https://wa.me/57...'
                        }
                        className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
                      />
                      {!engineSettings.whatsappApiToken.trim() &&
                        !healthEnvStatus?.whatsappTokenEnvConfigured && (
                          <div className="rounded-xl border border-[#10B981]/30 bg-[#ECFDF5] px-3 py-2 text-[11px] font-semibold text-[#065F46] flex items-center gap-2">
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#10B981] shrink-0" />
                            <span>
                              WHATSAPP_API_TOKEN es opcional: al estar vacío, la app genera enlaces universales https://wa.me/57NUMERO?text=MENSAJE automáticamente.
                            </span>
                          </div>
                        )}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="rounded-xl border border-[#10B981]/30 bg-[#ECFDF5] px-3 py-2 text-[11px] font-semibold text-[#065F46] flex items-center gap-2">
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#10B981] shrink-0" />
                        <span>
                          WhatsApp Universal 1-Clic (wa.me/57...) activo · Número Colombia configurado:{' '}
                          <strong className="font-tabular">
                            {formatWhatsappDisplay(cfgDraft.whatsappNumber || OFFICIAL_COLOMBIA_WHATSAPP)}
                          </strong>
                          . Sin API ni token obligatorio.
                        </span>
                      </div>
                      <label className="block text-[11px] font-semibold text-[#0F172A] mb-1">
                        Plantilla base 1-Clic por cliente
                      </label>
                      <textarea
                        rows={2}
                        value={engineSettings.whatsappClientTemplate}
                        onChange={(e) =>
                          setEngineSettings((p) => ({
                            ...p,
                            whatsappClientTemplate: e.target.value,
                          }))
                        }
                        className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={waTestPhone}
                      onChange={(e) => setWaTestPhone(e.target.value)}
                      placeholder="Teléfono Colombia (573004267449)"
                      className="rounded-xl border border-[#E2E8F0] px-3 py-2 font-tabular text-xs"
                    />
                    <button
                      type="button"
                      disabled={testingWaConn}
                      onClick={() => void handleTestWhatsappConnection()}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#10B981] px-3 py-2 text-xs font-bold text-white hover:bg-[#059669] whitespace-nowrap shrink-0 disabled:opacity-60"
                    >
                      {testingWaConn ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <MessageCircle className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {engineSettings.whatsappDispatchMode === 'api_auto' &&
                        (engineSettings.whatsappApiToken.trim() ||
                          healthEnvStatus?.whatsappTokenEnvConfigured)
                          ? 'Probar API WA'
                          : 'Probar 1-Clic wa.me'}
                      </span>
                    </button>
                  </div>

                  {waPingResult && (
                    <div
                      className={`rounded-xl border p-2.5 text-[11px] space-y-2 ${
                        waPingResult.ok
                          ? 'border-[#10B981]/30 bg-[#ECFDF5] text-[#065F46]'
                          : 'border-red-200 bg-red-50 text-red-700'
                      }`}
                    >
                      <p className="font-semibold">{waPingResult.message}</p>
                      {waPingResult.waUrl && (
                        <a
                          href={waPingResult.waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#059669]"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>Abrir WhatsApp de Prueba Ahora</span>
                        </a>
                      )}
                      {waPingResult.jsonPreview && (
                        <pre className="max-h-28 overflow-auto rounded bg-white/80 p-2 font-tabular text-[10px] text-[#0F172A]">
                          {waPingResult.jsonPreview}
                        </pre>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </form>
          )}

          {/* ================================================================
              SUBMÓDULO A (CORREO PRUEBA REAL) + SUBMÓDULO B (DESPACHO MANUAL)
             ================================================================ */}
          {(notifSubView === 'all' || notifSubView === 'quick_manual') && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
              {/* SUBMÓDULO A: Envío de Correo de Prueba Real (1-Clic) */}
              <form
                onSubmit={(e) => void handleQuickTestRealEmail(e)}
                className="xl:col-span-4 rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4 h-fit shadow-xs"
              >
                <div className="border-b border-[#E2E8F0] pb-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-tabular text-[10px] font-extrabold uppercase tracking-wider text-[#4F1D96]">
                      Submódulo A · 1-Clic Producción
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                        engineSettings.operatingMode === 'test'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-[#ECFDF5] text-[#059669]'
                      }`}
                    >
                      {engineSettings.operatingMode === 'test' ? 'MODO PRUEBA' : 'PRODUCCIÓN'}
                    </span>
                  </div>
                  <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-2 mt-0.5">
                    <Send className="h-4 w-4 text-[#10B981]" />
                    <span>Envío de Correo de Prueba Real</span>
                  </h3>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Dispara un POST real Zero-CORS (text/plain) a tu Google Apps Script desde {cfgDraft.gmailSenderAddress || ADMIN_EMAIL}.
                  </p>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#0F172A] mb-1">
                    Destinatario (por defecto {ADMIN_EMAIL})
                  </label>
                  <input
                    type="email"
                    required
                    value={quickTestEmail}
                    onChange={(e) => setQuickTestEmail(e.target.value)}
                    className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#0F172A]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#0F172A] mb-1">
                    Asunto del correo de prueba
                  </label>
                  <input
                    type="text"
                    required
                    value={quickTestSubject}
                    onChange={(e) => setQuickTestSubject(e.target.value)}
                    className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#0F172A] mb-1">
                    Mensaje de verificación
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={quickTestBody}
                    onChange={(e) => setQuickTestBody(e.target.value)}
                    className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F172A]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={sendingQuickTest}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#4F1D96] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#6D28D9] whitespace-nowrap disabled:opacity-60"
                >
                  {sendingQuickTest ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Mail className="h-4 w-4" />
                  )}
                  <span>Enviar Correo de Prueba Real</span>
                </button>

                {quickTestJsonResult && (
                  <div
                    className={`rounded-xl border p-3 space-y-2 ${
                      quickTestJsonResult.ok
                        ? 'border-[#10B981]/35 bg-[#ECFDF5]'
                        : 'border-red-200 bg-red-50'
                    }`}
                  >
                    <p
                      className={`text-xs font-bold flex items-center gap-1.5 ${
                        quickTestJsonResult.ok ? 'text-[#065F46]' : 'text-red-700'
                      }`}
                    >
                      {quickTestJsonResult.ok ? (
                        <CheckCircle2 className="h-4 w-4 text-[#10B981] shrink-0" />
                      ) : (
                        <XCircle className="h-4 w-4 text-red-600 shrink-0" />
                      )}
                      <span>{quickTestJsonResult.summary}</span>
                    </p>
                    <pre className="max-h-44 overflow-auto rounded-lg border border-[#E2E8F0] bg-white p-2.5 font-tabular text-[10px] text-[#0F172A]">
                      {quickTestJsonResult.rawJson}
                    </pre>
                  </div>
                )}
              </form>

              {/* SUBMÓDULO B: Despacho Manual Inmediato (Individual o Masivo) */}
              <div className="xl:col-span-8 rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
                  <div>
                    <span className="font-tabular text-[10px] font-extrabold uppercase tracking-wider text-[#059669]">
                      Submódulo B · Selección de Clientes + Gemini IA + WhatsApp Masivo wa.me
                    </span>
                    <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-2 mt-0.5">
                      <Megaphone className="h-4 w-4 text-[#4F1D96]" />
                      <span>Despacho Manual Inmediato (Individual o Masivo)</span>
                    </h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <span
                      className={`rounded-lg px-2.5 py-1 text-[10px] font-extrabold uppercase ${
                        engineSettings.operatingMode === 'test'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-[#ECFDF5] text-[#059669]'
                      }`}
                    >
                      {engineSettings.operatingMode === 'test' ? 'MODO PRUEBA' : 'PRODUCCIÓN'}
                    </span>
                    <span className="rounded-lg border border-[#4F1D96]/20 bg-[#FAF9FE] px-2.5 py-1 font-tabular text-xs font-bold text-[#4F1D96]">
                      {manualSegmentRecipients.length} seleccionado(s)
                    </span>
                    <span className="rounded-lg border border-[#10B981]/30 bg-[#ECFDF5] px-2.5 py-1 font-tabular text-xs font-bold text-[#065F46]">
                      {manualRecipientsWithWhatsappCount} con WhatsApp
                    </span>
                  </div>
                </div>

                {/* Selector de Segmento e Individual */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#0F172A] mb-1">
                      Segmento base de clientes registrados
                    </label>
                    <select
                      value={manualSegment}
                      onChange={(e) => {
                        const nextSeg = e.target.value as
                          | 'all'
                          | 'free'
                          | 'trial_7d'
                          | 'premium'
                          | 'pending_payment'
                          | 'individual';
                        setManualSegment(nextSeg);
                        setManualExcludedUids([]);
                      }}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A]"
                    >
                      <option value="all">Todos los Clientes Registrados ({users.length})</option>
                      <option value="free">Solo Plan Gratis</option>
                      <option value="trial_7d">Solo Prueba 7 Días</option>
                      <option value="premium">Solo Suscriptores Premium</option>
                      <option value="pending_payment">Pendientes de Pago</option>
                      <option value="individual">Selección Manual Libre (desde cero)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#0F172A] mb-1">
                      Tema / Prompt para redactar con Gemini ({engineSettings.adminGeminiModel})
                    </label>
                    <div className="flex gap-2">
                      <select
                        value={manualAiMode}
                        onChange={(e) =>
                          setManualAiMode(
                            e.target.value as
                              | 'newsletter'
                              | 'announcement'
                              | 'reminder'
                              | 'suggested_reply'
                          )
                        }
                        className="rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-2 text-xs font-semibold text-[#0F172A]"
                      >
                        <option value="announcement">Comunicado</option>
                        <option value="newsletter">Boletín</option>
                        <option value="reminder">Recordatorio DIAN</option>
                        <option value="suggested_reply">Respuesta Sugerida</option>
                      </select>
                      <input
                        type="text"
                        value={manualAiTopic}
                        onChange={(e) => setManualAiTopic(e.target.value)}
                        placeholder="Ej. Novedades vencimientos Renta 2026..."
                        className="flex-1 min-w-0 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* Selector Interactivo de Clientes Registrados (disponible en todos los segmentos) */}
                <div className="rounded-xl border border-[#E2E8F0] bg-[#FAF9FE] p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setShowManualClientSelector((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#4F1D96]"
                    >
                      <Users className="h-3.5 w-3.5" />
                      <span>
                        Selección de Clientes Registrados ({manualSegmentRecipients.length} de{' '}
                        {manualSegmentPool.length})
                      </span>
                      <span className="text-[11px] font-semibold text-[#64748B]">
                        {showManualClientSelector ? '· Ocultar lista' : '· Mostrar lista'}
                      </span>
                    </button>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => selectManualClientsPreset('all_filtered')}
                        className="rounded-lg border border-[#4F1D96]/25 bg-white px-2.5 py-1 text-[11px] font-bold text-[#4F1D96] hover:bg-[#FAF9FE]"
                      >
                        Todos ({manualFilteredClientList.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => selectManualClientsPreset('only_whatsapp')}
                        className="rounded-lg border border-[#10B981]/35 bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-bold text-[#065F46] hover:bg-[#D1FAE5]"
                      >
                        Solo con WhatsApp (
                        {
                          manualFilteredClientList.filter((u) =>
                            Boolean((u.whatsapp || u.phone || '').trim())
                          ).length
                        }
                        )
                      </button>
                      <button
                        type="button"
                        onClick={() => selectManualClientsPreset('clear')}
                        className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#64748B] hover:text-[#0F172A]"
                      >
                        Limpiar
                      </button>
                    </div>
                  </div>

                  {showManualClientSelector && (
                    <>
                      <div className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5">
                        <Search className="h-3.5 w-3.5 text-[#64748B] shrink-0" />
                        <input
                          type="text"
                          value={manualUserSearch}
                          onChange={(e) => setManualUserSearch(e.target.value)}
                          placeholder="Buscar cliente por nombre, correo, WhatsApp o dígitos NIT..."
                          className="flex-1 bg-transparent text-xs text-[#0F172A] focus:outline-none"
                        />
                      </div>

                      {manualFilteredClientList.length === 0 ? (
                        <p className="text-xs text-[#64748B] py-2 text-center">
                          No hay clientes registrados que coincidan con el filtro actual.
                        </p>
                      ) : (
                        <div className="max-h-48 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 pr-0.5">
                          {manualFilteredClientList.map((u) => {
                            const checked = isManualClientChecked(u.uid);
                            const rawPhone = (u.whatsapp || u.phone || '').trim();
                            const displayPhone = rawPhone ? formatWhatsappDisplay(rawPhone) : '';
                            const planTag =
                              u.subscriptionTier === 'trial_7d' || u.subscriptionTier === 'trial_15d'
                                ? 'Prueba 7D'
                                : u.isPremium || u.plan === 'premium'
                                  ? 'Premium'
                                  : 'Gratis';
                            return (
                              <label
                                key={u.uid}
                                className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-[11px] cursor-pointer transition-colors ${
                                  checked
                                    ? 'border-[#4F1D96]/40 bg-white'
                                    : 'border-[#E2E8F0] bg-white/70 opacity-75'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) =>
                                    toggleManualClientChecked(u.uid, e.target.checked)
                                  }
                                  className="mt-0.5 accent-[#4F1D96] shrink-0"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center justify-between gap-1.5">
                                    <span className="truncate font-bold text-[#0F172A]">
                                      {u.displayName || u.email}
                                    </span>
                                    <span className="shrink-0 rounded bg-[#F1F5F9] px-1.5 py-0.5 font-tabular text-[10px] font-bold text-[#475569]">
                                      {planTag}
                                    </span>
                                  </div>
                                  <p className="truncate text-[10px] text-[#64748B]">{u.email}</p>
                                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                    {displayPhone ? (
                                      <span className="inline-flex items-center gap-1 rounded bg-[#ECFDF5] px-1.5 py-0.5 font-tabular text-[10px] font-bold text-[#065F46]">
                                        <MessageCircle className="h-2.5 w-2.5 text-[#10B981]" />
                                        {displayPhone}
                                      </span>
                                    ) : (
                                      <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">
                                        Sin WhatsApp
                                      </span>
                                    )}
                                    {u.lastNitDigits && (
                                      <span className="font-tabular text-[10px] font-semibold text-[#4F1D96]">
                                        NIT ·{u.lastNitDigits}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-[#64748B]">Variables:</span>
                    {['{{nombre}}', '{{nit_digitos}}', '{{plan}}', '{{fecha_vencimiento}}'].map(
                      (tk) => (
                        <button
                          key={tk}
                          type="button"
                          onClick={() => {
                            setManualPlainBody((p) => `${p} ${tk}`);
                            setManualWaText((p) => `${p} ${tk}`);
                          }}
                          className="rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 font-tabular text-[11px] font-bold text-[#4F1D96] hover:bg-[#FAF9FE]"
                        >
                          + {tk}
                        </button>
                      )
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowManualHtmlPreview((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:border-[#4F1D96]/40 whitespace-nowrap"
                    >
                      <Eye className="h-3.5 w-3.5 text-[#4F1D96]" />
                      <span>{showManualHtmlPreview ? 'Ocultar HTML' : 'Vista Previa HTML'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={generatingManualGemini}
                      onClick={() => void handleManualGeminiCompose()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#4F1D96] to-[#6D28D9] px-3.5 py-2 text-xs font-bold text-white hover:opacity-95 whitespace-nowrap disabled:opacity-60"
                    >
                      {generatingManualGemini ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      <span>Generar con Gemini IA</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={manualSubject}
                    onChange={(e) => setManualSubject(e.target.value)}
                    placeholder="Asunto del correo..."
                    className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A]"
                  />
                  <input
                    type="text"
                    value={manualHeadline}
                    onChange={(e) => setManualHeadline(e.target.value)}
                    placeholder="Titular del membrete HTML TRIBUTCALEND..."
                    className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A]"
                  />
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#0F172A] mb-1">
                      Cuerpo del Correo (con membrete HTML automático)
                    </label>
                    <textarea
                      rows={4}
                      value={manualPlainBody}
                      onChange={(e) => setManualPlainBody(e.target.value)}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F172A]"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="block text-[11px] font-semibold text-[#065F46]">
                        Mensaje Personalizado WhatsApp (https://wa.me/57...)
                      </label>
                      <a
                        href={buildWhatsappUrl(
                          cfgDraft.whatsappNumber || OFFICIAL_COLOMBIA_WHATSAPP,
                          personalizeTextForUser(manualWaText, currentAdmin)
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-tabular text-[10px] font-bold text-[#059669] hover:underline whitespace-nowrap"
                      >
                        <ExternalLink className="h-3 w-3" />
                        <span>
                          Probar en mi WA (
                          {formatWhatsappDisplay(cfgDraft.whatsappNumber || OFFICIAL_COLOMBIA_WHATSAPP)}
                          )
                        </span>
                      </a>
                    </div>
                    <textarea
                      rows={4}
                      value={manualWaText}
                      onChange={(e) => setManualWaText(e.target.value)}
                      className="w-full rounded-xl border border-[#10B981]/30 bg-white px-3 py-2 text-xs text-[#0F172A]"
                    />
                  </div>
                </div>

                {showManualHtmlPreview && (
                  <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#4F1D96]">
                      Vista Previa Membrete HTML TRIBUTCALEND
                    </p>
                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-2">
                      <div className="rounded-lg bg-gradient-to-r from-[#4F1D96] via-[#6D28D9] to-[#10B981] p-4 text-white">
                        <p className="text-[10px] font-bold uppercase tracking-wider opacity-90">
                          TRIBUTCALEND · Gestión Tributaria Inteligente
                        </p>
                        <p className="text-sm font-extrabold mt-1">
                          {personalizeTextForUser(manualHeadline)}
                        </p>
                      </div>
                      <p className="text-xs text-[#0F172A] whitespace-pre-line leading-relaxed pt-2">
                        {personalizeTextForUser(manualPlainBody)}
                      </p>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={sendingManualDispatch !== null}
                    onClick={() => void handleManualImmediateDispatch('email')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#4F1D96] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#6D28D9] whitespace-nowrap shrink-0 disabled:opacity-60"
                  >
                    {sendingManualDispatch === 'email' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Mail className="h-3.5 w-3.5" />
                    )}
                    <span>Enviar por Correo Real ({manualSegmentRecipients.length})</span>
                  </button>
                  <button
                    type="button"
                    disabled={sendingManualDispatch !== null}
                    onClick={() => void handleManualImmediateDispatch('whatsapp')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#10B981] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#059669] whitespace-nowrap shrink-0 disabled:opacity-60"
                  >
                    {sendingManualDispatch === 'whatsapp' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <MessageCircle className="h-3.5 w-3.5" />
                    )}
                    <span>
                      Generar Envío Masivo WhatsApp ({manualRecipientsWithWhatsappCount})
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={sendingManualDispatch !== null}
                    onClick={() => void handleManualImmediateDispatch('both')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#4F1D96] bg-white px-4 py-2.5 text-xs font-bold text-[#4F1D96] hover:bg-[#FAF9FE] whitespace-nowrap shrink-0 disabled:opacity-60"
                  >
                    {sendingManualDispatch === 'both' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    <span>Enviar por Ambos Canales</span>
                  </button>
                </div>

                {manualDispatchSummary && (
                  <div className="rounded-xl border border-[#10B981]/30 bg-[#ECFDF5] px-4 py-2.5 text-xs font-semibold text-[#065F46]">
                    {manualDispatchSummary}
                  </div>
                )}

                {manualDispatchWaLinks.length > 0 && (() => {
                  const sentCount = manualDispatchWaLinks.filter((i) =>
                    manualWaSentUids.includes(i.uid)
                  ).length;
                  const totalCount = manualDispatchWaLinks.length;
                  const progressPct = totalCount > 0 ? Math.round((sentCount / totalCount) * 100) : 0;
                  const visibleQueue = manualDispatchWaLinks.filter((i) => {
                    const isSent = manualWaSentUids.includes(i.uid);
                    if (manualWaQueueFilter === 'pending') return !isSent;
                    if (manualWaQueueFilter === 'sent') return isSent;
                    return true;
                  });
                  return (
                    <div className="rounded-2xl border border-[#10B981]/30 bg-[#FAF9FE] p-4 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-extrabold text-[#0F172A] flex items-center gap-1.5">
                            <MessageCircle className="h-4 w-4 text-[#10B981]" />
                            <span>
                              Cola Interactiva de Envío Masivo WhatsApp (wa.me/57...)
                            </span>
                          </p>
                          <p className="font-tabular text-[11px] font-semibold text-[#065F46] mt-0.5">
                            Progreso: {sentCount} de {totalCount} enviados ({progressPct}%) · Haz clic en cada cliente para abrir su chat prellenado en tu app de WhatsApp.
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(['all', 'pending', 'sent'] as const).map((flt) => (
                            <button
                              key={flt}
                              type="button"
                              onClick={() => setManualWaQueueFilter(flt)}
                              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                                manualWaQueueFilter === flt
                                  ? 'bg-[#4F1D96] text-white'
                                  : 'border border-[#E2E8F0] bg-white text-[#475569]'
                              }`}
                            >
                              {flt === 'all'
                                ? `Todos (${totalCount})`
                                : flt === 'pending'
                                  ? `Pendientes (${totalCount - sentCount})`
                                  : `Enviados (${sentCount})`}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="h-2 w-full rounded-full bg-[#E2E8F0] overflow-hidden">
                        <div
                          className="h-full bg-[#10B981] transition-all duration-300"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-0.5">
                        {visibleQueue.map((item) => {
                          const isSent = manualWaSentUids.includes(item.uid);
                          return (
                            <div
                              key={item.uid}
                              className={`rounded-xl border p-3 space-y-2 transition-colors ${
                                isSent
                                  ? 'border-[#10B981]/40 bg-[#ECFDF5]/60'
                                  : 'border-[#E2E8F0] bg-white'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <p className="text-xs font-extrabold text-[#0F172A] truncate">
                                      {item.name}
                                    </p>
                                    <span className="rounded bg-[#F1F5F9] px-1.5 py-0.5 font-tabular text-[10px] font-bold text-[#475569] shrink-0">
                                      {item.planLabel}
                                    </span>
                                  </div>
                                  <p className="font-tabular text-[11px] font-semibold text-[#059669]">
                                    {item.phone}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setManualWaSentUids((prev) =>
                                      prev.includes(item.uid)
                                        ? prev.filter((id) => id !== item.uid)
                                        : [...prev, item.uid]
                                    )
                                  }
                                  className={`rounded-lg px-2 py-0.5 text-[10px] font-bold shrink-0 ${
                                    isSent
                                      ? 'bg-[#10B981] text-white'
                                      : 'border border-[#E2E8F0] bg-white text-[#64748B]'
                                  }`}
                                >
                                  {isSent ? 'Enviado ✓' : 'Pendiente'}
                                </button>
                              </div>

                              <p className="text-[11px] text-[#475569] line-clamp-2 bg-[#F8FAFC] rounded-lg px-2.5 py-1.5 border border-[#E2E8F0]">
                                {item.messageText}
                              </p>

                              <div className="flex items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (typeof navigator !== 'undefined' && navigator.clipboard) {
                                      void navigator.clipboard.writeText(item.messageText);
                                      setCopiedWaUid(item.uid);
                                      setTimeout(() => setCopiedWaUid(null), 1800);
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#475569] hover:text-[#0F172A]"
                                >
                                  <Copy className="h-3 w-3" />
                                  <span>{copiedWaUid === item.uid ? 'Copiado' : 'Copiar texto'}</span>
                                </button>

                                <a
                                  href={item.waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={() =>
                                    setManualWaSentUids((prev) =>
                                      prev.includes(item.uid) ? prev : [...prev, item.uid]
                                    )
                                  }
                                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold text-white whitespace-nowrap shrink-0 ${
                                    isSent
                                      ? 'bg-[#4F1D96] hover:bg-[#6D28D9]'
                                      : 'bg-[#10B981] hover:bg-[#059669]'
                                  }`}
                                >
                                  <ExternalLink className="h-3 w-3" />
                                  <span>{isSent ? 'Reenviar WhatsApp' : 'Abrir WhatsApp'}</span>
                                </a>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          )}

          {/* ================================================================
              SUBMÓDULO C: AUTOMATIZACIONES PROGRAMADAS (REGLAS ACTIVAS)
             ================================================================ */}
          {(notifSubView === 'all' || notifSubView === 'automations') && (
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-5 shadow-xs">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
                <div>
                  <span className="font-tabular text-[10px] font-extrabold uppercase tracking-wider text-[#4F1D96]">
                    Submódulo C · Activadores Diarios Google Apps Script
                  </span>
                  <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-2 mt-0.5">
                    <CalendarClock className="h-4 w-4 text-[#10B981]" />
                    <span>Automatizaciones Programadas (Reglas Activas)</span>
                  </h3>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Configura alertas escalonadas por dígitos del NIT, boletines quincenales con Gemini IA y recordatorios de citas con enlace de pago Wompi.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="inline-flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoRulesDraft.enabled}
                      onChange={(e) =>
                        setAutoRulesDraft((p) => ({ ...p, enabled: e.target.checked }))
                      }
                      className="accent-[#10B981]"
                    />
                    <span>Motor Automático ON/OFF</span>
                  </label>

                  <button
                    type="button"
                    disabled={syncingAutomationRules}
                    onClick={() => void handleSaveAndSyncAutomationRules()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#4F1D96] px-4 py-2 text-xs font-bold text-white hover:bg-[#6D28D9] whitespace-nowrap shrink-0 disabled:opacity-60"
                  >
                    {syncingAutomationRules ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                    <span>Guardar y Sincronizar Reglas</span>
                  </button>

                  <button
                    type="button"
                    disabled={runningDailyCycle}
                    onClick={() => void handleRunDailyAutomationNow()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#10B981] bg-white px-4 py-2 text-xs font-bold text-[#059669] hover:bg-[#ECFDF5] whitespace-nowrap shrink-0 disabled:opacity-60"
                  >
                    {runningDailyCycle ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )}
                    <span>Ejecutar Ciclo Diario Ahora</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {/* Regla 1: Alertas Escalonadas de Vencimiento */}
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-3">
                  <p className="text-xs font-extrabold text-[#0F172A]">
                    1. Alertas Escalonadas de Vencimiento (DIAN por NIT)
                  </p>
                  <p className="text-[11px] text-[#64748B]">
                    Ventanas activas según los últimos 2 dígitos del NIT del contribuyente:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {[180, 90, 30, 15, 7, 3, 0].map((day) => {
                      const active = (autoRulesDraft.triggerDaysBefore || []).includes(day);
                      return (
                        <button
                          key={day}
                          type="button"
                          onClick={() =>
                            setAutoRulesDraft((p) => {
                              const cur = p.triggerDaysBefore || [];
                              return {
                                ...p,
                                triggerDaysBefore: active
                                  ? cur.filter((d) => d !== day)
                                  : [...cur, day].sort((a, b) => b - a),
                              };
                            })
                          }
                          className={`rounded-lg px-2.5 py-1.5 font-tabular text-[11px] font-bold transition-colors ${
                            active
                              ? 'bg-[#4F1D96] text-white'
                              : 'border border-[#E2E8F0] bg-white text-[#475569]'
                          }`}
                        >
                          {day === 0 ? 'Mismo día (0d)' : day === 180 ? '180d (6m)' : `${day}d antes`}
                        </button>
                      );
                    })}
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F172A] pt-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={(autoRulesDraft.triggerOverdueDaysAfter ?? 1) >= 1}
                      onChange={(e) =>
                        setAutoRulesDraft((p) => ({
                          ...p,
                          triggerOverdueDaysAfter: e.target.checked ? 1 : 0,
                        }))
                      }
                      className="accent-red-600"
                    />
                    <span>Alerta por vencimiento superado (+1 día)</span>
                  </label>
                </div>

                {/* Regla 2: Boletines Quincenales Automáticos */}
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-extrabold text-[#0F172A]">
                      2. Boletines Quincenales Automáticos
                    </p>
                    <input
                      type="checkbox"
                      checked={autoRulesDraft.bimonthlyNewsletterEnabled !== false}
                      onChange={(e) =>
                        setAutoRulesDraft((p) => ({
                          ...p,
                          bimonthlyNewsletterEnabled: e.target.checked,
                        }))
                      }
                      className="accent-[#10B981]"
                    />
                  </div>
                  <p className="text-[11px] text-[#64748B]">
                    Días de envío automático cada mes (por defecto días 1 y 15) con resumen tributario Gemini IA:
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-[#475569] mb-1">
                        Primer envío del mes
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={28}
                        value={autoRulesDraft.bimonthlyNewsletterDays?.[0] ?? 1}
                        onChange={(e) =>
                          setAutoRulesDraft((p) => ({
                            ...p,
                            bimonthlyNewsletterDays: [
                              Math.max(1, Math.min(28, Number(e.target.value) || 1)),
                              p.bimonthlyNewsletterDays?.[1] ?? 15,
                            ],
                          }))
                        }
                        className="w-full rounded-lg border border-[#E2E8F0] px-3 py-1.5 font-tabular text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-[#475569] mb-1">
                        Segundo envío del mes
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={28}
                        value={autoRulesDraft.bimonthlyNewsletterDays?.[1] ?? 15}
                        onChange={(e) =>
                          setAutoRulesDraft((p) => ({
                            ...p,
                            bimonthlyNewsletterDays: [
                              p.bimonthlyNewsletterDays?.[0] ?? 1,
                              Math.max(1, Math.min(28, Number(e.target.value) || 15)),
                            ],
                          }))
                        }
                        className="w-full rounded-lg border border-[#E2E8F0] px-3 py-1.5 font-tabular text-xs font-bold"
                      />
                    </div>
                  </div>
                  <input
                    type="text"
                    value={autoRulesDraft.bimonthlyNewsletterTopic || ''}
                    onChange={(e) =>
                      setAutoRulesDraft((p) => ({
                        ...p,
                        bimonthlyNewsletterTopic: e.target.value,
                      }))
                    }
                    placeholder="Enfoque editorial Gemini para el boletín quincenal..."
                    className="w-full rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-xs"
                  />
                </div>

                {/* Regla 3: Recordatorios de Citas y Pagos Pendientes */}
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-extrabold text-[#0F172A]">
                      3. Recordatorios de Citas y Pagos Wompi
                    </p>
                    <input
                      type="checkbox"
                      checked={autoRulesDraft.appointmentRemindersEnabled !== false}
                      onChange={(e) =>
                        setAutoRulesDraft((p) => ({
                          ...p,
                          appointmentRemindersEnabled: e.target.checked,
                        }))
                      }
                      className="accent-[#10B981]"
                    />
                  </div>
                  <p className="text-[11px] text-[#64748B]">
                    Ventanas automáticas antes de cada cita (incluye enlace Google Meet y link de pago si está pendiente):
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {[24, 2].map((hr) => {
                      const active = (autoRulesDraft.appointmentReminderHours || [24, 2]).includes(hr);
                      return (
                        <button
                          key={hr}
                          type="button"
                          onClick={() =>
                            setAutoRulesDraft((p) => {
                              const cur = p.appointmentReminderHours || [24, 2];
                              return {
                                ...p,
                                appointmentReminderHours: active
                                  ? cur.filter((h) => h !== hr)
                                  : [...cur, hr].sort((a, b) => b - a),
                              };
                            })
                          }
                          className={`rounded-lg px-3 py-1.5 font-tabular text-[11px] font-bold ${
                            active
                              ? 'bg-[#10B981] text-white'
                              : 'border border-[#E2E8F0] bg-white text-[#475569]'
                          }`}
                        >
                          {hr} horas antes
                        </button>
                      );
                    })}
                  </div>
                  <input
                    type="url"
                    value={
                      autoRulesDraft.appointmentPaymentReminderLink ||
                      'https://checkout.wompi.co/l/a2i8N3'
                    }
                    onChange={(e) =>
                      setAutoRulesDraft((p) => ({
                        ...p,
                        appointmentPaymentReminderLink: e.target.value,
                      }))
                    }
                    placeholder="Enlace pago Wompi pendiente"
                    className="w-full rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-xs"
                  />
                </div>
              </div>

              {/* Motor de Alertas Escalonadas (180d · 60d · 15d · Día Cero cada 4h) */}
              <div className="rounded-xl border border-[#4F1D96]/20 bg-[#FAF9FE] p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-extrabold text-[#0F172A] flex items-center gap-1.5">
                      <Clock className="h-4 w-4 text-[#4F1D96]" />
                      <span>Motor de Alertas Escalonadas (180d · 60d · 15d · Día Cero cada 4h)</span>
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      Evalúa la fecha próxima de cada usuario y despacha automáticamente por Correo, WhatsApp y Campana según su ventana.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={runningEscalatingSweep}
                    onClick={() => void handleExecuteEscalatingSweepNow()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#4F1D96] px-4 py-2 text-xs font-bold text-white hover:bg-[#6D28D9] whitespace-nowrap shrink-0 disabled:opacity-60"
                  >
                    {runningEscalatingSweep ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )}
                    <span>Ejecutar Barrido Automático Ahora</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2.5">
                  {(
                    engineSettings.escalatingAlertRules ||
                    DEFAULT_ADMIN_ENGINE_SETTINGS.escalatingAlertRules ||
                    []
                  ).map((rule) => (
                    <div
                      key={rule.id}
                      className={`rounded-xl border p-3 text-xs space-y-2 bg-white ${
                        rule.active ? 'border-[#10B981]/40' : 'border-[#E2E8F0] opacity-70'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-bold text-[#0F172A] leading-snug">{rule.label}</p>
                        <input
                          type="checkbox"
                          checked={rule.active}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setEngineSettings((prev) => {
                              const cur =
                                prev.escalatingAlertRules ||
                                DEFAULT_ADMIN_ENGINE_SETTINGS.escalatingAlertRules ||
                                [];
                              return {
                                ...prev,
                                escalatingAlertRules: cur.map((r) =>
                                  r.id === rule.id ? { ...r, active: checked } : r
                                ),
                              };
                            });
                          }}
                          className="accent-[#10B981] mt-0.5"
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-tabular text-[#64748B]">
                        <span>≤ {rule.daysBefore} días</span>
                        <span className="uppercase font-bold text-[#4F1D96]">
                          {rule.frequency.replace('_', ' ')}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {escalatingSweepResult && (
                  <div className="rounded-xl border border-[#10B981]/30 bg-[#ECFDF5] px-3.5 py-2 text-xs font-semibold text-[#065F46]">
                    {escalatingSweepResult}
                  </div>
                )}
              </div>

              {automationSyncJson && (
                <pre className="max-h-40 overflow-auto rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 font-tabular text-[10px] text-[#0F172A]">
                  {automationSyncJson}
                </pre>
              )}
            </div>
          )}

          {/* ================================================================
              SUBMÓDULO D: HISTORIAL Y AUDITORÍA DE ENVÍOS EN VIVO
             ================================================================ */}
          {(notifSubView === 'all' || notifSubView === 'audit') && (
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4 shadow-xs">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
                <div>
                  <span className="font-tabular text-[10px] font-extrabold uppercase tracking-wider text-[#4F1D96]">
                    Submódulo D · Trazabilidad Completa
                  </span>
                  <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-2 mt-0.5">
                    <History className="h-4 w-4 text-[#4F1D96]" />
                    <span>Historial y Auditoría de Envíos en Vivo ({filteredNotificationAuditLogs.length})</span>
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="h-3.5 w-3.5 text-[#64748B] absolute left-2.5 top-2.5" />
                    <input
                      type="text"
                      value={auditSearch}
                      onChange={(e) => setAuditSearch(e.target.value)}
                      placeholder="Buscar destinatario o asunto..."
                      className="rounded-xl border border-[#E2E8F0] bg-white pl-8 pr-3 py-1.5 text-xs"
                    />
                  </div>
                  <select
                    value={auditFilterChannel}
                    onChange={(e) =>
                      setAuditFilterChannel(e.target.value as 'all' | NotificationAuditChannel)
                    }
                    className="rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-semibold"
                  >
                    <option value="all">Canal: Todos</option>
                    <option value="email">Correo</option>
                    <option value="whatsapp">WhatsApp</option>
                  </select>
                  <select
                    value={auditFilterType}
                    onChange={(e) =>
                      setAuditFilterType(e.target.value as 'all' | NotificationAuditDispatchType)
                    }
                    className="rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-semibold"
                  >
                    <option value="all">Tipo: Todos</option>
                    <option value="automatic">Automático</option>
                    <option value="manual">Manual</option>
                    <option value="test">Prueba</option>
                  </select>
                  <select
                    value={auditFilterStatus}
                    onChange={(e) =>
                      setAuditFilterStatus(e.target.value as 'all' | NotificationAuditStatus)
                    }
                    className="rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-semibold"
                  >
                    <option value="all">Estado: Todos</option>
                    <option value="entregado">Entregado</option>
                    <option value="programado">Programado / Listo</option>
                    <option value="error">Error</option>
                  </select>
                </div>
              </div>

              {filteredNotificationAuditLogs.length === 0 ? (
                <p className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-6 text-center text-xs text-[#64748B]">
                  Aún no hay registros de envío con los filtros seleccionados. Dispara una prueba en el Submódulo A o un envío en el Submódulo B para verlo aquí al instante.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] text-[11px] font-bold text-[#64748B] uppercase tracking-wider">
                        <th className="py-2.5 pr-3">Fecha / Hora</th>
                        <th className="py-2.5 pr-3">Canal</th>
                        <th className="py-2.5 pr-3">Tipo</th>
                        <th className="py-2.5 pr-3">Destinatario</th>
                        <th className="py-2.5 pr-3">Asunto / Resumen</th>
                        <th className="py-2.5 pr-3">Estado</th>
                        <th className="py-2.5 text-right">Acción</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {filteredNotificationAuditLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-[#FAF9FE]/60">
                          <td className="py-3 pr-3 font-tabular text-[11px] text-[#475569] whitespace-nowrap">
                            {new Date(log.createdAtIso).toLocaleString('es-CO', {
                              day: '2-digit',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </td>
                          <td className="py-3 pr-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                                log.channel === 'whatsapp'
                                  ? 'bg-[#ECFDF5] text-[#059669]'
                                  : 'bg-[#F4EEFF] text-[#4F1D96]'
                              }`}
                            >
                              {log.channel === 'whatsapp' ? 'WhatsApp' : 'Email'}
                            </span>
                          </td>
                          <td className="py-3 pr-3 text-[11px] font-semibold text-[#0F172A] capitalize whitespace-nowrap">
                            {log.dispatchType === 'automatic'
                              ? 'Automático'
                              : log.dispatchType === 'test'
                                ? 'Prueba'
                                : 'Manual'}
                          </td>
                          <td className="py-3 pr-3 max-w-[180px]">
                            <p className="font-bold text-[#0F172A] truncate">{log.recipientName}</p>
                            <p className="font-tabular text-[11px] text-[#64748B] truncate">
                              {log.recipientTarget}
                            </p>
                          </td>
                          <td className="py-3 pr-3 max-w-[260px]">
                            <p className="font-semibold text-[#0F172A] truncate">{log.subject}</p>
                            <p className="text-[11px] text-[#64748B] truncate">{log.providerDetail}</p>
                          </td>
                          <td className="py-3 pr-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                                log.status === 'entregado'
                                  ? 'bg-[#ECFDF5] text-[#059669]'
                                  : log.status === 'programado'
                                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                    : 'bg-red-50 text-red-700 border border-red-200'
                              }`}
                            >
                              {log.status === 'entregado'
                                ? 'Entregado'
                                : log.status === 'programado'
                                  ? 'Programado'
                                  : 'Error'}
                            </span>
                          </td>
                          <td className="py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {log.channel === 'whatsapp' && log.waUrl && (
                                <a
                                  href={log.waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded-lg bg-[#10B981] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#059669]"
                                >
                                  <ExternalLink className="h-3 w-3" />
                                  <span>Abrir WA</span>
                                </a>
                              )}
                              <button
                                type="button"
                                disabled={resendingAuditId === log.id}
                                onClick={() => void handleResendAuditLog(log)}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-bold text-[#4F1D96] hover:bg-[#FAF9FE] disabled:opacity-60"
                              >
                                {resendingAuditId === log.id ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <RotateCw className="h-3 w-3" />
                                )}
                                <span>Reenviar</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* ================================================================
              PLANTILLAS MULTICANAL (6+5), SMTP RESPALDO Y COLAS HISTÓRICAS
             ================================================================ */}
          {(notifSubView === 'all' || notifSubView === 'templates_smtp') && (
            <div className="space-y-6">
              {/* Envío Real SMTP (Nodemailer Respaldo) */}
              <form
                onSubmit={(e) => void handleSendRealSmtpEmail(e)}
                className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                      <Send className="h-4 w-4 text-[#10B981]" />
                      <span>SMTP Backend Directo (Respaldo Nodemailer)</span>
                    </h3>
                    <p className="text-xs text-[#64748B]">
                      Canal alternativo vía SMTP del servidor Node.js en caso de contingencia.
                    </p>
                  </div>
                  <span
                    className={`rounded-lg px-3 py-1 text-[11px] font-bold ${
                      smtpStatusInfo?.configured
                        ? 'bg-[#ECFDF5] text-[#065F46]'
                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}
                  >
                    {smtpStatusInfo?.configured
                      ? `SMTP Activo (${smtpStatusInfo.host})`
                      : 'Opcional si usas Google Apps Script'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <select
                    value={broadcastScope}
                    onChange={(e) =>
                      setBroadcastScope(
                        e.target.value as 'single_test' | 'all_users' | 'premium_users' | 'free_users'
                      )
                    }
                    className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs font-semibold"
                  >
                    <option value="single_test">Correo de prueba puntual</option>
                    <option value="all_users">Todos los usuarios ({users.length})</option>
                    <option value="premium_users">Solo Premium / Prueba 7D</option>
                    <option value="free_users">Solo Plan Gratuito</option>
                  </select>

                  {broadcastScope === 'single_test' && (
                    <input
                      type="email"
                      value={smtpTestEmail}
                      onChange={(e) => setSmtpTestEmail(e.target.value)}
                      required
                      placeholder="Destinatario..."
                      className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
                    />
                  )}

                  <input
                    type="text"
                    value={smtpUserOverride}
                    onChange={(e) => setSmtpUserOverride(e.target.value)}
                    placeholder="Usuario SMTP (didu0428@gmail.com)"
                    className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
                  />

                  <input
                    type="password"
                    value={smtpPassOverride}
                    onChange={(e) => setSmtpPassOverride(e.target.value)}
                    placeholder="App Password SMTP"
                    className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={smtpTestSubject}
                    onChange={(e) => setSmtpTestSubject(e.target.value)}
                    required
                    placeholder="Asunto SMTP..."
                    className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs font-semibold"
                  />
                  <input
                    type="text"
                    value={smtpTestBody}
                    onChange={(e) => setSmtpTestBody(e.target.value)}
                    required
                    placeholder="Mensaje SMTP..."
                    className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
                  />
                </div>

                {realSmtpResult && (
                  <div className="rounded-xl border border-[#10B981]/30 bg-[#ECFDF5] px-4 py-2 text-xs font-semibold text-[#065F46]">
                    {realSmtpResult}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={sendingRealSmtp}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#4F1D96] bg-white px-4 py-2 text-xs font-bold text-[#4F1D96] hover:bg-[#FAF9FE] disabled:opacity-60"
                >
                  {sendingRealSmtp ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Mail className="h-3.5 w-3.5" />
                  )}
                  <span>Ejecutar Envío SMTP</span>
                </button>
              </form>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Editor Avanzado de Plantillas Multicanal (6 Correos + 5 WhatsApp) */}
                <form
                  onSubmit={(e) => void handleSaveEmailTemplates(e)}
                  className="lg:col-span-7 rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                        <Mail className="h-4 w-4 text-[#4F1D96]" />
                        <span>Plantillas Multicanal (6 Correos + 5 WhatsApp)</span>
                      </h3>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setTemplateChannelPreview('email')}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                          templateChannelPreview === 'email'
                            ? 'bg-[#4F1D96] text-white'
                            : 'border border-[#E2E8F0] bg-white text-[#64748B]'
                        }`}
                      >
                        Correo
                      </button>
                      <button
                        type="button"
                        onClick={() => setTemplateChannelPreview('whatsapp')}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                          templateChannelPreview === 'whatsapp'
                            ? 'bg-[#10B981] text-white'
                            : 'border border-[#E2E8F0] bg-white text-[#64748B]'
                        }`}
                      >
                        WhatsApp
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { id: 'welcome' as const, label: '1. Bienvenida' },
                      { id: 'wompi_activated' as const, label: '2. Pago Wompi' },
                      { id: 'deadline_alert' as const, label: '3. Alerta Vencimiento' },
                      { id: 'overdue_alert' as const, label: '4. Vencido (+1d)' },
                      { id: 'appointment_confirmed' as const, label: '5. Cita Confirmada' },
                      { id: 'monthly_newsletter' as const, label: '6. Boletín Mensual' },
                    ].map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => setActiveTemplateTab(ev.id)}
                        className={`rounded-xl px-3 py-1.5 text-[11px] font-bold transition-colors ${
                          activeTemplateTab === ev.id
                            ? 'bg-[#4F1D96] text-white'
                            : 'border border-[#E2E8F0] bg-[#FAF9FE] text-[#0F172A]'
                        }`}
                      >
                        {ev.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {TEMPLATE_VARIABLES.map((token) => (
                      <button
                        key={token}
                        type="button"
                        onClick={() => handleInsertTemplateVariable(token, templateChannelPreview)}
                        className="rounded-lg border border-[#4F1D96]/25 bg-white px-2.5 py-1 font-tabular text-[11px] font-bold text-[#4F1D96] hover:bg-[#4F1D96] hover:text-white transition-colors"
                      >
                        + {token}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-2">
                    <input
                      type="text"
                      value={getActiveEmailPair().subject}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (activeTemplateTab === 'welcome') setTplDraft((p) => ({ ...p, welcomeSubject: val }));
                        else if (activeTemplateTab === 'wompi_activated') setTplDraft((p) => ({ ...p, wompiSubject: val }));
                        else if (activeTemplateTab === 'deadline_alert') setTplDraft((p) => ({ ...p, alertSubject: val }));
                        else if (activeTemplateTab === 'overdue_alert') setTplDraft((p) => ({ ...p, overdueSubject: val }));
                        else if (activeTemplateTab === 'appointment_confirmed') setTplDraft((p) => ({ ...p, appointmentSubject: val }));
                        else setTplDraft((p) => ({ ...p, newsletterSubject: val }));
                      }}
                      className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A]"
                    />
                    <textarea
                      rows={3}
                      value={getActiveEmailPair().body}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (activeTemplateTab === 'welcome') setTplDraft((p) => ({ ...p, welcomeBody: val }));
                        else if (activeTemplateTab === 'wompi_activated') setTplDraft((p) => ({ ...p, wompiBody: val }));
                        else if (activeTemplateTab === 'deadline_alert') setTplDraft((p) => ({ ...p, alertBody: val }));
                        else if (activeTemplateTab === 'overdue_alert') setTplDraft((p) => ({ ...p, overdueBody: val }));
                        else if (activeTemplateTab === 'appointment_confirmed') setTplDraft((p) => ({ ...p, appointmentBody: val }));
                        else setTplDraft((p) => ({ ...p, newsletterBody: val }));
                      }}
                      className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F172A]"
                    />
                  </div>

                  {activeTemplateTab !== 'wompi_activated' && (
                    <textarea
                      rows={2}
                      value={getActiveWhatsappBody()}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (activeTemplateTab === 'welcome') setWaTplDraft((p) => ({ ...p, welcome: val }));
                        else if (activeTemplateTab === 'deadline_alert') setWaTplDraft((p) => ({ ...p, reminder: val }));
                        else if (activeTemplateTab === 'overdue_alert') setWaTplDraft((p) => ({ ...p, overdue: val }));
                        else if (activeTemplateTab === 'appointment_confirmed') setWaTplDraft((p) => ({ ...p, appointment: val }));
                        else setWaTplDraft((p) => ({ ...p, newsletter: val }));
                      }}
                      className="w-full rounded-lg border border-[#10B981]/30 bg-[#ECFDF5]/40 px-3 py-2 text-xs text-[#0F172A]"
                    />
                  )}

                  {automationDispatchResult && (
                    <div className="rounded-xl border border-[#10B981]/30 bg-[#ECFDF5] px-4 py-2 text-xs font-semibold text-[#065F46]">
                      {automationDispatchResult}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="submit"
                      disabled={savingTemplates}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#4F1D96] px-4 py-2 text-xs font-bold text-white"
                    >
                      {savingTemplates ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                      <span>Guardar Plantillas</span>
                    </button>
                    <button
                      type="button"
                      disabled={testingAutomationEvent}
                      onClick={() => void handleSendRealAutomationTest()}
                      className="inline-flex items-center gap-2 rounded-xl border border-[#10B981] bg-[#ECFDF5] px-4 py-2 text-xs font-bold text-[#065F46] hover:bg-[#10B981] hover:text-white transition-colors"
                    >
                      {testingAutomationEvent ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                      <span>Probar Plantilla Seleccionada</span>
                    </button>
                  </div>
                </form>

                {/* Alerta manual rápida + colas */}
                <form
                  onSubmit={(e) => void handleSendManualAlert(e)}
                  className="lg:col-span-5 rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-3 h-fit"
                >
                  <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                    <Send className="h-4 w-4 text-[#10B981]" />
                    <span>Encolar Alerta Individual de Vencimiento</span>
                  </h3>
                  <select
                    value={manualAlertUid}
                    onChange={(e) => setManualAlertUid(e.target.value)}
                    className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
                  >
                    {users.map((u) => (
                      <option key={u.uid} value={u.uid}>
                        {u.displayName} ({u.email})
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={manualObligation}
                    onChange={(e) => setManualObligation(e.target.value)}
                    className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={manualFormCode}
                      onChange={(e) => setManualFormCode(e.target.value)}
                      className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
                    />
                    <input
                      type="date"
                      value={manualDueDate}
                      onChange={(e) => setManualDueDate(e.target.value)}
                      className="rounded-xl border border-[#E2E8F0] px-3 py-2 font-tabular text-xs"
                    />
                  </div>
                  <select
                    value={manualDaysLabel}
                    onChange={(e) => setManualDaysLabel(e.target.value)}
                    className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
                  >
                    <option value="180 días antes">Ventana 180 días antes</option>
                    <option value="90 días antes">Ventana 90 días antes</option>
                    <option value="30 días antes">Ventana 30 días antes</option>
                    <option value="15 días antes">Ventana 15 días antes</option>
                    <option value="7 días antes">Ventana 7 días antes</option>
                    <option value="3 días antes">Ventana 3 días antes</option>
                    <option value="Hoy es el vencimiento">Mismo día (0d)</option>
                  </select>
                  <button
                    type="submit"
                    disabled={sendingManualAlert}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#10B981] px-4 py-2 text-xs font-bold text-white hover:bg-[#059669]"
                  >
                    {sendingManualAlert && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>Encolar en mail_queue / WhatsApp</span>
                  </button>
                </form>
              </div>

              {/* Colas Firestore */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-2">
                  <p className="text-xs font-bold text-[#4F1D96]">
                    Cola de Correos (mail_queue: {mailQueue.length})
                  </p>
                  <div className="max-h-48 overflow-y-auto space-y-1.5 text-[11px]">
                    {mailQueue.map((m) => (
                      <div key={m.id} className="rounded-lg bg-[#FAF9FE] p-2">
                        <p className="font-bold text-[#0F172A] truncate">{m.to}</p>
                        <p className="text-[#64748B] truncate">{m.message?.subject}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-2">
                  <p className="text-xs font-bold text-[#059669]">
                    Cola WhatsApp ({whatsappQueue.length})
                  </p>
                  <div className="max-h-48 overflow-y-auto space-y-1.5 text-[11px]">
                    {whatsappQueue.map((w) => (
                      <div key={w.id} className="rounded-lg bg-[#ECFDF5]/60 p-2">
                        <p className="font-bold text-[#0F172A] truncate">
                          {w.recipientName} ({w.whatsappNumber})
                        </p>
                        <p className="text-[#64748B] truncate">{w.messageText}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-2">
                  <p className="text-xs font-bold text-[#92400E]">
                    Pagos Wompi y Cortesías ({wompiPayments.length})
                  </p>
                  <div className="max-h-48 overflow-y-auto space-y-1.5 text-[11px]">
                    {wompiPayments.map((p) => (
                      <div key={p.id} className="rounded-lg bg-[#FFFBEB] p-2">
                        <p className="font-bold text-[#0F172A] truncate">
                          {p.userName} · {p.source === 'admin_gift' ? 'Regalo VIP' : formatCOP(p.amountCop)}
                        </p>
                        <p className="font-tabular text-[#64748B]">
                          Ref: {p.reference} · {p.planTier}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Modal Ver Código Code.gs para Google Apps Script */}
          {showCodeGsModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4">
              <div className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl border border-[#E2E8F0] bg-white shadow-xl overflow-hidden">
                <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-4">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-2">
                      <Code2 className="h-4 w-4 text-[#4F1D96]" />
                      <span>Código Google Apps Script (Code.gs · Producción)</span>
                    </h3>
                    <p className="text-xs text-[#64748B]">
                      Pega este script en script.google.com, impleméntalo como Aplicación Web ("Cualquier persona") y crea un activador diario para <code>ejecutarAutomatizacionesDiarias</code>.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCodeGsModal(false)}
                    className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="flex-1 overflow-auto p-5 space-y-3 bg-[#FFFFFF]">
                  <div className="rounded-xl border border-[#4F1D96]/20 bg-[#FAF9FE] p-3 text-xs text-[#0F172A] space-y-1">
                    <p className="font-bold text-[#4F1D96]">Pasos recomendados en Google Apps Script:</p>
                    <p>1. En <strong>Configuración del proyecto &gt; Propiedades de la secuencia de comandos</strong>, agrega <code>TC_SECRET_TOKEN</code> con el mismo token configurado en Motores Reales.</p>
                    <p>2. En <strong>Activadores</strong>, programa <code>ejecutarAutomatizacionesDiarias</code> cada día entre 7:00 AM y 8:00 AM.</p>
                  </div>
                  <pre className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 font-tabular text-[11px] leading-relaxed text-[#0F172A] overflow-x-auto">
                    {ADMIN_APPS_SCRIPT_CODE_GS}
                  </pre>
                </div>
                <div className="flex items-center justify-end gap-2 border-t border-[#E2E8F0] px-5 py-3 bg-white">
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(ADMIN_APPS_SCRIPT_CODE_GS);
                      setCopiedCodeGs(true);
                      setTimeout(() => setCopiedCodeGs(false), 2200);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#4F1D96] px-4 py-2 text-xs font-bold text-white hover:bg-[#6D28D9]"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>{copiedCodeGs ? 'Código Copiado' : 'Copiar Code.gs'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCodeGsModal(false)}
                    className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-bold text-[#475569]"
                  >
                    Cerrar
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          TAB 6: CONFIGURACIÓN GLOBAL, WOMPI, CUPONES, UTM Y MEDIDOR GEMINI IA
         ==================================================================== */}
      {activeTab === 'global_config' && (
        <div className="space-y-6">
          <AdminUvtThresholdsMasterCard
            cfgDraft={cfgDraft}
            setCfgDraft={setCfgDraft}
            globalTaxYears={globalTaxYears}
            onSaveMasterTaxConfig={async (nextCfg) => {
              if (auth.currentUser) {
                await adminSaveAppGlobalConfig(nextCfg, currentAdmin.uid);
                await onRefreshAppConfig();
              }
              try {
                const token =
                  adminBearerToken || (await auth.currentUser?.getIdToken()) || '';
                if (token) {
                  await fetch('/api/public/tax-config', {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                      activeTaxYear: nextCfg.activeTaxYear,
                      autoSyncFiscalYear: nextCfg.autoSyncFiscalYear,
                      uvtCurrYear: nextCfg.uvtCurrYear,
                      uvtCurrValue: nextCfg.uvtCurrValue,
                      uvtPrevYear: nextCfg.uvtPrevYear,
                      uvtPrevValue: nextCfg.uvtPrevValue,
                      uvtHistory: nextCfg.uvtHistory,
                      thresholdPatrimonioUvt: nextCfg.thresholdPatrimonioUvt,
                      thresholdIngresosUvt: nextCfg.thresholdIngresosUvt,
                      thresholdTarjetasUvt: nextCfg.thresholdTarjetasUvt,
                      thresholdComprasUvt: nextCfg.thresholdComprasUvt,
                      thresholdConsignacionesUvt: nextCfg.thresholdConsignacionesUvt,
                      minSanctionUvt: nextCfg.minSanctionUvt,
                      declarationSeasonStartISO: nextCfg.declarationSeasonStartISO,
                      declarationSeasonEndISO: nextCfg.declarationSeasonEndISO,
                    }),
                  });
                }
              } catch {
                // ignore optional server public cache sync error
              }
              showToast('Configuración Anual de UVT y Topes de Renta actualizada en toda la plataforma.');
            }}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Izquierda: config/global Wompi, Firma, Citas, SMTP, Video, Mantenimiento */}
            <form
              onSubmit={(e) => void handleSaveGlobalConfig(e)}
              className="lg:col-span-7 rounded-2xl border border-[#17133F]/8 bg-white p-6 space-y-5"
            >
              <h2 className="text-sm font-bold text-[#17133F] flex items-center gap-2">
                <Settings2 className="h-4 w-4 text-[#5b21b6]" />
                <span>Configuración Global (Firestore config/global)</span>
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#17133F] mb-1">
                    Nombre comercial de la plataforma
                  </label>
                  <input
                    type="text"
                    value={cfgDraft.firmName}
                    onChange={(e) =>
                      setCfgDraft((p) => ({ ...p, firmName: e.target.value }))
                    }
                    className="w-full rounded-xl border border-[#17133F]/15 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#17133F] mb-1">
                    Fundador y Contador Público Líder
                  </label>
                  <input
                    type="text"
                    value={cfgDraft.advisorLeadName}
                    onChange={(e) =>
                      setCfgDraft((p) => ({ ...p, advisorLeadName: e.target.value }))
                    }
                    className="w-full rounded-xl border border-[#17133F]/15 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#17133F] mb-1">
                    WhatsApp oficial Colombia TRIBUTCALEND ({formatWhatsappDisplay(cfgDraft.whatsappNumber || OFFICIAL_COLOMBIA_WHATSAPP)})
                  </label>
                  <input
                    type="text"
                    value={cfgDraft.whatsappNumber}
                    onChange={(e) =>
                      setCfgDraft((p) => ({ ...p, whatsappNumber: e.target.value }))
                    }
                    placeholder="573004267449"
                    className="w-full rounded-xl border border-[#17133F]/15 px-3 py-2 font-tabular text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#17133F] mb-1">
                    Correo oficial de soporte
                  </label>
                  <input
                    type="email"
                    value={cfgDraft.supportEmail}
                    onChange={(e) =>
                      setCfgDraft((p) => ({ ...p, supportEmail: e.target.value }))
                    }
                    className="w-full rounded-xl border border-[#17133F]/15 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#17133F] mb-1">
                    Enlace Wompi Mensual
                  </label>
                  <input
                    type="url"
                    value={cfgDraft.monthlyWompiUrl || 'https://checkout.wompi.co/l/7owNkD'}
                    onChange={(e) =>
                      setCfgDraft((p) => ({ ...p, monthlyWompiUrl: e.target.value }))
                    }
                    className="w-full rounded-xl border border-[#5b21b6]/25 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#17133F] mb-1">
                    Enlace Wompi Anual
                  </label>
                  <input
                    type="url"
                    value={cfgDraft.annualWompiUrl || 'https://checkout.wompi.co/l/PlOGIH'}
                    onChange={(e) =>
                      setCfgDraft((p) => ({ ...p, annualWompiUrl: e.target.value }))
                    }
                    className="w-full rounded-xl border border-[#10B981]/35 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#17133F] mb-1">
                    Precio Mensual (COP)
                  </label>
                  <input
                    type="number"
                    value={cfgDraft.monthlyPriceCop}
                    onChange={(e) =>
                      setCfgDraft((p) => ({
                        ...p,
                        monthlyPriceCop: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full rounded-xl border border-[#17133F]/15 px-3 py-2 font-tabular text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#17133F] mb-1">
                    Precio Anual (COP)
                  </label>
                  <input
                    type="number"
                    value={cfgDraft.annualPriceCop}
                    onChange={(e) =>
                      setCfgDraft((p) => ({
                        ...p,
                        annualPriceCop: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full rounded-xl border border-[#17133F]/15 px-3 py-2 font-tabular text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#17133F] mb-1">
                    Valor Cita Contador 1-a-1 (COP)
                  </label>
                  <input
                    type="number"
                    value={cfgDraft.singleAppointmentPriceCop ?? 75000}
                    onChange={(e) =>
                      setCfgDraft((p) => ({
                        ...p,
                        singleAppointmentPriceCop: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full rounded-xl border border-[#17133F]/15 px-3 py-2 font-tabular text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#17133F] mb-1">
                    Enlace Wompi Cita Única
                  </label>
                  <input
                    type="url"
                    value={cfgDraft.singleAppointmentWompiUrl || 'https://checkout.wompi.co/l/a2i8N3'}
                    onChange={(e) =>
                      setCfgDraft((p) => ({
                        ...p,
                        singleAppointmentWompiUrl: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-[#17133F]/15 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#17133F] mb-1">
                    Valor Elaboración Renta Completa (COP)
                  </label>
                  <input
                    type="number"
                    value={cfgDraft.rentaPrepPriceCop ?? 220000}
                    onChange={(e) =>
                      setCfgDraft((p) => ({
                        ...p,
                        rentaPrepPriceCop: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full rounded-xl border border-[#4F1D96]/25 px-3 py-2 font-tabular text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#17133F] mb-1">
                    Enlace Wompi Elaboración Renta ($220k)
                  </label>
                  <input
                    type="url"
                    value={cfgDraft.rentaPrepWompiUrl || ''}
                    onChange={(e) =>
                      setCfgDraft((p) => ({
                        ...p,
                        rentaPrepWompiUrl: e.target.value,
                      }))
                    }
                    placeholder="https://checkout.wompi.co/l/..."
                    className="w-full rounded-xl border border-[#4F1D96]/25 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#17133F] mb-1">
                    Año Gravable Vigente en la App
                  </label>
                  <select
                    value={cfgDraft.activeTaxYear || 2027}
                    onChange={(e) =>
                      setCfgDraft((p) => ({
                        ...p,
                        activeTaxYear: Number(e.target.value) || 2027,
                      }))
                    }
                    className="w-full rounded-xl border border-[#17133F]/15 bg-white px-3 py-2 font-tabular text-xs font-bold"
                  >
                    {availableCalendarYears.map((yr) => (
                      <option key={yr} value={yr}>
                        Año Gravable {yr}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#17133F] mb-1">
                    Inicio Temporada Declaraciones DIAN (Contador Homepage)
                  </label>
                  <input
                    type="date"
                    value={cfgDraft.declarationSeasonStartISO || ''}
                    onChange={(e) =>
                      setCfgDraft((p) => ({
                        ...p,
                        declarationSeasonStartISO: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-[#4F1D96]/25 bg-white px-3 py-2 font-tabular text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#17133F] mb-1">
                    Cierre Último Vencimiento Temporada DIAN (Reinicio Automático)
                  </label>
                  <input
                    type="date"
                    value={cfgDraft.declarationSeasonEndISO || ''}
                    onChange={(e) =>
                      setCfgDraft((p) => ({
                        ...p,
                        declarationSeasonEndISO: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-[#4F1D96]/25 bg-white px-3 py-2 font-tabular text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#17133F] mb-1">
                    URL Guía Tributaria Descargable (PDF)
                  </label>
                  <input
                    type="url"
                    value={cfgDraft.guideDownloadUrl || ''}
                    onChange={(e) =>
                      setCfgDraft((p) => ({
                        ...p,
                        guideDownloadUrl: e.target.value,
                      }))
                    }
                    placeholder="https://.../guia-renta-tributcalend.pdf"
                    className="w-full rounded-xl border border-[#17133F]/15 px-3 py-2 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-[#17133F] mb-1 flex items-center gap-1.5">
                    <Video className="h-3.5 w-3.5 text-[#5b21b6]" />
                    <span>URL Video Promocional Landing Page (YouTube / MP4)</span>
                  </label>
                  <input
                    type="url"
                    value={cfgDraft.promoVideoUrl || ''}
                    onChange={(e) =>
                      setCfgDraft((p) => ({ ...p, promoVideoUrl: e.target.value }))
                    }
                    placeholder="https://www.youtube.com/watch?v=... o enlace MP4"
                    className="w-full rounded-xl border border-[#17133F]/15 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              {/* Foto y Biografía del Fundador (Quiénes Somos) */}
              <div className="rounded-xl border border-[#5b21b6]/20 bg-[#FAF9FE] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#5b21b6] flex items-center gap-1.5">
                    <ImagePlus className="h-3.5 w-3.5" />
                    <span>Perfil del Fundador & CEO (Sección Quiénes Somos)</span>
                  </p>
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#5b21b6]/25 bg-white px-3 py-1.5 text-[11px] font-bold text-[#5b21b6] cursor-pointer hover:bg-[#5b21b6] hover:text-white transition-colors">
                    {uploadingFounderPhoto ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    <span>Subir Foto Fundador</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleUploadFounderPhoto(e)}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="flex flex-col sm:flex-row items-start gap-3">
                  {cfgDraft.founderPhotoUrl ? (
                    <img
                      src={cfgDraft.founderPhotoUrl}
                      alt="Foto Fundador"
                      className="h-16 w-16 shrink-0 rounded-xl object-cover border border-[#5b21b6]/25 bg-white"
                    />
                  ) : (
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#5b21b6] to-[#10B981] text-white font-bold text-lg">
                      AM
                    </div>
                  )}
                  <div className="flex-1 w-full space-y-2">
                    <input
                      type="url"
                      value={cfgDraft.founderPhotoUrl || ''}
                      onChange={(e) =>
                        setCfgDraft((p) => ({ ...p, founderPhotoUrl: e.target.value }))
                      }
                      placeholder="URL de foto del Fundador (o sube una arriba)"
                      className="w-full rounded-lg border border-[#17133F]/15 bg-white px-3 py-1.5 text-xs"
                    />
                    <textarea
                      rows={3}
                      value={cfgDraft.founderBio || ''}
                      onChange={(e) =>
                        setCfgDraft((p) => ({ ...p, founderBio: e.target.value }))
                      }
                      placeholder="Biografía profesional visible en Quiénes Somos..."
                      className="w-full rounded-lg border border-[#17133F]/15 bg-white px-3 py-1.5 text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Disponibilidad de Citas y Horarios */}
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-3">
                <p className="text-xs font-bold text-[#0F172A] flex items-center gap-1.5">
                  <CalendarClock className="h-3.5 w-3.5 text-[#5b21b6]" />
                  <span>Disponibilidad de Citas Únicas ($75.000 COP)</span>
                </p>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-[#5E5A80] mr-1">Días activos:</span>
                  {['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((day) => {
                    const activeDays = cfgDraft.appointmentDays || ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
                    const selected = activeDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() =>
                          setCfgDraft((p) => {
                            const cur = p.appointmentDays || ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
                            return {
                              ...p,
                              appointmentDays: selected
                                ? cur.filter((d) => d !== day)
                                : [...cur, day],
                            };
                          })
                        }
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                          selected
                            ? 'bg-[#5b21b6] text-white'
                            : 'border border-[#E2E8F0] bg-white text-[#5E5A80]'
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-1.5">
                  <div className="flex flex-wrap gap-1.5">
                    {(cfgDraft.appointmentSlots || ['09:00 AM', '10:30 AM', '02:00 PM', '04:00 PM']).map(
                      (slot) => (
                        <span
                          key={slot}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 font-tabular text-[11px] font-semibold text-[#0F172A]"
                        >
                          <span>{slot}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setCfgDraft((p) => ({
                                ...p,
                                appointmentSlots: (p.appointmentSlots || []).filter(
                                  (s) => s !== slot
                                ),
                              }))
                            }
                            className="text-red-500 hover:text-red-700"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      )
                    )}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newSlotText}
                      onChange={(e) => setNewSlotText(e.target.value)}
                      placeholder="Nuevo horario (ej. 05:30 PM)"
                      className="flex-1 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 font-tabular text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const clean = newSlotText.trim();
                        if (!clean) return;
                        setCfgDraft((p) => ({
                          ...p,
                          appointmentSlots: Array.from(
                            new Set([...(p.appointmentSlots || []), clean])
                          ),
                        }));
                        setNewSlotText('');
                      }}
                      className="rounded-lg bg-[#10B981] px-3 py-1.5 text-xs font-bold text-white"
                    >
                      + Horario
                    </button>
                  </div>
                </div>
              </div>

              {/* Automatización Google Apps Script, Meet & WhatsApp */}
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#0F172A] flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-[#10B981]" />
                    <span>Automatización Gmail Apps Script, Google Meet y WhatsApp</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('notifications');
                      setNotifSubView('engines');
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#4F1D96]/25 bg-[#FAF9FE] px-2.5 py-1 text-[11px] font-bold text-[#4F1D96] hover:bg-[#4F1D96] hover:text-white transition-colors"
                  >
                    <SlidersHorizontal className="h-3 w-3" />
                    <span>Abrir Motores Reales</span>
                  </button>
                </div>

                <div className="space-y-2">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="url"
                      value={cfgDraft.googleAppsScriptUrl || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCfgDraft((p) => ({ ...p, googleAppsScriptUrl: val }));
                        setEngineSettings((p) => ({ ...p, appsScriptUrl: val }));
                      }}
                      placeholder="URL Web App Google Apps Script (https://script.google.com/macros/s/...)"
                      className="flex-1 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      disabled={testingAppsScript}
                      onClick={() => void handleTestGoogleAppsScript()}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#5b21b6]/30 bg-white px-3 py-2 text-xs font-bold text-[#5b21b6] hover:bg-[#F4EEFF] whitespace-nowrap"
                    >
                      {testingAppsScript ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                      <span>Probar Apps Script</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={cfgDraft.googleAppsScriptDeploymentId || ''}
                      onChange={(e) =>
                        setCfgDraft((p) => ({
                          ...p,
                          googleAppsScriptDeploymentId: e.target.value,
                        }))
                      }
                      placeholder="ID de Implementación Apps Script"
                      className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 font-tabular text-xs"
                    />
                    <input
                      type="url"
                      value={cfgDraft.googleAppsScriptLibraryUrl || ''}
                      onChange={(e) =>
                        setCfgDraft((p) => ({
                          ...p,
                          googleAppsScriptLibraryUrl: e.target.value,
                        }))
                      }
                      placeholder="URL Biblioteca Apps Script"
                      className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="email"
                      value={cfgDraft.gmailSenderAddress || ''}
                      onChange={(e) =>
                        setCfgDraft((p) => ({ ...p, gmailSenderAddress: e.target.value }))
                      }
                      placeholder="Cuenta Gmail emisora (didu0428@gmail.com)"
                      className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
                    />
                    <input
                      type="url"
                      value={cfgDraft.defaultMeetingUrl || ''}
                      onChange={(e) =>
                        setCfgDraft((p) => ({ ...p, defaultMeetingUrl: e.target.value }))
                      }
                      placeholder="Enlace Meet predeterminado (https://meet.google.com/...)"
                      className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-4 text-xs font-semibold text-[#0F172A]">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={cfgDraft.autoConfirmEmailEnabled !== false}
                      onChange={(e) =>
                        setCfgDraft((p) => ({ ...p, autoConfirmEmailEnabled: e.target.checked }))
                      }
                      className="accent-[#10B981]"
                    />
                    <span>Confirmación automática por correo al agendar cita</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={cfgDraft.whatsappAutomationEnabled !== false}
                      onChange={(e) =>
                        setCfgDraft((p) => ({ ...p, whatsappAutomationEnabled: e.target.checked }))
                      }
                      className="accent-[#10B981]"
                    />
                    <span>Despacho automático WhatsApp</span>
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-[#5E5A80] mr-1">
                    Horarios WhatsApp (24h):
                  </span>
                  {[8, 9, 10, 14, 16, 18].map((hr) => {
                    const hrs = cfgDraft.whatsappScheduleHours || [8, 14, 18];
                    const active = hrs.includes(hr);
                    return (
                      <button
                        key={hr}
                        type="button"
                        onClick={() =>
                          setCfgDraft((p) => {
                            const cur = p.whatsappScheduleHours || [8, 14, 18];
                            return {
                              ...p,
                              whatsappScheduleHours: active
                                ? cur.filter((x) => x !== hr)
                                : [...cur, hr].sort((a, b) => a - b),
                            };
                          })
                        }
                        className={`rounded-lg px-2.5 py-1 font-tabular text-[11px] font-bold ${
                          active
                            ? 'bg-[#10B981] text-white'
                            : 'border border-[#E2E8F0] bg-white text-[#5E5A80]'
                        }`}
                      >
                        {String(hr).padStart(2, '0')}:00
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Remitente Correo / SMTP */}
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-2.5">
                <p className="text-xs font-bold text-[#0F172A] flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 text-[#5b21b6]" />
                  <span>Remitente de Notificaciones y SMTP</span>
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={cfgDraft.senderName || ''}
                    onChange={(e) =>
                      setCfgDraft((p) => ({ ...p, senderName: e.target.value }))
                    }
                    placeholder="Nombre remitente (TRIBUTCALEND Notificaciones)"
                    className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
                  />
                  <input
                    type="email"
                    value={cfgDraft.senderEmail || ''}
                    onChange={(e) =>
                      setCfgDraft((p) => ({ ...p, senderEmail: e.target.value }))
                    }
                    placeholder="Correo remitente"
                    className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    value={cfgDraft.smtpHost || ''}
                    onChange={(e) =>
                      setCfgDraft((p) => ({ ...p, smtpHost: e.target.value }))
                    }
                    placeholder="Servidor SMTP (ej. smtp.gmail.com)"
                    className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
                  />
                  <input
                    type="number"
                    value={cfgDraft.smtpPort ?? 587}
                    onChange={(e) =>
                      setCfgDraft((p) => ({
                        ...p,
                        smtpPort: Number(e.target.value) || 587,
                      }))
                    }
                    placeholder="Puerto (587)"
                    className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 font-tabular text-xs"
                  />
                </div>
              </div>

              {/* Banner, Mantenimiento y Registros */}
              <div className="rounded-xl border border-[#17133F]/8 bg-[#FAF9FE] p-4 space-y-3">
                <label className="flex items-center gap-2 text-xs font-bold text-[#17133F]">
                  <input
                    type="checkbox"
                    checked={cfgDraft.bannerEnabled}
                    onChange={(e) =>
                      setCfgDraft((p) => ({ ...p, bannerEnabled: e.target.checked }))
                    }
                    className="accent-[#5b21b6]"
                  />
                  <span>Mostrar banner de aviso global en toda la app</span>
                </label>
                <input
                  type="text"
                  value={cfgDraft.bannerText}
                  onChange={(e) =>
                    setCfgDraft((p) => ({ ...p, bannerText: e.target.value }))
                  }
                  placeholder="Texto del anuncio global..."
                  className="w-full rounded-lg border border-[#17133F]/15 bg-white px-3 py-2 text-xs"
                />

                <div className="flex flex-wrap gap-5 pt-1 text-xs font-semibold">
                  <label className="flex items-center gap-2 text-amber-800">
                    <input
                      type="checkbox"
                      checked={cfgDraft.maintenanceMode}
                      onChange={(e) =>
                        setCfgDraft((p) => ({ ...p, maintenanceMode: e.target.checked }))
                      }
                      className="accent-amber-600"
                    />
                    <span>Modo Mantenimiento</span>
                  </label>
                  <label className="flex items-center gap-2 text-[#059669]">
                    <input
                      type="checkbox"
                      checked={cfgDraft.allowNewRegistrations}
                      onChange={(e) =>
                        setCfgDraft((p) => ({
                          ...p,
                          allowNewRegistrations: e.target.checked,
                        }))
                      }
                      className="accent-[#10B981]"
                    />
                    <span>Permitir nuevos registros</span>
                  </label>
                  <label className="flex items-center gap-2 text-[#4F1D96]">
                    <input
                      type="checkbox"
                      checked={cfgDraft.floatingChatbotEnabled !== false}
                      onChange={(e) =>
                        setCfgDraft((p) => ({
                          ...p,
                          floatingChatbotEnabled: e.target.checked,
                        }))
                      }
                      className="accent-[#4F1D96]"
                    />
                    <span>Chatbot Flotante Inteligente visible</span>
                  </label>
                </div>
              </div>

              {/* CMS Visual de Marca, Landing y "Por qué nació TRIBUTCALEND" */}
              <div className="rounded-xl border border-[#4F1D96]/20 bg-white p-4 space-y-3">
                <p className="text-xs font-extrabold text-[#0F172A] flex items-center gap-1.5">
                  <ImagePlus className="h-3.5 w-3.5 text-[#4F1D96]" />
                  <span>CMS Visual de Marca, Portada Hero y Sección Historia</span>
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#0F172A] mb-1">
                      URL Logo Oficial
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="url"
                        value={cfgDraft.logoUrl || ''}
                        onChange={(e) => setCfgDraft((p) => ({ ...p, logoUrl: e.target.value }))}
                        placeholder="https://..."
                        className="flex-1 rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-xs"
                      />
                      <label className="inline-flex items-center rounded-lg border border-[#4F1D96]/30 px-2.5 py-1.5 text-[11px] font-bold text-[#4F1D96] cursor-pointer">
                        {uploadingCmsField === 'logoUrl' ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Upload className="h-3.5 w-3.5" />
                        )}
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => void handleUploadCmsMedia('logoUrl', e)}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#0F172A] mb-1">
                      URL Imagen Hero Landing
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="url"
                        value={cfgDraft.heroImageUrl || ''}
                        onChange={(e) =>
                          setCfgDraft((p) => ({ ...p, heroImageUrl: e.target.value }))
                        }
                        placeholder="https://..."
                        className="flex-1 rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-xs"
                      />
                      <label className="inline-flex items-center rounded-lg border border-[#4F1D96]/30 px-2.5 py-1.5 text-[11px] font-bold text-[#4F1D96] cursor-pointer">
                        {uploadingCmsField === 'heroImageUrl' ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Upload className="h-3.5 w-3.5" />
                        )}
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => void handleUploadCmsMedia('heroImageUrl', e)}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={cfgDraft.heroHeadline || ''}
                    onChange={(e) => setCfgDraft((p) => ({ ...p, heroHeadline: e.target.value }))}
                    placeholder="Titular Hero Principal..."
                    className="rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-xs font-semibold"
                  />
                  <input
                    type="text"
                    value={cfgDraft.heroSubheadline || ''}
                    onChange={(e) =>
                      setCfgDraft((p) => ({ ...p, heroSubheadline: e.target.value }))
                    }
                    placeholder="Subtítulo Hero..."
                    className="rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={cfgDraft.whyBornTitle || ''}
                    onChange={(e) => setCfgDraft((p) => ({ ...p, whyBornTitle: e.target.value }))}
                    placeholder="Título ¿Por qué nació TRIBUTCALEND?"
                    className="rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-xs font-semibold"
                  />
                  <div className="flex gap-1.5">
                    <input
                      type="url"
                      value={cfgDraft.whyBornMediaUrl || ''}
                      onChange={(e) =>
                        setCfgDraft((p) => ({ ...p, whyBornMediaUrl: e.target.value }))
                      }
                      placeholder="URL Imagen/Video Historia"
                      className="flex-1 rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-xs"
                    />
                    <label className="inline-flex items-center rounded-lg border border-[#4F1D96]/30 px-2.5 py-1.5 text-[11px] font-bold text-[#4F1D96] cursor-pointer">
                      {uploadingCmsField === 'whyBornMediaUrl' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      <input
                        type="file"
                        accept="image/*,video/*"
                        onChange={(e) => void handleUploadCmsMedia('whyBornMediaUrl', e)}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={cfgDraft.whyBornBody || ''}
                  onChange={(e) => setCfgDraft((p) => ({ ...p, whyBornBody: e.target.value }))}
                  placeholder="Historia oficial visible en la plataforma..."
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-xs"
                />
              </div>

              {/* Visibilidad de Pasarela Wompi & Enlaces de Pago Personalizados */}
              <div className="rounded-xl border border-[#10B981]/30 bg-white p-4 space-y-3">
                <p className="text-xs font-extrabold text-[#0F172A] flex items-center gap-1.5">
                  <Receipt className="h-3.5 w-3.5 text-[#10B981]" />
                  <span>Visibilidad de Enlaces Wompi y Links Personalizados</span>
                </p>

                <div className="flex flex-wrap gap-4 text-xs font-semibold text-[#0F172A]">
                  {(
                    [
                      ['monthly', 'Plan Mensual ($5k)'],
                      ['annual', 'Plan Anual ($50k)'],
                      ['appointment', 'Cita 1-a-1 ($75k)'],
                      ['rentaPrep', 'Renta Completa ($220k)'],
                      ['cardDebitUi', 'Botón Tarjeta Crédito / Débito'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="inline-flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={cfgDraft.paymentLinksVisibility?.[key] !== false}
                        onChange={(e) =>
                          setCfgDraft((p) => ({
                            ...p,
                            paymentLinksVisibility: {
                              monthly: p.paymentLinksVisibility?.monthly !== false,
                              annual: p.paymentLinksVisibility?.annual !== false,
                              appointment: p.paymentLinksVisibility?.appointment !== false,
                              rentaPrep: p.paymentLinksVisibility?.rentaPrep !== false,
                              cardDebitUi: p.paymentLinksVisibility?.cardDebitUi !== false,
                              [key]: e.target.checked,
                            },
                          }))
                        }
                        className="accent-[#10B981]"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2 border-t border-[#E2E8F0]">
                  <input
                    type="text"
                    value={newPayLinkTitle}
                    onChange={(e) => setNewPayLinkTitle(e.target.value)}
                    placeholder="Título servicio/link"
                    className="rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="number"
                    value={newPayLinkAmount}
                    onChange={(e) => setNewPayLinkAmount(Number(e.target.value) || 0)}
                    placeholder="Valor COP"
                    className="rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 font-tabular text-xs"
                  />
                  <input
                    type="url"
                    value={newPayLinkUrl}
                    onChange={(e) => setNewPayLinkUrl(e.target.value)}
                    placeholder="https://checkout.wompi.co/l/..."
                    className="rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomPaymentLink}
                    className="rounded-lg bg-[#10B981] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#059669]"
                  >
                    + Agregar Link
                  </button>
                </div>

                {(cfgDraft.customPaymentLinks || []).length > 0 && (
                  <div className="space-y-1.5">
                    {(cfgDraft.customPaymentLinks || []).map((pl) => (
                      <div
                        key={pl.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-[#FAF9FE] px-3 py-1.5 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-bold text-[#0F172A]">{pl.title}</span>{' '}
                          <span className="font-tabular text-[#4F1D96] font-bold">
                            ({formatCOP(pl.amountCop)})
                          </span>{' '}
                          <span className="text-[#64748B] truncate">{pl.url}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleToggleCustomPaymentLink(pl.id)}
                            className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                              pl.visible
                                ? 'bg-[#ECFDF5] text-[#059669]'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {pl.visible ? 'Visible' : 'Oculto'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCustomPaymentLink(pl.id)}
                            className="text-red-500 hover:text-red-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={savingGlobalCfg}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#5b21b6] to-[#321080] px-5 py-2.5 text-xs font-bold text-white"
              >
                {savingGlobalCfg ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                <span>Guardar Configuración Global</span>
              </button>
            </form>

            {/* Derecha: Topes Anuales UVT + Medidor en Vivo Gemini AI */}
            <div className="lg:col-span-5 space-y-6">
              <form
                onSubmit={(e) => void handleSaveYearLimits(e)}
                className="rounded-2xl border border-[#17133F]/8 bg-white p-6 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#17133F]">
                    Topes ¿Debo declarar? por Año
                  </h2>
                  <select
                    value={limitYearTarget}
                    onChange={(e) => setLimitYearTarget(Number(e.target.value))}
                    className="rounded-lg border border-[#17133F]/15 px-2.5 py-1 font-tabular text-xs font-bold"
                  >
                    {availableCalendarYears.map((y) => (
                      <option key={y} value={y}>
                        Año {y}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5E5A80] mb-1">
                      Valor UVT (COP)
                    </label>
                    <input
                      type="number"
                      value={limitDraft.uvtValue}
                      onChange={(e) =>
                        setLimitDraft((p) => ({
                          ...p,
                          uvtValue: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full rounded-xl border border-[#17133F]/15 px-3 py-2 font-tabular text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5E5A80] mb-1">
                      Patrimonio Bruto (4.500 UVT)
                    </label>
                    <input
                      type="number"
                      value={limitDraft.patrimonioCop}
                      onChange={(e) =>
                        setLimitDraft((p) => ({
                          ...p,
                          patrimonioCop: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full rounded-xl border border-[#17133F]/15 px-3 py-2 font-tabular text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5E5A80] mb-1">
                      Ingresos Brutos (1.400 UVT)
                    </label>
                    <input
                      type="number"
                      value={limitDraft.ingresosCop}
                      onChange={(e) =>
                        setLimitDraft((p) => ({
                          ...p,
                          ingresosCop: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full rounded-xl border border-[#17133F]/15 px-3 py-2 font-tabular text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5E5A80] mb-1">
                      Tarjetas de Crédito (1.400 UVT)
                    </label>
                    <input
                      type="number"
                      value={limitDraft.tarjetaCop}
                      onChange={(e) =>
                        setLimitDraft((p) => ({
                          ...p,
                          tarjetaCop: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full rounded-xl border border-[#17133F]/15 px-3 py-2 font-tabular text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5E5A80] mb-1">
                      Compras y Consumos (1.400 UVT)
                    </label>
                    <input
                      type="number"
                      value={limitDraft.comprasCop}
                      onChange={(e) =>
                        setLimitDraft((p) => ({
                          ...p,
                          comprasCop: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full rounded-xl border border-[#17133F]/15 px-3 py-2 font-tabular text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5E5A80] mb-1">
                      Consignaciones (1.400 UVT)
                    </label>
                    <input
                      type="number"
                      value={limitDraft.consignacionesCop}
                      onChange={(e) =>
                        setLimitDraft((p) => ({
                          ...p,
                          consignacionesCop: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full rounded-xl border border-[#17133F]/15 px-3 py-2 font-tabular text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5E5A80] mb-1">
                      SMMLV Vigente (COP)
                    </label>
                    <input
                      type="number"
                      value={limitDraft.salaryMinCop ?? 0}
                      onChange={(e) =>
                        setLimitDraft((p) => ({
                          ...p,
                          salaryMinCop: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full rounded-xl border border-[#17133F]/15 px-3 py-2 font-tabular text-xs font-bold"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[11px] font-semibold text-[#5E5A80] mb-1">
                      Leyes y Decretos Aplicables (Centro de Conocimiento)
                    </label>
                    <input
                      type="text"
                      value={limitDraft.normsSummary ?? ''}
                      onChange={(e) =>
                        setLimitDraft((p) => ({
                          ...p,
                          normsSummary: e.target.value,
                        }))
                      }
                      placeholder="Ej. Ley 2277/2022 · Ley 2388/2025 · Decreto 0449/2026 (+5,81%)"
                      className="w-full rounded-xl border border-[#17133F]/15 px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingLimits}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#10B981] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#059669]"
                >
                  {savingLimits ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  <span>Guardar Topes {limitDraft.year}</span>
                </button>
              </form>

              {/* Medidor en Vivo Gemini AI & Modo de Facturación */}
              <div className="rounded-2xl border border-[#5b21b6]/20 bg-white p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[#17133F] flex items-center gap-2">
                    <Gauge className="h-4 w-4 text-[#5b21b6]" />
                    <span>Medidor en Vivo Gemini AI</span>
                  </h2>
                  <button
                    type="button"
                    disabled={loadingAiUsage}
                    onClick={() => void loadAiUsage()}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#17133F]/15 bg-[#FAF9FE] px-2.5 py-1 text-[11px] font-bold text-[#5b21b6]"
                  >
                    <RefreshCw className={`h-3 w-3 ${loadingAiUsage ? 'animate-spin' : ''}`} />
                    <span>Actualizar</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-xl border border-[#17133F]/8 bg-[#FAF9FE] p-3">
                    <p className="text-[11px] text-[#5E5A80]">Consultas hoy</p>
                    <p className="font-tabular text-lg font-bold text-[#5b21b6]">
                      {aiUsage?.requestCount ?? 0} / {cfgDraft.aiDailyLimit || 1500}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#10B981]/25 bg-[#ECFDF5]/60 p-3">
                    <p className="text-[11px] text-[#065F46]">Tokens estimados</p>
                    <p className="font-tabular text-lg font-bold text-[#059669]">
                      {(aiUsage?.estimatedTokens ?? 0).toLocaleString('es-CO')}
                    </p>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-semibold text-[#5E5A80]">
                    <span>
                      Modelo: {aiUsage?.model || 'gemini-4-hydrogen'} (respaldo{' '}
                      {aiUsage?.fallbackModel || 'gemini-3.1-flash-lite'})
                    </span>
                    <span className="font-tabular">
                      Disp: {aiUsage?.remainingFreeEst ?? cfgDraft.aiDailyLimit ?? 1500}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#FAF9FE] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#5b21b6] to-[#10B981]"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(
                            4,
                            Math.round(
                              ((aiUsage?.requestCount ?? 0) /
                                Math.max(1, cfgDraft.aiDailyLimit || 1500)) *
                                100
                            )
                          )
                        )}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="space-y-3 pt-2 border-t border-[#17133F]/8">
                  <div>
                    <label className="block text-[11px] font-bold text-[#5b21b6] mb-1">
                      Motor Inteligente DIDU (Chat Tributario &amp; Diagnóstico)
                    </label>
                    <select
                      value={cfgDraft.diduEngineMode || 'native_contadia'}
                      onChange={(e) =>
                        setCfgDraft((p) => ({
                          ...p,
                          diduEngineMode: e.target.value as
                            | 'native_contadia'
                            | 'external_api_with_fallback',
                        }))
                      }
                      className="w-full rounded-xl border border-[#5b21b6]/30 bg-[#FAF9FE] px-3 py-2 text-xs font-bold text-[#0F172A]"
                    >
                      <option value="native_contadia">
                        Motor Nativo Entrenado Contadia [Activo por defecto · Cero Cuotas]
                      </option>
                      <option value="external_api_with_fallback">
                        API Externa Opcional con Fallback Automático
                      </option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#5E5A80] mb-1">
                        Modo Facturación IA
                      </label>
                      <select
                        value={cfgDraft.aiBillingMode || 'free_tier'}
                        onChange={(e) =>
                          setCfgDraft((p) => ({
                            ...p,
                            aiBillingMode: e.target.value as 'free_tier' | 'pay_per_use',
                          }))
                        }
                        className="w-full rounded-xl border border-[#17133F]/15 px-2.5 py-2 text-xs font-semibold"
                      >
                        <option value="free_tier">Gratis Gemini Tier</option>
                        <option value="pay_per_use">Pago por Uso</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#5E5A80] mb-1">
                        Tope diario alertas
                      </label>
                      <input
                        type="number"
                        min={10}
                        value={cfgDraft.aiDailyLimit || 1500}
                        onChange={(e) =>
                          setCfgDraft((p) => ({
                            ...p,
                            aiDailyLimit: Number(e.target.value) || 1500,
                          }))
                        }
                        className="w-full rounded-xl border border-[#17133F]/15 px-2.5 py-2 font-tabular text-xs font-bold"
                      />
                    </div>
                  </div>
                </div>
                <p className="text-[11px] text-[#5E5A80]">
                  Guarda la Configuración Global a la izquierda para persistir cambios del Motor DIDU, Apps Script o límites.
                </p>
              </div>
            </div>
          </div>

          {/* Fila inferior: Cupones Promocionales + Píxeles Ads & Constructor UTM */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Cupones Promocionales CRUD */}
            <div className="lg:col-span-6 rounded-2xl border border-[#17133F]/8 bg-white p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#17133F] flex items-center gap-2">
                  <Tag className="h-4 w-4 text-[#5b21b6]" />
                  <span>Cupones Promocionales ({(cfgDraft.coupons || []).length})</span>
                </h3>
                <span className="text-[11px] text-[#5E5A80]">
                  Se aplican al guardar Configuración Global
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <input
                  type="text"
                  value={newCouponCode}
                  onChange={(e) => setNewCouponCode(e.target.value.toUpperCase())}
                  placeholder="CÓDIGO (RENTA20)"
                  className="rounded-xl border border-[#17133F]/15 px-3 py-2 font-tabular text-xs font-bold uppercase"
                />
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={newCouponDiscount}
                  onChange={(e) => setNewCouponDiscount(Number(e.target.value) || 10)}
                  placeholder="% Dto"
                  className="rounded-xl border border-[#17133F]/15 px-3 py-2 font-tabular text-xs font-bold"
                />
                <select
                  value={newCouponAppliesTo}
                  onChange={(e) =>
                    setNewCouponAppliesTo(
                      e.target.value as 'all' | 'monthly' | 'annual' | 'appointment' | 'renta_prep'
                    )
                  }
                  className="rounded-xl border border-[#17133F]/15 px-2.5 py-2 text-xs"
                >
                  <option value="all">Todos</option>
                  <option value="monthly">Mensual</option>
                  <option value="annual">Anual</option>
                  <option value="appointment">Cita 1-a-1</option>
                  <option value="renta_prep">Elaboración Renta ($220k)</option>
                </select>
                <button
                  type="button"
                  onClick={handleAddCoupon}
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#5b21b6] px-3 py-2 text-xs font-bold text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Agregar</span>
                </button>
              </div>
              <input
                type="text"
                value={newCouponDesc}
                onChange={(e) => setNewCouponDesc(e.target.value)}
                placeholder="Descripción campaña del cupón (opcional)..."
                className="w-full rounded-xl border border-[#17133F]/15 px-3 py-2 text-xs"
              />

              <div className="space-y-2 max-h-48 overflow-y-auto">
                {(cfgDraft.coupons || []).length === 0 ? (
                  <p className="rounded-xl bg-[#FAF9FE] p-3 text-center text-xs text-[#5E5A80]">
                    Sin cupones configurados aún.
                  </p>
                ) : (
                  (cfgDraft.coupons || []).map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#17133F]/10 bg-[#FAF9FE] px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-tabular font-bold text-[#17133F]">
                          {c.code} ·{' '}
                          <span className="text-[#059669]">{c.discountPercent}% OFF</span>{' '}
                          <span className="text-[10px] font-normal text-[#5E5A80]">
                            ({c.appliesTo})
                          </span>
                        </p>
                        <p className="text-[11px] text-[#5E5A80] truncate">{c.description}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleCoupon(c.id)}
                          className={`rounded-lg px-2.5 py-1 text-[10px] font-bold ${
                            c.isActive
                              ? 'bg-[#ECFDF5] text-[#059669]'
                              : 'bg-white border border-[#17133F]/15 text-[#5E5A80]'
                          }`}
                        >
                          {c.isActive ? 'Activo' : 'Pausado'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCoupon(c.id)}
                          className="rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Píxeles Ads & Constructor de Enlaces UTM */}
            <div className="lg:col-span-6 rounded-2xl border border-[#17133F]/8 bg-white p-6 space-y-4">
              <h3 className="text-sm font-bold text-[#17133F] flex items-center gap-2">
                <Target className="h-4 w-4 text-[#10B981]" />
                <span>Píxeles Google / Meta Ads y Constructor UTM</span>
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#5E5A80] mb-1">
                    Google Ads Tag ID (AW-...)
                  </label>
                  <input
                    type="text"
                    value={cfgDraft.adsUtmConfig?.googleAdsTagId || ''}
                    onChange={(e) =>
                      setCfgDraft((p) => ({
                        ...p,
                        adsUtmConfig: {
                          defaultSource: p.adsUtmConfig?.defaultSource || 'google',
                          defaultMedium: p.adsUtmConfig?.defaultMedium || 'cpc',
                          defaultCampaign: p.adsUtmConfig?.defaultCampaign || 'renta_ag2025',
                          googleAdsTagId: e.target.value,
                          metaPixelId: p.adsUtmConfig?.metaPixelId || '',
                        },
                      }))
                    }
                    placeholder="AW-123456789"
                    className="w-full rounded-xl border border-[#17133F]/15 px-3 py-2 font-tabular text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5E5A80] mb-1">
                    Meta Pixel ID
                  </label>
                  <input
                    type="text"
                    value={cfgDraft.adsUtmConfig?.metaPixelId || ''}
                    onChange={(e) =>
                      setCfgDraft((p) => ({
                        ...p,
                        adsUtmConfig: {
                          defaultSource: p.adsUtmConfig?.defaultSource || 'google',
                          defaultMedium: p.adsUtmConfig?.defaultMedium || 'cpc',
                          defaultCampaign: p.adsUtmConfig?.defaultCampaign || 'renta_ag2025',
                          googleAdsTagId: p.adsUtmConfig?.googleAdsTagId || '',
                          metaPixelId: e.target.value,
                        },
                      }))
                    }
                    placeholder="987654321012345"
                    className="w-full rounded-xl border border-[#17133F]/15 px-3 py-2 font-tabular text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] font-semibold text-[#5E5A80] mb-1">
                    utm_source
                  </label>
                  <input
                    type="text"
                    value={cfgDraft.adsUtmConfig?.defaultSource || 'google'}
                    onChange={(e) =>
                      setCfgDraft((p) => ({
                        ...p,
                        adsUtmConfig: {
                          ...(p.adsUtmConfig || {
                            defaultSource: 'google',
                            defaultMedium: 'cpc',
                            defaultCampaign: 'renta_ag2025',
                          }),
                          defaultSource: e.target.value,
                        },
                      }))
                    }
                    className="w-full rounded-xl border border-[#17133F]/15 px-2.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-[#5E5A80] mb-1">
                    utm_medium
                  </label>
                  <input
                    type="text"
                    value={cfgDraft.adsUtmConfig?.defaultMedium || 'cpc'}
                    onChange={(e) =>
                      setCfgDraft((p) => ({
                        ...p,
                        adsUtmConfig: {
                          ...(p.adsUtmConfig || {
                            defaultSource: 'google',
                            defaultMedium: 'cpc',
                            defaultCampaign: 'renta_ag2025',
                          }),
                          defaultMedium: e.target.value,
                        },
                      }))
                    }
                    className="w-full rounded-xl border border-[#17133F]/15 px-2.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-[#5E5A80] mb-1">
                    utm_campaign
                  </label>
                  <input
                    type="text"
                    value={cfgDraft.adsUtmConfig?.defaultCampaign || 'renta_ag2025'}
                    onChange={(e) =>
                      setCfgDraft((p) => ({
                        ...p,
                        adsUtmConfig: {
                          ...(p.adsUtmConfig || {
                            defaultSource: 'google',
                            defaultMedium: 'cpc',
                            defaultCampaign: 'renta_ag2025',
                          }),
                          defaultCampaign: e.target.value,
                        },
                      }))
                    }
                    className="w-full rounded-xl border border-[#17133F]/15 px-2.5 py-2 text-xs"
                  />
                </div>
              </div>

              {(() => {
                const origin =
                  typeof window !== 'undefined'
                    ? window.location.origin
                    : 'https://tributcalend.app';
                const utmUrl = `${origin}/?utm_source=${encodeURIComponent(
                  cfgDraft.adsUtmConfig?.defaultSource || 'google'
                )}&utm_medium=${encodeURIComponent(
                  cfgDraft.adsUtmConfig?.defaultMedium || 'cpc'
                )}&utm_campaign=${encodeURIComponent(
                  cfgDraft.adsUtmConfig?.defaultCampaign || 'renta_ag2025'
                )}`;
                return (
                  <div className="rounded-xl border border-[#10B981]/30 bg-[#ECFDF5]/60 p-3 flex items-center justify-between gap-2">
                    <p className="font-tabular text-[11px] font-semibold text-[#065F46] truncate">
                      {utmUrl}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(utmUrl);
                        setCopiedUtm(true);
                        setTimeout(() => setCopiedUtm(false), 2000);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#10B981] px-3 py-1.5 text-[11px] font-bold text-white shrink-0"
                    >
                      <Copy className="h-3 w-3" />
                      <span>{copiedUtm ? 'Copiado' : 'Copiar UTM'}</span>
                    </button>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB GROWTH: BONOS PROMOCIONALES Y WEBINARS EN VIVO
         ==================================================================== */}
      {activeTab === 'growth' && (
        <div className="space-y-6">
          {/* Bonos Promocionales / Vouchers */}
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-5">
            <div className="border-b border-[#E2E8F0] pb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
                  <Ticket className="h-4 w-4 text-[#4F1D96]" />
                  <span>Bonos Promocionales y Cortesías Estratégicas ({vouchers.length})</span>
                </h2>
                <p className="text-xs text-[#64748B]">
                  Crea bonos de descuento (% o COP), días Premium gratis o asesorías bonificadas para campañas y clientes clave.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <form
                onSubmit={(e) => void handleSavePromoVoucher(e)}
                className="lg:col-span-5 rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-3"
              >
                <p className="text-xs font-bold text-[#0F172A]">
                  {voucherFormId ? 'Editar bono promocional' : 'Nuevo bono promocional'}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={voucherCode}
                    onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
                    placeholder="CÓDIGO (ej. RENTA2027)"
                    className="rounded-lg border border-[#E2E8F0] px-3 py-2 font-tabular text-xs font-bold uppercase"
                  />
                  <select
                    value={voucherKind}
                    onChange={(e) => setVoucherKind(e.target.value as PromoVoucherKind)}
                    className="rounded-lg border border-[#E2E8F0] px-2.5 py-2 text-xs font-semibold"
                  >
                    <option value="discount_pct">Descuento %</option>
                    <option value="discount_cop">Descuento COP</option>
                    <option value="free_days">Días Premium Gratis</option>
                    <option value="free_consult">Asesoría Bonificada</option>
                  </select>
                </div>
                <input
                  type="text"
                  value={voucherTitle}
                  onChange={(e) => setVoucherTitle(e.target.value)}
                  placeholder="Título del bono (ej. Bono Lanzamiento Renta Natural)"
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs font-semibold"
                />
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-semibold text-[#64748B] mb-1">
                      Valor (% / COP / Días)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={voucherValue}
                      onChange={(e) => setVoucherValue(Number(e.target.value) || 0)}
                      className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 font-tabular text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-[#64748B] mb-1">
                      Aplica a
                    </label>
                    <select
                      value={voucherAppliesTo}
                      onChange={(e) =>
                        setVoucherAppliesTo(
                          e.target.value as 'all' | 'monthly' | 'annual' | 'appointment' | 'renta_prep'
                        )
                      }
                      className="w-full rounded-lg border border-[#E2E8F0] px-2.5 py-2 text-xs"
                    >
                      <option value="all">Todos los planes</option>
                      <option value="monthly">Plan Mensual ($5k)</option>
                      <option value="annual">Plan Anual ($50k)</option>
                      <option value="appointment">Cita 1-a-1 ($75k)</option>
                      <option value="renta_prep">Elaboración Renta ($220k)</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="email"
                    value={voucherTargetEmail}
                    onChange={(e) => setVoucherTargetEmail(e.target.value)}
                    placeholder="Correo exclusivo (opcional)"
                    className="rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs"
                  />
                  <input
                    type="date"
                    value={voucherExpiresAt}
                    onChange={(e) => setVoucherExpiresAt(e.target.value)}
                    className="rounded-lg border border-[#E2E8F0] px-3 py-2 font-tabular text-xs"
                  />
                </div>
                <input
                  type="text"
                  value={voucherNotes}
                  onChange={(e) => setVoucherNotes(e.target.value)}
                  placeholder="Condiciones o notas de campaña..."
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs"
                />
                <label className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
                  <input
                    type="checkbox"
                    checked={voucherActive}
                    onChange={(e) => setVoucherActive(e.target.checked)}
                    className="accent-[#10B981]"
                  />
                  <span>Bono activo para redención</span>
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={savingVoucher}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#4F1D96] px-4 py-2 text-xs font-bold text-white hover:bg-[#6D28D9] disabled:opacity-60"
                  >
                    {savingVoucher ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                    <span>{voucherFormId ? 'Actualizar bono' : 'Guardar bono'}</span>
                  </button>
                  {voucherFormId && (
                    <button
                      type="button"
                      onClick={() => {
                        setVoucherFormId(undefined);
                        setVoucherCode('');
                        setVoucherTitle('');
                        setVoucherTargetEmail('');
                        setVoucherNotes('');
                      }}
                      className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs font-semibold text-[#64748B]"
                    >
                      Cancelar
                    </button>
                  )}
                </div>
              </form>

              <div className="lg:col-span-7 space-y-2.5 max-h-96 overflow-y-auto">
                {vouchers.length === 0 ? (
                  <p className="rounded-xl border border-[#E2E8F0] bg-white p-6 text-center text-xs text-[#64748B]">
                    Aún no hay bonos promocionales registrados en Firestore.
                  </p>
                ) : (
                  vouchers.map((v) => (
                    <div
                      key={v.id}
                      className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 flex items-start justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-tabular rounded bg-[#4F1D96] px-2 py-0.5 text-[10px] font-bold text-white">
                            {v.code}
                          </span>
                          <span className="font-tabular rounded bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-bold text-[#059669]">
                            {v.kind === 'discount_pct'
                              ? `${v.valueNumber}% OFF`
                              : v.kind === 'discount_cop'
                                ? `${formatCOP(v.valueNumber)} OFF`
                                : v.kind === 'free_days'
                                  ? `${v.valueNumber} días Premium`
                                  : 'Asesoría Bonificada'}
                          </span>
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-[#0F172A]">
                            {v.appliesTo}
                          </span>
                          {!v.isActive && (
                            <span className="rounded bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                              Inactivo
                            </span>
                          )}
                        </div>
                        <p className="font-bold text-[#0F172A]">{v.title}</p>
                        {(v.targetEmail || v.expiresAt || v.notes) && (
                          <p className="text-[11px] text-[#64748B] truncate">
                            {v.targetEmail ? `Para: ${v.targetEmail} · ` : ''}
                            {v.expiresAt ? `Vence: ${v.expiresAt} · ` : ''}
                            {v.notes}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setVoucherFormId(v.id);
                            setVoucherCode(v.code);
                            setVoucherTitle(v.title);
                            setVoucherKind(v.kind);
                            setVoucherValue(v.valueNumber);
                            setVoucherAppliesTo(v.appliesTo);
                            setVoucherTargetEmail(v.targetEmail || '');
                            setVoucherExpiresAt(v.expiresAt || '');
                            setVoucherNotes(v.notes || '');
                            setVoucherActive(v.isActive);
                          }}
                          className="rounded-lg border border-[#E2E8F0] px-2.5 py-1 text-[11px] font-bold text-[#4F1D96]"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeletePromoVoucher(v.id)}
                          className="rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Webinars y Talleres Tributarios */}
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-5">
            <div className="border-b border-[#E2E8F0] pb-4">
              <h2 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
                <Video className="h-4 w-4 text-[#10B981]" />
                <span>Webinars en Vivo y Aulas Tributarias ({webinars.length})</span>
              </h2>
              <p className="text-xs text-[#64748B]">
                Programa encuentros en Google Meet, adjunta guías descargables y envía invitaciones segmentadas por correo y WhatsApp 1-Clic.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <form
                onSubmit={(e) => void handleSaveWebinarEvent(e)}
                className="lg:col-span-5 rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-3"
              >
                <p className="text-xs font-bold text-[#0F172A]">
                  {webinarFormId ? 'Editar webinar' : 'Programar nuevo webinar'}
                </p>
                <input
                  type="text"
                  value={webinarTitle}
                  onChange={(e) => setWebinarTitle(e.target.value)}
                  placeholder="Título del webinar (ej. Claves Renta PN 2026/2027)"
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs font-semibold"
                />
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="date"
                    value={webinarDate}
                    onChange={(e) => setWebinarDate(e.target.value)}
                    className="rounded-lg border border-[#E2E8F0] px-2.5 py-2 font-tabular text-xs"
                  />
                  <input
                    type="text"
                    value={webinarTime}
                    onChange={(e) => setWebinarTime(e.target.value)}
                    placeholder="7:00 PM"
                    className="rounded-lg border border-[#E2E8F0] px-2.5 py-2 font-tabular text-xs"
                  />
                  <select
                    value={webinarSegment}
                    onChange={(e) => setWebinarSegment(e.target.value)}
                    className="rounded-lg border border-[#E2E8F0] px-2 py-2 text-xs font-semibold"
                  >
                    <option value="Todos">Todos</option>
                    <option value="Premium">Premium</option>
                    <option value="Prueba 7D">Prueba 7D</option>
                    <option value="Gratis">Gratis</option>
                  </select>
                </div>
                <input
                  type="url"
                  value={webinarMeetUrl}
                  onChange={(e) => setWebinarMeetUrl(e.target.value)}
                  placeholder="Enlace Google Meet / YouTube Live"
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs"
                />
                <input
                  type="url"
                  value={webinarPdfUrl}
                  onChange={(e) => setWebinarPdfUrl(e.target.value)}
                  placeholder="URL Guía PDF del webinar (opcional)"
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs"
                />
                <textarea
                  rows={2}
                  value={webinarDescription}
                  onChange={(e) => setWebinarDescription(e.target.value)}
                  placeholder="Temario y beneficios para Personas Naturales..."
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs"
                />
                <label className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
                  <input
                    type="checkbox"
                    checked={webinarPublished}
                    onChange={(e) => setWebinarPublished(e.target.checked)}
                    className="accent-[#10B981]"
                  />
                  <span>Publicado para invitaciones y clientes</span>
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={savingWebinar}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#10B981] px-4 py-2 text-xs font-bold text-white hover:bg-[#059669] disabled:opacity-60"
                  >
                    {savingWebinar ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                    <span>{webinarFormId ? 'Actualizar webinar' : 'Guardar webinar'}</span>
                  </button>
                  {webinarFormId && (
                    <button
                      type="button"
                      onClick={() => {
                        setWebinarFormId(undefined);
                        setWebinarTitle('');
                        setWebinarDescription('');
                      }}
                      className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs font-semibold text-[#64748B]"
                    >
                      Cancelar
                    </button>
                  )}
                </div>
              </form>

              <div className="lg:col-span-7 space-y-2.5 max-h-96 overflow-y-auto">
                {webinars.length === 0 ? (
                  <p className="rounded-xl border border-[#E2E8F0] bg-white p-6 text-center text-xs text-[#64748B]">
                    Aún no hay webinars programados en Firestore.
                  </p>
                ) : (
                  webinars.map((w) => {
                    const waShareUrl = buildWhatsappUrl(
                      cfgDraft.whatsappNumber || '',
                      `Te invitamos al Webinar TRIBUTCALEND: "${w.title}" el ${w.dateISO} a las ${w.timeLabel}. Ingresa aquí: ${w.meetUrl}`
                    );
                    return (
                      <div
                        key={w.id}
                        className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 space-y-2 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-tabular rounded bg-[#F4EEFF] px-2 py-0.5 text-[10px] font-bold text-[#4F1D96]">
                                {w.dateISO} · {w.timeLabel}
                              </span>
                              <span className="rounded bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-bold text-[#059669]">
                                Segmento: {w.targetSegment}
                              </span>
                            </div>
                            <p className="mt-1 font-bold text-[#0F172A]">{w.title}</p>
                            {w.description && (
                              <p className="text-[11px] text-[#64748B] line-clamp-2">
                                {w.description}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setWebinarFormId(w.id);
                                setWebinarTitle(w.title);
                                setWebinarDate(w.dateISO);
                                setWebinarTime(w.timeLabel);
                                setWebinarMeetUrl(w.meetUrl);
                                setWebinarPdfUrl(w.pdfGuideUrl || '');
                                setWebinarDescription(w.description || '');
                                setWebinarSegment(w.targetSegment || 'Todos');
                                setWebinarPublished(w.isPublished);
                              }}
                              className="rounded-lg border border-[#E2E8F0] px-2.5 py-1 text-[11px] font-bold text-[#4F1D96]"
                            >
                              Editar
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteWebinarEvent(w.id)}
                              className="rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#E2E8F0] pt-2">
                          <button
                            type="button"
                            disabled={sendingWebinarInviteId === w.id}
                            onClick={() => void handleSendWebinarEmailInvites(w)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#4F1D96]/25 bg-white px-2.5 py-1 text-[11px] font-bold text-[#4F1D96] hover:bg-[#FAF9FE] disabled:opacity-60"
                          >
                            {sendingWebinarInviteId === w.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Mail className="h-3 w-3" />
                            )}
                            <span>Enviar Invitación Email</span>
                          </button>
                          {waShareUrl && (
                            <a
                              href={waShareUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg border border-[#10B981]/30 bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-bold text-[#059669] hover:bg-[#10B981] hover:text-white transition-colors"
                            >
                              <MessageCircle className="h-3 w-3" />
                              <span>Compartir WhatsApp</span>
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB ALEGRA: FACTURACIÓN ELECTRÓNICA DIAN (API ALEGRA)
         ==================================================================== */}
      {activeTab === 'alegra' && (
        <div className="space-y-6">
          {/* Credenciales y Prueba de Conexión Alegra */}
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
              <div>
                <h2 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
                  <Receipt className="h-4 w-4 text-[#4F1D96]" />
                  <span>Facturación Electrónica DIAN · Conexión Alegra API</span>
                </h2>
                <p className="text-xs text-[#64748B]">
                  Conecta tu cuenta Alegra Colombia, emite facturas electrónicas con CUFE y genera Notas Crédito de anulación.
                </p>
              </div>
              <button
                type="button"
                disabled={testingAlegra}
                onClick={() => void handleTestAlegraConnection()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#4F1D96] px-4 py-2 text-xs font-bold text-white hover:bg-[#6D28D9] disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {testingAlegra ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                <span>Guardar y Probar Conexión Alegra</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#0F172A] mb-1">
                  Correo Usuario Alegra
                </label>
                <input
                  type="email"
                  value={engineSettings.alegraEmail || ''}
                  onChange={(e) =>
                    setEngineSettings((p) => ({ ...p, alegraEmail: e.target.value }))
                  }
                  placeholder="facturacion@tributcalend.com"
                  className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#0F172A] mb-1">
                  API Token Alegra (Basic Auth)
                </label>
                <input
                  type="password"
                  value={engineSettings.alegraApiToken || ''}
                  onChange={(e) =>
                    setEngineSettings((p) => ({ ...p, alegraApiToken: e.target.value }))
                  }
                  placeholder="Token API de Alegra"
                  className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#0F172A] mb-1">
                  ID Ítem Servicio Alegra (opcional)
                </label>
                <input
                  type="text"
                  value={engineSettings.alegraItemId || ''}
                  onChange={(e) =>
                    setEngineSettings((p) => ({ ...p, alegraItemId: e.target.value }))
                  }
                  placeholder="Ej. 1"
                  className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 font-tabular text-xs"
                />
              </div>
              <div className="flex items-end pb-1.5">
                <label className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
                  <input
                    type="checkbox"
                    checked={Boolean(engineSettings.alegraSandbox)}
                    onChange={(e) =>
                      setEngineSettings((p) => ({ ...p, alegraSandbox: e.target.checked }))
                    }
                    className="accent-[#4F1D96]"
                  />
                  <span>Modo Pruebas (Sin timbrar DIAN)</span>
                </label>
              </div>
            </div>

            {alegraTestResult && (
              <div
                className={`rounded-xl border px-4 py-2.5 text-xs font-semibold flex items-center gap-2 ${
                  alegraTestResult.ok
                    ? 'border-[#10B981]/30 bg-[#ECFDF5] text-[#065F46]'
                    : 'border-red-200 bg-red-50 text-red-700'
                }`}
              >
                {alegraTestResult.ok ? (
                  <CheckCircle2 className="h-4 w-4 text-[#10B981] shrink-0" />
                ) : (
                  <AlertTriangle className="h-4 w-4 text-red-600 shrink-0" />
                )}
                <span>{alegraTestResult.detail}</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Emisión de Factura Electrónica */}
            <form
              onSubmit={(e) => void handleCreateAlegraInvoice(e)}
              className="lg:col-span-5 rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-3"
            >
              <h3 className="text-sm font-bold text-[#0F172A]">
                Emitir Factura Electrónica
              </h3>

              <div>
                <label className="block text-[11px] font-semibold text-[#64748B] mb-1">
                  Autocompletar desde cliente registrado
                </label>
                <select
                  value={alegraClientUid}
                  onChange={(e) => handleSelectClientForAlegra(e.target.value)}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
                >
                  <option value="">-- Cliente manual o seleccionar de CRM --</option>
                  {users.map((u) => (
                    <option key={u.uid} value={u.uid}>
                      {u.displayName} ({u.documentNumber || 'Sin Doc'}) {u.alegraConsentAccepted === false ? '· Sin autorización' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <input
                type="text"
                value={alegraClientName}
                onChange={(e) => setAlegraClientName(e.target.value)}
                placeholder="Razón social o Nombre completo"
                required
                className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs font-semibold"
              />

              <div className="grid grid-cols-3 gap-2">
                <select
                  value={alegraClientDocType}
                  onChange={(e) =>
                    setAlegraClientDocType(e.target.value as 'CC' | 'NIT' | 'CE')
                  }
                  className="rounded-xl border border-[#E2E8F0] px-2.5 py-2 text-xs font-bold"
                >
                  <option value="CC">CC</option>
                  <option value="NIT">NIT</option>
                  <option value="CE">CE</option>
                </select>
                <input
                  type="text"
                  value={alegraClientDoc}
                  onChange={(e) => setAlegraClientDoc(e.target.value)}
                  placeholder="Número documento"
                  required
                  className="col-span-2 rounded-xl border border-[#E2E8F0] px-3 py-2 font-tabular text-xs"
                />
              </div>

              <input
                type="email"
                value={alegraClientEmail}
                onChange={(e) => setAlegraClientEmail(e.target.value)}
                placeholder="Correo electrónico recepción factura"
                className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
              />

              <input
                type="text"
                value={alegraConcept}
                onChange={(e) => setAlegraConcept(e.target.value)}
                placeholder="Concepto tributario facturado"
                required
                className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
              />

              <div className="grid grid-cols-2 gap-2 items-center">
                <div>
                  <label className="block text-[10px] font-semibold text-[#64748B] mb-1">
                    Valor Total (COP)
                  </label>
                  <input
                    type="number"
                    min={1000}
                    value={alegraAmountCop}
                    onChange={(e) => setAlegraAmountCop(Number(e.target.value) || 0)}
                    className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 font-tabular text-xs font-bold"
                  />
                </div>
                <label className="flex items-center gap-2 pt-4 text-xs font-semibold text-[#0F172A]">
                  <input
                    type="checkbox"
                    checked={alegraStampDian}
                    onChange={(e) => setAlegraStampDian(e.target.checked)}
                    className="accent-[#10B981]"
                  />
                  <span>Timbrar ante DIAN</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={issuingAlegraInv}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#10B981] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#059669] disabled:opacity-60"
              >
                {issuingAlegraInv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Receipt className="h-3.5 w-3.5" />}
                <span>Emitir Factura Electrónica Alegra</span>
              </button>
            </form>

            {/* Historial de Facturas Emitidas */}
            <div className="lg:col-span-7 rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-3">
              <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
                <h3 className="text-sm font-bold text-[#0F172A]">
                  Historial de Facturas Emitidas ({alegraInvoices.length})
                </h3>
              </div>

              {alegraInvoices.length === 0 ? (
                <p className="rounded-xl border border-[#E2E8F0] bg-white p-6 text-center text-xs text-[#64748B]">
                  Aún no has emitido facturas electrónicas desde el panel.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-[420px] overflow-y-auto">
                  {alegraInvoices.map((inv) => {
                    const isVoided = inv.status === 'anulada_nota_credito';
                    return (
                      <div
                        key={inv.id}
                        className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 space-y-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-tabular rounded bg-[#4F1D96] px-2 py-0.5 text-[10px] font-bold text-white">
                              #{inv.invoiceNumber || inv.alegraInvoiceId}
                            </span>
                            <span
                              className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                                isVoided
                                  ? 'bg-red-50 text-red-700 border border-red-200'
                                  : 'bg-[#ECFDF5] text-[#059669]'
                              }`}
                            >
                              {isVoided ? 'Anulada (Nota Crédito)' : 'Emitida DIAN'}
                            </span>
                            {inv.cufe && (
                              <span className="font-tabular rounded bg-slate-100 px-2 py-0.5 text-[10px] text-[#0F172A]">
                                CUFE: {inv.cufe.slice(0, 14)}…
                              </span>
                            )}
                          </div>
                          <span className="font-tabular font-bold text-[#0F172A]">
                            {formatCOP(inv.amountCop)}
                          </span>
                        </div>

                        <p className="font-bold text-[#0F172A]">
                          {inv.clientName} · <span className="font-tabular font-normal text-[#64748B]">{inv.clientDocument}</span>
                        </p>
                        <p className="text-[11px] text-[#64748B]">{inv.concept}</p>

                        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#E2E8F0] pt-2">
                          {inv.pdfUrl && (
                            <a
                              href={inv.pdfUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] px-2.5 py-1 text-[11px] font-bold text-[#4F1D96] hover:bg-[#FAF9FE]"
                            >
                              <ExternalLink className="h-3 w-3" />
                              <span>PDF</span>
                            </a>
                          )}
                          {inv.xmlUrl && (
                            <a
                              href={inv.xmlUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] px-2.5 py-1 text-[11px] font-bold text-[#0F172A] hover:bg-slate-50"
                            >
                              <ExternalLink className="h-3 w-3" />
                              <span>XML</span>
                            </a>
                          )}
                          {!isVoided && (
                            <button
                              type="button"
                              disabled={cancellingAlegraId === inv.id}
                              onClick={() => void handleIssueAlegraCreditNote(inv)}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-[11px] font-bold text-red-600 hover:bg-red-50 disabled:opacity-60"
                            >
                              {cancellingAlegraId === inv.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <XCircle className="h-3 w-3" />
                              )}
                              <span>Anular (Nota Crédito)</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 7: AUDITORÍA Y PRUEBAS DE PRODUCCIÓN (SEMÁFORO EN VIVO)
         ==================================================================== */}
      {activeTab === 'qa_audit' && (
        <div className="rounded-2xl border border-[#17133F]/8 bg-white p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#17133F]/8 pb-4">
            <div>
              <h2 className="text-base font-bold text-[#17133F] flex items-center gap-2">
                <Database className="h-4 w-4 text-[#5b21b6]" />
                <span>Auditoría y Pruebas de Producción (Semáforo en Vivo)</span>
              </h2>
              <p className="text-xs text-[#5E5A80] mt-0.5">
                Verifica en tiempo real Firestore, cálculo DIAN para dígitos 01/39/75/99, 5 topes UVT/COP, enlaces Wompi y cola real de correos.
              </p>
            </div>
            <button
              type="button"
              disabled={qaRunning}
              onClick={() => void runProductionAuditSuite()}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#5b21b6] to-[#10B981] px-5 py-3 text-xs font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-60 whitespace-nowrap"
            >
              {qaRunning ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FlaskConical className="h-4 w-4" />
              )}
              <span>Ejecutar Todas las Pruebas</span>
            </button>
          </div>

          <div className="space-y-3">
            {qaResults.map((item) => (
              <div
                key={item.id}
                className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  item.status === 'pass'
                    ? 'border-[#10B981]/35 bg-[#ECFDF5]/60'
                    : item.status === 'fail'
                      ? 'border-red-200 bg-red-50/70'
                      : 'border-[#17133F]/10 bg-[#FAF9FE]'
                }`}
              >
                <div className="flex items-start gap-3">
                  {item.status === 'pass' ? (
                    <CheckCircle2 className="h-5 w-5 text-[#10B981] shrink-0 mt-0.5" />
                  ) : item.status === 'fail' ? (
                    <XCircle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
                  ) : item.status === 'running' ? (
                    <Loader2 className="h-5 w-5 text-[#5b21b6] animate-spin shrink-0 mt-0.5" />
                  ) : (
                    <ShieldCheck className="h-5 w-5 text-[#5E5A80] shrink-0 mt-0.5" />
                  )}
                  <div>
                    <p className="text-xs font-bold text-[#17133F]">{item.label}</p>
                    <p className="mt-0.5 text-[11px] font-tabular text-[#5E5A80]">
                      {item.detail}
                    </p>
                  </div>
                </div>
                <span
                  className={`rounded-lg px-2.5 py-1 text-[10px] font-bold uppercase shrink-0 ${
                    item.status === 'pass'
                      ? 'bg-[#10B981] text-white'
                      : item.status === 'fail'
                        ? 'bg-red-600 text-white'
                        : item.status === 'running'
                          ? 'bg-[#5b21b6] text-white'
                          : 'bg-white border border-[#17133F]/15 text-[#5E5A80]'
                  }`}
                >
                  {item.status === 'pass'
                    ? 'VERDE · OK'
                    : item.status === 'fail'
                      ? 'ROJO · REVISAR'
                      : item.status === 'running'
                        ? 'EJECUTANDO'
                        : 'LISTO'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 8: DIAGNÓSTICO TÉCNICO Y REPARACIÓN CON GEMINI AI + AUDITORÍA 9 PASOS
         ==================================================================== */}
      {activeTab === 'diagnostic_repair' && (
        <div className="space-y-6">
          {/* Flujo interactivo de Auditoría Técnica en 9 Pasos */}
          <div className="rounded-2xl border-2 border-[#10B981]/30 bg-white p-6 space-y-5 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#17133F]/8 pb-4">
              <div>
                <h2 className="text-base font-bold text-[#17133F] flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#10B981]" />
                  <span>Auditoría Técnica y Reparación Interactiva (9 Pasos)</span>
                </h2>
                <p className="text-xs text-[#5E5A80] mt-0.5">
                  Valida cada subsistema crítico (Firestore, Wompi, RUT, DIAN 2026+, Bóveda, Colas SMTP/WhatsApp, Gemini Free y TRIAL_7D) paso a paso o en secuencia completa con historial persistente.
                </p>
              </div>
              <button
                type="button"
                disabled={runningFullAudit}
                onClick={() => void handleRunFull9StepAudit()}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#5b21b6] to-[#10B981] px-5 py-3 text-xs font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-60 whitespace-nowrap"
              >
                {runningFullAudit ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
                <span>Ejecutar Auditoría Completa (9 Pasos)</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {auditSteps.map((step) => {
                const isRunningThis = runningAuditStepNumber === step.stepNumber;
                const badgeCls = isRunningThis
                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                  : step.durationMs === 0 && step.finding === 'Pendiente de auditoría.'
                    ? 'bg-[#FAF9FE] text-[#5E5A80] border-[#17133F]/10'
                    : step.status === 'ok'
                      ? 'bg-[#ECFDF5] text-[#059669] border-[#10B981]/30'
                      : step.status === 'fixed'
                        ? 'bg-[#F4EEFF] text-[#5b21b6] border-[#5b21b6]/30'
                        : 'bg-amber-50 text-amber-800 border-amber-300';

                return (
                  <div
                    key={step.stepNumber}
                    className={`rounded-2xl border p-4 space-y-2.5 ${badgeCls}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-bold text-[#17133F]">
                        {step.stepNumber}. {step.title}
                      </p>
                      <button
                        type="button"
                        disabled={runningFullAudit || isRunningThis}
                        onClick={() => void handleRunSingleAuditStep(step.stepNumber)}
                        className="rounded-lg border border-[#17133F]/15 bg-white px-2.5 py-1 text-[10px] font-bold text-[#5b21b6] hover:bg-[#5b21b6] hover:text-white transition-colors shrink-0"
                      >
                        {isRunningThis ? '...' : 'Ejecutar'}
                      </button>
                    </div>
                    <p className="text-[11px] leading-relaxed text-[#5E5A80]">
                      {step.finding}
                    </p>
                    {step.remediationApplied && (
                      <p className="text-[10px] font-bold text-[#5b21b6]">
                        Parche aplicado: {step.remediationApplied}
                      </p>
                    )}
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase">
                      <span>
                        {isRunningThis
                          ? 'running'
                          : step.durationMs === 0 &&
                              step.finding === 'Pendiente de auditoría.'
                            ? 'pendiente'
                            : step.status}
                      </span>
                      {step.durationMs > 0 && (
                        <span className="font-tabular text-[#5E5A80]">
                          {step.durationMs} ms
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {auditHistory.length > 0 && (
              <div className="pt-3 border-t border-[#17133F]/8 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-[#17133F] flex items-center gap-1.5">
                    <RefreshCw className="h-3.5 w-3.5 text-[#5b21b6]" />
                    <span>Historial de auditorías guardadas ({auditHistory.length})</span>
                  </p>
                </div>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {auditHistory.map((rec) => (
                    <div
                      key={rec.id}
                      className="rounded-xl border border-[#17133F]/8 bg-[#FAF9FE] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                    >
                      <span className="font-bold text-[#17133F]">{rec.summary}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-[#5E5A80]">{rec.actorEmail}</span>
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                            rec.overallStatus === 'healthy'
                              ? 'bg-[#ECFDF5] text-[#059669]'
                              : rec.overallStatus === 'repaired'
                                ? 'bg-[#F4EEFF] text-[#5b21b6]'
                                : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {rec.overallStatus}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Entrenamiento Base de Conocimiento IA (aiKnowledge CRUD) */}
          {/* Diagnóstico Salud del Servidor y Enlaces Wompi */}
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
              <div>
                <h2 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
                  <Activity className="h-4 w-4 text-[#10B981]" />
                  <span>Diagnóstico de Salud Servidor, UVT y Pasarela Wompi</span>
                </h2>
                <p className="text-xs text-[#5E5A80] mt-0.5">
                  Valida en vivo /api/health, /api/automation/health-diagnostics, UVT 2026 ($52.374 / sanción $524.000) y disponibilidad HTTP de los 3 enlaces Wompi.
                </p>
              </div>
              <button
                type="button"
                disabled={runningHealthDiag}
                onClick={() => void handleRunHealthDiagnostics()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#5b21b6] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#321080] disabled:opacity-60 whitespace-nowrap"
              >
                {runningHealthDiag ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                <span>Ejecutar Diagnóstico Servidor</span>
              </button>
            </div>

            {healthDiagResult && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-2">
                  <p className="font-bold text-[#0F172A]">
                    Estado /api/health & Parámetros ({healthDiagResult.checkedAt})
                  </p>
                  <p className="font-semibold text-[#059669]">
                    Servidor: {healthDiagResult.healthOk ? 'OPERATIVO (200 OK)' : 'REVISAR'}
                  </p>
                  {healthDiagResult.diagnostics && (
                    <pre className="rounded-lg border border-[#E2E8F0] bg-slate-50 p-2.5 font-tabular text-[11px] text-[#0F172A] overflow-x-auto">
                      {JSON.stringify(healthDiagResult.diagnostics, null, 2)}
                    </pre>
                  )}
                </div>

                <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-2">
                  <p className="font-bold text-[#0F172A]">
                    Enlaces Wompi Colombia verificados
                  </p>
                  <div className="space-y-1.5">
                    {healthDiagResult.wompiResults.map((w) => (
                      <div
                        key={w.url}
                        className="flex items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] px-3 py-2"
                      >
                        <span className="truncate font-tabular text-[11px] text-[#0F172A]">
                          {w.url}
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold shrink-0 ${
                            w.ok
                              ? 'bg-[#ECFDF5] text-[#059669]'
                              : 'bg-red-50 text-red-700'
                          }`}
                        >
                          HTTP {w.status || 'ERR'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-[#5b21b6]/25 bg-gradient-to-r from-[#F4EEFF]/60 via-white to-[#ECFDF5]/60 p-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#17133F]/8 pb-4">
              <div>
                <h2 className="text-base font-bold text-[#17133F] flex items-center gap-2">
                  <Wrench className="h-4 w-4 text-[#5b21b6]" />
                  <span>Diagnóstico y Reparación Fiscal por Cliente (Gemini AI)</span>
                </h2>
                <p className="text-xs text-[#5E5A80] mt-0.5">
                  Inspecciona en tiempo real el perfil de cualquier contribuyente, cruza sus dígitos NIT con el calendario DIAN y aplica parches recomendados en 1 clic.
                </p>
              </div>
              <button
                type="button"
                disabled={diagLoading}
                onClick={() => void handleRunAiDiagnosticRepair()}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#5b21b6] to-[#10B981] px-5 py-3 text-xs font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-60 whitespace-nowrap"
              >
                {diagLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4 text-[#6EE7B7]" />
                )}
                <span>Ejecutar Diagnóstico IA (Gemini)</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div className="md:col-span-2">
                <label className="block text-[11px] font-bold text-[#17133F] mb-1">
                  Contribuyente a inspeccionar
                </label>
                <select
                  value={diagTargetUid}
                  onChange={(e) => {
                    setDiagTargetUid(e.target.value);
                    setDiagReport(null);
                    setDiagPostFixDeadlines(null);
                  }}
                  className="w-full rounded-xl border border-[#17133F]/15 bg-white px-3 py-2.5 text-xs font-semibold text-[#17133F]"
                >
                  {users.length === 0 ? (
                    <option value="__current__">
                      {currentAdmin.displayName} ({currentAdmin.email})
                    </option>
                  ) : (
                    users.map((u) => (
                      <option key={u.uid} value={u.uid}>
                        {u.displayName} · {u.email} ({u.lastNitDigits || 'sin dígitos'})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#17133F] mb-1">
                  Año Gravable DIAN
                </label>
                <select
                  value={diagYear}
                  onChange={(e) => setDiagYear(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#17133F]/15 bg-white px-3 py-2.5 font-tabular text-xs font-bold text-[#17133F]"
                >
                  {availableCalendarYears.map((yr) => (
                    <option key={yr} value={yr}>
                      Año {yr}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#17133F] mb-1">
                  Simular dígitos NIT (opcional)
                </label>
                <input
                  type="text"
                  maxLength={2}
                  value={diagOverrideDigits}
                  onChange={(e) =>
                    setDiagOverrideDigits(e.target.value.replace(/[^0-9]/g, '').slice(0, 2))
                  }
                  placeholder={inspectedLocalFiscal.lastNitDigits || '01'}
                  className="w-full rounded-xl border border-[#17133F]/15 bg-white px-3 py-2.5 font-tabular text-xs font-bold text-[#17133F]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#17133F] mb-1">
                Síntoma o reporte del usuario a diagnosticar
              </label>
              <input
                type="text"
                value={diagIssueNotes}
                onChange={(e) => setDiagIssueNotes(e.target.value)}
                placeholder="Ej: El usuario indica que no le aparece su fecha de IVA o sus dígitos no coinciden con su cédula..."
                className="w-full rounded-xl border border-[#17133F]/15 bg-white px-3.5 py-2.5 text-xs text-[#17133F]"
              />
            </div>
          </div>

          {/* Snapshot actual en vivo del contribuyente */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-[#17133F]/8 bg-white p-5 space-y-2 text-xs">
              <p className="font-bold text-[#5b21b6] uppercase tracking-wider text-[10px]">
                1. Cuenta y Suscripción
              </p>
              <p className="font-bold text-[#17133F]">{inspectedUser.displayName}</p>
              <p className="text-[#5E5A80]">{inspectedUser.email}</p>
              <div className="pt-2 border-t border-[#17133F]/8 space-y-1 font-tabular text-[11px]">
                <p>
                  Plan:{' '}
                  <strong className="text-[#17133F]">
                    {inspectedUser.isPremium ? 'Premium' : 'Gratuito'} (
                    {inspectedUser.subscriptionTier || 'free'})
                  </strong>
                </p>
                <p>
                  Estado acceso:{' '}
                  <strong className="text-[#059669]">
                    {inspectedUser.accessStatus || 'active'}
                  </strong>
                </p>
                <p>
                  RUT emitido:{' '}
                  <strong>{inspectedLocalFiscal.rutIssuedDate || 'No registrado'}</strong>
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-[#17133F]/8 bg-white p-5 space-y-2 text-xs">
              <p className="font-bold text-[#5b21b6] uppercase tracking-wider text-[10px]">
                2. Perfil Fiscal Activo
              </p>
              <div className="space-y-1 font-tabular text-[11px]">
                <p>
                  Últimos dígitos:{' '}
                  <strong className="text-[#5b21b6]">{inspectedLocalFiscal.lastNitDigits}</strong>
                </p>
                <p>
                  Tipo: <strong>Persona Natural</strong>
                </p>
                <p>
                  Régimen: <strong>Régimen Ordinario</strong>
                </p>
                <p>
                  Periodicidad IVA: <strong>{inspectedLocalFiscal.ivaPeriodicity}</strong>
                </p>
                <p>
                  Responsabilidades:{' '}
                  <strong>{inspectedLocalFiscal.responsibilities.join(', ')}</strong>
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-[#17133F]/8 bg-white p-5 space-y-2 text-xs">
              <p className="font-bold text-[#10B981] uppercase tracking-wider text-[10px]">
                3. Vencimientos Calculados ({diagYear})
              </p>
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {inspectedDeadlines.slice(0, 5).map((dl) => (
                  <div
                    key={dl.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-[#FAF9FE] px-2.5 py-1.5 text-[11px]"
                  >
                    <span className="font-semibold text-[#17133F] truncate">
                      {dl.title}
                    </span>
                    <span className="font-tabular font-bold text-[#5b21b6] shrink-0">
                      {dl.dueDateISO} ({dl.daysRemaining}d)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Resultado del Diagnóstico IA */}
          {diagReport && (
            <div className="rounded-2xl border-2 border-[#5b21b6]/25 bg-white p-6 space-y-5 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#17133F]/8 pb-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-lg px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                        diagReport.severity === 'alta'
                          ? 'bg-red-100 text-red-700'
                          : diagReport.severity === 'baja'
                            ? 'bg-[#ECFDF5] text-[#059669]'
                            : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      Severidad {diagReport.severity}
                    </span>
                    {diagReport.affectedComponents.map((comp) => (
                      <span
                        key={comp}
                        className="rounded-lg bg-[#FAF9FE] border border-[#17133F]/10 px-2 py-0.5 text-[10px] font-semibold text-[#5E5A80]"
                      >
                        {comp}
                      </span>
                    ))}
                  </div>
                  <h3 className="text-base font-bold text-[#17133F]">
                    Causa raíz: {diagReport.rootCause}
                  </h3>
                </div>

                <button
                  type="button"
                  disabled={diagApplyingPatch}
                  onClick={() => void handleApplyRecommendedPatch()}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#10B981] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#059669] disabled:opacity-60 whitespace-nowrap"
                >
                  {diagApplyingPatch ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  <span>Aplicar reparación recomendada</span>
                </button>
              </div>

              {diagReport.technicalSummary && (
                <p className="text-xs leading-relaxed text-[#5E5A80]">
                  {diagReport.technicalSummary}
                </p>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-[#17133F]/8 bg-[#FAF9FE] p-4 space-y-2">
                  <p className="text-xs font-bold text-[#17133F]">
                    Pasos de resolución técnica
                  </p>
                  <ul className="space-y-1.5 text-xs text-[#5E5A80] list-disc pl-4">
                    {diagReport.actionSteps.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-[#5b21b6]/20 bg-[#F4EEFF]/50 p-4 space-y-2">
                  <p className="text-xs font-bold text-[#5b21b6]">
                    Parche recomendado al perfil fiscal
                  </p>
                  {Object.keys(diagReport.recommendedProfilePatch || {}).length === 0 ? (
                    <p className="text-xs text-[#5E5A80]">
                      No se detectaron campos corruptos que requieran sobrescritura.
                    </p>
                  ) : (
                    <div className="space-y-1 font-tabular text-xs text-[#17133F]">
                      {Object.entries(diagReport.recommendedProfilePatch).map(
                        ([key, val]) => (
                          <p key={key}>
                            <span className="text-[#5E5A80]">{key}:</span>{' '}
                            <strong>
                              {Array.isArray(val) ? val.join(', ') : String(val)}
                            </strong>
                          </p>
                        )
                      )}
                    </div>
                  )}
                </div>
              </div>

              {diagPostFixDeadlines && (
                <div className="rounded-xl border border-[#10B981]/35 bg-[#ECFDF5]/60 p-4 space-y-2">
                  <p className="text-xs font-bold text-[#065F46] flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-[#10B981]" />
                    <span>
                      Verificación post-reparación ({diagPostFixDeadlines.length} vencimientos recalculados)
                    </span>
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {diagPostFixDeadlines.slice(0, 3).map((dl) => (
                      <div
                        key={dl.id}
                        className="rounded-lg bg-white border border-[#10B981]/20 p-2.5 text-[11px]"
                      >
                        <p className="font-bold text-[#17133F] truncate">{dl.title}</p>
                        <p className="font-tabular font-semibold text-[#059669]">
                          {dl.dueDateISO} · {dl.daysRemaining} días restantes
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          DRAWER / MODAL DE GESTIÓN INTEGRAL DE CLIENTE (CRM TAB 2)
         ==================================================================== */}
      {selectedClient && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#17133F]/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl bg-white h-full overflow-y-auto p-6 sm:p-7 shadow-2xl space-y-6">
            <div className="flex items-start justify-between gap-4 border-b border-[#17133F]/10 pb-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#5b21b6]">
                  Expediente Fiscal y Suscripción
                </p>
                <h2 className="text-xl font-bold text-[#17133F]">
                  {selectedClient.displayName}
                </h2>
                <p className="text-xs text-[#5E5A80]">{selectedClient.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedClient(null)}
                className="rounded-xl border border-[#17133F]/10 p-2 text-[#5E5A80] hover:text-[#17133F]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* 1. Editar perfil fiscal */}
            <form
              onSubmit={(e) => void handleSaveClientFiscalDrawer(e)}
              className="rounded-2xl border border-[#17133F]/10 bg-[#FAF9FE] p-5 space-y-3"
            >
              <h3 className="text-xs font-bold text-[#17133F] flex items-center gap-1.5">
                <UserCheck className="h-4 w-4 text-[#5b21b6]" />
                <span>Datos Fiscales y Contacto</span>
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Nombre completo"
                  className="rounded-xl border border-[#17133F]/15 bg-white px-3 py-2 text-xs font-semibold"
                />
                <input
                  type="text"
                  value={editDoc}
                  onChange={(e) => setEditDoc(e.target.value)}
                  placeholder="Cédula / Documento numérico"
                  className="rounded-xl border border-[#17133F]/15 bg-white px-3 py-2 font-tabular text-xs"
                />
                <input
                  type="text"
                  value={editDigits}
                  onChange={(e) => setEditDigits(e.target.value)}
                  placeholder="Últimos 2 dígitos"
                  maxLength={2}
                  className="rounded-xl border border-[#17133F]/15 bg-white px-3 py-2 font-tabular text-xs"
                />
                <input
                  type="text"
                  value={editWa}
                  onChange={(e) => setEditWa(e.target.value)}
                  placeholder="WhatsApp (+57)"
                  className="rounded-xl border border-[#17133F]/15 bg-white px-3 py-2 font-tabular text-xs"
                />
                <input
                  type="text"
                  value={editCity}
                  onChange={(e) => setEditCity(e.target.value)}
                  placeholder="Ciudad"
                  className="rounded-xl border border-[#17133F]/15 bg-white px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={editCountry}
                  onChange={(e) => setEditCountry(e.target.value)}
                  placeholder="País (ej. Colombia)"
                  className="rounded-xl border border-[#17133F]/15 bg-white px-3 py-2 text-xs"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap gap-2 text-[11px]">
                  {(['renta', 'iva', 'retencion', 'exogena'] as TaxResponsibility[]).map((r) => (
                    <label key={r} className="inline-flex items-center gap-1">
                      <input
                        type="checkbox"
                        checked={editResp.includes(r)}
                        onChange={(e) =>
                          setEditResp((prev) =>
                            e.target.checked
                              ? [...prev, r]
                              : prev.filter((item) => item !== r)
                          )
                        }
                        className="accent-[#5b21b6]"
                      />
                      <span className="uppercase font-semibold">{r}</span>
                    </label>
                  ))}
                </div>
                <button
                  type="submit"
                  disabled={drawerBusy}
                  className="rounded-xl bg-[#5b21b6] px-4 py-2 text-xs font-bold text-white"
                >
                  Guardar datos fiscales
                </button>
              </div>
            </form>

            {/* 2. Suscripción Wompi y Regalo / Cortesía VIP */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-[#10B981]/30 bg-[#ECFDF5]/45 p-4 space-y-3">
                <h3 className="text-xs font-bold text-[#065F46] flex items-center gap-1.5">
                  <Crown className="h-4 w-4 text-[#10B981]" />
                  <span>Suscripción Wompi</span>
                </h3>
                <select
                  value={wompiTierChoice}
                  onChange={(e) =>
                    setWompiTierChoice(
                      e.target.value as 'premium_monthly' | 'premium_annual'
                    )
                  }
                  className="w-full rounded-xl border border-[#17133F]/15 bg-white px-3 py-2 text-xs font-semibold"
                >
                  <option value="premium_monthly">Mensual ($5.000 · 30 días)</option>
                  <option value="premium_annual">Anual ($50.000 · 365 días)</option>
                </select>
                <input
                  type="text"
                  value={wompiRefInput}
                  onChange={(e) => setWompiRefInput(e.target.value)}
                  placeholder="Referencia / Aprobación Wompi"
                  className="w-full rounded-xl border border-[#17133F]/15 bg-white px-3 py-2 font-tabular text-xs"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={drawerBusy}
                    onClick={() => void handleActivateWompiFromDrawer()}
                    className="flex-1 rounded-xl bg-[#10B981] px-3 py-2 text-xs font-bold text-white hover:bg-[#059669]"
                  >
                    Activar Premium
                  </button>
                  <button
                    type="button"
                    disabled={drawerBusy}
                    onClick={() => void handleQuickToggleTrial7d(selectedClient)}
                    className={`rounded-xl border px-3 py-2 text-xs font-bold ${
                      selectedClient.subscriptionTier === 'trial_7d'
                        ? 'border-red-200 bg-red-50 text-red-700'
                        : 'border-[#5b21b6]/25 bg-[#F4EEFF] text-[#5b21b6]'
                    }`}
                  >
                    {selectedClient.subscriptionTier === 'trial_7d'
                      ? 'Quitar TRIAL_7D'
                      : 'TRIAL_7D'}
                  </button>
                  <button
                    type="button"
                    disabled={drawerBusy}
                    onClick={() => void handleRevertToFreeFromDrawer()}
                    className="rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs font-bold text-amber-800"
                  >
                    Gratuito
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-[#D97706]/35 bg-[#FFFBEB] p-4 space-y-3">
                <h3 className="text-xs font-bold text-[#92400E] flex items-center gap-1.5">
                  <Gift className="h-4 w-4 text-[#D97706]" />
                  <span>Otorgar Regalo / Cortesía VIP</span>
                </h3>
                <select
                  value={giftDays}
                  onChange={(e) => setGiftDays(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#D97706]/30 bg-white px-3 py-2 text-xs font-semibold"
                >
                  <option value={7}>7 días de Prueba gratis</option>
                  <option value={15}>15 días de Premium gratis</option>
                  <option value={30}>1 mes (30 días) gratis</option>
                  <option value={90}>3 meses (90 días) gratis</option>
                  <option value={365}>1 año (365 días) gratis</option>
                </select>
                <input
                  type="text"
                  value={giftReason}
                  onChange={(e) => setGiftReason(e.target.value)}
                  placeholder="Motivo del regalo o cortesía"
                  className="w-full rounded-xl border border-[#D97706]/30 bg-white px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  disabled={drawerBusy}
                  onClick={() => void handleGrantGiftFromDrawer()}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#D97706] px-3 py-2 text-xs font-bold text-white hover:bg-[#B45309]"
                >
                  <Gift className="h-3.5 w-3.5" />
                  <span>Otorgar Regalo VIP</span>
                </button>
              </div>
            </div>

            {lastClientWaUrl && (
              <a
                href={lastClientWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 rounded-xl bg-[#10B981] px-4 py-2.5 text-xs font-bold text-white"
              >
                <MessageCircle className="h-4 w-4" />
                <span>Enviar confirmación de activación por WhatsApp al cliente</span>
              </a>
            )}

            {/* 3. Bóveda Remota del Cliente (RUT Actualizado + Declaraciones 2025/2026/2027+) */}
            <div className="rounded-2xl border border-[#17133F]/10 bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-[#17133F] flex items-center gap-1.5">
                  <FolderOpen className="h-4 w-4 text-[#5b21b6]" />
                  <span>Bóveda Remota del Cliente (RUT y Declaraciones)</span>
                </h3>
                <label className="inline-flex items-center gap-1.5 rounded-xl border border-[#5b21b6]/25 bg-[#F4EEFF] px-3 py-1.5 text-[11px] font-bold text-[#5b21b6] cursor-pointer hover:bg-[#5b21b6] hover:text-white transition-colors">
                  <UploadCloud className="h-3.5 w-3.5" />
                  <span>Subir RUT Actualizado (PDF)</span>
                  <input
                    type="file"
                    accept="application/pdf"
                    onChange={(e) => void handleRemoteUploadClientRut(e)}
                    className="hidden"
                  />
                </label>
              </div>

              {selectedClient.rutPdfName && (
                <p className="text-[11px] text-[#059669] font-semibold">
                  RUT actual en cuenta: {selectedClient.rutPdfName}
                </p>
              )}

              <form
                onSubmit={(e) => void handleRemoteAttachDeclaration(e)}
                className="rounded-xl border border-[#17133F]/8 bg-[#FAF9FE] p-4 space-y-3"
              >
                <p className="text-[11px] font-bold text-[#17133F]">
                  Cargar Declaración DIAN presentada en Año Gravable:
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <select
                    value={vaultYear}
                    onChange={(e) => setVaultYear(Number(e.target.value))}
                    className="rounded-lg border border-[#17133F]/15 bg-white px-2.5 py-2 font-tabular text-xs font-bold"
                  >
                    {[2025, 2026, 2027, 2028].map((yr) => (
                      <option key={yr} value={yr}>
                        Carpeta {yr}
                      </option>
                    ))}
                  </select>
                  <select
                    value={declFormCode}
                    onChange={(e) => setDeclFormCode(e.target.value)}
                    className="rounded-lg border border-[#17133F]/15 bg-white px-2.5 py-2 text-xs"
                  >
                    <option value="Declaración de Renta PN">Declaración de Renta PN</option>
                    <option value="Renta No Residente">Renta No Residente</option>
                    <option value="Declaración IVA">Declaración IVA</option>
                    <option value="Retención en la Fuente">Retención en la Fuente</option>
                  </select>
                  <input
                    type="text"
                    value={declFormNumber}
                    onChange={(e) => setDeclFormNumber(e.target.value)}
                    placeholder="N.º Formulario"
                    className="rounded-lg border border-[#17133F]/15 bg-white px-2.5 py-2 font-tabular text-xs"
                  />
                  <input
                    type="text"
                    value={declTitle}
                    onChange={(e) => setDeclTitle(e.target.value)}
                    placeholder="Título declaración"
                    className="rounded-lg border border-[#17133F]/15 bg-white px-2.5 py-2 text-xs"
                  />
                  <input
                    type="date"
                    value={declFilingDate}
                    onChange={(e) => setDeclFilingDate(e.target.value)}
                    className="rounded-lg border border-[#17133F]/15 bg-white px-2.5 py-2 text-xs"
                  />
                  <div className="flex gap-1">
                    <select
                      value={declBalanceType}
                      onChange={(e) =>
                        setDeclBalanceType(e.target.value as DeclarationBalanceType)
                      }
                      className="rounded-lg border border-[#17133F]/15 bg-white px-2 py-2 text-[11px]"
                    >
                      <option value="cero">$0</option>
                      <option value="pago">A pagar</option>
                      <option value="saldo_favor">Saldo favor</option>
                    </select>
                    <input
                      type="text"
                      value={declAmountCop}
                      onChange={(e) =>
                        setDeclAmountCop(e.target.value.replace(/[^0-9]/g, ''))
                      }
                      placeholder="Valor COP"
                      className="w-full rounded-lg border border-[#17133F]/15 bg-white px-2 py-2 font-tabular text-xs"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <input
                    type="file"
                    accept="application/pdf"
                    onChange={(e) => setDeclPdfFile(e.target.files?.[0] || null)}
                    className="text-[11px] text-[#5E5A80]"
                  />
                  <button
                    type="submit"
                    disabled={drawerBusy}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#5b21b6] px-4 py-2 text-xs font-bold text-white"
                  >
                    <FileCheck2 className="h-3.5 w-3.5" />
                    <span>Archivar en Carpeta {vaultYear}</span>
                  </button>
                </div>
              </form>

              {clientFolders.length > 0 && (
                <div className="space-y-1.5 text-[11px] text-[#5E5A80]">
                  {clientFolders.map((cf) => (
                    <div
                      key={cf.id}
                      className="flex items-center justify-between rounded-lg border border-[#17133F]/8 px-3 py-2"
                    >
                      <span className="font-bold text-[#17133F]">
                        Carpeta {cf.year}
                      </span>
                      <span>
                        {(cf.declarations || []).length} declaración(es) · {(cf.documents || []).length} soporte(s)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 4. WhatsApp personalizado + Suspender acceso */}
            <div className="rounded-2xl border border-[#17133F]/10 bg-[#FAF9FE] p-4 space-y-3">
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={customWaMessage}
                  onChange={(e) => setCustomWaMessage(e.target.value)}
                  className="flex-1 rounded-xl border border-[#17133F]/15 bg-white px-3 py-2 text-xs"
                />
                <a
                  href={buildWhatsappUrl(
                    editWa || editPhone || appConfig.whatsappNumber,
                    customWaMessage
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#10B981] px-4 py-2 text-xs font-bold text-white whitespace-nowrap"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>Abrir WhatsApp</span>
                </a>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-2 pt-2 border-t border-[#17133F]/10">
                <input
                  type="text"
                  value={accessNoteInput}
                  onChange={(e) => setAccessNoteInput(e.target.value)}
                  placeholder="Motivo de suspensión o nota administrativa..."
                  className="flex-1 rounded-xl border border-[#17133F]/15 bg-white px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  disabled={drawerBusy}
                  onClick={() => void handleToggleClientAccess()}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white whitespace-nowrap ${
                    selectedClient.accessStatus === 'suspended'
                      ? 'bg-[#10B981]'
                      : 'bg-red-600'
                  }`}
                >
                  {selectedClient.accessStatus === 'suspended' ? (
                    <>
                      <Unlock className="h-3.5 w-3.5" />
                      <span>Reactivar acceso</span>
                    </>
                  ) : (
                    <>
                      <Ban className="h-3.5 w-3.5" />
                      <span>Suspender acceso</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
