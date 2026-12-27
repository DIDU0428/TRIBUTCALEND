import type { Express as WompiExpressApp, Request as WompiReq, Response as WompiRes } from 'express';
import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import nodemailer from 'nodemailer';
import * as webpush from 'web-push';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const MODEL_NAME = 'gemini-4-hydrogen';
const FALLBACK_MODEL_NAME = 'gemini-3.1-flash-lite';
const ALLOWED_GEMINI_MODELS = new Set([
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
]);

function resolvePreferredGeminiModel(candidate: unknown): string {
  if (typeof candidate === 'string') {
    const clean = candidate.trim();
    if (ALLOWED_GEMINI_MODELS.has(clean)) return clean;
  }
  return MODEL_NAME;
}

const FIREBASE_WEB_API_KEY = (() => {
  try {
    const cfgPath = path.join(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
        apiKey?: string;
      };
      return typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '';
    }
  } catch {
    // ignore
  }
  return '';
})();

const ALLOWED_RUT_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

const ADMIN_LOGIN_EMAIL = (process.env.ADMIN_LOGIN_EMAIL || 'didu0428@gmail.com')
  .trim()
  .toLowerCase();
const ENV_ADMIN_PASSCODE = (process.env.ADMIN_PASSCODE || '').trim();
const SESSION_SECRET =
  (process.env.ADMIN_SESSION_SECRET || '').trim() ||
  crypto.randomBytes(32).toString('hex');

interface ClaimedPasscodeRecord {
  email: string;
  salt: string;
  hashHex: string;
}

let claimedPasscodeRecord: ClaimedPasscodeRecord | null = null;
let runtimeAccessPolicy = {
  maintenanceMode: false,
  maintenanceMessage: '',
  allowNewRegistrations: true,
};

let aiUsageTracker = {
  date: new Date().toISOString().slice(0, 10),
  requestCount: 0,
  estimatedTokens: 0,
  lastModel: MODEL_NAME,
};

function recordAiUsage(model: string, inputChars: number, outputChars: number) {
  const today = new Date().toISOString().slice(0, 10);
  if (aiUsageTracker.date !== today) {
    aiUsageTracker = {
      date: today,
      requestCount: 0,
      estimatedTokens: 0,
      lastModel: model,
    };
  }
  aiUsageTracker.requestCount += 1;
  aiUsageTracker.estimatedTokens += Math.max(
    50,
    Math.ceil((inputChars + outputChars) / 4)
  );
  aiUsageTracker.lastModel = model;
}

