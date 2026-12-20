import { initializeApp, getApp, getApps } from 'firebase/app';
import {
  deleteUser,
  FacebookAuthProvider,
  getAuth,
  GoogleAuthProvider,
  OAuthProvider,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  getDownloadURL,
  getStorage,
  ref as storageRef,
  uploadBytes,
} from 'firebase/storage';
import firebaseAppletConfig from '../../firebase-applet-config.json';
import {
  buildWhatsappUrl,
  computeSubscriptionExpirationISO,
  DEFAULT_GLOBAL_TAX_YEARS,
  formatCOP,
  formatDateShortEs,
  normalizeColombianWhatsapp,
} from '../utils/taxEngine';
import {
  BASELINE_ARCHIVE_YEARS,
  createInitialYearFolder,
  MIN_ARCHIVE_TAX_YEAR,
} from '../utils/yearFolders';
import type {
  AccountantAppointmentRecord,
  AdminActivityCategory,
  AdminActivityLogRecord,
  AdminEmployeeRecord,
  AdminEmployeeRoleTitle,
  AdminEngineSettings,
  AdminGeminiModelId,
  AdminTaskCategory,
  AdminTaskPriority,
  AdminTaskRecord,
  AdminTaskStatus,
  AiKnowledgeEntry,
  AlegraInvoiceRecord,
  AppGlobalConfig,
  AppointmentAttendanceStatus,
  AppointmentModality,
  AppointmentPaymentStatus,
  AppointmentStatus,
  ChecklistItemStatus,
  ConsultationFormInput,
  ConsultationRecord,
  CrmClientRecord,
  CustomNotificationTemplate,
  DeclarationEntry,
  DeclarationFilingOutcome,
  DeclarationStatus,
  DiagnosticAuditRecord,
  DiagnosticAuditStep,
  DocumentType,
  ExternalAccountantRecord,
  FaqEntryRecord,
  FiscalProfile,
  GlobalTaxYearConfig,
  InAppNotificationRecord,
  MailQueueRecord,
  NewsArticle,
  NotificationAuditLogRecord,
  NotificationEventRule,
  SiteBuilderConfig,
  SiteBuilderSectionId,
  TrainingDocumentRecord,
  NotificationItem,
  NotificationTemplateType,
  PqrsRequestRecord,
  PromoVoucherKind,
  PromoVoucherRecord,
  RefundTicketRecord,
  RefundTicketStatus,
  SubscriptionTier,
  TaxCalendarEntry,
  TaxCalendarTable,
  TaxDeadlineItem,
  TaxYearFolder,
  UserProfile,
  UserTaxFolderRecord,
  WebinarEventRecord,
  WhatsappApiProvider,
  WhatsappDispatchMode,
  WhatsappNotificationRecord,
  WompiPaymentRecord,
} from '../types';

export const ADMIN_EMAIL = 'didu0428@gmail.com';

export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || firebaseAppletConfig.apiKey,
  authDomain:
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || firebaseAppletConfig.authDomain,
  projectId:
    import.meta.env.VITE_FIREBASE_PROJECT_ID || firebaseAppletConfig.projectId,
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ||
    firebaseAppletConfig.storageBucket,
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ||
    firebaseAppletConfig.messagingSenderId,
  appId: import.meta.env.VITE_FIREBASE_APP_ID || firebaseAppletConfig.appId,
  firestoreDatabaseId:
    import.meta.env.VITE_FIREBASE_DATABASE_ID ||
    firebaseAppletConfig.firestoreDatabaseId,
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });
export const facebookProvider = new FacebookAuthProvider();
facebookProvider.addScope('email');

export function createMicrosoftProvider(tenantId?: string): OAuthProvider {
  const provider = new OAuthProvider('microsoft.com');
  provider.addScope('openid');
  provider.addScope('email');
  provider.addScope('profile');
  provider.setCustomParameters({
    prompt: 'select_account',
    ...(tenantId && tenantId.trim() ? { tenant: tenantId.trim() } : {}),
  });
  return provider;
}

export function createAppleProvider(): OAuthProvider {
  const provider = new OAuthProvider('apple.com');
  provider.addScope('email');
  provider.addScope('name');
  provider.setCustomParameters({ locale: 'es' });
  return provider;
}

export const db = firebaseConfig.firestoreDatabaseId
  ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
  : getFirestore(app);

export const storage = getStorage(app);
export default app;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error(
        'No se pudo conectar con Firestore. Verifica la configuración de Firebase.'
      );
    }
  }
}

void testConnection();

export function isAdminAccount(profile?: UserProfile | null): boolean {
  const currentEmail = (
    auth.currentUser?.email ||
    profile?.email ||
    ''
  )
    .toLowerCase()
    .trim();
  if (
    profile?.role === 'super_admin' ||
    profile?.role === 'admin' ||
    profile?.isAdmin === true
  ) {
    return true;
  }
  return currentEmail === ADMIN_EMAIL;
}

export function isVerifiedAdminAccount(profile?: UserProfile | null): boolean {
  if (!isAdminAccount(profile)) return false;
  const currentEmail = (
    auth.currentUser?.email ||
    profile?.email ||
    ''
  )
    .toLowerCase()
    .trim();
  if (currentEmail === ADMIN_EMAIL) return true;
  if (
    profile?.role === 'super_admin' ||
    profile?.role === 'admin' ||
    profile?.isAdmin === true
  ) {
    return true;
  }
  return auth.currentUser?.emailVerified === true;
}

