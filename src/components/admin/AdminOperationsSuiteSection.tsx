import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Building2,
  CheckCircle2,
  CreditCard,
  FileCheck2,
  Globe2,
  Inbox,
  KeyRound,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  Sparkles,
  UploadCloud,
} from 'lucide-react';
import {
  adminChangeUserDeclarationStatus,
  adminCreateRefundTicket,
  adminUpdatePqrsTicket,
  adminUpdateRefundTicket,
  adminUploadDeclarationForUser,
  auth,
  listPqrsTicketsForAdmin,
  listRefundTicketsForAdmin,
  listUserFoldersFromFirestore,
  uploadVaultFileToStorage,
} from '../../config/firebase';
import { formatCOP } from '../../utils/taxEngine';
import type {
  AccountantAppointmentRecord,
  AppGlobalConfig,
  DeclarationEntry,
  DeclarationStatus,
  PqrsRequestRecord,
  RefundTicketRecord,
  RefundTicketStatus,
  UserProfile,
  UserTaxFolderRecord,
  UvtHistoryEntry,
  WompiPaymentRecord,
} from '../../types';

interface AdminOperationsSuiteSectionProps {
  currentAdmin: UserProfile;
  users: UserProfile[];
  appointments: AccountantAppointmentRecord[];
  wompiPayments: WompiPaymentRecord[];
  appConfig: AppGlobalConfig;
  onSaveAppConfig: (patch: Partial<AppGlobalConfig>) => Promise<void>;
  onRefreshUsers: () => Promise<void>;
  onFeedback: (msg: string) => void;
  onError: (msg: string) => void;
}

type OpsSubTab = 'pqrs' | 'refunds' | 'profiles_declarations' | 'cms_branding_auth';
type PqrsStatus = PqrsRequestRecord['status'];

const DEFAULT_UVT_HISTORY: UvtHistoryEntry[] = [
  { year: 2024, uvtValue: 47065, minSanctionCop: 471000, label: 'Res. DIAN 000187 de 2023' },
  { year: 2025, uvtValue: 49799, minSanctionCop: 498000, label: 'Res. DIAN 000193 de 2024' },
  { year: 2026, uvtValue: 52374, minSanctionCop: 524000, label: 'Res. DIAN 000238 de 2025' },
];

const DEFAULT_CMS_KEYS: { key: string; label: string; placeholder: string }[] = [
  {
    key: 'hero_title',
    label: 'Titular Principal Homepage',
    placeholder: 'Evita sanciones de la DIAN y optimiza tu Declaración de Renta',
  },
  {
    key: 'hero_subtitle',
    label: 'Subtítulo Homepage',
    placeholder:
      'Calendario DIAN exacto, alertas por WhatsApp y Correo, y Contador Público con más de 6 años de experiencia.',
  },
  {
    key: 'why_headline',
    label: 'Título "¿Por qué TRIBUTCALEND?"',
    placeholder: 'Diseñada exclusivamente para Personas Naturales en Colombia y el exterior',
  },
  {
    key: 'cta_primary',
    label: 'Texto Botón Principal',
    placeholder: 'Crear cuenta gratis ahora',
  },
  {
    key: 'contact_headline',
    label: 'Titular Contáctanos',
    placeholder: 'Resuelve tus dudas con un Contador Público con más de 6 años de experiencia',
  },
  {
    key: 'footer_tagline',
    label: 'Pie de página legal',
    placeholder: 'TRIBUTCALEND · Tecnología Tributaria para Personas Naturales · Colombia y Exterior',
  },
];