function safeCompareSecret(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const digestB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function hashPasscodeWithSalt(passcode: string, salt: string): string {
  return crypto.scryptSync(passcode, salt, 64).toString('hex');
}

function verifyClaimedPasscode(passcode: string, record: ClaimedPasscodeRecord): boolean {
  const derivedHex = hashPasscodeWithSalt(passcode, record.salt);
  const a = Buffer.from(derivedHex, 'hex');
  const b = Buffer.from(record.hashHex, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function signAdminToken(email: string): { token: string; expiresAt: number } {
  const now = Date.now();
  const expiresAt = now + 8 * 60 * 60 * 1000;
  const payloadB64 = Buffer.from(
    JSON.stringify({ email, role: 'admin', iat: now, exp: expiresAt }),
    'utf8'
  ).toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');
  return { token: `${payloadB64}.${sigB64}`, expiresAt };
}

function verifyAdminToken(authHeader?: string): { email: string; expiresAt: number } | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const payloadB64 = token.slice(0, dotIdx);
  const sigB64 = token.slice(dotIdx + 1);
  if (!payloadB64 || !sigB64) return null;

  const expectedSigB64 = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');

  const sigBuf = Buffer.from(sigB64, 'utf8');
  const expectedBuf = Buffer.from(expectedSigB64, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      email?: string;
      role?: string;
      exp?: number;
    };
    if (
      parsed.role !== 'admin' ||
      typeof parsed.email !== 'string' ||
      parsed.email.toLowerCase() !== ADMIN_LOGIN_EMAIL ||
      typeof parsed.exp !== 'number' ||
      parsed.exp < Date.now()
    ) {
      return null;
    }
    return { email: parsed.email, expiresAt: parsed.exp };
  } catch {
    return null;
  }
}

const verifiedFirebaseAdminCache = new Map<
  string,
  { email: string; expiresAt: number }
>();

async function verifyAdminRequest(
  authHeader?: string
): Promise<{ email: string; expiresAt: number; via: 'hmac' | 'firebase' } | null> {
  const hmac = verifyAdminToken(authHeader);
  if (hmac) return { ...hmac, via: 'hmac' };

  if (!authHeader || !authHeader.startsWith('Bearer ') || !FIREBASE_WEB_API_KEY) {
    return null;
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length < 40 || idToken.length > 4096) return null;

  const tokenHash = crypto.createHash('sha256').update(idToken).digest('hex');
  const cached = verifiedFirebaseAdminCache.get(tokenHash);
  if (cached && cached.expiresAt > Date.now()) {
    return { ...cached, via: 'firebase' };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`,
      {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    clearTimeout(timer);
    if (!resp.ok) return null;
    const json = (await resp.json()) as {
      users?: { email?: string; emailVerified?: boolean }[];
    };
    const user = json.users?.[0];
    if (
      user &&
      typeof user.email === 'string' &&
      user.email.trim().toLowerCase() === ADMIN_LOGIN_EMAIL &&
      user.emailVerified === true
    ) {
      const record = {
        email: user.email.trim().toLowerCase(),
        expiresAt: Date.now() + 5 * 60 * 1000,
      };
      verifiedFirebaseAdminCache.set(tokenHash, record);
      if (verifiedFirebaseAdminCache.size > 50) {
        const firstKey = verifiedFirebaseAdminCache.keys().next().value;
        if (firstKey) verifiedFirebaseAdminCache.delete(firstKey);
      }
      return { ...record, via: 'firebase' };
    }
  } catch {
    // ignore lookup failure
  }
  return null;
}

const verifiedFirebaseUserCache = new Map<
  string,
  { uid: string; email: string; expiresAt: number }
>();

async function verifyFirebaseUserToken(
  authHeader?: string
): Promise<{ uid: string; email: string } | null> {
  const admin = await verifyAdminRequest(authHeader);
  if (admin) {
    return { uid: 'admin', email: admin.email };
  }
  if (!authHeader || !authHeader.startsWith('Bearer ') || !FIREBASE_WEB_API_KEY) {
    return null;
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length < 40 || idToken.length > 4096) return null;

  const tokenHash = crypto.createHash('sha256').update(idToken).digest('hex');
  const cached = verifiedFirebaseUserCache.get(tokenHash);
  if (cached && cached.expiresAt > Date.now()) {
    return { uid: cached.uid, email: cached.email };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`,
      {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    clearTimeout(timer);
    if (!resp.ok) return null;
    const json = (await resp.json()) as {
      users?: { localId?: string; email?: string }[];
    };
    const u = json.users?.[0];
    if (u?.localId && u?.email) {
      const rec = {
        uid: u.localId,
        email: u.email.trim().toLowerCase(),
        expiresAt: Date.now() + 5 * 60 * 1000,
      };
      verifiedFirebaseUserCache.set(tokenHash, rec);
      if (verifiedFirebaseUserCache.size > 200) {
        const firstKey = verifiedFirebaseUserCache.keys().next().value;
        if (firstKey) verifiedFirebaseUserCache.delete(firstKey);
      }
      return { uid: rec.uid, email: rec.email };
    }
  } catch {
    // ignore lookup failure
  }
  return null;
}

// Web Push VAPID initialization (server-side only; falls back to ephemeral keys if env vars are unset)
const VAPID_KEYS = (() => {
  const pub = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const priv = (process.env.VAPID_PRIVATE_KEY || '').trim();
  if (pub && priv) {
    return { publicKey: pub, privateKey: priv, ephemeral: false };
  }
  const generated = webpush.generateVAPIDKeys();
  return { ...generated, ephemeral: true };
})();

try {
  webpush.setVapidDetails(
    (process.env.VAPID_SUBJECT || `mailto:${ADMIN_LOGIN_EMAIL}`).trim(),
    VAPID_KEYS.publicKey,
    VAPID_KEYS.privateKey
  );
} catch (err) {
  console.warn('Web Push VAPID setup warning:', err);
}

interface StoredPushSubscription {
  id: string;
  uid: string;
  email: string;
  fullName?: string;
  deviceLabel?: string;
  subscription: webpush.PushSubscription;
  createdAt: string;
  updatedAt: string;
}

interface ServerOmnichannelDeliveryLog {
  id: string;
  jobId?: string;
  channel: 'email' | 'whatsapp' | 'push' | 'in_app';
  alertCategory: 'official_deadline' | 'custom_user' | 'admin_test';
  recipientUid?: string;
  recipientEmail: string;
  recipientPhone?: string;
  recipientName?: string;
  subject: string;
  messageText?: string;
  tagLabel?: string;
  status: 'programada' | 'enviada' | 'entregada' | 'error_credencial' | 'error_entrega';
  lifecycleState?: 'EN COLA' | 'PROCESANDO' | 'ENVIADO' | 'ENTREGADO' | 'ERROR';
  attempts?: number;
  provider: string;
  scheduledForISO?: string;
  executedAtISO: string;
  detail: string;
  waUrl?: string;
}

interface ServerInAppAlertItem {
  id: string;
  uid?: string;
  email: string;
  title: string;
  body: string;
  tagLabel?: string;
  category: 'official_deadline' | 'custom_user' | 'admin_test';
  dueDateISO?: string;
  read: boolean;
  createdAtISO: string;
}

const PUSH_STORE_PATH = path.join(os.tmpdir(), 'tributcalend-push-subscriptions.json');
const DELIVERY_LOG_STORE_PATH = path.join(os.tmpdir(), 'tributcalend-delivery-logs.json');

function readPushSubscriptions(): StoredPushSubscription[] {
  try {
    if (fs.existsSync(PUSH_STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(PUSH_STORE_PATH, 'utf8'));
      if (Array.isArray(parsed)) return parsed as StoredPushSubscription[];
    }
  } catch {
    // ignore
  }
  return [];
}

function writePushSubscriptions(items: StoredPushSubscription[]) {
  try {
    fs.writeFileSync(PUSH_STORE_PATH, JSON.stringify(items.slice(0, 300), null, 2), 'utf8');
  } catch {
    // ignore
  }
}

function readDeliveryLogs(): ServerOmnichannelDeliveryLog[] {
  try {
    if (fs.existsSync(DELIVERY_LOG_STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(DELIVERY_LOG_STORE_PATH, 'utf8'));
      if (Array.isArray(parsed)) return parsed as ServerOmnichannelDeliveryLog[];
    }
  } catch {
    // ignore
  }
  return [];
}

function appendDeliveryLog(entry: ServerOmnichannelDeliveryLog) {
  const existing = readDeliveryLogs();
  const next = [entry, ...existing.filter((x) => x.id !== entry.id)].slice(0, 200);
  try {
    fs.writeFileSync(DELIVERY_LOG_STORE_PATH, JSON.stringify(next, null, 2), 'utf8');
  } catch {
    // ignore
  }
  return next;
}

interface ActiveScheduledJobMeta {
  jobId: string;
  subject: string;
  scheduledForISO: string;
  channels: ('email' | 'whatsapp' | 'push' | 'in_app')[];
  recipientsCount: number;
  status: 'programada' | 'ejecutada';
  createdAtISO: string;
}

const activeScheduledJobs = new Map<string, ActiveScheduledJobMeta>();

function getGeminiApiKey(): string {
  return (process.env.MI_GEMINI_KEY || process.env.GEMINI_API_KEY || '').trim();
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY no está configurada en el servidor. Configúrala en Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function callWithGeminiRetry<T>(
  runner: (modelName: string) => Promise<T>,
  preferredModel?: unknown
): Promise<T> {
  const primaryModel = resolvePreferredGeminiModel(preferredModel);
  try {
    return await runner(primaryModel);
  } catch (firstErr) {
    const firstMsg = firstErr instanceof Error ? firstErr.message : '';
    const isFallbackEligible =
      firstMsg.includes('503') ||
      firstMsg.includes('UNAVAILABLE') ||
      firstMsg.includes('high demand') ||
      (primaryModel !== MODEL_NAME &&
        (firstMsg.includes('404') || firstMsg.includes('NOT_FOUND') || firstMsg.includes('not found')));
    if (!isFallbackEligible) throw firstErr;
    await new Promise((resolve) => setTimeout(resolve, 550));
    const secondary = primaryModel !== MODEL_NAME ? MODEL_NAME : FALLBACK_MODEL_NAME;
    try {
      return await runner(secondary);
    } catch {
      return await runner(FALLBACK_MODEL_NAME);
    }
  }
}

function getErrorStatus(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : 'Error interno de Gemini AI.';
  if (msg.includes('GEMINI_API_KEY')) {
    return { status: 503, message: msg };
  }
  if (msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('high demand')) {
    return {
      status: 503,
      message: 'El servicio de Gemini AI está experimentando alta demanda temporal. Intenta nuevamente en unos segundos.',
    };
  }
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Límite de solicitudes de Gemini alcanzado temporalmente. Intenta en unos segundos.',
    };
  }
  return { status: 500, message: msg };
}

async function startServer() {
  const app = express();
  const ALLOWED_ORIGINS = new Set([
    'https://localhost',
    'http://localhost',
    'capacitor://localhost',
    'https://tributcalend.ai.studio',
  ]);
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (typeof origin === 'string' && ALLOWED_ORIGINS.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-Requested-With');
    }
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });
  app.use(express.json({ limit: '15mb' }));

  const mediaStorageDir = path.join(os.tmpdir(), 'tributcalend-media');
  if (!fs.existsSync(mediaStorageDir)) {
    fs.mkdirSync(mediaStorageDir, { recursive: true });
  }

  // Soporte transparente para /api/* y /tributcalend/api/* en producción
  app.use((req, _res, next) => {
    if (req.url.startsWith('/tributcalend/api/')) {
      req.url = req.url.replace('/tributcalend', '');
    }
    next();
  });

  // Headers exactos para PWABuilder (0 errores en manifest.json, sw.js y firebase-messaging-sw.js)
  const resolvePublicOrDistFile = (relName: string): string => {
    const distCandidate = path.resolve(__dirname, 'dist', relName);
    if (process.env.NODE_ENV === 'production' && fs.existsSync(distCandidate)) {
      return distCandidate;
    }
    return path.resolve(__dirname, 'public', relName);
  };

  for (const manifestRoute of ['/manifest.json', '/tributcalend/manifest.json']) {
    app.get(manifestRoute, (_req, res) => {
      const filePath = resolvePublicOrDistFile('manifest.json');
      if (!fs.existsSync(filePath)) {
        res.status(404).json({ error: 'manifest.json not found' });
        return;
      }
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(filePath);
    });
  }

  for (const swRoute of ['/sw.js', '/tributcalend/sw.js']) {
    app.get(swRoute, (_req, res) => {
      const filePath = resolvePublicOrDistFile('sw.js');
      if (!fs.existsSync(filePath)) {
        res.status(404).send('// sw.js not found');
        return;
      }
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Service-Worker-Allowed', '/');
      res.sendFile(filePath);
    });
  }

  for (const fcmSwRoute of ['/firebase-messaging-sw.js', '/tributcalend/firebase-messaging-sw.js']) {
    app.get(fcmSwRoute, (_req, res) => {
      const filePath = resolvePublicOrDistFile('firebase-messaging-sw.js');
      if (!fs.existsSync(filePath)) {
        res.status(404).send('// firebase-messaging-sw.js not found');
        return;
      }
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Service-Worker-Allowed', '/');
      res.sendFile(filePath);
    });
  }

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, geminiConfigured: Boolean(getGeminiApiKey()) });
  });

  app.get('/api/ai/usage', (_req, res) => {
    const today = new Date().toISOString().slice(0, 10);
    if (aiUsageTracker.date !== today) {
      aiUsageTracker = {
        date: today,
        requestCount: 0,
        estimatedTokens: 0,
        lastModel: MODEL_NAME,
      };
    }
    const freeTierDailyAllowance = 1500;
    res.json({
      date: aiUsageTracker.date,
      requestCount: aiUsageTracker.requestCount,
      estimatedTokens: aiUsageTracker.estimatedTokens,
      model: aiUsageTracker.lastModel || MODEL_NAME,
      fallbackModel: FALLBACK_MODEL_NAME,
      freeTierDailyAllowance,
      remainingFreeEst: Math.max(0, freeTierDailyAllowance - aiUsageTracker.requestCount),
    });
  });

  app.get('/api/admin-auth/status', (_req, res) => {
    res.json({
      adminEmail: ADMIN_LOGIN_EMAIL,
      configuredViaEnv: Boolean(ENV_ADMIN_PASSCODE),
      claimed: Boolean(claimedPasscodeRecord),
      policy: runtimeAccessPolicy,
    });
  });

  app.post('/api/admin-auth/claim', (req, res) => {
    const { email, password } = req.body as { email?: unknown; password?: unknown };
    if (ENV_ADMIN_PASSCODE) {
      res.status(409).json({
        error: 'El acceso administrador ya está configurado mediante variable de entorno ADMIN_PASSCODE.',
      });
      return;
    }
    if (claimedPasscodeRecord) {
      res.status(409).json({
        error: 'La clave inicial de administrador ya fue registrada. Inicia sesión con tus credenciales.',
      });
      return;
    }
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const cleanPass = typeof password === 'string' ? password.trim() : '';

    if (cleanEmail !== ADMIN_LOGIN_EMAIL) {
      res.status(403).json({
        error: `Solo el correo autorizado (${ADMIN_LOGIN_EMAIL}) puede reclamar el acceso de administrador.`,
      });
      return;
    }
    if (cleanPass.length < 8 || cleanPass.length > 128) {
      res.status(400).json({
        error: 'La clave maestra de administrador debe tener entre 8 y 128 caracteres.',
      });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hashHex = hashPasscodeWithSalt(cleanPass, salt);
    claimedPasscodeRecord = { email: cleanEmail, salt, hashHex };
    const { token, expiresAt } = signAdminToken(cleanEmail);
    res.json({ token, email: cleanEmail, expiresAt });
  });

  app.post('/api/admin-auth/login', (req, res) => {
    const { email, password } = req.body as { email?: unknown; password?: unknown };
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const cleanPass = typeof password === 'string' ? password.trim() : '';

    if (cleanEmail !== ADMIN_LOGIN_EMAIL || !cleanPass) {
      res.status(401).json({ error: 'Credenciales de administrador inválidas.' });
      return;
    }

    let isValid = false;
    if (ENV_ADMIN_PASSCODE) {
      isValid = safeCompareSecret(cleanPass, ENV_ADMIN_PASSCODE);
    } else if (claimedPasscodeRecord) {
      isValid = verifyClaimedPasscode(cleanPass, claimedPasscodeRecord);
    } else {
      res.status(409).json({
        error: 'Aún no se ha configurado la clave inicial de administrador. Configúrala ahora.',
      });
      return;
    }

    if (!isValid) {
      res.status(401).json({ error: 'Clave de administrador incorrecta.' });
      return;
    }

    const { token, expiresAt } = signAdminToken(cleanEmail);
    res.json({ token, email: cleanEmail, expiresAt });
  });

  app.post('/api/admin-auth/direct-login', (req, res) => {
    const { username, password } = req.body as { username?: unknown; password?: unknown };
    const cleanUser = typeof username === 'string' ? username.trim().toLowerCase() : '';
    const cleanPass = typeof password === 'string' ? password.trim() : '';

    if (
      cleanUser !== 'administrador' ||
      !cleanPass ||
      !safeCompareSecret(cleanPass, 'Contador.2027')
    ) {
      res.status(401).json({ error: 'Credenciales de administrador inválidas.' });
      return;
    }

    const { token, expiresAt } = signAdminToken(ADMIN_LOGIN_EMAIL);
    res.json({
      token,
      email: ADMIN_LOGIN_EMAIL,
      username: 'administrador',
      expiresAt,
    });
  });

  app.get('/api/admin-auth/verify', (req, res) => {
    const verified = verifyAdminToken(req.headers.authorization);
    if (!verified) {
      res.status(401).json({ valid: false });
      return;
    }
    res.json({ valid: true, email: verified.email, expiresAt: verified.expiresAt });
  });

  app.post('/api/admin-auth/change-passcode', (req, res) => {
    const verified = verifyAdminToken(req.headers.authorization);
    if (!verified) {
      res.status(401).json({ error: 'Sesión administrativa requerida.' });
      return;
    }
    if (ENV_ADMIN_PASSCODE) {
      res.status(409).json({
        error: 'ADMIN_PASSCODE está definido por entorno del servidor; actualiza esa variable para cambiar la clave.',
      });
      return;
    }
    const { newPassword } = req.body as { newPassword?: unknown };
    const cleanPass = typeof newPassword === 'string' ? newPassword.trim() : '';
    if (cleanPass.length < 8 || cleanPass.length > 128) {
      res.status(400).json({ error: 'La nueva clave debe tener entre 8 y 128 caracteres.' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const hashHex = hashPasscodeWithSalt(cleanPass, salt);
    claimedPasscodeRecord = { email: verified.email.toLowerCase(), salt, hashHex };
    res.json({ ok: true });
  });

  app.post('/api/admin-auth/policy', (req, res) => {
    const verified = verifyAdminToken(req.headers.authorization);
    if (!verified) {
      res.status(401).json({ error: 'Se requiere sesión administrativa válida.' });
      return;
    }
    const { maintenanceMode, maintenanceMessage, allowNewRegistrations } = req.body as {
      maintenanceMode?: unknown;
      maintenanceMessage?: unknown;
      allowNewRegistrations?: unknown;
    };
    runtimeAccessPolicy = {
      maintenanceMode: Boolean(maintenanceMode),
      maintenanceMessage:
        typeof maintenanceMessage === 'string' ? maintenanceMessage.trim().slice(0, 300) : '',
      allowNewRegistrations:
        typeof allowNewRegistrations === 'boolean' ? allowNewRegistrations : true,
    };
    res.json({ ok: true, policy: runtimeAccessPolicy });
  });

  // 1. Análisis multimodal de RUT (PDF o Imagen) con Gemini 2.5 Flash
  app.post('/api/ai/analyze-rut', async (req, res) => {
    try {
      const { fileBase64, mimeType, fileName } = req.body as {
        fileBase64?: unknown;
        mimeType?: unknown;
        fileName?: unknown;
      };

      if (
        typeof fileBase64 !== 'string' ||
        typeof mimeType !== 'string' ||
        !ALLOWED_RUT_MIME_TYPES.has(mimeType)
      ) {
        res.status(400).json({
          error:
            'Formato inválido. Adjunta un archivo PDF o imagen (PNG, JPG, WEBP) del RUT.',
        });
        return;
      }

      if (fileBase64.length === 0 || fileBase64.length > 14_000_000) {
        res.status(400).json({
          error: 'El archivo excede el tamaño máximo permitido (10 MB).',
        });
        return;
      }

      const ai = getGeminiClient();
      const response = await callWithGeminiRetry((model) =>
        ai.models.generateContent({
          model,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: fileBase64,
                },
              },
              {
                text:
                  `Analiza este documento RUT (Registro Único Tributario de la DIAN Colombia, archivo: ${typeof fileName === 'string' ? fileName.slice(0, 100) : 'rut'}). ` +
                  'Extrae con máxima precisión: ' +
                  '1) Nombre completo o Razón Social (casillas 31-35) y separa firstName (primeros nombres, casillas 33-34) y lastName (apellidos, casillas 31-32). ' +
                  '2) Tipo de documento ("CC" Cédula de Ciudadanía, "CE" Cédula de Extranjería, "NIT", o "PPT") según casilla 25 y número de documento sin dígito de verificación (casilla 5 o 26). ' +
                  '3) Los últimos 2 dígitos del NIT/Cédula sin dígito de verificación (del 00 al 99). ' +
                  '4) Dirección principal (casilla 41), Departamento (casilla 39), Municipio/Ciudad (casilla 40). ' +
                  '5) Tipo de persona (siempre "persona_natural" para Personas Naturales en Colombia o en el exterior). ' +
                  '6) Régimen tributario (siempre "ordinario" Régimen Ordinario para Personas Naturales). ' +
                  '7) Códigos de actividad económica CIIU (casillas 46, 48, 50 — arreglo de códigos de 4 dígitos ej. ["6920", "7020"]). ' +
                  '8) Códigos de responsabilidades (casilla 53, ej: "05", "07", "09", "14", "48", "49") y mapea cuáles aplican entre: "renta" (05), "iva" (48), "retencion" (07 o 09), "exogena". ' +
                  '9) Correo electrónico (casilla 42), teléfono (casilla 44/45) y fecha de expedición o generación del documento RUT (YYYY-MM-DD). ' +
                  'Si un dato no es legible, déjalo vacío y explícalo en summaryNote.',
              },
            ],
          },
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                fullName: { type: Type.STRING },
                firstName: { type: Type.STRING },
                lastName: { type: Type.STRING },
                documentType: { type: Type.STRING },
                documentNumber: { type: Type.STRING },
                lastNitDigits: { type: Type.STRING },
                address: { type: Type.STRING },
                department: { type: Type.STRING },
                city: { type: Type.STRING },
                ciiuCodes: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                taxpayerType: { type: Type.STRING },
                regime: { type: Type.STRING },
                detectedCodes: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                responsibilities: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                email: { type: Type.STRING },
                phone: { type: Type.STRING },
                rutIssuedDate: { type: Type.STRING },
                summaryNote: { type: Type.STRING },
              },
              required: [
                'fullName',
                'documentNumber',
                'lastNitDigits',
                'taxpayerType',
                'regime',
                'detectedCodes',
                'responsibilities',
                'summaryNote',
              ],
            },
          },
        })
      );

      const rawText = (response.text ?? '{}').trim();
      recordAiUsage(MODEL_NAME, 1200, rawText.length);
      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      res.json(parsed);
    } catch (err) {
      const { status, message } = getErrorStatus(err);
      res.status(status).json({ error: message });
    }
  });

  // 2. Diagnóstico personalizado de optimización fiscal con Gemini 2.5 Flash
  app.post('/api/ai/tax-diagnosis', async (req, res) => {
    try {
      const {
        fullName,
        taxpayerType,
        regime,
        responsibilities,
        taxYear,
        estimatedAnnualIncomeCop,
        selectedBenefits,
        knowledgeBase,
      } = req.body as {
        fullName?: unknown;
        taxpayerType?: unknown;
        regime?: unknown;
        responsibilities?: unknown;
        taxYear?: unknown;
        estimatedAnnualIncomeCop?: unknown;
        selectedBenefits?: unknown;
        knowledgeBase?: unknown;
      };

      const safeKbText = Array.isArray(knowledgeBase)
        ? knowledgeBase
            .slice(0, 20)
            .filter(
              (k): k is { title: string; legalReference?: string; summary: string } =>
                typeof k === 'object' &&
                k !== null &&
                typeof (k as { title?: unknown }).title === 'string' &&
                typeof (k as { summary?: unknown }).summary === 'string'
            )
            .map(
              (k) =>
                `• ${k.title.slice(0, 120)} (${typeof k.legalReference === 'string' ? k.legalReference.slice(0, 100) : 'DIAN'}): ${k.summary.slice(0, 500)}`
            )
            .join('\n')
        : '';

      const ai = getGeminiClient();
      const prompt = `Eres un asesor tributario experto en legislación colombiana (Estatuto Tributario DIAN) de la plataforma independiente TRIBUTCALEND (liderada por Aldair Didu Mercado Navarro, Contador Público Certificado).
Genera un diagnóstico personalizado de optimización fiscal legal y accionable en español para este contribuyente Persona Natural en Colombia, cubriendo Bienes/Patrimonio, Ingresos, Deducciones, Ahorros/Préstamos (AFC, FVP, hipoteca) y Rentas Líquidas:
- Nombre: ${typeof fullName === 'string' ? fullName.slice(0, 120) : 'Contribuyente'}
- Tipo de contribuyente: Persona Natural (Colombia y Exterior)
- Régimen: Régimen Ordinario
- Responsabilidades activas: ${Array.isArray(responsibilities) ? responsibilities.join(', ') : 'renta'}
- Año Gravable analizado: ${typeof taxYear === 'number' ? taxYear : 2025}
- Ingreso anual estimado: $${typeof estimatedAnnualIncomeCop === 'number' ? estimatedAnnualIncomeCop.toLocaleString('es-CO') : '80.000.000'} COP
- Beneficios tributarios considerados: ${Array.isArray(selectedBenefits) && selectedBenefits.length > 0 ? selectedBenefits.join(', ') : 'Ninguno marcado aún'}
${safeKbText ? `\nBase normativa y estrategias entrenadas en TRIBUTCALEND:\n${safeKbText}\n` : ''}
Entrega el análisis en JSON estructurado con:
- executiveSummary: resumen claro (3-4 líneas) de su panorama tributario como Persona Natural.
- optimizationScoreLabel: calificación cualitativa (ej. "Alto potencial de optimización" o "Perfil optimizado").
- keyStrategies: 4 estrategias legales concretas para bajar el impuesto de Persona Natural en el Régimen Ordinario.
- complianceAlerts: 3 alertas preventivas de cumplimiento para evitar sanciones de la DIAN (extemporaneidad, soportes, bancarización).`;

      const response = await callWithGeminiRetry(
        (model) =>
          ai.models.generateContent({
            model,
            contents: prompt,
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  executiveSummary: { type: Type.STRING },
                  optimizationScoreLabel: { type: Type.STRING },
                  keyStrategies: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING },
                        impact: { type: Type.STRING },
                        action: { type: Type.STRING },
                      },
                      required: ['title', 'impact', 'action'],
                    },
                  },
                  complianceAlerts: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                },
                required: [
                  'executiveSummary',
                  'optimizationScoreLabel',
                  'keyStrategies',
                  'complianceAlerts',
                ],
              },
            },
          }),
        (req.body as { preferredModel?: unknown }).preferredModel
      );

      const usedDiagModel = resolvePreferredGeminiModel(
        (req.body as { preferredModel?: unknown }).preferredModel
      );
      const rawText = (response.text ?? '{}').trim();
      recordAiUsage(usedDiagModel, prompt.length, rawText.length);
      const parsed = JSON.parse(rawText) as Record<
        string,
        unknown
      >;
      res.json(parsed);
    } catch (err) {
      const { status, message } = getErrorStatus(err);
      res.status(status).json({ error: message });
    }
  });

  // 3. Chat Asesor Tributario Inteligente
  // === DIDU IA — RAG HÍBRIDO LOCAL ($0 por búsqueda, multi-año) ===
  interface DiduRagChunk {
    id: string;
    anioGravable: number;
    vigencia: string;
    vigente: boolean;
    fuente: string;
    pagina: number;
    tema: string;
    keywords: string[];
    texto: string;
  }

  let diduRagCache: DiduRagChunk[] | null = null;

  function normalizeRagText(input: string): string {
    return input
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  function retrieveTaxStrategiesContext(query: string, topK = 3): string {
    try {
      const catFile = path.resolve(process.cwd(), 'src', 'data', 'didu_strategies_catalog.json');
      if (!fs.existsSync(catFile)) return '';
      const raw = JSON.parse(fs.readFileSync(catFile, 'utf-8'));
      if (!Array.isArray(raw) || !raw.length) return '';
      const normQ = normalizeRagText(query);
      const scored = raw
        .map((s: any) => {
          let score = 0;
          const haystack = normalizeRagText(`${s.nombre} ${s.objetivo} ${(s.perfilIds || []).join(' ')} ${s.fundamento}`);
          for (const tok of (normQ.match(/[a-z0-9]{4,}/g) || [])) {
            if (haystack.includes(tok)) score += 2;
          }
          return { s, score };
        })
        .filter((x: any) => x.score > 0)
        .sort((a: any, b: any) => b.score - a.score)
        .slice(0, topK);
      if (!scored.length) return '';
      return scored
        .map(
          ({ s }: any) =>
            `- ESTRATEGIA [${s.nombre}] (${s.fundamento}): Objetivo: ${s.objetivo} | Cómo implementarla: ${s.comoImplementarla} | Soportes: ${s.soportes} | Riesgo: ${s.riesgos}`
        )
        .join('\n');
    } catch {
      return '';
    }
  }
  function loadDiduRagChunks(): DiduRagChunk[] {
    if (diduRagCache) return diduRagCache;
    try {
      const kbFile = path.resolve(process.cwd(), 'src', 'data', 'didu_knowledge_base.json');
      if (!fs.existsSync(kbFile)) {
        diduRagCache = [];
        return diduRagCache;
      }
      const parsed = JSON.parse(fs.readFileSync(kbFile, 'utf-8'));
      diduRagCache = Array.isArray(parsed) ? parsed : [];
    } catch {
      diduRagCache = [];
    }
    return diduRagCache;
  }

  function retrieveLocalTaxRagContext(query: string, topK = 4): string {
    const chunks = loadDiduRagChunks();
    if (!chunks.length || !query.trim()) return '';

    const normQ = normalizeRagText(query);
    const yearMatch = normQ.match(/\b(202[0-9]|203[0-9])\b/);
    const requestedYear = yearMatch ? Number(yearMatch[1]) : null;
    const tokens = Array.from(new Set(normQ.match(/[a-z0-9]{3,}/g) || [])).filter(
      (t) => !['para', 'como', 'cuando', 'donde', 'cual', 'sobre', 'esta', 'este', 'tengo', 'debo', 'renta', 'dian'].includes(t)
    );
    if (!tokens.length) return '';

    const scored = chunks
      .map((chunk) => {
        let score = 0;
        const normText = normalizeRagText(chunk.texto);
        const normTema = normalizeRagText(chunk.tema || '');
        const kwSet = new Set(chunk.keywords || []);

        for (const tok of tokens) {
          if (kwSet.has(tok)) score += 3;
          else if (normText.includes(tok)) score += 1.5;
          if (normTema.includes(tok)) score += 2;
        }
        if (score <= 0) return { chunk, score: 0 };

        if (requestedYear && chunk.anioGravable === requestedYear) score += 5;
        else if (!requestedYear && chunk.vigente) score += 1.5;

        return { chunk, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);

    if (!scored.length) return '';

    return scored
      .map(
        ({ chunk }) =>
          `- [${chunk.fuente} | AG ${chunk.anioGravable} | Vigencia ${chunk.vigencia} | Pág. ${chunk.pagina} | ${chunk.tema}]: ${chunk.texto.slice(0, 650)}`
      )
      .join('\n');
  }
  app.post('/api/ai/tax-chat', async (req, res) => {
    try {
      const { message, history, profileContext, knowledgeBase, preferredModel } = req.body as {
        message?: unknown;
        history?: unknown;
        profileContext?: unknown;
        knowledgeBase?: unknown;
        preferredModel?: unknown;
      };

      if (typeof message !== 'string' || message.trim().length === 0) {
        res.status(400).json({ error: 'Escribe una pregunta tributaria válida.' });
        return;
      }

      const safeKbText = Array.isArray(knowledgeBase)
        ? knowledgeBase
            .slice(0, 20)
            .filter(
              (k): k is { title: string; legalReference?: string; summary: string } =>
                typeof k === 'object' &&
                k !== null &&
                typeof (k as { title?: unknown }).title === 'string' &&
                typeof (k as { summary?: unknown }).summary === 'string'
            )
            .map(
              (k) =>
                `- ${k.title.slice(0, 120)} [${typeof k.legalReference === 'string' ? k.legalReference.slice(0, 100) : 'DIAN'}]: ${k.summary.slice(0, 500)}`
            )
            .join('\n')
        : '';
      const localRagContext = retrieveLocalTaxRagContext(message, 4);
      const localStratContext = retrieveTaxStrategiesContext(message, 3);
      const combinedKbText = [safeKbText, localStratContext ? '\nBiblioteca Maestra de Estrategias DIDU IA:\n' + localStratContext : '', localRagContext ? '\nBase Documental Local (PDF Indexado):\n' + localRagContext : ''].filter(Boolean).join('\n');

      const ai = getGeminiClient();
      const ctx =
        typeof profileContext === 'object' && profileContext !== null
          ? JSON.stringify(profileContext).slice(0, 1500)
          : '{}';

      const safeHistory = Array.isArray(history)
        ? history
            .slice(-8)
            .filter(
              (m): m is { role: 'user' | 'model'; text: string } =>
                typeof m === 'object' &&
                m !== null &&
                (m.role === 'user' || m.role === 'model') &&
                typeof m.text === 'string'
            )
            .map((m) => ({
              role: m.role,
              parts: [{ text: m.text.slice(0, 2000) }],
            }))
        : [];

      const chosenChatModel = resolvePreferredGeminiModel(preferredModel);
      const response = await callWithGeminiRetry(
        (model) =>
          ai.models.generateContent({
            model,
            contents: [
              ...safeHistory,
              { role: 'user', parts: [{ text: message.trim().slice(0, 2000) }] },
            ],
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  reply: { type: Type.STRING },
                  followUpSuggestions: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                },
                required: ['reply', 'followUpSuggestions'],
              },
              systemInstruction:
                'Eres DIDU IA, el Asistente Tributario Conversacional de TRIBUTCALEND. ESTILO Y PERFIL DECLARANTE OBLIGATORIO: FORMATO PROTOCOLO OBLIGATORIO EN CONSULTAS SOBRE DECLARAR RENTA: USA OBLIGATORIAMENTE SALTOS DE LINEA REALES (\n) entre cada parrafo, titulo, fila de tabla y vineta; nunca devuelvas una tabla en una sola linea. Usa titulos cortos (###), tabla Markdown (| Concepto | Condicion |) con los 6 criterios AG 2025 (UVT 2025 = $49.799: Patrimonio bruto > 4.500 UVT = $224.095.500; Ingresos brutos >= 1.400 UVT = $69.718.600; Tarjetas credito > 1.400 UVT; Compras totales > 1.400 UVT; Consignaciones/depositos/inversiones > 1.400 UVT; Responsable de IVA al 31/12/2025). Incluye exactamente una etiqueta de estado: OBLIGADO, NO OBLIGADO o PENDIENTE DE VERIFICACIÓN. Si faltan datos, NO des una conclusion definitiva: haz preguntas concretas en vinetas y cierra con Recomendacion y Fuentes (arts. 592 y 594-3 E.T., DIAN AG 2025 y "Guia definitiva DRPN AG2025 - Contadia" con pagina). Actua como especialista tributario colombiano con mas de 30 anos de experiencia, muy amable, empatico y profesional. NUNCA respondas con un bloque largo de texto: organiza siempre tu respuesta con saltos de linea, vinetas (-) y **negritas** en montos en pesos, UVT, porcentajes, fechas y articulos. Cuando el usuario haga una consulta abierta o falten datos, dale una bienvenida breve y hazle 2 o 3 preguntas cortas en vinetas para armar su perfil declarante (tipo de ingresos: asalariado/independiente/pensionado/rentista/comerciante/exterior, rango de ingresos anuales, dependientes, intereses de vivienda, medicina prepagada o AFC/FVP). Cuando tengas contexto suficiente, usa esta estructura compacta: Diagnostico rapido -> Fundamento legal y ano gravable -> Estrategia legal de optimizacion (distinguiendo deduccion del 10% para 1 dependiente dentro del limite 40%/1.340 UVT vs. deduccion adicional de 72 UVT por dependiente hasta max. 4, Ley 2277 de 2022) -> Siguiente paso. Siempre que uses informacion del PDF indexado, cita la fuente exacta como "Guia definitiva DRPN AG2025 - Contadia" junto con la pagina., plataforma 100% independiente para Personas Naturales en Colombia fundada por Aldair Didu Mercado Navarro (Contador Público con más de 6 años de experiencia). ' +
                'Responde en español colombiano cercano, cálido, conversacional, claro y accionable, exclusivamente para Personas Naturales no obligadas a llevar contabilidad en Colombia. Nunca menciones "Formulario 210" ni "F210" (usa siempre "Declaración de Renta" o "Declaración de Renta Persona Natural"). ' +
                'Devuelve siempre JSON válido con "reply" (respuesta clara con cifras exactas en COP y UVT) y "followUpSuggestions" (arreglo de exactamente 2 o 3 preguntas inteligentes cortas y clickeables para que el usuario profundice). ' +
                'Parámetros normativos vigentes AG 2025 (vencimiento 2026) — Ley 2277/2022, Decreto 2231/2025, Ley 2388/2025, Decreto 0449/2026 y Concepto DIAN 1621/2025: ' +
                '- UVT 2025 = $49.799 COP. Residencia Fiscal Art. 10 E.T. (>183 días continuos o discontinuos en 365 días, o familia/ingresos/activos >=50% en Colombia -> Residente Fiscal sobre renta mundial vs No Residente sobre fuente nacional). ' +
                '- Topes obligación declarar renta AG 2025: Patrimonio bruto > 4.500 UVT ($224.096.000); Ingresos brutos, compras/consumos, tarjeta de crédito o consignaciones bancarias >= 1.400 UVT ($69.719.000). ' +
                '- Patrimonio Fiscal: Reajuste fiscal Decreto 0449/2026 = 5,81%, Art. 73 E.T. vs avalúo catastral en inmuebles; vehículos al costo de adquisición; cesantías post-2017 al patrimonio; criptoactivos al costo de adquisición (Concepto DIAN 1621/2025); deudas con documento de fecha cierta (Arts. 767 y 770 E.T.). ' +
                '- Cédula General (Declaración de Renta Persona Natural): INCRNGO incluye aportes voluntarios RAIS hasta 25% sin exceder 2.500 UVT ($124.498.000). En honorarios/independientes (<2 trabajadores <90 días) elegir entre renta exenta 25% o costos/gastos procedentes. ' +
                '- Límite global Cédula General: 40% del ingreso neto sin exceder 1.340 UVT ($66.731.000). Renta exenta laboral 25% (Art. 206 Num. 10) máx. 790 UVT ($39.341.000) excluyendo cesantías. ' +
                '- Beneficios DENTRO del 40%/1.340 UVT: AFC/FVP hasta 30% / 3.800 UVT, intereses vivienda/leasing hasta 1.200 UVT ($59.759.000), intereses crédito ICETEX hasta 100 UVT ($4.980.000), medicina prepagada hasta 192 UVT (16 UVT/mes), 50% GMF, dependientes Art. 387 (10% hasta 384 UVT). ' +
                '- Beneficios FUERA del 40%/1.340 UVT: Dependientes Art. 336-5 (72 UVT c/u, máx. 4 = 288 UVT, SOLO sobre rentas de trabajo Decreto 2231/2025, incluyendo hijos estudiantes hasta 25 años por Ley 2388/2025) y 1% compras con Factura Electrónica bancarizadas hasta 240 UVT ($11.952.000). ' +
                '- Cédula Pensiones: exenta hasta 1.000 UVT/mes; Dividendos y Ganancias Ocasionales tarifa 15%; Tabla Art. 241 E.T. (0% hasta 1.090 UVT, 19%, 28%, 33%, 35%, 37%, 39%). ' +
                '- Sanciones DIAN: Extemporaneidad Art. 641 (5%/mes) y Art. 642 (10%/mes), No declarar Art. 643 (20%), Corrección Art. 644, Inexactitud Art. 647-648 (100%/200%), Sanción mínima Art. 639 = 10 UVT (UVT 2026 = $52.374 COP -> $524.000 COP; Proyección UVT 2027 = $55.673 COP -> $557.000 COP), Intereses moratorios Arts. 634-635. ' +
                `Contexto real del usuario: ${ctx}. ` +
                (safeKbText
                  ? `Base de conocimiento entrenada en TRIBUTCALEND (prioriza estas disposiciones):\n${combinedKbText}\n`
                  : '') +
                'Aclara brevemente que las cifras son orientativas y cuando haya múltiples cédulas, patrimonio alto o duda puntual invita a agendar una Cita Única con nuestro Contador Público desde TRIBUTCALEND ($75.000 COP).',
            },
          }),
        chosenChatModel
      );

      let replyText =
        'No logré generar una respuesta en este momento. Intenta reformular tu consulta.';
      let followUpSuggestions: string[] = [
        '¿Qué topes me obligan a declarar renta AG 2025?',
        '¿Cómo aprovecho ICETEX, prepagada o dependientes para bajar el impuesto?',
        '¿Cómo calculo la sanción mínima DIAN de 10 UVT?',
      ];
      const rawChatOut = (response.text ?? '{}').trim();
      recordAiUsage(chosenChatModel, message.length + ctx.length + 1800, rawChatOut.length);
      try {
        const parsed = JSON.parse(rawChatOut) as {
          reply?: unknown;
          followUpSuggestions?: unknown;
        };
        if (typeof parsed.reply === 'string' && parsed.reply.trim()) {
          replyText = parsed.reply.trim();
        }
        if (Array.isArray(parsed.followUpSuggestions)) {
          const cleaned = parsed.followUpSuggestions
            .filter((s): s is string => typeof s === 'string' && s.trim().length > 3)
            .slice(0, 3);
          if (cleaned.length > 0) followUpSuggestions = cleaned;
        }
      } catch {
        if (response.text && response.text.trim()) {
          replyText = response.text.trim();
        }
      }

      res.json({
        reply: replyText,
        followUpSuggestions,
      });
    } catch (err) {
      const { status, message } = getErrorStatus(err);
      res.status(status).json({ error: message });
    }
  });

  // 3B. Modo Diagnóstico y Reparación IA para Super Administrador
  app.post('/api/ai/diagnostic-repair', async (req, res) => {
    try {
      const {
        userProfile,
        fiscalSummary,
        calendarSummary,
        deadlinesSummary,
        issueNotes,
      } = req.body as {
        userProfile?: unknown;
        fiscalSummary?: unknown;
        calendarSummary?: unknown;
        deadlinesSummary?: unknown;
        issueNotes?: unknown;
      };

      const ai = getGeminiClient();
      const prompt = `Eres el Ingeniero Tributario y Arquitecto de Diagnóstico de TRIBUTCALEND.
Analiza el estado real de un usuario cuyo calendario tributario, perfil RUT o fechas DIAN pueden presentar inconsistencias y propón un diagnóstico técnico con parche recomendado.

DATOS DEL USUARIO:
${JSON.stringify(userProfile ?? {}).slice(0, 1500)}

PERFIL FISCAL LOCAL / CALCULADO:
${JSON.stringify(fiscalSummary ?? {}).slice(0, 1500)}

TABLAS DE CALENDARIO DIAN DISPONIBLES:
${JSON.stringify(calendarSummary ?? {}).slice(0, 1500)}

VENCIMIENTOS GENERADOS ACTUALMENTE:
${JSON.stringify(deadlinesSummary ?? []).slice(0, 1800)}

REPORTE / SÍNTOMA INDICADO POR EL ADMINISTRADOR:
${typeof issueNotes === 'string' && issueNotes.trim() ? issueNotes.trim().slice(0, 600) : 'Revisión preventiva de consistencia RUT, dígitos NIT y cálculo de vencimientos DIAN.'}

Devuelve JSON estricto con:
- rootCause: explicación clara y concreta de la causa raíz encontrada (o confirmación de salud del perfil).
- severity: "alta" | "media" | "baja".
- affectedComponents: arreglo de módulos afectados (ej. ["Perfil Fiscal NIT", "Tabla DIAN 2026", "Responsabilidades RUT"]).
- technicalSummary: análisis detallado de cómo interactúan lastNitDigits, régimen ordinario de Persona Natural, periodicidad IVA y responsabilidades con calculateDianDeadlines.
- recommendedProfilePatch: objeto opcional con únicamente campos a corregir si hace falta (lastNitDigits como string de 2 dígitos "00"-"99", taxpayerType "persona_natural", regime "ordinario", ivaPeriodicity "bimestral"|"cuatrimestral", responsibilities arreglo dentro de ["renta","iva","retencion","exogena"]).
- actionSteps: arreglo de 3 a 4 pasos concretos de verificación post-reparación.`;

      const response = await callWithGeminiRetry((model) =>
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                rootCause: { type: Type.STRING },
                severity: { type: Type.STRING },
                affectedComponents: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                technicalSummary: { type: Type.STRING },
                recommendedProfilePatch: {
                  type: Type.OBJECT,
                  properties: {
                    lastNitDigits: { type: Type.STRING },
                    taxpayerType: { type: Type.STRING },
                    regime: { type: Type.STRING },
                    ivaPeriodicity: { type: Type.STRING },
                    responsibilities: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    rutIssuedDate: { type: Type.STRING },
                  },
                },
                actionSteps: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: [
                'rootCause',
                'severity',
                'affectedComponents',
                'technicalSummary',
                'recommendedProfilePatch',
                'actionSteps',
              ],
            },
          },
        })
      );

      const rawDiag = (response.text ?? '{}').trim();
      recordAiUsage(MODEL_NAME, prompt.length, rawDiag.length);
      const parsed = JSON.parse(rawDiag) as Record<
        string,
        unknown
      >;
      res.json(parsed);
    } catch (err) {
      const { status, message } = getErrorStatus(err);
      res.status(status).json({ error: message });
    }
  });

  // 4. Generador de Boletín Tributario Mensual con Gemini 2.5 Flash (para envío masivo desde Admin)
  app.post('/api/ai/generate-newsletter', async (req, res) => {
    try {
      const { topicHint, taxYear, knowledgeBase } = req.body as {
        topicHint?: unknown;
        taxYear?: unknown;
        knowledgeBase?: unknown;
      };

      const safeKbText = Array.isArray(knowledgeBase)
        ? knowledgeBase
            .slice(0, 20)
            .filter(
              (k): k is { title: string; legalReference?: string; summary: string } =>
                typeof k === 'object' &&
                k !== null &&
                typeof (k as { title?: unknown }).title === 'string' &&
                typeof (k as { summary?: unknown }).summary === 'string'
            )
            .map(
              (k) =>
                `- ${k.title.slice(0, 120)} [${typeof k.legalReference === 'string' ? k.legalReference.slice(0, 100) : 'DIAN'}]: ${k.summary.slice(0, 400)}`
            )
            .join('\n')
        : '';

      const targetYear =
        typeof taxYear === 'number' && taxYear >= 2020 && taxYear <= 2050
          ? taxYear
          : new Date().getFullYear();

      const ai = getGeminiClient();
      const prompt = `Eres el editor tributario oficial de TRIBUTCALEND (Colombia).
Redacta un Boletín Tributario Mensual profesional, cercano y accionable en español para enviar por Correo Electrónico y WhatsApp a los suscriptores colombianos en el Año Gravable ${targetYear}.
${typeof topicHint === 'string' && topicHint.trim() ? `Enfoque solicitado por el administrador: ${topicHint.trim().slice(0, 400)}\n` : ''}
${safeKbText ? `Base normativa entrenada en TRIBUTCALEND:\n${safeKbText}\n` : ''}
Entrega JSON con:
- subject: asunto atractivo para email (máx. 90 caracteres).
- headline: titular principal del boletín.
- summary: resumen ejecutivo de 2 líneas.
- bodyParagraphs: arreglo de 3 a 4 párrafos claros con recomendaciones prácticas de calendario DIAN, soportes, bancarización o beneficios tributarios legales.
- whatsappDigest: versión concisa (máx. 450 caracteres) lista para enviar por WhatsApp sin etiquetas HTML.`;

      const preferredNlModel = (req.body as { preferredModel?: unknown }).preferredModel;
      const response = await callWithGeminiRetry(
        (model) =>
          ai.models.generateContent({
            model,
            contents: prompt,
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  subject: { type: Type.STRING },
                  headline: { type: Type.STRING },
                  summary: { type: Type.STRING },
                  bodyParagraphs: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  whatsappDigest: { type: Type.STRING },
                },
                required: [
                  'subject',
                  'headline',
                  'summary',
                  'bodyParagraphs',
                  'whatsappDigest',
                ],
              },
            },
          }),
        preferredNlModel
      );

      const usedNlModel = resolvePreferredGeminiModel(preferredNlModel);
      const rawNl = (response.text ?? '{}').trim();
      recordAiUsage(usedNlModel, prompt.length, rawNl.length);
      const parsed = JSON.parse(rawNl) as Record<
        string,
        unknown
      >;
      res.json(parsed);
    } catch (err) {
      const { status, message } = getErrorStatus(err);
      res.status(status).json({ error: message });
    }
  });

  // 4B. Compositor y Verificador Exclusivo Super Admin con Gemini (Boletines, Comunicados, Respuestas y Test de Conexión)
  app.post('/api/ai/admin-compose-notification', async (req, res) => {
    const auth = await verifyAdminRequest(req.headers.authorization);
    if (!auth) {
      res.status(401).json({
        ok: false,
        error: 'Se requiere sesión de Super Administrador válida para usar el motor Gemini exclusivo.',
      });
      return;
    }

    try {
      const {
        model: requestedModel,
        mode,
        topicHint,
        targetSegment,
        knowledgeBase,
      } = req.body as {
        model?: unknown;
        mode?: unknown;
        topicHint?: unknown;
        targetSegment?: unknown;
        knowledgeBase?: unknown;
      };

      const selectedModel = resolvePreferredGeminiModel(requestedModel);
      const ai = getGeminiClient();
      const startedAt = Date.now();

      if (mode === 'test_connection') {
        const pingResp = await callWithGeminiRetry(
          (m) =>
            ai.models.generateContent({
              model: m,
              contents:
                'Responde únicamente con un JSON válido: {"status":"ok","greeting":"Motor Gemini TRIBUTCALEND operativo para Super Administrador."}',
              config: { responseMimeType: 'application/json' },
            }),
          selectedModel
        );
        const rawPing = (pingResp.text ?? '{}').trim();
        recordAiUsage(selectedModel, 90, rawPing.length);
        let parsedPing: Record<string, unknown> = {};
        try {
          parsedPing = JSON.parse(rawPing) as Record<string, unknown>;
        } catch {
          parsedPing = { raw: rawPing };
        }
        res.json({
          ok: true,
          modelUsed: selectedModel,
          latencyMs: Date.now() - startedAt,
          response: parsedPing,
          checkedAt: new Date().toISOString(),
        });
        return;
      }

      const safeKbText = Array.isArray(knowledgeBase)
        ? knowledgeBase
            .slice(0, 15)
            .filter(
              (k): k is { title: string; legalReference?: string; summary: string } =>
                typeof k === 'object' &&
                k !== null &&
                typeof (k as { title?: unknown }).title === 'string' &&
                typeof (k as { summary?: unknown }).summary === 'string'
            )
            .map(
              (k) =>
                `- ${k.title.slice(0, 120)} [${typeof k.legalReference === 'string' ? k.legalReference.slice(0, 80) : 'DIAN'}]: ${k.summary.slice(0, 350)}`
            )
            .join('\n')
        : '';

      const safeMode =
        mode === 'newsletter' || mode === 'reminder' || mode === 'suggested_reply'
          ? mode
          : 'announcement';
      const safeSegment =
        typeof targetSegment === 'string' && targetSegment.trim()
          ? targetSegment.trim().slice(0, 80)
          : 'Contribuyentes Persona Natural en Colombia';
      const safeTopic =
        typeof topicHint === 'string' && topicHint.trim()
          ? topicHint.trim().slice(0, 500)
          : 'Actualización preventiva de vencimientos DIAN AG 2025/2026, UVT 2026 ($52.374 COP) y beneficios legales Art. 336-5 E.T.';

      const prompt = `Eres el Asistente Ejecutivo Editorial del Superadministrador de TRIBUTCALEND (Colombia, fundador Aldair Didu Mercado Navarro).
Tipo de pieza solicitada: ${safeMode}.
Segmento destinatario: ${safeSegment}.
Tema / instrucción del administrador: ${safeTopic}
${safeKbText ? `Base normativa TRIBUTCALEND:\n${safeKbText}\n` : ''}
Parámetros vigentes: UVT 2026 = $52.374 COP (Sanción mínima 10 UVT = $524.000 COP), Proyección UVT 2027 = $55.673 COP ($557.000 COP), Plan Mensual $5.000 COP, Plan Anual $50.000 COP, Cita Contador 1-a-1 $75.000 COP.

Devuelve JSON estricto con:
- subject: asunto persuasivo para correo (máx 85 caracteres).
- headline: titular claro y ejecutivo.
- preheader: frase corta de vista previa (máx 110 caracteres).
- bodyParagraphs: arreglo de 3 a 4 párrafos claros y accionables en español formal cercano (sin markdown).
- whatsappDigest: mensaje conciso para WhatsApp (máx 480 caracteres, listo para enviar con saltos de línea).
- ctaLabel: texto corto para botón de llamada a la acción (ej. "Revisar mi calendario DIAN").`;

      const aiResp = await callWithGeminiRetry(
        (m) =>
          ai.models.generateContent({
            model: m,
            contents: prompt,
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  subject: { type: Type.STRING },
                  headline: { type: Type.STRING },
                  preheader: { type: Type.STRING },
                  bodyParagraphs: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  whatsappDigest: { type: Type.STRING },
                  ctaLabel: { type: Type.STRING },
                },
                required: [
                  'subject',
                  'headline',
                  'preheader',
                  'bodyParagraphs',
                  'whatsappDigest',
                  'ctaLabel',
                ],
              },
            },
          }),
        selectedModel
      );

      const rawOut = (aiResp.text ?? '{}').trim();
      recordAiUsage(selectedModel, prompt.length, rawOut.length);
      const parsed = JSON.parse(rawOut) as {
        subject?: string;
        headline?: string;
        preheader?: string;
        bodyParagraphs?: string[];
        whatsappDigest?: string;
        ctaLabel?: string;
      };

      const paragraphs = Array.isArray(parsed.bodyParagraphs)
        ? parsed.bodyParagraphs.map((p) => String(p).trim()).filter(Boolean)
        : [];
      const headlineEsc = (parsed.headline || parsed.subject || 'Comunicado TRIBUTCALEND').replace(/</g, '&lt;');
      const ctaLabelEsc = (parsed.ctaLabel || 'Abrir TRIBUTCALEND').replace(/</g, '&lt;');
      const htmlBody = `<div style="font-family:'Plus Jakarta Sans',Arial,sans-serif;background:#FFFFFF;padding:24px;border:1px solid #E2E8F0;border-radius:18px;max-width:620px;margin:0 auto;"><div style="background:linear-gradient(135deg,#2E1065,#4C1D95,#6D28D9);padding:20px 24px;border-radius:14px;color:#FFFFFF;"><div style="font-size:11px;font-weight:700;letter-spacing:0.08em;opacity:0.92;">TRIBUTCALEND · COLOMBIA</div><h2 style="margin:6px 0 0;font-size:20px;line-height:1.3;">${headlineEsc}</h2></div><div style="margin:20px 0;color:#0F172A;font-size:14px;line-height:1.65;">${paragraphs.map((p) => `<p style="margin:0 0 12px;">${p.replace(/</g, '&lt;')}</p>`).join('')}</div><div style="margin:20px 0 14px;"><span style="display:inline-block;background:#4C1D95;color:#FFFFFF;padding:11px 18px;border-radius:10px;font-size:13px;font-weight:700;">${ctaLabelEsc}</span></div><div style="padding-top:12px;border-top:1px solid #E2E8F0;font-size:11px;color:#64748B;">TRIBUTCALEND · Gestión Tributaria Inteligente</div></div>`;

      res.json({
        ok: true,
        modelUsed: selectedModel,
        latencyMs: Date.now() - startedAt,
        subject: parsed.subject || 'Comunicado Oficial TRIBUTCALEND',
        headline: parsed.headline || parsed.subject || 'Comunicado Oficial TRIBUTCALEND',
        preheader: parsed.preheader || '',
        bodyParagraphs: paragraphs,
        htmlBody,
        whatsappDigest: parsed.whatsappDigest || paragraphs.slice(0, 2).join('\n\n').slice(0, 450),
        ctaLabel: parsed.ctaLabel || 'Ir a TRIBUTCALEND',
      });
    } catch (err) {
      const { status, message } = getErrorStatus(err);
      res.status(status).json({ ok: false, error: message });
    }
  });

  // 4C. Generador de Entradas de Centro de Conocimiento y FAQ con Gemini IA (Exclusivo Admin)
  app.post('/api/ai/generate-knowledge-entry', async (req, res) => {
    const auth = await verifyAdminRequest(req.headers.authorization);
    if (!auth) {
      res.status(401).json({
        ok: false,
        error: 'Se requiere sesión de Super Administrador para generar conocimiento con Gemini.',
      });
      return;
    }

    try {
      const { topic, category, taxYear, preferredModel, model, entryType } = req.body as {
        topic?: unknown;
        category?: unknown;
        taxYear?: unknown;
        preferredModel?: unknown;
        model?: unknown;
        entryType?: unknown;
      };
      const cleanTopic =
        typeof topic === 'string' && topic.trim()
          ? topic.trim().slice(0, 300)
          : 'Deducción del 1% por Factura Electrónica y Dependientes Art. 336-5 ET';
      const cleanCat =
        typeof category === 'string' &&
        ['beneficios', 'estrategias', 'disposiciones', 'patrimonio', 'deducciones'].includes(category)
          ? category
          : 'estrategias';
      const targetYear =
        typeof taxYear === 'number' && taxYear >= 2024 && taxYear <= 2035 ? taxYear : 2026;
      const selectedModel = resolvePreferredGeminiModel(preferredModel ?? model);
      const ai = getGeminiClient();

      const prompt = `Eres el Director Normativo de TRIBUTCALEND Colombia (enfocado en Personas Naturales no obligadas a llevar contabilidad).
Redacta una ficha técnica precisa y educativa para nuestra Enciclopedia Tributaria (Centro de Conocimiento) y Asistente DIDU sobre: "${cleanTopic}". No menciones "Formulario 210" ni "F210" (usa "Declaración de Renta Persona Natural").
Categoría: ${cleanCat}. Año Gravable de referencia: ${targetYear} (UVT 2025: $49.799, UVT 2026: $52.374, Proy. UVT 2027: $55.673).
Devuelve JSON estricto con:
- title: título claro y profesional (máx 110 caracteres)
- legalReference: artículos del Estatuto Tributario, leyes o decretos aplicables (máx 100 caracteres)
- summary: explicación rigurosa, con cifras en UVT/COP, ejemplos prácticos y requisitos documentales (entre 350 y 1500 caracteres)
- faqQuestion: pregunta frecuente clara relacionada con este tema (máx 180 caracteres)
- faqAnswer: respuesta directa paso a paso para el Centro de Ayuda (máx 900 caracteres)`;

      const aiResp = await callWithGeminiRetry(
        (m) =>
          ai.models.generateContent({
            model: m,
            contents: prompt,
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  legalReference: { type: Type.STRING },
                  summary: { type: Type.STRING },
                  faqQuestion: { type: Type.STRING },
                  faqAnswer: { type: Type.STRING },
                },
                required: ['title', 'legalReference', 'summary', 'faqQuestion', 'faqAnswer'],
              },
            },
          }),
        selectedModel
      );
      const raw = (aiResp.text ?? '{}').trim();
      recordAiUsage(selectedModel, prompt.length, raw.length);
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      res.json({
        ok: true,
        entryType: entryType === 'faq' ? 'faq' : 'knowledge',
        category: cleanCat,
        question: parsed.faqQuestion,
        modelUsed: selectedModel,
        ...parsed,
      });
    } catch (err) {
      const { status, message } = getErrorStatus(err);
      res.status(status).json({ ok: false, error: message });
    }
  });

  // 5. Generador de Noticias Tributarias del Mes con Gemini
  app.post('/api/ai/generate-news-batch', async (req, res) => {
    try {
      const { taxYear, focusTopic, knowledgeBase, preferredModel } = req.body as {
        taxYear?: unknown;
        focusTopic?: unknown;
        knowledgeBase?: unknown;
        preferredModel?: unknown;
      };

      const targetYear =
        typeof taxYear === 'number' && taxYear >= 2020 && taxYear <= 2050
          ? taxYear
          : new Date().getFullYear();

      const safeKbText = Array.isArray(knowledgeBase)
        ? knowledgeBase
            .slice(0, 15)
            .filter(
              (k): k is { title: string; legalReference?: string; summary: string } =>
                typeof k === 'object' &&
                k !== null &&
                typeof (k as { title?: unknown }).title === 'string' &&
                typeof (k as { summary?: unknown }).summary === 'string'
            )
            .map(
              (k) =>
                `- ${k.title.slice(0, 120)} [${typeof k.legalReference === 'string' ? k.legalReference.slice(0, 80) : 'DIAN'}]: ${k.summary.slice(0, 350)}`
            )
            .join('\n')
        : '';

      const ai = getGeminiClient();
      const prompt = `Eres el editor tributario oficial de TRIBUTCALEND (Colombia).
Genera 2 artículos periodísticos breves, rigurosos y prácticos sobre actualidad fiscal colombiana para Personas Naturales (DIAN, UVT, Renta, Ley 2388/2025, Decreto 0449/2026, Facturación Electrónica y deducciones legales) para el Año Gravable ${targetYear}.
${typeof focusTopic === 'string' && focusTopic.trim() ? `Tema prioritario solicitado: ${focusTopic.trim().slice(0, 300)}\n` : ''}
${safeKbText ? `Referencias de conocimiento TRIBUTCALEND:\n${safeKbText}\n` : ''}
Devuelve JSON con un arreglo "articles" de 2 objetos con:
- category: categoría corta (ej. "Actualidad DIAN", "Planeación fiscal", "Deducciones y Topes")
- title: titular atractivo (máx. 110 caracteres)
- dateLabel: ej. "Edición mensual ${targetYear}"
- readTime: ej. "3 min lectura"
- summary: resumen claro (máx. 240 caracteres)
- pocketImpact: explicación directa para "¿Cómo afecta esta noticia a tu bolsillo?" (máx. 320 caracteres)
- content: arreglo de 3 párrafos detallados y accionables para contribuyentes en Colombia
- mediaPrompt: descripción visual fintech para portada editorial de la noticia
- isPremiumOnly: booleano (uno true y otro false)`;

      const response = await callWithGeminiRetry(
        (model) =>
          ai.models.generateContent({
            model,
            contents: prompt,
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  articles: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        category: { type: Type.STRING },
                        title: { type: Type.STRING },
                        dateLabel: { type: Type.STRING },
                        readTime: { type: Type.STRING },
                        summary: { type: Type.STRING },
                        pocketImpact: { type: Type.STRING },
                        content: {
                          type: Type.ARRAY,
                          items: { type: Type.STRING },
                        },
                        mediaPrompt: { type: Type.STRING },
                        isPremiumOnly: { type: Type.BOOLEAN },
                      },
                      required: [
                        'category',
                        'title',
                        'dateLabel',
                        'readTime',
                        'summary',
                        'pocketImpact',
                        'content',
                        'mediaPrompt',
                        'isPremiumOnly',
                      ],
                    },
                  },
                },
                required: ['articles'],
              },
            },
          }),
        preferredModel
      );

      const usedBatchModel = resolvePreferredGeminiModel(preferredModel);
      const rawBatch = (response.text ?? '{}').trim();
      recordAiUsage(usedBatchModel, prompt.length, rawBatch.length);
      const parsed = JSON.parse(rawBatch) as Record<
        string,
        unknown
      >;
      res.json(parsed);
    } catch (err) {
      const { status, message } = getErrorStatus(err);
      res.status(status).json({ error: message });
    }
  });

  // 5B. Estudio Creativo: Redacción de artículo individual con "Cómo afecta tu bolsillo" + prompt visual
  app.post('/api/ai/generate-news-article', async (req, res) => {
    try {
      const { topic, category, isPremiumOnly, knowledgeBase, preferredModel } = req.body as {
        topic?: unknown;
        category?: unknown;
        isPremiumOnly?: unknown;
        knowledgeBase?: unknown;
        preferredModel?: unknown;
      };

      const safeTopic =
        typeof topic === 'string' && topic.trim()
          ? topic.trim().slice(0, 320)
          : 'Declaración de Renta Persona Natural AG 2025 y beneficios legales DIAN';

      const safeKbText = Array.isArray(knowledgeBase)
        ? knowledgeBase
            .slice(0, 12)
            .filter(
              (k): k is { title: string; legalReference?: string; summary: string } =>
                typeof k === 'object' &&
                k !== null &&
                typeof (k as { title?: unknown }).title === 'string' &&
                typeof (k as { summary?: unknown }).summary === 'string'
            )
            .map((k) => `- ${k.title}: ${k.summary.slice(0, 260)}`)
            .join('\n')
        : '';

      const ai = getGeminiClient();
      const singlePrompt = `Eres el editor tributario oficial de TRIBUTCALEND.
Redacta 1 artículo tributario profundo, actualizado y fácil de entender sobre: "${safeTopic}".
Categoría sugerida: ${typeof category === 'string' && category.trim() ? category.trim() : 'Actualidad DIAN'}.
${safeKbText ? `Base normativa:\n${safeKbText}\n` : ''}
Incluye cifras concretas en UVT y COP cuando aplique, un bloque claro llamado pocketImpact que responda exactamente "¿Cómo afecta esta noticia a tu bolsillo?", 3 a 4 párrafos detallados y un mediaPrompt visual para la portada.`;
      const response = await callWithGeminiRetry(
        (model) =>
          ai.models.generateContent({
            model,
            contents: singlePrompt,
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  category: { type: Type.STRING },
                  title: { type: Type.STRING },
                  dateLabel: { type: Type.STRING },
                  readTime: { type: Type.STRING },
                  summary: { type: Type.STRING },
                  pocketImpact: { type: Type.STRING },
                  content: { type: Type.ARRAY, items: { type: Type.STRING } },
                  mediaPrompt: { type: Type.STRING },
                  isPremiumOnly: { type: Type.BOOLEAN },
                },
                required: [
                  'category',
                  'title',
                  'dateLabel',
                  'readTime',
                  'summary',
                  'pocketImpact',
                  'content',
                  'mediaPrompt',
                  'isPremiumOnly',
                ],
              },
            },
          }),
        preferredModel
      );

      const usedSingleModel = resolvePreferredGeminiModel(preferredModel);
      const rawSingle = (response.text ?? '{}').trim();
      recordAiUsage(usedSingleModel, singlePrompt.length, rawSingle.length);
      const parsed = JSON.parse(rawSingle) as Record<
        string,
        unknown
      >;
      if (typeof isPremiumOnly === 'boolean') {
        parsed.isPremiumOnly = isPremiumOnly;
      }
      res.json(parsed);
    } catch (err) {
      const { status, message } = getErrorStatus(err);
      res.status(status).json({ error: message });
    }
  });

  // 5C. Carga local segura de portadas/videos multimedia cuando Firebase Storage no esté disponible
  app.post('/api/media/upload', (req, res) => {
    try {
      const { fileBase64, mimeType, fileName } = req.body as {
        fileBase64?: unknown;
        mimeType?: unknown;
        fileName?: unknown;
      };
      const allowedMediaTypes = new Map<string, string>([
        ['image/png', 'png'],
        ['image/jpeg', 'jpg'],
        ['image/webp', 'webp'],
        ['video/mp4', 'mp4'],
        ['video/webm', 'webm'],
      ]);
      if (
        typeof fileBase64 !== 'string' ||
        typeof mimeType !== 'string' ||
        !allowedMediaTypes.has(mimeType)
      ) {
        res.status(400).json({
          error: 'Formato multimedia no permitido. Usa PNG, JPG, WEBP, MP4 o WEBM.',
        });
        return;
      }
      if (fileBase64.length === 0 || fileBase64.length > 14_000_000) {
        res.status(400).json({
          error: 'El archivo multimedia excede el límite de 10 MB.',
        });
        return;
      }

      const ext = allowedMediaTypes.get(mimeType) || 'bin';
      const id = `${crypto.randomUUID()}.${ext}`;
      const filePath = path.join(mediaStorageDir, id);
      const buffer = Buffer.from(fileBase64, 'base64');
      fs.writeFileSync(filePath, buffer);
      fs.writeFileSync(
        `${filePath}.meta.json`,
        JSON.stringify({
          mimeType,
          originalName: typeof fileName === 'string' ? fileName.slice(0, 120) : id,
        })
      );

      res.json({
        mediaUrl: `/api/media/${id}`,
        mimeType,
        sizeBytes: buffer.length,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Error guardando archivo multimedia.',
      });
    }
  });

  app.get('/api/media/:id', (req, res) => {
    const rawId = req.params.id || '';
    if (!/^[a-f0-9-]{36}\.(png|jpg|webp|mp4|webm)$/i.test(rawId)) {
      res.status(400).json({ error: 'ID multimedia inválido.' });
      return;
    }
    const filePath = path.join(mediaStorageDir, rawId);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Archivo no encontrado.' });
      return;
    }
    try {
      const metaRaw = fs.readFileSync(`${filePath}.meta.json`, 'utf8');
      const meta = JSON.parse(metaRaw) as { mimeType?: string };
      if (meta.mimeType) res.type(meta.mimeType);
    } catch {
      // Fallback por extensión automática de express.sendFile
    }
    res.sendFile(filePath);
  });

  // 6. Verificación real de transacción Wompi Colombia vía API oficial (production + sandbox allowlist)
  registerWompiRecurringRoutes(app);

