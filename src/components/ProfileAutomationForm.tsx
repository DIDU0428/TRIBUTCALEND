import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  BellRing,
  Bot,
  Check,
  CheckCircle2,
  FileText,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Save,
  ShieldCheck,
  UploadCloud,
  User,
} from 'lucide-react';
import { analyzeRutFileWithAi } from '../utils/aiClient';
import {
  evaluateProfileCompleteness,
  extractLastTwoDigits,
  normalizeColombianWhatsapp,
} from '../utils/taxEngine';
import { DataPolicyModal } from './DataPolicyModal';
import type {
  DocumentType,
  FiscalProfile,
  IvaPeriodicity,
  NewsletterFrequency,
  TaxpayerSubProfile,
  TaxpayerType,
  TaxRegime,
  TaxResponsibility,
} from '../types';

const SUB_PROFILE_OPTIONS: {
  id: TaxpayerSubProfile;
  label: string;
  hint: string;
}[] = [
  { id: 'asalariado', label: 'Asalariado', hint: 'Contrato laboral, F220' },
  { id: 'independiente', label: 'Independiente', hint: 'Honorarios / servicios, PILA' },
  { id: 'comerciante', label: 'Comerciante', hint: 'Ventas, inventario o POS' },
  { id: 'pensionado', label: 'Pensionado', hint: 'Mesadas Ley 100, tope exento' },
  { id: 'rentista_capital', label: 'Rentista de Capital', hint: 'Arriendos, CDT, dividendos' },
];

const NEWSLETTER_FREQ_OPTIONS: { id: NewsletterFrequency; label: string }[] = [
  { id: 'diario', label: 'Diario' },
  { id: 'cada_3_dias', label: 'Cada 3 días' },
  { id: 'semanal', label: 'Semanal' },
  { id: 'quincenal', label: 'Quincenal' },
  { id: 'mensual', label: 'Mensual' },
];

interface ProfileAutomationFormProps {
  initialProfile: Partial<FiscalProfile>;
  userEmail: string;
  submitLabel: string;
  onSave: (profile: FiscalProfile) => void;
}

const DOCUMENT_TYPES: { id: DocumentType; label: string }[] = [
  { id: 'CC', label: 'CC · Cédula de Ciudadanía' },
  { id: 'CE', label: 'CE · Cédula de Extranjería' },
  { id: 'PPT', label: 'PPT · Permiso por Protección Temporal' },
  { id: 'PASAPORTE', label: 'PASAPORTE · Documento Internacional' },
];

const RESPONSIBILITY_OPTIONS: {
  id: TaxResponsibility;
  code: string;
  label: string;
  helper: string;
}[] = [
  {
    id: 'renta',
    code: '05',
    label: 'Declaración de Renta',
    helper: 'Impuesto sobre la Renta · Personas Naturales',
  },
  {
    id: 'iva',
    code: '48',
    label: 'IVA (Bimestral / Cuatrimestral)',
    helper: 'Formulario 300 periódico',
  },
  {
    id: 'retencion',
    code: '07 / 09',
    label: 'Retención en la Fuente',
    helper: 'Formulario 350 mensual',
  },
  {
    id: 'exogena',
    code: '14 / Exógena',
    label: 'Exógena',
    helper: 'Reporte anual de medios magnéticos DIAN',
  },
];

