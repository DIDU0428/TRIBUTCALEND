import type { AdminEngineSettings } from '../types';

export const APPS_SCRIPT_DEFAULT_URL =
  'https://script.google.com/macros/s/AKfycbydktPKLOZR_KVLruSBt4gjPgAZ2PGAE8cxHGPQsuP1LBGazy97impqjZNeNaU7Hn6L9A/exec';
export const APPS_SCRIPT_DEFAULT_TOKEN = 'TRIBUTCALEND_2026_PROD_KEY';
export const ADMIN_PRIMARY_EMAIL = 'didu0428@gmail.com';
export const OFFICIAL_COLOMBIA_WHATSAPP = '573004267449';

const ADMIN_ENGINES_LS_KEY = 'tc_admin_engines_config';

export interface AppsScriptEmailPayload {
  to: string;
  subject: string;
  htmlBody?: string;
  textBody?: string;
  replyTo?: string;
  senderName?: string;
  eventType?: string;
  ccAdmin?: boolean;
  token?: string;
}

export interface AppsScriptSendResult {
  ok: boolean;
  mode: 'test' | 'production';
  routedTo: string;
  subjectSent: string;
  statusCode?: number;
  cuotaRestanteHoy?: number | null;
  detail: string;
  raw?: Record<string, unknown>;
}

export interface AppsScriptQuotaResult {
  ok: boolean;
  cuotaRestanteHoy: number | null;
  statusText: string;
  detail: string;
  raw?: Record<string, unknown>;
}

export function getStoredEngineSettingsSnapshot(): Partial<AdminEngineSettings> {
  try {
    if (typeof window !== 'undefined') {
      const raw = window.localStorage.getItem(ADMIN_ENGINES_LS_KEY);
      if (raw) {
        return JSON.parse(raw) as Partial<AdminEngineSettings>;
      }
    }
  } catch {
    // ignore storage errors
  }
  return {};
}

export function escapeHtmlText(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildBrandedTributcalendEmailHtml(params: {
  headline: string;
  paragraphs: string[];
  badgeText?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  isTestMode?: boolean;
  originalRecipient?: string;
}): string {
  const safeBadge = escapeHtmlText(params.badgeText || 'COMUNICACIÓN TRIBUTARIA');
  const safeHeadline = escapeHtmlText(params.headline);
  const testBanner = params.isTestMode
    ? `<div style="margin-bottom:16px;padding:10px 14px;border-radius:10px;background:#FEF3C7;border:1px solid #F59E0B;color:#92400E;font-size:12px;font-weight:700;">[MODO PRUEBA ACTIVO] Destinatario real previsto: ${escapeHtmlText(params.originalRecipient || 'Cliente')}</div>`
    : '';

  const safeParagraphs = params.paragraphs
    .filter((p) => p.trim().length > 0)
    .map(
      (p) =>
        `<p style="margin:0 0 12px;color:#1F2937;font-size:14px;line-height:1.65;">${escapeHtmlText(p)}</p>`
    )
    .join('');

  const ctaBlock =
    params.ctaLabel && params.ctaUrl
      ? `<div style="margin-top:20px;"><a href="${escapeHtmlText(params.ctaUrl)}" style="display:inline-block;padding:12px 22px;background:#4F1D96;color:#FFFFFF;text-decoration:none;border-radius:12px;font-weight:700;font-size:14px;">${escapeHtmlText(params.ctaLabel)}</a></div>`
      : '';

  return [
    '<div style="font-family:\'Plus Jakarta Sans\',Inter,Arial,sans-serif;background:#FFFFFF;padding:24px;border:1px solid #E5E7EB;">',
    '<div style="max-width:600px;margin:0 auto;background:#FFFFFF;border:1px solid #E5E7EB;border-radius:16px;overflow:hidden;">',
    '<div style="background:linear-gradient(135deg,#4F1D96 0%,#6D28D9 65%,#10B981 100%);padding:22px 24px;color:#FFFFFF;">',
    `<div style="font-size:11px;font-weight:700;letter-spacing:0.08em;opacity:0.92;text-transform:uppercase;">${safeBadge}</div>`,
    `<h1 style="margin:6px 0 0;font-size:20px;line-height:1.35;color:#FFFFFF;">${safeHeadline}</h1>`,
    '</div>',
    `<div style="padding:24px;background:#FFFFFF;">${testBanner}${safeParagraphs}${ctaBlock}</div>`,
    '<div style="padding:14px 24px;background:#F5F3FF;border-top:1px solid #E5E7EB;font-size:11px;color:#4F1D96;font-weight:600;display:flex;justify-content:space-between;">',
    '<span>TRIBUTCALEND · Gestión Tributaria Inteligente</span>',
    '</div></div></div>',
  ].join('');
}

/**
 * Envío real 100% libre de preflight CORS mediante Content-Type: text/plain;charset=utf-8
 */
export async function enviarCorreoAppsScript(
  payload: AppsScriptEmailPayload,
  overrideSettings?: Partial<AdminEngineSettings>
): Promise<AppsScriptSendResult> {
  const stored = getStoredEngineSettingsSnapshot();
  const url =
    (overrideSettings?.appsScriptUrl || stored.appsScriptUrl || APPS_SCRIPT_DEFAULT_URL).trim();
  const secretToken =
    (overrideSettings?.appsScriptSecretToken ||
      payload.token ||
      stored.appsScriptSecretToken ||
      APPS_SCRIPT_DEFAULT_TOKEN).trim();
  const mode: 'test' | 'production' =
    (overrideSettings?.operatingMode || stored.operatingMode) === 'test'
      ? 'test'
      : 'production';

  const originalTo = (payload.to || ADMIN_PRIMARY_EMAIL).trim();
  const routedTo = mode === 'test' ? ADMIN_PRIMARY_EMAIL : originalTo;
  const cleanSubject = (payload.subject || 'Notificación TRIBUTCALEND').trim();
  const subjectSent =
    mode === 'test' && !cleanSubject.startsWith('[MODO PRUEBA]')
      ? `[MODO PRUEBA] ${cleanSubject}`
      : cleanSubject;

  const fallbackText =
    payload.textBody ||
    (payload.htmlBody ? payload.htmlBody.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : cleanSubject);

  const htmlBody =
    payload.htmlBody ||
    buildBrandedTributcalendEmailHtml({
      headline: cleanSubject,
      paragraphs: fallbackText.split('\n').filter(Boolean),
      isTestMode: mode === 'test',
      originalRecipient: originalTo,
    });

  const bodyPayload = {
    token: secretToken,
    secretToken,
    to: routedTo,
    originalTo,
    operatingMode: mode,
    subject: subjectSent,
    textBody: mode === 'test' ? `[MODO PRUEBA -> ${originalTo}]\n\n${fallbackText}` : fallbackText,
    htmlBody,
    replyTo: payload.replyTo || ADMIN_PRIMARY_EMAIL,
    senderName: payload.senderName || 'TRIBUTCALEND Notificaciones',
    eventType: payload.eventType || 'direct_email',
    fromEmail: ADMIN_PRIMARY_EMAIL,
  };

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(bodyPayload),
    });

    const rawText = await res.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      parsed = { rawText };
    }

    const ok =
      res.ok &&
      parsed.ok !== false &&
      parsed.success !== false &&
      !String(parsed.error || '').toLowerCase().includes('unauthorized');

    const cuota =
      typeof parsed.cuotaRestanteHoy === 'number'
        ? parsed.cuotaRestanteHoy
        : typeof parsed.remainingQuota === 'number'
          ? parsed.remainingQuota
          : null;

    return {
      ok,
      mode,
      routedTo,
      subjectSent,
      statusCode: res.status,
      cuotaRestanteHoy: cuota,
      detail: ok
        ? mode === 'test'
          ? `Correo enviado en MODO PRUEBA a ${routedTo} (destinatario original: ${originalTo}).`
          : `Correo enviado por Google Apps Script a ${routedTo}.`
        : String(parsed.error || parsed.message || `Error HTTP ${res.status} en Google Apps Script.`),
      raw: parsed,
    };
  } catch (err) {
    return {
      ok: false,
      mode,
      routedTo,
      subjectSent,
      cuotaRestanteHoy: null,
      detail:
        err instanceof Error
          ? `Fallo de red con Google Apps Script: ${err.message}`
          : 'No se pudo conectar con Google Apps Script.',
    };
  }
}