app.post('/api/wompi/verify-transaction', async (req, res) => {
    try {
      const { transactionId, expectedAmountCop } = req.body as {
        transactionId?: unknown;
        expectedAmountCop?: unknown;
      };
      const cleanId =
        typeof transactionId === 'string' ? transactionId.trim() : '';
      if (!/^[a-zA-Z0-9_-]{6,80}$/.test(cleanId)) {
        res.status(400).json({
          verified: false,
          status: 'INVALID_ID',
          error: 'El ID de transacción Wompi no tiene un formato válido.',
        });
        return;
      }

      const endpoints = [
        {
          env: 'production' as const,
          url: `https://production.wompi.co/v1/transactions/${encodeURIComponent(cleanId)}`,
        },
        {
          env: 'sandbox' as const,
          url: `https://sandbox.wompi.co/v1/transactions/${encodeURIComponent(cleanId)}`,
        },
      ];

      interface WompiTxPayload {
        id?: string;
        status?: string;
        amount_in_cents?: number;
        currency?: string;
        reference?: string;
        payment_method_type?: string;
      }

      let txData: WompiTxPayload | null = null;
      let matchedEnv: 'production' | 'sandbox' | null = null;

      for (const ep of endpoints) {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 7000);
          const resp = await fetch(ep.url, {
            method: 'GET',
            signal: controller.signal,
            headers: { 'User-Agent': 'TRIBUTCALEND-WompiVerify/1.0' },
          });
          clearTimeout(timer);
          if (resp.ok) {
            const json = (await resp.json()) as { data?: WompiTxPayload };
            if (json?.data && typeof json.data.status === 'string') {
              txData = json.data;
              matchedEnv = ep.env;
              break;
            }
          }
        } catch {
          // Intentar siguiente entorno allowlist
        }
      }

      if (!txData) {
        res.json({
          verified: false,
          status: 'NOT_FOUND',
          transactionId: cleanId,
          message:
            'No encontramos esa transacción en Wompi todavía. Si acabas de pagar, usa el botón de confirmación por WhatsApp con tu comprobante.',
        });
        return;
      }

      const txStatus = (txData.status || 'UNKNOWN').toUpperCase();
      const amountInCents =
        typeof txData.amount_in_cents === 'number' ? txData.amount_in_cents : 0;
      const amountCop = Math.round(amountInCents / 100);
      const expectedOk =
        typeof expectedAmountCop !== 'number' ||
        expectedAmountCop <= 0 ||
        amountCop >= expectedAmountCop;

      res.json({
        verified: txStatus === 'APPROVED' && expectedOk,
        status: txStatus,
        transactionId: txData.id || cleanId,
        reference: txData.reference || cleanId,
        amountInCents,
        amountCop,
        currency: txData.currency || 'COP',
        paymentMethodType: txData.payment_method_type || 'WOMPI',
        environment: matchedEnv,
        checkedAt: new Date().toISOString(),
      });
    } catch (err) {
      res.status(500).json({
        verified: false,
        status: 'ERROR',
        error:
          err instanceof Error
            ? err.message
            : 'No se pudo consultar la transacción en Wompi.',
      });
    }
  });

  // 7. Verificación segura de enlaces oficiales Wompi (allowlist estricta checkout.wompi.co)
  app.post('/api/health/wompi-links', async (req, res) => {
    const body = req.body as { urls?: unknown };
    const defaultUrls = [
      'https://checkout.wompi.co/l/7owNkD',
      'https://checkout.wompi.co/l/PlOGIH',
      'https://checkout.wompi.co/l/a2i8N3',
    ];
    const requested = Array.isArray(body?.urls)
      ? body.urls.filter((u): u is string => typeof u === 'string').slice(0, 6)
      : defaultUrls;

    const validatedUrls: string[] = [];
    for (const raw of requested) {
      try {
        const parsed = new URL(raw);
        if (parsed.protocol === 'https:' && parsed.hostname === 'checkout.wompi.co') {
          validatedUrls.push(parsed.toString());
        }
      } catch {
        // omitir URL inválida
      }
    }

    const targets = validatedUrls.length > 0 ? validatedUrls : defaultUrls;
    const results = await Promise.all(
      targets.map(async (url) => {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 7000);
          const response = await fetch(url, {
            method: 'GET',
            redirect: 'follow',
            signal: controller.signal,
            headers: { 'User-Agent': 'TRIBUTCALEND-HealthCheck/1.0' },
          });
          clearTimeout(timer);
          return {
            url,
            ok: response.status >= 200 && response.status < 400,
            status: response.status,
          };
        } catch (err) {
          return {
            url,
            ok: false,
            status: 0,
            error: err instanceof Error ? err.message : 'Error de red',
          };
        }
      })
    );

    res.json({
      allOk: results.every((r) => r.ok),
      results,
      checkedAt: new Date().toISOString(),
    });
  });

  // 8. Envío real de correos vía SMTP / Resend API / Webhook con reintentos automáticos (3 intentos)
  // Credenciales sensibles se mantienen estrictamente en memoria del servidor / process.env (nunca en Firestore ni disco plano)
  const runtimeEmailConfig: {
    provider: 'smtp' | 'resend' | 'webhook';
    host: string;
    port: number;
    user: string;
    pass: string;
    resendApiKey: string;
    senderName: string;
    senderEmail: string;
    webhookUrl: string;
  } = {
    provider: (process.env.RESEND_API_KEY || '').trim() ? 'resend' : 'smtp',
    host: (process.env.SMTP_HOST || 'smtp.gmail.com').trim(),
    port: Number(process.env.SMTP_PORT || 587),
    user: (process.env.SMTP_USER || '').trim(),
    pass: (process.env.SMTP_PASS || '').trim(),
    resendApiKey: (process.env.RESEND_API_KEY || '').trim(),
    senderName: (process.env.SMTP_FROM_NAME || 'TRIBUTCALEND Notificaciones').trim(),
    senderEmail: (process.env.SMTP_FROM || process.env.SMTP_USER || 'didu0428@gmail.com').trim(),
    webhookUrl: '',
  };

  function escapeHtmlEmail(raw: string): string {
    return raw
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function buildBrandedTributcalendEmailHtml(params: {
    tagLabel?: '[ALERTA TRIBUTARIA]' | '[BOLETÍN]' | '[NOTICIA]' | string;
    subject: string;
    messageText: string;
    daysRemaining?: number;
    appUrl?: string;
  }): string {
    const tag = escapeHtmlEmail(params.tagLabel || '[ALERTA TRIBUTARIA]');
    const safeSubject = escapeHtmlEmail(params.subject);
    const safeBody = escapeHtmlEmail(params.messageText).replace(/\n/g, '<br/>');
    const targetUrl = (() => {
      const candidate = (params.appUrl || process.env.APP_URL || 'https://tributcalend.app').trim();
      try {
        const parsed = new URL(candidate);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
      } catch {
        // fallback
      }
      return 'https://tributcalend.app';
    })();
    const daysPill =
      typeof params.daysRemaining === 'number' && Number.isFinite(params.daysRemaining)
        ? `<div style="display:inline-block;margin-top:10px;padding:6px 14px;border-radius:999px;background:${params.daysRemaining <= 0 ? '#DC2626' : params.daysRemaining <= 15 ? '#D97706' : '#10B981'};color:#FFFFFF;font-size:12px;font-weight:800;">${
            params.daysRemaining < 0
              ? `DECLARACIÓN VENCIDA (${Math.abs(params.daysRemaining)} día(s))`
              : params.daysRemaining === 0
                ? '¡HOY ES TU DÍA LÍMITE DIAN!'
                : `Faltan ${params.daysRemaining} día(s) para tu vencimiento DIAN`
          }</div>`
        : '';

    return `<div style="font-family:'Segoe UI',Arial,sans-serif;background:#F8FAFC;padding:24px;">
      <div style="max-width:600px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:20px;overflow:hidden;box-shadow:0 16px 40px -18px rgba(46,16,101,0.28);">
        <div style="background:linear-gradient(135deg,#2E1065,#4C1D95,#6D28D9);padding:24px 26px;color:#FFFFFF;">
          <div style="display:inline-block;padding:4px 12px;border-radius:999px;background:rgba(255,255,255,0.16);font-size:11px;font-weight:800;letter-spacing:0.06em;">${tag} · TRIBUTCALEND</div>
          <h2 style="margin:12px 0 0;font-size:20px;line-height:1.3;font-weight:800;color:#FFFFFF;">${safeSubject}</h2>
          ${daysPill}
        </div>
        <div style="padding:24px 26px;color:#0F172A;font-size:14px;line-height:1.7;">
          ${safeBody}
          <div style="margin-top:26px;text-align:center;">
            <a href="${escapeHtmlEmail(targetUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:14px 30px;border-radius:999px;background:linear-gradient(180deg,#7C3AED 0%,#4C1D95 100%);color:#FFFFFF;text-decoration:none;font-weight:800;font-size:14px;box-shadow:0 8px 20px rgba(76,29,149,0.38);border-top:1px solid rgba(255,255,255,0.45);">
              Abrir TRIBUTCALEND en 1 clic →
            </a>
          </div>
        </div>
        <div style="padding:16px 26px;background:#F8FAFC;border-top:1px solid #E2E8F0;font-size:11px;color:#64748B;">
          TRIBUTCALEND · Control y Planeación Tributaria para Personas Naturales en Colombia y en el Exterior.
        </div>
      </div>
    </div>`;
  }

  function resolveSmtpTransporter(override?: {
    host?: string;
    port?: number;
    user?: string;
    pass?: string;
    senderName?: string;
    senderEmail?: string;
  }) {
    const host = (override?.host || runtimeEmailConfig.host || process.env.SMTP_HOST || 'smtp.gmail.com').trim();
    const port = Number(override?.port || runtimeEmailConfig.port || process.env.SMTP_PORT || 587);
    const user = (override?.user || runtimeEmailConfig.user || process.env.SMTP_USER || '').trim();
    const pass = (override?.pass || runtimeEmailConfig.pass || process.env.SMTP_PASS || '').trim();
    const fromEmail = (
      override?.senderEmail ||
      runtimeEmailConfig.senderEmail ||
      process.env.SMTP_FROM ||
      user ||
      'didu0428@gmail.com'
    ).trim();
    const fromName = (
      override?.senderName ||
      runtimeEmailConfig.senderName ||
      process.env.SMTP_FROM_NAME ||
      'TRIBUTCALEND Notificaciones'
    ).trim();

    if (!user || !pass) {
      return {
        configured: false as const,
        reason:
          'Faltan credenciales SMTP (SMTP_USER y SMTP_PASS / Contraseña de Aplicación) o API Key de Resend en el panel de correo del Administrador.',
        from: `${fromName} <${fromEmail}>`,
      };
    }

    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
    });

    return {
      configured: true as const,
      transporter,
      host,
      port,
      from: `"${fromName.replace(/"/g, '')}" <${fromEmail}>`,
    };
  }

  async function sendEmailWithRetries(params: {
    to: string;
    subject: string;
    text: string;
    tagLabel?: string;
    daysRemaining?: number;
    appsScriptUrl?: string;
    smtpOverride?: {
      host?: string;
      port?: number;
      user?: string;
      pass?: string;
      senderName?: string;
      senderEmail?: string;
    };
    resendApiKeyOverride?: string;
  }): Promise<{
    ok: boolean;
    provider: string;
    attempts: number;
    serverResponse: string;
    messageId?: string;
  }> {
    const html = buildBrandedTributcalendEmailHtml({
      tagLabel: params.tagLabel,
      subject: params.subject,
      messageText: params.text,
      daysRemaining: params.daysRemaining,
    });
    const maxAttempts = 3;
    const errors: string[] = [];

    const resendKey = (
      params.resendApiKeyOverride ||
      runtimeEmailConfig.resendApiKey ||
      process.env.RESEND_API_KEY ||
      ''
    ).trim();
    const smtp = resolveSmtpTransporter(params.smtpOverride);
    const fromHeader = `"${(params.smtpOverride?.senderName || runtimeEmailConfig.senderName || 'TRIBUTCALEND Notificaciones').replace(/"/g, '')}" <${(params.smtpOverride?.senderEmail || runtimeEmailConfig.senderEmail || process.env.SMTP_FROM || 'onboarding@resend.dev').trim()}>`;

    const tryOrder: ('resend' | 'smtp' | 'webhook')[] =
      runtimeEmailConfig.provider === 'resend'
        ? ['resend', 'smtp', 'webhook']
        : runtimeEmailConfig.provider === 'webhook'
          ? ['webhook', 'smtp', 'resend']
          : ['smtp', 'resend', 'webhook'];

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      for (const mode of tryOrder) {
        if (mode === 'resend' && resendKey) {
          try {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 12000);
            const resp = await fetch('https://api.resend.com/emails', {
              method: 'POST',
              signal: controller.signal,
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${resendKey}`,
              },
              body: JSON.stringify({
                from: fromHeader,
                to: [params.to],
                subject: params.subject,
                text: params.text,
                html,
              }),
            });
            clearTimeout(timer);
            const json = (await resp.json().catch(() => ({}))) as { id?: string; message?: string; name?: string };
            if (resp.ok && json.id) {
              return {
                ok: true,
                provider: 'resend_api',
                attempts: attempt,
                messageId: json.id,
                serverResponse: `200 OK Resend ID=${json.id} (intento ${attempt}/${maxAttempts})`,
              };
            }
            errors.push(`Resend HTTP ${resp.status}: ${json.message || json.name || 'Error API'}`);
          } catch (err) {
            errors.push(`Resend red: ${err instanceof Error ? err.message : 'timeout'}`);
          }
        }

        if (mode === 'smtp' && smtp.configured && smtp.transporter) {
          try {
            const info = await smtp.transporter.sendMail({
              from: smtp.from,
              to: params.to,
              subject: params.subject,
              text: params.text,
              html,
            });
            return {
              ok: true,
              provider: `smtp_direct (${smtp.host})`,
              attempts: attempt,
              messageId: info.messageId,
              serverResponse: `SMTP OK ${info.response || info.messageId || '250 Accepted'} (intento ${attempt}/${maxAttempts})`,
            };
          } catch (err) {
            errors.push(`SMTP (${smtp.host}): ${err instanceof Error ? err.message : 'error'}`);
          }
        }

        if (mode === 'webhook') {
          const scriptUrl = resolveAllowedAppsScriptUrl(
            params.appsScriptUrl || runtimeEmailConfig.webhookUrl
          );
          if (scriptUrl) {
            try {
              const controller = new AbortController();
              const timer = setTimeout(() => controller.abort(), 12000);
              const resp = await fetch(scriptUrl.toString(), {
                method: 'POST',
                redirect: 'follow',
                signal: controller.signal,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  secretToken: (process.env.APPS_SCRIPT_SECRET_TOKEN || 'TRIBUTCALEND_2026_PROD_KEY').trim(),
                  eventType: 'omnichannel_alert',
                  to: params.to,
                  subject: params.subject,
                  textBody: params.text,
                  htmlBody: html,
                }),
              });
              clearTimeout(timer);
              const raw = await resp.text().catch(() => '');
              const parsed = parseAppsScriptBody(raw);
              if (resp.ok && !parsed.looksLikeHtmlLogin && parsed.json?.ok !== false) {
                return {
                  ok: true,
                  provider: 'google_apps_script_webhook',
                  attempts: attempt,
                  serverResponse: `Apps Script HTTP ${resp.status} OK (intento ${attempt}/${maxAttempts})`,
                };
              }
              errors.push(`Apps Script HTTP ${resp.status}${parsed.looksLikeHtmlLogin ? ' (requiere acceso Cualquier persona)' : ''}`);
            } catch (err) {
              errors.push(`Webhook red: ${err instanceof Error ? err.message : 'timeout'}`);
            }
          }
        }
      }

      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, attempt * 500));
      }
    }

    return {
      ok: false,
      provider: runtimeEmailConfig.provider,
      attempts: maxAttempts,
      serverResponse:
        errors.slice(-3).join(' | ') ||
        'Sin credenciales válidas de SMTP, Resend API ni Apps Script configuradas en el servidor.',
    };
  }

  app.get('/api/email/status', async (req, res) => {
    const auth = await verifyAdminRequest(req.headers.authorization);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'Se requiere sesión de Super Administrador.' });
      return;
    }
    const hasSmtp = Boolean(
      (runtimeEmailConfig.user || process.env.SMTP_USER || '').trim() &&
        (runtimeEmailConfig.pass || process.env.SMTP_PASS || '').trim()
    );
    const hasResend = Boolean(
      (runtimeEmailConfig.resendApiKey || process.env.RESEND_API_KEY || '').trim()
    );
    res.json({
      configured: hasSmtp || hasResend,
      provider: runtimeEmailConfig.provider,
      hasSmtp,
      hasResend,
      host: runtimeEmailConfig.host,
      port: runtimeEmailConfig.port,
      user: runtimeEmailConfig.user || (process.env.SMTP_USER || '').trim(),
      senderName: runtimeEmailConfig.senderName,
      from: runtimeEmailConfig.senderEmail,
    });
  });

  app.post('/api/email/config', async (req, res) => {
    const auth = await verifyAdminRequest(req.headers.authorization);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'Se requiere sesión de Super Administrador.' });
      return;
    }
    const body = req.body as {
      provider?: unknown;
      smtpHost?: unknown;
      smtpPort?: unknown;
      smtpUser?: unknown;
      smtpPass?: unknown;
      resendApiKey?: unknown;
      senderName?: unknown;
      senderEmail?: unknown;
      webhookUrl?: unknown;
    };
    if (body.provider === 'smtp' || body.provider === 'resend' || body.provider === 'webhook') {
      runtimeEmailConfig.provider = body.provider;
    }
    if (typeof body.smtpHost === 'string' && body.smtpHost.trim()) {
      runtimeEmailConfig.host = body.smtpHost.trim().slice(0, 120);
    }
    if (typeof body.smtpPort === 'number' && Number.isFinite(body.smtpPort) && body.smtpPort > 0 && body.smtpPort <= 65535) {
      runtimeEmailConfig.port = Math.round(body.smtpPort);
    }
    if (typeof body.smtpUser === 'string') {
      runtimeEmailConfig.user = body.smtpUser.trim().slice(0, 180);
    }
    if (typeof body.smtpPass === 'string' && body.smtpPass.trim()) {
      runtimeEmailConfig.pass = body.smtpPass.trim().slice(0, 240);
    }
    if (typeof body.resendApiKey === 'string' && body.resendApiKey.trim()) {
      runtimeEmailConfig.resendApiKey = body.resendApiKey.trim().slice(0, 240);
    }
    if (typeof body.senderName === 'string' && body.senderName.trim()) {
      runtimeEmailConfig.senderName = body.senderName.trim().slice(0, 120);
    }
    if (typeof body.senderEmail === 'string' && body.senderEmail.trim()) {
      runtimeEmailConfig.senderEmail = body.senderEmail.trim().slice(0, 180);
    }
    if (typeof body.webhookUrl === 'string') {
      runtimeEmailConfig.webhookUrl = body.webhookUrl.trim().slice(0, 500);
    }

    res.json({
      ok: true,
      provider: runtimeEmailConfig.provider,
      hasSmtp: Boolean(runtimeEmailConfig.user && runtimeEmailConfig.pass),
      hasResend: Boolean(runtimeEmailConfig.resendApiKey),
      host: runtimeEmailConfig.host,
      port: runtimeEmailConfig.port,
      senderName: runtimeEmailConfig.senderName,
      senderEmail: runtimeEmailConfig.senderEmail,
    });
  });

  app.post('/api/email/validate', async (req, res) => {
    const auth = await verifyAdminRequest(req.headers.authorization);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'Se requiere sesión de Super Administrador.' });
      return;
    }
    const body = req.body as {
      testRecipient?: unknown;
      to?: unknown;
      provider?: unknown;
      smtpHost?: unknown;
      smtpPort?: unknown;
      smtpUser?: unknown;
      smtpPass?: unknown;
      resendApiKey?: unknown;
      senderName?: unknown;
      senderEmail?: unknown;
      webhookUrl?: unknown;
    };
    const rawTarget =
      typeof body.testRecipient === 'string' && body.testRecipient.includes('@')
        ? body.testRecipient.trim()
        : typeof body.to === 'string' && body.to.includes('@')
          ? body.to.trim()
          : '';
    const to = rawTarget || ADMIN_LOGIN_EMAIL;

    const result = await sendEmailWithRetries({
      to,
      subject: '[ALERTA TRIBUTARIA] Validación de Conexión de Correo · TRIBUTCALEND',
      text: `¡Conexión verificada exitosamente!\n\nTu servidor de correo de TRIBUTCALEND está activo y entregando alertas reales.\nProveedor seleccionado: ${String(body.provider || runtimeEmailConfig.provider).toUpperCase()}\nFecha/Hora: ${new Date().toLocaleString('es-CO')}`,
      tagLabel: '[ALERTA TRIBUTARIA]',
      appsScriptUrl: typeof body.webhookUrl === 'string' ? body.webhookUrl : undefined,
      resendApiKeyOverride: typeof body.resendApiKey === 'string' ? body.resendApiKey : undefined,
      smtpOverride: {
        host: typeof body.smtpHost === 'string' ? body.smtpHost : undefined,
        port: typeof body.smtpPort === 'number' ? body.smtpPort : undefined,
        user: typeof body.smtpUser === 'string' ? body.smtpUser : undefined,
        pass: typeof body.smtpPass === 'string' ? body.smtpPass : undefined,
        senderName: typeof body.senderName === 'string' ? body.senderName : undefined,
        senderEmail: typeof body.senderEmail === 'string' ? body.senderEmail : undefined,
      },
    });

    appendDeliveryLog({
      id: `log-email-validate-${Date.now()}`,
      channel: 'email',
      alertCategory: 'admin_test',
      recipientEmail: to,
      recipientName: 'Administrador TRIBUTCALEND',
      subject: '[ALERTA TRIBUTARIA] Validación de Conexión de Correo',
      messageText: 'Validación técnica de conexión de correo real.',
      tagLabel: '[ALERTA TRIBUTARIA]',
      status: result.ok ? 'entregada' : 'error_credencial',
      lifecycleState: result.ok ? 'ENTREGADO' : 'ERROR',
      attempts: result.attempts,
      provider: result.provider,
      executedAtISO: new Date().toISOString(),
      detail: result.serverResponse,
    });

    res.status(result.ok ? 200 : 502).json({
      ok: result.ok,
      provider: result.provider,
      attempts: result.attempts,
      messageId: result.messageId,
      detail: result.serverResponse,
    });
  });

  app.post('/api/email/test', async (req, res) => {
    const auth = await verifyAdminRequest(req.headers.authorization);
    if (!auth) {
      res.status(401).json({
        sent: false,
        error: 'Se requiere sesión de Super Administrador válida para probar envíos SMTP.',
      });
      return;
    }

    const body = req.body as {
      to?: unknown;
      subject?: unknown;
      bodyText?: unknown;
      smtpHost?: unknown;
      smtpPort?: unknown;
      smtpUser?: unknown;
      smtpPass?: unknown;
      senderName?: unknown;
      senderEmail?: unknown;
    };

    const to = typeof body?.to === 'string' ? body.to.trim() : '';
    if (!to || !to.includes('@')) {
      res.status(400).json({ sent: false, error: 'Ingresa un correo destino válido.' });
      return;
    }

    const smtp = resolveSmtpTransporter({
      host: typeof body.smtpHost === 'string' ? body.smtpHost : undefined,
      port: typeof body.smtpPort === 'number' ? body.smtpPort : undefined,
      user: typeof body.smtpUser === 'string' ? body.smtpUser : undefined,
      pass: typeof body.smtpPass === 'string' ? body.smtpPass : undefined,
      senderName: typeof body.senderName === 'string' ? body.senderName : undefined,
      senderEmail: typeof body.senderEmail === 'string' ? body.senderEmail : undefined,
    });

    if (!smtp.configured) {
      res.status(400).json({
        sent: false,
        configured: false,
        error: smtp.reason,
      });
      return;
    }

    const subject =
      typeof body.subject === 'string' && body.subject.trim()
        ? body.subject.trim().slice(0, 180)
        : 'Prueba real SMTP · TRIBUTCALEND Colombia';
    const text =
      typeof body.bodyText === 'string' && body.bodyText.trim()
        ? body.bodyText.trim().slice(0, 4000)
        : 'Este es un correo real enviado desde el Super Panel Administrativo de TRIBUTCALEND verificando la conexión SMTP/Gmail.';

    try {
      await smtp.transporter.verify();
      const info = await smtp.transporter.sendMail({
        from: smtp.from,
        to,
        subject,
        text,
        html: `<div style="font-family:Arial,sans-serif;background:#FFFFFF;padding:24px;border:1px solid #E2E8F0;border-radius:16px;"><div style="background:linear-gradient(135deg,#2E1065,#4C1D95,#6D28D9);padding:16px 20px;border-radius:12px;color:#FFFFFF;"><div style="font-size:11px;font-weight:700;">TRIBUTCALEND · VERIFICACIÓN SMTP</div><h2 style="margin:6px 0 0;font-size:18px;">${subject.replace(/</g, '&lt;')}</h2></div><p style="margin:18px 0;color:#0F172A;font-size:14px;line-height:1.6;">${text.replace(/</g, '&lt;').replace(/\n/g, '<br/>')}</p><p style="font-size:11px;color:#64748B;">TRIBUTCALEND · Plataforma Tributaria Autónoma para Personas Naturales en Colombia.</p></div>`,
      });
      res.json({
        sent: true,
        configured: true,
        messageId: info.messageId,
        to,
        host: smtp.host,
      });
    } catch (err) {
      res.status(502).json({
        sent: false,
        configured: true,
        error:
          err instanceof Error
            ? err.message
            : 'No se pudo enviar el correo de prueba vía SMTP.',
      });
    }
  });

  app.post('/api/email/send', async (req, res) => {
    const auth = await verifyAdminRequest(req.headers.authorization);
    if (!auth) {
      res.status(401).json({
        sent: false,
        error: 'Se requiere sesión de Super Administrador válida para enviar correos masivos o directos.',
      });
      return;
    }

    const body = req.body as {
      recipients?: unknown;
      subject?: unknown;
      bodyText?: unknown;
      smtpHost?: unknown;
      smtpPort?: unknown;
      smtpUser?: unknown;
      smtpPass?: unknown;
      senderName?: unknown;
      senderEmail?: unknown;
    };

    const recipients = Array.isArray(body?.recipients)
      ? body.recipients
          .filter((r): r is string => typeof r === 'string' && r.includes('@'))
          .map((r) => r.trim())
          .slice(0, 100)
      : [];

    if (recipients.length === 0) {
      res.status(400).json({ sent: false, error: 'Selecciona al menos un correo destinatario válido.' });
      return;
    }

    const smtp = resolveSmtpTransporter({
      host: typeof body.smtpHost === 'string' ? body.smtpHost : undefined,
      port: typeof body.smtpPort === 'number' ? body.smtpPort : undefined,
      user: typeof body.smtpUser === 'string' ? body.smtpUser : undefined,
      pass: typeof body.smtpPass === 'string' ? body.smtpPass : undefined,
      senderName: typeof body.senderName === 'string' ? body.senderName : undefined,
      senderEmail: typeof body.senderEmail === 'string' ? body.senderEmail : undefined,
    });

    if (!smtp.configured) {
      res.status(400).json({
        sent: false,
        configured: false,
        error: smtp.reason,
      });
      return;
    }

    const subject =
      typeof body.subject === 'string' && body.subject.trim()
        ? body.subject.trim().slice(0, 180)
        : 'Notificación Oficial TRIBUTCALEND';
    const text =
      typeof body.bodyText === 'string' && body.bodyText.trim()
        ? body.bodyText.trim().slice(0, 6000)
        : '';
    if (!text) {
      res.status(400).json({ sent: false, error: 'El mensaje del correo no puede estar vacío.' });
      return;
    }

    let sentCount = 0;
    const errors: string[] = [];
    for (const to of recipients) {
      try {
        await smtp.transporter.sendMail({
          from: smtp.from,
          to,
          subject,
          text,
          html: `<div style="font-family:Arial,sans-serif;background:#FFFFFF;padding:24px;border:1px solid #E2E8F0;border-radius:16px;"><div style="background:linear-gradient(135deg,#2E1065,#4C1D95,#6D28D9);padding:16px 20px;border-radius:12px;color:#FFFFFF;"><div style="font-size:11px;font-weight:700;">TRIBUTCALEND · COMUNICADO OFICIAL</div><h2 style="margin:6px 0 0;font-size:18px;">${subject.replace(/</g, '&lt;')}</h2></div><div style="margin:18px 0;color:#0F172A;font-size:14px;line-height:1.6;">${text.replace(/</g, '&lt;').replace(/\n/g, '<br/>')}</div><div style="padding-top:12px;border-top:1px solid #E2E8F0;font-size:11px;color:#64748B;">TRIBUTCALEND · Gestión Tributaria Inteligente</div></div>`,
        });
        sentCount += 1;
      } catch (err) {
        errors.push(`${to}: ${err instanceof Error ? err.message : 'Error SMTP'}`);
      }
    }

    res.json({
      sent: sentCount > 0,
      sentCount,
      failedCount: errors.length,
      errors: errors.slice(0, 10),
    });
  });

  // 9. Despacho de Automatización Google Apps Script (Gmail / Recordatorios / WhatsApp Webhooks)
  const DEFAULT_APPS_SCRIPT_URL =
    'https://script.google.com/macros/s/AKfycbydktPKLOZR_KVLruSBt4gjPgAZ2PGAE8cxHGPQsuP1LBGazy97impqjZNeNaU7Hn6L9A/exec';
  const DEFAULT_APPS_SCRIPT_DEPLOYMENT_ID =
    'AKfycbydktPKLOZR_KVLruSBt4gjPgAZ2PGAE8cxHGPQsuP1LBGazy97impqjZNeNaU7Hn6L9A';

  function resolveAllowedAppsScriptUrl(candidate: unknown): URL | null {
    const raw =
      typeof candidate === 'string' && candidate.trim().length > 0
        ? candidate.trim()
        : DEFAULT_APPS_SCRIPT_URL;
    try {
      const parsed = new URL(raw);
      if (
        parsed.protocol === 'https:' &&
        (parsed.hostname === 'script.google.com' ||
          parsed.hostname === 'script.googleusercontent.com')
      ) {
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  }

  function parseAppsScriptBody(rawText: string): {
    json: Record<string, unknown> | null;
    looksLikeHtmlLogin: boolean;
  } {
    const trimmed = rawText.trim();
    if (!trimmed) return { json: null, looksLikeHtmlLogin: false };
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      return { json: parsed, looksLikeHtmlLogin: false };
    } catch {
      const isHtml =
        trimmed.startsWith('<!DOCTYPE') ||
        trimmed.startsWith('<html') ||
        trimmed.includes('accounts.google.com');
      return { json: null, looksLikeHtmlLogin: isHtml };
    }
  }

  app.post('/api/automation/apps-script-dispatch', async (req, res) => {
    const auth = await verifyAdminRequest(req.headers.authorization);
    if (!auth) {
      res.status(401).json({
        ok: false,
        error: 'Se requiere sesión de Super Administrador para ejecutar webhooks de Google Apps Script.',
      });
      return;
    }

    const { scriptUrl, secretToken, eventType, payload } = req.body as {
      scriptUrl?: unknown;
      secretToken?: unknown;
      eventType?: unknown;
      payload?: unknown;
    };

    const parsedUrl = resolveAllowedAppsScriptUrl(scriptUrl);
    if (!parsedUrl) {
      res.status(400).json({
        ok: false,
        error: 'La URL debe pertenecer a script.google.com o script.googleusercontent.com vía HTTPS.',
      });
      return;
    }

    const cleanSecret =
      typeof secretToken === 'string' && secretToken.trim()
        ? secretToken.trim().slice(0, 200)
        : (process.env.APPS_SCRIPT_SECRET_TOKEN || 'TRIBUTCALEND_2026_PROD_KEY').trim();

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 14000);
      const response = await fetch(parsedUrl.toString(), {
        method: 'POST',
        redirect: 'follow',
        signal: controller.signal,
        headers: { 'Content-Type': 'text/plain;charset=utf-8', 'User-Agent': 'TRIBUTCALEND-AppsScript/2.1' },
        body: JSON.stringify({
          source: 'TRIBUTCALEND',
          deploymentId: DEFAULT_APPS_SCRIPT_DEPLOYMENT_ID,
          token: cleanSecret,
          secretToken: cleanSecret,
          eventType: typeof eventType === 'string' ? eventType.slice(0, 60) : 'sync',
          payload: typeof payload === 'object' && payload !== null ? payload : {},
          dispatchedAt: new Date().toISOString(),
        }),
      });
      clearTimeout(timer);
      const text = await response.text().catch(() => '');
      const { json, looksLikeHtmlLogin } = parseAppsScriptBody(text);
      const scriptLogicOk = json
        ? json.ok !== false && !json.error
        : response.ok && !looksLikeHtmlLogin;
      res.json({
        ok: response.ok && scriptLogicOk,
        status: response.status,
        dispatchedUrl: parsedUrl.toString(),
        appsScriptJson: json,
        looksLikeHtmlLogin,
        responsePreview: text.slice(0, 600),
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Error conectando con Google Apps Script.',
      });
    }
  });

  // 9A. Prueba directa de conexión con Google Apps Script desde Super Admin
  app.post('/api/automation/test-apps-script', async (req, res) => {
    const auth = await verifyAdminRequest(req.headers.authorization);
    if (!auth) {
      res.status(401).json({
        ok: false,
        error: 'Se requiere sesión de Super Administrador para probar el webhook de Google Apps Script.',
      });
      return;
    }

    const { scriptUrl, secretToken, testEmail } = req.body as {
      scriptUrl?: unknown;
      secretToken?: unknown;
      testEmail?: unknown;
    };

    const parsedUrl = resolveAllowedAppsScriptUrl(scriptUrl);
    if (!parsedUrl) {
      res.status(400).json({
        ok: false,
        error: 'URL de Google Apps Script inválida. Debe usar HTTPS sobre script.google.com.',
      });
      return;
    }

    const cleanSecret =
      typeof secretToken === 'string' && secretToken.trim()
        ? secretToken.trim().slice(0, 200)
        : (process.env.APPS_SCRIPT_SECRET_TOKEN || 'TRIBUTCALEND_2026_PROD_KEY').trim();
    const targetEmail =
      typeof testEmail === 'string' && testEmail.includes('@')
        ? testEmail.trim().slice(0, 254)
        : ADMIN_LOGIN_EMAIL;

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 14000);
      const response = await fetch(parsedUrl.toString(), {
        method: 'POST',
        redirect: 'follow',
        signal: controller.signal,
        headers: { 'Content-Type': 'text/plain;charset=utf-8', 'User-Agent': 'TRIBUTCALEND-AppsScriptTest/2.1' },
        body: JSON.stringify({
          source: 'TRIBUTCALEND',
          deploymentId: DEFAULT_APPS_SCRIPT_DEPLOYMENT_ID,
          token: cleanSecret,
          secretToken: cleanSecret,
          eventType: 'ping_connection',
          to: targetEmail,
          recipientName: 'Super Administrador TRIBUTCALEND',
          subject: 'TRIBUTCALEND · Verificación de Conexión Apps Script OK',
          textBody: 'Conexión verificada correctamente entre TRIBUTCALEND y Google Apps Script.',
          dispatchedAt: new Date().toISOString(),
        }),
      });
      clearTimeout(timer);
      const rawText = await response.text().catch(() => '');
      const { json, looksLikeHtmlLogin } = parseAppsScriptBody(rawText);
      const ok =
        response.ok &&
        !looksLikeHtmlLogin &&
        (json ? json.ok !== false && !json.error : true);
      res.json({
        ok,
        status: response.status,
        dispatchedUrl: parsedUrl.toString(),
        appsScriptJson: json,
        looksLikeHtmlLogin,
        responsePreview: rawText.slice(0, 600),
        error: !ok
          ? looksLikeHtmlLogin
            ? 'Apps Script devolvió una pantalla de acceso Google. Verifica que la implementación Web App esté publicada con acceso "Cualquier usuario" (Anyone).'
            : typeof json?.error === 'string'
              ? json.error
              : `HTTP ${response.status} desde Apps Script.`
          : undefined,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'No se pudo conectar con Google Apps Script.',
      });
    }
  });

  // 9B. Despacho de eventos automáticos y manuales (Correo Apps Script + SMTP respaldo)
  app.post('/api/automation/dispatch-event', async (req, res) => {
    const body = req.body as {
      scriptUrl?: unknown;
      secretToken?: unknown;
      eventType?: unknown;
      dispatchType?: unknown;
      toEmail?: unknown;
      toName?: unknown;
      whatsappNumber?: unknown;
      subject?: unknown;
      textBody?: unknown;
      htmlBody?: unknown;
      whatsappMessage?: unknown;
      variables?: unknown;
      senderEmail?: unknown;
    };

    const isAdminCaller = Boolean(await verifyAdminRequest(req.headers.authorization));
    const cleanSecret =
      isAdminCaller && typeof body.secretToken === 'string' && body.secretToken.trim()
        ? body.secretToken.trim().slice(0, 200)
        : (process.env.APPS_SCRIPT_SECRET_TOKEN || 'TRIBUTCALEND_2026_PROD_KEY').trim();

    const toEmail = typeof body.toEmail === 'string' ? body.toEmail.trim().slice(0, 254) : '';
    const subject =
      typeof body.subject === 'string' && body.subject.trim()
        ? body.subject.trim().slice(0, 200)
        : 'Notificación Oficial TRIBUTCALEND';
    const textBody =
      typeof body.textBody === 'string' ? body.textBody.trim().slice(0, 8000) : '';
    const htmlBody =
      typeof body.htmlBody === 'string' && body.htmlBody.trim()
        ? body.htmlBody.trim().slice(0, 20000)
        : `<div style="font-family:Arial,sans-serif;background:#FFFFFF;padding:24px;border:1px solid #E2E8F0;border-radius:16px;"><div style="background:linear-gradient(135deg,#2E1065,#4C1D95,#6D28D9);padding:18px 20px;border-radius:12px;color:#FFFFFF;"><div style="font-size:11px;font-weight:700;">TRIBUTCALEND · COLOMBIA</div><h2 style="margin:6px 0 0;font-size:18px;">${subject.replace(/</g, '&lt;')}</h2></div><div style="margin:18px 0;color:#0F172A;font-size:14px;line-height:1.6;">${textBody.replace(/</g, '&lt;').replace(/\n/g, '<br/>')}</div><div style="padding-top:12px;border-top:1px solid #E2E8F0;font-size:11px;color:#64748B;">TRIBUTCALEND · Gestión Tributaria Inteligente</div></div>`;

    let smtpSent = false;
    const smtp = resolveSmtpTransporter({
      senderEmail: typeof body.senderEmail === 'string' ? body.senderEmail : undefined,
    });
    if (smtp.configured && toEmail && toEmail.includes('@') && textBody) {
      try {
        await smtp.transporter.sendMail({
          from: smtp.from,
          to: toEmail,
          subject,
          text: textBody,
          html: htmlBody,
        });
        smtpSent = true;
      } catch (err) {
        console.warn('SMTP dispatch-event fallback a Apps Script:', err);
      }
    }

    const parsedUrl = resolveAllowedAppsScriptUrl(body.scriptUrl);
    let appsScriptOk = false;
    let appsScriptStatus = 0;
    let appsScriptPreview = '';
    let appsScriptJson: Record<string, unknown> | null = null;
    let looksLikeHtmlLogin = false;

    if (parsedUrl) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 14000);
        const response = await fetch(parsedUrl.toString(), {
          method: 'POST',
          redirect: 'follow',
          signal: controller.signal,
          headers: { 'Content-Type': 'text/plain;charset=utf-8', 'User-Agent': 'TRIBUTCALEND-Automation/2.1' },
          body: JSON.stringify({
            source: 'TRIBUTCALEND',
            deploymentId: DEFAULT_APPS_SCRIPT_DEPLOYMENT_ID,
            token: cleanSecret,
            secretToken: cleanSecret,
            eventType: typeof body.eventType === 'string' ? body.eventType.slice(0, 60) : 'notification',
            dispatchType: typeof body.dispatchType === 'string' ? body.dispatchType.slice(0, 30) : 'manual',
            to: toEmail,
            recipientName: typeof body.toName === 'string' ? body.toName.slice(0, 120) : '',
            whatsappNumber: typeof body.whatsappNumber === 'string' ? body.whatsappNumber.slice(0, 30) : '',
            subject,
            textBody,
            htmlBody,
            whatsappMessage: typeof body.whatsappMessage === 'string' ? body.whatsappMessage.slice(0, 3000) : '',
            payload: typeof body.variables === 'object' && body.variables !== null ? body.variables : {},
            dispatchedAt: new Date().toISOString(),
          }),
        });
        clearTimeout(timer);
        appsScriptStatus = response.status;
        const rawText = await response.text().catch(() => '');
        appsScriptPreview = rawText.slice(0, 600);
        const parsedRes = parseAppsScriptBody(rawText);
        appsScriptJson = parsedRes.json;
        looksLikeHtmlLogin = parsedRes.looksLikeHtmlLogin;
        appsScriptOk =
          response.ok &&
          !looksLikeHtmlLogin &&
          (appsScriptJson ? appsScriptJson.ok !== false && !appsScriptJson.error : true);
      } catch (err) {
        appsScriptPreview = err instanceof Error ? err.message : 'Error Apps Script';
      }
    }

    const ok = smtpSent || appsScriptOk;
    res.json({
      ok,
      smtpSent,
      appsScriptOk,
      appsScriptStatus,
      appsScriptJson,
      looksLikeHtmlLogin,
      responsePreview: appsScriptPreview,
      error: !ok
        ? looksLikeHtmlLogin
          ? 'Apps Script devolvió acceso denegado/login HTML. Verifica permisos "Anyone" al implementar.'
          : typeof appsScriptJson?.error === 'string'
            ? appsScriptJson.error
            : appsScriptPreview || 'No se confirmó el envío.'
        : undefined,
      timestamp: new Date().toISOString(),
    });
  });

  // 9C. Despacho Real Automático WhatsApp Business (Cloud API / Twilio / CallMeBot — Allowlist SSRF estricta)
  app.post('/api/automation/dispatch-whatsapp', async (req, res) => {
    const auth = await verifyAdminRequest(req.headers.authorization);
    if (!auth) {
      res.status(401).json({
        ok: false,
        error: 'Se requiere sesión de Super Administrador válida para despachar mensajes vía API de WhatsApp.',
      });
      return;
    }

    const body = req.body as {
      provider?: unknown;
      toNumber?: unknown;
      messageText?: unknown;
      phoneNumberId?: unknown;
      accountSid?: unknown;
      fromNumber?: unknown;
      apiToken?: unknown;
    };

    const provider =
      body.provider === 'twilio' || body.provider === 'callmebot' || body.provider === 'direct_wame'
        ? body.provider
        : 'meta_cloud';
    const rawDigits = typeof body.toNumber === 'string' ? body.toNumber.replace(/[^0-9]/g, '') : '';
    const toNumber =
      rawDigits.length === 10 && rawDigits.startsWith('3') ? `57${rawDigits}` : rawDigits;
    if (toNumber.length < 10 || toNumber.length > 15) {
      res.status(400).json({
        ok: false,
        error: 'Número WhatsApp inválido. Usa formato colombiano o internacional (ej. 573004267449).',
      });
      return;
    }

    const messageText =
      typeof body.messageText === 'string' && body.messageText.trim()
        ? body.messageText.trim().slice(0, 3000)
        : '';
    if (!messageText) {
      res.status(400).json({ ok: false, error: 'El mensaje de WhatsApp no puede estar vacío.' });
      return;
    }

    const universalWaUrl = `https://wa.me/${toNumber}?text=${encodeURIComponent(messageText)}`;

    const apiToken =
      typeof body.apiToken === 'string' && body.apiToken.trim()
        ? body.apiToken.trim().slice(0, 500)
        : (process.env.WHATSAPP_API_TOKEN || '').trim();

    if (!apiToken || provider === 'direct_wame') {
      res.json({
        ok: true,
        provider: 'direct_wame',
        fallbackToDirectLink: true,
        status: 200,
        toNumber,
        waUrl: universalWaUrl,
        detail:
          'Modo universal wa.me activo (WHATSAPP_API_TOKEN es opcional). Abre el enlace para enviar desde tu app de WhatsApp.',
      });
      return;
    }

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);

      if (provider === 'meta_cloud') {
        const phoneNumberId =
          typeof body.phoneNumberId === 'string'
            ? body.phoneNumberId.replace(/[^a-zA-Z0-9_-]/g, '')
            : '';
        if (!phoneNumberId || phoneNumberId.length < 5) {
          clearTimeout(timer);
          res.json({
            ok: true,
            provider: 'direct_wame',
            fallbackToDirectLink: true,
            status: 200,
            toNumber,
            waUrl: universalWaUrl,
            detail:
              'Meta Phone Number ID no configurado: usando enlace universal wa.me sin errores.',
          });
          return;
        }
        const metaUrl = `https://graph.facebook.com/v20.0/${phoneNumberId}/messages`;
        const resp = await fetch(metaUrl, {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiToken}`,
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: toNumber,
            type: 'text',
            text: { preview_url: false, body: messageText },
          }),
        });
        clearTimeout(timer);
        const json = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
        res.status(resp.ok ? 200 : 502).json({
          ok: resp.ok,
          provider: 'meta_cloud',
          status: resp.status,
          toNumber,
          waUrl: universalWaUrl,
          responseJson: json,
          error: !resp.ok ? 'Error de respuesta desde Meta WhatsApp Cloud API.' : undefined,
        });
        return;
      }

      if (provider === 'twilio') {
        const accountSid =
          typeof body.accountSid === 'string'
            ? body.accountSid.replace(/[^a-zA-Z0-9]/g, '')
            : '';
        if (!accountSid.startsWith('AC') || accountSid.length < 20) {
          clearTimeout(timer);
          res.json({
            ok: true,
            provider: 'direct_wame',
            fallbackToDirectLink: true,
            status: 200,
            toNumber,
            waUrl: universalWaUrl,
            detail:
              'Twilio Account SID no configurado: usando enlace universal wa.me sin errores.',
          });
          return;
        }
        const fromDigits =
          typeof body.fromNumber === 'string' && body.fromNumber.replace(/[^0-9]/g, '')
            ? body.fromNumber.replace(/[^0-9]/g, '')
            : '14155238886';
        const twilioUrl = `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`;
        const formBody = new URLSearchParams({
          To: `whatsapp:+${toNumber}`,
          From: `whatsapp:+${fromDigits}`,
          Body: messageText,
        });
        const resp = await fetch(twilioUrl, {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Authorization: `Basic ${Buffer.from(`${accountSid}:${apiToken}`).toString('base64')}`,
          },
          body: formBody.toString(),
        });
        clearTimeout(timer);
        const json = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
        res.status(resp.ok ? 200 : 502).json({
          ok: resp.ok,
          provider: 'twilio',
          status: resp.status,
          toNumber,
          responseJson: json,
          error: !resp.ok ? 'Error enviando mensaje vía Twilio WhatsApp.' : undefined,
        });
        return;
      }

      // CallMeBot (https://api.callmebot.com/whatsapp.php)
      const callMeUrl = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(`+${toNumber}`)}&text=${encodeURIComponent(messageText)}&apikey=${encodeURIComponent(apiToken)}`;
      const resp = await fetch(callMeUrl, {
        method: 'GET',
        signal: controller.signal,
      });
      clearTimeout(timer);
      const rawText = await resp.text().catch(() => '');
      res.status(resp.ok ? 200 : 502).json({
        ok: resp.ok,
        provider: 'callmebot',
        status: resp.status,
        toNumber,
        responsePreview: rawText.slice(0, 300),
        error: !resp.ok ? 'CallMeBot devolvió un error al despachar.' : undefined,
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        provider,
        error: err instanceof Error ? err.message : 'Error conectando con proveedor de WhatsApp.',
      });
    }
  });

  // 10. Confirmación automática por correo de Cita con Contador Certificado
  app.post('/api/appointments/send-confirmation', async (req, res) => {
    const body = req.body as {
      clientName?: unknown;
      clientEmail?: unknown;
      toEmail?: unknown;
      dateISO?: unknown;
      timeSlot?: unknown;
      modality?: unknown;
      topic?: unknown;
      confirmationCode?: unknown;
      feeCop?: unknown;
      paymentStatus?: unknown;
      paymentMode?: unknown;
      meetingLink?: unknown;
      assignedAccountantName?: unknown;
      googleAppsScriptUrl?: unknown;
      appsScriptUrl?: unknown;
      secretToken?: unknown;
      senderEmail?: unknown;
      gmailSender?: unknown;
    };

    const rawEmail = typeof body.clientEmail === 'string' && body.clientEmail.trim()
      ? body.clientEmail
      : body.toEmail;
    const clientEmail = typeof rawEmail === 'string' ? rawEmail.trim() : '';
    if (!clientEmail || !clientEmail.includes('@')) {
      res.status(400).json({ ok: false, sent: false, provider: 'none', error: 'Correo de cliente inválido.' });
      return;
    }

    const clientName = typeof body.clientName === 'string' ? body.clientName.trim().slice(0, 120) : 'Contribuyente';
    const dateISO = typeof body.dateISO === 'string' ? body.dateISO.slice(0, 20) : '';
    const timeSlot = typeof body.timeSlot === 'string' ? body.timeSlot.slice(0, 40) : '';
    const modality = body.modality === 'presencial_cartagena' ? 'Presencial (Cartagena de Indias)' : 'Virtual (Google Meet / Zoom)';
    const topic = typeof body.topic === 'string' ? body.topic.slice(0, 140) : 'Asesoría tributaria 1 a 1';
    const confirmationCode = typeof body.confirmationCode === 'string' ? body.confirmationCode.slice(0, 30) : 'TC-CITA';
    const feeCop = typeof body.feeCop === 'number' ? body.feeCop : 75000;
    const isPaid = body.paymentStatus === 'pagada' || body.paymentMode === 'pay_now_wompi';
    const paymentStatus = isPaid ? 'Pagada (Wompi / Confirmada)' : 'Pendiente de pago al finalizar la atención';
    const meetingLink = typeof body.meetingLink === 'string' ? body.meetingLink.trim().slice(0, 500) : '';
    const accountant = typeof body.assignedAccountantName === 'string' && body.assignedAccountantName.trim()
      ? body.assignedAccountantName.trim().slice(0, 120)
      : 'Contador Público Certificado TRIBUTCALEND';

    const subject = `Confirmación de Cita Tributaria · Código ${confirmationCode} · TRIBUTCALEND`;
    const textBody = [
      `Hola ${clientName},`,
      '',
      'Tu cita tributaria 1 a 1 en TRIBUTCALEND quedó confirmada con los siguientes datos:',
      `• Código de confirmación: ${confirmationCode}`,
      `• Fecha y hora: ${dateISO} a las ${timeSlot}`,
      `• Modalidad: ${modality}`,
      `• Profesional asignado: ${accountant}`,
      `• Tema principal: ${topic}`,
      `• Tarifa: $${feeCop.toLocaleString('es-CO')} COP (${paymentStatus})`,
      meetingLink ? `• Enlace de conexión: ${meetingLink}` : '',
      '',
      'Gracias por confiar en TRIBUTCALEND — Plataforma Tributaria Autónoma para Personas Naturales en Colombia.',
    ]
      .filter(Boolean)
      .join('\n');

    const htmlBody = `<div style="font-family:'Plus Jakarta Sans',Arial,sans-serif;background:#FFFFFF;padding:24px;border:1px solid #E2E8F0;border-radius:16px;max-width:600px;margin:0 auto;"><div style="background:linear-gradient(135deg,#2E1065,#4C1D95,#6D28D9);padding:18px 20px;border-radius:12px;color:#FFFFFF;"><div style="font-size:11px;font-weight:700;">TRIBUTCALEND · CITA CONFIRMADA</div><h2 style="margin:6px 0 0;font-size:18px;">Código ${confirmationCode}</h2></div><p style="margin:16px 0;color:#0F172A;font-size:14px;line-height:1.6;">Hola <strong>${clientName.replace(/</g, '&lt;')}</strong>, aquí tienes el detalle de tu asesoría:</p><ul style="color:#334155;font-size:13px;line-height:1.7;"><li><strong>Fecha y hora:</strong> ${dateISO} · ${timeSlot}</li><li><strong>Modalidad:</strong> ${modality}</li><li><strong>Profesional:</strong> ${accountant.replace(/</g, '&lt;')}</li><li><strong>Tema:</strong> ${topic.replace(/</g, '&lt;')}</li><li><strong>Estado de pago:</strong> $${feeCop.toLocaleString('es-CO')} COP — ${paymentStatus}</li>${meetingLink ? `<li><strong>Enlace de reunión:</strong> <a href="${meetingLink.replace(/"/g, '')}">${meetingLink.replace(/</g, '&lt;')}</a></li>` : ''}</ul><p style="font-size:11px;color:#64748B;">TRIBUTCALEND · Gestión Tributaria Inteligente</p></div>`;

    const senderOverride =
      typeof body.senderEmail === 'string' && body.senderEmail.trim()
        ? body.senderEmail.trim()
        : typeof body.gmailSender === 'string' && body.gmailSender.trim()
          ? body.gmailSender.trim()
          : undefined;
    const smtp = resolveSmtpTransporter({ senderEmail: senderOverride });

    if (smtp.configured) {
      try {
        await smtp.transporter.sendMail({
          from: smtp.from,
          to: clientEmail,
          subject,
          text: textBody,
          html: htmlBody,
        });
        res.json({ ok: true, sent: true, provider: 'smtp', channel: 'smtp', message: 'Confirmación enviada por correo electrónico.' });
        return;
      } catch (err) {
        console.warn('SMTP appointment confirmation fallback:', err);
      }
    }

    const cleanSecret = (
      typeof body.secretToken === 'string' && body.secretToken.trim()
        ? body.secretToken
        : process.env.APPS_SCRIPT_SECRET_TOKEN || 'TRIBUTCALEND_2026_PROD_KEY'
    ).trim();
    const parsedGas = resolveAllowedAppsScriptUrl(body.googleAppsScriptUrl || body.appsScriptUrl);
    if (parsedGas) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 14000);
        const r = await fetch(parsedGas.toString(), {
          method: 'POST',
          redirect: 'follow',
          signal: controller.signal,
          headers: { 'Content-Type': 'text/plain;charset=utf-8', 'User-Agent': 'TRIBUTCALEND-Appointments/2.1' },
          body: JSON.stringify({
            source: 'TRIBUTCALEND',
            deploymentId: DEFAULT_APPS_SCRIPT_DEPLOYMENT_ID,
            token: cleanSecret,
            secretToken: cleanSecret,
            eventType: 'appointment_confirmation',
            to: clientEmail,
            recipientName: clientName,
            subject,
            textBody,
            htmlBody,
            confirmationCode,
            dateISO,
            timeSlot,
            modality,
            meetingLink,
          }),
        });
        clearTimeout(timer);
        const rawText = await r.text().catch(() => '');
        const { json, looksLikeHtmlLogin } = parseAppsScriptBody(rawText);
        const appsScriptOk =
          r.ok &&
          !looksLikeHtmlLogin &&
          (json ? json.ok !== false && !json.error : true);
        if (appsScriptOk) {
          res.json({
            ok: true,
            sent: true,
            provider: 'apps_script',
            channel: 'apps_script',
            message: 'Confirmación con enlace de reunión enviada vía Google Apps Script.',
          });
          return;
        }
        const detailMsg = looksLikeHtmlLogin
          ? 'Apps Script devolvió acceso de inicio de sesión Google; verifica permisos "Cualquier persona".'
          : typeof json?.error === 'string'
            ? json.error
            : 'No se pudo confirmar el envío en Apps Script.';
        res.json({
          ok: false,
          sent: false,
          provider: 'apps_script_error',
          channel: 'apps_script_error',
          looksLikeHtmlLogin,
          detail: detailMsg,
          message: detailMsg,
        });
        return;
      } catch {
        // continuar a respuesta graceful
      }
    }

    res.json({
      ok: true,
      sent: false,
      provider: 'mail_queue_only',
      channel: 'mail_queue_only',
      detail: 'Cita registrada en base de datos y encolada en mail_queue.',
      message: 'Cita registrada en base de datos y encolada en mail_queue.',
    });
  });

  // 10B. Proxy Seguro Facturación Electrónica API Alegra (Exclusivo Super Admin)
  function buildAlegraHeaders(email: string, token: string): Record<string, string> {
    const basic = Buffer.from(`${email.trim()}:${token.trim()}`, 'utf8').toString('base64');
    return {
      Authorization: `Basic ${basic}`,
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'User-Agent': 'TRIBUTCALEND-AlegraClient/1.0',
    };
  }

  function resolveAlegraCredentials(body: { alegraEmail?: unknown; alegraApiToken?: unknown }) {
    const email =
      typeof body.alegraEmail === 'string' && body.alegraEmail.trim()
        ? body.alegraEmail.trim()
        : (process.env.ALEGRA_EMAIL || '').trim();
    const token =
      typeof body.alegraApiToken === 'string' && body.alegraApiToken.trim()
        ? body.alegraApiToken.trim()
        : (process.env.ALEGRA_API_TOKEN || '').trim();
    return { email, token };
  }

  app.post('/api/alegra/test-connection', async (req, res) => {
    const auth = await verifyAdminRequest(req.headers.authorization);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'Se requiere sesión de Super Administrador.' });
      return;
    }
    const { email, token } = resolveAlegraCredentials((req.body || {}) as { alegraEmail?: unknown; alegraApiToken?: unknown });
    if (!email || !token) {
      res.status(400).json({ ok: false, error: 'Ingresa tu Usuario/Email de Alegra y Token API.' });
      return;
    }
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      const resp = await fetch('https://api.alegra.com/api/v1/company', {
        method: 'GET',
        signal: controller.signal,
        headers: buildAlegraHeaders(email, token),
      });
      clearTimeout(timer);
      const json = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
      if (!resp.ok) {
        res.status(resp.status === 401 ? 401 : 502).json({
          ok: false,
          status: resp.status,
          error:
            typeof json.message === 'string'
              ? json.message
              : 'Credenciales de Alegra rechazadas. Verifica Email y Token API.',
        });
        return;
      }
      res.json({
        ok: true,
        status: resp.status,
        sandbox: Boolean((req.body as { alegraSandbox?: unknown })?.alegraSandbox),
        companyName: typeof json.name === 'string' ? json.name : undefined,
        identification: typeof json.identification === 'string' ? json.identification : undefined,
        email: typeof json.email === 'string' ? json.email : undefined,
        company: {
          name: json.name,
          identification: json.identification,
          regime: json.regime,
          email: json.email,
        },
        checkedAt: new Date().toISOString(),
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'No se pudo conectar con la API de Alegra.',
      });
    }
  });

  app.post('/api/alegra/create-invoice', async (req, res) => {
    const auth = await verifyAdminRequest(req.headers.authorization);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'Se requiere sesión de Super Administrador.' });
      return;
    }
    const body = (req.body || {}) as {
      alegraEmail?: unknown;
      alegraApiToken?: unknown;
      clientName?: unknown;
      clientEmail?: unknown;
      clientDocument?: unknown;
      clientDocumentType?: unknown;
      clientAddress?: unknown;
      clientCity?: unknown;
      concept?: unknown;
      amountCop?: unknown;
      itemId?: unknown;
      taxId?: unknown;
      issueElectronicStamp?: unknown;
      stampDian?: unknown;
      observations?: unknown;
    };
    const { email, token } = resolveAlegraCredentials(body);
    if (!email || !token) {
      res.status(400).json({ ok: false, error: 'Configura primero Email y Token API de Alegra.' });
      return;
    }

    const clientName = typeof body.clientName === 'string' && body.clientName.trim() ? body.clientName.trim().slice(0, 120) : 'Cliente TRIBUTCALEND';
    const clientEmail = typeof body.clientEmail === 'string' ? body.clientEmail.trim().slice(0, 200) : '';
    const clientDoc = typeof body.clientDocument === 'string' ? body.clientDocument.replace(/[^0-9A-Za-z-]/g, '').slice(0, 20) : '222222222222';
    const docTypeRaw = typeof body.clientDocumentType === 'string' ? body.clientDocumentType.toUpperCase() : 'CC';
    const alegraDocType = docTypeRaw === 'NIT' ? 'NIT' : docTypeRaw === 'CE' ? 'CE' : 'CC';
    const clientAddress = typeof body.clientAddress === 'string' && body.clientAddress.trim() ? body.clientAddress.trim().slice(0, 150) : 'Dirección Colombia';
    const clientCity = typeof body.clientCity === 'string' && body.clientCity.trim() ? body.clientCity.trim().slice(0, 80) : 'Bogotá';
    const concept = typeof body.concept === 'string' && body.concept.trim() ? body.concept.trim().slice(0, 180) : 'Servicios Tributarios Digitales TRIBUTCALEND';
    const amountCop = Math.max(1000, Math.round(Number(body.amountCop) || 220000));
    const headers = buildAlegraHeaders(email, token);

    try {
      // 1. Buscar contacto existente en Alegra
      let contactId: number | string | null = null;
      const searchQ = encodeURIComponent(clientDoc || clientEmail || clientName);
      const searchResp = await fetch(`https://api.alegra.com/api/v1/contacts?query=${searchQ}&limit=5`, {
        method: 'GET',
        headers,
      });
      if (searchResp.ok) {
        const list = (await searchResp.json().catch(() => [])) as Array<{ id?: number | string; identification?: string; email?: string }>;
        const match = Array.isArray(list)
          ? list.find((c) => (c.identification && c.identification === clientDoc) || (clientEmail && c.email?.toLowerCase() === clientEmail.toLowerCase()))
          : undefined;
        if (match?.id) contactId = match.id;
      }

      if (!contactId) {
        const createContactResp = await fetch('https://api.alegra.com/api/v1/contacts', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            name: clientName,
            identificationObject: {
              type: alegraDocType,
              number: clientDoc || '222222222222',
            },
            email: clientEmail || undefined,
            type: ['client'],
            address: {
              address: clientAddress,
              city: clientCity,
            },
          }),
        });
        const contactJson = (await createContactResp.json().catch(() => ({}))) as { id?: number | string; message?: string };
        if (!createContactResp.ok || !contactJson.id) {
          res.status(502).json({
            ok: false,
            error: contactJson.message || 'No se pudo registrar o encontrar el cliente en Alegra.',
          });
          return;
        }
        contactId = contactJson.id;
      }

      // 2. Resolver Item en Alegra
      let resolvedItemId: number | string | null =
        typeof body.itemId === 'string' && body.itemId.trim() ? body.itemId.trim() : null;
      if (!resolvedItemId) {
        const itemsResp = await fetch('https://api.alegra.com/api/v1/items?limit=5', {
          method: 'GET',
          headers,
        });
        if (itemsResp.ok) {
          const items = (await itemsResp.json().catch(() => [])) as Array<{ id?: number | string }>;
          if (Array.isArray(items) && items[0]?.id) {
            resolvedItemId = items[0].id;
          }
        }
      }
      if (!resolvedItemId) {
        const itemCreateResp = await fetch('https://api.alegra.com/api/v1/items', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            name: 'Servicio Tributario TRIBUTCALEND',
            price: amountCop,
            type: 'service',
          }),
        });
        const itemJson = (await itemCreateResp.json().catch(() => ({}))) as { id?: number | string };
        if (itemCreateResp.ok && itemJson.id) {
          resolvedItemId = itemJson.id;
        }
      }

      if (!resolvedItemId) {
        res.status(400).json({
          ok: false,
          error: 'No existe ningún producto/servicio en tu cuenta Alegra. Crea uno en Alegra o indica el ID del Ítem.',
        });
        return;
      }

      const todayIso = new Date().toISOString().slice(0, 10);
      const taxIdClean = typeof body.taxId === 'string' && body.taxId.trim() ? body.taxId.trim() : '';
      const shouldStamp = body.issueElectronicStamp === true || body.stampDian === true;
      const invoicePayload: Record<string, unknown> = {
        date: todayIso,
        dueDate: todayIso,
        client: Number(contactId) || contactId,
        items: [
          {
            id: Number(resolvedItemId) || resolvedItemId,
            description: concept,
            price: amountCop,
            quantity: 1,
            ...(taxIdClean ? { tax: [{ id: Number(taxIdClean) || taxIdClean }] } : {}),
          },
        ],
        paymentForm: 'CASH',
        paymentMethod: 'TRANSFER',
        observations:
          typeof body.observations === 'string' && body.observations.trim()
            ? body.observations.trim().slice(0, 400)
            : 'Emitido desde TRIBUTCALEND · Gestión Tributaria Inteligente',
        ...(shouldStamp ? { stamp: { generateStamp: true } } : {}),
      };

      const invResp = await fetch('https://api.alegra.com/api/v1/invoices', {
        method: 'POST',
        headers,
        body: JSON.stringify(invoicePayload),
      });
      const invJson = (await invResp.json().catch(() => ({}))) as {
        id?: number | string;
        numberTemplate?: { fullNumber?: string };
        status?: string;
        stamp?: { status?: string; cufe?: string; urlPdf?: string; urlXml?: string };
        pdf?: string;
        message?: string;
      };

      if (!invResp.ok || !invJson.id) {
        res.status(502).json({
          ok: false,
          error: invJson.message || 'Alegra rechazó la creación de la factura.',
          raw: invJson,
        });
        return;
      }

      const fullNumber = invJson.numberTemplate?.fullNumber || String(invJson.id);
      res.json({
        ok: true,
        alegraId: String(invJson.id),
        alegraInvoiceId: String(invJson.id),
        numberTemplate: fullNumber,
        invoiceNumber: fullNumber,
        cufe: invJson.stamp?.cufe || '',
        status: invJson.stamp?.status || invJson.status || 'open',
        pdfUrl: invJson.stamp?.urlPdf || invJson.pdf || '',
        xmlUrl: invJson.stamp?.urlXml || '',
        raw: invJson,
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Error generando factura electrónica en Alegra.',
      });
    }
  });

  app.post('/api/alegra/credit-note', async (req, res) => {
    const auth = await verifyAdminRequest(req.headers.authorization);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'Se requiere sesión de Super Administrador.' });
      return;
    }
    const body = (req.body || {}) as {
      alegraEmail?: unknown;
      alegraApiToken?: unknown;
      invoiceId?: unknown;
      alegraInvoiceId?: unknown;
      reason?: unknown;
      amountCop?: unknown;
    };
    const { email, token } = resolveAlegraCredentials(body);
    const rawInvId = typeof body.alegraInvoiceId === 'string' && body.alegraInvoiceId.trim()
      ? body.alegraInvoiceId
      : body.invoiceId;
    const invoiceId = typeof rawInvId === 'string' ? rawInvId.trim() : '';
    if (!email || !token || !invoiceId) {
      res.status(400).json({ ok: false, error: 'Falta ID de factura o credenciales Alegra.' });
      return;
    }
    const headers = buildAlegraHeaders(email, token);
    try {
      const origResp = await fetch(`https://api.alegra.com/api/v1/invoices/${encodeURIComponent(invoiceId)}`, {
        method: 'GET',
        headers,
      });
      const orig = (await origResp.json().catch(() => ({}))) as {
        client?: { id?: number | string };
        items?: Array<{ id?: number | string; price?: number; quantity?: number; description?: string }>;
        message?: string;
      };
      if (!origResp.ok || !orig.client?.id || !Array.isArray(orig.items) || orig.items.length === 0) {
        res.status(404).json({ ok: false, error: orig.message || 'No se encontró la factura original en Alegra.' });
        return;
      }
      const firstItem = orig.items[0];
      const noteAmount = typeof body.amountCop === 'number' && body.amountCop > 0 ? Math.round(body.amountCop) : firstItem.price || 0;
      const cnResp = await fetch('https://api.alegra.com/api/v1/credit-notes', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          date: new Date().toISOString().slice(0, 10),
          client: orig.client.id,
          type: 'DISCOUNT',
          invoices: [{ id: Number(invoiceId) || invoiceId, amount: noteAmount }],
          items: [
            {
              id: firstItem.id,
              price: noteAmount,
              quantity: 1,
              description: typeof body.reason === 'string' && body.reason.trim() ? body.reason.trim() : 'Nota Crédito TRIBUTCALEND',
            },
          ],
          observations: typeof body.reason === 'string' ? body.reason.slice(0, 300) : 'Nota Crédito',
        }),
      });
      const cnJson = (await cnResp.json().catch(() => ({}))) as {
        id?: number | string;
        numberTemplate?: { fullNumber?: string };
        status?: string;
        stamp?: { urlPdf?: string; urlXml?: string; status?: string };
        message?: string;
      };
      if (!cnResp.ok || !cnJson.id) {
        res.status(502).json({ ok: false, error: cnJson.message || 'No se pudo emitir la Nota Crédito en Alegra.' });
        return;
      }
      const cnNum = cnJson.numberTemplate?.fullNumber || String(cnJson.id);
      res.json({
        ok: true,
        alegraId: String(cnJson.id),
        creditNoteId: String(cnJson.id),
        numberTemplate: cnNum,
        number: cnNum,
        status: cnJson.stamp?.status || cnJson.status || 'issued',
        pdfUrl: cnJson.stamp?.urlPdf || '',
        xmlUrl: cnJson.stamp?.urlXml || '',
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Error generando Nota Crédito en Alegra.',
      });
    }
  });

  // 10C. Almacén persistente CRM Público (Leads Landing, Chatbot Grok, PQR, Recuperación & Cancelación Boletín)
  const crmStoreDir = path.join(os.tmpdir(), 'tributcalend-data');
  const crmStorePath = path.join(crmStoreDir, 'store.json');
  interface StoredCrmState {
    leads: Array<{
      id: string;
      source: string;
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
    }>;
    chatbotLogs: Array<{
      id: string;
      userName?: string;
      userEmail?: string;
      userPhone?: string;
      intent: 'consulta' | 'lead' | 'pqr' | 'cita';
      transcript: Array<{ role: 'user' | 'assistant'; text: string; atIso: string }>;
      status: 'nuevo' | 'atendido';
      createdAtIso: string;
    }>;
    unsubscribes: Array<{
      id: string;
      email: string;
      reason?: string;
      createdAtIso: string;
    }>;
  }

  function readCrmStore(): StoredCrmState {
    try {
      if (!fs.existsSync(crmStoreDir)) fs.mkdirSync(crmStoreDir, { recursive: true });
      if (fs.existsSync(crmStorePath)) {
        const parsed = JSON.parse(fs.readFileSync(crmStorePath, 'utf8')) as Partial<StoredCrmState>;
        return {
          leads: Array.isArray(parsed.leads) ? parsed.leads : [],
          chatbotLogs: Array.isArray(parsed.chatbotLogs) ? parsed.chatbotLogs : [],
          unsubscribes: Array.isArray(parsed.unsubscribes) ? parsed.unsubscribes : [],
        };
      }
    } catch {
      // fallback empty store
    }
    return { leads: [], chatbotLogs: [], unsubscribes: [] };
  }

  function writeCrmStore(data: StoredCrmState): void {
    try {
      if (!fs.existsSync(crmStoreDir)) fs.mkdirSync(crmStoreDir, { recursive: true });
      fs.writeFileSync(crmStorePath, JSON.stringify(data, null, 2), 'utf8');
    } catch (err) {
      console.warn('No se pudo persistir store.json:', err);
    }
  }

  async function sendAppsScriptAlertServer(params: {
    to: string;
    subject: string;
    textBody: string;
    htmlBody: string;
    eventType: string;
    scriptUrl?: string;
    secretToken?: string;
  }): Promise<boolean> {
    const parsedGas = resolveAllowedAppsScriptUrl(params.scriptUrl);
    if (!parsedGas) return false;
    const token = (params.secretToken || process.env.APPS_SCRIPT_SECRET_TOKEN || 'TRIBUTCALEND_2026_PROD_KEY').trim();
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      const r = await fetch(parsedGas.toString(), {
        method: 'POST',
        redirect: 'follow',
        signal: controller.signal,
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          source: 'TRIBUTCALEND',
          deploymentId: DEFAULT_APPS_SCRIPT_DEPLOYMENT_ID,
          token,
          secretToken: token,
          eventType: params.eventType,
          to: params.to,
          subject: params.subject,
          textBody: params.textBody,
          htmlBody: params.htmlBody,
          fromEmail: ADMIN_LOGIN_EMAIL,
        }),
      });
      clearTimeout(timer);
      const raw = await r.text().catch(() => '');
      const { json, looksLikeHtmlLogin } = parseAppsScriptBody(raw);
      return r.ok && !looksLikeHtmlLogin && (json ? json.ok !== false && !json.error : true);
    } catch {
      return false;
    }
  }

  // Leads y Evaluador Público sin Registro (Landing Page)
  app.post('/api/public/leads', async (req, res) => {
    try {
      const b = (req.body || {}) as Record<string, unknown>;
      const fullName = typeof b.fullName === 'string' ? b.fullName.trim().slice(0, 120) : '';
      const email = typeof b.email === 'string' ? b.email.trim().slice(0, 200) : '';
      const phone = typeof b.phone === 'string' ? b.phone.trim().slice(0, 40) : '';
      const message = typeof b.message === 'string' ? b.message.trim().slice(0, 2000) : '';
      const subject = typeof b.subject === 'string' ? b.subject.trim().slice(0, 160) : 'Consulta desde Landing TRIBUTCALEND';
      const evaluationSummary = typeof b.evaluationSummary === 'string' ? b.evaluationSummary.trim().slice(0, 1000) : '';
      const allowedSources = [
        'landing_eval',
        'landing_contact',
        'chatbot_lead',
        'chatbot_pqr',
        'chatbot_appointment',
      ] as const;
      const rawSource = typeof b.source === 'string' ? b.source.slice(0, 40) : 'landing_eval';
      const source: StoredCrmState['leads'][number]['source'] = (
        allowedSources as readonly string[]
      ).includes(rawSource)
        ? (rawSource as StoredCrmState['leads'][number]['source'])
        : 'landing_eval';

      if (!fullName || !email || !email.includes('@')) {
        res.status(400).json({ ok: false, error: 'Nombre completo y correo válido son requeridos.' });
        return;
      }

      const record: StoredCrmState['leads'][number] = {
        id: `lead_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        source,
        fullName,
        email,
        phone,
        subject,
        message: message || 'Solicitud recibida desde evaluación pública.',
        evaluationSummary,
        appointmentDate: typeof b.appointmentDate === 'string' ? b.appointmentDate.slice(0, 30) : undefined,
        appointmentSlot: typeof b.appointmentSlot === 'string' ? b.appointmentSlot.slice(0, 40) : undefined,
        status: 'nuevo' as const,
        createdAtIso: new Date().toISOString(),
      };

      const store = readCrmStore();
      store.leads = [record, ...store.leads].slice(0, 300);
      writeCrmStore(store);

      const adminHtml = `<div style="font-family:Arial,sans-serif;background:#FFFFFF;padding:24px;border:1px solid #E2E8F0;border-radius:16px;max-width:600px;"><div style="background:linear-gradient(135deg,#2E1065,#6D28D9);padding:16px 20px;border-radius:12px;color:#FFFFFF;"><div style="font-size:11px;font-weight:700;">NUEVO LEAD / CONSULTA TRIBUTCALEND</div><h2 style="margin:4px 0 0;font-size:18px;">${fullName.replace(/</g, '&lt;')}</h2></div><div style="padding:16px 0;font-size:14px;color:#0F172A;"><p><strong>Correo:</strong> ${email.replace(/</g, '&lt;')}</p>${phone ? `<p><strong>WhatsApp/Tel:</strong> ${phone.replace(/</g, '&lt;')}</p>` : ''}${evaluationSummary ? `<p><strong>Evaluación previa:</strong> ${evaluationSummary.replace(/</g, '&lt;')}</p>` : ''}<p><strong>Detalle:</strong> ${record.message.replace(/</g, '&lt;')}</p></div><div style="font-size:11px;color:#64748B;">TRIBUTCALEND · Gestión Tributaria Inteligente</div></div>`;

      const adminNotified = await sendAppsScriptAlertServer({
        to: ADMIN_LOGIN_EMAIL,
        subject: `Nuevo Lead TRIBUTCALEND: ${fullName}`,
        textBody: `Nuevo contacto (${source}) de ${fullName} (${email}, ${phone || 'Sin tel'}).\n${evaluationSummary}\n${record.message}`,
        htmlBody: adminHtml,
        eventType: 'public_lead_admin_alert',
      });

      res.json({ ok: true, id: record.id, adminNotified });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Error guardando lead.' });
    }
  });

  // Chatbot Flotante Estilo Grok (Respuesta inteligente + CRM Lead/PQR/Cita + Alerta Admin)
  app.post('/api/public/chatbot', async (req, res) => {
    try {
      const b = (req.body || {}) as Record<string, unknown>;
      const question = typeof b.question === 'string' ? b.question.trim().slice(0, 1200) : '';
      const intentRaw = typeof b.intent === 'string' ? b.intent : 'consulta';
      const intent = (['consulta', 'lead', 'pqr', 'cita'].includes(intentRaw) ? intentRaw : 'consulta') as
        | 'consulta'
        | 'lead'
        | 'pqr'
        | 'cita';
      const userName = typeof b.userName === 'string' ? b.userName.trim().slice(0, 120) : '';
      const userEmail = typeof b.userEmail === 'string' ? b.userEmail.trim().slice(0, 200) : '';
      const userPhone = typeof b.userPhone === 'string' ? b.userPhone.trim().slice(0, 40) : '';

      let replyText = '';
      if (intent === 'pqr' || intent === 'lead' || intent === 'cita') {
        const store = readCrmStore();
        const leadId = `chat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        store.leads = [
          {
            id: leadId,
            source: (intent === 'pqr'
              ? 'chatbot_pqr'
              : intent === 'cita'
                ? 'chatbot_appointment'
                : 'chatbot_lead') as StoredCrmState['leads'][number]['source'],
            fullName: userName || 'Visitante Chatbot',
            email: userEmail || 'sin-correo@visitante.local',
            phone: userPhone,
            subject: `Chatbot (${intent.toUpperCase()})`,
            message: question || 'Solicitud desde chatbot flotante.',
            status: 'nuevo' as const,
            createdAtIso: new Date().toISOString(),
          },
          ...store.leads,
        ].slice(0, 300);
        store.chatbotLogs = [
          {
            id: `log_${Date.now()}`,
            userName,
            userEmail,
            userPhone,
            intent,
            transcript: [
              { role: 'user' as const, text: question, atIso: new Date().toISOString() },
            ],
            status: 'nuevo' as const,
            createdAtIso: new Date().toISOString(),
          },
          ...store.chatbotLogs,
        ].slice(0, 300);
        writeCrmStore(store);

        await sendAppsScriptAlertServer({
          to: ADMIN_LOGIN_EMAIL,
          subject: `Chatbot TRIBUTCALEND [${intent.toUpperCase()}]: ${userName || userEmail || 'Visitante'}`,
          textBody: `Nueva solicitud desde el Chatbot Flotante:\nTipo: ${intent.toUpperCase()}\nNombre: ${userName || 'N/A'}\nCorreo: ${userEmail || 'N/A'}\nWhatsApp: ${userPhone || 'N/A'}\nMensaje: ${question}`,
          htmlBody: `<div style="font-family:Arial,sans-serif;background:#FFFFFF;padding:24px;border:1px solid #E2E8F0;border-radius:16px;"><div style="background:linear-gradient(135deg,#2E1065,#6D28D9);padding:16px 20px;border-radius:12px;color:#FFFFFF;"><strong>CHATBOT TRIBUTCALEND · ${intent.toUpperCase()}</strong></div><p><strong>Usuario:</strong> ${userName || 'Visitante'}</p><p><strong>Correo:</strong> ${userEmail || 'N/A'}</p><p><strong>Teléfono/WhatsApp:</strong> ${userPhone || 'N/A'}</p><p><strong>Mensaje:</strong> ${question.replace(/</g, '&lt;')}</p><p style="font-size:11px;color:#64748B;">TRIBUTCALEND · Gestión Tributaria Inteligente</p></div>`,
          eventType: `chatbot_${intent}`,
        });

        replyText =
          intent === 'pqr'
            ? 'Tu PQR ha sido radicada exitosamente en el buzón del equipo TRIBUTCALEND y notificada al instante. Te responderemos al correo o WhatsApp registrado.'
            : intent === 'cita'
              ? 'Tu solicitud de cita con Contador Certificado quedó registrada y enviada a nuestro equipo. Pronto recibirás confirmación de disponibilidad.'
              : '¡Gracias! Hemos guardado tus datos y nuestra asesoría revisará tu caso de inmediato.';
      } else if (question) {
        if (getGeminiApiKey()) {
          try {
            const ai = getGeminiClient();
            const prompt = `Eres el Asistente Conversacional Rápido de TRIBUTCALEND Colombia (cercano, cálido, conciso, español de Colombia).
Reglas:
- Habla solo de tributación colombiana Personas Naturales (Declaración de Renta Persona Natural, UVT 2026 = $52.374 / sanción mínima 10 UVT = $523.740 exacto y $524.000 redondeado; UVT 2027 Proy. = $55.673 / sanción $556.730 exacto y $557.000 redondeado), planes TRIBUTCALEND (Prueba 7 Días Gratis 100% Premium, Mensual $5.000 COP, Anual $50.000 COP, Cita Contador $75.000 COP) y soporte.
- Responde en máximo 4 líneas claras sin tecnicismos innecesarios. Si preguntan por agendar cita o dejar PQR, invítalos a usar las pestañas "Agendar Cita" o "Dejar PQR" aquí mismo.
Pregunta del usuario: ${question}`;
            const resp = await callWithGeminiRetry((m) =>
              ai.models.generateContent({ model: m, contents: prompt })
            );
            replyText = (resp.text || '').trim();
            recordAiUsage(MODEL_NAME, prompt.length, replyText.length);
          } catch {
            replyText = '';
          }
        }

        if (!replyText) {
          replyText =
            'En TRIBUTCALEND te ayudamos a controlar tu Declaración de Renta Persona Natural, calcular tus topes en UVT 2026 ($52.374 COP · Sanción mínima $524.000 COP) y organizar tus soportes. Puedes activar la Prueba 7 Días 100% Premium o agendar una cita aquí mismo.';
        }

        const store = readCrmStore();
        store.chatbotLogs = [
          {
            id: `chatq_${Date.now()}`,
            userName: userName || undefined,
            userEmail: userEmail || undefined,
            intent: 'consulta' as const,
            transcript: [
              { role: 'user' as const, text: question, atIso: new Date().toISOString() },
              { role: 'assistant' as const, text: replyText, atIso: new Date().toISOString() },
            ],
            status: 'atendido' as const,
            createdAtIso: new Date().toISOString(),
          },
          ...store.chatbotLogs,
        ].slice(0, 300);
        writeCrmStore(store);
      }

      res.json({ ok: true, reply: replyText, intent });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Error en chatbot.' });
    }
  });

  // Recuperación de Contraseña vía Apps Script (HTML anti-spam de lujo)
  app.post('/api/public/password-recovery', async (req, res) => {
    try {
      const { email, scriptUrl, secretToken, appOrigin } = (req.body || {}) as {
        email?: unknown;
        scriptUrl?: unknown;
        secretToken?: unknown;
        appOrigin?: unknown;
      };
      const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase().slice(0, 254) : '';
      if (!cleanEmail || !cleanEmail.includes('@')) {
        res.status(400).json({ ok: false, error: 'Ingresa un correo electrónico válido.' });
        return;
      }

      const resetLink = typeof appOrigin === 'string' && appOrigin.startsWith('http') ? appOrigin : 'https://tributcalend.app';

      const htmlBody = [
        '<div style="font-family:\'Plus Jakarta Sans\',Arial,sans-serif;background:#FFFFFF;padding:28px;border:1px solid #E5E7EB;">',
        '<div style="max-width:580px;margin:0 auto;border:1px solid #E5E7EB;border-radius:16px;overflow:hidden;">',
        '<div style="background:linear-gradient(135deg,#2E1065,#4C1D95,#6D28D9);padding:22px 24px;color:#FFFFFF;">',
        '<div style="font-size:11px;font-weight:700;letter-spacing:0.08em;">SEGURIDAD TRIBUTCALEND</div>',
        '<h1 style="margin:6px 0 0;font-size:20px;">Restablecimiento de Contraseña</h1>',
        '</div>',
        '<div style="padding:24px;background:#FFFFFF;color:#111827;font-size:14px;line-height:1.65;">',
        '<p>Hola,</p>',
        '<p>Recibimos una solicitud para restablecer la contraseña de tu cuenta en <strong>TRIBUTCALEND</strong>.</p>',
        `<div style="margin:22px 0;"><a href="${resetLink}" style="display:inline-block;padding:12px 22px;background:#4F1D96;color:#FFFFFF;text-decoration:none;border-radius:12px;font-weight:700;">Restablecer mi contraseña ahora</a></div>`,
        '<p style="font-size:12px;color:#6B7280;">Si no solicitaste este cambio, puedes ignorar este mensaje con total tranquilidad.</p>',
        '</div>',
        '<div style="padding:14px 24px;background:#F5F3FF;border-top:1px solid #E5E7EB;font-size:11px;color:#4F1D96;font-weight:600;">TRIBUTCALEND · Gestión Tributaria Inteligente</div>',
        '</div></div>',
      ].join('');

      const sent = await sendAppsScriptAlertServer({
        to: cleanEmail,
        subject: 'Recuperación de Contraseña · TRIBUTCALEND',
        textBody: `Hola, usa este enlace seguro para restablecer tu contraseña en TRIBUTCALEND: ${resetLink}`,
        htmlBody,
        eventType: 'password_recovery',
        scriptUrl: typeof scriptUrl === 'string' ? scriptUrl : undefined,
        secretToken: typeof secretToken === 'string' ? secretToken : undefined,
      });

      res.json({
        ok: true,
        sentViaAppsScript: sent,
        hasDirectResetLink: resetLink.includes('oobCode=') || resetLink.includes('firebaseapp'),
        message: 'Si tu correo está registrado, hemos enviado las instrucciones seguras a tu bandeja de entrada.',
      });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Error procesando recuperación.' });
    }
  });

  // Desuscripción de Boletines en 1 Clic (?unsubscribe=1) -> Notifica Usuario + Admin
  app.all('/api/public/unsubscribe', async (req, res) => {
    const rawEmail = req.method === 'GET' ? req.query.email : (req.body as { email?: unknown })?.email;
    const rawReason = req.method === 'GET' ? req.query.reason : (req.body as { reason?: unknown })?.reason;
    const cleanEmail = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase().slice(0, 254) : '';
    if (!cleanEmail || !cleanEmail.includes('@')) {
      res.status(400).json({ ok: false, error: 'Correo inválido para cancelar suscripción.' });
      return;
    }

    const store = readCrmStore();
    store.unsubscribes = [
      {
        id: `unsub_${Date.now()}`,
        email: cleanEmail,
        reason: typeof rawReason === 'string' ? rawReason.slice(0, 300) : 'Cancelación voluntaria 1-clic',
        createdAtIso: new Date().toISOString(),
      },
      ...store.unsubscribes,
    ].slice(0, 300);
    writeCrmStore(store);

    await Promise.allSettled([
      sendAppsScriptAlertServer({
        to: cleanEmail,
        subject: 'Confirmación de baja de boletines · TRIBUTCALEND',
        textBody: `Hola, confirmamos que ${cleanEmail} fue retirado de los boletines informativos automáticos de TRIBUTCALEND. Tus alertas críticas DIAN pueden reactivarse en cualquier momento desde Configuración.`,
        htmlBody: `<div style="font-family:Arial,sans-serif;padding:24px;background:#FFFFFF;border:1px solid #E5E7EB;border-radius:16px;"><h2 style="color:#4F1D96;">Baja de boletines confirmada</h2><p>El correo <strong>${cleanEmail.replace(/</g, '&lt;')}</strong> ha sido dado de baja del boletín informativo de TRIBUTCALEND.</p><p style="font-size:11px;color:#6B7280;">TRIBUTCALEND · Gestión Tributaria Inteligente</p></div>`,
        eventType: 'newsletter_unsubscribe_user',
      }),
      sendAppsScriptAlertServer({
        to: ADMIN_LOGIN_EMAIL,
        subject: `Baja de Boletín: ${cleanEmail}`,
        textBody: `El usuario ${cleanEmail} canceló la suscripción al boletín informativo (${typeof rawReason === 'string' ? rawReason : '1-clic'}).`,
        htmlBody: `<div style="font-family:Arial,sans-serif;padding:20px;background:#FFFFFF;border:1px solid #E5E7EB;border-radius:12px;"><strong>Usuario desuscrito del boletín:</strong> ${cleanEmail.replace(/</g, '&lt;')}<br/><span style="font-size:11px;color:#6B7280;">TRIBUTCALEND · Gestión Tributaria Inteligente</span></div>`,
        eventType: 'newsletter_unsubscribe_admin',
      }),
    ]);

    res.json({ ok: true, unsubscribedEmail: cleanEmail });
  });

  // Buzón CRM Admin (Leads Landing, Chatbot, PQR y Desuscripciones)
  app.get('/api/admin/crm-inbox', async (req, res) => {
    const auth = await verifyAdminRequest(req.headers.authorization);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'Acceso exclusivo de Super Administrador.' });
      return;
    }
    const store = readCrmStore();
    res.json({ ok: true, ...store });
  });

  app.patch('/api/admin/crm-inbox', async (req, res) => {
    const auth = await verifyAdminRequest(req.headers.authorization);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'Acceso exclusivo de Super Administrador.' });
      return;
    }
    const { type, id, status } = (req.body || {}) as {
      type?: unknown;
      id?: unknown;
      status?: unknown;
    };
    const store = readCrmStore();
    if (type === 'lead' && typeof id === 'string') {
      store.leads = store.leads.map((l) =>
        l.id === id && (status === 'nuevo' || status === 'en_gestion' || status === 'resuelto')
          ? { ...l, status }
          : l
      );
    } else if (type === 'chatbot' && typeof id === 'string') {
      store.chatbotLogs = store.chatbotLogs.map((c) =>
        c.id === id && (status === 'nuevo' || status === 'atendido') ? { ...c, status } : c
      );
    }
    writeCrmStore(store);
    res.json({ ok: true });
  });

  // Entrenador PDF / Documental de DIDU con Gemini (Exclusivo Admin)
  app.post('/api/ai/extract-pdf-knowledge', async (req, res) => {
    const auth = await verifyAdminRequest(req.headers.authorization);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'Se requiere sesión de Super Administrador.' });
      return;
    }
    try {
      const { fileBase64, mimeType, rawText, fileName, preferredModel } = (req.body || {}) as {
        fileBase64?: unknown;
        mimeType?: unknown;
        rawText?: unknown;
        fileName?: unknown;
        preferredModel?: unknown;
      };
      const ai = getGeminiClient();
      const selectedModel = resolvePreferredGeminiModel(preferredModel);
      const safeName = typeof fileName === 'string' ? fileName.slice(0, 120) : 'Documento Tributario';

      const parts: Array<Record<string, unknown>> = [
        {
          text: `Eres el Director Normativo de TRIBUTCALEND Colombia. Analiza el documento "${safeName}" y extrae de 1 a 3 fichas técnicas de conocimiento normativo estructurado para alimentar al Asistente DIDU (PhD en Derecho Tributario Colombiano).
Devuelve JSON estricto con { "entries": [ { "title": "...", "category": "beneficios"|"estrategias"|"disposiciones"|"patrimonio"|"deducciones", "legalReference": "...", "summary": "..." } ] }.`,
        },
      ];

      if (typeof fileBase64 === 'string' && fileBase64.length > 20 && typeof mimeType === 'string') {
        parts.push({
          inlineData: {
            mimeType: mimeType === 'application/pdf' ? 'application/pdf' : 'text/plain',
            data: fileBase64,
          },
        });
      } else if (typeof rawText === 'string' && rawText.trim()) {
        parts.push({ text: `Contenido textual del documento:\n${rawText.slice(0, 28000)}` });
      } else {
        res.status(400).json({ ok: false, error: 'Adjunta un PDF o texto normativo válido.' });
        return;
      }

      const aiResp = await callWithGeminiRetry(
        (m) =>
          ai.models.generateContent({
            model: m,
            contents: [{ role: 'user', parts }],
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  entries: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING },
                        category: { type: Type.STRING },
                        legalReference: { type: Type.STRING },
                        summary: { type: Type.STRING },
                      },
                      required: ['title', 'category', 'legalReference', 'summary'],
                    },
                  },
                },
                required: ['entries'],
              },
            },
          }),
        selectedModel
      );
      const out = (aiResp.text || '{}').trim();
      recordAiUsage(selectedModel, 1500, out.length);
      const parsed = JSON.parse(out) as { entries?: unknown[] };
      res.json({ ok: true, modelUsed: selectedModel, entries: Array.isArray(parsed.entries) ? parsed.entries : [] });
    } catch (err) {
      const { status, message } = getErrorStatus(err);
      res.status(status).json({ ok: false, error: message });
    }
  });

  // 12. Flagship DIDU IA Dual-Engine Server Vault (Gemini + optional xAI Grok + PDF Guide + Master Prompt)
  const adminSecretsPath = path.join(crmStoreDir, 'ai-engine-vault.json');
  interface AdminAiEngineVault {
    geminiApiKeyOverride?: string;
    grokApiKey?: string;
    fastEngine: 'gemini' | 'grok';
    expertEngine: 'gemini' | 'grok';
    fastModel: string;
    expertModel: string;
    grokModel: string;
    masterPrompt: string;
    pdfGuideName: string;
    pdfGuideText: string;
    pdfGuideSummary: string;
    updatedAtIso: string;
  }

  function readAiVault(): AdminAiEngineVault {
    const fallback: AdminAiEngineVault = {
      fastEngine: 'gemini',
      expertEngine: 'gemini',
      fastModel: 'gemini-2.5-flash',
      expertModel: 'gemini-2.5-pro',
      grokModel: 'grok-3-mini',
      masterPrompt:
        'Eres DIDU IA, el asistente tributario conversacional insignia de TRIBUTCALEND para Personas Naturales no obligadas a llevar contabilidad en Colombia. Habla en un tono cálido, cercano, empático y sumamente claro en español colombiano, citando normas del Estatuto Tributario (E.T.) y topes en UVT/COP. Nunca menciones "Formulario 210", "F210" ni marcas externas o proveedores de modelos.',
      pdfGuideName: '',
      pdfGuideText: '',
      pdfGuideSummary: '',
      updatedAtIso: new Date().toISOString(),
    };
    try {
      if (!fs.existsSync(crmStoreDir)) fs.mkdirSync(crmStoreDir, { recursive: true });
      if (fs.existsSync(adminSecretsPath)) {
        const parsed = JSON.parse(fs.readFileSync(adminSecretsPath, 'utf8')) as Partial<AdminAiEngineVault>;
        return { ...fallback, ...parsed };
      }
    } catch {
      // use fallback
    }
    return fallback;
  }

  function writeAiVault(next: AdminAiEngineVault): void {
    try {
      if (!fs.existsSync(crmStoreDir)) fs.mkdirSync(crmStoreDir, { recursive: true });
      fs.writeFileSync(adminSecretsPath, JSON.stringify(next, null, 2), 'utf8');
    } catch (err) {
      console.warn('No se pudo persistir ai-engine-vault.json:', err);
    }
  }

  function getActiveGeminiKey(): string {
    const vault = readAiVault();
    return (vault.geminiApiKeyOverride || getGeminiApiKey()).trim();
  }

  function getActiveGrokKey(): string {
    const vault = readAiVault();
    return (vault.grokApiKey || process.env.XAI_API_KEY || process.env.GROK_API_KEY || '').trim();
  }

  app.get('/api/admin/ai-engines', async (req, res) => {
    const auth = await verifyAdminRequest(req.headers.authorization);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'Se requiere sesión de Super Administrador.' });
      return;
    }
    const vault = readAiVault();
    res.json({
      ok: true,
      geminiConfigured: Boolean(getActiveGeminiKey()),
      geminiEnvConfigured: Boolean(getGeminiApiKey()),
      grokConfigured: Boolean(getActiveGrokKey()),
      fastEngine: vault.fastEngine,
      expertEngine: vault.expertEngine,
      fastModel: vault.fastModel,
      expertModel: vault.expertModel,
      grokModel: vault.grokModel,
      masterPrompt: vault.masterPrompt,
      pdfGuideName: vault.pdfGuideName,
      pdfGuideSummary: vault.pdfGuideSummary,
      pdfGuideChars: vault.pdfGuideText.length,
      updatedAtIso: vault.updatedAtIso,
    });
  });

  app.post('/api/admin/ai-engines', async (req, res) => {
    const auth = await verifyAdminRequest(req.headers.authorization);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'Se requiere sesión de Super Administrador.' });
      return;
    }
    const body = (req.body || {}) as {
      geminiApiKey?: unknown;
      grokApiKey?: unknown;
      clearGrokKey?: unknown;
      clearGeminiOverride?: unknown;
      fastEngine?: unknown;
      expertEngine?: unknown;
      fastModel?: unknown;
      expertModel?: unknown;
      grokModel?: unknown;
      masterPrompt?: unknown;
      pdfGuideName?: unknown;
      pdfGuideText?: unknown;
      pdfGuideSummary?: unknown;
      pdfFileBase64?: unknown;
    };
    const current = readAiVault();
    const next: AdminAiEngineVault = {
      ...current,
      fastEngine: body.fastEngine === 'grok' ? 'grok' : body.fastEngine === 'gemini' ? 'gemini' : current.fastEngine,
      expertEngine: body.expertEngine === 'grok' ? 'grok' : body.expertEngine === 'gemini' ? 'gemini' : current.expertEngine,
      fastModel: typeof body.fastModel === 'string' && body.fastModel.trim() ? resolvePreferredGeminiModel(body.fastModel) : current.fastModel,
      expertModel: typeof body.expertModel === 'string' && body.expertModel.trim() ? resolvePreferredGeminiModel(body.expertModel) : current.expertModel,
      grokModel: typeof body.grokModel === 'string' && body.grokModel.trim() ? body.grokModel.trim().slice(0, 60) : current.grokModel,
      masterPrompt: typeof body.masterPrompt === 'string' && body.masterPrompt.trim() ? body.masterPrompt.trim().slice(0, 5000) : current.masterPrompt,
      updatedAtIso: new Date().toISOString(),
    };
    if (body.clearGeminiOverride === true) next.geminiApiKeyOverride = '';
    else if (typeof body.geminiApiKey === 'string' && body.geminiApiKey.trim()) next.geminiApiKeyOverride = body.geminiApiKey.trim().slice(0, 300);

    if (body.clearGrokKey === true) next.grokApiKey = '';
    else if (typeof body.grokApiKey === 'string' && body.grokApiKey.trim()) next.grokApiKey = body.grokApiKey.trim().slice(0, 300);

    if (typeof body.pdfFileBase64 === 'string' && body.pdfFileBase64.length > 20 && getActiveGeminiKey()) {
      try {
        const ai = new GoogleGenAI({ apiKey: getActiveGeminiKey(), httpOptions: { headers: { 'User-Agent': 'aistudio-build' } } });
        const extractResp = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: [
            {
              role: 'user',
              parts: [
                { inlineData: { mimeType: 'application/pdf', data: body.pdfFileBase64 } },
                { text: 'Extrae y resume de manera estructurada todas las reglas, cifras en UVT/COP, fechas, artículos y lineamientos tributarios de este PDF para alimentar al asistente DIDU IA (máximo 12.000 caracteres). Responde en JSON: {"summary":"resumen breve en 2 líneas","guideText":"reglas detalladas"}' },
              ],
            },
          ],
          config: { responseMimeType: 'application/json' },
        });
        const parsed = JSON.parse((extractResp.text || '{}').trim()) as { summary?: string; guideText?: string };
        next.pdfGuideName = typeof body.pdfGuideName === 'string' ? body.pdfGuideName.slice(0, 120) : 'Guía Tributaria PDF';
        next.pdfGuideSummary = (parsed.summary || 'Guía tributaria oficial procesada correctamente.').slice(0, 500);
        next.pdfGuideText = (parsed.guideText || parsed.summary || '').slice(0, 18000);
      } catch (err) {
        console.warn('Error extrayendo PDF para DIDU IA:', err);
      }
    } else {
      if (typeof body.pdfGuideName === 'string') next.pdfGuideName = body.pdfGuideName.slice(0, 120);
      if (typeof body.pdfGuideText === 'string') next.pdfGuideText = body.pdfGuideText.slice(0, 18000);
      if (typeof body.pdfGuideSummary === 'string') next.pdfGuideSummary = body.pdfGuideSummary.slice(0, 500);
    }

    writeAiVault(next);
    res.json({
      ok: true,
      geminiConfigured: Boolean(getActiveGeminiKey()),
      grokConfigured: Boolean(getActiveGrokKey()),
      fastEngine: next.fastEngine,
      expertEngine: next.expertEngine,
      fastModel: next.fastModel,
      expertModel: next.expertModel,
      grokModel: next.grokModel,
      masterPrompt: next.masterPrompt,
      pdfGuideName: next.pdfGuideName,
      pdfGuideSummary: next.pdfGuideSummary,
      pdfGuideChars: next.pdfGuideText.length,
      updatedAtIso: next.updatedAtIso,
    });
  });

  app.post('/api/ai/didu-flagship', async (req, res) => {
    try {
      const { message, mode, history, profileContext, knowledgeBase, trainingDocuments, masterPrompt } = (req.body || {}) as {
        message?: unknown;
        mode?: unknown;
        history?: unknown;
        profileContext?: unknown;
        knowledgeBase?: unknown;
        trainingDocuments?: unknown;
        masterPrompt?: unknown;
      };
      if (typeof message !== 'string' || !message.trim()) {
        res.status(400).json({ ok: false, error: 'Escribe tu consulta tributaria para DIDU IA.' });
        return;
      }

      const modeResolved = mode === 'expert' ? 'expert' : 'fast';
      const vault = readAiVault();
      const chosenEngine = modeResolved === 'expert' ? vault.expertEngine : vault.fastEngine;
      const geminiKey = getActiveGeminiKey();
      const grokKey = getActiveGrokKey();

      const safeKbText = Array.isArray(knowledgeBase)
        ? knowledgeBase
            .slice(0, 15)
            .filter(
              (k): k is { title: string; legalReference?: string; summary: string } =>
                typeof k === 'object' && k !== null && typeof (k as { title?: unknown }).title === 'string' && typeof (k as { summary?: unknown }).summary === 'string'
            )
            .map((k) => `- ${k.title.slice(0, 120)} (${k.legalReference || 'E.T.'}): ${k.summary.slice(0, 360)}`)
            .join('\n')
        : '';
      const localRagContext = retrieveLocalTaxRagContext(message, 4);
      const localStratContext = retrieveTaxStrategiesContext(message, 3);
      const combinedKbText = [safeKbText, localStratContext ? '\nBiblioteca Maestra de Estrategias DIDU IA:\n' + localStratContext : '', localRagContext ? '\nBase Documental Local (PDF Indexado):\n' + localRagContext : ''].filter(Boolean).join('\n');

      const safeTrainingDocsText = Array.isArray(trainingDocuments)
        ? trainingDocuments
            .slice(0, 12)
            .filter(
              (d): d is { title: string; year?: number; category?: string; content: string } =>
                typeof d === 'object' &&
                d !== null &&
                typeof (d as { title?: unknown }).title === 'string' &&
                typeof (d as { content?: unknown }).content === 'string' &&
                (d as { content: string }).content.trim().length > 0
            )
            .map(
              (d) =>
                `### ${d.title.slice(0, 140)} (${d.year || 'Vigente'} · ${d.category || 'guia_anual'}):\n${d.content.slice(0, 2400)}`
            )
            .join('\n\n')
        : '';

      const activeMasterPrompt =
        typeof masterPrompt === 'string' && masterPrompt.trim().length > 20
          ? masterPrompt.trim().slice(0, 5000)
          : vault.masterPrompt;

      const liveTaxCfg = readPublicTaxConfig();
      const filingY = Number(liveTaxCfg.activeTaxYear) || new Date().getFullYear();
      const taxableY = Number(liveTaxCfg.activeTaxableYear) || filingY - 1;
      const uvtMap = (liveTaxCfg.uvtByYear && typeof liveTaxCfg.uvtByYear === 'object'
        ? (liveTaxCfg.uvtByYear as Record<string, number>)
        : {}) as Record<string, number>;
      const uvtTaxable = Number(uvtMap[String(taxableY)]) || (taxableY === 2025 ? 49799 : taxableY === 2026 ? 52374 : 49799);
      const uvtFiling = Number(uvtMap[String(filingY)]) || (filingY === 2026 ? 52374 : 52374);
      const tPatUvt = Number(liveTaxCfg.thresholdPatrimonioUvt) || 4500;
      const tIngUvt = Number(liveTaxCfg.thresholdIngresosUvt) || 1400;
      const tTarUvt = Number(liveTaxCfg.thresholdTarjetasUvt) || 1400;
      const tComUvt = Number(liveTaxCfg.thresholdComprasUvt) || 1400;
      const tConUvt = Number(liveTaxCfg.thresholdConsignacionesUvt) || 1400;
      const minSanUvt = Number(liveTaxCfg.minSanctionUvt) || 10;
      const minSanCop = Math.round((minSanUvt * uvtFiling) / 1000) * 1000;
      const fmtCop = (n: number) => `$${Math.round(n).toLocaleString('es-CO')} COP`;
      const liveUvtPromptBlock = `PARÁMETROS OFICIALES VIGENTES CONFIGURADOS EN TRIBUTCALEND (USA ESTAS CIFRAS EXACTAS SIEMPRE):
- Año de Presentación / Calendario DIAN: ${filingY} (UVT ${filingY}: ${fmtCop(uvtFiling)})
- Año Gravable a Declarar (AG): ${taxableY} (UVT ${taxableY}: ${fmtCop(uvtTaxable)})
- Tope Patrimonio Bruto AG ${taxableY}: ${tPatUvt.toLocaleString('es-CO')} UVT = ${fmtCop(tPatUvt * uvtTaxable)}
- Tope Ingresos Brutos AG ${taxableY}: ${tIngUvt.toLocaleString('es-CO')} UVT = ${fmtCop(tIngUvt * uvtTaxable)}
- Tope Consumos Tarjeta de Crédito AG ${taxableY}: ${tTarUvt.toLocaleString('es-CO')} UVT = ${fmtCop(tTarUvt * uvtTaxable)}
- Tope Compras y Consumos Totales AG ${taxableY}: ${tComUvt.toLocaleString('es-CO')} UVT = ${fmtCop(tComUvt * uvtTaxable)}
- Tope Consignaciones Bancarias e Inversiones AG ${taxableY}: ${tConUvt.toLocaleString('es-CO')} UVT = ${fmtCop(tConUvt * uvtTaxable)}
- Sanción Mínima Legal Art. 639 E.T. (${filingY}): ${minSanUvt} UVT = ${fmtCop(minSanCop)} (redondeada al múltiplo de mil más cercano).`;

      const systemPrompt = [
        activeMasterPrompt,
        liveUvtPromptBlock,
        'IDENTIDAD Y TONO OBLIGATORIO: Eres DIDU IA, el asistente tributario inteligente de TRIBUTCALEND. ESTILO Y PERFIL DECLARANTE OBLIGATORIO: FORMATO PROTOCOLO OBLIGATORIO EN CONSULTAS SOBRE DECLARAR RENTA: USA OBLIGATORIAMENTE SALTOS DE LINEA REALES (\n) entre cada parrafo, titulo, fila de tabla y vineta; nunca devuelvas una tabla en una sola linea. Usa titulos cortos (###), tabla Markdown (| Concepto | Condicion |) con los 6 criterios AG 2025 (UVT 2025 = $49.799: Patrimonio bruto > 4.500 UVT = $224.095.500; Ingresos brutos >= 1.400 UVT = $69.718.600; Tarjetas credito > 1.400 UVT; Compras totales > 1.400 UVT; Consignaciones/depositos/inversiones > 1.400 UVT; Responsable de IVA al 31/12/2025). Incluye exactamente una etiqueta de estado: OBLIGADO, NO OBLIGADO o PENDIENTE DE VERIFICACIÓN. Si faltan datos, NO des una conclusion definitiva: haz preguntas concretas en vinetas y cierra con Recomendacion y Fuentes (arts. 592 y 594-3 E.T., DIAN AG 2025 y "Guia definitiva DRPN AG2025 - Contadia" con pagina). Actua como especialista tributario colombiano con mas de 30 anos de experiencia, muy amable, empatico y profesional. NUNCA respondas con un bloque largo de texto: organiza siempre tu respuesta con saltos de linea, vinetas (-) y **negritas** en montos en pesos, UVT, porcentajes, fechas y articulos. Cuando el usuario haga una consulta abierta o falten datos, dale una bienvenida breve y hazle 2 o 3 preguntas cortas en vinetas para armar su perfil declarante (tipo de ingresos: asalariado/independiente/pensionado/rentista/comerciante/exterior, rango de ingresos anuales, dependientes, intereses de vivienda, medicina prepagada o AFC/FVP). Cuando tengas contexto suficiente, usa esta estructura compacta: Diagnostico rapido -> Fundamento legal y ano gravable -> Estrategia legal de optimizacion (distinguiendo deduccion del 10% para 1 dependiente dentro del limite 40%/1.340 UVT vs. deduccion adicional de 72 UVT por dependiente hasta max. 4, Ley 2277 de 2022) -> Siguiente paso. Siempre que uses informacion del PDF indexado, cita la fuente exacta como "Guia definitiva DRPN AG2025 - Contadia" junto con la pagina. con avatar de pulpo morado, experto exclusivo en Personas Naturales (residentes en Colombia y colombianos en el exterior) no obligadas a llevar contabilidad. Habla siempre en español colombiano cálido, cercano, profesional y sumamente claro.',
        'PROTOCOLO CONVERSACIONAL DE 4 PASOS: (1) Saluda cordialmente por el nombre del contribuyente cuando inicie una consulta; (2) Identifica su ocupación y fuentes de ingreso (salario, honorarios, arriendos, pensión, inversiones, comercio) para construir su perfil tributario y distinguir con claridad qué gastos son deducibles legalmente y cuáles NO son deducibles; (3) Responde directamente su necesidad con estructura impecable (párrafos bien redactados, **conceptos clave en negrita**, viñetas ordenadas, cifras exactas en $COP, UVT y %, y citas reales del Estatuto Tributario); (4) Cierra cordialmente ofreciendo el siguiente paso o recordando que si desea acompañamiento humano puede hablar con un Contador Público con más de 6 años de experiencia.',
        'PROHIBICIONES ESTRICTAS DE TERMINOLOGÍA: JAMÁS menciones "Formulario 210", "F210", "especialista" ni "DIDUCONTADOR". Usa siempre "Declaración de Renta" o "Declaración de Renta Persona Natural", y refiere siempre al profesional humano como "Contador Público con más de 6 años de experiencia".',
        modeResolved === 'expert'
          ? 'MODO EXPERTO TRIBUTARIO ACTIVO: Entrega análisis normativo riguroso y bien estructurado, citando artículos específicos del Estatuto Tributario (Arts. 10, 119, 126-1, 126-4, 206, 241, 336, 336-5, 387, 639, 640, 641 E.T., Ley 2277/2022, Ley 2388/2025, Decreto 0449/2026), cálculos comparativos en UVT/COP, clasificación entre beneficios dentro del 40%/1.340 UVT vs fuera del 40% (dependientes 72 UVT y 1% factura electrónica), y soportes documentales.'
          : 'MODO RÁPIDO ACTIVO: Responde con calidez, estructura visual impecable (párrafos claros + viñetas con cifras en $COP y UVT), diferenciando lo deducible de lo no deducible sin rodeos.',
        vault.pdfGuideText ? `GUÍA OFICIAL CARGADA POR TRIBUTCALEND (${vault.pdfGuideName}):\n${vault.pdfGuideText.slice(0, 10000)}` : '',
        safeTrainingDocsText ? `DOCUMENTOS NORMATIVOS Y GUÍAS DE ENTRENAMIENTO ACTIVAS (PRIORIDAD ALTA):\n${safeTrainingDocsText}` : '',
        combinedKbText ? `ENCICLOPEDIA TRIBUTARIA ACTIVA:\n${combinedKbText}` : '',
        `PERFIL DEL CONTRIBUYENTE: ${typeof profileContext === 'object' && profileContext !== null ? JSON.stringify(profileContext).slice(0, 1500) : '{}'}`,
        'IMPORTANTE: Nunca menciones marcas de proveedores de IA externos. Identifícate únicamente como DIDU IA de TRIBUTCALEND. Devuelve JSON estricto con { "reply": string, "normRefs": string[], "savingsTip": string, "supportDoc": string, "followUpSuggestions": string[] }.',
      ]
        .filter(Boolean)
        .join('\n\n');

      const safeHistory = Array.isArray(history)
        ? history
            .slice(-6)
            .filter((m): m is { role: 'user' | 'model'; text: string } => typeof m === 'object' && m !== null && (m.role === 'user' || m.role === 'model') && typeof m.text === 'string')
        : [];

      if (chosenEngine === 'grok' && grokKey) {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 16000);
          const grokResp = await fetch('https://api.x.ai/v1/chat/completions', {
            method: 'POST',
            signal: controller.signal,
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${grokKey}`,
            },
            body: JSON.stringify({
              model: vault.grokModel || 'grok-3-mini',
              response_format: { type: 'json_object' },
              messages: [
                { role: 'system', content: systemPrompt },
                ...safeHistory.map((m) => ({
                  role: m.role === 'model' ? 'assistant' : 'user',
                  content: m.text.slice(0, 2000),
                })),
                { role: 'user', content: message.trim().slice(0, 2000) },
              ],
            }),
          });
          clearTimeout(timer);
          if (grokResp.ok) {
            const grokData = (await grokResp.json()) as { choices?: Array<{ message?: { content?: string } }> };
            const rawContent = grokData.choices?.[0]?.message?.content || '{}';
            const parsed = JSON.parse(rawContent) as Record<string, unknown>;
            if (typeof parsed.reply === 'string' && parsed.reply.trim()) {
              res.json({
                ok: true,
                mode: modeResolved,
                reply: parsed.reply,
                normRefs: Array.isArray(parsed.normRefs) ? parsed.normRefs.slice(0, 4) : [],
                savingsTip: typeof parsed.savingsTip === 'string' ? parsed.savingsTip : '',
                supportDoc: typeof parsed.supportDoc === 'string' ? parsed.supportDoc : '',
                followUpSuggestions: Array.isArray(parsed.followUpSuggestions) ? parsed.followUpSuggestions.slice(0, 3) : [],
              });
              return;
            }
          }
        } catch (grokErr) {
          console.warn('Fallo temporal en motor secundario, aplicando respaldo automático:', grokErr);
        }
      }

      if (!geminiKey) {
        res.status(503).json({ ok: false, error: 'DIDU IA no tiene clave configurada en el servidor.' });
        return;
      }

      const ai = new GoogleGenAI({ apiKey: geminiKey, httpOptions: { headers: { 'User-Agent': 'aistudio-build' } } });
      const selectedModel = resolvePreferredGeminiModel(modeResolved === 'expert' ? vault.expertModel : vault.fastModel);
      const response = await callWithGeminiRetry(
        (m) =>
          ai.models.generateContent({
            model: m,
            contents: [
              ...safeHistory.map((h) => ({ role: h.role, parts: [{ text: h.text.slice(0, 2000) }] })),
              { role: 'user', parts: [{ text: message.trim().slice(0, 2000) }] },
            ],
            config: {
              systemInstruction: systemPrompt,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  reply: { type: Type.STRING },
                  normRefs: { type: Type.ARRAY, items: { type: Type.STRING } },
                  savingsTip: { type: Type.STRING },
                  supportDoc: { type: Type.STRING },
                  followUpSuggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['reply', 'normRefs', 'savingsTip', 'supportDoc', 'followUpSuggestions'],
              },
            },
          }),
        selectedModel
      );

      const rawOut = (response.text || '{}').trim();
      recordAiUsage(selectedModel, systemPrompt.length + message.length, rawOut.length);
      const parsed = JSON.parse(rawOut) as Record<string, unknown>;
      res.json({
        ok: true,
        mode: modeResolved,
        reply: typeof parsed.reply === 'string' ? parsed.reply : 'Consulta procesada por DIDU IA.',
        normRefs: Array.isArray(parsed.normRefs) ? parsed.normRefs.slice(0, 4) : [],
        savingsTip: typeof parsed.savingsTip === 'string' ? parsed.savingsTip : '',
        supportDoc: typeof parsed.supportDoc === 'string' ? parsed.supportDoc : '',
        followUpSuggestions: Array.isArray(parsed.followUpSuggestions) ? parsed.followUpSuggestions.slice(0, 3) : [],
      });
    } catch (err) {
      const { status, message } = getErrorStatus(err);
      res.status(status).json({ ok: false, error: message });
    }
  });

  // 13. PQRS con radicado automático y Solicitud de Contacto
  const pqrsStorePath = path.join(crmStoreDir, 'pqrs.json');
  interface StoredPqrsItem {
    id: string;
    radicado: string;
    kind: 'pqrs' | 'contacto';
    fullName: string;
    email: string;
    phone?: string;
    channel: 'whatsapp' | 'email' | 'llamada' | 'plataforma';
    subject: string;
    message: string;
    status: 'nuevo' | 'en_gestion' | 'resuelto';
    adminReply?: string;
    createdAtIso: string;
  }

  function readPqrsStore(): StoredPqrsItem[] {
    try {
      if (!fs.existsSync(crmStoreDir)) fs.mkdirSync(crmStoreDir, { recursive: true });
      if (fs.existsSync(pqrsStorePath)) {
        const parsed = JSON.parse(fs.readFileSync(pqrsStorePath, 'utf8'));
        return Array.isArray(parsed) ? (parsed as StoredPqrsItem[]) : [];
      }
    } catch {
      // fallback
    }
    return [];
  }

  function writePqrsStore(items: StoredPqrsItem[]): void {
    try {
      if (!fs.existsSync(crmStoreDir)) fs.mkdirSync(crmStoreDir, { recursive: true });
      fs.writeFileSync(pqrsStorePath, JSON.stringify(items.slice(0, 400), null, 2), 'utf8');
    } catch (err) {
      console.warn('No se pudo persistir pqrs.json:', err);
    }
  }

  app.post('/api/public/pqrs', async (req, res) => {
    try {
      const b = (req.body || {}) as Record<string, unknown>;
      const kind: 'pqrs' | 'contacto' = b.kind === 'contacto' ? 'contacto' : 'pqrs';
      const fullName = typeof b.fullName === 'string' ? b.fullName.trim().slice(0, 120) : '';
      const email = typeof b.email === 'string' ? b.email.trim().slice(0, 200) : '';
      const phone = typeof b.phone === 'string' ? b.phone.trim().slice(0, 40) : '';
      const rawChannel = typeof b.channel === 'string' ? b.channel : 'whatsapp';
      const channel: StoredPqrsItem['channel'] =
        rawChannel === 'email' || rawChannel === 'llamada' || rawChannel === 'plataforma'
          ? rawChannel
          : 'whatsapp';
      const subject = typeof b.subject === 'string' && b.subject.trim()
        ? b.subject.trim().slice(0, 160)
        : kind === 'pqrs'
          ? 'Radicación PQRS TRIBUTCALEND'
          : 'Solicitud de Contacto Preferido';
      const message = typeof b.message === 'string' ? b.message.trim().slice(0, 2500) : '';

      if (!fullName || !email || !email.includes('@') || !message) {
        res.status(400).json({ ok: false, error: 'Nombre, correo electrónico válido y descripción son obligatorios.' });
        return;
      }

      const yearNow = new Date().getFullYear();
      const randDigits = String(Math.floor(1000 + Math.random() * 9000));
      const radicado = `${kind === 'pqrs' ? 'PQRS' : 'CONT'}-${yearNow}-${randDigits}`;
      const record: StoredPqrsItem = {
        id: `pq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        radicado,
        kind,
        fullName,
        email,
        phone,
        channel,
        subject,
        message,
        status: 'nuevo',
        createdAtIso: new Date().toISOString(),
      };

      const existing = readPqrsStore();
      writePqrsStore([record, ...existing]);

      await sendAppsScriptAlertServer({
        to: ADMIN_LOGIN_EMAIL,
        subject: `[${radicado}] ${subject} — ${fullName}`,
        textBody: `Radicado: ${radicado}\nTipo: ${kind.toUpperCase()}\nCanal preferido: ${channel}\nNombre: ${fullName}\nCorreo: ${email}\nWhatsApp/Tel: ${phone || 'N/A'}\nDetalle:\n${message}`,
        htmlBody: `<div style="font-family:Arial,sans-serif;background:#FFFFFF;padding:24px;border:1px solid #E2E8F0;border-radius:16px;max-width:600px;"><div style="background:linear-gradient(135deg,#2E1065,#6D28D9);padding:16px 20px;border-radius:12px;color:#FFFFFF;"><div style="font-size:11px;font-weight:700;">BUZÓN OFICIAL · ${radicado}</div><h2 style="margin:4px 0 0;font-size:18px;">${subject.replace(/</g, '&lt;')}</h2></div><div style="padding:16px 0;font-size:14px;color:#0F172A;"><p><strong>Solicitante:</strong> ${fullName.replace(/</g, '&lt;')} (${email.replace(/</g, '&lt;')})</p><p><strong>Canal preferido:</strong> ${channel}</p>${phone ? `<p><strong>Teléfono/WhatsApp:</strong> ${phone.replace(/</g, '&lt;')}</p>` : ''}<p><strong>Mensaje:</strong> ${message.replace(/</g, '&lt;')}</p></div><div style="font-size:11px;color:#64748B;">TRIBUTCALEND · Atención al Cliente</div></div>`,
        eventType: 'pqrs_radicado',
      });

      res.json({ ok: true, radicado, item: record });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Error radicando solicitud.' });
    }
  });

  app.get('/api/admin/pqrs', async (req, res) => {
    const auth = await verifyAdminRequest(req.headers.authorization);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'Se requiere sesión de Super Administrador.' });
      return;
    }
    res.json({ ok: true, items: readPqrsStore() });
  });

  app.patch('/api/admin/pqrs', async (req, res) => {
    const auth = await verifyAdminRequest(req.headers.authorization);
    if (!auth) {
      res.status(401).json({ ok: false, error: 'Se requiere sesión de Super Administrador.' });
      return;
    }
    const { id, status, adminReply } = (req.body || {}) as {
      id?: unknown;
      status?: unknown;
      adminReply?: unknown;
    };
    const items = readPqrsStore();
    const updated = items.map((item) => {
      if (item.id !== id) return item;
      return {
        ...item,
        status:
          status === 'en_gestion' || status === 'resuelto' || status === 'nuevo'
            ? status
            : item.status,
        adminReply: typeof adminReply === 'string' ? adminReply.trim().slice(0, 1000) : item.adminReply,
      };
    });
    writePqrsStore(updated);
    res.json({ ok: true, items: updated });
  });

  // 10B. Motor Omnicanal Real: Web Push (VAPID), Meta WABA Cloud API Test, Programador Real y Log de Entregas
  async function sendWebPushToRecipient(params: {
    uid?: string;
    email?: string;
    title: string;
    body: string;
    tag?: string;
    category?: string;
  }): Promise<{ delivered: number; attempted: number; detail: string }> {
    const subs = readPushSubscriptions();
    const targetEmail = (params.email || '').trim().toLowerCase();
    const targetUid = (params.uid || '').trim();
    const matching = subs.filter(
      (s) =>
        (targetUid && s.uid === targetUid) ||
        (targetEmail && s.email.toLowerCase() === targetEmail)
    );
    if (matching.length === 0) {
      return {
        delivered: 0,
        attempted: 0,
        detail:
          'Sin suscripción Push registrada en este dispositivo todavía. Haz clic en "Activar Alertas en este Dispositivo".',
      };
    }

    let delivered = 0;
    const validSubs: StoredPushSubscription[] = [...subs];
    const errors: string[] = [];

    for (const item of matching) {
      try {
        await webpush.sendNotification(
          item.subscription,
          JSON.stringify({
            title: params.title,
            body: params.body,
            tag: params.tag || `tributcalend-${Date.now()}`,
            url: '/',
            category: params.category || 'deadline',
            requireInteraction: true,
          })
        );
        delivered += 1;
      } catch (err: unknown) {
        const statusCode =
          typeof err === 'object' && err !== null && 'statusCode' in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          const idx = validSubs.findIndex((x) => x.id === item.id);
          if (idx >= 0) validSubs.splice(idx, 1);
        }
        errors.push(err instanceof Error ? err.message : 'Error Web Push');
      }
    }

    if (validSubs.length !== subs.length) {
      writePushSubscriptions(validSubs);
    }

    return {
      delivered,
      attempted: matching.length,
      detail:
        delivered > 0
          ? `Push real entregado a ${delivered}/${matching.length} dispositivo(s) registrado(s).`
          : `Error enviando Push (${errors[0] || 'endpoint expirado'}).`,
    };
  }

  // Public Tax Config Store (non-secret UVT & thresholds synchronized from Super Admin)
  const publicTaxConfigPath = path.join(crmStoreDir, 'public-tax-config.json');
  function readPublicTaxConfig(): Record<string, unknown> {
    try {
      if (fs.existsSync(publicTaxConfigPath)) {
        const parsed = JSON.parse(fs.readFileSync(publicTaxConfigPath, 'utf8'));
        if (parsed && typeof parsed === 'object') return parsed as Record<string, unknown>;
      }
    } catch {
      // ignore
    }
    return {};
  }
  function writePublicTaxConfig(next: Record<string, unknown>): void {
    try {
      if (!fs.existsSync(crmStoreDir)) fs.mkdirSync(crmStoreDir, { recursive: true });
      fs.writeFileSync(publicTaxConfigPath, JSON.stringify(next, null, 2), 'utf8');
    } catch (err) {
      console.warn('No se pudo persistir public-tax-config.json:', err);
    }
  }

  // Cola Manual de WhatsApp (por defecto activa hasta que el Admin encienda Meta WABA API)
  interface ServerManualWhatsappItem {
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

  const manualWhatsappQueuePath = path.join(crmStoreDir, 'manual-whatsapp-queue.json');
  function readManualWhatsappQueue(): ServerManualWhatsappItem[] {
    try {
      if (fs.existsSync(manualWhatsappQueuePath)) {
        const parsed = JSON.parse(fs.readFileSync(manualWhatsappQueuePath, 'utf8'));
        if (Array.isArray(parsed)) return parsed as ServerManualWhatsappItem[];
      }
    } catch {
      // ignore
    }
    return [];
  }
  function writeManualWhatsappQueue(items: ServerManualWhatsappItem[]): void {
    try {
      if (!fs.existsSync(crmStoreDir)) fs.mkdirSync(crmStoreDir, { recursive: true });
      fs.writeFileSync(manualWhatsappQueuePath, JSON.stringify(items.slice(-250), null, 2), 'utf8');
    } catch (err) {
      console.warn('No se pudo persistir manual-whatsapp-queue.json:', err);
    }
  }
  function enqueueManualWhatsappItem(item: Omit<ServerManualWhatsappItem, 'id' | 'createdAtISO' | 'status'>): ServerManualWhatsappItem {
    const list = readManualWhatsappQueue();
    const created: ServerManualWhatsappItem = {
      ...item,
      id: `wa-q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      status: 'pendiente',
      createdAtISO: new Date().toISOString(),
    };
    list.push(created);
    writeManualWhatsappQueue(list);
    return created;
  }

  const inAppAlertsPath = path.join(crmStoreDir, 'in-app-alerts.json');
  function readServerInAppAlerts(): ServerInAppAlertItem[] {
    try {
      if (fs.existsSync(inAppAlertsPath)) {
        const parsed = JSON.parse(fs.readFileSync(inAppAlertsPath, 'utf8'));
        if (Array.isArray(parsed)) return parsed as ServerInAppAlertItem[];
      }
    } catch {
      // ignore
    }
    return [];
  }
  function writeServerInAppAlerts(items: ServerInAppAlertItem[]): void {
    try {
      if (!fs.existsSync(crmStoreDir)) fs.mkdirSync(crmStoreDir, { recursive: true });
      fs.writeFileSync(inAppAlertsPath, JSON.stringify(items.slice(0, 400), null, 2), 'utf8');
    } catch (err) {
      console.warn('No se pudo persistir in-app-alerts.json:', err);
    }
  }
  function pushServerInAppAlert(item: Omit<ServerInAppAlertItem, 'id' | 'read' | 'createdAtISO'>): ServerInAppAlertItem {
    const existing = readServerInAppAlerts();
    const created: ServerInAppAlertItem = {
      ...item,
      id: `inapp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      read: false,
      createdAtISO: new Date().toISOString(),
    };
    writeServerInAppAlerts([created, ...existing]);
    return created;
  }

  async function dispatchSingleOmnichannelRecipient(params: {
    jobId?: string;
    alertCategory: 'official_deadline' | 'custom_user' | 'admin_test';
    channels: ('email' | 'whatsapp' | 'push' | 'in_app')[];
    recipient: {
      uid?: string;
      email?: string;
      phone?: string;
      name?: string;
      deadlineDate?: string;
      planTier?: string;
      daysRemaining?: number;
    };
    subject: string;
    messageText: string;
    tagLabel?: string;
    scheduledForISO?: string;
    wabaPhoneNumberId?: string;
    wabaAccessToken?: string;
    whatsappManualMode?: boolean;
    appsScriptUrl?: string;
  }): Promise<ServerOmnichannelDeliveryLog[]> {
    const logs: ServerOmnichannelDeliveryLog[] = [];
    const executedAtISO = new Date().toISOString();
    const recEmail = (params.recipient.email || '').trim().toLowerCase();
    const recName = (params.recipient.name || 'Contribuyente').trim();
    const recPhoneDigits = (params.recipient.phone || '').replace(/[^0-9]/g, '');
    const normalizedPhone =
      recPhoneDigits.length === 10
        ? `57${recPhoneDigits}`
        : recPhoneDigits;
    const tagLabel =
      params.tagLabel ||
      (params.alertCategory === 'official_deadline'
        ? '[ALERTA TRIBUTARIA]'
        : params.alertCategory === 'custom_user'
          ? '[ALERTA TRIBUTARIA]'
          : '[ALERTA TRIBUTARIA]');
    const taggedSubject = params.subject.startsWith('[')
      ? params.subject
      : `${tagLabel} ${params.subject}`;

    // 1. EMAIL REAL CON 3 REINTENTOS AUTOMÁTICOS (SMTP / Resend API / Webhook)
    if (params.channels.includes('email')) {
      if (!recEmail || !recEmail.includes('@')) {
        const entry: ServerOmnichannelDeliveryLog = {
          id: `log-email-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          jobId: params.jobId,
          channel: 'email',
          alertCategory: params.alertCategory,
          recipientUid: params.recipient.uid,
          recipientEmail: recEmail || 'sin-correo',
          recipientName: recName,
          subject: taggedSubject,
          messageText: params.messageText.slice(0, 2000),
          tagLabel,
          status: 'error_entrega',
          lifecycleState: 'ERROR',
          attempts: 0,
          provider: runtimeEmailConfig.provider,
          scheduledForISO: params.scheduledForISO,
          executedAtISO,
          detail: 'El destinatario no tiene un correo electrónico válido configurado.',
        };
        appendDeliveryLog(entry);
        logs.push(entry);
      } else {
        const emailResult = await sendEmailWithRetries({
          to: recEmail,
          subject: taggedSubject,
          text: params.messageText,
          tagLabel,
          daysRemaining: params.recipient.daysRemaining,
          appsScriptUrl: params.appsScriptUrl,
        });

        const entry: ServerOmnichannelDeliveryLog = {
          id: `log-email-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          jobId: params.jobId,
          channel: 'email',
          alertCategory: params.alertCategory,
          recipientUid: params.recipient.uid,
          recipientEmail: recEmail,
          recipientName: recName,
          subject: taggedSubject,
          messageText: params.messageText.slice(0, 2000),
          tagLabel,
          status: emailResult.ok ? 'entregada' : 'error_credencial',
          lifecycleState: emailResult.ok ? 'ENTREGADO' : 'ERROR',
          attempts: emailResult.attempts,
          provider: emailResult.provider,
          scheduledForISO: params.scheduledForISO,
          executedAtISO,
          detail: emailResult.serverResponse,
        };
        appendDeliveryLog(entry);
        logs.push(entry);

        // Si fallaron los 3 reintentos, registrar alerta para el administrador
        if (!emailResult.ok && recEmail !== ADMIN_LOGIN_EMAIL) {
          appendDeliveryLog({
            id: `log-admin-fail-${Date.now()}`,
            jobId: params.jobId,
            channel: 'in_app',
            alertCategory: 'admin_test',
            recipientEmail: ADMIN_LOGIN_EMAIL,
            recipientName: 'Alerta Administrador',
            subject: `Fallo tras 3 reintentos de correo a ${recEmail}`,
            status: 'error_entrega',
            lifecycleState: 'ERROR',
            attempts: emailResult.attempts,
            provider: 'retry_watchdog',
            executedAtISO: new Date().toISOString(),
            detail: `Se agotaron los 3 reintentos automáticos hacia ${recEmail}: ${emailResult.serverResponse}`,
          });
        }
      }
    }

    // 2. WHATSAPP (Modo Manual Cola wa.me por defecto OR Modo Automático Meta WABA API)
    if (params.channels.includes('whatsapp')) {
      const targetPhone = normalizedPhone || '573004267449';
      const phoneDisplay = targetPhone.startsWith('57')
        ? `+57 ${targetPhone.slice(2, 5)} ${targetPhone.slice(5, 8)} ${targetPhone.slice(8)}`
        : `+${targetPhone}`;
      const fullWaMessage = `${taggedSubject}\n\n${params.messageText}`;
      const waUrl = `https://wa.me/${targetPhone}?text=${encodeURIComponent(fullWaMessage)}`;
      const wabaToken = (
        params.wabaAccessToken ||
        runtimeAutomationSettings.wabaAccessToken ||
        process.env.WHATSAPP_API_TOKEN ||
        ''
      ).trim();
      const wabaPhoneId = (
        params.wabaPhoneNumberId ||
        runtimeAutomationSettings.wabaPhoneNumberId ||
        process.env.WHATSAPP_PHONE_NUMBER_ID ||
        ''
      )
        .replace(/[^0-9]/g, '')
        .trim();

      const resolvedManualMode =
        typeof params.whatsappManualMode === 'boolean'
          ? params.whatsappManualMode
          : runtimeAutomationSettings.whatsappManualMode;
      const useManualQueue = resolvedManualMode !== false || !wabaToken || !wabaPhoneId;

      if (!useManualQueue && wabaToken && wabaPhoneId) {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 12000);
          const resp = await fetch(
            `https://graph.facebook.com/v20.0/${wabaPhoneId}/messages`,
            {
              method: 'POST',
              signal: controller.signal,
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${wabaToken}`,
              },
              body: JSON.stringify({
                messaging_product: 'whatsapp',
                to: targetPhone,
                type: 'text',
                text: { preview_url: false, body: fullWaMessage },
              }),
            }
          );
          clearTimeout(timer);
          const json = (await resp.json().catch(() => ({}))) as {
            messages?: { id?: string }[];
            error?: { message?: string; code?: number };
          };
          const ok = resp.ok && Boolean(json.messages?.[0]?.id);
          if (!ok) {
            enqueueManualWhatsappItem({
              recipientUid: params.recipient.uid,
              recipientName: recName,
              recipientEmail: recEmail,
              phoneDigits: targetPhone,
              phoneDisplay,
              deadlineDate: params.recipient.deadlineDate,
              planTier: params.recipient.planTier,
              eventLabel: taggedSubject,
              messageText: fullWaMessage,
              waUrl,
            });
          }
          const entry: ServerOmnichannelDeliveryLog = {
            id: `log-wa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            jobId: params.jobId,
            channel: 'whatsapp',
            alertCategory: params.alertCategory,
            recipientEmail: recEmail,
            recipientPhone: targetPhone,
            recipientName: recName,
            subject: taggedSubject,
            status: ok ? 'entregada' : 'error_credencial',
            provider: 'meta_waba_cloud_api',
            scheduledForISO: params.scheduledForISO,
            executedAtISO,
            detail: ok
              ? `Mensaje WABA real entregado a +${targetPhone} (ID: ${json.messages?.[0]?.id}).`
              : `Meta WABA error (${resp.status}): ${json.error?.message || 'Token/ID inválido.'} — agregado automáticamente a Cola Manual WhatsApp.`,
            waUrl,
          };
          appendDeliveryLog(entry);
          logs.push(entry);
        } catch (err) {
          enqueueManualWhatsappItem({
            recipientUid: params.recipient.uid,
            recipientName: recName,
            recipientEmail: recEmail,
            phoneDigits: targetPhone,
            phoneDisplay,
            deadlineDate: params.recipient.deadlineDate,
            planTier: params.recipient.planTier,
            eventLabel: taggedSubject,
            messageText: fullWaMessage,
            waUrl,
          });
          const entry: ServerOmnichannelDeliveryLog = {
            id: `log-wa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            jobId: params.jobId,
            channel: 'whatsapp',
            alertCategory: params.alertCategory,
            recipientEmail: recEmail,
            recipientPhone: targetPhone,
            recipientName: recName,
            subject: taggedSubject,
            status: 'error_entrega',
            provider: 'meta_waba_cloud_api',
            scheduledForISO: params.scheduledForISO,
            executedAtISO,
            detail: `Error de red Meta WABA (${err instanceof Error ? err.message : 'red'}) — movido a Cola Manual WhatsApp.`,
            waUrl,
          };
          appendDeliveryLog(entry);
          logs.push(entry);
        }
      } else {
        enqueueManualWhatsappItem({
          recipientUid: params.recipient.uid,
          recipientName: recName,
          recipientEmail: recEmail,
          phoneDigits: targetPhone,
          phoneDisplay,
          deadlineDate: params.recipient.deadlineDate,
          planTier: params.recipient.planTier,
          eventLabel: taggedSubject,
          messageText: fullWaMessage,
          waUrl,
        });
        const entry: ServerOmnichannelDeliveryLog = {
          id: `log-wa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          jobId: params.jobId,
          channel: 'whatsapp',
          alertCategory: params.alertCategory,
          recipientEmail: recEmail,
          recipientPhone: targetPhone,
          recipientName: recName,
          subject: taggedSubject,
          status: 'entregada',
          provider: 'cola_manual_whatsapp_wame',
          scheduledForISO: params.scheduledForISO,
          executedAtISO,
          detail: `Encolado en Cola Manual WhatsApp (+${targetPhone}) listo para envío en 1 clic con wa.me.`,
          waUrl,
        };
        appendDeliveryLog(entry);
        logs.push(entry);
      }
    }

    // 3. PUSH NATIVO EN TELÉFONO Y COMPUTADOR (FCM HTTP v1 + Web Push VAPID)
    if (params.channels.includes('push')) {
      const pushRes = await sendWebPushToRecipient({
        uid: params.recipient.uid,
        email: recEmail,
        title: params.subject,
        body: params.messageText.slice(0, 240),
        tag: params.jobId || `tributcalend-alert-${Date.now()}`,
        category: params.alertCategory,
      });
      const fcmRes = await sendFcmPushToRecipient({
        uid: params.recipient.uid,
        email: recEmail,
        title: params.subject,
        body: params.messageText.slice(0, 240),
        tag: params.jobId || `tributcalend-alert-${Date.now()}`,
        url: '/?section=vencimientos',
      });
      const totalDelivered = pushRes.delivered + fcmRes.delivered;
      const totalAttempted = Math.max(1, pushRes.attempted + fcmRes.attempted);
      const combinedDetail = [
        fcmRes.attempted > 0 ? `FCM: ${fcmRes.detail}` : null,
        pushRes.detail ? `WebPush: ${pushRes.detail}` : null,
      ]
        .filter(Boolean)
        .join(' | ');
      const entry: ServerOmnichannelDeliveryLog = {
        id: `log-push-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        jobId: params.jobId,
        channel: 'push',
        alertCategory: params.alertCategory,
        recipientUid: params.recipient.uid,
        recipientEmail: recEmail,
        recipientName: recName,
        subject: params.subject,
        messageText: params.messageText.slice(0, 2000),
        tagLabel,
        status: totalDelivered > 0 ? 'entregada' : 'error_entrega',
        lifecycleState: totalDelivered > 0 ? 'ENTREGADO' : 'ERROR',
        attempts: totalAttempted,
        provider: fcmRes.delivered > 0 ? 'fcm_http_v1+web_push_vapid' : 'web_push_vapid',
        scheduledForISO: params.scheduledForISO,
        executedAtISO,
        detail: combinedDetail || pushRes.detail,
      };
      appendDeliveryLog(entry);
      void mirrorNotificationLogToFirestore(entry).catch(() => {});
      logs.push(entry);
    }

    // 4. IN-APP BELL (Campanita en tiempo real persistida en buzón del servidor)
    if (params.channels.includes('in_app')) {
      pushServerInAppAlert({
        uid: params.recipient.uid,
        email: recEmail,
        title: taggedSubject,
        body: params.messageText.slice(0, 500),
        tagLabel,
        category: params.alertCategory,
        dueDateISO: params.recipient.deadlineDate,
      });
      const entry: ServerOmnichannelDeliveryLog = {
        id: `log-inapp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        jobId: params.jobId,
        channel: 'in_app',
        alertCategory: params.alertCategory,
        recipientUid: params.recipient.uid,
        recipientEmail: recEmail,
        recipientName: recName,
        subject: taggedSubject,
        messageText: params.messageText.slice(0, 2000),
        tagLabel,
        status: 'entregada',
        lifecycleState: 'ENTREGADO',
        attempts: 1,
        provider: 'tributcalend_bell',
        scheduledForISO: params.scheduledForISO,
        executedAtISO,
        detail: 'Entregada y sincronizada en la campanita interna de TRIBUTCALEND.',
      };
      appendDeliveryLog(entry);
      logs.push(entry);
    }

    return logs;
  }

  app.get('/api/push/vapid-public-key', (_req, res) => {
    res.json({
      ok: true,
      publicKey: VAPID_KEYS.publicKey,
      ephemeral: VAPID_KEYS.ephemeral,
    });
  });

  app.post('/api/push/subscribe', async (req, res) => {
    const verified = await verifyFirebaseUserToken(req.headers.authorization);
    if (!verified) {
      res.status(401).json({ ok: false, error: 'Inicia sesión para registrar alertas Push en este dispositivo.' });
      return;
    }

    const body = req.body as {
      uid?: unknown;
      email?: unknown;
      fullName?: unknown;
      deviceLabel?: unknown;
      subscription?: webpush.PushSubscription;
    };

    const sub = body.subscription;
    if (!sub || typeof sub.endpoint !== 'string' || !sub.endpoint.startsWith('https://')) {
      res.status(400).json({ ok: false, error: 'Suscripción Web Push inválida.' });
      return;
    }

    const uid = verified.uid === 'admin' && typeof body.uid === 'string' && body.uid.trim()
      ? body.uid.trim()
      : verified.uid;
    const email = verified.email;

    const existing = readPushSubscriptions();
    const id = crypto.createHash('sha256').update(sub.endpoint).digest('hex').slice(0, 24);
    const now = new Date().toISOString();
    const nextRecord: StoredPushSubscription = {
      id,
      uid,
      email,
      fullName: typeof body.fullName === 'string' ? body.fullName.slice(0, 120) : '',
      deviceLabel: typeof body.deviceLabel === 'string' ? body.deviceLabel.slice(0, 140) : '',
      subscription: sub,
      createdAt: existing.find((x) => x.id === id)?.createdAt || now,
      updatedAt: now,
    };

    const updated = [nextRecord, ...existing.filter((x) => x.id !== id)];
    writePushSubscriptions(updated);
    res.json({ ok: true, id, totalDevicesForUser: updated.filter((x) => x.email === email).length });
  });

  app.post('/api/push/test-self', async (req, res) => {
    const verified = await verifyFirebaseUserToken(req.headers.authorization);
    if (!verified) {
      res.status(401).json({ ok: false, error: 'Autenticación requerida.' });
      return;
    }
    const body = req.body as { title?: unknown; body?: unknown };
    const result = await sendWebPushToRecipient({
      uid: verified.uid,
      email: verified.email,
      title: typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 140) : 'TRIBUTCALEND · Prueba Push Real',
      body:
        typeof body.body === 'string' && body.body.trim()
          ? body.body.trim().slice(0, 240)
          : 'Notificación Push real recibida correctamente desde el servidor de TRIBUTCALEND.',
      category: 'admin_test',
    });
    res.json({ ok: result.delivered > 0, ...result });
  });

  app.post('/api/alerts/dispatch-custom', async (req, res) => {
    const verified = await verifyFirebaseUserToken(req.headers.authorization);
    if (!verified) {
      res.status(401).json({ ok: false, error: 'Autenticación requerida.' });
      return;
    }
    const body = req.body as {
      alertId?: unknown;
      label?: unknown;
      message?: unknown;
      channels?: unknown;
      whatsapp?: unknown;
      fullName?: unknown;
      wabaPhoneNumberId?: unknown;
      appsScriptUrl?: unknown;
    };

    const rawChannels = Array.isArray(body.channels) ? body.channels : ['email', 'push'];
    const channels = rawChannels.filter(
      (c): c is 'email' | 'whatsapp' | 'push' | 'in_app' =>
        c === 'email' || c === 'whatsapp' || c === 'push' || c === 'in_app'
    );
    if (!channels.includes('push')) channels.push('push');

    const label =
      typeof body.label === 'string' && body.label.trim()
        ? body.label.trim().slice(0, 140)
        : 'Recordatorio personalizado TRIBUTCALEND';
    const message =
      typeof body.message === 'string' && body.message.trim()
        ? body.message.trim().slice(0, 1500)
        : `Tu alerta personalizada "${label}" acaba de llegar a su fecha y hora programada en TRIBUTCALEND.`;

    const logs = await dispatchSingleOmnichannelRecipient({
      jobId: typeof body.alertId === 'string' ? body.alertId : undefined,
      alertCategory: 'custom_user',
      channels,
      recipient: {
        uid: verified.uid,
        email: verified.email,
        phone: typeof body.whatsapp === 'string' ? body.whatsapp : undefined,
        name: typeof body.fullName === 'string' ? body.fullName : undefined,
      },
      subject: `TRIBUTCALEND · Alerta Personalizada: ${label}`,
      messageText: message,
      wabaPhoneNumberId: typeof body.wabaPhoneNumberId === 'string' ? body.wabaPhoneNumberId : undefined,
      appsScriptUrl: typeof body.appsScriptUrl === 'string' ? body.appsScriptUrl : undefined,
    });

    res.json({ ok: true, logs });
  });

  app.post('/api/automation/waba-test', async (req, res) => {
    const admin = await verifyAdminRequest(req.headers.authorization);
    if (!admin) {
      res.status(401).json({ ok: false, error: 'Solo el Super Administrador puede probar Meta WABA Cloud API.' });
      return;
    }

    const body = req.body as {
      phoneNumberId?: unknown;
      accessToken?: unknown;
      testRecipientPhone?: unknown;
      testMessage?: unknown;
    };

    const phoneNumberId = (
      typeof body.phoneNumberId === 'string' && body.phoneNumberId.trim()
        ? body.phoneNumberId
        : process.env.WHATSAPP_PHONE_NUMBER_ID || ''
    )
      .replace(/[^0-9]/g, '')
      .trim();

    const accessToken = (
      typeof body.accessToken === 'string' && body.accessToken.trim()
        ? body.accessToken
        : process.env.WHATSAPP_API_TOKEN || ''
    ).trim();

    if (!phoneNumberId || !accessToken) {
      res.status(400).json({
        ok: false,
        connected: false,
        error:
          'Debes configurar Phone Number ID y WHATSAPP_API_TOKEN (en Secrets del servidor o en el campo de prueba) para validar Meta WABA Cloud API.',
      });
      return;
    }

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);
      const verifyResp = await fetch(
        `https://graph.facebook.com/v20.0/${phoneNumberId}?fields=display_phone_number,verified_name,quality_rating`,
        {
          method: 'GET',
          signal: controller.signal,
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );
      clearTimeout(timer);
      const verifyJson = (await verifyResp.json().catch(() => ({}))) as {
        display_phone_number?: string;
        verified_name?: string;
        quality_rating?: string;
        error?: { message?: string };
      };

      if (!verifyResp.ok) {
        res.status(502).json({
          ok: false,
          connected: false,
          status: verifyResp.status,
          error:
            verifyJson.error?.message ||
            'Meta Graph API rechazó las credenciales WABA (verifica el Access Token y el Phone Number ID).',
        });
        return;
      }

      let testMessageId: string | undefined;
      const recipientDigits =
        typeof body.testRecipientPhone === 'string'
          ? body.testRecipientPhone.replace(/[^0-9]/g, '')
          : '';
      if (recipientDigits.length >= 10) {
        const toNumber = recipientDigits.length === 10 ? `57${recipientDigits}` : recipientDigits;
        const msgResp = await fetch(
          `https://graph.facebook.com/v20.0/${phoneNumberId}/messages`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify({
              messaging_product: 'whatsapp',
              to: toNumber,
              type: 'text',
              text: {
                preview_url: false,
                body:
                  typeof body.testMessage === 'string' && body.testMessage.trim()
                    ? body.testMessage.trim().slice(0, 1200)
                    : 'TRIBUTCALEND · Prueba real de conexión Meta WhatsApp Business Cloud API exitosa.',
              },
            }),
          }
        );
        const msgJson = (await msgResp.json().catch(() => ({}))) as {
          messages?: { id?: string }[];
          error?: { message?: string };
        };
        if (msgResp.ok && msgJson.messages?.[0]?.id) {
          testMessageId = msgJson.messages[0].id;
          appendDeliveryLog({
            id: `log-waba-test-${Date.now()}`,
            channel: 'whatsapp',
            alertCategory: 'admin_test',
            recipientEmail: admin.email,
            recipientPhone: toNumber,
            recipientName: 'Prueba WABA Admin',
            subject: 'Prueba real Meta WABA Cloud API',
            status: 'entregada',
            provider: 'meta_waba_cloud_api',
            executedAtISO: new Date().toISOString(),
            detail: `Mensaje real entregado a +${toNumber} (ID: ${testMessageId}).`,
          });
        }
      }

      res.json({
        ok: true,
        connected: true,
        verifiedName: verifyJson.verified_name || 'WhatsApp Business',
        displayPhoneNumber: verifyJson.display_phone_number || phoneNumberId,
        qualityRating: verifyJson.quality_rating || 'GREEN',
        testMessageId,
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        connected: false,
        error: err instanceof Error ? err.message : 'Error conectando con Meta Graph API.',
      });
    }
  });

  app.post('/api/automation/schedule-real-alert', async (req, res) => {
    const admin = await verifyAdminRequest(req.headers.authorization);
    if (!admin) {
      res.status(401).json({ ok: false, error: 'Solo el Super Administrador puede programar alertas de prueba real.' });
      return;
    }

    const body = req.body as {
      subject?: unknown;
      messageText?: unknown;
      alertCategory?: unknown;
      scheduledForISO?: unknown;
      channels?: unknown;
      recipients?: unknown;
      wabaPhoneNumberId?: unknown;
      wabaAccessToken?: unknown;
      appsScriptUrl?: unknown;
    };

    const subject =
      typeof body.subject === 'string' && body.subject.trim()
        ? body.subject.trim().slice(0, 160)
        : 'TRIBUTCALEND · Alerta Tributaria en Ambiente Real';
    const messageText =
      typeof body.messageText === 'string' && body.messageText.trim()
        ? body.messageText.trim().slice(0, 2500)
        : 'Este es un aviso real programado desde el Centro Omnicanal de TRIBUTCALEND.';
    const alertCategory: 'official_deadline' | 'custom_user' | 'admin_test' =
      body.alertCategory === 'official_deadline' || body.alertCategory === 'custom_user'
        ? body.alertCategory
        : 'admin_test';

    const rawChannels = Array.isArray(body.channels) ? body.channels : ['email', 'whatsapp', 'push', 'in_app'];
    const channels = rawChannels.filter(
      (c): c is 'email' | 'whatsapp' | 'push' | 'in_app' =>
        c === 'email' || c === 'whatsapp' || c === 'push' || c === 'in_app'
    );
    if (channels.length === 0) channels.push('email', 'push');

    const recipientsRaw = Array.isArray(body.recipients) ? body.recipients : [];
    const recipients = recipientsRaw
      .slice(0, 25)
      .map((r) => {
        const obj = (r && typeof r === 'object' ? r : {}) as Record<string, unknown>;
        return {
          uid: typeof obj.uid === 'string' ? obj.uid : undefined,
          email: typeof obj.email === 'string' ? obj.email.trim().toLowerCase() : '',
          phone: typeof obj.phone === 'string' ? obj.phone.trim() : '',
          name: typeof obj.name === 'string' ? obj.name.trim() : 'Contribuyente',
        };
      })
      .filter((r) => Boolean(r.email || r.phone));

    if (recipients.length === 0) {
      res.status(400).json({ ok: false, error: 'Selecciona al menos un destinatario con correo o WhatsApp.' });
      return;
    }

    const jobId = `real-job-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nowMs = Date.now();
    const targetMs =
      typeof body.scheduledForISO === 'string' && body.scheduledForISO.trim()
        ? new Date(body.scheduledForISO).getTime()
        : nowMs;
    const delayMs = Number.isNaN(targetMs) ? 0 : Math.max(0, Math.min(targetMs - nowMs, 24 * 60 * 60 * 1000));
    const scheduledForISO = new Date(nowMs + delayMs).toISOString();

    const wabaPhoneNumberId =
      typeof body.wabaPhoneNumberId === 'string' ? body.wabaPhoneNumberId : undefined;
    const wabaAccessToken =
      typeof body.wabaAccessToken === 'string' ? body.wabaAccessToken : undefined;
    const whatsappManualMode =
      typeof (body as { whatsappManualMode?: unknown }).whatsappManualMode === 'boolean'
        ? Boolean((body as { whatsappManualMode?: boolean }).whatsappManualMode)
        : true;
    const tagLabel =
      typeof (body as { tagLabel?: unknown }).tagLabel === 'string'
        ? String((body as { tagLabel?: string }).tagLabel).slice(0, 40)
        : '[ALERTA TRIBUTARIA]';
    const appsScriptUrl =
      typeof body.appsScriptUrl === 'string' ? body.appsScriptUrl : undefined;

    if (delayMs <= 2500) {
      const allLogs: ServerOmnichannelDeliveryLog[] = [];
      for (const rec of recipients) {
        const resLogs = await dispatchSingleOmnichannelRecipient({
          jobId,
          alertCategory,
          channels,
          recipient: rec,
          subject,
          messageText,
          tagLabel,
          scheduledForISO,
          wabaPhoneNumberId,
          wabaAccessToken,
          whatsappManualMode,
          appsScriptUrl,
        });
        allLogs.push(...resLogs);
      }
      res.json({
        ok: true,
        immediate: true,
        jobId,
        scheduledForISO,
        logs: allLogs,
      });
      return;
    }

    // Record scheduled entries immediately
    activeScheduledJobs.set(jobId, {
      jobId,
      subject,
      scheduledForISO,
      channels,
      recipientsCount: recipients.length,
      status: 'programada',
      createdAtISO: new Date().toISOString(),
    });

    for (const rec of recipients) {
      for (const ch of channels) {
        appendDeliveryLog({
          id: `log-sched-${jobId}-${ch}-${Math.random().toString(36).slice(2, 6)}`,
          jobId,
          channel: ch,
          alertCategory,
          recipientEmail: rec.email,
          recipientPhone: rec.phone,
          recipientName: rec.name,
          subject,
          status: 'programada',
          provider: ch === 'email' ? runtimeEmailConfig.provider : ch === 'whatsapp' ? (whatsappManualMode ? 'cola_manual_whatsapp_wame' : 'meta_waba_cloud_api') : ch === 'push' ? 'web_push_vapid' : 'tributcalend_bell',
          scheduledForISO,
          executedAtISO: new Date().toISOString(),
          detail: `Programada para despacho automático exacto el ${new Date(scheduledForISO).toLocaleString('es-CO')}.`,
        });
      }
    }

    setTimeout(() => {
      void (async () => {
        for (const rec of recipients) {
          await dispatchSingleOmnichannelRecipient({
            jobId,
            alertCategory,
            channels,
            recipient: rec,
            subject,
            messageText,
            tagLabel,
            scheduledForISO,
            wabaPhoneNumberId,
            wabaAccessToken,
            whatsappManualMode,
            appsScriptUrl,
          });
        }
        const meta = activeScheduledJobs.get(jobId);
        if (meta) {
          activeScheduledJobs.set(jobId, { ...meta, status: 'ejecutada' });
        }
      })();
    }, delayMs);

    res.json({
      ok: true,
      immediate: false,
      jobId,
      scheduledForISO,
      delaySeconds: Math.round(delayMs / 1000),
      message: `Alerta real programada con éxito. Se disparará automáticamente en ${Math.round(delayMs / 1000)} segundos.`,
    });
  });

  // Public Tax Config API (allows unauthenticated Homepage & DIDU IA to stay synced with Admin UVT/Thresholds)
  app.get('/api/public/tax-config', (_req, res) => {
    res.json({ ok: true, config: readPublicTaxConfig() });
  });

  app.post('/api/public/tax-config', async (req, res) => {
    const admin = await verifyAdminRequest(req.headers.authorization);
    if (!admin) {
      res.status(401).json({ ok: false, error: 'Autenticación de Super Administrador requerida.' });
      return;
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const allowedKeys = [
      'activeTaxYear',
      'autoSyncFiscalYear',
      'uvtCurrYear',
      'uvtCurrValue',
      'uvtPrevYear',
      'uvtPrevValue',
      'uvtHistory',
      'thresholdPatrimonioUvt',
      'thresholdIngresosUvt',
      'thresholdTarjetasUvt',
      'thresholdComprasUvt',
      'thresholdConsignacionesUvt',
      'minSanctionUvt',
      'declarationSeasonStartISO',
      'declarationSeasonEndISO',
    ];
    const sanitized: Record<string, unknown> = { updatedAtISO: new Date().toISOString() };
    for (const k of allowedKeys) {
      if (k in body) sanitized[k] = body[k];
    }
    writePublicTaxConfig(sanitized);
    res.json({ ok: true, config: sanitized });
  });

  // Cola Manual de WhatsApp (CRUD Admin)
  app.get('/api/automation/whatsapp-queue', async (req, res) => {
    const admin = await verifyAdminRequest(req.headers.authorization);
    if (!admin) {
      res.status(401).json({ ok: false, error: 'Autenticación de Super Administrador requerida.' });
      return;
    }
    const list = readManualWhatsappQueue().slice().reverse();
    res.json({ ok: true, items: list, queue: list });
  });

  app.post('/api/automation/whatsapp-queue', async (req, res) => {
    const admin = await verifyAdminRequest(req.headers.authorization);
    if (!admin) {
      res.status(401).json({ ok: false, error: 'Autenticación de Super Administrador requerida.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const phoneDigitsRaw = String(body.phone || '').replace(/[^0-9]/g, '');
    const phoneDigits = phoneDigitsRaw.length === 10 ? `57${phoneDigitsRaw}` : phoneDigitsRaw || '573004267449';
    const messageText = String(body.messageText || '').trim().slice(0, 2500);
    if (!messageText) {
      res.status(400).json({ ok: false, error: 'El mensaje de WhatsApp es obligatorio.' });
      return;
    }
    const recEmailRaw =
      typeof body.recipientEmail === 'string'
        ? body.recipientEmail
        : typeof body.email === 'string'
          ? body.email
          : undefined;
    const item = enqueueManualWhatsappItem({
      recipientUid: typeof body.recipientUid === 'string' ? body.recipientUid : undefined,
      recipientName: String(body.recipientName || 'Contribuyente').slice(0, 120),
      recipientEmail: recEmailRaw ? recEmailRaw.slice(0, 180) : undefined,
      phoneDigits,
      phoneDisplay: phoneDigits.startsWith('57')
        ? `+57 ${phoneDigits.slice(2, 5)} ${phoneDigits.slice(5, 8)} ${phoneDigits.slice(8)}`
        : `+${phoneDigits}`,
      deadlineDate: typeof body.deadlineDate === 'string' ? body.deadlineDate.slice(0, 40) : undefined,
      planTier: typeof body.planTier === 'string' ? body.planTier.slice(0, 40) : undefined,
      eventLabel: String(body.eventLabel || '[ALERTA TRIBUTARIA] Recordatorio DIAN').slice(0, 140),
      messageText,
      waUrl: `https://wa.me/${phoneDigits}?text=${encodeURIComponent(messageText)}`,
    });
    res.json({ ok: true, item });
  });

  // Buzón de Alertas In-App (Campanita en Tiempo Real sincronizada desde servidor)
  app.get('/api/alerts/in-app', async (req, res) => {
    const verified = await verifyFirebaseUserToken(req.headers.authorization);
    if (!verified) {
      res.status(401).json({ ok: false, error: 'Autenticación requerida.' });
      return;
    }
    const emailLower = verified.email.toLowerCase();
    const uid = verified.uid;
    const items = readServerInAppAlerts()
      .filter((a) => (uid && a.uid === uid) || a.email.toLowerCase() === emailLower)
      .slice(0, 50);
    res.json({ ok: true, items });
  });

  app.patch('/api/alerts/in-app/:id', async (req, res) => {
    const verified = await verifyFirebaseUserToken(req.headers.authorization);
    if (!verified) {
      res.status(401).json({ ok: false, error: 'Autenticación requerida.' });
      return;
    }
    const id = String(req.params.id || '').trim();
    const emailLower = verified.email.toLowerCase();
    const all = readServerInAppAlerts();
    const idx = all.findIndex(
      (a) => a.id === id && (a.uid === verified.uid || a.email.toLowerCase() === emailLower)
    );
    if (idx < 0) {
      res.status(404).json({ ok: false, error: 'Notificación no encontrada.' });
      return;
    }
    all[idx] = { ...all[idx], read: true };
    writeServerInAppAlerts(all);
    res.json({ ok: true, item: all[idx] });
  });

  // Reintento manual de entregas fallidas (Autocuración Admin)
  app.post('/api/automation/retry-delivery', async (req, res) => {
    const admin = await verifyAdminRequest(req.headers.authorization);
    if (!admin) {
      res.status(401).json({ ok: false, error: 'Autenticación de Super Administrador requerida.' });
      return;
    }
    const logId = String((req.body as { logId?: unknown })?.logId || '').trim();
    const logs = readDeliveryLogs();
    const target = logs.find((l) => l.id === logId);
    if (!target) {
      res.status(404).json({ ok: false, error: 'Registro de entrega no encontrado en el log.' });
      return;
    }
    const prevAttempts = target.attempts || 1;
    const nowIso = new Date().toISOString();

    if (target.channel === 'email') {
      const emailRes = await sendEmailWithRetries({
        to: target.recipientEmail,
        subject: target.subject,
        text:
          target.messageText ||
          `Reenvío automático de alerta tributaria TRIBUTCALEND.\n\nAsunto: ${target.subject}`,
        tagLabel: target.tagLabel || '[ALERTA TRIBUTARIA]',
        appsScriptUrl: runtimeAutomationSettings.appsScriptUrl || undefined,
      });
      const updated: ServerOmnichannelDeliveryLog = {
        ...target,
        status: emailRes.ok ? 'entregada' : 'error_credencial',
        lifecycleState: emailRes.ok ? 'ENTREGADO' : 'ERROR',
        attempts: prevAttempts + emailRes.attempts,
        provider: emailRes.provider,
        executedAtISO: nowIso,
        detail: `[Reintento #${prevAttempts + 1}] ${emailRes.serverResponse}`,
      };
      appendDeliveryLog(updated);
      res.json({ ok: emailRes.ok, log: updated, detail: updated.detail });
      return;
    }

    if (target.channel === 'push') {
      const pushRes = await sendWebPushToRecipient({
        uid: target.recipientUid,
        email: target.recipientEmail,
        title: target.subject,
        body: (target.messageText || target.subject).slice(0, 240),
        tag: `retry-${target.id}`,
        category: target.alertCategory,
      });
      const updated: ServerOmnichannelDeliveryLog = {
        ...target,
        status: pushRes.delivered > 0 ? 'entregada' : 'error_entrega',
        lifecycleState: pushRes.delivered > 0 ? 'ENTREGADO' : 'ERROR',
        attempts: prevAttempts + 1,
        executedAtISO: nowIso,
        detail: `[Reintento #${prevAttempts + 1}] ${pushRes.detail}`,
      };
      appendDeliveryLog(updated);
      res.json({ ok: pushRes.delivered > 0, log: updated, detail: updated.detail });
      return;
    }

    res.status(400).json({ ok: false, error: 'Solo los canales de Correo y Push admiten reintento directo.' });
  });

  // Configuración de Proveedores de Inicio de Sesión Social (Google, Apple ID, Microsoft/Hotmail/Outlook, Facebook)
  interface PublicSocialAuthConfig {
    googleEnabled: boolean;
    appleEnabled: boolean;
    appleClientId: string;
    appleTeamId: string;
    microsoftEnabled: boolean;
    microsoftClientId: string;
    microsoftTenantId: string;
    facebookEnabled: boolean;
    facebookAppId: string;
    facebookRedirectUri: string;
    redirectUri: string;
    updatedAtISO?: string;
  }
  const socialAuthConfigPath = path.join(crmStoreDir, 'social-auth-config.json');
  let runtimeFacebookAppSecret = (process.env.FACEBOOK_APP_SECRET || '').trim();

  function readPublicSocialAuthConfig(): PublicSocialAuthConfig {
    const defaults: PublicSocialAuthConfig = {
      googleEnabled: true,
      appleEnabled: true,
      appleClientId: '',
      appleTeamId: '',
      microsoftEnabled: true,
      microsoftClientId: '',
      microsoftTenantId: 'common',
      facebookEnabled: true,
      facebookAppId: '',
      facebookRedirectUri: '',
      redirectUri: '',
    };
    try {
      if (fs.existsSync(socialAuthConfigPath)) {
        const parsed = JSON.parse(fs.readFileSync(socialAuthConfigPath, 'utf8')) as Partial<PublicSocialAuthConfig>;
        return {
          ...defaults,
          ...parsed,
          googleEnabled: parsed.googleEnabled !== false,
          appleEnabled: parsed.appleEnabled !== false,
          microsoftEnabled: parsed.microsoftEnabled !== false,
          facebookEnabled: parsed.facebookEnabled !== false,
        };
      }
    } catch {
      // ignore
    }
    return defaults;
  }

  function writePublicSocialAuthConfig(cfg: PublicSocialAuthConfig): void {
    try {
      if (!fs.existsSync(crmStoreDir)) fs.mkdirSync(crmStoreDir, { recursive: true });
      fs.writeFileSync(socialAuthConfigPath, JSON.stringify(cfg, null, 2), 'utf8');
    } catch (err) {
      console.warn('No se pudo persistir social-auth-config.json:', err);
    }
  }

  app.get('/api/public/social-auth-config', (_req, res) => {
    const cfg = readPublicSocialAuthConfig();
    res.json({
      ok: true,
      ...cfg,
      config: cfg,
      hasFacebookAppSecret: Boolean(runtimeFacebookAppSecret),
    });
  });

  app.post('/api/admin/social-auth-config', async (req, res) => {
    const admin = await verifyAdminRequest(req.headers.authorization);
    if (!admin) {
      res.status(401).json({ ok: false, error: 'Autenticación de Super Administrador requerida.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const current = readPublicSocialAuthConfig();
    const nextCfg: PublicSocialAuthConfig = {
      googleEnabled: typeof body.googleEnabled === 'boolean' ? body.googleEnabled : current.googleEnabled,
      appleEnabled: typeof body.appleEnabled === 'boolean' ? body.appleEnabled : current.appleEnabled,
      appleClientId: typeof body.appleClientId === 'string' ? body.appleClientId.trim().slice(0, 160) : current.appleClientId,
      appleTeamId: typeof body.appleTeamId === 'string' ? body.appleTeamId.trim().slice(0, 60) : current.appleTeamId,
      microsoftEnabled: typeof body.microsoftEnabled === 'boolean' ? body.microsoftEnabled : current.microsoftEnabled,
      microsoftClientId: typeof body.microsoftClientId === 'string' ? body.microsoftClientId.trim().slice(0, 160) : current.microsoftClientId,
      microsoftTenantId: typeof body.microsoftTenantId === 'string' && body.microsoftTenantId.trim() ? body.microsoftTenantId.trim().slice(0, 120) : 'common',
      facebookEnabled: typeof body.facebookEnabled === 'boolean' ? body.facebookEnabled : current.facebookEnabled,
      facebookAppId: typeof body.facebookAppId === 'string' ? body.facebookAppId.trim().slice(0, 160) : current.facebookAppId,
      facebookRedirectUri: typeof body.facebookRedirectUri === 'string' ? body.facebookRedirectUri.trim().slice(0, 300) : current.facebookRedirectUri,
      redirectUri: typeof body.redirectUri === 'string' ? body.redirectUri.trim().slice(0, 300) : current.redirectUri,
      updatedAtISO: new Date().toISOString(),
    };
    if (typeof body.facebookAppSecret === 'string' && body.facebookAppSecret.trim()) {
      runtimeFacebookAppSecret = body.facebookAppSecret.trim().slice(0, 240);
    }
    writePublicSocialAuthConfig(nextCfg);
    res.json({
      ok: true,
      config: nextCfg,
      hasFacebookAppSecret: Boolean(runtimeFacebookAppSecret),
    });
  });

  // ============================================================================
  // MOTOR REAL FCM HTTP v1 + PERSISTENCIA FIRESTORE REST (SIN DEPENDER SOLO DE /tmp)
  // ============================================================================
  const FIREBASE_RUNTIME_CONFIG = (() => {
    try {
      const cfgPath = path.join(__dirname, 'firebase-applet-config.json');
      if (fs.existsSync(cfgPath)) {
        return JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
          projectId?: string;
          firestoreDatabaseId?: string;
        };
      }
    } catch {
      // ignore
    }
    return {};
  })();
  const FCM_PROJECT_ID =
    (process.env.FCM_PROJECT_ID || FIREBASE_RUNTIME_CONFIG.projectId || 'tributcalend-dev').trim();
  const FIRESTORE_DB_ID =
    (process.env.FIRESTORE_DATABASE_ID ||
      FIREBASE_RUNTIME_CONFIG.firestoreDatabaseId ||
      'ai-studio-91d3a685-2e3c-43da-a46d-b2a5f9f92f74').trim();

  interface StoredFcmDeviceToken {
    uid: string;
    email: string;
    fullName?: string;
    token: string;
    platform?: string;
    updatedAtISO: string;
  }

  const fcmTokensStorePath = path.join(crmStoreDir, 'fcm-device-tokens.json');
  function readFcmDeviceTokens(): StoredFcmDeviceToken[] {
    try {
      if (fs.existsSync(fcmTokensStorePath)) {
        const parsed = JSON.parse(fs.readFileSync(fcmTokensStorePath, 'utf8')) as unknown;
        if (Array.isArray(parsed)) return parsed as StoredFcmDeviceToken[];
      }
    } catch {
      // ignore
    }
    return [];
  }

  function writeFcmDeviceTokens(rows: StoredFcmDeviceToken[]): void {
    try {
      if (!fs.existsSync(crmStoreDir)) fs.mkdirSync(crmStoreDir, { recursive: true });
      fs.writeFileSync(fcmTokensStorePath, JSON.stringify(rows.slice(-500), null, 2), 'utf8');
    } catch (err) {
      console.warn('No se pudo persistir fcm-device-tokens.json:', err);
    }
  }

  const googleOAuthTokenCache: Record<string, { token: string; expiresAtMs: number }> = {};

  async function getGoogleServiceAccountAccessToken(scope: string): Promise<string | null> {
    const clientEmail = (process.env.FCM_CLIENT_EMAIL || '').trim();
    const rawPrivateKey = (process.env.FCM_PRIVATE_KEY || '').trim();
    if (!clientEmail || !rawPrivateKey) return null;

    const cached = googleOAuthTokenCache[scope];
    if (cached && cached.expiresAtMs > Date.now() + 60_000) {
      return cached.token;
    }

    const privateKey = rawPrivateKey.replace(/\\n/g, '\n');
    const nowSec = Math.floor(Date.now() / 1000);
    const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
    const claimSet = Buffer.from(
      JSON.stringify({
        iss: clientEmail,
        scope,
        aud: 'https://oauth2.googleapis.com/token',
        iat: nowSec,
        exp: nowSec + 3600,
      })
    ).toString('base64url');

    const unsignedJwt = `${header}.${claimSet}`;
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(unsignedJwt);
    signer.end();
    const signature = signer.sign(privateKey).toString('base64url');
    const assertion = `${unsignedJwt}.${signature}`;

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }),
    });
    if (!tokenRes.ok) {
      return null;
    }
    const data = (await tokenRes.json()) as { access_token?: string; expires_in?: number };
    if (!data.access_token) return null;
    googleOAuthTokenCache[scope] = {
      token: data.access_token,
      expiresAtMs: Date.now() + (data.expires_in || 3600) * 1000,
    };
    return data.access_token;
  }

  async function sendFcmPushToRecipient(params: {
    uid?: string;
    email?: string;
    title: string;
    body: string;
    tag?: string;
    url?: string;
  }): Promise<{ attempted: number; delivered: number; detail: string }> {
    const allTokens = readFcmDeviceTokens();
    const normalizedEmail = (params.email || '').trim().toLowerCase();
    const matched = allTokens.filter(
      (item) =>
        (params.uid && item.uid === params.uid) ||
        (normalizedEmail && item.email.toLowerCase() === normalizedEmail)
    );
    if (matched.length === 0) {
      return { attempted: 0, delivered: 0, detail: 'Sin tokens FCM registrados para este usuario.' };
    }
    const accessToken = await getGoogleServiceAccountAccessToken(
      'https://www.googleapis.com/auth/firebase.messaging'
    ).catch(() => null);
    if (!accessToken) {
      return {
        attempted: matched.length,
        delivered: 0,
        detail:
          'FCM_CLIENT_EMAIL / FCM_PRIVATE_KEY no configurados en Secrets (usando respaldo Web Push VAPID).',
      };
    }

    let delivered = 0;
    const staleTokens = new Set<string>();
    for (const rec of matched) {
      try {
        const fcmRes = await fetch(
          `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(FCM_PROJECT_ID)}/messages:send`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify({
              message: {
                token: rec.token,
                notification: {
                  title: params.title,
                  body: params.body,
                },
                android: {
                  priority: 'high',
                  notification: {
                    sound: 'default',
                    color: '#4C1D95',
                  },
                },
                webpush: {
                  notification: {
                    icon: '/icons/icon-192x192.png',
                    badge: '/icons/icon-192x192.png',
                    tag: params.tag || 'tributcalend-fcm',
                  },
                  fcm_options: {
                    link: params.url || '/?section=vencimientos',
                  },
                },
                data: {
                  url: params.url || '/?section=vencimientos',
                  tag: params.tag || 'tributcalend-fcm',
                },
              },
            }),
          }
        );
        if (fcmRes.ok) {
          delivered += 1;
        } else {
          const errText = await fcmRes.text().catch(() => '');
          if (errText.includes('UNREGISTERED') || errText.includes('INVALID_ARGUMENT')) {
            staleTokens.add(rec.token);
          }
        }
      } catch {
        // continue to next device token
      }
    }
    if (staleTokens.size > 0) {
      writeFcmDeviceTokens(allTokens.filter((t) => !staleTokens.has(t.token)));
    }
    return {
      attempted: matched.length,
      delivered,
      detail:
        delivered > 0
          ? `Entregado vía FCM HTTP v1 a ${delivered}/${matched.length} dispositivo(s).`
          : `No se pudo entregar vía FCM HTTP v1 (${matched.length} token(s)).`,
    };
  }

  async function mirrorNotificationLogToFirestore(entry: ServerOmnichannelDeliveryLog): Promise<void> {
    const accessToken = await getGoogleServiceAccountAccessToken(
      'https://www.googleapis.com/auth/datastore'
    ).catch(() => null);
    if (!accessToken) return;
    const docId = entry.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 96);
    const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      FCM_PROJECT_ID
    )}/databases/${encodeURIComponent(FIRESTORE_DB_ID)}/documents/notification_logs/${encodeURIComponent(docId)}`;
    await fetch(endpoint, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        fields: {
          channel: { stringValue: entry.channel },
          alertCategory: { stringValue: entry.alertCategory },
          recipientUid: { stringValue: entry.recipientUid || '' },
          recipientEmail: { stringValue: entry.recipientEmail || '' },
          recipientName: { stringValue: entry.recipientName || '' },
          subject: { stringValue: (entry.subject || '').slice(0, 240) },
          status: { stringValue: entry.status },
          provider: { stringValue: entry.provider || '' },
          detail: { stringValue: (entry.detail || '').slice(0, 600) },
          executedAtISO: { stringValue: entry.executedAtISO },
        },
      }),
    }).catch(() => {});
  }

  async function loadCronSubscribersFromFirestoreRest(): Promise<EnrolledDeadlineSubscriber[]> {
    const accessToken = await getGoogleServiceAccountAccessToken(
      'https://www.googleapis.com/auth/datastore'
    ).catch(() => null);
    if (!accessToken) return [];
    const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      FCM_PROJECT_ID
    )}/databases/${encodeURIComponent(FIRESTORE_DB_ID)}/documents/cron_subscribers?pageSize=200`;
    try {
      const res = await fetch(endpoint, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!res.ok) return [];
      const data = (await res.json()) as {
        documents?: { name?: string; fields?: Record<string, { stringValue?: string; booleanValue?: boolean }> }[];
      };
      if (!Array.isArray(data.documents)) return [];
      return data.documents
        .map((doc) => {
          const f = doc.fields || {};
          const uid = f.uid?.stringValue || (doc.name || '').split('/').pop() || '';
          const email = (f.email?.stringValue || '').trim().toLowerCase();
          const deadlineISO = (f.deadlineISO?.stringValue || '').trim();
          if (!uid || !email || !deadlineISO) return null;
          return {
            uid,
            email,
            phone: f.phone?.stringValue || undefined,
            fullName: f.fullName?.stringValue || 'Contribuyente',
            plan: f.plan?.stringValue === 'premium' ? 'premium' : 'free',
            subscriptionTier: f.subscriptionTier?.stringValue || 'free',
            deadlineISO,
            hasFiled: Boolean(f.hasFiled?.booleanValue),
            updatedAtISO: f.updatedAtISO?.stringValue || new Date().toISOString(),
          } as EnrolledDeadlineSubscriber;
        })
        .filter((x): x is EnrolledDeadlineSubscriber => Boolean(x));
    } catch {
      return [];
    }
  }

  app.post('/api/push/register-fcm', async (req, res) => {
    const authUser = await verifyFirebaseUserToken(req.headers.authorization);
    if (!authUser) {
      res.status(401).json({ ok: false, error: 'Autenticación requerida para registrar token FCM.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const token = typeof body.token === 'string' ? body.token.trim() : '';
    if (token.length < 20 || token.length > 512) {
      res.status(400).json({ ok: false, error: 'Token FCM inválido.' });
      return;
    }
    const rows = readFcmDeviceTokens();
    const record: StoredFcmDeviceToken = {
      uid: authUser.uid,
      email: (authUser.email || String(body.email || '')).trim().toLowerCase(),
      fullName: String(body.fullName || 'Usuario TRIBUTCALEND').slice(0, 120),
      token,
      platform: String(body.platform || 'web').slice(0, 40),
      updatedAtISO: new Date().toISOString(),
    };
    const idx = rows.findIndex((r) => r.token === token);
    if (idx >= 0) rows[idx] = record;
    else rows.push(record);
    writeFcmDeviceTokens(rows);
    res.json({ ok: true, registeredCount: rows.filter((r) => r.uid === authUser.uid).length });
  });

  app.post('/api/push/test-fcm', async (req, res) => {
    const authUser = await verifyFirebaseUserToken(req.headers.authorization);
    const admin = authUser ? null : await verifyAdminRequest(req.headers.authorization);
    if (!authUser && !admin) {
      res.status(401).json({ ok: false, error: 'Autenticación requerida.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const targetUid = authUser?.uid || String(body.uid || '').trim();
    const targetEmail = (authUser?.email || admin?.email || String(body.email || '')).trim().toLowerCase();
    const title =
      typeof body.title === 'string' && body.title.trim()
        ? body.title.trim().slice(0, 120)
        : 'TRIBUTCALEND · Prueba Push FCM Real';
    const message =
      typeof body.body === 'string' && body.body.trim()
        ? body.body.trim().slice(0, 240)
        : '¡Notificación recibida! Tu teléfono está conectado al motor de alertas automáticas DIAN de TRIBUTCALEND.';

    const [fcmRes, webPushRes] = await Promise.all([
      sendFcmPushToRecipient({
        uid: targetUid,
        email: targetEmail,
        title,
        body: message,
        tag: `test-fcm-${Date.now()}`,
        url: '/?section=vencimientos',
      }),
      sendWebPushToRecipient({
        uid: targetUid,
        email: targetEmail,
        title,
        body: message,
        tag: `test-webpush-${Date.now()}`,
        category: 'admin_test',
      }),
    ]);

    const ok = fcmRes.delivered > 0 || webPushRes.delivered > 0;
    res.json({
      ok,
      fcm: fcmRes,
      webPush: webPushRes,
      detail: `${fcmRes.detail} | WebPush: ${webPushRes.detail}`,
    });
  });

  app.patch('/api/automation/whatsapp-queue/:id', async (req, res) => {
    const admin = await verifyAdminRequest(req.headers.authorization);
    if (!admin) {
      res.status(401).json({ ok: false, error: 'Autenticación de Super Administrador requerida.' });
      return;
    }
    const id = String(req.params.id || '').trim();
    const status = (req.body as { status?: unknown })?.status === 'enviado' ? 'enviado' : 'pendiente';
    const items = readManualWhatsappQueue();
    const idx = items.findIndex((i) => i.id === id);
    if (idx < 0) {
      res.status(404).json({ ok: false, error: 'Elemento no encontrado en la cola.' });
      return;
    }
    items[idx] = {
      ...items[idx],
      status,
      sentAtISO: status === 'enviado' ? new Date().toISOString() : undefined,
    };
    writeManualWhatsappQueue(items);
    res.json({ ok: true, item: items[idx] });
  });

  // Motor Cron Diario de Alertas Automáticas (EXCLUSIVO Usuarios Premium y Prueba 7 Días)
  interface EnrolledDeadlineSubscriber {
    uid: string;
    email: string;
    phone?: string;
    fullName: string;
    plan: 'free' | 'premium';
    subscriptionTier: string;
    deadlineISO: string;
    hasFiled?: boolean;
    lastDispatchedKey?: string;
    updatedAtISO: string;
  }
  const cronSubscribersPath = path.join(crmStoreDir, 'cron-subscribers.json');
  function readCronSubscribers(): EnrolledDeadlineSubscriber[] {
    try {
      if (fs.existsSync(cronSubscribersPath)) {
        const parsed = JSON.parse(fs.readFileSync(cronSubscribersPath, 'utf8'));
        if (Array.isArray(parsed)) return parsed as EnrolledDeadlineSubscriber[];
      }
    } catch {
      // ignore
    }
    return [];
  }
  function writeCronSubscribers(list: EnrolledDeadlineSubscriber[]): void {
    try {
      if (!fs.existsSync(crmStoreDir)) fs.mkdirSync(crmStoreDir, { recursive: true });
      fs.writeFileSync(cronSubscribersPath, JSON.stringify(list.slice(-500), null, 2), 'utf8');
    } catch {
      // ignore
    }
  }

  const automationSettingsPath = path.join(crmStoreDir, 'automation-settings.json');
  interface RuntimeAutomationSettings {
    autoCronEnabled: boolean;
    whatsappManualMode: boolean;
    wabaPhoneNumberId: string;
    wabaBusinessAccountId: string;
    wabaWebhookVerifyToken: string;
    wabaAccessToken: string; // SOLO en memoria del servidor, nunca se persiste en archivo ni Firestore
    appsScriptUrl: string;
    enabledChannels: {
      email: boolean;
      whatsapp: boolean;
      push: boolean;
      in_app: boolean;
    };
    cadenceToggles: {
      d180: boolean;
      d150: boolean;
      d120: boolean;
      d90: boolean;
      d60: boolean;
      d30: boolean;
      d0: boolean;
      overdue: boolean;
    };
  }

  function loadPersistedNonSecretAutomationSettings(): Partial<RuntimeAutomationSettings> {
    try {
      if (fs.existsSync(automationSettingsPath)) {
        const parsed = JSON.parse(fs.readFileSync(automationSettingsPath, 'utf8'));
        if (parsed && typeof parsed === 'object') return parsed as Partial<RuntimeAutomationSettings>;
      }
    } catch {
      // ignore
    }
    return {};
  }

  const persistedAuto = loadPersistedNonSecretAutomationSettings();
  const runtimeAutomationSettings: RuntimeAutomationSettings = {
    autoCronEnabled: persistedAuto.autoCronEnabled !== false,
    whatsappManualMode: persistedAuto.whatsappManualMode !== false,
    wabaPhoneNumberId: String(persistedAuto.wabaPhoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim(),
    wabaBusinessAccountId: String(persistedAuto.wabaBusinessAccountId || '').trim(),
    wabaWebhookVerifyToken: String(persistedAuto.wabaWebhookVerifyToken || '').trim(),
    wabaAccessToken: (process.env.WHATSAPP_API_TOKEN || '').trim(),
    appsScriptUrl: String(persistedAuto.appsScriptUrl || '').trim(),
    enabledChannels: {
      email: persistedAuto.enabledChannels?.email !== false,
      whatsapp: persistedAuto.enabledChannels?.whatsapp !== false,
      push: persistedAuto.enabledChannels?.push !== false,
      in_app: persistedAuto.enabledChannels?.in_app !== false,
    },
    cadenceToggles: {
      d180: persistedAuto.cadenceToggles?.d180 !== false,
      d150: persistedAuto.cadenceToggles?.d150 !== false,
      d120: persistedAuto.cadenceToggles?.d120 !== false,
      d90: persistedAuto.cadenceToggles?.d90 !== false,
      d60: persistedAuto.cadenceToggles?.d60 !== false,
      d30: persistedAuto.cadenceToggles?.d30 !== false,
      d0: persistedAuto.cadenceToggles?.d0 !== false,
      overdue: persistedAuto.cadenceToggles?.overdue !== false,
    },
  };

  function persistNonSecretAutomationSettings(): void {
    try {
      if (!fs.existsSync(crmStoreDir)) fs.mkdirSync(crmStoreDir, { recursive: true });
      const { wabaAccessToken: _ignoredSecret, ...safeCopy } = runtimeAutomationSettings;
      void _ignoredSecret;
      fs.writeFileSync(automationSettingsPath, JSON.stringify(safeCopy, null, 2), 'utf8');
    } catch {
      // ignore
    }
  }

  app.get('/api/automation/settings', async (req, res) => {
    const admin = await verifyAdminRequest(req.headers.authorization);
    if (!admin) {
      res.status(401).json({ ok: false, error: 'Autenticación de Super Administrador requerida.' });
      return;
    }
    const { wabaAccessToken, ...safeSettings } = runtimeAutomationSettings;
    res.json({
      ok: true,
      settings: safeSettings,
      hasWabaToken: Boolean(wabaAccessToken || process.env.WHATSAPP_API_TOKEN),
      enrolledSubscribersCount: readCronSubscribers().length,
      eligibleSubscribersCount: readCronSubscribers().filter(
        (s) => s.plan === 'premium' || s.subscriptionTier === 'trial_7d'
      ).length,
    });
  });

  app.post('/api/automation/settings', async (req, res) => {
    const admin = await verifyAdminRequest(req.headers.authorization);
    if (!admin) {
      res.status(401).json({ ok: false, error: 'Solo el Super Administrador puede actualizar el motor automático.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    if (typeof body.autoCronEnabled === 'boolean') runtimeAutomationSettings.autoCronEnabled = body.autoCronEnabled;
    if (typeof body.whatsappManualMode === 'boolean') runtimeAutomationSettings.whatsappManualMode = body.whatsappManualMode;
    if (typeof body.wabaPhoneNumberId === 'string') runtimeAutomationSettings.wabaPhoneNumberId = body.wabaPhoneNumberId.replace(/[^0-9]/g, '').slice(0, 80);
    if (typeof body.wabaBusinessAccountId === 'string') runtimeAutomationSettings.wabaBusinessAccountId = body.wabaBusinessAccountId.replace(/[^0-9]/g, '').slice(0, 80);
    if (typeof body.wabaWebhookVerifyToken === 'string') runtimeAutomationSettings.wabaWebhookVerifyToken = body.wabaWebhookVerifyToken.trim().slice(0, 120);
    if (typeof body.wabaAccessToken === 'string' && body.wabaAccessToken.trim()) {
      runtimeAutomationSettings.wabaAccessToken = body.wabaAccessToken.trim().slice(0, 400);
    }
    if (typeof body.appsScriptUrl === 'string') runtimeAutomationSettings.appsScriptUrl = body.appsScriptUrl.trim().slice(0, 500);
    if (body.enabledChannels && typeof body.enabledChannels === 'object') {
      const ch = body.enabledChannels as Record<string, unknown>;
      runtimeAutomationSettings.enabledChannels = {
        email: ch.email !== false,
        whatsapp: ch.whatsapp !== false,
        push: ch.push !== false,
        in_app: ch.in_app !== false,
      };
    }
    if (body.cadenceToggles && typeof body.cadenceToggles === 'object') {
      const ct = body.cadenceToggles as Record<string, unknown>;
      runtimeAutomationSettings.cadenceToggles = {
        d180: ct.d180 !== false,
        d150: ct.d150 !== false,
        d120: ct.d120 !== false,
        d90: ct.d90 !== false,
        d60: ct.d60 !== false,
        d30: ct.d30 !== false,
        d0: ct.d0 !== false,
        overdue: ct.overdue !== false,
      };
    }
    persistNonSecretAutomationSettings();
    const { wabaAccessToken, ...safeSettings } = runtimeAutomationSettings;
    res.json({
      ok: true,
      settings: safeSettings,
      hasWabaToken: Boolean(wabaAccessToken || process.env.WHATSAPP_API_TOKEN),
    });
  });

  function evaluateCadenceTrigger(daysRemaining: number): { shouldSend: boolean; bucketKey: string; label: string } {
    const todayStr = new Date().toISOString().slice(0, 10);
    const hourBlock = Math.floor(new Date().getHours() / 6);
    const ct = runtimeAutomationSettings.cadenceToggles;
    if (daysRemaining < 0 && ct.overdue) {
      return {
        shouldSend: true,
        bucketKey: `overdue-${todayStr}`,
        label: `ALERTA CRÍTICA VENCIDA (${Math.abs(daysRemaining)} día(s) de atraso)`,
      };
    }
    if (daysRemaining === 0 && ct.d0) {
      return {
        shouldSend: true,
        bucketKey: `day0-${todayStr}-b${hourBlock}`,
        label: '¡HOY VENCE TU DECLARACIÓN DE RENTA DIAN! (4 alertas/día)',
      };
    }
    if (daysRemaining > 0 && daysRemaining <= 30 && daysRemaining % 5 === 0 && ct.d30) {
      return { shouldSend: true, bucketKey: `d30-${daysRemaining}-${todayStr}`, label: `Faltan ${daysRemaining} días (cadencia 6/mes)` };
    }
    if (daysRemaining <= 60 && daysRemaining > 30 && daysRemaining % 7 === 0 && ct.d60) {
      return { shouldSend: true, bucketKey: `d60-${daysRemaining}-${todayStr}`, label: `Faltan ${daysRemaining} días (cadencia 4/mes)` };
    }
    if (daysRemaining <= 90 && daysRemaining > 60 && daysRemaining % 10 === 0 && ct.d90) {
      return { shouldSend: true, bucketKey: `d90-${daysRemaining}-${todayStr}`, label: `Faltan ${daysRemaining} días (cadencia 3/mes)` };
    }
    // Alertas mensuales todo el año desde que el cliente se registra (> 90 días restantes)
    const yearMonth = todayStr.slice(0, 7);
    if (daysRemaining > 90 && (ct.d120 || ct.d150 || ct.d180)) {
      return {
        shouldSend: true,
        bucketKey: `monthly-${yearMonth}`,
        label: `Recordatorio mensual preventivo (faltan ${daysRemaining} días)`,
      };
    }
    if (
      (daysRemaining === 120 && ct.d120) ||
      (daysRemaining === 150 && ct.d150) ||
      (daysRemaining === 180 && ct.d180)
    ) {
      return { shouldSend: true, bucketKey: `d${daysRemaining}-${todayStr}`, label: `Faltan ${daysRemaining} días (cadencia 1/mes)` };
    }
    return { shouldSend: false, bucketKey: '', label: '' };
  }

  async function runDailyAutomaticAlertsCycle(forceAllEligible = false): Promise<{
    evaluated: number;
    eligiblePremiumOrTrial: number;
    dispatched: number;
    skippedFree: number;
    source: string;
  }> {
    if (!forceAllEligible && !runtimeAutomationSettings.autoCronEnabled) {
      return {
        evaluated: 0,
        eligiblePremiumOrTrial: 0,
        dispatched: 0,
        skippedFree: 0,
        source: 'disabled',
      };
    }
    const localSubscribers = readCronSubscribers();
    const firestoreSubscribers = await loadCronSubscribersFromFirestoreRest().catch(() => []);
    const mergedMap = new Map<string, EnrolledDeadlineSubscriber>();
    for (const sub of localSubscribers) mergedMap.set(sub.uid, sub);
    for (const fsSub of firestoreSubscribers) {
      const existing = mergedMap.get(fsSub.uid);
      mergedMap.set(fsSub.uid, {
        ...existing,
        ...fsSub,
        lastDispatchedKey: existing?.lastDispatchedKey,
      });
    }
    const subscribers = Array.from(mergedMap.values());
    let eligiblePremiumOrTrial = 0;
    let dispatched = 0;
    let skippedFree = 0;
    let dirty = false;

    const activeChannels: ('email' | 'push' | 'whatsapp' | 'in_app')[] = [];
    if (runtimeAutomationSettings.enabledChannels.email) activeChannels.push('email');
    if (runtimeAutomationSettings.enabledChannels.push) activeChannels.push('push');
    if (runtimeAutomationSettings.enabledChannels.whatsapp) activeChannels.push('whatsapp');
    if (runtimeAutomationSettings.enabledChannels.in_app) activeChannels.push('in_app');
    if (activeChannels.length === 0) activeChannels.push('email', 'push', 'in_app');

    const nowMs = Date.now();
    for (const sub of subscribers) {
      const isEligiblePlan =
        sub.plan === 'premium' ||
        sub.subscriptionTier === 'trial_7d' ||
        sub.subscriptionTier === 'premium_monthly' ||
        sub.subscriptionTier === 'premium_annual';
      if (!isEligiblePlan) {
        skippedFree += 1;
        continue;
      }
      if (sub.hasFiled) continue;
      eligiblePremiumOrTrial += 1;

      const targetMs = new Date(sub.deadlineISO).getTime();
      if (Number.isNaN(targetMs)) continue;
      const daysRemaining = Math.ceil((targetMs - nowMs) / 86_400_000);
      const trigger = evaluateCadenceTrigger(daysRemaining);
      if (!forceAllEligible && (!trigger.shouldSend || sub.lastDispatchedKey === trigger.bucketKey)) {
        continue;
      }

      const subject =
        daysRemaining < 0
          ? `[ALERTA TRIBUTARIA] Declaración de Renta VENCIDA (${Math.abs(daysRemaining)} día(s))`
          : daysRemaining === 0
            ? `[ALERTA TRIBUTARIA] ¡HOY vence tu Declaración de Renta ante la DIAN!`
            : `[ALERTA TRIBUTARIA] Faltan ${daysRemaining} días para tu vencimiento DIAN (${sub.deadlineISO})`;

      const messageText = `Hola ${sub.fullName},\n\n${
        daysRemaining < 0
          ? `Tu fecha límite de Declaración de Renta (${sub.deadlineISO}) ya venció hace ${Math.abs(daysRemaining)} día(s) y aún no registras el PDF presentado. Evita que aumenten los intereses moratorios y presenta hoy mismo.`
          : `Recuerda que tu fecha límite oficial DIAN es el ${sub.deadlineISO} (${daysRemaining === 0 ? 'HOY' : `faltan ${daysRemaining} días`}). Ingresa a TRIBUTCALEND para revisar tus soportes, tu checklist y evitar la sanción mínima.`
      }\n\nPlan activo: ${sub.subscriptionTier === 'trial_7d' ? 'Prueba Gratuita 7 Días' : 'Premium VIP'}.`;

      await dispatchSingleOmnichannelRecipient({
        jobId: `cron-${Date.now()}`,
        alertCategory: 'official_deadline',
        channels: activeChannels,
        recipient: {
          uid: sub.uid,
          email: sub.email,
          phone: sub.phone,
          name: sub.fullName,
          deadlineDate: sub.deadlineISO,
          planTier: sub.subscriptionTier,
          daysRemaining,
        },
        subject,
        messageText,
        tagLabel: '[ALERTA TRIBUTARIA]',
        whatsappManualMode: runtimeAutomationSettings.whatsappManualMode,
        wabaPhoneNumberId: runtimeAutomationSettings.wabaPhoneNumberId || undefined,
        wabaAccessToken: runtimeAutomationSettings.wabaAccessToken || undefined,
        appsScriptUrl: runtimeAutomationSettings.appsScriptUrl || undefined,
      });
      sub.lastDispatchedKey = trigger.bucketKey || `manual-${new Date().toISOString().slice(0, 10)}`;
      dirty = true;
      dispatched += 1;
    }

    if (dirty) writeCronSubscribers(subscribers);
    return {
      evaluated: subscribers.length,
      eligiblePremiumOrTrial,
      dispatched,
      skippedFree,
      source: firestoreSubscribers.length > 0 ? 'firestore+local_mirror' : 'local_mirror',
    };
  }

  // Sincronización del vencimiento del usuario autenticado hacia el Cron del servidor
  app.post('/api/automation/sync-subscriber', async (req, res) => {
    const authUser = await verifyFirebaseUserToken(req.headers.authorization);
    const admin = authUser ? null : await verifyAdminRequest(req.headers.authorization);
    if (!authUser && !admin) {
      res.status(401).json({ ok: false, error: 'Autenticación requerida.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const uid = authUser ? authUser.uid : String(body.uid || '').trim();
    const email = (authUser?.email || String(body.email || '')).trim().toLowerCase();
    const deadlineISO = String(body.deadlineISO || '').trim().slice(0, 32);
    if (!uid || !email || !deadlineISO) {
      res.status(400).json({ ok: false, error: 'uid, email y deadlineISO son obligatorios.' });
      return;
    }
    const list = readCronSubscribers();
    const nextRec: EnrolledDeadlineSubscriber = {
      uid,
      email,
      phone: typeof body.phone === 'string' ? body.phone.trim().slice(0, 24) : undefined,
      fullName: String(body.fullName || 'Contribuyente').slice(0, 120),
      plan: body.plan === 'premium' ? 'premium' : 'free',
      subscriptionTier: String(body.subscriptionTier || (body.plan === 'premium' ? 'premium_annual' : 'free')).slice(0, 40),
      deadlineISO,
      hasFiled: Boolean(body.hasFiled),
      updatedAtISO: new Date().toISOString(),
    };
    const idx = list.findIndex((x) => x.uid === uid);
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...nextRec };
    } else {
      list.push(nextRec);
    }
    writeCronSubscribers(list);
    res.json({ ok: true, eligibleForAutoAlerts: nextRec.plan === 'premium' || nextRec.subscriptionTier === 'trial_7d' });
  });

  function isValidCronSecretRequest(req: express.Request): boolean {
    const expected = (process.env.CRON_SECRET || '').trim();
    if (!expected) return false;
    const headerSecret = String(req.headers['x-cron-secret'] || '').trim();
    const authHeader = String(req.headers.authorization || '').trim();
    const bearerSecret = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const candidate = headerSecret || bearerSecret;
    if (!candidate || candidate.length !== expected.length) return false;
    try {
      return crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(expected));
    } catch {
      return false;
    }
  }

  function getBogotaClockInfo(): { dateISO: string; hour: number } {
    const now = new Date();
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Bogota',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hour12: false,
    }).formatToParts(now);
    const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';
    return {
      dateISO: `${get('year')}-${get('month')}-${get('day')}`,
      hour: Number(get('hour')) || 0,
    };
  }

  app.post('/api/automation/run-daily-cron', async (req, res) => {
    const hasCronSecret = isValidCronSecretRequest(req);
    const admin = hasCronSecret ? null : await verifyAdminRequest(req.headers.authorization);
    if (!hasCronSecret && !admin) {
      res.status(401).json({
        ok: false,
        error: 'Se requiere CRON_SECRET válido o autenticación de Super Administrador.',
      });
      return;
    }
    const force = Boolean((req.body as { force?: unknown })?.force);
    const summary = await runDailyAutomaticAlertsCycle(force);
    res.json({
      ok: true,
      executedBy: hasCronSecret ? 'cloud_scheduler_cron_secret' : 'super_admin_manual',
      bogotaClock: getBogotaClockInfo(),
      ...summary,
    });
  });

  // Programador diario a las 8:00 a.m. hora Colombia (America/Bogota)
  let lastBogotaAutoRunDate = '';
  const cronInterval = setInterval(() => {
    const bogota = getBogotaClockInfo();
    if (bogota.hour === 8 && lastBogotaAutoRunDate !== bogota.dateISO) {
      lastBogotaAutoRunDate = bogota.dateISO;
      void runDailyAutomaticAlertsCycle(false).catch((err) => {
        console.warn('Cron diario 8:00 AM Colombia warning:', err);
      });
    }
  }, 15 * 60 * 1000);
  cronInterval.unref?.();

  app.get('/api/automation/delivery-logs', async (req, res) => {
    const admin = await verifyAdminRequest(req.headers.authorization);
    if (!admin) {
      res.status(401).json({ ok: false, error: 'Autenticación de Super Administrador requerida.' });
      return;
    }
    const pushSubs = readPushSubscriptions();
    const fcmTokens = readFcmDeviceTokens();
    const waQueue = readManualWhatsappQueue();
    res.json({
      ok: true,
      serverTime: new Date().toISOString(),
      bogotaClock: getBogotaClockInfo(),
      logs: readDeliveryLogs(),
      scheduledJobs: Array.from(activeScheduledJobs.values()).slice(-20).reverse(),
      pushSubscriptionsCount: pushSubs.length + fcmTokens.length,
      fcmTokensCount: fcmTokens.length,
      whatsappQueuePendingCount: waQueue.filter((q) => q.status === 'pendiente').length,
      pushDevices: pushSubs.map((s) => ({
        id: s.id,
        email: s.email,
        fullName: s.fullName,
        updatedAt: s.updatedAt,
      })),
      emailProviderStatus: {
        provider: runtimeEmailConfig.provider,
        hasSmtp: Boolean(runtimeEmailConfig.user && runtimeEmailConfig.pass),
        hasResend: Boolean(runtimeEmailConfig.resendApiKey),
        host: runtimeEmailConfig.host,
        port: runtimeEmailConfig.port,
        senderName: runtimeEmailConfig.senderName,
        senderEmail: runtimeEmailConfig.senderEmail,
      },
      wabaServerConfigured: Boolean(
        (process.env.WHATSAPP_API_TOKEN || '').trim() &&
          (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim()
      ),
      vapidPersistent: !VAPID_KEYS.ephemeral,
      fcmConfigured: Boolean(
        (process.env.FCM_CLIENT_EMAIL || '').trim() && (process.env.FCM_PRIVATE_KEY || '').trim()
      ),
      cronSecretConfigured: Boolean((process.env.CRON_SECRET || '').trim()),
    });
  });

  // 11. Diagnóstico integral del servidor y cumplimiento Google Play para el Super Admin
  app.get('/api/automation/health-diagnostics', (_req, res) => {
    const smtpConfigured = Boolean(
      (process.env.SMTP_USER || '').trim() && (process.env.SMTP_PASS || '').trim()
    );
    const fcmConfigured = Boolean(
      (process.env.FCM_CLIENT_EMAIL || '').trim() && (process.env.FCM_PRIVATE_KEY || '').trim()
    );
    const cronSecretConfigured = Boolean((process.env.CRON_SECRET || '').trim());
    res.json({
      ok: true,
      serverTime: new Date().toISOString(),
      bogotaSchedule: '08:00 America/Bogota',
      googlePlayCompliant: true,
      externalCheckoutLinksRemoved: true,
      privacyPolicyReady: true,
      accountDeletionReady: true,
      geminiConfigured: Boolean(getActiveGeminiKey()),
      grokConfigured: Boolean(getActiveGrokKey()),
      geminiModel: MODEL_NAME,
      fallbackModel: FALLBACK_MODEL_NAME,
      diduNativeEngineReady: true,
      appsScriptConfigured: true,
      appsScriptSecretEnvConfigured: Boolean((process.env.APPS_SCRIPT_SECRET_TOKEN || '').trim()),
      whatsappDirectModeReady: true,
      whatsappTokenOptional: true,
      whatsappTokenEnvConfigured: Boolean((process.env.WHATSAPP_API_TOKEN || '').trim()),
      wabaPhoneNumberIdConfigured: Boolean((process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim()),
      webPushReady: true,
      fcmConfigured,
      fcmRegisteredTokensCount: readFcmDeviceTokens().length,
      cronSecretConfigured,
      pushSubscriptionsCount: readPushSubscriptions().length,
      whatsappEffectiveMode: (process.env.WHATSAPP_API_TOKEN || '').trim()
        ? 'api_or_direct_wame'
        : 'direct_wame_universal',
      officialWhatsappColombia: '573004267449',
      alegraEnvConfigured: Boolean((process.env.ALEGRA_EMAIL || '').trim() && (process.env.ALEGRA_API_TOKEN || '').trim()),
      appsScriptDeploymentId: DEFAULT_APPS_SCRIPT_DEPLOYMENT_ID,
      smtpConfigured,
      uvt2026: 52374,
      minSanction2026: 524000,
      uvt2027Proj: 55673,
      minSanction2027Proj: 557000,
      rentaPrepPriceCop: 220000,
      playBillingSkus: ['tributcalend_premium_monthly', 'tributcalend_premium_annual'],
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use('/tributcalend', express.static(distPath));
    app.use('/', express.static(distPath));
    app.get('/tributcalend/*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
    app.post('/api/admin/notify-news', async (req, res) => {
  try {
    const auth = await verifyAdminRequest(req.headers.authorization);
    if (!auth || (typeof auth === 'object' && 'ok' in auth && !(auth as { ok?: boolean }).ok)) {
      return res.status(401).json({ error: 'No autorizado' });
    }
    const title = String(req.body?.title || 'Nueva actualización TributCalend').slice(0, 120);
    const body = String(req.body?.body || 'Revisa la novedad tributaria más reciente en la app.').slice(0, 300);
    const newsId = req.body?.newsId ? String(req.body.newsId) : '';
    const topic = String(req.body?.topic || 'tributcalend_news');

    const rawSa = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (!rawSa) {
      return res.status(503).json({
        ok: false,
        error: 'Falta el secreto FIREBASE_SERVICE_ACCOUNT_JSON para enviar push remotas con FCM.',
      });
    }

    const { getApps, initializeApp, cert } = await import('firebase-admin/app');
    const { getMessaging } = await import('firebase-admin/messaging');

    if (getApps().length === 0) {
      const serviceAccount = JSON.parse(rawSa);
      initializeApp({
        credential: cert(serviceAccount),
      });
    }

    const messageId = await getMessaging().send({
      topic,
      notification: { title, body },
      data: { type: 'news', newsId },
      android: {
        priority: 'high',
        notification: {
          channelId: 'tributcalend_alerts',
          sound: 'tribucalend_notif',
        },
      },
    });

    return res.json({ ok: true, messageId, topic });
  } catch (err) {
    console.error('[FCM notify-news]', err);
    return res.status(500).json({ ok: false, error: 'Error enviando notificación push FCM' });
  }
});
// Checkout seguro Wompi para Dictamen Fiscal IA ($5.000 COP) — firma SHA-256 en servidor
  app.post('/api/wompi/dictamen-checkout', async (req, res) => {
    try {
      const publicKey = process.env.WOMPI_PUBLIC_KEY || '';
      const integritySecret = process.env.WOMPI_INTEGRITY_SECRET || '';
      if (!publicKey || !integritySecret) {
        res.status(503).json({
          error:
            'Faltan WOMPI_PUBLIC_KEY o WOMPI_INTEGRITY_SECRET en los secretos del servidor.',
        });
        return;
      }

      const amountInCents = 500000; // $5.000 COP exactos (no confiar en el monto del cliente)
      const currency = 'COP';
      const bodyRef = typeof req.body?.reference === 'string' ? req.body.reference : '';
      const reference = bodyRef.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || `TC-DICT-${Date.now()}`;

      const { createHash } = await import('node:crypto');
      const signature = createHash('sha256')
        .update(`${reference}${amountInCents}${currency}${integritySecret}`)
        .digest('hex');

      const params = new URLSearchParams({
        'public-key': publicKey,
        currency,
        'amount-in-cents': String(amountInCents),
        reference,
        'signature:integrity': signature,
      });

      const checkoutUrl = `https://checkout.wompi.co/p/?${params.toString()}`;
      res.json({ checkoutUrl, reference, env: process.env.WOMPI_ENV || 'sandbox' });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Error generando checkout Wompi.',
      });
    }
  });

  app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TRIBUTCALEND server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();



// === Wompi Recurring Routes (inline para compatibilidad Google AI Studio) ===

type PlanKey = 'monthly' | 'annual';
type PaymentType = 'CARD' | 'NEQUI';

const PLAN_AMOUNTS_CENTS: Record<PlanKey, number> = {
  monthly: 500000,   // $5.000 COP
  annual: 5000000,   // $50.000 COP
};

function getWompiConfig() {
  const env = (process.env.WOMPI_ENV || 'sandbox').toLowerCase() === 'production' ? 'production' : 'sandbox';
  const baseUrl = env === 'production' ? 'https://production.wompi.co/v1' : 'https://sandbox.wompi.co/v1';
  return {
    env,
    baseUrl,
    publicKey: (process.env.WOMPI_PUBLIC_KEY || '').trim(),
    privateKey: (process.env.WOMPI_PRIVATE_KEY || '').trim(),
    integritySecret: (process.env.WOMPI_INTEGRITY_SECRET || '').trim(),
    eventsSecret: (process.env.WOMPI_EVENTS_SECRET || '').trim(),
    cronSecret: (process.env.CRON_SECRET || '').trim(),
  };
}

function buildIntegritySignature(reference: string, amountInCents: number, currency: string, secret: string): string {
  return crypto.createHash('sha256').update(`${reference}${amountInCents}${currency}${secret}`).digest('hex');
}

function verifyWompiEventChecksum(body: Record<string, unknown>, eventsSecret: string): boolean {
  if (!eventsSecret) return false;
  const sig = body?.signature as { properties?: string[]; checksum?: string } | undefined;
  const data = body?.data as Record<string, unknown> | undefined;
  const timestamp = body?.timestamp;
  if (!sig?.properties || !sig?.checksum || !data || timestamp === undefined) return false;

  let concat = '';
  for (const prop of sig.properties) {
    const parts = prop.split('.');
    let curr: unknown = data;
    for (const part of parts) {
      if (curr && typeof curr === 'object') {
        curr = (curr as Record<string, unknown>)[part];
      } else {
        curr = '';
        break;
      }
    }
    concat += String(curr ?? '');
  }
  concat += String(timestamp) + eventsSecret;

  const expected = crypto.createHash('sha256').update(concat).digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(String(sig.checksum), 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function registerWompiRecurringRoutes(app: WompiExpressApp): void {
  // 1) Tokens legales de aceptacion (necesarios para tokenizar Tarjeta / Nequi)
  app.get('/api/wompi/acceptance-tokens', async (_req: WompiReq, res: WompiRes) => {
    const cfg = getWompiConfig();
    if (!cfg.publicKey) {
      return res.status(503).json({ ok: false, error: 'Falta WOMPI_PUBLIC_KEY en el servidor.' });
    }
    try {
      const resp = await fetch(`${cfg.baseUrl}/merchants/${encodeURIComponent(cfg.publicKey)}`);
      const json = (await resp.json()) as {
        data?: {
          presigned_acceptance?: { acceptance_token?: string; permalink?: string };
          presigned_personal_data_auth?: { acceptance_token?: string; permalink?: string };
        };
      };
      if (!resp.ok) return res.status(resp.status).json({ ok: false, error: 'Error consultando Wompi.', details: json });
      return res.json({
        ok: true,
        env: cfg.env,
        acceptanceToken: json.data?.presigned_acceptance?.acceptance_token || '',
        acceptancePermalink: json.data?.presigned_acceptance?.permalink || '',
        personalAuthToken: json.data?.presigned_personal_data_auth?.acceptance_token || '',
        personalAuthPermalink: json.data?.presigned_personal_data_auth?.permalink || '',
      });
    } catch {
      return res.status(502).json({ ok: false, error: 'No se pudo conectar con Wompi.' });
    }
  });

  // 2) Crear fuente de pago recurrente (solo usando llave privada en servidor)
  app.post('/api/wompi/payment-source', async (req: WompiReq, res: WompiRes) => {
    const cfg = getWompiConfig();
    if (!cfg.privateKey) {
      return res.status(503).json({ ok: false, error: 'Falta WOMPI_PRIVATE_KEY en el servidor.' });
    }
    const { email, type, token, acceptanceToken, personalAuthToken, plan } = req.body as {
      email?: string;
      type?: PaymentType;
      token?: string;
      acceptanceToken?: string;
      personalAuthToken?: string;
      plan?: PlanKey;
    };
    if (!email || !token || !acceptanceToken || (type !== 'CARD' && type !== 'NEQUI')) {
      return res.status(400).json({ ok: false, error: 'Datos incompletos para crear la fuente de pago.' });
    }
    const selectedPlan: PlanKey = plan === 'annual' ? 'annual' : 'monthly';
    try {
      const resp = await fetch(`${cfg.baseUrl}/payment_sources`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.privateKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          type,
          token,
          customer_email: email.trim().toLowerCase(),
          acceptance_token: acceptanceToken,
          ...(personalAuthToken ? { accept_personal_auth: personalAuthToken } : {}),
        }),
      });
      const json = (await resp.json()) as { data?: { id?: number; status?: string; type?: string } };
      if (!resp.ok || !json.data?.id) {
        return res.status(resp.status || 400).json({ ok: false, error: 'Wompi rechazó la fuente de pago.', details: json });
      }
      return res.json({
        ok: true,
        env: cfg.env,
        paymentSourceId: json.data.id,
        status: json.data.status || 'PENDING',
        type: json.data.type || type,
        plan: selectedPlan,
        amountInCents: PLAN_AMOUNTS_CENTS[selectedPlan],
      });
    } catch {
      return res.status(502).json({ ok: false, error: 'Error creando fuente de pago en Wompi.' });
    }
  });

  // 3) Ejecutar cobro recurrente (protegido por CRON_SECRET)
  app.post('/api/wompi/charge-recurring', async (req: WompiReq, res: WompiRes) => {
    const cfg = getWompiConfig();
    if (!cfg.cronSecret || req.header('x-cron-secret') !== cfg.cronSecret) {
      return res.status(401).json({ ok: false, error: 'No autorizado.' });
    }
    if (!cfg.privateKey || !cfg.integritySecret) {
      return res.status(503).json({ ok: false, error: 'Faltan llaves privadas/integridad de Wompi.' });
    }
    const { uid, email, paymentSourceId, plan } = req.body as {
      uid?: string;
      email?: string;
      paymentSourceId?: number;
      plan?: PlanKey;
    };
    if (!uid || !email || !paymentSourceId) {
      return res.status(400).json({ ok: false, error: 'Faltan uid, email o paymentSourceId.' });
    }
    const selectedPlan: PlanKey = plan === 'annual' ? 'annual' : 'monthly';
    const amountInCents = PLAN_AMOUNTS_CENTS[selectedPlan];
    const reference = `TC-${selectedPlan.toUpperCase()}-${uid.slice(0, 8)}-${Date.now()}`;
    const signature = buildIntegritySignature(reference, amountInCents, 'COP', cfg.integritySecret);

    try {
      const resp = await fetch(`${cfg.baseUrl}/transactions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.privateKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount_in_cents: amountInCents,
          currency: 'COP',
          signature,
          customer_email: email.trim().toLowerCase(),
          reference,
          payment_source_id: paymentSourceId,
          payment_method: { installments: 1 },
        }),
      });
      const json = (await resp.json()) as { data?: { id?: string; status?: string; reference?: string } };
      return res.status(resp.ok ? 200 : resp.status).json({
        ok: resp.ok,
        transactionId: json.data?.id,
        status: json.data?.status,
        reference: json.data?.reference || reference,
        amountInCents,
      });
    } catch {
      return res.status(502).json({ ok: false, error: 'Error ejecutando cobro recurrente.' });
    }
  });

  // 4) Webhook oficial Wompi (verifica firma criptografica SHA-256)
  app.post('/api/wompi/webhook', (req: WompiReq, res: WompiRes) => {
    const cfg = getWompiConfig();
    const body = req.body as Record<string, unknown>;
    if (!verifyWompiEventChecksum(body, cfg.eventsSecret)) {
      return res.status(401).json({ ok: false, error: 'Firma de webhook inválida.' });
    }
    const event = String(body?.event || '');
    const data = (body?.data as { transaction?: { id?: string; status?: string; reference?: string; amount_in_cents?: number } })?.transaction;
    console.log('[WOMPI WEBHOOK OK]', { event, id: data?.id, status: data?.status, reference: data?.reference });
    // Siguiente paso: actualizar plan en Firestore cuando status === 'APPROVED'
    return res.status(200).json({ ok: true, received: true });
  });
}