function sanitizeBound(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) {
      return null;
    }
    return snap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function ensureUserProfile(
  user: User,
  fallbackDisplayName?: string
): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const existing = await getUserProfile(user.uid);
  if (existing) {
    return existing;
  }

  const rawEmail = user.email || `${user.uid}@tributcalend.app`;
  const email = sanitizeBound(rawEmail, 254);
  const rawName =
    fallbackDisplayName ||
    user.displayName ||
    email.split('@')[0] ||
    'Contribuyente';
  const displayName = sanitizeBound(rawName, 120) || 'Contribuyente';

  const nowIso = new Date().toISOString();
  const expiresIso = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  const newProfilePayload = {
    uid: user.uid,
    email,
    displayName,
    plan: 'premium' as const,
    isPremium: true,
    subscriptionTier: 'trial_7d' as const,
    trialStartedAt: nowIso,
    trialAutoActivatedAt: nowIso,
    subscriptionStartedAt: nowIso,
    subscriptionExpiresAt: expiresIso,
    role: 'user' as const,
    taxpayerType: 'persona_natural' as const,
    regime: 'ordinario' as const,
    country: 'Colombia',
    notifyEmail: true,
    notifyWhatsapp: false,
    pushPermissionStatus: 'default' as const,
    pushSubscribed: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', user.uid), newProfilePayload);
    const createdSnap = await getDoc(doc(db, 'users', user.uid));
    const profileOut: UserProfile = createdSnap.exists()
      ? (createdSnap.data() as UserProfile)
      : {
          uid: user.uid,
          email,
          displayName,
          plan: 'premium',
          isPremium: true,
          subscriptionTier: 'trial_7d',
          trialStartedAt: nowIso,
          trialAutoActivatedAt: nowIso,
          subscriptionStartedAt: nowIso,
          subscriptionExpiresAt: expiresIso,
          role: 'user',
          notifyEmail: true,
          notifyWhatsapp: false,
        };
    void enqueueWelcomeNotifications({
      userProfile: profileOut,
      appUrl: typeof window !== 'undefined' ? window.location.origin : 'https://tributcalend.app',
    }).catch(() => {});
    return profileOut;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function syncSuperAdminUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const docRef = doc(db, 'users', user.uid);
  const rawEmail = sanitizeBound(user.email || ADMIN_EMAIL, 254);
  const preferredName = sanitizeBound(
    user.displayName || 'ALDAIR MERCADO NAVARRO',
    120
  );

  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      const initialSuperAdmin = {
        uid: user.uid,
        email: rawEmail,
        displayName: preferredName,
        plan: 'premium' as const,
        isPremium: true,
        subscriptionTier: 'premium_annual' as const,
        role: 'super_admin' as const,
        isAdmin: true,
        notifyEmail: true,
        notifyWhatsapp: false,
        accessStatus: 'active' as const,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(docRef, initialSuperAdmin, { merge: true });
      const createdSnap = await getDoc(docRef);
      return createdSnap.exists()
        ? (createdSnap.data() as UserProfile)
        : ({
            ...initialSuperAdmin,
          } as UserProfile);
    }

    const existing = snap.data() as UserProfile;
    const mergedName = sanitizeBound(
      user.displayName || existing.displayName || 'ALDAIR MERCADO NAVARRO',
      120
    );
    await setDoc(
      docRef,
      {
        displayName: mergedName,
        role: 'super_admin',
        isAdmin: true,
        plan: 'premium',
        isPremium: true,
        subscriptionTier: existing.subscriptionTier || 'premium_annual',
        accessStatus: 'active',
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    const updatedSnap = await getDoc(docRef);
    return updatedSnap.exists()
      ? (updatedSnap.data() as UserProfile)
      : {
          ...existing,
          displayName: mergedName,
          role: 'super_admin',
          isAdmin: true,
          plan: 'premium',
          isPremium: true,
          subscriptionTier: existing.subscriptionTier || 'premium_annual',
        };
  } catch (error) {
    console.warn('Error sincronizando Super Admin en Firestore, manteniendo sesión local:', error);
    return {
      uid: user.uid,
      email: rawEmail,
      displayName: preferredName,
      plan: 'premium',
      isPremium: true,
      subscriptionTier: 'premium_annual',
      role: 'super_admin',
      isAdmin: true,
      notifyEmail: true,
      notifyWhatsapp: false,
    };
  }
}

export async function syncFiscalProfileToFirestore(
  uid: string,
  fiscal: FiscalProfile,
  profileCompletionPct: number
): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  try {
    // Lectura previa no destructiva: nunca sobrescribir datos personales ya guardados con vacíos
    const existingSnap = await getDoc(userRef);
    const existing = existingSnap.exists()
      ? (existingSnap.data() as Partial<UserProfile>)
      : {};

    const pickStr = (incoming: string | undefined, fallback: string | undefined, max: number) => {
      const cleanIn = sanitizeBound(incoming || '', max);
      if (cleanIn) return cleanIn;
      return sanitizeBound(fallback || '', max);
    };

    const cleanName = pickStr(fiscal.fullName, existing.displayName, 120);
    if (!cleanName) {
      throw new Error('El nombre no puede estar vacío.');
    }
    const cleanDocNumber = pickStr(fiscal.documentNumber, existing.documentNumber, 20);
    const rawDigits = (fiscal.lastNitDigits ?? '').replace(/[^0-9]/g, '').slice(0, 2);
    const fallbackDigits =
      (existing.lastNitDigits || '').replace(/[^0-9]/g, '').slice(0, 2) ||
      cleanDocNumber.replace(/[^0-9]/g, '').slice(-2);
    const cleanDigits = rawDigits || fallbackDigits;

    const sanitizedCustomAlerts = Array.isArray(fiscal.customAlerts)
      ? fiscal.customAlerts.slice(0, 20).map((a) => ({
          id: sanitizeBound(a.id || `ca-${Date.now()}`, 60),
          label: sanitizeBound(a.label || 'Alerta personalizada', 120),
          ...(typeof a.taxYear === 'number' && Number.isFinite(a.taxYear)
            ? { taxYear: Math.round(a.taxYear) }
            : {}),
          dateISO: sanitizeBound(a.dateISO || new Date().toISOString().slice(0, 10), 20),
          timeHHMM: sanitizeBound(a.timeHHMM || '09:00', 10),
          ...(a.frequency ? { frequency: sanitizeBound(a.frequency, 40) } : {}),
          channels: (Array.isArray(a.channels) ? a.channels : ['email', 'whatsapp'])
            .filter((c): c is 'email' | 'whatsapp' => c === 'email' || c === 'whatsapp')
            .slice(0, 2),
          active: a.active !== false,
          ...(a.notes ? { notes: sanitizeBound(a.notes, 300) } : {}),
        }))
      : Array.isArray(existing.customAlerts)
        ? existing.customAlerts.slice(0, 20)
        : [];

    const cleanCiiu = (fiscal.ciiuCodes || [])
      .map((c) => sanitizeBound(c, 16))
      .filter(Boolean)
      .slice(0, 6);

    await updateDoc(userRef, {
      displayName: cleanName,
      firstName: pickStr(fiscal.firstName, existing.firstName, 80),
      lastName: pickStr(fiscal.lastName, existing.lastName, 80),
      ...(fiscal.documentType || existing.documentType
        ? { documentType: fiscal.documentType || existing.documentType }
        : {}),
      lastNitDigits: cleanDigits,
      documentNumber: cleanDocNumber,
      address: pickStr(fiscal.address, existing.address, 180),
      department: pickStr(fiscal.department, existing.department, 80),
      city: pickStr(fiscal.city, existing.city, 80),
      country: pickStr(fiscal.country, existing.country, 80) || 'Colombia',
      ciiuCodes: cleanCiiu.length > 0 ? cleanCiiu : existing.ciiuCodes || [],
      phone: pickStr(fiscal.phone, existing.phone, 30),
      whatsapp: pickStr(fiscal.whatsapp, existing.whatsapp, 30),
      notifyEmail: fiscal.notifyEmail !== false,
      notifyWhatsapp: Boolean(fiscal.notifyWhatsapp),
      newsletterOptIn: fiscal.newsletterOptIn !== false,
      newsletterFrequency: fiscal.newsletterFrequency || existing.newsletterFrequency || 'quincenal',
      taxpayerType: 'persona_natural',
      subProfiles: (fiscal.subProfiles || existing.subProfiles || []).slice(0, 5),
      regime: 'ordinario',
      ivaPeriodicity: fiscal.ivaPeriodicity || existing.ivaPeriodicity || 'bimestral',
      responsibilities: (fiscal.responsibilities || existing.responsibilities || ['renta']).slice(0, 4),
      customAlerts: sanitizedCustomAlerts,
      profileCompletionPct: Math.max(
        0,
        Math.min(100, Math.round(profileCompletionPct))
      ),
      dataPolicyAccepted: Boolean(fiscal.dataPolicyAccepted || existing.dataPolicyAccepted),
      dataPolicyAcceptedAt: pickStr(fiscal.dataPolicyAcceptedAt, existing.dataPolicyAcceptedAt, 40),
      alegraConsentAccepted: Boolean(fiscal.alegraConsentAccepted || existing.alegraConsentAccepted),
      alegraConsentAcceptedAt: pickStr(
        fiscal.alegraConsentAcceptedAt,
        existing.alegraConsentAcceptedAt,
        40
      ),
      alegraBillingTarget: fiscal.alegraBillingTarget === 'third_party' ? 'third_party' : 'self',
      alegraThirdPartyName: pickStr(fiscal.alegraThirdPartyName, existing.alegraThirdPartyName, 140),
      alegraThirdPartyDocument: pickStr(
        fiscal.alegraThirdPartyDocument,
        existing.alegraThirdPartyDocument,
        30
      ),
      alegraThirdPartyEmail: pickStr(
        fiscal.alegraThirdPartyEmail,
        existing.alegraThirdPartyEmail,
        254
      ),
      rutIssuedDate: pickStr(fiscal.rutIssuedDate, existing.rutIssuedDate, 40),
      updatedAt: serverTimestamp(),
    });
    return await getUserProfile(uid);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveUserUpdatedRut(
  uid: string,
  meta: {
    rutPdfName: string;
    rutPdfUrl: string;
    rutStoragePath: string;
    rutUpdatedAt: string;
  }
): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      rutPdfName: sanitizeBound(meta.rutPdfName, 180),
      rutPdfUrl: sanitizeBound(meta.rutPdfUrl, 1200),
      rutStoragePath: sanitizeBound(meta.rutStoragePath, 300),
      rutUpdatedAt: sanitizeBound(meta.rutUpdatedAt, 40),
      updatedAt: serverTimestamp(),
    });
    return await getUserProfile(uid);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function submitConsultationRequest(
  uid: string,
  form: ConsultationFormInput
): Promise<string> {
  const path = 'consultations';
  const payload = {
    ownerId: uid,
    fullName: sanitizeBound(form.fullName, 120),
    contactChannel: form.contactChannel,
    contactValue: sanitizeBound(form.contactValue, 150),
    topic: sanitizeBound(form.topic, 120),
    notes: sanitizeBound(form.notes, 1000),
    status: 'pending' as const,
    createdAt: serverTimestamp(),
  };

  try {
    const ref = await addDoc(collection(db, path), payload);
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listUserConsultations(
  uid: string
): Promise<ConsultationRecord[]> {
  const path = 'consultations';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(20)
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((docSnap) => ({
      id: docSnap.id,
      ...(docSnap.data() as Omit<ConsultationRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/* ============================================================================
   GESTIÓN GLOBAL DE AÑOS GRAVABLES Y TOPES (ADMIN + LECTURA DE USUARIOS)
   ============================================================================ */

export async function listGlobalTaxYears(
  includeInactive = false
): Promise<GlobalTaxYearConfig[]> {
  const path = 'taxYears';
  try {
    const q = includeInactive
      ? query(collection(db, path), limit(30))
      : query(collection(db, path), where('isActive', '==', true), limit(30));
    const snap = await getDocs(q);
    if (snap.empty) {
      return DEFAULT_GLOBAL_TAX_YEARS;
    }
    const items = snap.docs.map((d) => ({
      ...(d.data() as Omit<GlobalTaxYearConfig, 'id'>),
      id: d.id,
    }));
    return items.sort((a, b) => a.year - b.year);
  } catch (error) {
    console.warn('Usando topes y años por defecto:', error);
    return DEFAULT_GLOBAL_TAX_YEARS;
  }
}

export async function adminSaveGlobalTaxYear(
  config: Omit<GlobalTaxYearConfig, 'id'>,
  adminUid: string,
  isNew: boolean
): Promise<void> {
  const id = String(config.year);
  const path = `taxYears/${id}`;
  const docRef = doc(db, 'taxYears', id);

  const sharedPayload = {
    year: Math.round(config.year),
    statusLabel: sanitizeBound(config.statusLabel, 80) || `Año Gravable ${config.year}`,
    isActive: Boolean(config.isActive),
    uvtValue: Math.max(1, Math.round(config.uvtValue)),
    ...(config.salaryMinCop && config.salaryMinCop > 0
      ? { salaryMinCop: Math.min(100_000_000, Math.round(config.salaryMinCop)) }
      : {}),
    uvtNote: sanitizeBound(config.uvtNote, 220) || `Topes Año ${config.year}`,
    ...(config.normsSummary
      ? { normsSummary: sanitizeBound(config.normsSummary, 400) }
      : {}),
    patrimonioCop: Math.max(1, Math.round(config.patrimonioCop)),
    ingresosCop: Math.max(1, Math.round(config.ingresosCop)),
    tarjetaCop: Math.max(1, Math.round(config.tarjetaCop)),
    comprasCop: Math.max(1, Math.round(config.comprasCop)),
    consignacionesCop: Math.max(1, Math.round(config.consignacionesCop)),
    defaultDeclarationTitle:
      sanitizeBound(config.defaultDeclarationTitle, 150) ||
      `Declaración de Renta Año Gravable ${config.year}`,
    defaultFormCode: sanitizeBound(config.defaultFormCode, 60) || 'Declaración de Renta PN',
    updatedBy: adminUid,
  };

  try {
    if (isNew) {
      await setDoc(docRef, {
        ...sharedPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingSnap = await getDoc(docRef);
      if (!existingSnap.exists()) {
        await setDoc(docRef, {
          ...sharedPayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(docRef, {
          statusLabel: sharedPayload.statusLabel,
          isActive: sharedPayload.isActive,
          uvtValue: sharedPayload.uvtValue,
          ...(sharedPayload.salaryMinCop ? { salaryMinCop: sharedPayload.salaryMinCop } : {}),
          uvtNote: sharedPayload.uvtNote,
          ...(sharedPayload.normsSummary ? { normsSummary: sharedPayload.normsSummary } : {}),
          patrimonioCop: sharedPayload.patrimonioCop,
          ingresosCop: sharedPayload.ingresosCop,
          tarjetaCop: sharedPayload.tarjetaCop,
          comprasCop: sharedPayload.comprasCop,
          consignacionesCop: sharedPayload.consignacionesCop,
          defaultDeclarationTitle: sharedPayload.defaultDeclarationTitle,
          defaultFormCode: sharedPayload.defaultFormCode,
          updatedBy: sharedPayload.updatedBy,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(
      error,
      isNew ? OperationType.CREATE : OperationType.UPDATE,
      path
    );
  }
}

export async function adminDeleteGlobalTaxYear(yearId: string): Promise<void> {
  const path = `taxYears/${yearId}`;
  try {
    await deleteDoc(doc(db, 'taxYears', yearId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ============================================================================
   ENTRENAMIENTO DE IA (BASE DE CONOCIMIENTO TRIBUTARIO)
   ============================================================================ */

export async function listAiKnowledgeEntries(
  includeInactive = false
): Promise<AiKnowledgeEntry[]> {
  const path = 'aiKnowledge';
  try {
    const q = includeInactive
      ? query(collection(db, path), limit(60))
      : query(collection(db, path), where('isActive', '==', true), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      ...(d.data() as Omit<AiKnowledgeEntry, 'id'>),
      id: d.id,
    }));
  } catch (error) {
    console.warn('No se pudo leer aiKnowledge remoto:', error);
    return [];
  }
}

export async function adminSaveAiKnowledgeEntry(
  entry: Omit<AiKnowledgeEntry, 'id' | 'authorUid'> & { id?: string },
  adminUid: string
): Promise<string> {
  const entryId = entry.id || `kb-${Date.now()}`;
  const path = `aiKnowledge/${entryId}`;
  const docRef = doc(db, 'aiKnowledge', entryId);

  const clean: Record<string, unknown> = {
    title: sanitizeBound(entry.title, 140),
    category: entry.category,
    legalReference: sanitizeBound(entry.legalReference, 120),
    summary: sanitizeBound(entry.summary, 2000),
    imageUrl: sanitizeBound(entry.imageUrl || '', 1500),
    videoUrl: sanitizeBound(entry.videoUrl || '', 1500),
    mediaType:
      entry.mediaType === 'image' || entry.mediaType === 'video'
        ? entry.mediaType
        : entry.videoUrl
          ? 'video'
          : entry.imageUrl
            ? 'image'
            : 'none',
    sectionType: entry.sectionType === 'concept' ? 'concept' : 'library',
    isActive: Boolean(entry.isActive),
  };

  try {
    if (!entry.id) {
      await setDoc(docRef, {
        ...clean,
        authorUid: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    }
    return entryId;
  } catch (error) {
    handleFirestoreError(
      error,
      entry.id ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function adminDeleteAiKnowledgeEntry(
  entryId: string
): Promise<void> {
  const path = `aiKnowledge/${entryId}`;
  try {
    await deleteDoc(doc(db, 'aiKnowledge', entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ============================================================================
   CONTROL DE TODOS LOS USUARIOS Y ASESORÍAS (SOLO ADMIN)
   ============================================================================ */

export async function listAllUsersForAdmin(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminUpdateUserSubscription(
  targetUid: string,
  payload: {
    plan: 'free' | 'premium';
    isPremium: boolean;
    subscriptionTier: SubscriptionTier;
    subscriptionExpiresAt: string;
    subscriptionStartedAt?: string;
    trialStartedAt?: string;
  }
): Promise<void> {
  const path = `users/${targetUid}`;
  const nowIso = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      plan: payload.plan,
      isPremium: payload.isPremium,
      subscriptionTier: payload.subscriptionTier,
      subscriptionStartedAt: sanitizeBound(
        payload.subscriptionStartedAt || nowIso,
        40
      ),
      subscriptionExpiresAt: sanitizeBound(payload.subscriptionExpiresAt, 40),
      ...(payload.trialStartedAt
        ? { trialStartedAt: sanitizeBound(payload.trialStartedAt, 40) }
        : payload.subscriptionTier === 'trial_7d' || payload.subscriptionTier === 'trial_15d'
          ? { trialStartedAt: nowIso }
          : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listAllConsultationsForAdmin(): Promise<
  ConsultationRecord[]
> {
  const path = 'consultations';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ConsultationRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminMarkConsultationReviewed(
  consultationId: string
): Promise<void> {
  const path = `consultations/${consultationId}`;
  try {
    await updateDoc(doc(db, 'consultations', consultationId), {
      status: 'reviewed',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/* ============================================================================
   GESTIÓN COMPLETA DE USUARIOS POR EL ADMINISTRADOR
   ============================================================================ */

export async function adminUpdateUserFullProfile(
  targetUid: string,
  payload: {
    displayName: string;
    firstName?: string;
    lastName?: string;
    documentType?: DocumentType;
    documentNumber: string;
    lastNitDigits: string;
    address?: string;
    department?: string;
    city?: string;
    country?: string;
    ciiuCodes?: string[];
    phone: string;
    whatsapp: string;
    plan: 'free' | 'premium';
    isPremium: boolean;
    subscriptionTier: SubscriptionTier;
    subscriptionExpiresAt: string;
    role: 'user' | 'admin' | 'super_admin';
    taxpayerType?: 'persona_natural';
    regime?: 'ordinario';
    ivaPeriodicity?: 'bimestral' | 'cuatrimestral';
    responsibilities?: ('renta' | 'iva' | 'retencion' | 'exogena')[];
    rutIssuedDate?: string;
  }
): Promise<void> {
  const path = `users/${targetUid}`;
  const cleanDigits = payload.lastNitDigits.replace(/[^0-9]/g, '').slice(0, 2);
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      displayName: sanitizeBound(payload.displayName, 120) || 'Contribuyente',
      ...(typeof payload.firstName === 'string'
        ? { firstName: sanitizeBound(payload.firstName, 80) }
        : {}),
      ...(typeof payload.lastName === 'string'
        ? { lastName: sanitizeBound(payload.lastName, 80) }
        : {}),
      ...(payload.documentType ? { documentType: payload.documentType } : {}),
      documentNumber: sanitizeBound(payload.documentNumber, 20),
      lastNitDigits: cleanDigits,
      ...(typeof payload.address === 'string'
        ? { address: sanitizeBound(payload.address, 180) }
        : {}),
      ...(typeof payload.department === 'string'
        ? { department: sanitizeBound(payload.department, 80) }
        : {}),
      ...(typeof payload.city === 'string'
        ? { city: sanitizeBound(payload.city, 80) }
        : {}),
      ...(typeof payload.country === 'string'
        ? { country: sanitizeBound(payload.country, 80) || 'Colombia' }
        : {}),
      ...(Array.isArray(payload.ciiuCodes)
        ? { ciiuCodes: payload.ciiuCodes.map((c) => sanitizeBound(c, 16)).slice(0, 6) }
        : {}),
      phone: sanitizeBound(payload.phone, 30),
      whatsapp: sanitizeBound(payload.whatsapp, 30),
      plan: payload.plan,
      isPremium: payload.isPremium,
      subscriptionTier: payload.subscriptionTier,
      subscriptionExpiresAt: sanitizeBound(payload.subscriptionExpiresAt, 40),
      role: payload.role,
      isAdmin: payload.role === 'admin' || payload.role === 'super_admin',
      taxpayerType: 'persona_natural',
      regime: 'ordinario',
      ...(payload.ivaPeriodicity ? { ivaPeriodicity: payload.ivaPeriodicity } : {}),
      ...(Array.isArray(payload.responsibilities)
        ? { responsibilities: payload.responsibilities.slice(0, 4) }
        : {}),
      ...(typeof payload.rutIssuedDate === 'string'
        ? { rutIssuedDate: sanitizeBound(payload.rutIssuedDate, 40) }
        : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminUpdateUserAccess(
  targetUid: string,
  accessStatus: 'active' | 'suspended',
  accessNote: string
): Promise<void> {
  const path = `users/${targetUid}`;
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      accessStatus,
      accessNote: sanitizeBound(accessNote, 240),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/* ============================================================================
   CARPETAS DE USUARIOS REGISTRADOS (SOLO CREADAS/EDITADAS POR ADMIN)
   ============================================================================ */

export async function listUserFoldersFromFirestore(
  targetUid: string
): Promise<UserTaxFolderRecord[]> {
  const path = `users/${targetUid}/folders`;
  try {
    const snap = await getDocs(query(collection(db, 'users', targetUid, 'folders'), limit(50)));
    return snap.docs
      .map((d) => ({
        ...(d.data() as Omit<UserTaxFolderRecord, 'id'>),
        id: d.id,
      }))
      .sort((a, b) => b.year - a.year);
  } catch (error) {
    console.warn('No se pudieron cargar carpetas remotas del usuario:', error);
    return [];
  }
}

export async function adminSaveUserFolder(
  targetUid: string,
  folder: {
    id?: string;
    year: number;
    title: string;
    statusLabel: string;
    notes: string;
  },
  adminUid: string
): Promise<string> {
  const folderId = folder.id || `folder-${Math.round(folder.year)}-${Date.now()}`;
  const path = `users/${targetUid}/folders/${folderId}`;
  const docRef = doc(db, 'users', targetUid, 'folders', folderId);

  const clean = {
    year: Math.min(2050, Math.max(2020, Math.round(folder.year))),
    title: sanitizeBound(folder.title, 120) || `Carpeta Año Gravable ${folder.year}`,
    statusLabel: sanitizeBound(folder.statusLabel, 80) || 'Habilitada en TRIBUTCALEND',
    notes: sanitizeBound(folder.notes, 500),
  };

  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      await setDoc(docRef, {
        ownerId: targetUid,
        ...clean,
        createdBy: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    }
    return folderId;
  } catch (error) {
    handleFirestoreError(
      error,
      folder.id ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function adminDeleteUserFolder(
  targetUid: string,
  folderId: string
): Promise<void> {
  const path = `users/${targetUid}/folders/${folderId}`;
  try {
    await deleteDoc(doc(db, 'users', targetUid, 'folders', folderId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ============================================================================
   NOTICIAS Y GUÍAS TRIBUTARIAS (ADMIN CRUD + LECTURA DE USUARIOS)
   ============================================================================ */

export async function listPublishedNews(
  includeDrafts = false
): Promise<NewsArticle[]> {
  const path = 'news';
  try {
    const q = includeDrafts
      ? query(collection(db, path), limit(40))
      : query(collection(db, path), where('isPublished', '==', true), limit(40));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      ...(d.data() as Omit<NewsArticle, 'id'>),
      id: d.id,
    }));
  } catch (error) {
    console.warn('No se pudieron cargar noticias remotas:', error);
    return [];
  }
}

export async function adminSaveNewsArticle(
  article: Omit<NewsArticle, 'id' | 'authorUid'> & { id?: string },
  adminUid: string
): Promise<string> {
  const newsId = article.id || `news-${Date.now()}`;
  const path = `news/${newsId}`;
  const docRef = doc(db, 'news', newsId);

  const sanitizedParagraphs = (article.content || [])
    .map((p) => sanitizeBound(p, 2000))
    .filter((p) => p.length > 0)
    .slice(0, 15);

  const fallbackParagraph =
    sanitizedParagraphs.length > 0
      ? sanitizedParagraphs
      : [sanitizeBound(article.summary, 2000) || 'Actualización tributaria oficial TRIBUTCALEND.'];

  const clean: Record<string, unknown> = {
    category: sanitizeBound(article.category, 60) || 'Actualidad DIAN',
    title: sanitizeBound(article.title, 160),
    dateLabel: sanitizeBound(article.dateLabel, 60) || 'Actualidad 2026',
    readTime: sanitizeBound(article.readTime, 40) || '3 min',
    summary: sanitizeBound(article.summary, 400),
    content: fallbackParagraph,
    isPublished: article.isPublished !== false,
    isPremiumOnly: Boolean(article.isPremiumOnly),
  };
  if (typeof article.pocketImpact === 'string' && article.pocketImpact.trim()) {
    clean.pocketImpact = sanitizeBound(article.pocketImpact, 600);
  }
  if (article.mediaType === 'image' || article.mediaType === 'video') {
    clean.mediaType = article.mediaType;
  }
  if (typeof article.coverImageUrl === 'string' && article.coverImageUrl.trim()) {
    clean.coverImageUrl = sanitizeBound(article.coverImageUrl, 1500);
  }
  if (typeof article.videoUrl === 'string' && article.videoUrl.trim()) {
    clean.videoUrl = sanitizeBound(article.videoUrl, 1500);
  }
  if (typeof article.mediaPrompt === 'string' && article.mediaPrompt.trim()) {
    clean.mediaPrompt = sanitizeBound(article.mediaPrompt, 500);
  }

  try {
    if (!article.id) {
      await setDoc(docRef, {
        ...clean,
        authorUid: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    }
    return newsId;
  } catch (error) {
    handleFirestoreError(
      error,
      article.id ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function adminDeleteNewsArticle(newsId: string): Promise<void> {
  const path = `news/${newsId}`;
  try {
    await deleteDoc(doc(db, 'news', newsId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ============================================================================
   CRM INTEGRADO DE CLIENTES (EXCLUSIVO ADMINISTRADOR)
   ============================================================================ */

export async function listCrmClientsForAdmin(): Promise<CrmClientRecord[]> {
  const path = 'crmClients';
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    return snap.docs.map((d) => ({
      ...(d.data() as Omit<CrmClientRecord, 'id'>),
      id: d.id,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminSaveCrmClient(
  client: Omit<CrmClientRecord, 'id' | 'ownerAdminUid'> & { id?: string },
  adminUid: string
): Promise<string> {
  const clientId = client.id || `crm-${Date.now()}`;
  const path = `crmClients/${clientId}`;
  const docRef = doc(db, 'crmClients', clientId);

  const clean = {
    linkedUid: sanitizeBound(client.linkedUid || '', 128),
    fullName: sanitizeBound(client.fullName, 120) || 'Cliente Prospecto',
    email: sanitizeBound(client.email || '', 254),
    whatsapp: sanitizeBound(client.whatsapp || '', 30),
    documentNumber: sanitizeBound(client.documentNumber || '', 20),
    stage: client.stage,
    priority: client.priority,
    serviceType:
      sanitizeBound(client.serviceType, 120) || 'Declaración de Renta',
    estimatedFeeCop: Math.min(
      1_000_000_000,
      Math.max(0, Math.round(Number(client.estimatedFeeCop) || 0))
    ),
    nextFollowUpDate: sanitizeBound(client.nextFollowUpDate || '', 30),
    notes: sanitizeBound(client.notes || '', 1500),
  };

  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      await setDoc(docRef, {
        ...clean,
        ownerAdminUid: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    }
    return clientId;
  } catch (error) {
    handleFirestoreError(
      error,
      client.id ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function adminDeleteCrmClient(clientId: string): Promise<void> {
  const path = `crmClients/${clientId}`;
  try {
    await deleteDoc(doc(db, 'crmClients', clientId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ============================================================================
   CONFIGURACIÓN GLOBAL DE PLATAFORMA (ADMIN ESCRITURA + USUARIOS LECTURA)
   ============================================================================ */

export const DEFAULT_APP_GLOBAL_CONFIG: AppGlobalConfig = {
  firmName: 'TRIBUTCALEND · Gestión Tributaria Inteligente',
  advisorLeadName: 'Aldair Didu Mercado Navarro',
  whatsappNumber: '573004267449',
  supportEmail: 'didu0428@gmail.com',
  officeCity: 'Cartagena de Indias, Colombia',
  websiteUrl: '',
  businessHours: 'Lun - Vie: 8:00 a.m. - 6:00 p.m. · Sáb: 9:00 a.m. - 1:00 p.m.',
  monthlyPriceCop: 5000,
  annualPriceCop: 50000,
  singleAppointmentPriceCop: 75000,
  rentaPrepPriceCop: 220000,
  monthlyWompiUrl: 'https://checkout.wompi.co/l/7owNkD',
  annualWompiUrl: 'https://checkout.wompi.co/l/PlOGIH',
  singleAppointmentWompiUrl: 'https://checkout.wompi.co/l/a2i8N3',
  rentaPrepWompiUrl: '',
  activeTaxYear: 2027,
  freeConsultationIncludedInPremium: false,
  promoVideoUrl: '',
  logoUrl: '',
  heroImageUrl: '',
  heroHeadline: 'Tu Calendario DIAN 2026–2027 y Planeación Tributaria Autónoma',
  heroSubheadline:
    'Evita la sanción mínima DIAN, organiza tus soportes legales y optimiza tu Declaración de Renta para Personas Naturales en Colombia.',
  whyBornTitle: '¿Por qué nació TRIBUTCALEND?',
  whyBornBody:
    'Nació para empoderar a las Personas Naturales en Colombia frente a un sistema tributario complejo, evitando sanciones evitables desde $524.000 COP (2026) y transformando obligaciones dispersas en planeación financiera clara y preventiva.',
  whyBornMediaUrl: '',
  floatingChatbotEnabled: true,
  paymentLinksVisibility: {
    monthly: true,
    annual: true,
    appointment: true,
    rentaPrep: true,
    cardDebitUi: true,
  },
  customPaymentLinks: [],
  appointmentDays: ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'],
  appointmentSlots: ['09:00 AM', '10:30 AM', '02:00 PM', '04:00 PM'],
  senderName: 'TRIBUTCALEND Notificaciones',
  senderEmail: 'didu0428@gmail.com',
  smtpHost: 'smtp.gmail.com',
  smtpPort: 587,
  coupons: [],
  adsUtmConfig: {
    defaultSource: 'google',
    defaultMedium: 'cpc',
    defaultCampaign: 'renta_ag2025',
    googleAdsTagId: '',
    metaPixelId: '',
  },
  aiBillingMode: 'free_tier',
  aiDailyLimit: 1500,
  diduEngineMode: 'native_contadia',
  adminGeminiModel: 'gemini-2.5-flash',
  whatsappDispatchMode: 'direct_wame',
  whatsappApiProvider: 'meta_cloud',
  bannerEnabled: false,
  bannerText: '',
  maintenanceMode: false,
  maintenanceMessage: '',
  allowNewRegistrations: true,
  disabledModules: [],
  founderPhotoUrl: '',
  founderBio:
    'Contador Público con más de 6 años de experiencia en planeación tributaria para Personas Naturales en Colombia. Fundador & CEO de TRIBUTCALEND, comprometido con simplificar el cumplimiento fiscal ante la DIAN mediante tecnología clara, preventiva y cercana.',
  googleAppsScriptUrl:
    'https://script.google.com/macros/s/AKfycbydktPKLOZR_KVLruSBt4gjPgAZ2PGAE8cxHGPQsuP1LBGazy97impqjZNeNaU7Hn6L9A/exec',
  googleAppsScriptDeploymentId:
    'AKfycbydktPKLOZR_KVLruSBt4gjPgAZ2PGAE8cxHGPQsuP1LBGazy97impqjZNeNaU7Hn6L9A',
  googleAppsScriptLibraryUrl:
    'https://script.google.com/macros/library/d/1WbTHUnl6bzrGnibugoLISQpFEyePNNuZDwbbVqFViLFh1EB2pDOhnW_y/1',
  gmailSenderAddress: 'didu0428@gmail.com',
  whatsappScheduleHours: [24, 72, 168, 360, 720],
  whatsappAutomationEnabled: true,
  defaultMeetingUrl: 'https://meet.google.com',
  autoConfirmEmailEnabled: true,
  automationRules: {
    enabled: true,
    triggerDaysBefore: [180, 150, 120, 90, 60, 30, 0],
    triggerOverdueDaysAfter: 1,
    notifyEmail: true,
    notifyWhatsapp: true,
    bimonthlyNewsletterEnabled: true,
    bimonthlyNewsletterDays: [1, 15],
    bimonthlyNewsletterTopic:
      'Resumen tributario quincenal DIAN, UVT vigente y recomendaciones de ahorro fiscal legal',
    appointmentRemindersEnabled: true,
    appointmentReminderHours: [24, 2],
    appointmentPaymentReminderLink: 'https://checkout.wompi.co/l/a2i8N3',
  },
  emailTemplates: {
    welcomeSubject: '¡Bienvenido a TRIBUTCALEND, {{nombre}}!',
    welcomeBody:
      'Hola {{nombre}}, tu cuenta en TRIBUTCALEND ha quedado activa.\nDesde hoy puedes consultar tu calendario tributario personalizado DIAN para tus dígitos {{nit_digitos}}, acceder a nuestras 5 herramientas tributarias inteligentes, organizar tu checklist documental y conversar con DIDU.',
    wompiSubject: 'Pago Exitoso y Bienvenida a TRIBUTCALEND Premium',
    wompiBody:
      '¡Hola {{nombre}}! Hemos confirmado tu acceso en TRIBUTCALEND {{plan}} (Ref: {{referencia}}) por {{valor}}.\nFecha de activación: {{fecha_inicio}} · Vigencia hasta: {{fecha_fin}}. Ya tienes alertas automáticas todo el año, DIDU ilimitado, Mi Calendario multi-año y Checklist completo.',
    alertSubject: 'Recordatorio DIAN ({{ventana}}): {{obligacion}} — {{dias_restantes}}',
    alertBody:
      'Hola {{nombre}}, te recordamos tu próximo vencimiento tributario en Colombia:\nObligación: {{obligacion}} ({{formulario}})\nFecha oficial: {{fecha_vencimiento}} ({{dias_restantes}}) · Dígitos {{nit_digitos}}.',
    overdueSubject: 'Alerta Crítica DIAN: {{obligacion}} vencida ({{fecha_vencimiento}})',
    overdueBody:
      'Hola {{nombre}}, detectamos que tu fecha límite oficial del {{fecha_vencimiento}} (dígitos {{nit_digitos}}) ya venció y la declaración aún no aparece marcada como presentada.\nSanción mínima estimada Art. 639/641 ET: {{valor_sancion}} COP. Ingresa a TRIBUTCALEND para consultar con DIDU cómo reducir la sanción con el Art. 640 ET o agendar cita urgente.',
    appointmentSubject: 'Confirmación de Cita Tributaria TRIBUTCALEND · {{fecha_vencimiento}}',
    appointmentBody:
      'Hola {{nombre}}, confirmamos tu Cita 1-a-1 con Contador Público con más de 6 años de experiencia para el {{fecha_vencimiento}}.\nEnlace de conexión: {{link_reunion}}\nPlan/Estado: {{plan}}. Si necesitas reprogramar, contáctanos por WhatsApp.',
    newsletterSubject: 'Boletín Tributario Quincenal TRIBUTCALEND · Personas Naturales',
    newsletterBody:
      'Hola {{nombre}}, este es tu resumen tributario quincenal de TRIBUTCALEND:\n• Revisa tus próximos vencimientos DIAN (dígitos {{nit_digitos}})\n• Recuerda exigir factura electrónica para aprovechar el 1% de deducción (Art. 336-5 ET)\n• Consulta con DIDU tus estrategias de planeación legal para optimizar tu Declaración de Renta.',
    farewellSubject: 'Tu ciclo en TRIBUTCALEND Premium ha finalizado — Gracias por confiar en nosotros',
    farewellBody:
      'Hola {{nombre}}, confirmamos que tu suscripción Premium se ha cerrado y tu cuenta regresó al Plan Gratuito. Tu historial guardado sigue seguro y puedes reactivar tu plan o agendar una asesoría en TRIBUTCALEND cuando lo necesites.',
  },
  whatsappTemplates: {
    welcome:
      '¡Hola {{nombre}}! Bienvenido a TRIBUTCALEND. Tus alertas automáticas DIAN para los dígitos {{nit_digitos}} y Prueba Gratuita de 7 días Premium ya están activos.',
    reminder:
      'Recordatorio TRIBUTCALEND: Hola {{nombre}}, tu vencimiento DIAN ({{fecha_vencimiento}}) está en {{dias_restantes}} para tus dígitos {{nit_digitos}}. Evita sanciones.',
    overdue:
      'Alerta crítica TRIBUTCALEND: Hola {{nombre}}, tu fecha DIAN del {{fecha_vencimiento}} ya venció. Sanción mínima base {{valor_sancion}}. Ingresa a revisar opciones Art. 640 ET con DIDU IA o agenda cita.',
    appointment:
      'Cita confirmada: Hola {{nombre}}, tu asesoría en TRIBUTCALEND con Contador Público está lista. Enlace: {{link_reunion}}.',
    newsletter:
      'Boletín TRIBUTCALEND: Hola {{nombre}}, revisa novedades DIAN, vencimientos según tus dígitos {{nit_digitos}} y tips legales para optimizar tu Declaración de Renta.',
    farewell:
      'Hola {{nombre}}, confirmamos la cancelación de tu plan Premium en TRIBUTCALEND. Gracias por acompañarnos; tus documentos en bóveda siguen seguros y podrás volver cuando quieras.',
  },
  uvtPrevYear: 2025,
  uvtPrevValue: 49799,
  uvtCurrYear: 2026,
  uvtCurrValue: 52374,
  diduFastEngine: 'gemini',
  diduExpertEngine: 'gemini',
  diduMasterPrompt:
    'Eres DIDU IA, el asistente tributario insignia e independiente de TRIBUTCALEND para Personas Naturales no obligadas a llevar contabilidad en Colombia (Declaración de Renta Persona Natural). Hablas en un tono cercano, cálido, conversacional y claro en español de Colombia.',
  diduPdfGuideName: '',
  diduPdfGuideSummary: '',
  showPublicUserCounter: false,
  publicUserCounterBase: 0,
  customChatbotEnabled: false,
  customChatbotHtml: '',
  customChatbotTitle: 'Asistente TRIBUTCALEND',
  wompiPublicKey: '',
  wompiAutoDebitEnabled: true,
  autoSyncFiscalYear: true,
  adminEmployees: [],
  trainingDocuments: [],
  siteBuilder: {
    layoutOrder: ['hero', 'topes', 'experiencia', 'planes', 'proposito', 'noticias'],
    hiddenSections: [],
    brandTitle: 'TRIBUTCALEND',
    heroSubtitle: 'Calendario Tributario Inteligente con Alertas Automáticas Todo el Año',
    heroDescription:
      'Desde el día en que te registras, el calendario automatizado de TRIBUTCALEND acompaña a usuarios Premium y de Prueba durante todo el año con recordatorios preventivos por WhatsApp y Correo Electrónico para que nunca pagues sanciones DIAN.',
    calendarPromiseText:
      'Alertas automáticas desde 180 días antes hasta el día límite exclusivamente para usuarios Premium y de Prueba.',
    whyBornTitle: '¿Por qué nació TRIBUTCALEND?',
    whyBornBody:
      'Nació como plataforma independiente para empoderar a las Personas Naturales en Colombia frente a un sistema tributario complejo, evitando sanciones evitables desde 10 UVT y transformando obligaciones dispersas en planeación financiera clara y preventiva.',
    plansTitle: 'Planes transparentes para Personas Naturales',
    plansSubtitle:
      'Activa tu calendario tributario con alertas automáticas durante todo el año y herramientas de planeación fiscal.',
  },
  notificationMatrix: [
    {
      id: 'evt-welcome',
      eventKey: 'welcome',
      label: 'Bienvenida automática al completar perfil (Prueba 7 Días)',
      dispatchMode: 'automatic',
      channels: ['email', 'whatsapp'],
      segments: ['trial_7d', 'all'],
      enabled: true,
    },
    {
      id: 'evt-deadline',
      eventKey: 'deadline_180_0',
      label: 'Alertas preventivas DIAN (180 a 0 días antes)',
      dispatchMode: 'automatic',
      channels: ['email', 'whatsapp'],
      segments: ['trial_7d', 'premium'],
      enabled: true,
    },
    {
      id: 'evt-overdue',
      eventKey: 'overdue',
      label: 'Alerta de extemporaneidad / vencimiento cumplido',
      dispatchMode: 'automatic',
      channels: ['email', 'whatsapp'],
      segments: ['trial_7d', 'premium'],
      enabled: true,
    },
    {
      id: 'evt-payment',
      eventKey: 'payment_success',
      label: 'Confirmación de pago y activación de membresía',
      dispatchMode: 'automatic',
      channels: ['email', 'whatsapp'],
      segments: ['premium'],
      enabled: true,
    },
    {
      id: 'evt-farewell',
      eventKey: 'farewell',
      label: 'Despedida automática por cancelación o no renovación',
      dispatchMode: 'automatic',
      channels: ['email', 'whatsapp'],
      segments: ['free'],
      enabled: true,
    },
    {
      id: 'evt-newsletter',
      eventKey: 'newsletter',
      label: 'Boletines y campañas segmentadas',
      dispatchMode: 'manual',
      channels: ['email', 'whatsapp'],
      segments: ['free', 'trial_7d', 'premium'],
      enabled: true,
    },
  ],
  customNotificationTemplates: [
    {
      id: 'tpl-default-welcome',
      name: 'Bienvenida Oficial Prueba 7 Días',
      eventKey: 'welcome',
      emailSubject: '¡Bienvenido a TRIBUTCALEND, {{nombre}}! Tu Prueba Premium de 7 Días está activa',
      emailBody: 'Hola {{nombre}}, gracias por completar tu perfil tributario.\nHemos activado tu Prueba Gratuita de 7 Días con acceso total a tu Calendario DIAN (dígitos {{nit_digitos}}), las 5 Herramientas Inteligentes, Checklist PDF y DIDU IA.',
      whatsappBody: '¡Hola {{nombre}}! Bienvenido a TRIBUTCALEND. Ya está activa tu Prueba Gratuita de 7 días Premium para tus dígitos {{nit_digitos}}.',
      isDefault: true,
    },
    {
      id: 'tpl-default-farewell',
      name: 'Despedida Cortés por Cancelación',
      eventKey: 'farewell',
      emailSubject: 'Confirmación de cierre de plan en TRIBUTCALEND',
      emailBody: 'Hola {{nombre}}, confirmamos que tu suscripción Premium se cerró correctamente y tu cuenta pasó al Plan Gratuito. Cuando desees volver, tu información tributaria te esperará intacta.',
      whatsappBody: 'Hola {{nombre}}, confirmamos la cancelación de tu plan Premium en TRIBUTCALEND. ¡Gracias por tu confianza!',
      isDefault: true,
    },
  ],
};

export async function getAppGlobalConfig(): Promise<AppGlobalConfig> {
  try {
    const resolveOfficialWhatsapp = (raw?: string): string => {
      const digits = (raw || '').replace(/[^0-9]/g, '');
      if (!digits || digits === '573000000000' || digits === '3000000000') {
        return DEFAULT_APP_GLOBAL_CONFIG.whatsappNumber;
      }
      return digits.length === 10 && digits.startsWith('3') ? `57${digits}` : digits;
    };

    const primarySnap = await getDoc(doc(db, 'config', 'global'));
    if (primarySnap.exists()) {
      const data = primarySnap.data() as Partial<AppGlobalConfig>;
      return {
        ...DEFAULT_APP_GLOBAL_CONFIG,
        ...data,
        whatsappNumber: resolveOfficialWhatsapp(data.whatsappNumber),
        googleAppsScriptUrl:
          data.googleAppsScriptUrl || DEFAULT_APP_GLOBAL_CONFIG.googleAppsScriptUrl,
        googleAppsScriptDeploymentId:
          data.googleAppsScriptDeploymentId ||
          DEFAULT_APP_GLOBAL_CONFIG.googleAppsScriptDeploymentId,
        googleAppsScriptLibraryUrl:
          data.googleAppsScriptLibraryUrl ||
          DEFAULT_APP_GLOBAL_CONFIG.googleAppsScriptLibraryUrl,
        emailTemplates: {
          ...DEFAULT_APP_GLOBAL_CONFIG.emailTemplates!,
          ...(data.emailTemplates || {}),
        },
        whatsappTemplates: {
          ...DEFAULT_APP_GLOBAL_CONFIG.whatsappTemplates!,
          ...(data.whatsappTemplates || {}),
        },
        automationRules: {
          ...DEFAULT_APP_GLOBAL_CONFIG.automationRules!,
          ...(data.automationRules || {}),
        },
        adsUtmConfig: {
          ...DEFAULT_APP_GLOBAL_CONFIG.adsUtmConfig!,
          ...(data.adsUtmConfig || {}),
        },
        siteBuilder: {
          ...DEFAULT_APP_GLOBAL_CONFIG.siteBuilder!,
          ...(data.siteBuilder || {}),
        },
        adminEmployees: Array.isArray(data.adminEmployees) ? data.adminEmployees : [],
        trainingDocuments: Array.isArray(data.trainingDocuments) ? data.trainingDocuments : [],
      };
    }

    const legacySnap = await getDoc(doc(db, 'appConfig', 'general'));
    if (legacySnap.exists()) {
      const data = legacySnap.data() as Partial<AppGlobalConfig>;
      return {
        ...DEFAULT_APP_GLOBAL_CONFIG,
        ...data,
        whatsappNumber: resolveOfficialWhatsapp(data.whatsappNumber),
        googleAppsScriptUrl:
          data.googleAppsScriptUrl || DEFAULT_APP_GLOBAL_CONFIG.googleAppsScriptUrl,
        googleAppsScriptDeploymentId:
          data.googleAppsScriptDeploymentId ||
          DEFAULT_APP_GLOBAL_CONFIG.googleAppsScriptDeploymentId,
        googleAppsScriptLibraryUrl:
          data.googleAppsScriptLibraryUrl ||
          DEFAULT_APP_GLOBAL_CONFIG.googleAppsScriptLibraryUrl,
        emailTemplates: {
          ...DEFAULT_APP_GLOBAL_CONFIG.emailTemplates!,
          ...(data.emailTemplates || {}),
        },
        whatsappTemplates: {
          ...DEFAULT_APP_GLOBAL_CONFIG.whatsappTemplates!,
          ...(data.whatsappTemplates || {}),
        },
        automationRules: {
          ...DEFAULT_APP_GLOBAL_CONFIG.automationRules!,
          ...(data.automationRules || {}),
        },
        adsUtmConfig: {
          ...DEFAULT_APP_GLOBAL_CONFIG.adsUtmConfig!,
          ...(data.adsUtmConfig || {}),
        },
        siteBuilder: {
          ...DEFAULT_APP_GLOBAL_CONFIG.siteBuilder!,
          ...(data.siteBuilder || {}),
        },
        adminEmployees: Array.isArray(data.adminEmployees) ? data.adminEmployees : [],
        trainingDocuments: Array.isArray(data.trainingDocuments) ? data.trainingDocuments : [],
      };
    }
    return DEFAULT_APP_GLOBAL_CONFIG;
  } catch (error) {
    console.warn('Usando configuración global por defecto:', error);
    return DEFAULT_APP_GLOBAL_CONFIG;
  }
}

export async function adminSaveAppGlobalConfig(
  cfg: Omit<AppGlobalConfig, 'updatedBy'>,
  adminUid: string
): Promise<void> {
  const path = 'config/global';
  const primaryRef = doc(db, 'config', 'global');

  const cleanDisabledModules = Array.isArray(cfg.disabledModules)
    ? cfg.disabledModules
        .map((m) => sanitizeBound(String(m), 40))
        .filter((m) => m.length > 0 && m !== 'inicio' && m !== 'configuracion' && m !== 'admin')
        .slice(0, 10)
    : [];

  const sanitizeWompiUrl = (raw: string | undefined, fallback: string): string => {
    const trimmed = sanitizeBound(raw || '', 300);
    return /^https:\/\/checkout\.wompi\.co\//i.test(trimmed) ? trimmed : fallback;
  };

  const defaultsTpl = DEFAULT_APP_GLOBAL_CONFIG.emailTemplates!;
  const cleanTemplates = {
    welcomeSubject: sanitizeBound(cfg.emailTemplates?.welcomeSubject || defaultsTpl.welcomeSubject, 200),
    welcomeBody: sanitizeBound(cfg.emailTemplates?.welcomeBody || defaultsTpl.welcomeBody, 4000),
    wompiSubject: sanitizeBound(cfg.emailTemplates?.wompiSubject || defaultsTpl.wompiSubject, 200),
    wompiBody: sanitizeBound(cfg.emailTemplates?.wompiBody || defaultsTpl.wompiBody, 4000),
    alertSubject: sanitizeBound(cfg.emailTemplates?.alertSubject || defaultsTpl.alertSubject, 200),
    alertBody: sanitizeBound(cfg.emailTemplates?.alertBody || defaultsTpl.alertBody, 4000),
    overdueSubject: sanitizeBound(cfg.emailTemplates?.overdueSubject || defaultsTpl.overdueSubject || '', 200),
    overdueBody: sanitizeBound(cfg.emailTemplates?.overdueBody || defaultsTpl.overdueBody || '', 4000),
    appointmentSubject: sanitizeBound(cfg.emailTemplates?.appointmentSubject || defaultsTpl.appointmentSubject || '', 200),
    appointmentBody: sanitizeBound(cfg.emailTemplates?.appointmentBody || defaultsTpl.appointmentBody || '', 4000),
    newsletterSubject: sanitizeBound(cfg.emailTemplates?.newsletterSubject || defaultsTpl.newsletterSubject || '', 200),
    newsletterBody: sanitizeBound(cfg.emailTemplates?.newsletterBody || defaultsTpl.newsletterBody || '', 4000),
    farewellSubject: sanitizeBound(cfg.emailTemplates?.farewellSubject || defaultsTpl.farewellSubject || '', 200),
    farewellBody: sanitizeBound(cfg.emailTemplates?.farewellBody || defaultsTpl.farewellBody || '', 4000),
  };

  const defaultsWa = DEFAULT_APP_GLOBAL_CONFIG.whatsappTemplates!;
  const cleanWhatsappTemplates = {
    welcome: sanitizeBound(cfg.whatsappTemplates?.welcome || defaultsWa.welcome, 1500),
    reminder: sanitizeBound(cfg.whatsappTemplates?.reminder || defaultsWa.reminder, 1500),
    overdue: sanitizeBound(cfg.whatsappTemplates?.overdue || defaultsWa.overdue, 1500),
    appointment: sanitizeBound(cfg.whatsappTemplates?.appointment || defaultsWa.appointment, 1500),
    newsletter: sanitizeBound(cfg.whatsappTemplates?.newsletter || defaultsWa.newsletter, 1500),
    farewell: sanitizeBound(cfg.whatsappTemplates?.farewell || defaultsWa.farewell || '', 1500),
  };

  const cleanAutomationRules = {
    enabled: cfg.automationRules?.enabled !== false,
    triggerDaysBefore: Array.isArray(cfg.automationRules?.triggerDaysBefore)
      ? cfg.automationRules!.triggerDaysBefore
          .map((d) => {
            const n = Number(d);
            return Number.isNaN(n) ? 15 : Math.max(0, Math.min(365, Math.round(n)));
          })
          .slice(0, 10)
      : [180, 90, 30, 15, 7, 3, 0],
    triggerOverdueDaysAfter: Math.max(
      0,
      Math.min(60, Math.round(Number(cfg.automationRules?.triggerOverdueDaysAfter ?? 1)))
    ),
    notifyEmail: cfg.automationRules?.notifyEmail !== false,
    notifyWhatsapp: cfg.automationRules?.notifyWhatsapp !== false,
    bimonthlyNewsletterEnabled: cfg.automationRules?.bimonthlyNewsletterEnabled !== false,
    bimonthlyNewsletterDays: Array.isArray(cfg.automationRules?.bimonthlyNewsletterDays)
      ? cfg.automationRules!.bimonthlyNewsletterDays
          .map((d) => Math.max(1, Math.min(28, Math.round(Number(d) || 1))))
          .slice(0, 4)
      : [1, 15],
    bimonthlyNewsletterTopic: sanitizeBound(
      cfg.automationRules?.bimonthlyNewsletterTopic ||
        DEFAULT_APP_GLOBAL_CONFIG.automationRules!.bimonthlyNewsletterTopic ||
        '',
      300
    ),
    appointmentRemindersEnabled: cfg.automationRules?.appointmentRemindersEnabled !== false,
    appointmentReminderHours: Array.isArray(cfg.automationRules?.appointmentReminderHours)
      ? cfg.automationRules!.appointmentReminderHours
          .map((h) => Math.max(1, Math.min(168, Math.round(Number(h) || 24))))
          .slice(0, 6)
      : [24, 2],
    appointmentPaymentReminderLink: sanitizeBound(
      cfg.automationRules?.appointmentPaymentReminderLink ||
        'https://checkout.wompi.co/l/a2i8N3',
      300
    ),
    lastRunAt: sanitizeBound(cfg.automationRules?.lastRunAt || '', 40),
  };

  const cleanCoupons = Array.isArray(cfg.coupons)
    ? cfg.coupons.slice(0, 30).map((c, i) => ({
        id: sanitizeBound(c.id || `cpn-${i}`, 40),
        code: sanitizeBound(c.code, 30).toUpperCase(),
        discountPercent: Math.min(100, Math.max(1, Math.round(Number(c.discountPercent) || 10))),
        description: sanitizeBound(c.description || '', 120),
        appliesTo: (['all', 'monthly', 'annual', 'appointment', 'renta_prep'].includes(c.appliesTo)
          ? c.appliesTo
          : 'all') as 'all' | 'monthly' | 'annual' | 'appointment' | 'renta_prep',
        isActive: Boolean(c.isActive),
        expiresAt: sanitizeBound(c.expiresAt || '', 30),
      }))
    : [];

  const cleanAdsUtm = {
    defaultSource: sanitizeBound(cfg.adsUtmConfig?.defaultSource || 'google', 60),
    defaultMedium: sanitizeBound(cfg.adsUtmConfig?.defaultMedium || 'cpc', 60),
    defaultCampaign: sanitizeBound(cfg.adsUtmConfig?.defaultCampaign || 'renta_ag2025', 80),
    googleAdsTagId: sanitizeBound(cfg.adsUtmConfig?.googleAdsTagId || '', 60),
    metaPixelId: sanitizeBound(cfg.adsUtmConfig?.metaPixelId || '', 60),
  };

  const clean = {
    firmName:
      sanitizeBound(cfg.firmName, 100) || DEFAULT_APP_GLOBAL_CONFIG.firmName,
    advisorLeadName:
      sanitizeBound(cfg.advisorLeadName, 120) ||
      DEFAULT_APP_GLOBAL_CONFIG.advisorLeadName,
    whatsappNumber: (() => {
      const d = (cfg.whatsappNumber || '').replace(/[^0-9]/g, '').slice(0, 20);
      if (!d || d === '573000000000' || d === '3000000000') {
        return DEFAULT_APP_GLOBAL_CONFIG.whatsappNumber;
      }
      return d.length === 10 && d.startsWith('3') ? `57${d}` : d;
    })(),
    supportEmail:
      sanitizeBound(cfg.supportEmail, 254) ||
      DEFAULT_APP_GLOBAL_CONFIG.supportEmail,
    officeCity:
      sanitizeBound(cfg.officeCity, 100) ||
      DEFAULT_APP_GLOBAL_CONFIG.officeCity,
    websiteUrl: sanitizeBound(cfg.websiteUrl, 200),
    businessHours:
      sanitizeBound(cfg.businessHours, 140) ||
      DEFAULT_APP_GLOBAL_CONFIG.businessHours,
    monthlyPriceCop: Math.max(0, Math.round(Number(cfg.monthlyPriceCop) || 0)),
    annualPriceCop: Math.max(0, Math.round(Number(cfg.annualPriceCop) || 0)),
    singleAppointmentPriceCop: Math.max(0, Math.round(Number(cfg.singleAppointmentPriceCop ?? 75000) || 75000)),
    rentaPrepPriceCop: Math.max(0, Math.round(Number(cfg.rentaPrepPriceCop ?? 220000) || 220000)),
    monthlyWompiUrl: sanitizeWompiUrl(cfg.monthlyWompiUrl, DEFAULT_APP_GLOBAL_CONFIG.monthlyWompiUrl!),
    annualWompiUrl: sanitizeWompiUrl(cfg.annualWompiUrl, DEFAULT_APP_GLOBAL_CONFIG.annualWompiUrl!),
    singleAppointmentWompiUrl: sanitizeWompiUrl(cfg.singleAppointmentWompiUrl, DEFAULT_APP_GLOBAL_CONFIG.singleAppointmentWompiUrl!),
    rentaPrepWompiUrl: sanitizeWompiUrl(cfg.rentaPrepWompiUrl, ''),
    activeTaxYear: Math.min(2050, Math.max(2024, Math.round(Number(cfg.activeTaxYear ?? 2027) || 2027))),
    freeConsultationIncludedInPremium: false,
    promoVideoUrl: sanitizeBound(cfg.promoVideoUrl || '', 400),
    logoUrl: sanitizeBound(cfg.logoUrl || '', 1500),
    heroImageUrl: sanitizeBound(cfg.heroImageUrl || '', 1500),
    heroHeadline: sanitizeBound(cfg.heroHeadline || '', 200),
    heroSubheadline: sanitizeBound(cfg.heroSubheadline || '', 500),
    whyBornTitle: sanitizeBound(cfg.whyBornTitle || '¿Por qué nació TRIBUTCALEND?', 160),
    whyBornBody: sanitizeBound(cfg.whyBornBody || DEFAULT_APP_GLOBAL_CONFIG.whyBornBody || '', 2000),
    whyBornMediaUrl: sanitizeBound(cfg.whyBornMediaUrl || '', 1500),
    floatingChatbotEnabled: cfg.floatingChatbotEnabled !== false,
    paymentLinksVisibility: {
      monthly: cfg.paymentLinksVisibility?.monthly !== false,
      annual: cfg.paymentLinksVisibility?.annual !== false,
      appointment: cfg.paymentLinksVisibility?.appointment !== false,
      rentaPrep: cfg.paymentLinksVisibility?.rentaPrep !== false,
      cardDebitUi: cfg.paymentLinksVisibility?.cardDebitUi !== false,
    },
    customPaymentLinks: Array.isArray(cfg.customPaymentLinks)
      ? cfg.customPaymentLinks.slice(0, 12).map((link, idx) => ({
          id: sanitizeBound(link.id || `paylink-${idx}`, 40),
          title: sanitizeBound(link.title || 'Enlace de pago', 100),
          amountCop: Math.max(0, Math.round(Number(link.amountCop) || 0)),
          url: sanitizeBound(link.url || '', 500),
          visible: link.visible !== false,
          description: sanitizeBound(link.description || '', 200),
        }))
      : [],
    appointmentDays: (cfg.appointmentDays || DEFAULT_APP_GLOBAL_CONFIG.appointmentDays!)
      .map((d) => sanitizeBound(d, 20))
      .filter(Boolean)
      .slice(0, 7),
    appointmentSlots: (cfg.appointmentSlots || DEFAULT_APP_GLOBAL_CONFIG.appointmentSlots!)
      .map((s) => sanitizeBound(s, 30))
      .filter(Boolean)
      .slice(0, 24),
    senderName: sanitizeBound(cfg.senderName || DEFAULT_APP_GLOBAL_CONFIG.senderName!, 100),
    senderEmail: sanitizeBound(cfg.senderEmail || cfg.supportEmail || DEFAULT_APP_GLOBAL_CONFIG.senderEmail!, 254),
    smtpHost: sanitizeBound(cfg.smtpHost || '', 140),
    smtpPort: Math.min(65535, Math.max(1, Math.round(Number(cfg.smtpPort) || 587))),
    coupons: cleanCoupons,
    adsUtmConfig: cleanAdsUtm,
    aiBillingMode: cfg.aiBillingMode === 'pay_per_use' ? 'pay_per_use' : 'free_tier',
    aiDailyLimit: Math.min(100000, Math.max(10, Math.round(Number(cfg.aiDailyLimit) || 1500))),
    diduEngineMode:
      cfg.diduEngineMode === 'external_api_with_fallback'
        ? 'external_api_with_fallback'
        : 'native_contadia',
    adminGeminiModel: (
      ['gemini-2.5-pro', 'gemini-2.5-flash', 'gemini-4-hydrogen', 'gemini-3.1-flash-lite'].includes(
        cfg.adminGeminiModel || ''
      )
        ? cfg.adminGeminiModel
        : 'gemini-2.5-flash'
    ) as AdminGeminiModelId,
    whatsappDispatchMode: (cfg.whatsappDispatchMode === 'api_auto'
      ? 'api_auto'
      : 'direct_wame') as WhatsappDispatchMode,
    whatsappApiProvider: (
      ['meta_cloud', 'twilio', 'callmebot'].includes(cfg.whatsappApiProvider || '')
        ? cfg.whatsappApiProvider
        : 'meta_cloud'
    ) as WhatsappApiProvider,
    bannerEnabled: Boolean(cfg.bannerEnabled),
    bannerText: sanitizeBound(cfg.bannerText || '', 240),
    maintenanceMode: Boolean(cfg.maintenanceMode),
    maintenanceMessage: sanitizeBound(cfg.maintenanceMessage || '', 300),
    allowNewRegistrations: cfg.allowNewRegistrations !== false,
    disabledModules: cleanDisabledModules,
    emailTemplates: cleanTemplates,
    whatsappTemplates: cleanWhatsappTemplates,
    automationRules: cleanAutomationRules,
    founderPhotoUrl: sanitizeBound(cfg.founderPhotoUrl || '', 1500),
    founderBio: sanitizeBound(
      cfg.founderBio || DEFAULT_APP_GLOBAL_CONFIG.founderBio || '',
      1500
    ),
    googleAppsScriptUrl: sanitizeBound(
      cfg.googleAppsScriptUrl || DEFAULT_APP_GLOBAL_CONFIG.googleAppsScriptUrl || '',
      500
    ),
    googleAppsScriptDeploymentId: sanitizeBound(
      cfg.googleAppsScriptDeploymentId ||
        DEFAULT_APP_GLOBAL_CONFIG.googleAppsScriptDeploymentId ||
        '',
      200
    ),
    googleAppsScriptLibraryUrl: sanitizeBound(
      cfg.googleAppsScriptLibraryUrl ||
        DEFAULT_APP_GLOBAL_CONFIG.googleAppsScriptLibraryUrl ||
        '',
      500
    ),
    gmailSenderAddress: sanitizeBound(cfg.gmailSenderAddress || cfg.senderEmail || '', 254),
    whatsappScheduleHours: Array.isArray(cfg.whatsappScheduleHours)
      ? cfg.whatsappScheduleHours
          .map((h) => Math.max(1, Math.min(2160, Math.round(Number(h) || 24))))
          .slice(0, 12)
      : [24, 72, 168, 360, 720],
    whatsappAutomationEnabled: cfg.whatsappAutomationEnabled !== false,
    defaultMeetingUrl: sanitizeBound(cfg.defaultMeetingUrl || '', 500),
    autoConfirmEmailEnabled: cfg.autoConfirmEmailEnabled !== false,
    guideDownloadUrl: sanitizeBound(cfg.guideDownloadUrl || '', 1500),
    uvtPrevYear: Math.min(2050, Math.max(2020, Math.round(Number(cfg.uvtPrevYear ?? 2025) || 2025))),
    uvtPrevValue: Math.max(1000, Math.round(Number(cfg.uvtPrevValue ?? 49799) || 49799)),
    uvtCurrYear: Math.min(2050, Math.max(2020, Math.round(Number(cfg.uvtCurrYear ?? 2026) || 2026))),
    uvtCurrValue: Math.max(1000, Math.round(Number(cfg.uvtCurrValue ?? 52374) || 52374)),
    diduFastEngine: cfg.diduFastEngine === 'grok' ? 'grok' : 'gemini',
    diduExpertEngine: cfg.diduExpertEngine === 'grok' ? 'grok' : 'gemini',
    diduMasterPrompt: sanitizeBound(cfg.diduMasterPrompt || DEFAULT_APP_GLOBAL_CONFIG.diduMasterPrompt || '', 4000),
    diduPdfGuideName: sanitizeBound(cfg.diduPdfGuideName || '', 160),
    diduPdfGuideSummary: sanitizeBound(cfg.diduPdfGuideSummary || '', 600),
    notificationMatrix: Array.isArray(cfg.notificationMatrix)
      ? (cfg.notificationMatrix as NotificationEventRule[]).slice(0, 12).map((r) => ({
          id: sanitizeBound(r.id, 40),
          eventKey: r.eventKey,
          label: sanitizeBound(r.label, 140),
          dispatchMode: r.dispatchMode === 'manual' ? 'manual' : 'automatic',
          channels: (Array.isArray(r.channels) ? r.channels : ['email']).slice(0, 2),
          segments: (Array.isArray(r.segments) ? r.segments : ['all']).slice(0, 4),
          enabled: r.enabled !== false,
        }))
      : DEFAULT_APP_GLOBAL_CONFIG.notificationMatrix,
    customNotificationTemplates: Array.isArray(cfg.customNotificationTemplates)
      ? (cfg.customNotificationTemplates as CustomNotificationTemplate[]).slice(0, 40).map((t, idx) => ({
          id: sanitizeBound(t.id || `tpl-${idx}`, 50),
          name: sanitizeBound(t.name || 'Plantilla', 120),
          eventKey: sanitizeBound(t.eventKey || 'welcome', 40),
          emailSubject: sanitizeBound(t.emailSubject || '', 200),
          emailBody: sanitizeBound(t.emailBody || '', 4000),
          whatsappBody: sanitizeBound(t.whatsappBody || '', 1500),
          isDefault: Boolean(t.isDefault),
          updatedAtIso: sanitizeBound(t.updatedAtIso || new Date().toISOString(), 40),
        }))
      : DEFAULT_APP_GLOBAL_CONFIG.customNotificationTemplates,
    showPublicUserCounter: Boolean(cfg.showPublicUserCounter),
    publicUserCounterBase: Math.max(0, Math.min(1000000, Math.round(Number(cfg.publicUserCounterBase) || 0))),
    customChatbotEnabled: Boolean(cfg.customChatbotEnabled),
    customChatbotHtml: String(cfg.customChatbotHtml || '').slice(0, 35000),
    customChatbotTitle: sanitizeBound(cfg.customChatbotTitle || 'Asistente TRIBUTCALEND', 80),
    wompiPublicKey: sanitizeBound(cfg.wompiPublicKey || '', 180),
    wompiAutoDebitEnabled: Boolean(cfg.wompiAutoDebitEnabled),
    wompiEnvironment: cfg.wompiEnvironment === 'sandbox' ? 'sandbox' : 'production',
    companyAddress: sanitizeBound(cfg.companyAddress || '', 220),
    companyCountry: sanitizeBound(cfg.companyCountry || 'Colombia', 80),
    companyPhones: sanitizeBound(cfg.companyPhones || '', 120),
    legalFooterText: sanitizeBound(cfg.legalFooterText || '', 300),
    socialLinks: {
      instagram: sanitizeBound(cfg.socialLinks?.instagram || '', 300),
      facebook: sanitizeBound(cfg.socialLinks?.facebook || '', 300),
      linkedin: sanitizeBound(cfg.socialLinks?.linkedin || '', 300),
      youtube: sanitizeBound(cfg.socialLinks?.youtube || '', 300),
      tiktok: sanitizeBound(cfg.socialLinks?.tiktok || '', 300),
    },
    socialAuthConfig: {
      googleEnabled: cfg.socialAuthConfig?.googleEnabled !== false,
      appleEnabled: Boolean(cfg.socialAuthConfig?.appleEnabled),
      appleClientId: sanitizeBound(cfg.socialAuthConfig?.appleClientId || '', 180),
      appleTeamId: sanitizeBound(cfg.socialAuthConfig?.appleTeamId || '', 80),
      microsoftEnabled: Boolean(cfg.socialAuthConfig?.microsoftEnabled),
      microsoftClientId: sanitizeBound(cfg.socialAuthConfig?.microsoftClientId || '', 180),
      microsoftTenantId: sanitizeBound(cfg.socialAuthConfig?.microsoftTenantId || 'common', 120),
      facebookEnabled: Boolean(cfg.socialAuthConfig?.facebookEnabled),
      facebookAppId: sanitizeBound(cfg.socialAuthConfig?.facebookAppId || '', 120),
      facebookRedirectUri: sanitizeBound(cfg.socialAuthConfig?.facebookRedirectUri || '', 300),
      redirectUri: sanitizeBound(cfg.socialAuthConfig?.redirectUri || '', 300),
    },
    cmsTexts:
      cfg.cmsTexts && typeof cfg.cmsTexts === 'object'
        ? Object.fromEntries(
            Object.entries(cfg.cmsTexts)
              .slice(0, 60)
              .map(([k, v]) => [sanitizeBound(k, 60), sanitizeBound(String(v || ''), 500)])
          )
        : {},
    uvtHistory: Array.isArray(cfg.uvtHistory)
      ? cfg.uvtHistory.slice(0, 10).map((u) => ({
          year: Math.min(2050, Math.max(2020, Math.round(Number(u.year) || 2026))),
          uvtValue: Math.max(1000, Math.round(Number(u.uvtValue) || 52374)),
          minSanctionCop: Math.max(
            0,
            Math.round(Number(u.minSanctionCop) || Math.round((Number(u.uvtValue) || 52374) * 10))
          ),
          label: sanitizeBound(u.label || '', 120),
        }))
      : [],
    autoSyncFiscalYear: cfg.autoSyncFiscalYear !== false,
    adminEmployees: Array.isArray(cfg.adminEmployees)
      ? (cfg.adminEmployees as AdminEmployeeRecord[]).slice(0, 50).map((emp, idx) => ({
          id: sanitizeBound(emp.id || `emp-${idx}`, 50),
          fullName: sanitizeBound(emp.fullName || 'Colaborador', 120),
          email: sanitizeBound(emp.email || '', 254),
          roleTitle: (
            ['Revisor Tributario', 'Gestor de Clientes', 'Soporte', 'Editor Normativo'].includes(
              emp.roleTitle
            )
              ? emp.roleTitle
              : 'Soporte'
          ) as AdminEmployeeRoleTitle,
          permissions: Array.isArray(emp.permissions)
            ? emp.permissions.map((p) => sanitizeBound(String(p), 40)).slice(0, 12)
            : [],
          active: emp.active !== false,
          notes: sanitizeBound(emp.notes || '', 300),
          createdAtIso: sanitizeBound(emp.createdAtIso || new Date().toISOString(), 40),
        }))
      : [],
    trainingDocuments: Array.isArray(cfg.trainingDocuments)
      ? (cfg.trainingDocuments as TrainingDocumentRecord[]).slice(0, 40).map((docItem, idx) => ({
          id: sanitizeBound(docItem.id || `tdoc-${idx}`, 50),
          title: sanitizeBound(docItem.title || 'Documento normativo', 160),
          year: Math.min(2050, Math.max(2020, Math.round(Number(docItem.year) || new Date().getFullYear()))),
          category: (
            ['decreto', 'resolucion', 'concepto_dian', 'guia_anual', 'estrategia'].includes(
              docItem.category
            )
              ? docItem.category
              : 'guia_anual'
          ) as TrainingDocumentRecord['category'],
          fileName: sanitizeBound(docItem.fileName || '', 160),
          contentSummary: sanitizeBound(docItem.contentSummary || '', 2500),
          keyRules: sanitizeBound(docItem.keyRules || '', 4000),
          uploadedAtIso: sanitizeBound(docItem.uploadedAtIso || new Date().toISOString(), 40),
          active: docItem.active !== false,
        }))
      : [],
    siteBuilder: (() => {
      const defSb = DEFAULT_APP_GLOBAL_CONFIG.siteBuilder!;
      const validSections: SiteBuilderSectionId[] = [
        'hero',
        'topes',
        'experiencia',
        'planes',
        'proposito',
        'noticias',
      ];
      const rawOrder = Array.isArray(cfg.siteBuilder?.layoutOrder)
        ? cfg.siteBuilder!.layoutOrder.filter((s): s is SiteBuilderSectionId =>
            validSections.includes(s)
          )
        : defSb.layoutOrder;
      const orderWithAll = Array.from(new Set([...rawOrder, ...validSections]));
      const hidden = Array.isArray(cfg.siteBuilder?.hiddenSections)
        ? cfg.siteBuilder!.hiddenSections.filter((s): s is SiteBuilderSectionId =>
            validSections.includes(s)
          )
        : [];
      return {
        layoutOrder: orderWithAll,
        hiddenSections: hidden,
        brandTitle: sanitizeBound(cfg.siteBuilder?.brandTitle || defSb.brandTitle, 80),
        heroSubtitle: sanitizeBound(cfg.siteBuilder?.heroSubtitle || defSb.heroSubtitle, 220),
        heroDescription: sanitizeBound(cfg.siteBuilder?.heroDescription || defSb.heroDescription, 600),
        calendarPromiseText: sanitizeBound(
          cfg.siteBuilder?.calendarPromiseText || defSb.calendarPromiseText,
          300
        ),
        whyBornTitle: sanitizeBound(cfg.siteBuilder?.whyBornTitle || defSb.whyBornTitle, 160),
        whyBornBody: sanitizeBound(cfg.siteBuilder?.whyBornBody || defSb.whyBornBody, 2000),
        plansTitle: sanitizeBound(cfg.siteBuilder?.plansTitle || defSb.plansTitle, 160),
        plansSubtitle: sanitizeBound(cfg.siteBuilder?.plansSubtitle || defSb.plansSubtitle, 300),
      } as SiteBuilderConfig;
    })(),
    updatedBy: adminUid,
  };

  try {
    const primarySnap = await getDoc(primaryRef);
    const batch = writeBatch(db);
    if (!primarySnap.exists()) {
      batch.set(primaryRef, {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(primaryRef, {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/* ============================================================================
   GESTIÓN DE TAREAS Y CONTROL DE ACTIVIDAD DEL ADMINISTRADOR
   ============================================================================ */

export async function listAdminTasks(): Promise<AdminTaskRecord[]> {
  const path = 'adminTasks';
  try {
    const snap = await getDocs(
      query(collection(db, path), orderBy('createdAt', 'desc'), limit(150))
    );
    return snap.docs.map((d) => ({
      ...(d.data() as Omit<AdminTaskRecord, 'id'>),
      id: d.id,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminSaveTask(
  task: {
    id?: string;
    title: string;
    description: string;
    category: AdminTaskCategory;
    priority: AdminTaskPriority;
    status: AdminTaskStatus;
    dueDate: string;
    linkedUid: string;
    linkedClientName: string;
    assigneeName: string;
  },
  adminUid: string
): Promise<string> {
  const taskId = task.id || `task-${Date.now()}`;
  const path = `adminTasks/${taskId}`;
  const docRef = doc(db, 'adminTasks', taskId);

  const clean = {
    title: sanitizeBound(task.title, 140) || 'Seguimiento tributario',
    description: sanitizeBound(task.description || '', 1500),
    category: task.category,
    priority: task.priority,
    status: task.status,
    dueDate: sanitizeBound(task.dueDate || '', 30),
    linkedUid: sanitizeBound(task.linkedUid || '', 128),
    linkedClientName: sanitizeBound(task.linkedClientName || '', 120),
    assigneeName: sanitizeBound(task.assigneeName || 'Administrador', 120) || 'Administrador',
  };

  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      await setDoc(docRef, {
        ...clean,
        ownerAdminUid: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    }
    return taskId;
  } catch (error) {
    handleFirestoreError(
      error,
      task.id ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function adminDeleteTask(taskId: string): Promise<void> {
  const path = `adminTasks/${taskId}`;
  try {
    await deleteDoc(doc(db, 'adminTasks', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listAdminActivityLogs(
  maxCount = 80
): Promise<AdminActivityLogRecord[]> {
  const path = 'adminActivityLogs';
  try {
    const snap = await getDocs(
      query(collection(db, path), orderBy('createdAt', 'desc'), limit(maxCount))
    );
    return snap.docs.map((d) => ({
      ...(d.data() as Omit<AdminActivityLogRecord, 'id'>),
      id: d.id,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function logAdminActivity(params: {
  actorUid: string;
  actorEmail: string;
  category: AdminActivityCategory;
  action: string;
  targetLabel?: string;
  details?: string;
}): Promise<void> {
  const logId = `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  try {
    await setDoc(doc(db, 'adminActivityLogs', logId), {
      actorUid: sanitizeBound(params.actorUid || 'admin', 128),
      actorEmail: sanitizeBound(params.actorEmail || ADMIN_EMAIL, 254),
      category: params.category,
      action: sanitizeBound(params.action, 120) || 'Operación administrativa',
      targetLabel: sanitizeBound(params.targetLabel || '', 160),
      details: sanitizeBound(params.details || '', 500),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('No se pudo registrar evento en adminActivityLogs:', err);
  }
}

/* ============================================================================
   FIREBASE STORAGE PARA BÓVEDA ANUAL DE DECLARACIONES, SOPORTES Y RUT
   ============================================================================ */

export async function uploadVaultFileToStorage(
  uid: string,
  objectPath: string,
  file: File
): Promise<{ url: string; storagePath: string; sizeLabel: string }> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  const fullPath = `users/${uid}/${objectPath}/${Date.now()}_${safeName}`;
  const fileRef = storageRef(storage, fullPath);

  const sizeKb = Math.max(1, Math.round(file.size / 1024));
  const sizeLabel =
    sizeKb >= 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${sizeKb} KB`;

  await uploadBytes(fileRef, file, {
    contentType: file.type || 'application/pdf',
  });
  const url = await getDownloadURL(fileRef);

  return {
    url,
    storagePath: fullPath,
    sizeLabel,
  };
}

/* ============================================================================
   GESTOR DE CALENDARIOS DIAN OFICIALES POR AÑO (`tax_calendars/{year}`)
   ============================================================================ */

export async function listTaxCalendars(
  includeUnpublished = false
): Promise<TaxCalendarTable[]> {
  const path = 'tax_calendars';
  try {
    const q = includeUnpublished
      ? query(collection(db, path), limit(20))
      : query(collection(db, path), where('isPublished', '==', true), limit(20));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        ...(d.data() as Omit<TaxCalendarTable, 'id'>),
        id: d.id,
      }))
      .sort((a, b) => a.year - b.year);
  } catch (error) {
    console.warn('No se pudieron cargar calendarios DIAN remotos:', error);
    return [];
  }
}

export async function adminSaveTaxCalendar(
  table: Omit<TaxCalendarTable, 'id'> & { id?: string },
  adminUid: string
): Promise<void> {
  const yr = Math.min(2050, Math.max(2020, Math.round(table.year)));
  const yearId = String(yr);
  const path = `tax_calendars/${yearId}`;
  const docRef = doc(db, 'tax_calendars', yearId);

  const cleanEntries: TaxCalendarEntry[] = (table.entries || [])
    .slice(0, 600)
    .map((e, idx) => ({
      id: sanitizeBound(e.id || `entry-${yr}-${idx}`, 64) || `entry-${yr}-${idx}`,
      taxYear: Math.min(2050, Math.max(2020, Math.round(Number(e.taxYear) || yr))),
      impuesto: sanitizeBound(e.impuesto || 'Renta Persona Natural', 120),
      formulario: sanitizeBound(e.formulario || 'Declaración de Renta PN', 60),
      digitos: sanitizeBound(e.digitos || '01-02', 30),
      fechaVencimiento: sanitizeBound(e.fechaVencimiento || `${yr}-08-12`, 20),
      ...(e.periodo ? { periodo: sanitizeBound(e.periodo, 60) } : {}),
      ...(e.categoria ? { categoria: e.categoria } : {}),
    }));

  const sharedPayload = {
    title: sanitizeBound(table.title, 120) || `Calendario Tributario DIAN ${yr}`,
    sourceNote:
      sanitizeBound(table.sourceNote, 300) ||
      `Calendario oficial DIAN ${yr} administrado en TRIBUTCALEND`,
    isPublished: Boolean(table.isPublished),
    entries: cleanEntries,
    updatedBy: adminUid,
  };

  try {
    const existingSnap = await getDoc(docRef);
    if (!existingSnap.exists()) {
      await setDoc(docRef, {
        year: yr,
        ...sharedPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        ...sharedPayload,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminDeleteTaxCalendar(yearId: string): Promise<void> {
  const path = `tax_calendars/${yearId}`;
  try {
    await deleteDoc(doc(db, 'tax_calendars', yearId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ============================================================================
   BÓVEDA ANUAL EN FIRESTORE (`users/{uid}/folders/{year}`)
   ============================================================================ */

function sanitizeDeclarationsForFirestore(
  declarations: DeclarationEntry[]
): DeclarationEntry[] {
  return (declarations || []).slice(0, 60).map((d) => ({
    id: sanitizeBound(d.id, 80),
    formCode: sanitizeBound(d.formCode || 'Declaración de Renta PN', 60),
    formNumber: sanitizeBound(d.formNumber || '', 50),
    title: sanitizeBound(d.title || 'Declaración DIAN', 140),
    periodLabel: sanitizeBound(d.periodLabel || '', 60),
    filingDate: sanitizeBound(d.filingDate || 'Por presentar', 30),
    amountCop: Math.max(0, Math.round(Number(d.amountCop) || 0)),
    balanceType: d.balanceType || 'cero',
    status: d.status || 'Pendiente',
    ...(d.receiptPdfName ? { receiptPdfName: sanitizeBound(d.receiptPdfName, 180) } : {}),
    ...(d.receiptPdfUrl ? { receiptPdfUrl: sanitizeBound(d.receiptPdfUrl, 1200) } : {}),
    ...(d.receiptStoragePath ? { receiptStoragePath: sanitizeBound(d.receiptStoragePath, 300) } : {}),
    ...(d.uploadedByRole ? { uploadedByRole: d.uploadedByRole } : {}),
    ...(d.uploadedAt ? { uploadedAt: sanitizeBound(d.uploadedAt, 40) } : {}),
  }));
}

function sanitizeDocumentsForFirestore(
  documents: TaxYearFolder['documents']
): TaxYearFolder['documents'] {
  return (documents || []).slice(0, 80).map((docItem) => ({
    id: sanitizeBound(docItem.id, 80),
    category: docItem.category,
    categoryLabel: sanitizeBound(docItem.categoryLabel, 80),
    name: sanitizeBound(docItem.name, 160),
    ready: Boolean(docItem.ready),
    ...(docItem.uploadedFileName
      ? { uploadedFileName: sanitizeBound(docItem.uploadedFileName, 180) }
      : {}),
    ...(docItem.uploadedAt
      ? { uploadedAt: sanitizeBound(docItem.uploadedAt, 40) }
      : {}),
    ...(docItem.fileSizeLabel
      ? { fileSizeLabel: sanitizeBound(docItem.fileSizeLabel, 30) }
      : {}),
    ...(docItem.fileUrl
      ? { fileUrl: sanitizeBound(docItem.fileUrl, 1200) }
      : {}),
    ...(docItem.storagePath
      ? { storagePath: sanitizeBound(docItem.storagePath, 300) }
      : {}),
  }));
}

function sanitizeChecklistStatesForFirestore(
  states?: Record<string, ChecklistItemStatus>
): Record<string, ChecklistItemStatus> {
  if (!states || typeof states !== 'object') return {};
  const out: Record<string, ChecklistItemStatus> = {};
  for (const [k, v] of Object.entries(states).slice(0, 40)) {
    const cleanKey = sanitizeBound(k, 40);
    if (!cleanKey) continue;
    if (v === 'pendiente' || v === 'en_tramite' || v === 'listo') {
      out[cleanKey] = v;
    }
  }
  return out;
}

export async function ensureDefaultUserYearFolders(
  uid: string,
  targetYears: number[] = BASELINE_ARCHIVE_YEARS
): Promise<UserTaxFolderRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users', uid, 'folders'), limit(50)));
    const existingYears = new Set<number>();
    const existingList: UserTaxFolderRecord[] = snap.docs
      .map((d) => {
        const data = d.data() as Omit<UserTaxFolderRecord, 'id'>;
        existingYears.add(data.year);
        return { ...data, id: d.id };
      })
      .filter((f) => f.year >= MIN_ARCHIVE_TAX_YEAR);

    const missingYears = Array.from(
      new Set([...BASELINE_ARCHIVE_YEARS, ...targetYears])
    ).filter((yr) => yr >= MIN_ARCHIVE_TAX_YEAR && !existingYears.has(yr));

    if (missingYears.length > 0) {
      const batch = writeBatch(db);
      for (const yr of missingYears) {
        const initial = createInitialYearFolder(yr);
        const docRef = doc(db, 'users', uid, 'folders', String(yr));
        batch.set(docRef, {
          ownerId: uid,
          year: yr,
          title: `Carpeta Año Gravable ${yr}`,
          statusLabel: sanitizeBound(initial.statusLabel, 80),
          notes: '',
          declarations: sanitizeDeclarationsForFirestore(initial.declarations),
          documents: sanitizeDocumentsForFirestore(initial.documents),
          checklistStates: sanitizeChecklistStatesForFirestore(initial.checklistStates),
          createdBy: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      const refreshed = await getDocs(
        query(collection(db, 'users', uid, 'folders'), limit(50))
      );
      return refreshed.docs
        .map((d) => ({
          ...(d.data() as Omit<UserTaxFolderRecord, 'id'>),
          id: d.id,
        }))
        .filter((f) => f.year >= MIN_ARCHIVE_TAX_YEAR)
        .sort((a, b) => b.year - a.year);
    }

    return existingList.sort((a, b) => b.year - a.year);
  } catch (error) {
    console.warn('No se pudo inicializar carpetas por año en Firestore:', error);
    return [];
  }
}

export async function saveUserYearFolderVault(
  targetUid: string,
  folder: TaxYearFolder,
  actorUid: string,
  isActorAdmin = false
): Promise<void> {
  const folderId = String(folder.year);
  const path = `users/${targetUid}/folders/${folderId}`;
  const docRef = doc(db, 'users', targetUid, 'folders', folderId);

  const cleanDeclarations = sanitizeDeclarationsForFirestore(folder.declarations);
  const cleanDocuments = sanitizeDocumentsForFirestore(folder.documents);
  const cleanChecklist = sanitizeChecklistStatesForFirestore(folder.checklistStates);
  const cleanStatus = sanitizeBound(folder.statusLabel, 80) || `Año Gravable ${folder.year}`;

  try {
    const existingSnap = await getDoc(docRef);
    if (!existingSnap.exists()) {
      await setDoc(docRef, {
        ownerId: targetUid,
        year: Math.min(2050, Math.max(2020, Math.round(folder.year))),
        title: `Carpeta Año Gravable ${folder.year}`,
        statusLabel: cleanStatus,
        notes: '',
        declarations: cleanDeclarations,
        documents: cleanDocuments,
        checklistStates: cleanChecklist,
        createdBy: actorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (isActorAdmin) {
      await updateDoc(docRef, {
        statusLabel: cleanStatus,
        declarations: cleanDeclarations,
        documents: cleanDocuments,
        checklistStates: cleanChecklist,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        statusLabel: cleanStatus,
        declarations: cleanDeclarations,
        documents: cleanDocuments,
        checklistStates: cleanChecklist,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminAttachClientDeclaration(
  targetUid: string,
  year: number,
  declaration: DeclarationEntry,
  adminUid: string
): Promise<void> {
  const folderId = String(year);
  const path = `users/${targetUid}/folders/${folderId}`;
  const docRef = doc(db, 'users', targetUid, 'folders', folderId);

  try {
    const snap = await getDoc(docRef);
    const initial = createInitialYearFolder(year);
    const existingData = snap.exists()
      ? (snap.data() as Partial<UserTaxFolderRecord>)
      : undefined;

    const currentDecls = Array.isArray(existingData?.declarations)
      ? existingData.declarations
      : initial.declarations;

    const nextDecls = sanitizeDeclarationsForFirestore([
      declaration,
      ...currentDecls.filter((d) => d.id !== declaration.id),
    ]);

    if (!snap.exists()) {
      await setDoc(docRef, {
        ownerId: targetUid,
        year,
        title: `Carpeta Año Gravable ${year}`,
        statusLabel: sanitizeBound(initial.statusLabel, 80),
        notes: '',
        declarations: nextDecls,
        documents: sanitizeDocumentsForFirestore(initial.documents),
        createdBy: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        declarations: nextDecls,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/* ============================================================================
   MOTOR DE NOTIFICACIONES (mail_queue, whatsapp_notifications, wompiPayments)
   ============================================================================ */

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildBrandedEmailHtml(params: {
  headline: string;
  paragraphs: string[];
  badgeText?: string;
  ctaLabel?: string;
  ctaUrl?: string;
}): string {
  const safeBadge = params.badgeText ? escapeHtml(params.badgeText) : '[TRIBUTCALEND] · COLOMBIA';
  const safeHeadline = escapeHtml(params.headline);
  const safeParagraphs = params.paragraphs
    .map(
      (p) =>
        `<p style="margin:0 0 12px;color:#1E293B;font-size:14px;line-height:1.65;">${escapeHtml(p)}</p>`
    )
    .join('');

  const safeUrl =
    params.ctaUrl && /^https?:\/\//i.test(params.ctaUrl)
      ? params.ctaUrl
      : 'https://tributcalend.app';
  const safeCtaText = escapeHtml(params.ctaLabel || 'Abrir TRIBUTCALEND en un clic');
  const ctaBlock = [
    `<div style="margin:22px 0 10px;">`,
    `<a href="${escapeHtml(safeUrl)}" style="display:inline-block;background:linear-gradient(135deg,#2E1065,#4C1D95,#6D28D9);color:#ffffff;text-decoration:none;font-weight:800;font-size:13px;padding:13px 24px;border-radius:999px;box-shadow:0 8px 18px rgba(76,29,149,0.28);">${safeCtaText}</a>`,
    `</div>`,
    `<p style="margin:8px 0 0;font-size:12px;color:#475569;">Enlace directo a tu cuenta: <a href="${escapeHtml(safeUrl)}" style="color:#4C1D95;font-weight:700;word-break:break-all;">${escapeHtml(safeUrl)}</a></p>`,
  ].join('');

  return [
    '<div style="font-family:Arial,Helvetica,sans-serif;background:#F8FAFC;padding:24px;">',
    '<div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #DDD6FE;border-radius:18px;overflow:hidden;box-shadow:0 12px 32px rgba(46,16,101,0.08);">',
    '<div style="background:linear-gradient(135deg,#2E1065,#4C1D95,#6D28D9);padding:22px 26px;color:#ffffff;">',
    `<div style="display:inline-block;background:rgba(255,255,255,0.16);border:1px solid rgba(255,255,255,0.28);border-radius:999px;padding:4px 12px;font-size:11px;font-weight:800;letter-spacing:0.06em;">${safeBadge}</div>`,
    `<h1 style="margin:10px 0 0;font-size:20px;line-height:1.35;color:#ffffff;">${safeHeadline}</h1>`,
    '</div>',
    `<div style="padding:26px;">${safeParagraphs}${ctaBlock}</div>`,
    '<div style="padding:14px 26px;background:#F5F3FF;border-top:1px solid #DDD6FE;font-size:11px;color:#4C1D95;">',
    '<strong>TRIBUTCALEND</strong> · Control y Planeación Tributaria para Personas Naturales en Colombia y el Exterior',
    '</div></div></div>',
  ].join('');
}

function applyEmailTemplate(
  template: string,
  vars: Record<string, string>
): string {
  return Object.entries(vars).reduce(
    (acc, [key, val]) => acc.split(`{{${key}}}`).join(val),
    template
  );
}

export async function enqueueWelcomeNotifications(params: {
  userProfile: UserProfile;
  appUrl: string;
  whatsappOverride?: string;
}): Promise<void> {
  const { userProfile, appUrl, whatsappOverride } = params;
  const mailId = `welcome_${userProfile.uid}`;
  const mailRef = doc(db, 'mail_queue', mailId);

  try {
    if (userProfile.notifyEmail !== false && userProfile.email) {
      const existingMail = await getDoc(mailRef);
      if (!existingMail.exists()) {
        const globalCfg = await getAppGlobalConfig().catch(() => DEFAULT_APP_GLOBAL_CONFIG);
        const tpl = globalCfg.emailTemplates || DEFAULT_APP_GLOBAL_CONFIG.emailTemplates!;
        const subject = applyEmailTemplate(tpl.welcomeSubject, {
          nombre: userProfile.displayName,
          correo: userProfile.email,
        });
        const rawBody = applyEmailTemplate(tpl.welcomeBody, {
          nombre: userProfile.displayName,
          correo: userProfile.email,
        });
        const paragraphs = rawBody
          .split('\n')
          .map((p) => p.trim())
          .filter(Boolean);
        await setDoc(mailRef, {
          to: sanitizeBound(userProfile.email, 254),
          message: {
            subject: sanitizeBound(subject, 200),
            text: sanitizeBound(paragraphs.join('\n\n'), 8000),
            html: buildBrandedEmailHtml({
              headline: subject,
              paragraphs,
              badgeText: 'BIENVENIDA OFICIAL',
              ctaLabel: 'Ir a mi panel TRIBUTCALEND',
              ctaUrl: appUrl,
            }).slice(0, 20000),
          },
          templateType: 'welcome' as NotificationTemplateType,
          targetUid: userProfile.uid,
          status: 'queued',
          createdBy: userProfile.uid,
          createdAt: serverTimestamp(),
        });
      }
    }

    const rawWa = whatsappOverride || userProfile.whatsapp || '';
    const waCheck = normalizeColombianWhatsapp(rawWa);
    if (userProfile.notifyWhatsapp && waCheck.valid) {
      const waId = `welcome_wa_${userProfile.uid}`;
      const waRef = doc(db, 'whatsapp_notifications', waId);
      const existingWa = await getDoc(waRef);
      if (!existingWa.exists()) {
        const msgText = `¡Hola ${userProfile.displayName}! Bienvenido a TRIBUTCALEND. Tus alertas tributarias por WhatsApp (+57) quedaron activas.`;
        await setDoc(waRef, {
          targetUid: userProfile.uid,
          recipientName: sanitizeBound(userProfile.displayName, 120),
          whatsappNumber: waCheck.e164,
          templateType: 'welcome' as NotificationTemplateType,
          messageText: sanitizeBound(msgText, 3000),
          waUrl: buildWhatsappUrl(waCheck.e164, msgText),
          status: 'pending',
          createdBy: userProfile.uid,
          createdAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    console.warn('No se pudo encolar notificación de bienvenida:', error);
  }
}

export async function enqueueDeadlineAlertsIfNeeded(params: {
  userProfile: UserProfile;
  fiscalProfile: FiscalProfile;
  deadlines: TaxDeadlineItem[];
  appUrl: string;
}): Promise<number> {
  const { userProfile, fiscalProfile, deadlines, appUrl } = params;
  // Alertas automáticas EXCLUSIVAS para usuarios Premium y de Prueba (Trial)
  const isEligibleForAutoAlerts =
    userProfile.isPremium ||
    userProfile.plan === 'premium' ||
    userProfile.subscriptionTier === 'trial_7d' ||
    userProfile.subscriptionTier === 'trial_15d' ||
    userProfile.subscriptionTier === 'premium_monthly' ||
    userProfile.subscriptionTier === 'premium_annual';
  if (!isEligibleForAutoAlerts) return 0;

  // Respetar si el usuario desactivó manualmente sus alertas
  if (userProfile.alertsSilenced) return 0;

  const emailEnabled = fiscalProfile.notifyEmail !== false;
  const waCheck = normalizeColombianWhatsapp(
    fiscalProfile.whatsapp || userProfile.whatsapp || ''
  );
  const waEnabled = Boolean(fiscalProfile.notifyWhatsapp && waCheck.valid);
  if (!emailEnabled && !waEnabled) return 0;

  const declaredYears = new Set(userProfile.declaredTaxYears || []);
  const silencedYears = new Set(userProfile.alertsSilencedYears || []);

  const urgentItems = deadlines
    .filter((d) => {
      if (d.status !== 'pendiente') return false;
      const dueCalYr = Number((d.dueDateISO || '').slice(0, 4));
      const itemTaxYear = d.taxYear ?? (dueCalYr >= 2024 ? dueCalYr - 1 : undefined);
      if (itemTaxYear && (declaredYears.has(itemTaxYear) || silencedYears.has(itemTaxYear))) {
        return false;
      }
      return (d.daysRemainingRaw ?? d.daysRemaining) <= 180;
    })
    .slice(0, 3);

  if (urgentItems.length === 0) return 0;

  let queuedCount = 0;
  for (const dl of urgentItems) {
    const rawDays = dl.daysRemainingRaw ?? dl.daysRemaining;
    const bucket =
      rawDays < 0
        ? 'overdue'
        : rawDays === 0
          ? '0d'
          : rawDays <= 30
            ? '30d'
            : rawDays <= 60
              ? '60d'
              : rawDays <= 90
                ? '90d'
                : rawDays <= 120
                  ? '120d'
                  : rawDays <= 150
                    ? '150d'
                    : '180d';

    const sentinelKey = `tc_alert_sent_${userProfile.uid}_${dl.id}_${bucket}`;
    try {
      if (localStorage.getItem(sentinelKey)) continue;
    } catch {
      // continuar si localStorage falla
    }

    const daysPhrase =
      rawDays < 0
        ? `¡VENCIDA hace ${Math.abs(rawDays)} día(s)!`
        : rawDays === 0
          ? 'VENCE HOY'
          : rawDays === 1
            ? 'vence MAÑANA (1 día restante)'
            : `vence en ${rawDays} días`;

    if (emailEnabled && userProfile.email) {
      const mailId = `alert_${userProfile.uid.slice(0, 20)}_${dl.id.replace(/[^a-zA-Z0-9_-]/g, '')}_${bucket}`.slice(0, 120);
      const mailRef = doc(db, 'mail_queue', mailId);
      try {
        const snap = await getDoc(mailRef);
        if (!snap.exists()) {
          const globalCfg = await getAppGlobalConfig().catch(() => DEFAULT_APP_GLOBAL_CONFIG);
          const tpl = globalCfg.emailTemplates || DEFAULT_APP_GLOBAL_CONFIG.emailTemplates!;
          const vars = {
            nombre: fiscalProfile.fullName || userProfile.displayName,
            ventana: bucket.toUpperCase(),
            obligacion: dl.title,
            formulario: dl.formCode,
            fecha_vencimiento: dl.formattedDate,
            estado_dias: daysPhrase,
            digitos: dl.lastDigitsGroup,
          };
          const subjectRaw = applyEmailTemplate(tpl.alertSubject, vars);
          const subject = subjectRaw.startsWith('[ALERTA TRIBUTARIA]')
            ? subjectRaw
            : `[ALERTA TRIBUTARIA] ${subjectRaw}`;
          const renderedBody = applyEmailTemplate(tpl.alertBody, vars);
          const paragraphs = [
            ...renderedBody
              .split('\n')
              .map((p) => p.trim())
              .filter(Boolean),
            `Ingresa en un clic a tu tablero de vencimientos y bóveda TRIBUTCALEND para gestionar o marcar tu declaración: ${appUrl}`,
          ];
          await setDoc(mailRef, {
            to: sanitizeBound(userProfile.email, 254),
            message: {
              subject: sanitizeBound(subject, 200),
              text: sanitizeBound(paragraphs.join('\n\n'), 8000),
              html: buildBrandedEmailHtml({
                headline: subject,
                paragraphs,
                badgeText: `[ALERTA TRIBUTARIA] · VENTANA ${bucket.toUpperCase()}`,
                ctaLabel: 'Abrir mi vencimiento en TRIBUTCALEND',
                ctaUrl: appUrl,
              }).slice(0, 20000),
            },
            templateType: (rawDays < 0 ? 'overdue_alert' : 'deadline_alert') as NotificationTemplateType,
            targetUid: userProfile.uid,
            status: 'queued',
            createdBy: userProfile.uid,
            createdAt: serverTimestamp(),
          });
          queuedCount += 1;
        }
      } catch (err) {
        console.warn('Error encolando alerta de vencimiento por email:', err);
      }
    }

    if (waEnabled) {
      const waId = `alert_wa_${userProfile.uid.slice(0, 20)}_${dl.id.replace(/[^a-zA-Z0-9_-]/g, '')}_${bucket}`.slice(0, 120);
      const waRef = doc(db, 'whatsapp_notifications', waId);
      try {
        const snap = await getDoc(waRef);
        if (!snap.exists()) {
          const msgText = `[ALERTA TRIBUTARIA] TRIBUTCALEND · Asunto: ${dl.title} (${dl.formCode}).\nFecha límite DIAN: ${dl.formattedDate} (${daysPhrase}).\nAbre tu cuenta aquí en un clic: ${appUrl}`;
          await setDoc(waRef, {
            targetUid: userProfile.uid,
            recipientName: sanitizeBound(
              fiscalProfile.fullName || userProfile.displayName,
              120
            ),
            whatsappNumber: waCheck.e164,
            templateType: (rawDays < 0 ? 'overdue_alert' : 'deadline_alert') as NotificationTemplateType,
            messageText: sanitizeBound(msgText, 3000),
            waUrl: buildWhatsappUrl(waCheck.e164, msgText),
            status: 'pending',
            createdBy: userProfile.uid,
            createdAt: serverTimestamp(),
          });
          queuedCount += 1;
        }
      } catch (err) {
        console.warn('Error encolando alerta de vencimiento WhatsApp:', err);
      }
    }

    try {
      localStorage.setItem(sentinelKey, '1');
    } catch {
      // ignorar
    }
  }

  return queuedCount;
}

export async function adminApproveWompiPaymentAndNotify(params: {
  adminUid: string;
  targetUser: UserProfile;
  planTier: 'premium_monthly' | 'premium_annual';
  reference: string;
  appUrl: string;
}): Promise<{ paymentId: string; expiresAt: string; waUrl: string }> {
  const { adminUid, targetUser, planTier, reference, appUrl } = params;
  const cleanRef = sanitizeBound(reference || `ADM-${Date.now()}`, 80);
  const paymentId = `pay_${targetUser.uid.slice(0, 16)}_${Date.now()}`;
  const expiresAt = computeSubscriptionExpirationISO(planTier) || new Date().toISOString();
  const amountCop = planTier === 'premium_annual' ? 50000 : 5000;
  const planTitle =
    planTier === 'premium_annual'
      ? 'Plan Premium Anual ($50.000 COP / año)'
      : 'Plan Premium Mensual ($5.000 COP / mes)';
  const activatedLabel = formatDateShortEs(new Date().toISOString());
  const expiresLabel = formatDateShortEs(expiresAt);

  const globalCfg = await getAppGlobalConfig().catch(() => DEFAULT_APP_GLOBAL_CONFIG);
  const tpl = globalCfg.emailTemplates || DEFAULT_APP_GLOBAL_CONFIG.emailTemplates!;
  const paymentVars = {
    nombre: targetUser.displayName,
    plan: planTitle,
    referencia: cleanRef,
    valor: formatCOP(amountCop),
    fecha_inicio: activatedLabel,
    fecha_fin: expiresLabel,
  };
  const emailSubject = applyEmailTemplate(tpl.wompiSubject, paymentVars);
  const emailParagraphs = applyEmailTemplate(tpl.wompiBody, paymentVars)
    .split('\n')
    .map((p) => p.trim())
    .filter(Boolean);

  const waMessage = `¡Hola ${targetUser.displayName}! Pago Exitoso confirmado en TRIBUTCALEND Premium (${planTitle}, Ref. Wompi: ${cleanRef}). Activado el ${activatedLabel} · Vence el ${expiresLabel}. Ingresa aquí: ${appUrl}`;
  const targetWa = targetUser.whatsapp || targetUser.phone || '';
  const waUrl = buildWhatsappUrl(targetWa, waMessage);

  const batch = writeBatch(db);
  batch.set(doc(db, 'wompiPayments', paymentId), {
    ownerId: targetUser.uid,
    userEmail: sanitizeBound(targetUser.email, 254),
    userName: sanitizeBound(targetUser.displayName, 120),
    reference: cleanRef,
    planTier,
    amountCop,
    source: 'admin_crm',
    status: 'approved',
    createdAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', targetUser.uid), {
    plan: 'premium',
    isPremium: true,
    subscriptionTier: planTier,
    subscriptionExpiresAt: expiresAt,
    lastPaymentId: paymentId,
    lastWompiReference: cleanRef,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'mail_queue', `mail_${paymentId}`), {
    to: sanitizeBound(targetUser.email, 254),
    message: {
      subject: emailSubject,
      text: sanitizeBound(emailParagraphs.join('\n'), 8000),
      html: buildBrandedEmailHtml({
        headline: emailSubject,
        paragraphs: emailParagraphs,
        badgeText: 'PAGO APROBADO · WOMPI COLOMBIA',
        ctaLabel: 'Abrir mi cuenta TRIBUTCALEND Premium',
        ctaUrl: appUrl,
      }).slice(0, 20000),
    },
    templateType: 'premium_activated' as NotificationTemplateType,
    targetUid: targetUser.uid,
    status: 'queued',
    createdBy: adminUid,
    createdAt: serverTimestamp(),
  });

  const waDigits = targetWa.replace(/[^0-9]/g, '');
  if (waDigits.length >= 7 && waUrl) {
    batch.set(doc(db, 'whatsapp_notifications', `wa_${paymentId}`), {
      targetUid: targetUser.uid,
      recipientName: sanitizeBound(targetUser.displayName, 120),
      whatsappNumber: sanitizeBound(targetWa, 30),
      templateType: 'premium_activated' as NotificationTemplateType,
      messageText: sanitizeBound(waMessage, 3000),
      waUrl,
      status: 'pending',
      createdBy: adminUid,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return { paymentId, expiresAt, waUrl };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `wompiPayments/${paymentId}`);
  }
}

export async function userConfirmWompiReturnAndActivate(params: {
  userProfile: UserProfile;
  fiscalProfile?: FiscalProfile;
  planTier: 'premium_monthly' | 'premium_annual';
  reference: string;
  transactionId?: string;
  transactionStatus?: string;
  verifiedByWompiApi?: boolean;
  appUrl: string;
  adminWhatsappNumber: string;
}): Promise<{ paymentId: string; expiresAt: string; waReceiptUrl: string; waSupportUrl: string }> {
  const {
    userProfile,
    fiscalProfile,
    planTier,
    reference,
    transactionId,
    transactionStatus,
    verifiedByWompiApi,
    appUrl,
    adminWhatsappNumber,
  } = params;

  // Validación estricta de pasarela: ningún plan pago se activa sin verificación APPROVED real de Wompi
  if (!verifiedByWompiApi || String(transactionStatus || '').toUpperCase() !== 'APPROVED') {
    throw new Error(
      'Pago no verificado por la pasarela Wompi (estado requerido: APPROVED). No se activará ningún beneficio pago hasta recibir confirmación oficial del pago.'
    );
  }

  const cleanRef = sanitizeBound(reference || transactionId || '', 80);
  if (cleanRef.length < 3) {
    throw new Error('Referencia o ID de transacción Wompi inválido.');
  }

  const paymentId = `pay_${userProfile.uid.slice(0, 16)}_${Date.now()}`;
  const startedAt = new Date().toISOString();
  const expiresAt = computeSubscriptionExpirationISO(planTier) || startedAt;
  const amountCop = planTier === 'premium_annual' ? 50000 : 5000;
  const taxpayerName =
    fiscalProfile?.fullName?.trim() || userProfile.displayName || 'Contribuyente';
  const planTitle =
    planTier === 'premium_annual'
      ? 'Plan Premium Anual ($50.000 COP / año)'
      : 'Plan Premium Mensual ($5.000 COP / mes)';
  const activatedLabel = formatDateShortEs(startedAt);
  const expiresLabel = formatDateShortEs(expiresAt);

  const emailSubject = 'Pago Exitoso y Bienvenida a TRIBUTCALEND Premium';
  const emailParagraphs = [
    `¡Hola ${taxpayerName}! Recibimos tu confirmación de pago Wompi (Ref: ${cleanRef}) por ${formatCOP(amountCop)}.`,
    `• Plan activado: ${planTitle}`,
    `• Fecha de activación: ${activatedLabel}`,
    `• Próximo vencimiento: ${expiresLabel}`,
    'Tu suscripción Premium ya está activa en TRIBUTCALEND.',
  ];

  const userWaNumber =
    fiscalProfile?.whatsapp || userProfile.whatsapp || fiscalProfile?.phone || userProfile.phone || '';
  const waReceiptText = `Comprobante TRIBUTCALEND Premium: ${taxpayerName}, tu ${planTitle} (Ref. Wompi: ${cleanRef}) quedó activo el ${activatedLabel} hasta el ${expiresLabel}. Ingresa aquí: ${appUrl}`;
  const waReceiptUrl = buildWhatsappUrl(userWaNumber, waReceiptText);

  const supportMsg = `Hola TRIBUTCALEND, confirmo mi pago por Wompi y activación Premium:\n• Nombre: ${taxpayerName}\n• Correo: ${userProfile.email}\n• Plan: ${planTitle}\n• Referencia Wompi: ${cleanRef}\n• Vigencia hasta: ${expiresLabel}`;
  const waSupportUrl = buildWhatsappUrl(adminWhatsappNumber, supportMsg);

  const batch = writeBatch(db);
  batch.set(doc(db, 'wompiPayments', paymentId), {
    ownerId: userProfile.uid,
    userEmail: sanitizeBound(userProfile.email, 254),
    userName: sanitizeBound(taxpayerName, 120),
    reference: cleanRef,
    ...(transactionId ? { transactionId: sanitizeBound(transactionId, 120) } : {}),
    ...(transactionStatus ? { transactionStatus: sanitizeBound(transactionStatus, 40) } : {}),
    purpose: 'subscription',
    verifiedByWompiApi: Boolean(verifiedByWompiApi),
    planTier,
    amountCop,
    source: 'wompi_return',
    status: 'approved',
    createdAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', userProfile.uid), {
    plan: 'premium',
    isPremium: true,
    subscriptionTier: planTier,
    subscriptionStartedAt: startedAt,
    subscriptionExpiresAt: expiresAt,
    lastPaymentId: paymentId,
    lastWompiReference: cleanRef,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'mail_queue', `mail_${paymentId}`), {
    to: sanitizeBound(userProfile.email, 254),
    message: {
      subject: emailSubject,
      text: sanitizeBound(emailParagraphs.join('\n'), 8000),
      html: buildBrandedEmailHtml({
        headline: emailSubject,
        paragraphs: emailParagraphs,
        badgeText: 'PAGO EXITOSO · WOMPI COLOMBIA',
        ctaLabel: 'Ingresar a TRIBUTCALEND Premium',
        ctaUrl: appUrl,
      }).slice(0, 20000),
    },
    templateType: 'premium_activated' as NotificationTemplateType,
    targetUid: userProfile.uid,
    status: 'queued',
    createdBy: userProfile.uid,
    createdAt: serverTimestamp(),
  });

  const waDigits = userWaNumber.replace(/[^0-9]/g, '');
  if (waDigits.length >= 7 && waReceiptUrl) {
    batch.set(doc(db, 'whatsapp_notifications', `wa_${paymentId}`), {
      targetUid: userProfile.uid,
      recipientName: sanitizeBound(taxpayerName, 120),
      whatsappNumber: sanitizeBound(userWaNumber, 30),
      templateType: 'premium_activated' as NotificationTemplateType,
      messageText: sanitizeBound(waReceiptText, 3000),
      waUrl: waReceiptUrl,
      status: 'pending',
      createdBy: userProfile.uid,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return { paymentId, expiresAt, waReceiptUrl, waSupportUrl };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `wompiPayments/${paymentId}`);
  }
}

export interface WhatsappBroadcastDispatchItem {
  uid: string;
  name: string;
  whatsapp: string;
  waUrl: string;
}

export async function adminSendBulkNewsletter(params: {
  adminUid: string;
  subject: string;
  headline: string;
  summary: string;
  bodyParagraphs: string[];
  whatsappDigest: string;
  users: UserProfile[];
  appUrl: string;
}): Promise<{
  emailsQueued: number;
  whatsappQueued: number;
  whatsappDispatches: WhatsappBroadcastDispatchItem[];
}> {
  const {
    adminUid,
    subject,
    headline,
    summary,
    bodyParagraphs,
    whatsappDigest,
    users,
    appUrl,
  } = params;

  const rawSubject = sanitizeBound(subject, 175) || 'Actualización Tributaria Quincenal DIAN';
  const cleanSubject = /^\[(BOLETÍN|NOTICIA|ALERTA)/i.test(rawSubject)
    ? rawSubject
    : `[BOLETÍN QUINCENAL] ${rawSubject}`;
  const isUrgentNews = /\[NOTICIA/i.test(cleanSubject);
  const badgeTag = isUrgentNews ? '[NOTICIA URGENTE] · TRIBUTCALEND' : '[BOLETÍN QUINCENAL] · TRIBUTCALEND';

  const allParagraphs = [
    ...(summary.trim() ? [summary.trim()] : []),
    ...bodyParagraphs.map((p) => p.trim()).filter(Boolean),
    `Consulta tu calendario tributario personalizado y herramientas inteligentes directamente aquí: ${appUrl}`,
  ];
  const html = buildBrandedEmailHtml({
    headline: headline || cleanSubject,
    paragraphs: allParagraphs,
    badgeText: badgeTag,
    ctaLabel: 'Abrir TRIBUTCALEND ahora',
    ctaUrl: appUrl,
  }).slice(0, 20000);
  const plainText = sanitizeBound(allParagraphs.join('\n\n'), 8000);

  const stamp = Date.now();
  const batch = writeBatch(db);
  let emailsQueued = 0;
  let whatsappQueued = 0;
  const whatsappDispatches: WhatsappBroadcastDispatchItem[] = [];

  for (const u of users.slice(0, 180)) {
    if (u.notifyEmail !== false && u.email && u.email.includes('@')) {
      const mId = `news_${stamp}_${u.uid.slice(0, 20)}`;
      batch.set(doc(db, 'mail_queue', mId), {
        to: sanitizeBound(u.email, 254),
        message: {
          subject: cleanSubject,
          text: plainText,
          html,
        },
        templateType: (isUrgentNews ? 'news_broadcast' : 'biweekly_newsletter') as NotificationTemplateType,
        targetUid: u.uid,
        status: 'queued',
        createdBy: adminUid,
        createdAt: serverTimestamp(),
      });
      emailsQueued += 1;
    }

    const waRaw = u.whatsapp || '';
    const waCheck = normalizeColombianWhatsapp(waRaw);
    if (u.notifyWhatsapp && waCheck.valid) {
      const waPrefix = isUrgentNews ? '[NOTICIA URGENTE]' : '[BOLETÍN QUINCENAL]';
      const msg = sanitizeBound(
        `${waPrefix} TRIBUTCALEND · ${headline || cleanSubject}\nHola ${u.displayName}: ${whatsappDigest || summary}\nAbre la app en un clic: ${appUrl}`,
        3000
      );
      const waUrl = buildWhatsappUrl(waCheck.e164, msg);
      const wId = `news_wa_${stamp}_${u.uid.slice(0, 20)}`;
      batch.set(doc(db, 'whatsapp_notifications', wId), {
        targetUid: u.uid,
        recipientName: sanitizeBound(u.displayName, 120),
        whatsappNumber: waCheck.e164,
        templateType: (isUrgentNews ? 'news_broadcast' : 'biweekly_newsletter') as NotificationTemplateType,
        messageText: msg,
        waUrl,
        status: 'pending',
        createdBy: adminUid,
        createdAt: serverTimestamp(),
      });
      whatsappQueued += 1;
      whatsappDispatches.push({
        uid: u.uid,
        name: u.displayName,
        whatsapp: waCheck.e164,
        waUrl,
      });
    }
  }

  try {
    if (emailsQueued > 0 || whatsappQueued > 0) {
      await batch.commit();
    }
    return { emailsQueued, whatsappQueued, whatsappDispatches };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'mail_queue');
  }
}

export async function listNotificationLogsForAdmin(): Promise<{
  mails: MailQueueRecord[];
  whatsapps: WhatsappNotificationRecord[];
  payments: WompiPaymentRecord[];
}> {
  try {
    const [mSnap, wSnap, pSnap] = await Promise.all([
      getDocs(query(collection(db, 'mail_queue'), limit(40))),
      getDocs(query(collection(db, 'whatsapp_notifications'), limit(40))),
      getDocs(query(collection(db, 'wompiPayments'), limit(30))),
    ]);

    return {
      mails: mSnap.docs.map((d) => ({
        ...(d.data() as Omit<MailQueueRecord, 'id'>),
        id: d.id,
      })),
      whatsapps: wSnap.docs.map((d) => ({
        ...(d.data() as Omit<WhatsappNotificationRecord, 'id'>),
        id: d.id,
      })),
      payments: pSnap.docs.map((d) => ({
        ...(d.data() as Omit<WompiPaymentRecord, 'id'>),
        id: d.id,
      })),
    };
  } catch (error) {
    console.warn('Error cargando colas de notificaciones y pagos:', error);
    return { mails: [], whatsapps: [], payments: [] };
  }
}

export async function adminGrantPremiumGift(params: {
  adminUid: string;
  targetUser: UserProfile;
  days: number;
  reason: string;
  appUrl: string;
}): Promise<{ expiresAt: string; waUrl: string; paymentId: string }> {
  const { adminUid, targetUser, days, reason, appUrl } = params;
  const safeDays = Math.max(1, Math.min(730, Math.round(days)));
  const expDate = new Date();
  expDate.setDate(expDate.getDate() + safeDays);
  const expiresAt = expDate.toISOString();
  const planTier = safeDays >= 180 ? 'premium_annual' : 'premium_monthly';
  const cleanReason =
    sanitizeBound(reason, 200) || `Cortesía VIP TRIBUTCALEND (${safeDays} días)`;
  const paymentId = `gift_${targetUser.uid.slice(0, 14)}_${Date.now()}`;
  const activatedLabel = formatDateShortEs(new Date().toISOString());
  const expiresLabel = formatDateShortEs(expiresAt);
  const giftRef = `CORTESIA-${safeDays}D`;

  const emailSubject = `¡Regalo VIP Activado! ${safeDays} días de TRIBUTCALEND Premium`;
  const emailParagraphs = [
    `¡Hola ${targetUser.displayName}! El equipo de TRIBUTCALEND te ha otorgado una membresía Premium de cortesía por ${safeDays} días.`,
    `• Motivo / detalle: ${cleanReason}`,
    `• Fecha de activación: ${activatedLabel}`,
    `• Vigencia gratuita hasta: ${expiresLabel}`,
    'Disfruta sin restricciones de la lectura de RUT con IA, DIDU 24/7, alertas tempranas DIAN, 5 herramientas inteligentes y bóveda documental con checklist maestro.',
  ];

  const waMessage = `¡Hola ${targetUser.displayName}! TRIBUTCALEND te ha regalado ${safeDays} días de acceso Premium (${cleanReason}). Activo hasta el ${expiresLabel}. Ingresa aquí: ${appUrl}`;
  const targetWa = targetUser.whatsapp || targetUser.phone || '';
  const waUrl = buildWhatsappUrl(targetWa, waMessage);

  const batch = writeBatch(db);
  batch.set(doc(db, 'wompiPayments', paymentId), {
    ownerId: targetUser.uid,
    userEmail: sanitizeBound(targetUser.email, 254),
    userName: sanitizeBound(targetUser.displayName, 120),
    reference: giftRef,
    planTier,
    amountCop: 0,
    source: 'admin_gift',
    status: 'approved',
    createdAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', targetUser.uid), {
    plan: 'premium',
    isPremium: true,
    subscriptionTier: planTier,
    subscriptionExpiresAt: expiresAt,
    giftReason: cleanReason,
    giftDays: safeDays,
    giftGrantedAt: new Date().toISOString(),
    lastPaymentId: paymentId,
    lastWompiReference: giftRef,
    updatedAt: serverTimestamp(),
  });

  if (targetUser.email && targetUser.email.includes('@')) {
    batch.set(doc(db, 'mail_queue', `mail_${paymentId}`), {
      to: sanitizeBound(targetUser.email, 254),
      message: {
        subject: emailSubject,
        text: sanitizeBound(emailParagraphs.join('\n'), 8000),
        html: buildBrandedEmailHtml({
          headline: emailSubject,
          paragraphs: emailParagraphs,
          badgeText: 'REGALO VIP · TRIBUTCALEND',
          ctaLabel: 'Abrir mi cuenta TRIBUTCALEND Premium',
          ctaUrl: appUrl,
        }).slice(0, 20000),
      },
      templateType: 'premium_activated' as NotificationTemplateType,
      targetUid: targetUser.uid,
      status: 'queued',
      createdBy: adminUid,
      createdAt: serverTimestamp(),
    });
  }

  const waDigits = targetWa.replace(/[^0-9]/g, '');
  if (waDigits.length >= 7 && waUrl) {
    batch.set(doc(db, 'whatsapp_notifications', `wa_${paymentId}`), {
      targetUid: targetUser.uid,
      recipientName: sanitizeBound(targetUser.displayName, 120),
      whatsappNumber: sanitizeBound(targetWa, 30),
      templateType: 'premium_activated' as NotificationTemplateType,
      messageText: sanitizeBound(waMessage, 3000),
      waUrl,
      status: 'pending',
      createdBy: adminUid,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return { expiresAt, waUrl, paymentId };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${targetUser.uid}`);
  }
}

export async function adminUploadClientRut(
  targetUid: string,
  file: File
): Promise<{ rutPdfName: string; rutPdfUrl: string; rutStoragePath: string; rutUpdatedAt: string }> {
  let rutPdfUrl = '';
  let rutStoragePath = '';
  try {
    const uploaded = await uploadVaultFileToStorage(targetUid, 'rut', file);
    rutPdfUrl = uploaded.url;
    rutStoragePath = uploaded.storagePath;
  } catch (err) {
    console.warn('Firebase Storage fallback metadata para RUT:', err);
  }
  const rutUpdatedAt = new Date().toISOString();
  const rutPdfName = sanitizeBound(file.name, 180) || 'RUT_Actualizado.pdf';
  await saveUserUpdatedRut(targetUid, {
    rutPdfName,
    rutPdfUrl,
    rutStoragePath,
    rutUpdatedAt,
  });
  return { rutPdfName, rutPdfUrl, rutStoragePath, rutUpdatedAt };
}

export async function adminPropagateYearToAllUsers(
  year: number,
  adminUid: string,
  users: UserProfile[]
): Promise<number> {
  const safeYear = Math.min(2050, Math.max(MIN_ARCHIVE_TAX_YEAR, Math.round(year)));
  let createdCount = 0;
  const initial = createInitialYearFolder(safeYear);

  for (const u of users.slice(0, 200)) {
    try {
      const folderRef = doc(db, 'users', u.uid, 'folders', String(safeYear));
      const snap = await getDoc(folderRef);
      if (!snap.exists()) {
        await setDoc(folderRef, {
          ownerId: u.uid,
          year: safeYear,
          title: `Carpeta Año Gravable ${safeYear}`,
          statusLabel: sanitizeBound(initial.statusLabel, 80),
          notes: `Habilitada globalmente en TRIBUTCALEND (${safeYear}).`,
          declarations: sanitizeDeclarationsForFirestore(initial.declarations),
          documents: sanitizeDocumentsForFirestore(initial.documents),
          createdBy: adminUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        createdCount += 1;
      }
    } catch (err) {
      console.warn(`Error propagando carpeta ${safeYear} a ${u.uid}:`, err);
    }
  }
  return createdCount;
}

export async function adminSendManualDeadlineAlert(params: {
  adminUid: string;
  targetUser: UserProfile;
  obligationTitle: string;
  formCode: string;
  dueDateStr: string;
  daysLabel: string;
  appUrl: string;
}): Promise<{ mailId: string; waUrl: string }> {
  const {
    adminUid,
    targetUser,
    obligationTitle,
    formCode,
    dueDateStr,
    daysLabel,
    appUrl,
  } = params;
  const globalCfg = await getAppGlobalConfig().catch(() => DEFAULT_APP_GLOBAL_CONFIG);
  const tpl = globalCfg.emailTemplates || DEFAULT_APP_GLOBAL_CONFIG.emailTemplates!;
  const digits = targetUser.lastNitDigits || '00';
  const vars = {
    nombre: targetUser.displayName,
    ventana: daysLabel,
    obligacion: obligationTitle,
    formulario: formCode,
    fecha_vencimiento: dueDateStr,
    estado_dias: daysLabel,
    digitos: digits,
  };
  const subject = applyEmailTemplate(tpl.alertSubject, vars);
  const bodyLines = applyEmailTemplate(tpl.alertBody, vars)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const mailId = `manual_alert_${targetUser.uid.slice(0, 14)}_${Date.now()}`;
  const batch = writeBatch(db);
  if (targetUser.email && targetUser.email.includes('@')) {
    batch.set(doc(db, 'mail_queue', mailId), {
      to: sanitizeBound(targetUser.email, 254),
      message: {
        subject: sanitizeBound(subject, 200),
        text: sanitizeBound(bodyLines.join('\n'), 8000),
        html: buildBrandedEmailHtml({
          headline: subject,
          paragraphs: bodyLines,
          badgeText: 'ALERTA MANUAL TRIBUTCALEND',
          ctaLabel: 'Abrir calendario DIAN',
          ctaUrl: appUrl,
        }).slice(0, 20000),
      },
      templateType: 'deadline_alert' as NotificationTemplateType,
      targetUid: targetUser.uid,
      status: 'queued',
      createdBy: adminUid,
      createdAt: serverTimestamp(),
    });
  }

  const targetWa = targetUser.whatsapp || targetUser.phone || '';
  const waMsg = `Recordatorio TRIBUTCALEND para ${targetUser.displayName}: ${obligationTitle} (${formCode}) vence el ${dueDateStr} (${daysLabel}). Revisa tu panel: ${appUrl}`;
  const waUrl = buildWhatsappUrl(targetWa, waMsg);
  if (waUrl) {
    batch.set(doc(db, 'whatsapp_notifications', `wa_${mailId}`), {
      targetUid: targetUser.uid,
      recipientName: sanitizeBound(targetUser.displayName, 120),
      whatsappNumber: sanitizeBound(targetWa, 30),
      templateType: 'deadline_alert' as NotificationTemplateType,
      messageText: sanitizeBound(waMsg, 3000),
      waUrl,
      status: 'pending',
      createdBy: adminUid,
      createdAt: serverTimestamp(),
    });
  }

  await batch.commit();
  return { mailId, waUrl };
}

export async function adminSendTestEmailQueue(
  adminUid: string,
  targetEmail: string,
  appUrl: string
): Promise<string> {
  const testId = `qa_test_${Date.now()}`;
  const cleanEmail = sanitizeBound(targetEmail || ADMIN_EMAIL, 254);
  const subject = 'Prueba de Producción TRIBUTCALEND · Cola de Correos Activa';
  const paragraphs = [
    'Verificación automática ejecutada desde el Super Panel Administrativo (Tab Auditoría y Pruebas de Producción).',
    `Correo destino validado: ${cleanEmail}`,
    'El sistema Firestore + mail_queue respondió correctamente con latencia operativa.',
  ];
  await setDoc(doc(db, 'mail_queue', testId), {
    to: cleanEmail,
    message: {
      subject,
      text: paragraphs.join('\n\n'),
      html: buildBrandedEmailHtml({
        headline: subject,
        paragraphs,
        badgeText: 'AUDITORÍA DE PRODUCCIÓN · QA OK',
        ctaLabel: 'Ir al Super Panel Admin',
        ctaUrl: appUrl,
      }).slice(0, 20000),
    },
    templateType: 'monthly_newsletter' as NotificationTemplateType,
    targetUid: adminUid,
    status: 'queued',
    createdBy: adminUid,
    createdAt: serverTimestamp(),
  });
  return testId;
}

export async function listUserQueueNotifications(
  uid: string
): Promise<NotificationItem[]> {
  if (!uid) return [];
  const items: NotificationItem[] = [];
  try {
    const mailSnap = await getDocs(
      query(
        collection(db, 'mail_queue'),
        where('targetUid', '==', uid),
        limit(8)
      )
    );
    mailSnap.forEach((d) => {
      const data = d.data() as Partial<MailQueueRecord>;
      const subj = data.message?.subject || 'Notificación TRIBUTCALEND';
      const bodyText =
        data.message?.text?.slice(0, 120) ||
        'Revisa tu calendario y obligaciones tributarias al día.';
      items.push({
        id: `mq-${d.id}`,
        title: subj,
        description: bodyText,
        timeLabel:
          data.templateType === 'deadline_alert'
            ? 'Alerta DIAN'
            : data.templateType === 'monthly_newsletter'
              ? 'Boletín'
              : 'Correo',
        read: false,
        targetSection:
          data.templateType === 'monthly_newsletter'
            ? 'noticias'
            : data.templateType === 'premium_activated'
              ? 'suscripcion'
              : 'calendario',
      });
    });
  } catch {
    // Fallback silencioso si el usuario no tiene entradas en mail_queue
  }

  try {
    const waSnap = await getDocs(
      query(
        collection(db, 'whatsapp_notifications'),
        where('targetUid', '==', uid),
        limit(6)
      )
    );
    waSnap.forEach((d) => {
      const data = d.data() as Partial<WhatsappNotificationRecord>;
      items.push({
        id: `wa-${d.id}`,
        title: 'Alerta WhatsApp (+57) preparada',
        description:
          (data.messageText || 'Recordatorio preventivo de vencimiento DIAN.').slice(
            0,
            130
          ),
        timeLabel: 'WhatsApp',
        read: false,
        targetSection: 'calendario',
      });
    });
  } catch {
    // Fallback silencioso
  }

  return items;
}

/* ============================================================================
   AGENDAMIENTO DE CITAS CON CONTADOR ($75.000 COP)
   ============================================================================ */

export async function createAccountantAppointment(params: {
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
  feeCop?: number;
  serviceKind?: 'appointment' | 'renta_prep';
  paymentMode?: 'pay_now_wompi' | 'pay_after_appointment';
  meetingLink?: string;
  adminWhatsappNumber: string;
}): Promise<{ appointment: AccountantAppointmentRecord; waUrl: string }> {
  const apptId = `appt_${params.ownerId.slice(0, 14)}_${Date.now()}`;
  const confirmationCode = `TC-${Math.random().toString(36).slice(2, 6).toUpperCase()}${String(
    Date.now()
  ).slice(-3)}`;

  const isDeferredPayment = params.paymentMode === 'pay_after_appointment';
  const resolvedKind = params.serviceKind === 'renta_prep' ? 'renta_prep' : 'appointment';
  const payload = {
    ownerId: sanitizeBound(params.ownerId, 128),
    clientName: sanitizeBound(params.clientName, 120) || 'Contribuyente',
    clientEmail: sanitizeBound(params.clientEmail, 254),
    clientWhatsapp: sanitizeBound(params.clientWhatsapp, 30),
    contactChannel: params.contactChannel || 'whatsapp',
    dateISO: sanitizeBound(params.dateISO, 20),
    timeSlot: sanitizeBound(params.timeSlot, 40),
    modality: params.modality,
    topic: sanitizeBound(params.topic, 140) || 'Asesoría tributaria personalizada',
    notes: sanitizeBound(params.notes, 800),
    feeCop: Math.max(0, Math.round(params.feeCop ?? (resolvedKind === 'renta_prep' ? 220000 : 75000))),
    serviceKind: resolvedKind as 'appointment' | 'renta_prep',
    confirmationCode,
    status: (isDeferredPayment ? 'confirmada' : 'pendiente_pago') as AppointmentStatus,
    paymentStatus: 'pendiente_pago' as AppointmentPaymentStatus,
    attendanceStatus: 'pendiente' as AppointmentAttendanceStatus,
    meetingLink: sanitizeBound(params.meetingLink || '', 500),
    accountantPayoutStatus: 'por_pagar' as const,
    confirmationEmailSent: false,
  };

  try {
    await setDoc(doc(db, 'appointments', apptId), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('No se pudo persistir cita en Firestore (fallback local):', error);
  }

  const modalityLabel =
    params.modality === 'virtual_meet'
      ? 'Virtual (Google Meet)'
      : 'Presencial (Cartagena de Indias)';

  const serviceHeader =
    resolvedKind === 'renta_prep'
      ? `Plan Elaboración Completa de Declaración de Renta ($${payload.feeCop.toLocaleString('es-CO')} COP · TRIBUTCALEND)`
      : `Cita Única con Contador Público ($${payload.feeCop.toLocaleString('es-CO')} COP)`;

  const waMessage = `Hola TRIBUTCALEND, solicito confirmación de mi ${serviceHeader}:\n• Código: ${confirmationCode}\n• Cliente: ${payload.clientName}\n• Correo: ${payload.clientEmail}\n• Canal preferido: ${payload.contactChannel}\n• Fecha y hora: ${payload.dateISO} a las ${payload.timeSlot}\n• Modalidad: ${modalityLabel}\n• Forma de pago: ${isDeferredPayment ? 'Pagar después de ser atendido' : 'Pago anticipado Wompi'}\n• Tema: ${payload.topic}`;
  const waUrl = buildWhatsappUrl(params.adminWhatsappNumber, waMessage);

  return {
    appointment: {
      id: apptId,
      ...payload,
    },
    waUrl,
  };
}

export async function listUserAppointments(
  uid: string
): Promise<AccountantAppointmentRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'appointments'), where('ownerId', '==', uid), limit(25))
    );
    return snap.docs.map((d) => ({
      ...(d.data() as Omit<AccountantAppointmentRecord, 'id'>),
      id: d.id,
    }));
  } catch (error) {
    console.warn('No se pudieron cargar citas del usuario:', error);
    return [];
  }
}

export async function listAllAppointmentsForAdmin(): Promise<
  AccountantAppointmentRecord[]
> {
  try {
    const snap = await getDocs(query(collection(db, 'appointments'), limit(120)));
    return snap.docs.map((d) => ({
      ...(d.data() as Omit<AccountantAppointmentRecord, 'id'>),
      id: d.id,
    }));
  } catch (error) {
    console.warn('No se pudieron listar citas en admin:', error);
    return [];
  }
}

export async function adminUpdateAppointmentStatus(
  appointmentId: string,
  status: AppointmentStatus
): Promise<void> {
  const path = `appointments/${appointmentId}`;
  try {
    await updateDoc(doc(db, 'appointments', appointmentId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminUpdateAppointment(
  appointmentId: string,
  updates: {
    dateISO: string;
    timeSlot: string;
    modality: AppointmentModality;
    status: AppointmentStatus;
    topic: string;
    notes: string;
    paymentStatus?: AppointmentPaymentStatus;
    attendanceStatus?: AppointmentAttendanceStatus;
    meetingLink?: string;
    assignedAccountantId?: string;
    assignedAccountantName?: string;
    accountantCommissionCop?: number;
    accountantPayoutStatus?: 'por_pagar' | 'pagada';
    confirmationEmailSent?: boolean;
  }
): Promise<void> {
  const path = `appointments/${appointmentId}`;
  try {
    const payload: Record<string, unknown> = {
      dateISO: sanitizeBound(updates.dateISO, 20),
      timeSlot: sanitizeBound(updates.timeSlot, 40),
      modality: updates.modality,
      status: updates.status,
      topic: sanitizeBound(updates.topic, 140),
      notes: sanitizeBound(updates.notes, 800),
      updatedAt: serverTimestamp(),
    };
    if (updates.paymentStatus) payload.paymentStatus = updates.paymentStatus;
    if (updates.attendanceStatus) payload.attendanceStatus = updates.attendanceStatus;
    if (typeof updates.meetingLink === 'string') {
      payload.meetingLink = sanitizeBound(updates.meetingLink, 500);
    }
    if (typeof updates.assignedAccountantId === 'string') {
      payload.assignedAccountantId = sanitizeBound(updates.assignedAccountantId, 128);
    }
    if (typeof updates.assignedAccountantName === 'string') {
      payload.assignedAccountantName = sanitizeBound(updates.assignedAccountantName, 120);
    }
    if (typeof updates.accountantCommissionCop === 'number') {
      payload.accountantCommissionCop = Math.max(0, Math.round(updates.accountantCommissionCop));
    }
    if (updates.accountantPayoutStatus) {
      payload.accountantPayoutStatus = updates.accountantPayoutStatus;
    }
    if (typeof updates.confirmationEmailSent === 'boolean') {
      payload.confirmationEmailSent = updates.confirmationEmailSent;
    }
    await updateDoc(doc(db, 'appointments', appointmentId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminDeleteAppointment(appointmentId: string): Promise<void> {
  const path = `appointments/${appointmentId}`;
  try {
    await deleteDoc(doc(db, 'appointments', appointmentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function confirmAppointmentWompiPayment(params: {
  appointmentId: string;
  userProfile: UserProfile;
  transactionId: string;
  reference: string;
  verifiedByWompiApi: boolean;
  amountCop?: number;
  purpose?: 'appointment' | 'renta_prep';
}): Promise<void> {
  const {
    appointmentId,
    userProfile,
    transactionId,
    reference,
    verifiedByWompiApi,
    amountCop,
    purpose,
  } = params;
  const paymentId = `pay_appt_${userProfile.uid.slice(0, 12)}_${Date.now()}`;
  const cleanRef = sanitizeBound(reference || transactionId, 80);

  const batch = writeBatch(db);
  batch.set(doc(db, 'wompiPayments', paymentId), {
    ownerId: userProfile.uid,
    userEmail: sanitizeBound(userProfile.email, 254),
    userName: sanitizeBound(userProfile.displayName, 120),
    reference: cleanRef,
    transactionId: sanitizeBound(transactionId, 120),
    transactionStatus: verifiedByWompiApi ? 'APPROVED' : 'REPORTED',
    purpose: purpose === 'renta_prep' ? 'renta_prep' : 'appointment',
    verifiedByWompiApi,
    planTier: 'premium_annual',
    amountCop: Math.max(0, Math.round(amountCop ?? 75000)),
    source: 'wompi_return',
    status: 'approved',
    createdAt: serverTimestamp(),
  });

  batch.update(doc(db, 'appointments', appointmentId), {
    status: 'confirmada',
    paymentStatus: 'pagada',
    wompiTransactionId: sanitizeBound(transactionId, 120),
    wompiReference: cleanRef,
    paymentVerified: true,
    updatedAt: serverTimestamp(),
  });

  await batch.commit();
}

export async function listExternalAccountants(): Promise<ExternalAccountantRecord[]> {
  const path = 'externalAccountants';
  try {
    const snap = await getDocs(query(collection(db, path), limit(60)));
    return snap.docs.map((d) => ({
      ...(d.data() as Omit<ExternalAccountantRecord, 'id'>),
      id: d.id,
    }));
  } catch (error) {
    console.warn('No se pudieron cargar contadores externos:', error);
    return [];
  }
}

export async function adminSaveExternalAccountant(
  acct: Omit<ExternalAccountantRecord, 'id' | 'ownerAdminUid'> & { id?: string },
  adminUid: string
): Promise<string> {
  const acctId = acct.id || `acct-${Date.now()}`;
  const path = `externalAccountants/${acctId}`;
  const docRef = doc(db, 'externalAccountants', acctId);

  const clean = {
    fullName: sanitizeBound(acct.fullName, 120) || 'Contador Aliado',
    email: sanitizeBound(acct.email || '', 254),
    whatsapp: sanitizeBound(acct.whatsapp || '', 30),
    specialty: sanitizeBound(acct.specialty || 'Renta Personas Naturales', 120),
    commissionPct: Math.min(100, Math.max(0, Math.round(Number(acct.commissionPct) || 0))),
    commissionFixedCop: Math.min(10_000_000, Math.max(0, Math.round(Number(acct.commissionFixedCop) || 0))),
    isActive: acct.isActive !== false,
    notes: sanitizeBound(acct.notes || '', 600),
  };

  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      await setDoc(docRef, {
        ...clean,
        ownerAdminUid: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    }
    return acctId;
  } catch (error) {
    handleFirestoreError(error, acct.id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function adminDeleteExternalAccountant(accountantId: string): Promise<void> {
  const path = `externalAccountants/${accountantId}`;
  try {
    await deleteDoc(doc(db, 'externalAccountants', accountantId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listFaqItems(includeDrafts = false): Promise<FaqEntryRecord[]> {
  const path = 'faqItems';
  try {
    const q = includeDrafts
      ? query(collection(db, path), limit(80))
      : query(collection(db, path), where('isPublished', '==', true), limit(80));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        ...(d.data() as Omit<FaqEntryRecord, 'id'>),
        id: d.id,
      }))
      .sort((a, b) => (a.sortOrder ?? 100) - (b.sortOrder ?? 100));
  } catch (error) {
    console.warn('No se pudieron cargar FAQs remotas:', error);
    return [];
  }
}

export async function adminSaveFaqItem(
  item: Omit<FaqEntryRecord, 'id' | 'authorUid'> & { id?: string },
  adminUid: string
): Promise<string> {
  const faqId = item.id || `faq-${Date.now()}`;
  const path = `faqItems/${faqId}`;
  const docRef = doc(db, 'faqItems', faqId);

  const clean = {
    category: sanitizeBound(item.category || 'General', 60),
    question: sanitizeBound(item.question, 240),
    answer: sanitizeBound(item.answer, 2000),
    imageUrl: sanitizeBound(item.imageUrl || '', 1500),
    videoUrl: sanitizeBound(item.videoUrl || '', 1500),
    sortOrder: Math.min(9999, Math.max(0, Math.round(Number(item.sortOrder) || 10))),
    isPublished: item.isPublished !== false,
  };

  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      await setDoc(docRef, {
        ...clean,
        authorUid: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    }
    return faqId;
  } catch (error) {
    handleFirestoreError(error, item.id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function adminDeleteFaqItem(faqId: string): Promise<void> {
  const path = `faqItems/${faqId}`;
  try {
    await deleteDoc(doc(db, 'faqItems', faqId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listUserWompiPayments(
  uid: string
): Promise<WompiPaymentRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'wompiPayments'), where('ownerId', '==', uid), limit(25))
    );
    return snap.docs.map((d) => ({
      ...(d.data() as Omit<WompiPaymentRecord, 'id'>),
      id: d.id,
    }));
  } catch (error) {
    console.warn('No se pudieron listar pagos Wompi del usuario:', error);
    return [];
  }
}

export async function adminToggleTrial7d(params: {
  adminUid: string;
  targetUser: UserProfile;
  enable: boolean;
  days?: number;
  appUrl: string;
}): Promise<{ expiresAt: string; waUrl: string }> {
  const safeDays = Math.max(1, Math.min(365, Math.round(params.days ?? 7)));
  const nowIso = new Date().toISOString();
  const exp = new Date();
  exp.setDate(exp.getDate() + safeDays);
  const expiresAt = params.enable ? exp.toISOString() : '';

  const batch = writeBatch(db);
  if (params.enable) {
    batch.update(doc(db, 'users', params.targetUser.uid), {
      plan: 'premium',
      isPremium: true,
      subscriptionTier: 'trial_7d',
      subscriptionStartedAt: nowIso,
      trialStartedAt: nowIso,
      subscriptionExpiresAt: expiresAt,
      giftReason: `Prueba ${safeDays} días Cortesía TRIBUTCALEND`,
      giftDays: safeDays,
      giftGrantedAt: nowIso,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(doc(db, 'users', params.targetUser.uid), {
      plan: 'free',
      isPremium: false,
      subscriptionTier: 'free',
      subscriptionExpiresAt: '',
      updatedAt: serverTimestamp(),
    });
  }

  await batch.commit();

  const waUrl = params.enable
    ? buildWhatsappUrl(
        params.targetUser.whatsapp || params.targetUser.phone || '',
        `¡Hola ${params.targetUser.displayName}! TRIBUTCALEND activó tu Prueba gratuita de ${safeDays} días con acceso a las 5 Herramientas Inteligentes de Diagnóstico y Calendario hasta el ${formatDateShortEs(expiresAt)}. Ingresa aquí: ${params.appUrl}`
      )
    : '';
  return { expiresAt, waUrl };
}

export const adminToggleTrial15d = adminToggleTrial7d;

export async function recordUserTelemetry(
  uid: string,
  eventType: 'login' | 'tool_open' | 'pricing_view',
  toolId?: string
): Promise<void> {
  if (!uid || uid === 'local-superadmin-direct') return;
  const payload: Record<string, unknown> = {
    lastActivityAt: new Date().toISOString(),
    updatedAt: serverTimestamp(),
  };
  if (eventType === 'login') {
    payload.loginCount = increment(1);
  } else if (eventType === 'tool_open') {
    payload.toolOpenCount = increment(1);
    if (toolId) payload.lastToolOpened = sanitizeBound(toolId, 80);
  } else if (eventType === 'pricing_view') {
    payload.pricingViewCount = increment(1);
  }
  try {
    await updateDoc(doc(db, 'users', uid), payload);
  } catch {
    // Telemetría silenciosa no bloqueante
  }
}

export async function adminGrantMassGift(params: {
  adminUid: string;
  targetUsers: UserProfile[];
  giftType: 'trial_7d' | 'premium_days';
  days?: number;
  reason: string;
  appUrl: string;
}): Promise<{ updatedCount: number; expiresAt: string }> {
  const safeDays =
    params.giftType === 'trial_7d'
      ? 7
      : Math.max(1, Math.min(365, Math.round(params.days ?? 30)));
  const nowIso = new Date().toISOString();
  const expDate = new Date();
  expDate.setDate(expDate.getDate() + safeDays);
  const expiresAt = expDate.toISOString();
  const expiresLabel = formatDateShortEs(expiresAt);
  const cleanReason =
    sanitizeBound(params.reason, 200) ||
    (params.giftType === 'trial_7d'
      ? 'Regalo masivo Prueba 7 días'
      : `Regalo VIP ${safeDays} días Premium`);

  let updatedCount = 0;
  const targets = params.targetUsers.filter((u) => u.uid && u.role !== 'super_admin');

  // Batch up to 100 operations per commit safely (3 writes per user = max 30 users per batch)
  const chunkSize = 25;
  for (let i = 0; i < targets.length; i += chunkSize) {
    const chunk = targets.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const user of chunk) {
      const userRef = doc(db, 'users', user.uid);
      const tier: SubscriptionTier =
        params.giftType === 'trial_7d'
          ? 'trial_7d'
          : safeDays >= 180
            ? 'premium_annual'
            : 'premium_monthly';
      batch.update(userRef, {
        plan: 'premium',
        isPremium: true,
        subscriptionTier: tier,
        subscriptionStartedAt: nowIso,
        ...(params.giftType === 'trial_7d' ? { trialStartedAt: nowIso } : {}),
        subscriptionExpiresAt: expiresAt,
        giftReason: cleanReason,
        giftDays: safeDays,
        giftGrantedAt: nowIso,
        updatedAt: serverTimestamp(),
      });

      if (user.email && user.email.includes('@')) {
        const mailId = `massgift_${user.uid.slice(0, 12)}_${Date.now()}_${i}`;
        const subj =
          params.giftType === 'trial_7d'
            ? `¡Prueba de ${safeDays} días activada en TRIBUTCALEND!`
            : `¡Regalo VIP activado! ${safeDays} días de acceso Premium en TRIBUTCALEND`;
        const paragraphs = [
          `¡Hola ${user.displayName}! El equipo de TRIBUTCALEND te otorgó un beneficio especial: ${cleanReason}.`,
          params.giftType === 'trial_7d'
            ? `Tu acceso a las 5 herramientas inteligentes de diagnóstico estará activo hasta el ${expiresLabel}.`
            : `Tu acceso completo a DIDU 24/7, calendario DIAN, 5 herramientas inteligentes y checklist maestro estará activo hasta el ${expiresLabel}.`,
        ];
        batch.set(doc(db, 'mail_queue', mailId), {
          to: sanitizeBound(user.email, 254),
          message: {
            subject: sanitizeBound(subj, 200),
            text: sanitizeBound(paragraphs.join('\n'), 8000),
            html: buildBrandedEmailHtml({
              headline: subj,
              paragraphs,
              badgeText: 'REGALO EXCLUSIVO · TRIBUTCALEND',
              ctaLabel: 'Ingresar a TRIBUTCALEND',
              ctaUrl: params.appUrl,
            }).slice(0, 20000),
          },
          templateType: 'premium_activated' as NotificationTemplateType,
          targetUid: user.uid,
          status: 'queued',
          createdBy: params.adminUid,
          createdAt: serverTimestamp(),
        });
      }
      updatedCount += 1;
    }
    await batch.commit();
  }

  return { updatedCount, expiresAt };
}

export async function adminFindClientByNitAndAttachDeclaration(params: {
  adminUid: string;
  users: UserProfile[];
  nitOrDocument: string;
  year: number;
  formCode: string;
  formNumber: string;
  title: string;
  filingDate: string;
  balanceType: 'pago' | 'saldo_favor' | 'cero';
  amountCop: number;
  file?: File | null;
  appUrl: string;
}): Promise<{
  matchedUser: UserProfile;
  declaration: DeclarationEntry;
  waUrl: string;
}> {
  const cleanDigits = params.nitOrDocument.replace(/[^0-9]/g, '');
  if (cleanDigits.length < 4) {
    throw new Error('Ingresa al menos 4 dígitos de la cédula o NIT del cliente para emparejar.');
  }

  const matched = params.users.find((u) => {
    const docDigits = (u.documentNumber || '').replace(/[^0-9]/g, '');
    return (
      docDigits === cleanDigits ||
      (docDigits.length >= 6 && (cleanDigits.startsWith(docDigits) || docDigits.startsWith(cleanDigits)))
    );
  });

  if (!matched) {
    throw new Error(`No encontramos un usuario registrado cuyo NIT o Cédula coincida con ${cleanDigits}.`);
  }

  let pdfUrl = '';
  let storagePath = '';
  if (params.file) {
    try {
      const uploaded = await uploadVaultFileToStorage(
        matched.uid,
        `folders/${params.year}/03_declaraciones_490`,
        params.file
      );
      pdfUrl = uploaded.url;
      storagePath = uploaded.storagePath;
    } catch (err) {
      console.warn('Fallback metadata para declaración archivada por Admin:', err);
    }
  }

  const decl: DeclarationEntry = {
    id: `decl-${params.year}-${Date.now()}`,
    formCode: sanitizeBound(params.formCode || 'Declaración de Renta PN', 60),
    formNumber: sanitizeBound(params.formNumber || '', 50),
    title:
      sanitizeBound(params.title, 140) ||
      `Declaración ${params.formCode} AG ${params.year}`,
    periodLabel: `Año Gravable ${params.year}`,
    filingDate: sanitizeBound(params.filingDate || new Date().toISOString().slice(0, 10), 30),
    amountCop: Math.max(0, Math.round(params.amountCop || 0)),
    balanceType: params.balanceType,
    status: 'Presentada',
    subfolder: '03_declaraciones_490',
    receiptPdfName: params.file ? sanitizeBound(params.file.name, 180) : undefined,
    receiptPdfUrl: pdfUrl || undefined,
    receiptStoragePath: storagePath || undefined,
    uploadedByRole: 'admin',
    uploadedAt: new Date().toISOString(),
  };

  await adminAttachClientDeclaration(matched.uid, params.year, decl, params.adminUid);

  const mailId = `decl_notice_${matched.uid.slice(0, 12)}_${Date.now()}`;
  const subject = `Tu ${decl.formCode} (AG ${params.year}) ya está archivada en TRIBUTCALEND`;
  const lines = [
    `Hola ${matched.displayName}, el equipo tributario de TRIBUTCALEND cargó oficialmente tu declaración en la Subcarpeta 03 del Año Gravable ${params.year}.`,
    `• Formulario: ${decl.formCode}${decl.formNumber ? ` N.º ${decl.formNumber}` : ''}`,
    `• Estado en calendario DIAN: Cumplida (${decl.filingDate})`,
    `Ingresa a tu Bóveda Documental para descargar tu PDF: ${params.appUrl}`,
  ];

  try {
    if (matched.email && matched.email.includes('@')) {
      await setDoc(doc(db, 'mail_queue', mailId), {
        to: sanitizeBound(matched.email, 254),
        message: {
          subject: sanitizeBound(subject, 200),
          text: sanitizeBound(lines.join('\n'), 8000),
          html: buildBrandedEmailHtml({
            headline: subject,
            paragraphs: lines,
            badgeText: `BÓVEDA ${params.year} · DECLARACIÓN CUMPLIDA`,
            ctaLabel: 'Ver en mi Bóveda Documental',
            ctaUrl: params.appUrl,
          }).slice(0, 20000),
        },
        templateType: 'deadline_alert' as NotificationTemplateType,
        targetUid: matched.uid,
        status: 'queued',
        createdBy: params.adminUid,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    console.warn('No se pudo encolar notificación de declaración archivada:', err);
  }

  const waUrl = buildWhatsappUrl(
    matched.whatsapp || matched.phone || '',
    `Hola ${matched.displayName}, TRIBUTCALEND archivó tu ${decl.formCode} (AG ${params.year}) en tu Bóveda (Subcarpeta 03) y marcó tu obligación como Cumplida. Consúltala en: ${params.appUrl}`
  );

  return { matchedUser: matched, declaration: decl, waUrl };
}

export async function saveDiagnosticAuditRecord(params: {
  actorUid: string;
  actorEmail: string;
  overallStatus: 'healthy' | 'repaired' | 'attention';
  summary: string;
  steps: DiagnosticAuditStep[];
}): Promise<string> {
  const auditId = `diag_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const cleanSteps = (params.steps || []).slice(0, 12).map((s) => ({
    stepNumber: Math.round(s.stepNumber),
    title: sanitizeBound(s.title, 120),
    status: s.status,
    finding: sanitizeBound(s.finding, 300),
    remediationApplied: sanitizeBound(s.remediationApplied, 300),
    durationMs: Math.max(0, Math.round(s.durationMs || 0)),
  }));

  try {
    await setDoc(doc(db, 'diagnosticAudits', auditId), {
      actorUid: sanitizeBound(params.actorUid || 'admin', 128),
      actorEmail: sanitizeBound(params.actorEmail || ADMIN_EMAIL, 254),
      overallStatus: params.overallStatus,
      summary: sanitizeBound(params.summary, 500),
      stepsCount: cleanSteps.length,
      steps: cleanSteps,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('No se pudo guardar auditoría diagnóstica en Firestore:', err);
  }
  return auditId;
}

export async function listDiagnosticAuditRecords(
  maxCount = 15
): Promise<DiagnosticAuditRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'diagnosticAudits'), orderBy('createdAt', 'desc'), limit(maxCount))
    );
    return snap.docs.map((d) => ({
      ...(d.data() as Omit<DiagnosticAuditRecord, 'id'>),
      id: d.id,
    }));
  } catch (err) {
    console.warn('No se pudo listar diagnosticAudits:', err);
    return [];
  }
}

/* ============================================================================
   MOTORES REALES EXCLUSIVOS SUPER ADMIN & AUDITORÍA DE NOTIFICACIONES
   ============================================================================ */

const ADMIN_ENGINES_LS_KEY = 'tc_admin_engines_config';
const NOTIFICATION_AUDIT_LS_KEY = 'tc_admin_notification_audit_logs';

export const DEFAULT_ESCALATING_ALERT_RULES = [
  {
    id: 'esc-180d',
    label: 'Preventivo 180 días antes (Alistamiento inicial)',
    daysBefore: 180,
    frequency: 'una_vez' as const,
    channels: ['email', 'bell'] as ('email' | 'whatsapp' | 'bell')[],
    active: true,
  },
  {
    id: 'esc-60d',
    label: 'Planeación estratégica 60 días antes (Semanal)',
    daysBefore: 60,
    frequency: 'semanal' as const,
    channels: ['email', 'whatsapp', 'bell'] as ('email' | 'whatsapp' | 'bell')[],
    active: true,
  },
  {
    id: 'esc-15d',
    label: 'Alta prioridad 15 días antes (Diario)',
    daysBefore: 15,
    frequency: 'diario' as const,
    channels: ['email', 'whatsapp', 'bell'] as ('email' | 'whatsapp' | 'bell')[],
    active: true,
  },
  {
    id: 'esc-0d',
    label: 'Día del vencimiento DIAN (Cada 4 horas)',
    daysBefore: 0,
    frequency: 'cada_4h' as const,
    channels: ['email', 'whatsapp', 'bell'] as ('email' | 'whatsapp' | 'bell')[],
    active: true,
  },
];

export const DEFAULT_ADMIN_ENGINE_SETTINGS: AdminEngineSettings = {
  appsScriptUrl:
    'https://script.google.com/macros/s/AKfycbydktPKLOZR_KVLruSBt4gjPgAZ2PGAE8cxHGPQsuP1LBGazy97impqjZNeNaU7Hn6L9A/exec',
  appsScriptSecretToken: 'TRIBUTCALEND_2026_PROD_KEY',
  operatingMode: 'production',
  adminGeminiModel: 'gemini-2.5-flash',
  whatsappDispatchMode: 'direct_wame',
  whatsappApiProvider: 'meta_cloud',
  whatsappApiToken: '',
  whatsappPhoneNumberId: '',
  whatsappAccountSid: '',
  whatsappFromNumber: '573004267449',
  whatsappClientTemplate:
    'Hola {{nombre}} 👋, te saludamos desde TRIBUTCALEND. Tu próximo vencimiento DIAN ({{obligacion}}) para los dígitos {{nit_digitos}} es el {{fecha_vencimiento}}. Revisa tu panel: {{link_app}}',
  escalatingAlertRules: DEFAULT_ESCALATING_ALERT_RULES,
  alegraEmail: '',
  alegraApiToken: '',
  alegraSandbox: false,
  alegraItemId: '',
  alegraDefaultTaxId: '',
};

export async function getAdminEngineSettings(): Promise<AdminEngineSettings> {
  let localData: Partial<AdminEngineSettings> = {};
  try {
    if (typeof window !== 'undefined') {
      const raw = window.localStorage.getItem(ADMIN_ENGINES_LS_KEY);
      if (raw) {
        localData = JSON.parse(raw) as Partial<AdminEngineSettings>;
      }
    }
  } catch {
    // ignore storage parse issue
  }

  if (auth.currentUser) {
    try {
      const snap = await getDoc(doc(db, 'adminEngineSettings', 'primary'));
      if (snap.exists()) {
        const remote = snap.data() as Partial<AdminEngineSettings>;
        const merged: AdminEngineSettings = {
          ...DEFAULT_ADMIN_ENGINE_SETTINGS,
          ...localData,
          ...remote,
          appsScriptSecretToken:
            remote.appsScriptSecretToken ||
            localData.appsScriptSecretToken ||
            DEFAULT_ADMIN_ENGINE_SETTINGS.appsScriptSecretToken,
          operatingMode:
            (remote.operatingMode || localData.operatingMode) === 'test'
              ? 'test'
              : 'production',
          escalatingAlertRules:
            Array.isArray(remote.escalatingAlertRules) && remote.escalatingAlertRules.length > 0
              ? remote.escalatingAlertRules
              : Array.isArray(localData.escalatingAlertRules) && localData.escalatingAlertRules.length > 0
                ? localData.escalatingAlertRules
                : DEFAULT_ESCALATING_ALERT_RULES,
        };
        try {
          if (typeof window !== 'undefined') {
            window.localStorage.setItem(ADMIN_ENGINES_LS_KEY, JSON.stringify(merged));
          }
        } catch {
          // ignore
        }
        return merged;
      }
    } catch {
      // Fallback to localStorage if Firestore rules / offline
    }
  }

  return {
    ...DEFAULT_ADMIN_ENGINE_SETTINGS,
    ...localData,
    appsScriptSecretToken:
      localData.appsScriptSecretToken || DEFAULT_ADMIN_ENGINE_SETTINGS.appsScriptSecretToken,
    operatingMode: localData.operatingMode === 'test' ? 'test' : 'production',
    escalatingAlertRules:
      Array.isArray(localData.escalatingAlertRules) && localData.escalatingAlertRules.length > 0
        ? localData.escalatingAlertRules
        : DEFAULT_ESCALATING_ALERT_RULES,
  };
}

export async function saveAdminEngineSettings(
  settings: AdminEngineSettings,
  adminUid: string
): Promise<AdminEngineSettings> {
  const cleanRules = Array.isArray(settings.escalatingAlertRules)
    ? settings.escalatingAlertRules.slice(0, 12).map((r, i) => ({
        id: sanitizeBound(r.id || `esc-${i}`, 40),
        label: sanitizeBound(r.label || 'Regla de alerta', 140),
        daysBefore: Math.max(-30, Math.min(365, Math.round(Number(r.daysBefore) || 0))),
        frequency: (['una_vez', 'semanal', 'diario', 'cada_4h'].includes(r.frequency)
          ? r.frequency
          : 'diario') as 'una_vez' | 'semanal' | 'diario' | 'cada_4h',
        channels: (Array.isArray(r.channels) ? r.channels : ['email']).filter((c) =>
          ['email', 'whatsapp', 'bell'].includes(c)
        ) as ('email' | 'whatsapp' | 'bell')[],
        active: r.active !== false,
      }))
    : DEFAULT_ESCALATING_ALERT_RULES;

  const clean: AdminEngineSettings = {
    appsScriptUrl:
      sanitizeBound(settings.appsScriptUrl, 500) ||
      DEFAULT_ADMIN_ENGINE_SETTINGS.appsScriptUrl,
    appsScriptSecretToken:
      sanitizeBound(settings.appsScriptSecretToken || '', 250) ||
      DEFAULT_ADMIN_ENGINE_SETTINGS.appsScriptSecretToken,
    operatingMode: settings.operatingMode === 'test' ? 'test' : 'production',
    adminGeminiModel: (
      ['gemini-2.5-pro', 'gemini-2.5-flash', 'gemini-4-hydrogen', 'gemini-3.1-flash-lite'].includes(
        settings.adminGeminiModel
      )
        ? settings.adminGeminiModel
        : 'gemini-2.5-flash'
    ) as AdminGeminiModelId,
    whatsappDispatchMode: (settings.whatsappDispatchMode === 'api_auto'
      ? 'api_auto'
      : 'direct_wame') as WhatsappDispatchMode,
    whatsappApiProvider: (
      ['meta_cloud', 'twilio', 'callmebot'].includes(settings.whatsappApiProvider)
        ? settings.whatsappApiProvider
        : 'meta_cloud'
    ) as WhatsappApiProvider,
    whatsappApiToken: sanitizeBound(settings.whatsappApiToken || '', 500),
    whatsappPhoneNumberId: sanitizeBound(settings.whatsappPhoneNumberId || '', 120),
    whatsappAccountSid: sanitizeBound(settings.whatsappAccountSid || '', 120),
    whatsappFromNumber: sanitizeBound(settings.whatsappFromNumber || '573004267449', 40),
    whatsappClientTemplate:
      sanitizeBound(settings.whatsappClientTemplate || '', 1500) ||
      DEFAULT_ADMIN_ENGINE_SETTINGS.whatsappClientTemplate,
    escalatingAlertRules: cleanRules,
    alegraEmail: sanitizeBound(settings.alegraEmail || '', 254),
    alegraApiToken: sanitizeBound(settings.alegraApiToken || '', 500),
    alegraSandbox: Boolean(settings.alegraSandbox),
    alegraItemId: sanitizeBound(settings.alegraItemId || '', 60),
    alegraDefaultTaxId: sanitizeBound(settings.alegraDefaultTaxId || '', 40),
    updatedAt: new Date().toISOString(),
  };

  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(ADMIN_ENGINES_LS_KEY, JSON.stringify(clean));
    }
  } catch {
    // ignore
  }

  if (auth.currentUser) {
    try {
      const ref = doc(db, 'adminEngineSettings', 'primary');
      const snap = await getDoc(ref);
      const payload = {
        appsScriptUrl: clean.appsScriptUrl,
        appsScriptSecretToken: clean.appsScriptSecretToken,
        operatingMode: clean.operatingMode,
        adminGeminiModel: clean.adminGeminiModel,
        whatsappDispatchMode: clean.whatsappDispatchMode,
        whatsappApiProvider: clean.whatsappApiProvider,
        whatsappApiToken: clean.whatsappApiToken,
        whatsappPhoneNumberId: clean.whatsappPhoneNumberId,
        whatsappAccountSid: clean.whatsappAccountSid,
        whatsappFromNumber: clean.whatsappFromNumber,
        whatsappClientTemplate: clean.whatsappClientTemplate,
        escalatingAlertRules: clean.escalatingAlertRules,
        alegraEmail: clean.alegraEmail || '',
        alegraApiToken: clean.alegraApiToken || '',
        alegraSandbox: Boolean(clean.alegraSandbox),
        alegraItemId: clean.alegraItemId || '',
        alegraDefaultTaxId: clean.alegraDefaultTaxId || '',
        updatedBy: sanitizeBound(auth.currentUser.uid || adminUid || 'admin', 128),
      };
      if (!snap.exists()) {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      console.warn('Configuración de motores guardada en almacenamiento local (sync Firestore pendiente):', err);
    }
  }

  return clean;
}

export async function logNotificationAuditEvent(
  entry: Omit<NotificationAuditLogRecord, 'id' | 'createdAtIso' | 'createdAt' | 'actorUid'>,
  adminUid: string
): Promise<NotificationAuditLogRecord> {
  const id = `naud_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const nowIso = new Date().toISOString();
  const clean: NotificationAuditLogRecord = {
    id,
    channel: entry.channel === 'whatsapp' ? 'whatsapp' : 'email',
    dispatchType:
      entry.dispatchType === 'automatic' || entry.dispatchType === 'test'
        ? entry.dispatchType
        : 'manual',
    status:
      entry.status === 'programado' || entry.status === 'error'
        ? entry.status
        : 'entregado',
    eventType: sanitizeBound(entry.eventType || 'manual_dispatch', 60) || 'manual_dispatch',
    recipientName: sanitizeBound(entry.recipientName || 'Destinatario', 120),
    recipientTarget: sanitizeBound(entry.recipientTarget || 'didu0428@gmail.com', 254) || 'didu0428@gmail.com',
    subject: sanitizeBound(entry.subject || 'Notificación TRIBUTCALEND', 200),
    bodyPreview: sanitizeBound(entry.bodyPreview || '', 3000),
    htmlBody: sanitizeBound(entry.htmlBody || '', 20000),
    whatsappMessage: sanitizeBound(entry.whatsappMessage || '', 3000),
    waUrl: sanitizeBound(entry.waUrl || '', 4000),
    providerDetail: sanitizeBound(entry.providerDetail || 'Apps Script / SMTP', 600),
    actorUid: sanitizeBound(auth.currentUser?.uid || adminUid || 'admin', 128),
    createdAtIso: nowIso,
  };

  try {
    if (typeof window !== 'undefined') {
      const raw = window.localStorage.getItem(NOTIFICATION_AUDIT_LS_KEY);
      const existingList = raw ? (JSON.parse(raw) as NotificationAuditLogRecord[]) : [];
      const nextList = [clean, ...existingList].slice(0, 120);
      window.localStorage.setItem(NOTIFICATION_AUDIT_LS_KEY, JSON.stringify(nextList));
    }
  } catch {
    // ignore
  }

  if (auth.currentUser) {
    try {
      await setDoc(doc(db, 'notificationAuditLogs', id), {
        channel: clean.channel,
        dispatchType: clean.dispatchType,
        status: clean.status,
        eventType: clean.eventType,
        recipientName: clean.recipientName,
        recipientTarget: clean.recipientTarget,
        subject: clean.subject,
        bodyPreview: clean.bodyPreview,
        htmlBody: clean.htmlBody || '',
        whatsappMessage: clean.whatsappMessage || '',
        waUrl: clean.waUrl || '',
        providerDetail: clean.providerDetail,
        actorUid: auth.currentUser.uid,
        createdAtIso: clean.createdAtIso,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn('Registro de auditoría guardado localmente:', err);
    }
  }

  return clean;
}

export async function listNotificationAuditLogs(
  maxCount = 80
): Promise<NotificationAuditLogRecord[]> {
  let localItems: NotificationAuditLogRecord[] = [];
  try {
    if (typeof window !== 'undefined') {
      const raw = window.localStorage.getItem(NOTIFICATION_AUDIT_LS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as NotificationAuditLogRecord[];
        if (Array.isArray(parsed)) {
          localItems = parsed;
        }
      }
    }
  } catch {
    // ignore
  }

  if (auth.currentUser) {
    try {
      const snap = await getDocs(
        query(collection(db, 'notificationAuditLogs'), orderBy('createdAt', 'desc'), limit(maxCount))
      );
      const remoteItems = snap.docs.map((d) => ({
        ...(d.data() as Omit<NotificationAuditLogRecord, 'id'>),
        id: d.id,
      }));
      const mergedMap = new Map<string, NotificationAuditLogRecord>();
      for (const item of [...remoteItems, ...localItems]) {
        if (!mergedMap.has(item.id)) {
          mergedMap.set(item.id, item);
        }
      }
      return Array.from(mergedMap.values())
        .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''))
        .slice(0, maxCount);
    } catch {
      // Fallback to localStorage
    }
  }

  return localItems.slice(0, maxCount);
}

/* ============================================================================
   BONOS, REGALOS, WEBINARS Y FACTURACIÓN ELECTRÓNICA ALEGRA
   ============================================================================ */

export async function listPromoVouchers(): Promise<PromoVoucherRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'promoVouchers'), limit(80)));
    return snap.docs.map((d) => ({
      ...(d.data() as Omit<PromoVoucherRecord, 'id'>),
      id: d.id,
    }));
  } catch (error) {
    console.warn('No se pudieron cargar bonos promocionales:', error);
    return [];
  }
}

export async function adminSavePromoVoucher(
  voucher: Omit<PromoVoucherRecord, 'id' | 'ownerAdminUid'> & { id?: string },
  adminUid: string
): Promise<string> {
  const voucherId = voucher.id || `voucher-${Date.now()}`;
  const path = `promoVouchers/${voucherId}`;
  const docRef = doc(db, 'promoVouchers', voucherId);
  const clean = {
    code: sanitizeBound(voucher.code.toUpperCase(), 30) || `TC-${Date.now().toString().slice(-5)}`,
    title: sanitizeBound(voucher.title, 120) || 'Bono Promocional TRIBUTCALEND',
    kind: (['discount_pct', 'discount_cop', 'free_days', 'free_consult'].includes(voucher.kind)
      ? voucher.kind
      : 'discount_pct') as PromoVoucherKind,
    valueNumber: Math.max(0, Math.min(10000000, Math.round(Number(voucher.valueNumber) || 0))),
    appliesTo: (['all', 'monthly', 'annual', 'appointment', 'renta_prep'].includes(voucher.appliesTo)
      ? voucher.appliesTo
      : 'all') as PromoVoucherRecord['appliesTo'],
    targetEmail: sanitizeBound(voucher.targetEmail || '', 254),
    isActive: voucher.isActive !== false,
    expiresAt: sanitizeBound(voucher.expiresAt || '', 30),
    notes: sanitizeBound(voucher.notes || '', 400),
  };

  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      await setDoc(docRef, {
        ...clean,
        ownerAdminUid: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    }
    return voucherId;
  } catch (error) {
    handleFirestoreError(error, voucher.id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function adminDeletePromoVoucher(voucherId: string): Promise<void> {
  const path = `promoVouchers/${voucherId}`;
  try {
    await deleteDoc(doc(db, 'promoVouchers', voucherId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listWebinarEvents(includeUnpublished = false): Promise<WebinarEventRecord[]> {
  try {
    const q = includeUnpublished
      ? query(collection(db, 'webinarEvents'), limit(40))
      : query(collection(db, 'webinarEvents'), where('isPublished', '==', true), limit(40));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      ...(d.data() as Omit<WebinarEventRecord, 'id'>),
      id: d.id,
    }));
  } catch (error) {
    console.warn('No se pudieron cargar webinars:', error);
    return [];
  }
}

export async function adminSaveWebinarEvent(
  webinar: Omit<WebinarEventRecord, 'id' | 'ownerAdminUid'> & { id?: string },
  adminUid: string
): Promise<string> {
  const webinarId = webinar.id || `webinar-${Date.now()}`;
  const path = `webinarEvents/${webinarId}`;
  const docRef = doc(db, 'webinarEvents', webinarId);
  const clean = {
    title: sanitizeBound(webinar.title, 160) || 'Webinar Tributario Personas Naturales',
    dateISO: sanitizeBound(webinar.dateISO, 20),
    timeLabel: sanitizeBound(webinar.timeLabel, 40) || '7:00 PM',
    meetUrl: sanitizeBound(webinar.meetUrl || '', 500),
    pdfGuideUrl: sanitizeBound(webinar.pdfGuideUrl || '', 1500),
    description: sanitizeBound(webinar.description || '', 1000),
    targetSegment: sanitizeBound(webinar.targetSegment || 'Todos', 60),
    isPublished: webinar.isPublished !== false,
  };

  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      await setDoc(docRef, {
        ...clean,
        ownerAdminUid: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    }
    return webinarId;
  } catch (error) {
    handleFirestoreError(error, webinar.id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function adminDeleteWebinarEvent(webinarId: string): Promise<void> {
  const path = `webinarEvents/${webinarId}`;
  try {
    await deleteDoc(doc(db, 'webinarEvents', webinarId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listAlegraInvoices(): Promise<AlegraInvoiceRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'alegraInvoices'), limit(100)));
    return snap.docs.map((d) => ({
      ...(d.data() as Omit<AlegraInvoiceRecord, 'id'>),
      id: d.id,
    }));
  } catch (error) {
    console.warn('No se pudieron cargar facturas electrónicas Alegra:', error);
    return [];
  }
}

export async function adminSaveAlegraInvoiceRecord(
  inv: Omit<AlegraInvoiceRecord, 'id' | 'ownerAdminUid'> & { id?: string },
  adminUid: string
): Promise<string> {
  const invoiceId = inv.id || `alegra-${Date.now()}`;
  const path = `alegraInvoices/${invoiceId}`;
  const docRef = doc(db, 'alegraInvoices', invoiceId);
  const clean = {
    alegraInvoiceId: sanitizeBound(inv.alegraInvoiceId, 60),
    invoiceNumber: sanitizeBound(inv.invoiceNumber || '', 60),
    cufe: sanitizeBound(inv.cufe || '', 160),
    clientUid: sanitizeBound(inv.clientUid || '', 128),
    clientName: sanitizeBound(inv.clientName, 120) || 'Cliente TRIBUTCALEND',
    clientEmail: sanitizeBound(inv.clientEmail || '', 254),
    clientDocument: sanitizeBound(inv.clientDocument || '', 30),
    concept: sanitizeBound(inv.concept, 200) || 'Servicio Tributario TRIBUTCALEND',
    amountCop: Math.max(0, Math.round(Number(inv.amountCop) || 0)),
    status: (['emitida', 'anulada_nota_credito', 'borrador'].includes(inv.status)
      ? inv.status
      : 'emitida') as AlegraInvoiceRecord['status'],
    pdfUrl: sanitizeBound(inv.pdfUrl || '', 1500),
    xmlUrl: sanitizeBound(inv.xmlUrl || '', 1500),
    creditNoteId: sanitizeBound(inv.creditNoteId || '', 60),
  };

  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      await setDoc(docRef, {
        ...clean,
        ownerAdminUid: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    }
    return invoiceId;
  } catch (error) {
    handleFirestoreError(error, inv.id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

/* ============================================================================
   CICLO AUTOMÁTICO PRUEBA 7 DÍAS, DÉBITO AUTOMÁTICO, CANCELACIÓN Y AÑO DECLARADO
   ============================================================================ */

export async function activateTrial7dOnCompleteProfile(params: {
  userProfile: UserProfile;
  fiscalProfile: FiscalProfile;
  profileCompletionPct: number;
  appUrl: string;
}): Promise<{ activated: boolean; updatedProfile: UserProfile | null; waUrl: string }> {
  const { userProfile, fiscalProfile, profileCompletionPct, appUrl } = params;
  const docClean = (fiscalProfile.documentNumber || '').replace(/[^0-9A-Za-z]/g, '');
  const waCheck = normalizeColombianWhatsapp(fiscalProfile.whatsapp || userProfile.whatsapp || '');
  const emailOk = Boolean((userProfile.email || fiscalProfile.email || '').includes('@'));
  const eligible =
    userProfile.plan === 'free' &&
    !userProfile.trialStartedAt &&
    docClean.length >= 5 &&
    waCheck.valid &&
    emailOk;

  const updated = await syncFiscalProfileToFirestore(userProfile.uid, fiscalProfile, profileCompletionPct);
  if (!eligible) {
    return { activated: false, updatedProfile: updated, waUrl: '' };
  }

  const nowIso = new Date().toISOString();
  const exp = new Date();
  exp.setDate(exp.getDate() + 7);
  const expiresAt = exp.toISOString();

  try {
    await updateDoc(doc(db, 'users', userProfile.uid), {
      plan: 'premium',
      isPremium: true,
      subscriptionTier: 'trial_7d',
      trialStartedAt: nowIso,
      trialAutoActivatedAt: nowIso,
      subscriptionStartedAt: nowIso,
      subscriptionExpiresAt: expiresAt,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('No se pudo auto-activar prueba 7d en Firestore:', err);
    return { activated: false, updatedProfile: updated, waUrl: '' };
  }

  const globalCfg = await getAppGlobalConfig().catch(() => DEFAULT_APP_GLOBAL_CONFIG);
  const tpl = globalCfg.emailTemplates || DEFAULT_APP_GLOBAL_CONFIG.emailTemplates!;
  const waTpl = globalCfg.whatsappTemplates || DEFAULT_APP_GLOBAL_CONFIG.whatsappTemplates!;
  const vars = {
    nombre: fiscalProfile.fullName || userProfile.displayName,
    correo: userProfile.email,
    nit_digitos: fiscalProfile.lastNitDigits || '00',
    fecha_vencimiento: formatDateShortEs(expiresAt),
  };

  const subject = applyEmailTemplate(tpl.welcomeSubject, vars);
  const bodyLines = applyEmailTemplate(tpl.welcomeBody, vars)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const waText = applyEmailTemplate(waTpl.welcome, vars);
  const waUrl = buildWhatsappUrl(waCheck.e164, waText);

  try {
    await setDoc(doc(db, 'mail_queue', `trial7d_${userProfile.uid}`), {
      to: sanitizeBound(userProfile.email, 254),
      message: {
        subject: sanitizeBound(subject, 200),
        text: sanitizeBound(bodyLines.join('\n\n'), 8000),
        html: buildBrandedEmailHtml({
          headline: subject,
          paragraphs: bodyLines,
          badgeText: 'PRUEBA GRATUITA 7 DÍAS ACTIVADA',
          ctaLabel: 'Explorar TRIBUTCALEND Premium',
          ctaUrl: appUrl,
        }).slice(0, 20000),
      },
      templateType: 'welcome' as NotificationTemplateType,
      targetUid: userProfile.uid,
      status: 'queued',
      createdBy: userProfile.uid,
      createdAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'whatsapp_notifications', `trial7d_wa_${userProfile.uid}`), {
      targetUid: userProfile.uid,
      recipientName: sanitizeBound(vars.nombre, 120),
      whatsappNumber: waCheck.e164,
      templateType: 'welcome' as NotificationTemplateType,
      messageText: sanitizeBound(waText, 3000),
      waUrl,
      status: 'pending',
      createdBy: userProfile.uid,
      createdAt: serverTimestamp(),
    });
  } catch {
    // non-blocking queue
  }

  // Trigger real server dispatch silently when configured
  void fetch('/api/automation/dispatch-event', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      eventType: 'welcome_trial_7d',
      dispatchType: 'automatic',
      toEmail: userProfile.email,
      toName: vars.nombre,
      whatsappNumber: waCheck.e164,
      subject,
      textBody: bodyLines.join('\n\n'),
      whatsappMessage: waText,
    }),
  }).catch(() => {});

  const refreshed = await getUserProfile(userProfile.uid).catch(() => updated);
  return { activated: true, updatedProfile: refreshed, waUrl };
}

export async function enforceTrialExpirationIfNeeded(
  userProfile: UserProfile,
  appUrl = 'https://tributcalend.app'
): Promise<UserProfile> {
  const isPaidOrTrial =
    (userProfile.plan === 'premium' || userProfile.isPremium) &&
    userProfile.subscriptionTier &&
    userProfile.subscriptionTier !== 'free' &&
    Boolean(userProfile.subscriptionExpiresAt);

  if (!isPaidOrTrial || !userProfile.subscriptionExpiresAt) {
    return userProfile;
  }

  const expTime = new Date(userProfile.subscriptionExpiresAt).getTime();
  if (Number.isNaN(expTime)) return userProfile;

  const nowMs = Date.now();
  const remainingDays = Math.ceil((expTime - nowMs) / (1000 * 60 * 60 * 24));
  const expDateKey = userProfile.subscriptionExpiresAt.slice(0, 10).replace(/[^0-9]/g, '');
  const expFormatted = formatDateShortEs(userProfile.subscriptionExpiresAt);

  // 1) Recordatorio automático de renovación cuando faltan entre 1 y 5 días
  if (remainingDays >= 1 && remainingDays <= 5) {
    const remindMailId = `renew_${userProfile.uid.slice(0, 24)}_${expDateKey}`;
    try {
      const mRef = doc(db, 'mail_queue', remindMailId);
      const mSnap = await getDoc(mRef);
      if (!mSnap.exists() && userProfile.email && userProfile.notifyEmail !== false) {
        const subject = `[ALERTA TRIBUTARIA] Tu suscripción TRIBUTCALEND vence en ${remainingDays} día(s)`;
        const paragraphs = [
          `Hola ${userProfile.displayName}, tu plan actual (${userProfile.subscriptionTier === 'trial_7d' ? 'Prueba 7 Días' : 'Plan Premium'}) vence el ${expFormatted}.`,
          'Renueva a tiempo para mantener activas tus alertas automáticas por Correo y WhatsApp, tu Esfera Líquida DIAN y tu bóveda de Declaraciones.',
          `Renueva aquí en un clic: ${appUrl}`,
        ];
        await setDoc(mRef, {
          to: sanitizeBound(userProfile.email, 254),
          message: {
            subject: sanitizeBound(subject, 200),
            text: sanitizeBound(paragraphs.join('\n\n'), 8000),
            html: buildBrandedEmailHtml({
              headline: subject,
              paragraphs,
              badgeText: '[RENOVACIÓN PREMIUM] · TRIBUTCALEND',
              ctaLabel: 'Renovar mi Plan Premium',
              ctaUrl: appUrl,
            }).slice(0, 20000),
          },
          templateType: 'renewal_reminder' as NotificationTemplateType,
          targetUid: userProfile.uid,
          status: 'queued',
          createdBy: userProfile.uid,
          createdAt: serverTimestamp(),
        });
      }
      const waCheck = normalizeColombianWhatsapp(userProfile.whatsapp || userProfile.phone || '');
      if (waCheck.valid && userProfile.notifyWhatsapp) {
        const wRef = doc(db, 'whatsapp_notifications', `wa_${remindMailId}`);
        const wSnap = await getDoc(wRef);
        if (!wSnap.exists()) {
          const waText = `[ALERTA TRIBUTARIA] Hola ${userProfile.displayName}, tu plan TRIBUTCALEND vence en ${remainingDays} día(s) (${expFormatted}). Renueva aquí para conservar tus alertas automáticas: ${appUrl}`;
          await setDoc(wRef, {
            targetUid: userProfile.uid,
            recipientName: sanitizeBound(userProfile.displayName, 120),
            whatsappNumber: waCheck.e164,
            templateType: 'renewal_reminder' as NotificationTemplateType,
            messageText: sanitizeBound(waText, 3000),
            waUrl: buildWhatsappUrl(waCheck.e164, waText),
            status: 'pending',
            createdBy: userProfile.uid,
            createdAt: serverTimestamp(),
          });
        }
      }
    } catch {
      // No bloquear carga por recordatorio
    }
    return userProfile;
  }

  // 2) Suspensión automática inmediata si ya expiró la fecha de vigencia (preservando 100% los datos del usuario)
  if (nowMs > expTime) {
    const suspendedAt = new Date().toISOString();
    try {
      await updateDoc(doc(db, 'users', userProfile.uid), {
        plan: 'free',
        isPremium: false,
        subscriptionTier: 'free',
        autoDebitEnabled: false,
        subscriptionSuspendedAt: suspendedAt,
        updatedAt: serverTimestamp(),
      });

      // Encolar aviso automático de suspensión con enlace de reactivación
      const suspId = `susp_${userProfile.uid.slice(0, 24)}_${expDateKey}`;
      if (userProfile.email && userProfile.notifyEmail !== false) {
        const sRef = doc(db, 'mail_queue', suspId);
        const sSnap = await getDoc(sRef);
        if (!sSnap.exists()) {
          const subject = '[ALERTA TRIBUTARIA] Tus beneficios Premium fueron suspendidos por vencimiento de vigencia';
          const paragraphs = [
            `Hola ${userProfile.displayName}, tu vigencia anterior expiró el ${expFormatted} y tus beneficios Premium fueron suspendidos automáticamente.`,
            'Tranquilo: todos tus datos personales, carpetas AG y declaraciones guardadas permanecen 100% intactos y seguros.',
            `Reactiva tu Plan Premium en 1 minuto para recuperar tus alertas automáticas y bóveda completa: ${appUrl}`,
          ];
          await setDoc(sRef, {
            to: sanitizeBound(userProfile.email, 254),
            message: {
              subject: sanitizeBound(subject, 200),
              text: sanitizeBound(paragraphs.join('\n\n'), 8000),
              html: buildBrandedEmailHtml({
                headline: subject,
                paragraphs,
                badgeText: '[SUSPENSIÓN AUTOMÁTICA] · TRIBUTCALEND',
                ctaLabel: 'Reactivar Plan Premium en TRIBUTCALEND',
                ctaUrl: appUrl,
              }).slice(0, 20000),
            },
            templateType: 'benefits_suspended' as NotificationTemplateType,
            targetUid: userProfile.uid,
            status: 'queued',
            createdBy: userProfile.uid,
            createdAt: serverTimestamp(),
          }).catch(() => {});
        }
      }

      const waCheck = normalizeColombianWhatsapp(userProfile.whatsapp || userProfile.phone || '');
      if (waCheck.valid && userProfile.notifyWhatsapp) {
        const swRef = doc(db, 'whatsapp_notifications', `wa_${suspId}`);
        const swSnap = await getDoc(swRef);
        if (!swSnap.exists()) {
          const waText = `[ALERTA TRIBUTARIA] Hola ${userProfile.displayName}, tus beneficios Premium en TRIBUTCALEND fueron suspendidos por vencimiento (${expFormatted}). Tus datos siguen intactos. Reactiva aquí: ${appUrl}`;
          await setDoc(swRef, {
            targetUid: userProfile.uid,
            recipientName: sanitizeBound(userProfile.displayName, 120),
            whatsappNumber: waCheck.e164,
            templateType: 'benefits_suspended' as NotificationTemplateType,
            messageText: sanitizeBound(waText, 3000),
            waUrl: buildWhatsappUrl(waCheck.e164, waText),
            status: 'pending',
            createdBy: userProfile.uid,
            createdAt: serverTimestamp(),
          }).catch(() => {});
        }
      }

      return {
        ...userProfile,
        plan: 'free',
        isPremium: false,
        subscriptionTier: 'free',
        autoDebitEnabled: false,
        subscriptionSuspendedAt: suspendedAt,
      };
    } catch {
      return userProfile;
    }
  }
  return userProfile;
}

export async function toggleUserAutoDebit(
  uid: string,
  enabled: boolean
): Promise<UserProfile | null> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      autoDebitEnabled: enabled,
      autoDebitLastUpdatedAt: new Date().toISOString(),
      updatedAt: serverTimestamp(),
    });
    return await getUserProfile(uid);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function markTaxYearAsDeclared(
  uid: string,
  currentYears: number[],
  taxYear: number,
  outcomeDetails?: {
    outcome: DeclarationFilingOutcome;
    filingDate?: string;
    formNumber?: string;
    filedOnTime: boolean;
  },
  currentOutcomes?: UserProfile['declarationOutcomes']
): Promise<{
  declaredTaxYears: number[];
  declarationOutcomes: NonNullable<UserProfile['declarationOutcomes']>;
}> {
  const nextYears = Array.from(new Set([...(currentYears || []), taxYear])).sort((a, b) => a - b);
  const nextOutcomes: NonNullable<UserProfile['declarationOutcomes']> = {
    ...(currentOutcomes || {}),
    ...(outcomeDetails
      ? {
          [taxYear]: {
            outcome: outcomeDetails.outcome,
            filingDate: sanitizeBound(outcomeDetails.filingDate || new Date().toISOString().slice(0, 10), 30),
            formNumber: sanitizeBound(outcomeDetails.formNumber || '', 50),
            filedOnTime: Boolean(outcomeDetails.filedOnTime),
            updatedAtIso: new Date().toISOString(),
          },
        }
      : {}),
  };
  try {
    await updateDoc(doc(db, 'users', uid), {
      declaredTaxYears: nextYears,
      declarationOutcomes: nextOutcomes,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Error marcando año gravable declarado en Firestore:', error);
  }
  return { declaredTaxYears: nextYears, declarationOutcomes: nextOutcomes };
}

export async function silenceUserAlerts(
  uid: string,
  taxYear: number,
  currentSilencedYears: number[] = []
): Promise<{ alertsSilenced: boolean; alertsSilencedYears: number[]; alertsSilencedAt: string }> {
  const nextSilencedYears = Array.from(new Set([...(currentSilencedYears || []), taxYear])).sort(
    (a, b) => a - b
  );
  const nowIso = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'users', uid), {
      alertsSilenced: true,
      alertsSilencedAt: nowIso,
      alertsSilencedYears: nextSilencedYears,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Error silenciando alertas del usuario en Firestore:', error);
  }
  return {
    alertsSilenced: true,
    alertsSilencedYears: nextSilencedYears,
    alertsSilencedAt: nowIso,
  };
}

export async function reactivateUserAlerts(
  uid: string,
  taxYear: number,
  currentDeclaredYears: number[] = [],
  currentSilencedYears: number[] = [],
  currentOutcomes?: UserProfile['declarationOutcomes']
): Promise<{
  declaredTaxYears: number[];
  alertsSilencedYears: number[];
  alertsSilenced: boolean;
  declarationOutcomes: NonNullable<UserProfile['declarationOutcomes']>;
}> {
  const nextDeclaredYears = (currentDeclaredYears || []).filter((y) => y !== taxYear);
  const nextSilencedYears = (currentSilencedYears || []).filter((y) => y !== taxYear);
  const nextOutcomes: NonNullable<UserProfile['declarationOutcomes']> = { ...(currentOutcomes || {}) };
  delete nextOutcomes[taxYear];
  try {
    await updateDoc(doc(db, 'users', uid), {
      declaredTaxYears: nextDeclaredYears,
      alertsSilenced: false,
      alertsSilencedYears: nextSilencedYears,
      declarationOutcomes: nextOutcomes,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Error reactivando alertas del usuario en Firestore:', error);
  }
  return {
    declaredTaxYears: nextDeclaredYears,
    alertsSilencedYears: nextSilencedYears,
    alertsSilenced: false,
    declarationOutcomes: nextOutcomes,
  };
}

export async function getPublicUsersCount(): Promise<number> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(500)));
    return snap.size;
  } catch {
    return 0;
  }
}

export async function cancelUserSubscriptionWithFarewell(params: {
  userProfile: UserProfile;
  appUrl: string;
}): Promise<{ updatedProfile: UserProfile | null; waUrl: string }> {
  const { userProfile, appUrl } = params;
  await updateDoc(doc(db, 'users', userProfile.uid), {
    plan: 'free',
    isPremium: false,
    subscriptionTier: 'free',
    subscriptionExpiresAt: new Date().toISOString(),
    autoDebitEnabled: false,
    autoDebitLastUpdatedAt: new Date().toISOString(),
    updatedAt: serverTimestamp(),
  });

  const globalCfg = await getAppGlobalConfig().catch(() => DEFAULT_APP_GLOBAL_CONFIG);
  const tpl = globalCfg.emailTemplates || DEFAULT_APP_GLOBAL_CONFIG.emailTemplates!;
  const waTpl = globalCfg.whatsappTemplates || DEFAULT_APP_GLOBAL_CONFIG.whatsappTemplates!;
  const vars = {
    nombre: userProfile.displayName,
    correo: userProfile.email,
  };
  const subject = applyEmailTemplate(
    tpl.farewellSubject || DEFAULT_APP_GLOBAL_CONFIG.emailTemplates!.farewellSubject!,
    vars
  );
  const bodyLines = applyEmailTemplate(
    tpl.farewellBody || DEFAULT_APP_GLOBAL_CONFIG.emailTemplates!.farewellBody!,
    vars
  )
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const waMsg = applyEmailTemplate(
    waTpl.farewell || DEFAULT_APP_GLOBAL_CONFIG.whatsappTemplates!.farewell!,
    vars
  );
  const waCheck = normalizeColombianWhatsapp(userProfile.whatsapp || userProfile.phone || '');
  const waUrl = waCheck.valid ? buildWhatsappUrl(waCheck.e164, waMsg) : '';

  const stamp = Date.now();
  try {
    if (userProfile.email && userProfile.email.includes('@')) {
      await setDoc(doc(db, 'mail_queue', `farewell_${userProfile.uid.slice(0, 14)}_${stamp}`), {
        to: sanitizeBound(userProfile.email, 254),
        message: {
          subject: sanitizeBound(subject, 200),
          text: sanitizeBound(bodyLines.join('\n\n'), 8000),
          html: buildBrandedEmailHtml({
            headline: subject,
            paragraphs: bodyLines,
            badgeText: 'DESPEDIDA TRIBUTCALEND',
            ctaLabel: 'Volver a mi cuenta TRIBUTCALEND',
            ctaUrl: appUrl,
          }).slice(0, 20000),
        },
        templateType: 'farewell' as NotificationTemplateType,
        targetUid: userProfile.uid,
        status: 'queued',
        createdBy: userProfile.uid,
        createdAt: serverTimestamp(),
      });
    }
    if (waCheck.valid && waUrl) {
      await setDoc(doc(db, 'whatsapp_notifications', `farewell_wa_${userProfile.uid.slice(0, 14)}_${stamp}`), {
        targetUid: userProfile.uid,
        recipientName: sanitizeBound(userProfile.displayName, 120),
        whatsappNumber: waCheck.e164,
        templateType: 'farewell' as NotificationTemplateType,
        messageText: sanitizeBound(waMsg, 3000),
        waUrl,
        status: 'pending',
        createdBy: userProfile.uid,
        createdAt: serverTimestamp(),
      });
    }
  } catch {
    // non-blocking
  }

  void fetch('/api/automation/dispatch-event', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      eventType: 'subscription_farewell',
      dispatchType: 'automatic',
      toEmail: userProfile.email,
      toName: userProfile.displayName,
      whatsappNumber: waCheck.valid ? waCheck.e164 : '',
      subject,
      textBody: bodyLines.join('\n\n'),
      whatsappMessage: waMsg,
    }),
  }).catch(() => {});

  const refreshed = await getUserProfile(userProfile.uid).catch(() => null);
  return { updatedProfile: refreshed, waUrl };
}

/* ============================================================================
   PQRSD, DEVOLUCIONES AUDITADAS Y DECLARACIONES DIRECTAS ADMIN
   ============================================================================ */

export interface SubmitPqrsTicketInput {
  uid?: string;
  pqrsType: NonNullable<PqrsRequestRecord['pqrsType']>;
  fullName: string;
  documentNumber?: string;
  email: string;
  whatsapp?: string;
  phone?: string;
  channel: PqrsRequestRecord['channel'];
  subject: string;
  message: string;
}

export async function submitPqrsTicketToFirestore(
  input: SubmitPqrsTicketInput
): Promise<PqrsRequestRecord> {
  const nowIso = new Date().toISOString();
  const ticketId = `pq_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const radicado = `PQRS-${new Date().getFullYear()}-${String(
    Math.floor(1000 + Math.random() * 9000)
  )}`;
  const cleanFullName = sanitizeBound(input.fullName, 120) || 'Usuario';
  const cleanEmail = sanitizeBound(input.email, 254);
  const cleanDoc = sanitizeBound(
    (input.documentNumber || '').replace(/[^0-9]/g, ''),
    20
  );
  const cleanWa = sanitizeBound(
    (input.whatsapp || input.phone || '').replace(/[^0-9+]/g, ''),
    30
  );
  const cleanSubject = sanitizeBound(input.subject, 160) || 'Solicitud PQRSD';
  const cleanMessage = sanitizeBound(input.message, 2000) || 'Detalle PQRSD';
  const cleanChannel: PqrsRequestRecord['channel'] =
    input.channel === 'email' ||
    input.channel === 'llamada' ||
    input.channel === 'plataforma'
      ? input.channel
      : 'whatsapp';
  const cleanPqrsType: NonNullable<PqrsRequestRecord['pqrsType']> = [
    'peticion',
    'queja',
    'reclamo',
    'sugerencia',
    'soporte',
  ].includes(input.pqrsType)
    ? input.pqrsType
    : 'peticion';

  if (auth.currentUser) {
    const ownerUid = auth.currentUser.uid;
    const path = `pqrsTickets/${ticketId}`;
    try {
      await setDoc(doc(db, 'pqrsTickets', ticketId), {
        id: ticketId,
        radicado,
        kind: 'pqrs',
        pqrsType: cleanPqrsType,
        uid: ownerUid,
        fullName: cleanFullName,
        documentNumber: cleanDoc,
        email: cleanEmail,
        whatsapp: cleanWa,
        phone: cleanWa,
        channel: cleanChannel,
        subject: cleanSubject,
        message: cleanMessage,
        status: 'nuevo',
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }

    void fetch('/api/public/pqrs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'pqrs',
        fullName: cleanFullName,
        email: cleanEmail,
        phone: cleanWa,
        channel: cleanChannel,
        subject: `[${cleanPqrsType.toUpperCase()} · ${radicado}] ${cleanSubject}`,
        message: `${cleanDoc ? `Documento: ${cleanDoc}\n` : ''}${cleanMessage}`,
      }),
    }).catch(() => {});

    return {
      id: ticketId,
      radicado,
      kind: 'pqrs',
      pqrsType: cleanPqrsType,
      uid: ownerUid,
      fullName: cleanFullName,
      documentNumber: cleanDoc,
      email: cleanEmail,
      whatsapp: cleanWa,
      phone: cleanWa,
      channel: cleanChannel,
      subject: cleanSubject,
      message: cleanMessage,
      status: 'nuevo',
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
  }

  const resp = await fetch('/api/public/pqrs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      kind: 'pqrs',
      fullName: cleanFullName,
      email: cleanEmail,
      phone: cleanWa,
      channel: cleanChannel,
      subject: `[${cleanPqrsType.toUpperCase()}] ${cleanSubject}`,
      message: `${cleanDoc ? `Documento: ${cleanDoc}\n` : ''}${cleanMessage}`,
    }),
  });
  const payload = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    radicado?: string;
    item?: PqrsRequestRecord;
    error?: string;
  };
  if (!resp.ok || !payload.ok) {
    throw new Error(payload.error || 'No fue posible radicar tu PQRSD.');
  }
  return {
    id: payload.item?.id || ticketId,
    radicado: payload.radicado || radicado,
    kind: 'pqrs',
    pqrsType: cleanPqrsType,
    fullName: cleanFullName,
    documentNumber: cleanDoc,
    email: cleanEmail,
    whatsapp: cleanWa,
    phone: cleanWa,
    channel: cleanChannel,
    subject: cleanSubject,
    message: cleanMessage,
    status: 'nuevo',
    createdAtIso: payload.item?.createdAtIso || nowIso,
    updatedAtIso: nowIso,
  };
}

export async function listPqrsTicketsForAdmin(): Promise<PqrsRequestRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'pqrsTickets'), limit(200))
    );
    return snap.docs
      .map((d) => ({
        ...(d.data() as Omit<PqrsRequestRecord, 'id'>),
        id: d.id,
      }))
      .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));
  } catch (error) {
    console.warn('Error cargando bandeja PQRSD:', error);
    return [];
  }
}

export async function adminUpdatePqrsTicket(
  ticketId: string,
  patch: { status: PqrsRequestRecord['status']; adminReply?: string }
): Promise<void> {
  const path = `pqrsTickets/${ticketId}`;
  try {
    await updateDoc(doc(db, 'pqrsTickets', ticketId), {
      status: patch.status,
      ...(patch.adminReply !== undefined
        ? { adminReply: sanitizeBound(patch.adminReply, 2000) }
        : {}),
      updatedAtIso: new Date().toISOString(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listRefundTicketsForAdmin(): Promise<RefundTicketRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'refundTickets'), limit(200))
    );
    return snap.docs
      .map((d) => ({
        ...(d.data() as Omit<RefundTicketRecord, 'id'>),
        id: d.id,
      }))
      .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));
  } catch (error) {
    console.warn('Error cargando tickets de devolución:', error);
    return [];
  }
}

export async function adminCreateRefundTicket(
  input: {
    appointmentId?: string;
    paymentId?: string;
    clientUid: string;
    clientName: string;
    clientEmail: string;
    amountCop: number;
    reason: string;
    status: RefundTicketStatus;
    validationNotes?: string;
  },
  adminUid: string
): Promise<RefundTicketRecord> {
  const refundId = `ref_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `refundTickets/${refundId}`;
  const nowIso = new Date().toISOString();
  const ticketCode = `DEV-${new Date().getFullYear()}-${String(
    Math.floor(1000 + Math.random() * 9000)
  )}`;

  const payload = {
    ticketCode,
    appointmentId: sanitizeBound(input.appointmentId || '', 120),
    paymentId: sanitizeBound(input.paymentId || '', 120),
    clientUid: sanitizeBound(input.clientUid, 128),
    clientName: sanitizeBound(input.clientName, 120) || 'Cliente',
    clientEmail: sanitizeBound(input.clientEmail, 254),
    amountCop: Math.max(0, Math.round(Number(input.amountCop) || 0)),
    reason: sanitizeBound(input.reason, 800) || 'Devolución solicitada',
    status: input.status || 'solicitada',
    validationNotes: sanitizeBound(input.validationNotes || '', 800),
    processedBy: sanitizeBound(adminUid, 128),
    ownerAdminUid: sanitizeBound(adminUid, 128),
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'refundTickets', refundId), payload);
    return {
      id: refundId,
      ticketCode,
      appointmentId: payload.appointmentId,
      paymentId: payload.paymentId,
      clientUid: payload.clientUid,
      clientName: payload.clientName,
      clientEmail: payload.clientEmail,
      amountCop: payload.amountCop,
      reason: payload.reason,
      status: payload.status,
      validationNotes: payload.validationNotes,
      processedBy: payload.processedBy,
      ownerAdminUid: payload.ownerAdminUid,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function adminUpdateRefundTicket(
  refundId: string,
  patch: {
    status: RefundTicketStatus;
    validationNotes?: string;
    processedBy: string;
  }
): Promise<void> {
  const path = `refundTickets/${refundId}`;
  try {
    await updateDoc(doc(db, 'refundTickets', refundId), {
      status: patch.status,
      ...(patch.validationNotes !== undefined
        ? { validationNotes: sanitizeBound(patch.validationNotes, 800) }
        : {}),
      processedBy: sanitizeBound(patch.processedBy, 128),
      updatedAtIso: new Date().toISOString(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminUploadDeclarationForUser(params: {
  targetUid: string;
  taxYear: number;
  declaration: DeclarationEntry;
  adminUid: string;
  markYearDeclared?: boolean;
}): Promise<void> {
  await adminAttachClientDeclaration(
    params.targetUid,
    params.taxYear,
    params.declaration,
    params.adminUid
  );
  if (params.markYearDeclared) {
    const userRef = doc(db, 'users', params.targetUid);
    const userSnap = await getDoc(userRef);
    if (userSnap.exists()) {
      const data = userSnap.data() as Partial<UserProfile>;
      const prevYears = Array.isArray(data.declaredTaxYears) ? data.declaredTaxYears : [];
      const prevSilenced = Array.isArray(data.alertsSilencedYears)
        ? data.alertsSilencedYears
        : [];
      const nextYears = Array.from(new Set([...prevYears, params.taxYear])).slice(0, 30);
      const nextSilenced = Array.from(new Set([...prevSilenced, params.taxYear])).slice(0, 30);
      await updateDoc(userRef, {
        declaredTaxYears: nextYears,
        alertsSilencedYears: nextSilenced,
        updatedAt: serverTimestamp(),
      });
    }
  }
}

export async function adminChangeUserDeclarationStatus(params: {
  targetUid: string;
  taxYear: number;
  status: DeclarationStatus;
  adminUid: string;
}): Promise<void> {
  const folderId = String(params.taxYear);
  const path = `users/${params.targetUid}/folders/${folderId}`;
  const docRef = doc(db, 'users', params.targetUid, 'folders', folderId);
  try {
    const snap = await getDoc(docRef);
    const initial = createInitialYearFolder(params.taxYear);
    const existingData = snap.exists()
      ? (snap.data() as Partial<UserTaxFolderRecord>)
      : undefined;
    const currentDecls = Array.isArray(existingData?.declarations)
      ? existingData.declarations
      : initial.declarations;

    const nextDecls = sanitizeDeclarationsForFirestore(
      currentDecls.length > 0
        ? currentDecls.map((d) => ({ ...d, status: params.status }))
        : [
            {
              id: `decl-${params.taxYear}-${Date.now()}`,
              formCode: 'Declaración de Renta PN',
              formNumber: '',
              title: `Declaración de Renta · Año Gravable ${params.taxYear}`,
              periodLabel: `Año Gravable ${params.taxYear}`,
              filingDate:
                params.status === 'No obligado a declarar'
                  ? 'No aplica'
                  : new Date().toISOString().slice(0, 10),
              amountCop: 0,
              balanceType: 'cero',
              status: params.status,
              subfolder: '03_declaraciones_490',
              uploadedByRole: 'admin',
              uploadedAt: new Date().toISOString(),
            },
          ]
    );

    if (!snap.exists()) {
      await setDoc(docRef, {
        ownerId: params.targetUid,
        year: params.taxYear,
        title: `Carpeta Año Gravable ${params.taxYear}`,
        statusLabel: sanitizeBound(initial.statusLabel, 80),
        notes: '',
        declarations: nextDecls,
        documents: sanitizeDocumentsForFirestore(initial.documents),
        createdBy: params.adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        declarations: nextDecls,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/* ============================================================================
   OPERACIONES ADMIN DE PRODUCCIÓN:
   1. Otorgar Premium Cortesía Sin Pago
   2. Reparar Ficha de Cliente (No Destructivo)
   3. Crear / Clonar Citas y Eliminar Solicitudes de Cola de Citas
   ============================================================================ */

export async function adminGrantCourtesyPremium(params: {
  adminUid: string;
  targetUser: UserProfile;
  durationMode: 'monthly_30' | 'annual_365' | 'custom_days';
  customDays?: number;
  reason?: string;
  appUrl: string;
}): Promise<{ paymentId: string; expiresAt: string; daysGranted: number; planTier: SubscriptionTier }> {
  const { adminUid, targetUser, durationMode, customDays, reason, appUrl } = params;
  const daysGranted =
    durationMode === 'annual_365'
      ? 365
      : durationMode === 'custom_days'
        ? Math.max(1, Math.min(730, Math.round(customDays || 30)))
        : 30;
  const planTier: SubscriptionTier =
    daysGranted >= 300 ? 'premium_annual' : 'premium_monthly';
  const startedAt = new Date().toISOString();
  const expiresAt = new Date(Date.now() + daysGranted * 24 * 60 * 60 * 1000).toISOString();
  const cleanReason = sanitizeBound(
    reason || `Cortesía administrativa (${daysGranted} días sin pago)`,
    200
  );
  const paymentId = `gift_${targetUser.uid.slice(0, 16)}_${Date.now()}`;
  const cleanRef = `CORTESIA-ADMIN-${Date.now().toString().slice(-6)}`;

  const batch = writeBatch(db);
  batch.set(doc(db, 'wompiPayments', paymentId), {
    ownerId: targetUser.uid,
    userEmail: sanitizeBound(targetUser.email, 254),
    userName: sanitizeBound(targetUser.displayName, 120),
    reference: cleanRef,
    planTier,
    amountCop: 0,
    source: 'admin_gift',
    status: 'approved',
    createdAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', targetUser.uid), {
    plan: 'premium',
    isPremium: true,
    subscriptionTier: planTier,
    subscriptionStartedAt: startedAt,
    subscriptionExpiresAt: expiresAt,
    giftReason: cleanReason,
    giftGrantedAt: startedAt,
    giftDays: daysGranted,
    lastPaymentId: paymentId,
    lastWompiReference: cleanRef,
    updatedAt: serverTimestamp(),
  });

  if (targetUser.email && targetUser.email.includes('@')) {
    const subject = `[ALERTA TRIBUTARIA] ¡Recibiste ${daysGranted} días de TRIBUTCALEND Premium Cortesía!`;
    const paragraphs = [
      `¡Hola ${targetUser.displayName}! El equipo administrador de TRIBUTCALEND te ha otorgado acceso Premium de cortesía sin pago por ${daysGranted} día(s).`,
      `• Motivo: ${cleanReason}`,
      `• Vigente hasta: ${formatDateShortEs(expiresAt)}`,
      `Ingresa ahora para activar tus alertas automáticas y bóveda tributaria: ${appUrl}`,
    ];
    batch.set(doc(db, 'mail_queue', `mail_${paymentId}`), {
      to: sanitizeBound(targetUser.email, 254),
      message: {
        subject: sanitizeBound(subject, 200),
        text: sanitizeBound(paragraphs.join('\n\n'), 8000),
        html: buildBrandedEmailHtml({
          headline: subject,
          paragraphs,
          badgeText: 'PREMIUM CORTESÍA · TRIBUTCALEND',
          ctaLabel: 'Abrir mi cuenta TRIBUTCALEND Premium',
          ctaUrl: appUrl,
        }).slice(0, 20000),
      },
      templateType: 'premium_activated' as NotificationTemplateType,
      targetUid: targetUser.uid,
      status: 'queued',
      createdBy: adminUid,
      createdAt: serverTimestamp(),
    });
  }

  const waCheck = normalizeColombianWhatsapp(targetUser.whatsapp || targetUser.phone || '');
  if (waCheck.valid) {
    const waText = `[ALERTA TRIBUTARIA] ¡Hola ${targetUser.displayName}! Recibiste ${daysGranted} días de TRIBUTCALEND Premium Cortesía (hasta ${formatDateShortEs(expiresAt)}). Ingresa aquí: ${appUrl}`;
    batch.set(doc(db, 'whatsapp_notifications', `wa_${paymentId}`), {
      targetUid: targetUser.uid,
      recipientName: sanitizeBound(targetUser.displayName, 120),
      whatsappNumber: waCheck.e164,
      templateType: 'premium_activated' as NotificationTemplateType,
      messageText: sanitizeBound(waText, 3000),
      waUrl: buildWhatsappUrl(waCheck.e164, waText),
      status: 'pending',
      createdBy: adminUid,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return { paymentId, expiresAt, daysGranted, planTier };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${targetUser.uid}`);
  }
}

export async function adminRepairUserProfileRecord(
  user: UserProfile
): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  try {
    // Leer siempre el registro fresco de Firestore para no pisar cambios del cliente
    const latestFromDb = await getUserProfile(user.uid);
    const source: UserProfile = latestFromDb
      ? {
          ...user,
          ...latestFromDb,
          displayName: latestFromDb.displayName || user.displayName,
          firstName: latestFromDb.firstName || user.firstName,
          lastName: latestFromDb.lastName || user.lastName,
          documentNumber: latestFromDb.documentNumber || user.documentNumber,
          lastNitDigits: latestFromDb.lastNitDigits || user.lastNitDigits,
          whatsapp: latestFromDb.whatsapp || user.whatsapp,
          phone: latestFromDb.phone || user.phone,
          city: latestFromDb.city || user.city,
          address: latestFromDb.address || user.address,
        }
      : user;

    const cleanDoc = (source.documentNumber || '').replace(/[^0-9]/g, '').slice(0, 20);
    const cleanDigits =
      (source.lastNitDigits || '').replace(/[^0-9]/g, '').slice(0, 2) ||
      (cleanDoc.length >= 2 ? cleanDoc.slice(-2) : '');
    const waCheck = normalizeColombianWhatsapp(source.whatsapp || source.phone || '');
    const cleanWa = waCheck.valid ? waCheck.e164 : sanitizeBound(source.whatsapp || source.phone || '', 30);
    const cleanDisplay =
      sanitizeBound(source.displayName || '', 120) ||
      sanitizeBound(
        `${source.firstName || ''} ${source.lastName || ''}`.trim() ||
          (source.email || '').split('@')[0] ||
          'Contribuyente',
        120
      );
    const nameParts = cleanDisplay.split(/\s+/);
    const cleanFirst = sanitizeBound(source.firstName || nameParts[0] || '', 80);
    const cleanLast = sanitizeBound(
      source.lastName || nameParts.slice(1).join(' ') || '',
      80
    );

    const checks = [
      Boolean(cleanDisplay.length >= 3),
      Boolean(cleanDoc.length >= 5),
      Boolean(cleanDigits.length === 2),
      Boolean(cleanWa.length >= 10),
      Boolean((source.city || '').trim().length >= 2),
      Boolean((source.address || '').trim().length >= 4),
    ];
    const computedPct = Math.round(
      (checks.filter(Boolean).length / checks.length) * 100
    );

    await updateDoc(doc(db, 'users', source.uid), {
      displayName: cleanDisplay,
      firstName: cleanFirst,
      lastName: cleanLast,
      ...(cleanDoc ? { documentNumber: cleanDoc } : {}),
      ...(cleanDigits ? { lastNitDigits: cleanDigits } : {}),
      ...(cleanWa ? { whatsapp: cleanWa } : {}),
      taxpayerType: source.taxpayerType || 'persona_natural',
      regime: source.regime || 'ordinario',
      responsibilities:
        Array.isArray(source.responsibilities) && source.responsibilities.length > 0
          ? source.responsibilities.slice(0, 4)
          : ['renta'],
      notifyEmail: source.notifyEmail !== false,
      newsletterOptIn: source.newsletterOptIn !== false,
      profileCompletionPct: Math.max(source.profileCompletionPct || 0, computedPct),
      updatedAt: serverTimestamp(),
    });

    await ensureDefaultUserYearFolders(source.uid).catch(() => {});
    const refreshed = await getUserProfile(source.uid);
    return (
      refreshed || {
        ...source,
        displayName: cleanDisplay,
        firstName: cleanFirst,
        lastName: cleanLast,
        documentNumber: cleanDoc || source.documentNumber,
        lastNitDigits: cleanDigits || source.lastNitDigits,
        whatsapp: cleanWa || source.whatsapp,
        profileCompletionPct: Math.max(source.profileCompletionPct || 0, computedPct),
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminCreateOrCloneAppointment(params: {
  ownerId: string;
  clientName: string;
  clientEmail: string;
  clientWhatsapp: string;
  dateISO: string;
  timeSlot: string;
  modality: AppointmentModality;
  topic: string;
  notes?: string;
  feeCop: number;
  status: AppointmentStatus;
  paymentStatus?: AppointmentPaymentStatus;
  serviceKind?: 'appointment' | 'renta_prep';
  meetingLink?: string;
}): Promise<AccountantAppointmentRecord> {
  const apptId = `appt_adm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const confirmationCode = `TC-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${String(Date.now()).slice(-3)}`;
  const path = `appointments/${apptId}`;
  const cleanPayload = {
    ownerId: sanitizeBound(params.ownerId, 128),
    clientName: sanitizeBound(params.clientName || 'Cliente TRIBUTCALEND', 120),
    clientEmail: sanitizeBound(params.clientEmail || '', 254),
    clientWhatsapp: sanitizeBound(params.clientWhatsapp || '', 30),
    dateISO: sanitizeBound(params.dateISO || new Date().toISOString().slice(0, 10), 20),
    timeSlot: sanitizeBound(params.timeSlot || '10:00 AM', 40),
    modality: params.modality || 'virtual_meet',
    topic: sanitizeBound(params.topic || 'Asesoría Tributaria con Contador Público', 180),
    notes: sanitizeBound(params.notes || '', 1000),
    feeCop: Math.max(0, Number(params.feeCop) || 0),
    confirmationCode,
    status: params.status || 'confirmada',
    paymentStatus: (params.paymentStatus || 'pendiente_pago') as AppointmentPaymentStatus,
    paymentVerified: params.paymentStatus === 'pagada',
    serviceKind: (params.serviceKind || 'appointment') as 'appointment' | 'renta_prep',
    ...(params.meetingLink ? { meetingLink: sanitizeBound(params.meetingLink, 300) } : {}),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'appointments', apptId), cleanPayload);
    return {
      ...cleanPayload,
      id: apptId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function adminDeleteConsultation(consultationId: string): Promise<void> {
  const path = `consultations/${consultationId}`;
  try {
    await deleteDoc(doc(db, 'consultations', consultationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncUserPushStatusToFirestore(
  uid: string,
  payload: {
    pushPermissionStatus: 'granted' | 'default' | 'denied' | 'unsupported';
    pushSubscribed: boolean;
    pushDeviceLabel?: string;
    pushEndpoint?: string;
  }
): Promise<void> {
  if (!uid || !auth.currentUser) return;
  try {
    await updateDoc(doc(db, 'users', uid), {
      pushPermissionStatus: payload.pushPermissionStatus,
      pushSubscribed: Boolean(payload.pushSubscribed),
      ...(payload.pushDeviceLabel
        ? { pushDeviceLabel: sanitizeBound(payload.pushDeviceLabel, 140) }
        : {}),
      ...(payload.pushEndpoint
        ? { pushEndpoint: sanitizeBound(payload.pushEndpoint, 600) }
        : {}),
      pushUpdatedAt: new Date().toISOString(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('No se pudo sincronizar estado Push en Firestore:', error);
  }
}

export async function createUserInAppNotification(
  targetUid: string,
  payload: {
    title: string;
    body: string;
    category?: InAppNotificationRecord['category'];
    tagLabel?: string;
    dueDateISO?: string;
    actionSection?: InAppNotificationRecord['actionSection'];
  }
): Promise<InAppNotificationRecord | null> {
  if (!targetUid) return null;
  const notifId = `inapp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const createdAtIso = new Date().toISOString();
  const record: InAppNotificationRecord = {
    id: notifId,
    userId: targetUid,
    title: sanitizeBound(payload.title || 'Alerta Tributaria TRIBUTCALEND', 180),
    body: sanitizeBound(payload.body || '', 600),
    category: payload.category || 'official_deadline',
    tagLabel: sanitizeBound(payload.tagLabel || '[ALERTA TRIBUTARIA]', 40),
    read: false,
    createdAtIso,
    ...(payload.dueDateISO ? { dueDateISO: sanitizeBound(payload.dueDateISO, 32) } : {}),
    ...(payload.actionSection ? { actionSection: payload.actionSection } : {}),
  };
  try {
    await setDoc(doc(db, 'users', targetUid, 'notifications', notifId), {
      ...record,
      createdAt: serverTimestamp(),
    });
    return record;
  } catch (error) {
    console.warn('Aviso creando notificación in-app en Firestore:', error);
    return null;
  }
}

export async function markUserInAppNotificationRead(
  uid: string,
  notifId: string
): Promise<void> {
  if (!uid || !notifId) return;
  try {
    await updateDoc(doc(db, 'users', uid, 'notifications', notifId), {
      read: true,
    });
  } catch (error) {
    console.warn('Aviso marcando notificación leída en Firestore:', error);
  }
}

export function subscribeUserInAppNotifications(
  uid: string,
  onChange: (items: InAppNotificationRecord[]) => void
): () => void {
  if (!uid) return () => {};
  const q = query(
    collection(db, 'users', uid, 'notifications'),
    orderBy('createdAtIso', 'desc'),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: InAppNotificationRecord[] = snap.docs.map((d) => {
        const data = d.data() as Partial<InAppNotificationRecord>;
        return {
          id: d.id,
          userId: uid,
          title: data.title || 'Alerta Tributaria',
          body: data.body || '',
          category: data.category || 'official_deadline',
          tagLabel: data.tagLabel,
          read: Boolean(data.read),
          createdAtIso: data.createdAtIso || new Date().toISOString(),
          dueDateISO: data.dueDateISO,
          actionSection: data.actionSection,
        };
      });
      onChange(items);
    },
    (err) => {
      console.warn('Firestore in-app notifications listener warning:', err);
    }
  );
}

/**
 * Persists the user's automatic alert schedule directly to Firestore `cron_subscribers/{uid}`
 * so daily cron schedules are backed by real Firestore storage instead of ephemeral server disk.
 */
export async function syncCronSubscriberToFirestore(params: {
  uid: string;
  email: string;
  fullName?: string;
  phone?: string;
  plan: 'free' | 'premium';
  subscriptionTier: string;
  deadlineISO: string;
  hasFiled: boolean;
  activeTaxYear?: number;
}): Promise<void> {
  if (!params.uid || params.uid === 'admin-self' || !params.email) return;
  try {
    await setDoc(
      doc(db, 'cron_subscribers', params.uid),
      {
        uid: params.uid,
        email: params.email.trim().toLowerCase().slice(0, 254),
        fullName: (params.fullName || 'Contribuyente').slice(0, 120),
        phone: (params.phone || '').slice(0, 30),
        plan: params.plan === 'premium' ? 'premium' : 'free',
        subscriptionTier: (params.subscriptionTier || 'free').slice(0, 40),
        deadlineISO: (params.deadlineISO || '').slice(0, 20),
        hasFiled: Boolean(params.hasFiled),
        activeTaxYear: Number(params.activeTaxYear) || new Date().getFullYear(),
        updatedAtIso: new Date().toISOString(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    console.warn('Firestore cron_subscribers sync warning:', err);
  }
}

/**
 * Deletes the authenticated user's Firestore data (fcmTokens, notifications, folders, cron_subscribers, user profile)
 * and deletes their Firebase Authentication account. Required for Google Play User Data Policy compliance.
 */
export async function deleteCurrentUserAccountAndData(): Promise<{
  ok: boolean;
  requiresRecentLogin?: boolean;
  message: string;
}> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    return { ok: false, message: 'No hay una sesión activa para eliminar.' };
  }
  const uid = currentUser.uid;
  try {
    // Delete user subcollections (fcmTokens, notifications, folders)
    const subcollections = ['fcmTokens', 'notifications', 'folders'] as const;
    for (const sub of subcollections) {
      try {
        const snap = await getDocs(collection(db, 'users', uid, sub));
        for (const d of snap.docs) {
          await deleteDoc(d.ref).catch(() => {});
        }
      } catch {
        // continue cleanup
      }
    }

    // Delete cron subscriber doc
    await deleteDoc(doc(db, 'cron_subscribers', uid)).catch(() => {});
    // Delete root user profile doc
    await deleteDoc(doc(db, 'users', uid)).catch(() => {});

    // Clear local storage caches
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem('tributcalend_fiscal_profile');
        window.localStorage.removeItem('tributcalend_year_folders');
      } catch {
        // ignore
      }
    }

    // Delete Firebase Auth account
    await deleteUser(currentUser);
    return {
      ok: true,
      message: 'Tu cuenta y todos tus datos asociados en TRIBUTCALEND fueron eliminados de forma permanente.',
    };
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/requires-recent-login') {
      return {
        ok: false,
        requiresRecentLogin: true,
        message:
          'Por seguridad de Google/Firebase, cierra sesión, vuelve a iniciar sesión e intenta eliminar tu cuenta de nuevo.',
      };
    }
    return {
      ok: false,
      message:
        err instanceof Error
          ? err.message
          : 'No fue posible completar la eliminación de la cuenta en este momento.',
    };
  }
}