export async function verificarEstadoYCuotaAppsScript(
  overrideUrl?: string,
  overrideToken?: string
): Promise<AppsScriptQuotaResult> {
  const stored = getStoredEngineSettingsSnapshot();
  const baseUrl = (overrideUrl || stored.appsScriptUrl || APPS_SCRIPT_DEFAULT_URL).trim();
  const token = (overrideToken || stored.appsScriptSecretToken || APPS_SCRIPT_DEFAULT_TOKEN).trim();

  if (!baseUrl) {
    return {
      ok: false,
      cuotaRestanteHoy: null,
      statusText: 'Sin URL',
      detail: 'Configura la URL /exec de Google Apps Script primero.',
    };
  }

  try {
    const separator = baseUrl.includes('?') ? '&' : '?';
    const queryUrl = `${baseUrl}${separator}action=quota&token=${encodeURIComponent(token)}`;
    const res = await fetch(queryUrl, { method: 'GET' });
    const rawText = await res.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      parsed = { message: rawText.slice(0, 300) };
    }

    const cuota =
      typeof parsed.cuotaRestanteHoy === 'number'
        ? parsed.cuotaRestanteHoy
        : typeof parsed.quotaRemaining === 'number'
          ? parsed.quotaRemaining
          : typeof parsed.remainingDailyQuota === 'number'
            ? parsed.remainingDailyQuota
            : null;

    const ok = res.ok && parsed.ok !== false;
    return {
      ok,
      cuotaRestanteHoy: cuota,
      statusText: ok ? 'En línea y autenticado' : `HTTP ${res.status}`,
      detail:
        cuota !== null
          ? `Motor Apps Script activo · Cuota disponible hoy: ${cuota} correos restantes.`
          : String(parsed.message || parsed.status || (ok ? 'Conexión GET exitosa con Apps Script.' : 'Error consultando cuota.')),
      raw: parsed,
    };
  } catch (err) {
    return {
      ok: false,
      cuotaRestanteHoy: null,
      statusText: 'Error de conexión',
      detail: err instanceof Error ? err.message : 'Error consultando estado GET de Apps Script.',
    };
  }
}

export function cleanColombianPhoneDigits(rawPhone: string): string {
  const digits = String(rawPhone || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.length === 10 && digits.startsWith('3')) return `57${digits}`;
  if (digits.length >= 12 && digits.startsWith('57')) return digits.slice(0, 12);
  return digits;
}

export function buildColombiaWaMeUrl(rawPhone: string, messageText: string): string {
  const target = cleanColombianPhoneDigits(rawPhone) || OFFICIAL_COLOMBIA_WHATSAPP;
  return `https://wa.me/${target}?text=${encodeURIComponent(messageText)}`;
}