function splitFullName(full?: string): { first: string; last: string } {
  const parts = (full || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return { first: parts[0] || '', last: '' };
  if (parts.length === 2) return { first: parts[0], last: parts[1] };
  const mid = Math.ceil(parts.length / 2);
  return {
    first: parts.slice(0, mid).join(' '),
    last: parts.slice(mid).join(' '),
  };
}

export function ProfileAutomationForm({
  initialProfile,
  userEmail,
  submitLabel,
  onSave,
}: ProfileAutomationFormProps) {
  const [tab, setTab] = useState<'ai' | 'manual'>('ai');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fallbackSplit = splitFullName(initialProfile.fullName);
  const [firstName, setFirstName] = useState(
    initialProfile.firstName || fallbackSplit.first
  );
  const [lastName, setLastName] = useState(
    initialProfile.lastName || fallbackSplit.last
  );
  const [fullName, setFullName] = useState(initialProfile.fullName || '');
  const [documentType, setDocumentType] = useState<DocumentType>(
    initialProfile.documentType || 'CC'
  );
  const [documentNumber, setDocumentNumber] = useState(
    initialProfile.documentNumber || ''
  );
  const [address, setAddress] = useState(initialProfile.address || '');
  const [department, setDepartment] = useState(initialProfile.department || '');
  const [city, setCity] = useState(initialProfile.city || '');
  const [country, setCountry] = useState(initialProfile.country || 'Colombia');
  const [ciiuInput, setCiiuInput] = useState(
    (initialProfile.ciiuCodes || []).join(', ')
  );
  const [email, setEmail] = useState(initialProfile.email || userEmail || '');
  const [phone, setPhone] = useState(initialProfile.phone || '');
  const [whatsapp, setWhatsapp] = useState(initialProfile.whatsapp || '');
  const taxpayerType: TaxpayerType = 'persona_natural';
  const [subProfiles, setSubProfiles] = useState<TaxpayerSubProfile[]>(
    initialProfile.subProfiles && initialProfile.subProfiles.length > 0
      ? initialProfile.subProfiles
      : ['asalariado']
  );
  const regime: TaxRegime = 'ordinario';
  const [ivaPeriodicity, setIvaPeriodicity] = useState<IvaPeriodicity>(
    initialProfile.ivaPeriodicity || 'bimestral'
  );
  const [responsibilities, setResponsibilities] = useState<
    TaxResponsibility[]
  >(initialProfile.responsibilities || ['renta']);
  const [rutCodes, setRutCodes] = useState<string[]>(
    initialProfile.rutCodes || []
  );
  const [rutFileName, setRutFileName] = useState<string>(
    initialProfile.rutFileName || ''
  );
  const [rutIssuedDate, setRutIssuedDate] = useState<string>(
    initialProfile.rutIssuedDate || ''
  );
  const [notifyEmail, setNotifyEmail] = useState<boolean>(
    initialProfile.notifyEmail ?? true
  );
  const [notifyWhatsapp, setNotifyWhatsapp] = useState<boolean>(
    Boolean(initialProfile.notifyWhatsapp)
  );
  const [newsletterOptIn, setNewsletterOptIn] = useState<boolean>(
    initialProfile.newsletterOptIn ?? true
  );
  const [newsletterFrequency, setNewsletterFrequency] =
    useState<NewsletterFrequency>(
      initialProfile.newsletterFrequency || 'quincenal'
    );
  const [dataPolicyAccepted, setDataPolicyAccepted] = useState<boolean>(
    Boolean(initialProfile.dataPolicyAccepted)
  );
  const [alegraConsentAccepted, setAlegraConsentAccepted] = useState<boolean>(
    Boolean(initialProfile.alegraConsentAccepted)
  );
  const [policyModalOpen, setPolicyModalOpen] = useState(false);

  const [analyzingRut, setAnalyzingRut] = useState(false);
  const [aiSuccessMsg, setAiSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const computedFullName =
    [firstName.trim(), lastName.trim()].filter(Boolean).join(' ') ||
    fullName.trim();

  // Excluir dígito de verificación si el usuario digita un NIT con guion
  const baseDocWithoutDv = documentNumber.includes('-')
    ? documentNumber.split('-')[0]
    : documentNumber;

  const derivedTwoDigits = baseDocWithoutDv.trim()
    ? extractLastTwoDigits(baseDocWithoutDv)
    : initialProfile.lastNitDigits || '';

  const liveCompleteness = evaluateProfileCompleteness({
    firstName,
    lastName,
    fullName: computedFullName,
    documentType,
    documentNumber: baseDocWithoutDv,
    address,
    department,
    city,
    email,
    phone,
    whatsapp,
    taxpayerType: 'persona_natural',
    regime,
    responsibilities,
    dataPolicyAccepted,
    alegraConsentAccepted,
  });

  const toggleResponsibility = (id: TaxResponsibility) => {
    setResponsibilities((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSubProfile = (id: TaxpayerSubProfile) => {
    setSubProfiles((prev) =>
      prev.includes(id)
        ? prev.length > 1
          ? prev.filter((item) => item !== id)
          : prev
        : [...prev, id]
    );
  };

  const handleRutUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setAiSuccessMsg(null);
    setAnalyzingRut(true);

    try {
      const result = await analyzeRutFileWithAi(file);
      if (result.firstName) setFirstName(result.firstName);
      if (result.lastName) setLastName(result.lastName);
      if (result.fullName) {
        setFullName(result.fullName);
        if (!result.firstName && !result.lastName) {
          const sp = splitFullName(result.fullName);
          if (sp.first) setFirstName(sp.first);
          if (sp.last) setLastName(sp.last);
        }
      }
      if (
        result.documentType &&
        (['CC', 'CE', 'PPT', 'PASAPORTE'] as const).includes(result.documentType as 'CC' | 'CE' | 'PPT' | 'PASAPORTE')
      ) {
        setDocumentType(result.documentType);
      }
      if (result.documentNumber) setDocumentNumber(result.documentNumber);
      if (result.address) setAddress(result.address);
      if (result.department) setDepartment(result.department);
      if (result.city) setCity(result.city);
      if (Array.isArray(result.ciiuCodes) && result.ciiuCodes.length > 0) {
        setCiiuInput(result.ciiuCodes.join(', '));
      }
      if (result.email) setEmail(result.email);
      if (result.phone) {
        setPhone(result.phone);
        if (!whatsapp) setWhatsapp(result.phone);
      }
      if (Array.isArray(result.detectedCodes)) {
        setRutCodes(result.detectedCodes);
      }
      if (
        Array.isArray(result.responsibilities) &&
        result.responsibilities.length > 0
      ) {
        const valid = result.responsibilities.filter((r): r is TaxResponsibility =>
          ['renta', 'iva', 'retencion', 'exogena'].includes(r)
        );
        if (valid.length > 0) {
          setResponsibilities(valid);
        }
      }
      if (result.rutIssuedDate) {
        setRutIssuedDate(result.rutIssuedDate);
      }
      setRutFileName(file.name);
      setAiSuccessMsg(
        result.summaryNote ||
          'RUT analizado automáticamente con IA. Verifica tus datos, municipio, códigos CIIU y guarda para activar tu asistente tributario.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No fue posible analizar el archivo RUT.'
      );
    } finally {
      setAnalyzingRut(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (firstName.trim().length < 2 || lastName.trim().length < 2) {
      setErrorMsg('Ingresa tus nombres y apellidos completos.');
      return;
    }

    const cleanDoc = baseDocWithoutDv.replace(/[^0-9]/g, '');
    if (cleanDoc.length < 5) {
      setErrorMsg(
        'Ingresa tu número de documento sin dígito de verificación (mínimo 5 dígitos) para calcular tus vencimientos DIAN.'
      );
      return;
    }

    if (city.trim().length < 2) {
      setErrorMsg(
        'Ingresa tu municipio o ciudad de residencia (ej. Bogotá D.C., Medellín, Barranquilla).'
      );
      return;
    }

    if (address.trim().length < 5) {
      setErrorMsg(
        'Ingresa tu dirección de residencia completa (obligatoria para facturación electrónica Alegra).'
      );
      return;
    }

    if (!email.trim() || !email.includes('@')) {
      setErrorMsg('Ingresa un correo electrónico válido.');
      return;
    }

    if (whatsapp.replace(/[^0-9]/g, '').length < 7) {
      setErrorMsg('Ingresa tu número de WhatsApp (+57) para alertas y soporte.');
      return;
    }

    const waValidation = normalizeColombianWhatsapp(whatsapp);
    if (notifyWhatsapp && !waValidation.valid) {
      setErrorMsg(
        waValidation.error ||
          'Para activar alertas por WhatsApp, ingresa un celular colombiano válido con +57 (ej. +57 300 123 4567).'
      );
      return;
    }

    if (responsibilities.length === 0 && regime === 'ordinario') {
      setErrorMsg('Selecciona al menos una responsabilidad tributaria activa.');
      return;
    }

    if (!dataPolicyAccepted) {
      setErrorMsg(
        'Debes aceptar la Política de Tratamiento de Datos Personales para activar tu cuenta.'
      );
      return;
    }

    if (!alegraConsentAccepted) {
      setErrorMsg(
        'Debes autorizar el tratamiento de datos para la emisión de Facturación Electrónica a través de Alegra.'
      );
      return;
    }

    const finalTwoDigits = extractLastTwoDigits(cleanDoc);
    const normalizedWhatsapp = waValidation.valid
      ? waValidation.e164
      : whatsapp.trim();
    const parsedCiiu = ciiuInput
      .split(/[\s,;]+/)
      .map((c) => c.replace(/[^0-9]/g, ''))
      .filter((c) => c.length >= 3 && c.length <= 6);

    onSave({
      ...initialProfile,
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      fullName: computedFullName,
      documentType,
      documentNumber: cleanDoc,
      lastNitDigits: finalTwoDigits,
      address: address.trim(),
      department: department.trim(),
      city: city.trim(),
      country: country.trim() || 'Colombia',
      ciiuCodes: parsedCiiu,
      email: email.trim(),
      phone: (phone.trim() || normalizedWhatsapp).trim(),
      whatsapp: normalizedWhatsapp,
      notifyEmail,
      notifyWhatsapp,
      newsletterOptIn,
      newsletterFrequency,
      taxpayerType,
      subProfiles,
      regime,
      ivaPeriodicity,
      responsibilities,
      rutCodes,
      rutFileName,
      rutIssuedDate: rutIssuedDate.trim(),
      dataPolicyAccepted: true,
      dataPolicyAcceptedAt:
        initialProfile.dataPolicyAcceptedAt || new Date().toISOString(),
      alegraConsentAccepted: true,
      alegraConsentAcceptedAt:
        initialProfile.alegraConsentAcceptedAt || new Date().toISOString(),
      completedObligationIds: initialProfile.completedObligationIds || [],
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="space-y-5">
      {/* Barra en vivo de completitud del perfil */}
      <div
        className={`rounded-2xl border p-4 transition-colors ${
          liveCompleteness.isComplete
            ? 'border-[#8B5CF6] bg-[#F5F3FF]'
            : 'border-[#DDD6FE] bg-[#F8FAFC]'
        }`}
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-[#0F172A]">
              Avance obligatorio de tu perfil tributario
            </p>
            <p className="text-[11px] text-[#334155]">
              {liveCompleteness.isComplete
                ? 'Todos los campos requeridos y la política de datos están listos.'
                : `Faltan ${liveCompleteness.missingFields.length} requisito(s) para el 100% de precisión.`}
            </p>
          </div>
          <span
            className={`font-tabular text-lg font-extrabold ${
              liveCompleteness.isComplete ? 'text-[#4C1D95]' : 'text-[#6D28D9]'
            }`}
          >
            {liveCompleteness.percentage}%
          </span>
        </div>

        <div className="mt-2.5 h-2 w-full rounded-full bg-white overflow-hidden border border-[#DDD6FE]">
          <div
            className="h-full rounded-full transition-all duration-300 tc-iridescent-surface"
            style={{ width: `${liveCompleteness.percentage}%` }}
          />
        </div>

        {!liveCompleteness.isComplete && (
          <p className="mt-2 text-[11px] text-[#4C1D95]">
            <strong>Pendiente:</strong>{' '}
            {liveCompleteness.missingFields.join(' · ')}
          </p>
        )}
      </div>

      {/* Pestañas Opción A (IA) y Opción B (Manual) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1.5 rounded-2xl bg-[#F5F3FF] border border-[#DDD6FE]">
        <button
          type="button"
          onClick={() => {
            setTab('ai');
            setErrorMsg(null);
          }}
          className={`flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-all ${
            tab === 'ai'
              ? 'bg-white text-[#4C1D95] shadow-sm border border-[#DDD6FE]'
              : 'text-[#334155] hover:text-[#0F172A]'
          }`}
        >
          <Bot className="h-4 w-4 text-[#6D28D9]" />
          <span>Opción A · Lector RUT con IA</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('manual');
            setErrorMsg(null);
          }}
          className={`flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-all ${
            tab === 'manual'
              ? 'bg-white text-[#4C1D95] shadow-sm border border-[#DDD6FE]'
              : 'text-[#334155] hover:text-[#0F172A]'
          }`}
        >
          <FileText className="h-4 w-4 text-[#4C1D95]" />
          <span>Opción B · Registro Manual</span>
        </button>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-[#6D28D9] bg-[#F5F3FF] px-4 py-3 text-xs font-semibold text-[#2E1065]"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#4C1D95]" />
          <span>{errorMsg}</span>
        </div>
      )}

      {tab === 'ai' && (
        <div className="rounded-2xl border border-dashed border-[#6D28D9]/45 bg-white p-5 text-center shadow-xs">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,image/png,image/jpeg,image/webp"
            onChange={handleRutUpload}
            className="hidden"
            id="rut-ai-upload"
          />

          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl tc-iridescent-surface text-white shadow-sm">
            {analyzingRut ? (
              <Loader2 className="h-6 w-6 animate-spin" />
            ) : (
              <UploadCloud className="h-6 w-6" />
            )}
          </div>

          <h3 className="mt-3 text-sm font-bold text-[#0F172A]">
            {analyzingRut
              ? 'Extrayendo casillas del RUT con IA...'
              : 'Adjuntar RUT (PDF o Imagen)'}
          </h3>
          <p className="mt-1 text-xs text-[#334155] max-w-md mx-auto">
            Extraemos automáticamente nombres, documento sin dígito de verificación, dirección, departamento, municipio, códigos CIIU y responsabilidades DIAN (05 Renta, 48 IVA, etc.).
          </p>

          <label
            htmlFor="rut-ai-upload"
            className={`tc-btn-3d-secondary mt-4 inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
              analyzingRut ? 'pointer-events-none opacity-60' : ''
            }`}
          >
            <UploadCloud className="h-4 w-4 text-[#4C1D95]" />
            <span>
              {rutFileName
                ? `Cambiar archivo (${rutFileName})`
                : 'Seleccionar RUT (PDF / JPG / PNG)'}
            </span>
          </label>

          {aiSuccessMsg && (
            <div className="mt-4 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] p-3 text-left text-xs text-[#2E1065]">
              <div className="flex items-center gap-2 font-bold">
                <CheckCircle2 className="h-4 w-4 text-[#6D28D9] shrink-0" />
                <span>Extracción completada</span>
              </div>
              <p className="mt-1 text-[#334155]">{aiSuccessMsg}</p>
              {rutCodes.length > 0 && (
                <p className="mt-1.5 font-tabular font-semibold text-[#4C1D95]">
                  Códigos DIAN detectados: {rutCodes.join(', ')}
                </p>
              )}
              {rutIssuedDate && (
                <p className="mt-1 font-tabular font-semibold text-[#4C1D95]">
                  Fecha de expedición RUT detectada: {rutIssuedDate}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-2xl border border-[#DDD6FE] bg-white p-4 space-y-3 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
              <User className="h-4 w-4 text-[#4C1D95]" />
              <span>Contribuyente: Persona Natural · Régimen Ordinario</span>
            </div>
            <span className="rounded-lg bg-[#F5F3FF] border border-[#DDD6FE] px-2.5 py-0.5 text-[10px] font-bold text-[#4C1D95]">
              Colombia y Exterior
            </span>
          </div>

          <div>
            <p className="text-[11px] font-bold text-[#4C1D95] mb-1.5">
              Perfil de ingresos (puedes seleccionar varios perfiles combinados):
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-2">
              {SUB_PROFILE_OPTIONS.map((sp) => {
                const active = subProfiles.includes(sp.id);
                return (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => toggleSubProfile(sp.id)}
                    className={`rounded-xl border px-2.5 py-2 text-left transition-all ${
                      active
                        ? 'border-[#4C1D95] bg-[#F5F3FF] text-[#2E1065] shadow-xs'
                        : 'border-[#E2E8F0] bg-white text-[#334155] hover:border-[#8B5CF6]'
                    }`}
                  >
                    <p className="text-[11px] font-bold">{sp.label}</p>
                    <p className="text-[10px] opacity-80">{sp.hint}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">
              Nombres *
            </label>
            <input
              type="text"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              maxLength={80}
              required
              placeholder="Ej. Laura Sofía"
              className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#4F1D96] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">
              Apellidos *
            </label>
            <input
              type="text"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              maxLength={80}
              required
              placeholder="Ej. Gómez Martínez"
              className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#4F1D96] focus:outline-none"
            />
          </div>
        </div>

        {/* Documento de Identidad sin Dígito de Verificación */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
          <div className="sm:col-span-5">
            <label className="block text-xs font-semibold text-[#17133F] mb-1">
              Tipo de documento *
            </label>
            <select
              value={documentType}
              onChange={(e) => setDocumentType(e.target.value as DocumentType)}
              className="w-full rounded-xl border border-[#17133F]/15 bg-white px-3.5 py-2.5 text-sm text-[#17133F] focus:border-[#5b21b6] focus:outline-none"
            >
              {DOCUMENT_TYPES.map((dt) => (
                <option key={dt.id} value={dt.id}>
                  {dt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-7">
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-[#17133F]">
                Número de documento (sin dígito verificación) *
              </label>
              {derivedTwoDigits && (
                <span className="font-tabular text-[11px] font-bold text-[#4C1D95]">
                  Últimos 2 dígitos: {derivedTwoDigits}
                </span>
              )}
            </div>
            <input
              type="text"
              inputMode="numeric"
              value={documentNumber}
              onChange={(e) =>
                setDocumentNumber(
                  e.target.value.replace(/[^0-9-]/g, '').slice(0, 17)
                )
              }
              required
              placeholder="Ej. 1047458927"
              className="w-full rounded-xl border border-[#17133F]/15 px-3.5 py-2.5 font-tabular text-sm font-semibold text-[#17133F] focus:border-[#5b21b6] focus:outline-none"
            />
          </div>
        </div>

        {/* Domicilio Fiscal (Ciudad y Dirección obligatorios para Facturación Electrónica) + CIIU */}
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-3 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
            <MapPin className="h-4 w-4 text-[#4F1D96]" />
            <span>Domicilio fiscal y actividad económica (CIIU)</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[#0F172A] mb-1">
                País de residencia *
              </label>
              <input
                type="text"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                required
                maxLength={80}
                placeholder="Ej. Colombia / Estados Unidos"
                className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#4F1D96] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#0F172A] mb-1">
                Ciudad / Municipio *
              </label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                required
                maxLength={80}
                placeholder="Ej. Bogotá D.C."
                className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#4F1D96] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#0F172A] mb-1">
                Departamento / Estado
              </label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                maxLength={80}
                placeholder="Ej. Cundinamarca"
                className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#4F1D96] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#0F172A] mb-1">
                Dirección de residencia *
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                required
                maxLength={140}
                placeholder="Ej. Cra 15 # 93-47"
                className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#4F1D96] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#0F172A] mb-1">
                Códigos CIIU (Casilla 46/48)
              </label>
              <input
                type="text"
                value={ciiuInput}
                onChange={(e) => setCiiuInput(e.target.value)}
                maxLength={60}
                placeholder="Ej. 0010, 6920"
                className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 font-tabular text-xs text-[#0F172A] focus:border-[#4F1D96] focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#17133F] mb-1">
              Correo electrónico *
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              maxLength={254}
              required
              placeholder="nombre@correo.com"
              className="w-full rounded-xl border border-[#17133F]/15 px-3.5 py-2 text-sm text-[#17133F] focus:border-[#5b21b6] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#17133F] mb-1">
              Teléfono
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              maxLength={30}
              placeholder="300 000 0000"
              className="w-full rounded-xl border border-[#17133F]/15 px-3.5 py-2 text-sm text-[#17133F] focus:border-[#5b21b6] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#17133F] mb-1">
              WhatsApp (+57) *
            </label>
            <input
              type="tel"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              onBlur={() => {
                const check = normalizeColombianWhatsapp(whatsapp);
                if (check.valid) setWhatsapp(check.e164);
              }}
              maxLength={30}
              required
              placeholder="+57 300 000 0000"
              className="w-full rounded-xl border border-[#17133F]/15 px-3.5 py-2 text-sm text-[#17133F] focus:border-[#5b21b6] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#17133F] mb-1">
              Fecha expedición RUT (Casilla 61)
            </label>
            <input
              type="text"
              value={rutIssuedDate}
              onChange={(e) => setRutIssuedDate(e.target.value)}
              maxLength={40}
              placeholder="YYYY-MM-DD"
              className="w-full rounded-xl border border-[#17133F]/15 px-3.5 py-2 font-tabular text-sm text-[#17133F] focus:border-[#5b21b6] focus:outline-none"
            />
          </div>
        </div>

        <div className="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF]/70 px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
          <span className="font-bold text-[#2E1065]">
            Régimen Tributario Activo: Régimen Ordinario (Personas Naturales)
          </span>
          <span className="rounded-md bg-white border border-[#DDD6FE] px-2 py-0.5 text-[10px] font-extrabold text-[#4C1D95]">
            DIAN Oficial
          </span>
        </div>

        <div>
          <span className="block text-xs font-semibold text-[#17133F] mb-2">
            Responsabilidades activas (Códigos DIAN)
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {RESPONSIBILITY_OPTIONS.map((opt) => {
              const checked = responsibilities.includes(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => toggleResponsibility(opt.id)}
                  className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors ${
                    checked
                      ? 'border-[#4C1D95] bg-[#F5F3FF]'
                      : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      checked
                        ? 'border-[#4C1D95] bg-[#4C1D95] text-white'
                        : 'border-[#64748B]/50 bg-white'
                    }`}
                  >
                    {checked && <Check className="h-3 w-3" />}
                  </span>
                  <div>
                    <p className="text-xs font-bold text-[#0F172A]">
                      {opt.label}{' '}
                      <span className="font-tabular text-[11px] font-medium text-[#4C1D95]">
                        ({opt.code})
                      </span>
                    </p>
                    <p className="text-[11px] text-[#334155]">{opt.helper}</p>
                  </div>
                </button>
              );
            })}
          </div>

          {responsibilities.includes('iva') && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF]/60 px-4 py-2.5">
              <span className="text-xs font-semibold text-[#0F172A]">
                Periodicidad de IVA:
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIvaPeriodicity('bimestral')}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                    ivaPeriodicity === 'bimestral'
                      ? 'bg-[#4C1D95] text-white'
                      : 'bg-white text-[#334155] border border-[#E2E8F0]'
                  }`}
                >
                  Bimestral
                </button>
                <button
                  type="button"
                  onClick={() => setIvaPeriodicity('cuatrimestral')}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                    ivaPeriodicity === 'cuatrimestral'
                      ? 'bg-[#4C1D95] text-white'
                      : 'bg-white text-[#334155] border border-[#E2E8F0]'
                  }`}
                >
                  Cuatrimestral
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Canales independientes de notificación por Correo Electrónico y WhatsApp */}
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-3 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
            <BellRing className="h-4 w-4 text-[#4C1D95]" />
            <span>Alertas automáticas desde 6 meses antes y boletín quincenal</span>
          </div>

          <div className="space-y-2.5">
            <label className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 cursor-pointer">
              <div className="flex items-start gap-2.5">
                <Mail className="h-4 w-4 text-[#4C1D95] shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold text-[#0F172A]">
                    Notificaciones y noticias por Correo Electrónico
                  </p>
                  <p className="text-[11px] text-[#334155]">
                    Alertas escalonadas (6 meses, 90, 30, 15, 7, 3 días y día límite) + boletín oficial DIAN.
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={notifyEmail}
                onChange={(e) => setNotifyEmail(e.target.checked)}
                className="h-4 w-4 accent-[#4C1D95] shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 cursor-pointer">
              <div className="flex items-start gap-2.5">
                <MessageCircle className="h-4 w-4 text-[#6D28D9] shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold text-[#0F172A]">
                    Alertas e interacción directa por WhatsApp
                  </p>
                  <p className="text-[11px] text-[#334155]">
                    Requiere número celular colombiano válido con indicativo +57.
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={notifyWhatsapp}
                onChange={(e) => setNotifyWhatsapp(e.target.checked)}
                className="h-4 w-4 accent-[#6D28D9] shrink-0"
              />
            </label>

            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2.5">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <p className="text-xs font-semibold text-[#0F172A]">
                    Suscripción al Boletín Normativo y Tips Tributarios
                  </p>
                  <p className="text-[11px] text-[#334155]">
                    Recibe resúmenes ejecutivos de cambios DIAN, UVT y optimización legal de renta.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={newsletterOptIn}
                  onChange={(e) => setNewsletterOptIn(e.target.checked)}
                  className="h-4 w-4 accent-[#4C1D95] shrink-0"
                />
              </label>

              {newsletterOptIn && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[11px] font-bold text-[#4C1D95] mr-1">
                    Frecuencia preferida:
                  </span>
                  {NEWSLETTER_FREQ_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setNewsletterFrequency(opt.id)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                        newsletterFrequency === opt.id
                          ? 'bg-[#4C1D95] text-white'
                          : 'bg-white border border-[#E2E8F0] text-[#334155] hover:text-[#0F172A]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Consentimiento obligatorio Política de Tratamiento de Datos */}
        <div
          className={`rounded-2xl border p-4 transition-colors ${
            dataPolicyAccepted
              ? 'border-[#6D28D9] bg-[#F5F3FF]'
              : 'border-[#DDD6FE] bg-white'
          }`}
        >
          <div className="flex items-start gap-3">
            <button
              type="button"
              role="checkbox"
              aria-checked={dataPolicyAccepted}
              onClick={() => setDataPolicyAccepted((prev) => !prev)}
              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                dataPolicyAccepted
                  ? 'border-[#4C1D95] bg-[#4C1D95] text-white'
                  : 'border-[#4C1D95]/50 bg-white'
              }`}
            >
              {dataPolicyAccepted && <Check className="h-3.5 w-3.5" />}
            </button>
            <div className="text-xs text-[#0F172A] leading-relaxed flex-1">
              <p className="font-semibold">
                Autorización obligatoria de Tratamiento de Datos Personales *
              </p>
              <p className="mt-0.5 text-[11px] text-[#334155]">
                He leído y acepto la{' '}
                <button
                  type="button"
                  onClick={() => setPolicyModalOpen(true)}
                  className="font-bold text-[#4C1D95] underline hover:text-[#6D28D9]"
                >
                  Política de Tratamiento de Datos Personales (Ley 1581 de 2012)
                </button>{' '}
                de TRIBUTCALEND para calcular mi calendario DIAN y gestionar mi cuenta.
              </p>
            </div>
            <ShieldCheck
              className={`h-5 w-5 shrink-0 ${
                dataPolicyAccepted ? 'text-[#4C1D95]' : 'text-[#8B5CF6]'
              }`}
            />
          </div>
        </div>

        {/* Consentimiento obligatorio Facturación Electrónica Alegra */}
        <div
          className={`rounded-2xl border p-4 transition-colors ${
            alegraConsentAccepted
              ? 'border-[#6D28D9] bg-[#F5F3FF]'
              : 'border-[#DDD6FE] bg-white'
          }`}
        >
          <div className="flex items-start gap-3">
            <button
              type="button"
              role="checkbox"
              aria-checked={alegraConsentAccepted}
              onClick={() => setAlegraConsentAccepted((prev) => !prev)}
              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                alegraConsentAccepted
                  ? 'border-[#4C1D95] bg-[#4C1D95] text-white'
                  : 'border-[#4C1D95]/50 bg-white'
              }`}
            >
              {alegraConsentAccepted && <Check className="h-3.5 w-3.5" />}
            </button>
            <div
              onClick={() => setAlegraConsentAccepted((prev) => !prev)}
              className="text-xs text-[#0F172A] leading-relaxed flex-1 cursor-pointer"
            >
              <p className="font-semibold">
                Autorización Facturación Electrónica (Alegra) *
              </p>
              <p className="mt-0.5 text-[11px] text-[#334155]">
                Autorizo el tratamiento de mis datos personales para la emisión y envío de Facturación Electrónica a través del sistema contable Alegra.
              </p>
            </div>
            <FileText
              className={`h-5 w-5 shrink-0 ${
                alegraConsentAccepted ? 'text-[#4C1D95]' : 'text-[#8B5CF6]'
              }`}
            />
          </div>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={analyzingRut}
            className="tc-btn-3d w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-bold disabled:opacity-60 whitespace-nowrap"
          >
            <Save className="h-4 w-4" />
            <span>{submitLabel}</span>
          </button>
        </div>
      </form>

      <DataPolicyModal
        open={policyModalOpen}
        onClose={() => setPolicyModalOpen(false)}
        onAccept={() => setDataPolicyAccepted(true)}
      />
    </div>
  );
}