export function AdminOperationsSuiteSection({
  currentAdmin,
  users,
  appointments,
  wompiPayments,
  appConfig,
  onSaveAppConfig,
  onRefreshUsers,
  onFeedback,
  onError,
}: AdminOperationsSuiteSectionProps) {
  const [subTab, setSubTab] = useState<OpsSubTab>('pqrs');

  // --- PQRS State ---
  const [pqrsList, setPqrsList] = useState<PqrsRequestRecord[]>([]);
  const [loadingPqrs, setLoadingPqrs] = useState(false);
  const [pqrsFilter, setPqrsFilter] = useState<'all' | PqrsStatus>('all');
  const [pqrsReplies, setPqrsReplies] = useState<Record<string, string>>({});
  const [pqrsBusyId, setPqrsBusyId] = useState<string | null>(null);

  // --- Refund Tickets State ---
  const [refunds, setRefunds] = useState<RefundTicketRecord[]>([]);
  const [loadingRefunds, setLoadingRefunds] = useState(false);
  const [refundBusyId, setRefundBusyId] = useState<string | null>(null);
  const [refundNotes, setRefundNotes] = useState<Record<string, string>>({});
  const [newRefundSourceType, setNewRefundSourceType] = useState<'appointment' | 'wompi'>('appointment');
  const [newRefundSourceId, setNewRefundSourceId] = useState('');
  const [newRefundReason, setNewRefundReason] = useState('');
  const [newRefundAmount, setNewRefundAmount] = useState('');
  const [creatingRefund, setCreatingRefund] = useState(false);

  // --- Inspector 100% Perfil + Subida de Declaraciones por Admin ---
  const [userSearch, setUserSearch] = useState('');
  const [selectedUserUid, setSelectedUserUid] = useState<string>('');
  const [selectedUserFolders, setSelectedUserFolders] = useState<UserTaxFolderRecord[]>([]);
  const [loadingFolders, setLoadingFolders] = useState(false);
  const [adminUploadYear, setAdminUploadYear] = useState<number>(2025);
  const [adminUploadFormCode, setAdminUploadFormCode] = useState('Declaración de Renta PN');
  const [adminUploadFormNumber, setAdminUploadFormNumber] = useState('');
  const [adminUploadFilingDate, setAdminUploadFilingDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [adminUploadStatus, setAdminUploadStatus] = useState<DeclarationStatus>('Presentada');
  const [adminUploadFile, setAdminUploadFile] = useState<File | null>(null);
  const [uploadingDecl, setUploadingDecl] = useState(false);

  // --- CMS, Branding, Empresa, Social Auth, Wompi Auto-Debit & UVT 3 Años ---
  const [savingBrand, setSavingBrand] = useState(false);
  const [firmName, setFirmName] = useState(appConfig.firmName || 'TRIBUTCALEND');
  const [companyAddress, setCompanyAddress] = useState(
    appConfig.companyAddress || 'Cartagena de Indias, Bolívar · Atención Nacional e Internacional'
  );
  const [companyCountry, setCompanyCountry] = useState(appConfig.companyCountry || 'Colombia');
  const [companyPhones, setCompanyPhones] = useState(
    appConfig.companyPhones || '+57 300 426 7449'
  );
  const [businessHours, setBusinessHours] = useState(
    appConfig.businessHours ||
      'Lunes a Viernes 8:00 a. m. – 6:00 p. m. · Sábados 9:00 a. m. – 1:00 p. m.'
  );
  const [logoUrl, setLogoUrl] = useState(appConfig.logoUrl || '');
  const [legalFooterText, setLegalFooterText] = useState(
    appConfig.legalFooterText ||
      'TRIBUTCALEND · Plataforma Exclusiva para Personas Naturales en Colombia y el Exterior'
  );
  const [instagramUrl, setInstagramUrl] = useState(appConfig.socialLinks?.instagram || '');
  const [facebookUrl, setFacebookUrl] = useState(appConfig.socialLinks?.facebook || '');
  const [linkedinUrl, setLinkedinUrl] = useState(appConfig.socialLinks?.linkedin || '');
  const [youtubeUrl, setYoutubeUrl] = useState(appConfig.socialLinks?.youtube || '');
  const [tiktokUrl, setTiktokUrl] = useState(appConfig.socialLinks?.tiktok || '');

  // Wompi Auto-Debit
  const [wompiAutoDebitEnabled, setWompiAutoDebitEnabled] = useState(
    appConfig.wompiAutoDebitEnabled ?? false
  );
  const [wompiPublicKey, setWompiPublicKey] = useState(appConfig.wompiPublicKey || '');
  const [wompiEnvironment, setWompiEnvironment] = useState<'sandbox' | 'production'>(
    appConfig.wompiEnvironment || 'production'
  );

  // Configuración de Proveedores de Inicio de Sesión (Google + Apple ID + Microsoft/Hotmail + Facebook)
  const [googleEnabled, setGoogleEnabled] = useState(
    appConfig.socialAuthConfig?.googleEnabled !== false
  );
  const [appleEnabled, setAppleEnabled] = useState(
    appConfig.socialAuthConfig?.appleEnabled !== false
  );
  const [appleClientId, setAppleClientId] = useState(
    appConfig.socialAuthConfig?.appleClientId || ''
  );
  const [appleTeamId, setAppleTeamId] = useState(
    appConfig.socialAuthConfig?.appleTeamId || ''
  );
  const [msEnabled, setMsEnabled] = useState(
    appConfig.socialAuthConfig?.microsoftEnabled !== false
  );
  const [msClientId, setMsClientId] = useState(
    appConfig.socialAuthConfig?.microsoftClientId || ''
  );
  const [msTenantId, setMsTenantId] = useState(
    appConfig.socialAuthConfig?.microsoftTenantId || 'common'
  );
  const [fbEnabled, setFbEnabled] = useState(
    appConfig.socialAuthConfig?.facebookEnabled !== false
  );
  const [fbAppId, setFbAppId] = useState(
    appConfig.socialAuthConfig?.facebookAppId || ''
  );
  const [fbAppSecret, setFbAppSecret] = useState('');
  const [hasFbAppSecretOnServer, setHasFbAppSecretOnServer] = useState(false);
  const [fbRedirectUri, setFbRedirectUri] = useState(
    appConfig.socialAuthConfig?.facebookRedirectUri ||
      `${window.location.origin}/__/auth/handler`
  );
  const [oauthRedirectUri, setOauthRedirectUri] = useState(
    appConfig.socialAuthConfig?.redirectUri || `${window.location.origin}/__/auth/handler`
  );

  // CMS Texts
  const [cmsDraft, setCmsDraft] = useState<Record<string, string>>(appConfig.cmsTexts || {});
  const [newCmsKey, setNewCmsKey] = useState('');
  const [newCmsValue, setNewCmsValue] = useState('');

  // 3-Year UVT History
  const [uvtDraft, setUvtDraft] = useState<UvtHistoryEntry[]>(
    appConfig.uvtHistory && appConfig.uvtHistory.length > 0
      ? appConfig.uvtHistory
      : DEFAULT_UVT_HISTORY
  );

  const loadPqrsAndRefunds = useCallback(async () => {
    setLoadingPqrs(true);
    setLoadingRefunds(true);
    try {
      const [pqrsRows, refundRows] = await Promise.all([
        listPqrsTicketsForAdmin().catch(() => []),
        listRefundTicketsForAdmin().catch(() => []),
      ]);
      setPqrsList(pqrsRows);
      setRefunds(refundRows);
    } finally {
      setLoadingPqrs(false);
      setLoadingRefunds(false);
    }
  }, []);

  useEffect(() => {
    void loadPqrsAndRefunds();
    fetch('/api/public/social-auth-config')
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          d: {
            googleEnabled?: boolean;
            appleEnabled?: boolean;
            appleClientId?: string;
            appleTeamId?: string;
            microsoftEnabled?: boolean;
            microsoftClientId?: string;
            microsoftTenantId?: string;
            facebookEnabled?: boolean;
            facebookAppId?: string;
            facebookRedirectUri?: string;
            redirectUri?: string;
            hasFacebookAppSecret?: boolean;
          } | null
        ) => {
          if (!d) return;
          if (typeof d.googleEnabled === 'boolean') setGoogleEnabled(d.googleEnabled);
          if (typeof d.appleEnabled === 'boolean') setAppleEnabled(d.appleEnabled);
          if (d.appleClientId) setAppleClientId(d.appleClientId);
          if (d.appleTeamId) setAppleTeamId(d.appleTeamId);
          if (typeof d.microsoftEnabled === 'boolean') setMsEnabled(d.microsoftEnabled);
          if (d.microsoftClientId) setMsClientId(d.microsoftClientId);
          if (d.microsoftTenantId) setMsTenantId(d.microsoftTenantId);
          if (typeof d.facebookEnabled === 'boolean') setFbEnabled(d.facebookEnabled);
          if (d.facebookAppId) setFbAppId(d.facebookAppId);
          if (d.facebookRedirectUri) setFbRedirectUri(d.facebookRedirectUri);
          if (d.redirectUri) setOauthRedirectUri(d.redirectUri);
          if (typeof d.hasFacebookAppSecret === 'boolean') {
            setHasFbAppSecretOnServer(d.hasFacebookAppSecret);
          }
        }
      )
      .catch(() => {});
  }, [loadPqrsAndRefunds]);

  const paidAppointments = useMemo(
    () =>
      appointments.filter(
        (a) => a.paymentStatus === 'pagada' || Boolean(a.paymentVerified)
      ),
    [appointments]
  );

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users.slice(0, 60);
    return users
      .filter(
        (u) =>
          (u.displayName || '').toLowerCase().includes(q) ||
          (u.email || '').toLowerCase().includes(q) ||
          (u.documentNumber || '').toLowerCase().includes(q) ||
          (u.whatsapp || '').toLowerCase().includes(q)
      )
      .slice(0, 60);
  }, [users, userSearch]);

  const inspectedUser = useMemo(
    () => users.find((u) => u.uid === selectedUserUid) || filteredUsers[0] || null,
    [users, selectedUserUid, filteredUsers]
  );

  const loadInspectedUserFolders = useCallback(async (uid: string) => {
    if (!uid) return;
    setLoadingFolders(true);
    try {
      const list = await listUserFoldersFromFirestore(uid);
      setSelectedUserFolders(list);
    } catch {
      setSelectedUserFolders([]);
    } finally {
      setLoadingFolders(false);
    }
  }, []);

  useEffect(() => {
    if (subTab === 'profiles_declarations' && inspectedUser?.uid) {
      void loadInspectedUserFolders(inspectedUser.uid);
    }
  }, [subTab, inspectedUser?.uid, loadInspectedUserFolders]);

  const handleUpdatePqrs = async (ticket: PqrsRequestRecord, status: PqrsStatus) => {
    setPqrsBusyId(ticket.id);
    try {
      const reply = (pqrsReplies[ticket.id] ?? ticket.adminReply ?? '').trim();
      await adminUpdatePqrsTicket(ticket.id, {
        status,
        adminReply: reply || undefined,
      });
      await loadPqrsAndRefunds();
      onFeedback(`PQRSD ${ticket.radicado} actualizado a estado "${status}".`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo actualizar el ticket PQRSD.');
    } finally {
      setPqrsBusyId(null);
    }
  };

  const handleCreateRefundTicket = async (e: FormEvent) => {
    e.preventDefault();
    if (!newRefundSourceId || !newRefundReason.trim()) {
      onError('Selecciona la transacción o cita pagada e indica el motivo de la devolución.');
      return;
    }
    setCreatingRefund(true);
    try {
      if (newRefundSourceType === 'appointment') {
        const appt = paidAppointments.find((a) => a.id === newRefundSourceId);
        if (!appt) throw new Error('Cita pagada no encontrada.');
        const created = await adminCreateRefundTicket(
          {
            appointmentId: appt.id,
            clientUid: appt.ownerId,
            clientName: appt.clientName,
            clientEmail: appt.clientEmail,
            amountCop: Number(newRefundAmount.replace(/[^0-9]/g, '')) || appt.feeCop || 75000,
            reason: newRefundReason.trim(),
            status: 'solicitada',
            validationNotes: appt.wompiReference ? `Ref Wompi: ${appt.wompiReference}` : '',
          },
          currentAdmin.uid
        );
        onFeedback(`Ticket de devolución ${created.ticketCode} creado para ${appt.clientName}.`);
      } else {
        const pay = wompiPayments.find((p) => p.id === newRefundSourceId);
        if (!pay) throw new Error('Pago Wompi no encontrado.');
        const created = await adminCreateRefundTicket(
          {
            paymentId: pay.id,
            clientUid: pay.ownerId,
            clientName: pay.userName,
            clientEmail: pay.userEmail,
            amountCop: Number(newRefundAmount.replace(/[^0-9]/g, '')) || pay.amountCop,
            reason: newRefundReason.trim(),
            status: 'solicitada',
            validationNotes: `Ref Wompi: ${pay.reference}`,
          },
          currentAdmin.uid
        );
        onFeedback(`Ticket de devolución ${created.ticketCode} creado para ${pay.userName}.`);
      }
      setNewRefundReason('');
      setNewRefundAmount('');
      await loadPqrsAndRefunds();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo crear el ticket de devolución.');
    } finally {
      setCreatingRefund(false);
    }
  };

  const handleUpdateRefundStatus = async (
    ticket: RefundTicketRecord,
    status: RefundTicketStatus
  ) => {
    setRefundBusyId(ticket.id);
    try {
      await adminUpdateRefundTicket(ticket.id, {
        status,
        validationNotes:
          (refundNotes[ticket.id] ?? ticket.validationNotes ?? '').trim() || undefined,
        processedBy: currentAdmin.uid,
      });
      await loadPqrsAndRefunds();
      onFeedback(`Ticket ${ticket.ticketCode} actualizado a "${status}".`);
    } catch (err) {
      onError(
        err instanceof Error ? err.message : 'No se pudo actualizar el ticket de devolución.'
      );
    } finally {
      setRefundBusyId(null);
    }
  };

  const handleAdminUploadDeclaration = async (e: FormEvent) => {
    e.preventDefault();
    if (!inspectedUser) return;
    setUploadingDecl(true);
    try {
      let receiptPdfName: string | undefined;
      let receiptPdfUrl: string | undefined;
      let receiptStoragePath: string | undefined;

      if (adminUploadFile) {
        receiptPdfName = adminUploadFile.name;
        try {
          const uploaded = await uploadVaultFileToStorage(
            inspectedUser.uid,
            `folders/${adminUploadYear}/03_declaraciones_490`,
            adminUploadFile
          );
          receiptPdfUrl = uploaded.url;
          receiptStoragePath = uploaded.storagePath;
        } catch {
          // Guardamos el registro contable en Firestore incluso si Storage no responde
        }
      }

      const declEntry: DeclarationEntry = {
        id: `admin-decl-${adminUploadYear}-${Date.now()}`,
        formCode: adminUploadFormCode,
        formNumber: adminUploadFormNumber.trim(),
        title: `${adminUploadFormCode} · Año Gravable ${adminUploadYear}`,
        periodLabel: `Año Gravable ${adminUploadYear}`,
        filingDate: adminUploadFilingDate,
        amountCop: 0,
        balanceType: 'cero',
        status: adminUploadStatus,
        subfolder: '03_declaraciones_490',
        uploadedByRole: 'admin',
        uploadedAt: new Date().toISOString(),
        ...(receiptPdfName ? { receiptPdfName } : {}),
        ...(receiptPdfUrl ? { receiptPdfUrl } : {}),
        ...(receiptStoragePath ? { receiptStoragePath } : {}),
      };

      await adminUploadDeclarationForUser({
        targetUid: inspectedUser.uid,
        taxYear: adminUploadYear,
        declaration: declEntry,
        adminUid: currentAdmin.uid,
        markYearDeclared: adminUploadStatus === 'Presentada',
      });
      setAdminUploadFormNumber('');
      setAdminUploadFile(null);
      await loadInspectedUserFolders(inspectedUser.uid);
      await onRefreshUsers();
      onFeedback(
        `Declaración Año ${adminUploadYear} registrada en la bóveda de ${inspectedUser.displayName}.`
      );
    } catch (err) {
      onError(
        err instanceof Error
          ? err.message
          : 'No se pudo subir la declaración a la carpeta del cliente.'
      );
    } finally {
      setUploadingDecl(false);
    }
  };

  const handleAdminChangeDeclStatus = async (
    year: number,
    nextStatus: DeclarationStatus
  ) => {
    if (!inspectedUser) return;
    try {
      await adminChangeUserDeclarationStatus({
        targetUid: inspectedUser.uid,
        taxYear: year,
        status: nextStatus,
        adminUid: currentAdmin.uid,
      });
      await loadInspectedUserFolders(inspectedUser.uid);
      onFeedback(`Estado de declaración ${year} actualizado a "${nextStatus}".`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error al cambiar estado de declaración.');
    }
  };

  const handleLogoFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 400 * 1024) {
      onError('El logo debe pesar menos de 400 KB (PNG, JPG o SVG).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setLogoUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveBrandCmsAuth = async (e: FormEvent) => {
    e.preventDefault();
    setSavingBrand(true);
    try {
      await onSaveAppConfig({
        firmName: firmName.trim() || 'TRIBUTCALEND',
        companyAddress: companyAddress.trim(),
        companyCountry: companyCountry.trim(),
        companyPhones: companyPhones.trim(),
        businessHours: businessHours.trim(),
        logoUrl: logoUrl.trim(),
        legalFooterText: legalFooterText.trim(),
        socialLinks: {
          instagram: instagramUrl.trim(),
          facebook: facebookUrl.trim(),
          linkedin: linkedinUrl.trim(),
          youtube: youtubeUrl.trim(),
          tiktok: tiktokUrl.trim(),
        },
        wompiAutoDebitEnabled,
        wompiPublicKey: wompiPublicKey.trim(),
        wompiEnvironment,
        socialAuthConfig: {
          googleEnabled,
          appleEnabled,
          appleClientId: appleClientId.trim(),
          appleTeamId: appleTeamId.trim(),
          microsoftEnabled: msEnabled,
          microsoftClientId: msClientId.trim(),
          microsoftTenantId: msTenantId.trim() || 'common',
          facebookEnabled: fbEnabled,
          facebookAppId: fbAppId.trim(),
          facebookRedirectUri: fbRedirectUri.trim(),
          redirectUri: oauthRedirectUri.trim(),
        },
        cmsTexts: cmsDraft,
        uvtHistory: uvtDraft,
      });

      // Sincroniza configuración pública + App Secret (solo en servidor, jamás en Firestore)
      try {
        const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : '';
        if (idToken) {
          const syncRes = await fetch('/api/admin/social-auth-config', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({
              googleEnabled,
              appleEnabled,
              appleClientId: appleClientId.trim(),
              appleTeamId: appleTeamId.trim(),
              microsoftEnabled: msEnabled,
              microsoftClientId: msClientId.trim(),
              microsoftTenantId: msTenantId.trim() || 'common',
              facebookEnabled: fbEnabled,
              facebookAppId: fbAppId.trim(),
              facebookAppSecret: fbAppSecret.trim() || undefined,
              facebookRedirectUri: fbRedirectUri.trim(),
              redirectUri: oauthRedirectUri.trim(),
            }),
          });
          if (syncRes.ok) {
            const syncData = (await syncRes.json()) as { hasFacebookAppSecret?: boolean };
            if (typeof syncData.hasFacebookAppSecret === 'boolean') {
              setHasFbAppSecretOnServer(syncData.hasFacebookAppSecret);
            }
            setFbAppSecret('');
          }
        }
      } catch {
        // non-blocking
      }

      onFeedback(
        'Configuración empresarial, proveedores sociales (Google, Apple ID, Microsoft y Facebook), CMS e histórico UVT guardados.'
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo guardar la configuración.');
    } finally {
      setSavingBrand(false);
    }
  };

  const totalRefundedCop = useMemo(
    () =>
      refunds
        .filter((r) => r.status === 'reembolsada')
        .reduce((acc, r) => acc + (Number(r.amountCop) || 0), 0),
    [refunds]
  );

  const visiblePqrs = useMemo(
    () => (pqrsFilter === 'all' ? pqrsList : pqrsList.filter((p) => p.status === pqrsFilter)),
    [pqrsList, pqrsFilter]
  );

  return (
    <div className="space-y-5">
      {/* Sub-navegación del Centro Operativo Total */}
      <div className="rounded-2xl border border-[#DDD6FE] bg-white p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#6D28D9]">
            Control Total SuperAdmin · Operaciones, PQRSD, Devoluciones & CMS
          </p>
          <h2 className="text-lg font-extrabold text-[#0F172A]">
            Centro Operativo TRIBUTCALEND
          </h2>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            {
              id: 'pqrs' as const,
              label: `Bandeja PQRSD (${pqrsList.filter((p) => p.status !== 'resuelto').length})`,
              icon: Inbox,
            },
            {
              id: 'refunds' as const,
              label: `Tickets Devolución (${refunds.length})`,
              icon: RotateCcw,
            },
            {
              id: 'profiles_declarations' as const,
              label: 'Perfiles 100% y Declaraciones',
              icon: FileCheck2,
            },
            {
              id: 'cms_branding_auth' as const,
              label: 'CMS, Empresa, Wompi & OAuth',
              icon: Building2,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition-all ${
                  active
                    ? 'bg-gradient-to-r from-[#4C1D95] to-[#6D28D9] text-white shadow-sm'
                    : 'border border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:border-[#8B5CF6]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ====================================================================
          SUBTAB 1: BANDEJA PQRSD
         ==================================================================== */}
      {subTab === 'pqrs' && (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
            <div>
              <h3 className="text-sm font-extrabold text-[#0F172A]">
                Bandeja Oficial de PQRSD ({visiblePqrs.length})
              </h3>
              <p className="text-xs text-[#475569]">
                Solicitudes radicadas desde el botón flotante PQRSD y la sección Contáctanos.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {(['all', 'nuevo', 'en_gestion', 'resuelto'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setPqrsFilter(st)}
                  className={`rounded-full px-3 py-1 text-[11px] font-bold border ${
                    pqrsFilter === st
                      ? 'border-[#4C1D95] bg-[#4C1D95] text-white'
                      : 'border-[#E2E8F0] bg-white text-[#334155]'
                  }`}
                >
                  {st === 'all'
                    ? 'Todos'
                    : st === 'nuevo'
                      ? 'Nuevos'
                      : st === 'en_gestion'
                        ? 'En gestión'
                        : 'Resueltos'}
                </button>
              ))}
              <button
                type="button"
                onClick={() => void loadPqrsAndRefunds()}
                className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] px-3 py-1 text-[11px] font-bold text-[#4C1D95]"
              >
                <RefreshCw className={`h-3 w-3 ${loadingPqrs ? 'animate-spin' : ''}`} />
                <span>Actualizar</span>
              </button>
            </div>
          </div>

          {visiblePqrs.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#64748B]">
              No hay solicitudes PQRSD registradas en este filtro.
            </p>
          ) : (
            <div className="space-y-3">
              {visiblePqrs.map((ticket) => (
                <div
                  key={ticket.id}
                  className="rounded-2xl border border-[#E2E8F0] bg-[#FAFAFF] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-tabular rounded-md bg-[#4C1D95] px-2 py-0.5 text-[10px] font-bold text-white">
                          {ticket.radicado}
                        </span>
                        <span className="rounded-md border border-[#DDD6FE] bg-white px-2 py-0.5 text-[10px] font-bold uppercase text-[#4C1D95]">
                          {ticket.pqrsType || ticket.kind}
                        </span>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                            ticket.status === 'resuelto'
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : ticket.status === 'en_gestion'
                                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                : 'bg-red-50 text-red-700 border border-red-200'
                          }`}
                        >
                          {ticket.status === 'resuelto'
                            ? 'Resuelto'
                            : ticket.status === 'en_gestion'
                              ? 'En gestión'
                              : 'Nuevo'}
                        </span>
                      </div>
                      <h4 className="mt-1.5 text-sm font-extrabold text-[#0F172A]">
                        {ticket.subject}
                      </h4>
                      <p className="text-[11px] text-[#475569]">
                        {ticket.fullName} · {ticket.email}
                        {ticket.whatsapp ? ` · WA +${ticket.whatsapp}` : ''}
                        {ticket.documentNumber ? ` · Doc ${ticket.documentNumber}` : ''}
                      </p>
                    </div>
                    <span className="font-tabular text-[11px] text-[#64748B]">
                      {(ticket.createdAtIso || '').slice(0, 10)}
                    </span>
                  </div>

                  <p className="rounded-xl border border-[#E2E8F0] bg-white p-3 text-xs text-[#334155] leading-relaxed">
                    {ticket.message}
                  </p>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={pqrsReplies[ticket.id] ?? ticket.adminReply ?? ''}
                      onChange={(e) =>
                        setPqrsReplies((prev) => ({ ...prev, [ticket.id]: e.target.value }))
                      }
                      placeholder="Escribe la respuesta oficial de TRIBUTCALEND..."
                      className="flex-1 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        disabled={pqrsBusyId === ticket.id}
                        onClick={() => void handleUpdatePqrs(ticket, 'en_gestion')}
                        className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1.5 text-[11px] font-bold text-amber-900"
                      >
                        En gestión
                      </button>
                      <button
                        type="button"
                        disabled={pqrsBusyId === ticket.id}
                        onClick={() => void handleUpdatePqrs(ticket, 'resuelto')}
                        className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3.5 py-1.5 text-[11px] font-bold text-white"
                      >
                        <Send className="h-3 w-3" />
                        <span>Resolver</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          SUBTAB 2: TICKETS DE DEVOLUCIÓN (CITAS PAGADAS BLOQUEADAS)
         ==================================================================== */}
      {subTab === 'refunds' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
              <p className="text-[11px] font-bold text-[#64748B]">Citas pagadas protegidas</p>
              <p className="mt-1 font-tabular text-2xl font-extrabold text-[#4C1D95]">
                {paidAppointments.length}
              </p>
              <p className="text-[11px] text-[#475569] mt-0.5 flex items-center gap-1">
                <Lock className="h-3 w-3 text-[#4C1D95]" />
                <span>Edición y borrado bloqueados para auditoría</span>
              </p>
            </div>
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
              <p className="text-[11px] font-bold text-[#64748B]">Tickets de devolución</p>
              <p className="mt-1 font-tabular text-2xl font-extrabold text-[#0F172A]">
                {refunds.length}
              </p>
              <p className="text-[11px] text-[#475569] mt-0.5">
                {refunds.filter((r) => r.status === 'solicitada' || r.status === 'en_validacion').length}{' '}
                pendiente(s) de revisión
              </p>
            </div>
            <div className="rounded-2xl border border-red-200 bg-red-50/50 p-4">
              <p className="text-[11px] font-bold text-red-700">Total reembolsado (ajuste neto)</p>
              <p className="mt-1 font-tabular text-2xl font-extrabold text-red-700">
                {formatCOP(totalRefundedCop)}
              </p>
              <p className="text-[11px] text-red-800/80 mt-0.5">
                Descontado del ingreso bruto en conciliación
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => void handleCreateRefundTicket(e)}
            className="rounded-2xl border border-[#DDD6FE] bg-white p-5 space-y-4"
          >
            <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-2">
              <Plus className="h-4 w-4 text-[#4C1D95]" />
              <span>Abrir Ticket Formal de Devolución / Reembolso</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#0F172A] mb-1">
                  Origen del pago
                </label>
                <select
                  value={newRefundSourceType}
                  onChange={(e) => {
                    setNewRefundSourceType(e.target.value as 'appointment' | 'wompi');
                    setNewRefundSourceId('');
                  }}
                  className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs"
                >
                  <option value="appointment">Cita / Renta Pagada ({paidAppointments.length})</option>
                  <option value="wompi">Pago Wompi Suscripción ({wompiPayments.length})</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#0F172A] mb-1">
                  Seleccionar registro pagado *
                </label>
                <select
                  value={newRefundSourceId}
                  onChange={(e) => setNewRefundSourceId(e.target.value)}
                  required
                  className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs"
                >
                  <option value="">-- Selecciona --</option>
                  {newRefundSourceType === 'appointment'
                    ? paidAppointments.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.confirmationCode} · {a.clientName} ({formatCOP(a.feeCop || 75000)})
                        </option>
                      ))
                    : wompiPayments.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.reference} · {p.userName} ({formatCOP(p.amountCop)})
                        </option>
                      ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#0F172A] mb-1">
                  Monto a reembolsar (COP, opcional)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={newRefundAmount}
                  onChange={(e) => setNewRefundAmount(e.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="Automático si se deja vacío"
                  className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 font-tabular text-xs"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newRefundReason}
                onChange={(e) => setNewRefundReason(e.target.value)}
                placeholder="Motivo auditado de la solicitud de devolución (ej. doble cobro, cancelación anticipada)..."
                required
                className="flex-1 rounded-xl border border-[#CBD5E1] px-3.5 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={creatingRefund}
                className="tc-btn-3d inline-flex items-center justify-center gap-1.5 px-5 py-2 text-xs font-bold disabled:opacity-60"
              >
                {creatingRefund ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RotateCcw className="h-3.5 w-3.5" />
                )}
                <span>Crear Ticket de Devolución</span>
              </button>
            </div>
          </form>

          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#0F172A]">
                Historial Auditado de Devoluciones ({refunds.length})
              </h3>
              <button
                type="button"
                onClick={() => void loadPqrsAndRefunds()}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#4C1D95]"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingRefunds ? 'animate-spin' : ''}`} />
                <span>Recargar</span>
              </button>
            </div>

            {refunds.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#64748B]">
                No se han abierto tickets de devolución.
              </p>
            ) : (
              <div className="space-y-3">
                {refunds.map((rf) => (
                  <div
                    key={rf.id}
                    className="rounded-xl border border-[#E2E8F0] bg-[#FAFAFF] p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-tabular rounded bg-[#4C1D95] px-2 py-0.5 text-[10px] font-bold text-white">
                          {rf.ticketCode}
                        </span>
                        <span className="text-xs font-extrabold text-[#0F172A]">
                          {rf.clientName}
                        </span>
                        <span className="text-[11px] text-[#475569]">{rf.clientEmail}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-tabular text-sm font-extrabold text-red-700">
                          {formatCOP(rf.amountCop)}
                        </span>
                        <span className="rounded-md border border-[#DDD6FE] bg-white px-2 py-0.5 text-[10px] font-bold uppercase text-[#4C1D95]">
                          {rf.status}
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-[#334155]">
                      <strong>Motivo:</strong> {rf.reason}
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={refundNotes[rf.id] ?? rf.validationNotes ?? ''}
                        onChange={(e) =>
                          setRefundNotes((prev) => ({ ...prev, [rf.id]: e.target.value }))
                        }
                        placeholder="Soporte o nota contable de validación / reembolso..."
                        className="flex-1 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs"
                      />
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          disabled={refundBusyId === rf.id}
                          onClick={() => void handleUpdateRefundStatus(rf, 'en_validacion')}
                          className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-[11px] font-bold text-amber-900"
                        >
                          Validar
                        </button>
                        <button
                          type="button"
                          disabled={refundBusyId === rf.id}
                          onClick={() => void handleUpdateRefundStatus(rf, 'aprobada')}
                          className="rounded-full border border-[#4C1D95] bg-[#F5F3FF] px-3 py-1 text-[11px] font-bold text-[#4C1D95]"
                        >
                          Aprobar
                        </button>
                        <button
                          type="button"
                          disabled={refundBusyId === rf.id}
                          onClick={() => void handleUpdateRefundStatus(rf, 'reembolsada')}
                          className="rounded-full bg-emerald-600 px-3 py-1 text-[11px] font-bold text-white"
                        >
                          Marcar Reembolsada
                        </button>
                        <button
                          type="button"
                          disabled={refundBusyId === rf.id}
                          onClick={() => void handleUpdateRefundStatus(rf, 'rechazada')}
                          className="rounded-full border border-red-200 bg-white px-3 py-1 text-[11px] font-bold text-red-600"
                        >
                          Rechazar
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ====================================================================
          SUBTAB 3: INSPECTOR 100% PERFIL + CARGA DIRECTA DE DECLARACIONES
         ==================================================================== */}
      {subTab === 'profiles_declarations' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-3">
            <div className="relative">
              <Search className="h-4 w-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Buscar usuario por nombre, documento o email..."
                className="w-full rounded-xl border border-[#CBD5E1] pl-9 pr-3 py-2 text-xs"
              />
            </div>

            <div className="max-h-[540px] overflow-y-auto space-y-1.5 pr-1">
              {filteredUsers.map((u) => {
                const active = inspectedUser?.uid === u.uid;
                return (
                  <button
                    key={u.uid}
                    type="button"
                    onClick={() => setSelectedUserUid(u.uid)}
                    className={`w-full rounded-xl border p-3 text-left transition-all ${
                      active
                        ? 'border-[#4C1D95] bg-[#F5F3FF]'
                        : 'border-[#E2E8F0] bg-white hover:border-[#8B5CF6]'
                    }`}
                  >
                    <p className="text-xs font-extrabold text-[#0F172A] truncate">
                      {u.displayName || u.email}
                    </p>
                    <p className="text-[11px] text-[#475569] truncate">
                      {u.documentType || 'CC'} {u.documentNumber || 'Sin doc'} · {u.email}
                    </p>
                    <div className="mt-1 flex items-center justify-between text-[10px] font-bold">
                      <span className={u.isPremium ? 'text-emerald-700' : 'text-[#64748B]'}>
                        {u.subscriptionTier || (u.isPremium ? 'premium' : 'free')}
                      </span>
                      <span className="font-tabular text-[#4C1D95]">
                        Perfil {u.profileCompletionPct ?? 0}%
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-8 space-y-5">
            {inspectedUser ? (
              <>
                <div className="rounded-2xl border border-[#DDD6FE] bg-white p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#6D28D9]">
                        Ficha Completa 100% Sincronizada (Firestore users/{inspectedUser.uid.slice(0, 8)}…)
                      </p>
                      <h3 className="text-base font-extrabold text-[#0F172A]">
                        {inspectedUser.displayName}
                      </h3>
                    </div>
                    <span className="rounded-full bg-[#F5F3FF] border border-[#DDD6FE] px-3 py-1 font-tabular text-xs font-extrabold text-[#4C1D95]">
                      Últimos 2 dígitos: {inspectedUser.lastNitDigits || '--'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                    <div className="rounded-xl bg-[#F8FAFC] p-3">
                      <p className="text-[10px] font-bold uppercase text-[#64748B]">Identificación</p>
                      <p className="mt-0.5 font-tabular font-bold text-[#0F172A]">
                        {inspectedUser.documentType || 'CC'}{' '}
                        {inspectedUser.documentNumber || 'No registrado'}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#F8FAFC] p-3">
                      <p className="text-[10px] font-bold uppercase text-[#64748B]">
                        Correo & WhatsApp
                      </p>
                      <p className="mt-0.5 font-semibold text-[#0F172A] truncate">
                        {inspectedUser.email}
                      </p>
                      <p className="font-tabular text-[#4C1D95]">
                        {inspectedUser.whatsapp || 'Sin WhatsApp'}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#F8FAFC] p-3">
                      <p className="text-[10px] font-bold uppercase text-[#64748B]">Ubicación</p>
                      <p className="mt-0.5 font-semibold text-[#0F172A]">
                        {[inspectedUser.city, inspectedUser.department].filter(Boolean).join(', ') ||
                          'Sin ciudad'}
                      </p>
                      <p className="text-[11px] text-[#64748B] truncate">
                        {inspectedUser.address || ''}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#F8FAFC] p-3">
                      <p className="text-[10px] font-bold uppercase text-[#64748B]">
                        Perfiles Persona Natural
                      </p>
                      <p className="mt-0.5 font-semibold text-[#0F172A]">
                        {(inspectedUser.subProfiles || []).join(', ') || 'Sin subperfiles'}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#F8FAFC] p-3">
                      <p className="text-[10px] font-bold uppercase text-[#64748B]">
                        Canales de Alerta
                      </p>
                      <p className="mt-0.5 font-semibold text-[#0F172A]">
                        Correo: {inspectedUser.notifyEmail !== false ? 'Activo' : 'Off'} · WA:{' '}
                        {inspectedUser.notifyWhatsapp ? 'Activo' : 'Off'}
                      </p>
                      <p className="text-[11px] text-[#4C1D95]">
                        Alertas personalizadas: {(inspectedUser.customAlerts || []).length}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#F8FAFC] p-3">
                      <p className="text-[10px] font-bold uppercase text-[#64748B]">
                        Suscripción & Boletín
                      </p>
                      <p className="mt-0.5 font-bold text-emerald-700">
                        {inspectedUser.subscriptionTier ||
                          (inspectedUser.isPremium ? 'premium' : 'free')}
                      </p>
                      <p className="text-[11px] text-[#64748B]">
                        Boletín: {inspectedUser.newsletterFrequency || 'quincenal'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Subida directa de declaración al cliente por Admin */}
                <form
                  onSubmit={(e) => void handleAdminUploadDeclaration(e)}
                  className="rounded-2xl border border-[#DDD6FE] bg-white p-5 space-y-4"
                >
                  <h4 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-2">
                    <UploadCloud className="h-4 w-4 text-[#4C1D95]" />
                    <span>
                      Subir Declaración PDF/XML Directamente a Bóveda de{' '}
                      {inspectedUser.displayName}
                    </span>
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-[#0F172A] mb-1">
                        Año Gravable
                      </label>
                      <select
                        value={adminUploadYear}
                        onChange={(e) => setAdminUploadYear(Number(e.target.value))}
                        className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 font-tabular text-xs font-bold"
                      >
                        {[2023, 2024, 2025, 2026, 2027].map((yr) => (
                          <option key={yr} value={yr}>
                            AG {yr}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#0F172A] mb-1">
                        Documento
                      </label>
                      <select
                        value={adminUploadFormCode}
                        onChange={(e) => setAdminUploadFormCode(e.target.value)}
                        className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs"
                      >
                        <option value="Declaración de Renta PN">Declaración de Renta PN</option>
                        <option value="Recibo 490">Recibo Oficial 490</option>
                        <option value="Anexo Tributario DIAN">Anexo Tributario DIAN</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#0F172A] mb-1">
                        Fecha presentación
                      </label>
                      <input
                        type="date"
                        value={adminUploadFilingDate}
                        onChange={(e) => setAdminUploadFilingDate(e.target.value)}
                        className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 font-tabular text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#0F172A] mb-1">
                        Estado
                      </label>
                      <select
                        value={adminUploadStatus}
                        onChange={(e) => setAdminUploadStatus(e.target.value as DeclarationStatus)}
                        className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs font-bold"
                      >
                        <option value="Presentada">Presentada</option>
                        <option value="En preparación">En preparación</option>
                        <option value="Pendiente">Pendiente</option>
                        <option value="No obligado a declarar">No obligado a declarar</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                    <input
                      type="text"
                      value={adminUploadFormNumber}
                      onChange={(e) => setAdminUploadFormNumber(e.target.value)}
                      placeholder="N.º de formulario / autoadhesivo DIAN (opcional)"
                      className="rounded-xl border border-[#CBD5E1] px-3 py-2 font-tabular text-xs"
                    />
                    <input
                      type="file"
                      accept=".pdf,.xml,application/pdf,text/xml,application/xml"
                      onChange={(e) => setAdminUploadFile(e.target.files?.[0] || null)}
                      className="text-xs text-[#334155] file:mr-2 file:rounded-full file:border-0 file:bg-[#F5F3FF] file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-[#4C1D95]"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={uploadingDecl}
                      className="tc-btn-3d inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold disabled:opacity-60"
                    >
                      {uploadingDecl ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      <span>Archivar en Bóveda del Cliente</span>
                    </button>
                  </div>
                </form>

                {/* Historial de carpetas y cambio de estado */}
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-extrabold text-[#0F172A]">
                      Declaraciones Archivadas del Cliente ({selectedUserFolders.length} carpetas)
                    </h4>
                    {loadingFolders && <Loader2 className="h-4 w-4 animate-spin text-[#4C1D95]" />}
                  </div>

                  {selectedUserFolders.length === 0 ? (
                    <p className="text-xs text-[#64748B]">
                      Este cliente aún no tiene carpetas sincronizadas en Firestore. Sube una arriba
                      para inicializar su año gravable.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {selectedUserFolders.map((fld) => (
                        <div
                          key={fld.id}
                          className="rounded-xl border border-[#E2E8F0] bg-[#FAFAFF] p-3.5 space-y-2"
                        >
                          <p className="text-xs font-extrabold text-[#4C1D95] font-tabular">
                            Año Gravable {fld.year} · {fld.declarations?.length || 0} registro(s)
                          </p>
                          {(fld.declarations || []).map((decl) => (
                            <div
                              key={decl.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="font-bold text-[#0F172A] truncate">{decl.title}</p>
                                <p className="text-[11px] text-[#64748B] font-tabular">
                                  {decl.filingDate} · {decl.receiptPdfName || 'Sin archivo adjunto'}
                                </p>
                              </div>
                              <select
                                value={decl.status}
                                onChange={(e) =>
                                  void handleAdminChangeDeclStatus(
                                    fld.year,
                                    e.target.value as DeclarationStatus
                                  )
                                }
                                className="rounded-lg border border-[#DDD6FE] bg-[#F5F3FF] px-2.5 py-1 text-[11px] font-bold text-[#4C1D95]"
                              >
                                <option value="Pendiente">Pendiente</option>
                                <option value="En preparación">En preparación</option>
                                <option value="Presentada">Presentada</option>
                                <option value="No obligado a declarar">
                                  No obligado a declarar
                                </option>
                              </select>
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-10 text-center text-xs text-[#64748B]">
                Selecciona un usuario a la izquierda para inspeccionar su perfil completo y gestionar
                sus declaraciones.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ====================================================================
          SUBTAB 4: CMS EN VIVO, IDENTIDAD EMPRESARIAL, WOMPI AUTO-DEBIT, OAUTH Y UVT
         ==================================================================== */}
      {subTab === 'cms_branding_auth' && (
        <form onSubmit={(e) => void handleSaveBrandCmsAuth(e)} className="space-y-5">
          {/* Identidad Corporativa y Redes */}
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-4">
            <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-2">
              <Building2 className="h-4 w-4 text-[#4C1D95]" />
              <span>Identidad Corporativa, Logo, Teléfonos y Redes de TRIBUTCALEND</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-[11px] font-bold text-[#0F172A] mb-1">
                  Nombre de la empresa
                </label>
                <input
                  type="text"
                  value={firmName}
                  onChange={(e) => setFirmName(e.target.value)}
                  className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#0F172A] mb-1">
                  Dirección oficial
                </label>
                <input
                  type="text"
                  value={companyAddress}
                  onChange={(e) => setCompanyAddress(e.target.value)}
                  className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#0F172A] mb-1">País</label>
                <input
                  type="text"
                  value={companyCountry}
                  onChange={(e) => setCompanyCountry(e.target.value)}
                  className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#0F172A] mb-1">
                  Teléfonos visibles
                </label>
                <input
                  type="text"
                  value={companyPhones}
                  onChange={(e) => setCompanyPhones(e.target.value)}
                  className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 font-tabular text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-[#0F172A] mb-1">
                  Horario de atención
                </label>
                <input
                  type="text"
                  value={businessHours}
                  onChange={(e) => setBusinessHours(e.target.value)}
                  className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-[#0F172A] mb-1">
                  Logo corporativo (URL o subir imagen &lt;400 KB)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={logoUrl}
                    onChange={(e) => setLogoUrl(e.target.value)}
                    placeholder="https://... o sube un archivo"
                    className="flex-1 rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs"
                  />
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleLogoFileChange}
                    className="text-xs text-[#334155] file:mr-2 file:rounded-full file:border-0 file:bg-[#F5F3FF] file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-[#4C1D95]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#0F172A] mb-1">
                  Pie legal del sitio
                </label>
                <input
                  type="text"
                  value={legalFooterText}
                  onChange={(e) => setLegalFooterText(e.target.value)}
                  className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-2 border-t border-[#E2E8F0]">
              <input
                type="url"
                value={instagramUrl}
                onChange={(e) => setInstagramUrl(e.target.value)}
                placeholder="Instagram URL"
                className="rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs"
              />
              <input
                type="url"
                value={facebookUrl}
                onChange={(e) => setFacebookUrl(e.target.value)}
                placeholder="Facebook URL"
                className="rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs"
              />
              <input
                type="url"
                value={linkedinUrl}
                onChange={(e) => setLinkedinUrl(e.target.value)}
                placeholder="LinkedIn URL"
                className="rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs"
              />
              <input
                type="url"
                value={youtubeUrl}
                onChange={(e) => setYoutubeUrl(e.target.value)}
                placeholder="YouTube URL"
                className="rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs"
              />
              <input
                type="url"
                value={tiktokUrl}
                onChange={(e) => setTiktokUrl(e.target.value)}
                placeholder="TikTok URL"
                className="rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs"
              />
            </div>
          </div>

          {/* Wompi Débito Automático + OAuth Microsoft / Apple */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-3.5">
              <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-emerald-600" />
                <span>Wompi — Control de Débito Automático</span>
              </h3>
              <label className="flex items-center justify-between gap-3 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF]/60 p-3.5 cursor-pointer">
                <div>
                  <p className="text-xs font-extrabold text-[#0F172A]">
                    Habilitar botón de Débito Automático en Planes
                  </p>
                  <p className="text-[11px] text-[#475569]">
                    Actívalo cuando tu llave de tokenización recurrente Wompi esté aprobada.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={wompiAutoDebitEnabled}
                  onChange={(e) => setWompiAutoDebitEnabled(e.target.checked)}
                  className="h-5 w-5 accent-[#4C1D95]"
                />
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-[#0F172A] mb-1">
                    Llave Pública Wompi (pub_prod_...)
                  </label>
                  <input
                    type="text"
                    value={wompiPublicKey}
                    onChange={(e) => setWompiPublicKey(e.target.value)}
                    placeholder="pub_prod_..."
                    className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 font-tabular text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#0F172A] mb-1">
                    Entorno Wompi
                  </label>
                  <select
                    value={wompiEnvironment}
                    onChange={(e) =>
                      setWompiEnvironment(e.target.value as 'sandbox' | 'production')
                    }
                    className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs font-bold"
                  >
                    <option value="production">Producción (Colombia)</option>
                    <option value="sandbox">Pruebas (Sandbox)</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-[#DDD6FE] bg-white p-5 space-y-4">
              <div>
                <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-[#4C1D95]" />
                  <span>Configuración de Proveedores de Inicio de Sesión</span>
                </h3>
                <p className="text-[11px] text-[#64748B] mt-0.5">
                  Activa o desactiva los botones de acceso rápido visibles en <strong>Iniciar Sesión</strong> y <strong>Crear Cuenta</strong>. El App Secret de Facebook se guarda únicamente en el servidor.
                </p>
              </div>

              {/* 1. Google */}
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 flex items-center justify-between gap-3">
                <label className="flex items-center gap-2.5 text-xs font-extrabold text-[#0F172A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={googleEnabled}
                    onChange={(e) => setGoogleEnabled(e.target.checked)}
                    className="h-4 w-4 accent-[#4C1D95]"
                  />
                  <span>Google (Activo por defecto)</span>
                </label>
                <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                  Firebase Auth Nativo
                </span>
              </div>

              {/* 1B. Apple ID (Sign in with Apple) */}
              <div className="rounded-xl border border-[#E2E8F0] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-2.5 text-xs font-extrabold text-[#0F172A] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={appleEnabled}
                      onChange={(e) => setAppleEnabled(e.target.checked)}
                      className="h-4 w-4 accent-[#4C1D95]"
                    />
                    <span>Apple ID (Sign in with Apple)</span>
                  </label>
                  <span className="rounded-md bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-extrabold text-[#334155]">
                    iOS / Web OAuth
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={appleClientId}
                    onChange={(e) => setAppleClientId(e.target.value)}
                    placeholder="Apple Services ID (ej. com.tributcalend.app.web)"
                    className="rounded-xl border border-[#CBD5E1] px-3 py-2 font-tabular text-xs"
                  />
                  <input
                    type="text"
                    value={appleTeamId}
                    onChange={(e) => setAppleTeamId(e.target.value)}
                    placeholder="Apple Team ID (opcional)"
                    className="rounded-xl border border-[#CBD5E1] px-3 py-2 font-tabular text-xs"
                  />
                </div>
              </div>

              {/* 2. Microsoft / Hotmail / Outlook */}
              <div className="rounded-xl border border-[#E2E8F0] p-3.5 space-y-2.5">
                <label className="flex items-center gap-2.5 text-xs font-extrabold text-[#0F172A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={msEnabled}
                    onChange={(e) => setMsEnabled(e.target.checked)}
                    className="h-4 w-4 accent-[#4C1D95]"
                  />
                  <span>Microsoft / Hotmail / Outlook (OAuth 2.0)</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={msClientId}
                    onChange={(e) => setMsClientId(e.target.value)}
                    placeholder="Microsoft Client ID (Azure / Entra ID)"
                    className="rounded-xl border border-[#CBD5E1] px-3 py-2 font-tabular text-xs"
                  />
                  <input
                    type="text"
                    value={msTenantId}
                    onChange={(e) => setMsTenantId(e.target.value)}
                    placeholder="Tenant ID (ej. common)"
                    className="rounded-xl border border-[#CBD5E1] px-3 py-2 font-tabular text-xs"
                  />
                </div>
                <input
                  type="url"
                  value={oauthRedirectUri}
                  onChange={(e) => setOauthRedirectUri(e.target.value)}
                  placeholder="Redirect URI autorizada Microsoft"
                  className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 font-tabular text-xs"
                />
              </div>

              {/* 3. Facebook */}
              <div className="rounded-xl border border-[#E2E8F0] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-2.5 text-xs font-extrabold text-[#0F172A] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={fbEnabled}
                      onChange={(e) => setFbEnabled(e.target.checked)}
                      className="h-4 w-4 accent-[#4C1D95]"
                    />
                    <span>Facebook Login (Meta Developers)</span>
                  </label>
                  <span
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-extrabold ${
                      hasFbAppSecretOnServer
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-[#F1F5F9] text-[#475569]'
                    }`}
                  >
                    <Lock className="h-3 w-3" />
                    <span>
                      {hasFbAppSecretOnServer ? 'App Secret en servidor' : 'App Secret solo servidor'}
                    </span>
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={fbAppId}
                    onChange={(e) => setFbAppId(e.target.value)}
                    placeholder="Facebook App ID"
                    className="rounded-xl border border-[#CBD5E1] px-3 py-2 font-tabular text-xs"
                  />
                  <input
                    type="password"
                    value={fbAppSecret}
                    onChange={(e) => setFbAppSecret(e.target.value)}
                    placeholder={
                      hasFbAppSecretOnServer
                        ? '•••••••• (Ya guardado en servidor)'
                        : 'Facebook App Secret (nunca en navegador)'
                    }
                    className="rounded-xl border border-[#CBD5E1] px-3 py-2 font-tabular text-xs"
                  />
                </div>
                <input
                  type="url"
                  value={fbRedirectUri}
                  onChange={(e) => setFbRedirectUri(e.target.value)}
                  placeholder="Redirect URI autorizada Facebook"
                  className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 font-tabular text-xs"
                />
              </div>
            </div>
          </div>

          {/* Tabla Histórica UVT 3 Años */}
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-2">
              <Globe2 className="h-4 w-4 text-[#4C1D95]" />
              <span>Histórico Oficial UVT y Sanción Mínima (3 Años visibles en Homepage y Topes)</span>
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {uvtDraft.map((row, idx) => (
                <div
                  key={row.year}
                  className="rounded-xl border border-[#DDD6FE] bg-[#FAFAFF] p-3.5 space-y-2"
                >
                  <p className="font-tabular text-xs font-extrabold text-[#4C1D95]">
                    Vigencia {row.year}
                  </p>
                  <input
                    type="number"
                    value={row.uvtValue}
                    onChange={(e) => {
                      const val = Number(e.target.value) || 0;
                      setUvtDraft((prev) =>
                        prev.map((it, i) =>
                          i === idx
                            ? { ...it, uvtValue: val, minSanctionCop: Math.round(val * 10) }
                            : it
                        )
                      );
                    }}
                    placeholder="Valor UVT COP"
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 font-tabular text-xs"
                  />
                  <input
                    type="number"
                    value={row.minSanctionCop}
                    onChange={(e) =>
                      setUvtDraft((prev) =>
                        prev.map((it, i) =>
                          i === idx
                            ? { ...it, minSanctionCop: Number(e.target.value) || 0 }
                            : it
                        )
                      )
                    }
                    placeholder="Sanción mínima (10 UVT)"
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 font-tabular text-xs"
                  />
                  <input
                    type="text"
                    value={row.label || ''}
                    onChange={(e) =>
                      setUvtDraft((prev) =>
                        prev.map((it, i) =>
                          i === idx ? { ...it, label: e.target.value } : it
                        )
                      )
                    }
                    placeholder="Resolución DIAN"
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* CMS Textos Editables en Vivo */}
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-3.5">
            <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#6D28D9]" />
              <span>CMS de Textos Editables en Vivo (Homepage & App)</span>
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {DEFAULT_CMS_KEYS.map((item) => (
                <div key={item.key}>
                  <label className="block text-[11px] font-bold text-[#0F172A] mb-1">
                    {item.label}{' '}
                    <span className="font-mono text-[10px] text-[#64748B]">({item.key})</span>
                  </label>
                  <input
                    type="text"
                    value={cmsDraft[item.key] || ''}
                    onChange={(e) =>
                      setCmsDraft((prev) => ({ ...prev, [item.key]: e.target.value }))
                    }
                    placeholder={item.placeholder}
                    className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs"
                  />
                </div>
              ))}
            </div>
            <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-[#E2E8F0]">
              <input
                type="text"
                value={newCmsKey}
                onChange={(e) => setNewCmsKey(e.target.value.replace(/[^a-zA-Z0-9_]/g, ''))}
                placeholder="Nueva clave CMS (ej. promo_banner_copy)"
                className="sm:w-64 rounded-xl border border-[#CBD5E1] px-3 py-2 font-mono text-xs"
              />
              <input
                type="text"
                value={newCmsValue}
                onChange={(e) => setNewCmsValue(e.target.value)}
                placeholder="Texto visible para esa clave..."
                className="flex-1 rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newCmsKey.trim()) return;
                  setCmsDraft((prev) => ({ ...prev, [newCmsKey.trim()]: newCmsValue.trim() }));
                  setNewCmsKey('');
                  setNewCmsValue('');
                }}
                className="tc-btn-3d-secondary px-4 py-2 text-xs font-bold"
              >
                + Añadir clave CMS
              </button>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingBrand}
              className="tc-btn-3d inline-flex items-center gap-2 px-6 py-3 text-xs font-extrabold disabled:opacity-60"
            >
              {savingBrand ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              <span>Guardar Configuración Empresarial, CMS, Wompi y OAuth</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
