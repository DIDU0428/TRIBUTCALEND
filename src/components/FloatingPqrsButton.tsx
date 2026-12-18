import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  MessageSquarePlus,
  Send,
  X,
} from 'lucide-react';
import { submitPqrsTicketToFirestore } from '../config/firebase';
import type { FiscalProfile, PqrsRequestRecord, UserProfile } from '../types';

type PqrsTypeOption = NonNullable<PqrsRequestRecord['pqrsType']>;

interface FloatingPqrsButtonProps {
  userProfile?: UserProfile | null;
  fiscalProfile?: FiscalProfile | null;
  className?: string;
}

const DIAL_CODES = [
  { code: '+57', label: 'CO +57' },
  { code: '+1', label: 'US/CA +1' },
  { code: '+34', label: 'ES +34' },
  { code: '+52', label: 'MX +52' },
  { code: '+44', label: 'UK +44' },
  { code: '+56', label: 'CL +56' },
  { code: '+54', label: 'AR +54' },
  { code: '+61', label: 'AU +61' },
];

const PQRS_TYPES: { value: PqrsTypeOption; label: string }[] = [
  { value: 'peticion', label: 'Petición' },
  { value: 'queja', label: 'Queja' },
  { value: 'reclamo', label: 'Reclamo' },
  { value: 'sugerencia', label: 'Sugerencia' },
  { value: 'soporte', label: 'Soporte técnico / facturación' },
];

function stripNonLetters(raw: string): string {
  return raw.replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s]/g, '');
}

function splitDialAndPhone(rawPhone?: string): { dial: string; local: string } {
  const digits = (rawPhone || '').replace(/[^0-9]/g, '');
  if (!digits) return { dial: '+57', local: '' };
  if (digits.startsWith('57') && digits.length >= 12) {
    return { dial: '+57', local: digits.slice(2) };
  }
  return { dial: '+57', local: digits };
}

export function FloatingPqrsButton({
  userProfile,
  fiscalProfile,
  className,
}: FloatingPqrsButtonProps) {
  const [open, setOpen] = useState(false);

  const initialPhone = splitDialAndPhone(
    fiscalProfile?.whatsapp || userProfile?.whatsapp || userProfile?.phone
  );

  const [type, setType] = useState<PqrsTypeOption>('peticion');
  const [fullName, setFullName] = useState(
    stripNonLetters(fiscalProfile?.fullName || userProfile?.displayName || '')
  );
  const [documentNumber, setDocumentNumber] = useState(
    (fiscalProfile?.documentNumber || userProfile?.documentNumber || '').replace(
      /[^0-9]/g,
      ''
    )
  );
  const [email, setEmail] = useState(
    fiscalProfile?.email || userProfile?.email || ''
  );
  const [dialCode, setDialCode] = useState(initialPhone.dial);
  const [whatsappLocal, setWhatsappLocal] = useState(initialPhone.local);
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [preferredChannel, setPreferredChannel] = useState<
    'email' | 'whatsapp' | 'plataforma'
  >('whatsapp');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdRadicado, setCreatedRadicado] = useState<string | null>(null);

  const handleOpen = () => {
    setErrorMsg(null);
    setCreatedRadicado(null);
    if (!fullName) {
      setFullName(
        stripNonLetters(fiscalProfile?.fullName || userProfile?.displayName || '')
      );
    }
    if (!email) {
      setEmail(fiscalProfile?.email || userProfile?.email || '');
    }
    if (!documentNumber) {
      setDocumentNumber(
        (fiscalProfile?.documentNumber || userProfile?.documentNumber || '').replace(
          /[^0-9]/g,
          ''
        )
      );
    }
    setOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanDoc = documentNumber.replace(/[^0-9]/g, '');
    const cleanWaDigits = whatsappLocal.replace(/[^0-9]/g, '');
    const cleanSubject = subject.trim();
    const cleanDesc = description.trim();

    if (cleanName.length < 3) {
      setErrorMsg('Ingresa tu nombre completo (solo letras).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Ingresa un correo electrónico válido para enviarte el radicado.');
      return;
    }
    if (cleanDoc && (cleanDoc.length < 5 || cleanDoc.length > 15)) {
      setErrorMsg('El número de documento debe contener entre 5 y 15 dígitos.');
      return;
    }
    if (cleanWaDigits.length < 7) {
      setErrorMsg('Ingresa un número de WhatsApp válido (mínimo 7 dígitos).');
      return;
    }
    if (cleanSubject.length < 4 || cleanDesc.length < 12) {
      setErrorMsg(
        'Por favor completa el asunto y describe con detalle tu solicitud (mínimo 12 caracteres).'
      );
      return;
    }

    setSubmitting(true);
    try {
      const fullWa = `${dialCode.replace('+', '')}${cleanWaDigits}`;
      const saved = await submitPqrsTicketToFirestore({
        uid: userProfile?.uid,
        pqrsType: type,
        fullName: cleanName,
        documentNumber: cleanDoc,
        email: cleanEmail,
        whatsapp: fullWa,
        channel: preferredChannel,
        subject: cleanSubject,
        message: cleanDesc,
      });
      setCreatedRadicado(saved.radicado);
      setSubject('');
      setDescription('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No pudimos radicar tu solicitud en este momento. Intenta de nuevo.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        aria-label="Radicar PQRSD — Peticiones, Quejas, Reclamos, Sugerencias y Soporte"
        className={
          className ||
          'fixed bottom-[76px] lg:bottom-5 left-3 sm:left-5 z-30 min-h-[42px] inline-flex items-center gap-2 rounded-full border border-[#DDD6FE] bg-white/95 backdrop-blur-md px-4 py-2 text-xs font-extrabold text-[#4C1D95] shadow-[0_12px_28px_-8px_rgba(76,29,149,0.32)] hover:border-[#6D28D9] hover:bg-[#F5F3FF] hover:scale-[1.03] active:scale-[0.98] transition-all'
        }
      >
        <MessageSquarePlus className="h-4 w-4 text-[#6D28D9] shrink-0" />
        <span className="whitespace-nowrap">PQRSD</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#0F172A]/55 backdrop-blur-xs">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="floating-pqrs-title"
            className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-3xl border border-[#DDD6FE] bg-white p-5 sm:p-7 shadow-2xl space-y-5"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] pb-4">
              <div className="flex items-center gap-3">
                <div className="tc-icon-3d flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white">
                  <ClipboardCheck className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#6D28D9]">
                    Canal Oficial de Atención · TRIBUTCALEND
                  </p>
                  <h2
                    id="floating-pqrs-title"
                    className="text-lg font-extrabold text-[#0F172A]"
                  >
                    Radicador de PQRSD (Peticiones, Quejas, Reclamos y Sugerencias)
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Cerrar radicador PQRSD"
                className="tc-btn-3d-secondary rounded-full p-2"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {createdRadicado ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/75 p-6 text-center space-y-3">
                <CheckCircle2 className="mx-auto h-11 w-11 text-emerald-600" />
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                  Solicitud radicada con éxito
                </p>
                <p className="font-tabular text-2xl font-extrabold text-[#0F172A]">
                  {createdRadicado}
                </p>
                <p className="text-xs text-[#334155] max-w-md mx-auto leading-relaxed">
                  Nuestro equipo de soporte y contaduría en TRIBUTCALEND ha recibido tu PQRSD. Te responderemos por tu canal preferido dentro de los tiempos legales de atención.
                </p>
                <div className="pt-2 flex justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setCreatedRadicado(null)}
                    className="tc-btn-3d-secondary px-4 py-2 text-xs font-bold"
                  >
                    Radicar otra solicitud
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="tc-btn-3d px-5 py-2 text-xs font-bold"
                  >
                    Entendido
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-[#0F172A] mb-1">
                      Tipo de solicitud *
                    </label>
                    <select
                      value={type}
                      onChange={(e) => setType(e.target.value as PqrsTypeOption)}
                      className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#4C1D95] focus:outline-none"
                    >
                      {PQRS_TYPES.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#0F172A] mb-1">
                      Canal preferido de respuesta *
                    </label>
                    <select
                      value={preferredChannel}
                      onChange={(e) =>
                        setPreferredChannel(
                          e.target.value as 'email' | 'whatsapp' | 'plataforma'
                        )
                      }
                      className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#4C1D95] focus:outline-none"
                    >
                      <option value="whatsapp">WhatsApp y Correo</option>
                      <option value="email">Solo correo electrónico</option>
                      <option value="plataforma">Directo en plataforma</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#0F172A] mb-1">
                      Nombre completo (solo letras) *
                    </label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(stripNonLetters(e.target.value))}
                      placeholder="Ej. Laura Camila Gómez"
                      required
                      className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#4C1D95] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#0F172A] mb-1">
                      Documento de identidad (opcional)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={documentNumber}
                      onChange={(e) =>
                        setDocumentNumber(e.target.value.replace(/[^0-9]/g, '').slice(0, 15))
                      }
                      placeholder="Solo números"
                      className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 font-tabular text-sm text-[#0F172A] focus:border-[#4C1D95] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#0F172A] mb-1">
                      Correo electrónico *
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="correo@ejemplo.com"
                      required
                      className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#4C1D95] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#0F172A] mb-1">
                      WhatsApp (Colombia o Exterior) *
                    </label>
                    <div className="flex gap-2">
                      <select
                        value={dialCode}
                        onChange={(e) => setDialCode(e.target.value)}
                        aria-label="Indicativo de país"
                        className="w-28 shrink-0 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-2 py-2.5 font-tabular text-xs font-bold text-[#0F172A] focus:border-[#4C1D95] focus:outline-none"
                      >
                        {DIAL_CODES.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="tel"
                        inputMode="numeric"
                        value={whatsappLocal}
                        onChange={(e) =>
                          setWhatsappLocal(e.target.value.replace(/[^0-9]/g, '').slice(0, 14))
                        }
                        placeholder="3004267449"
                        required
                        className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2.5 font-tabular text-sm text-[#0F172A] focus:border-[#4C1D95] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0F172A] mb-1">
                    Asunto *
                  </label>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Ej. Consulta sobre mi suscripción o soporte de alertas"
                    required
                    className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#4C1D95] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0F172A] mb-1">
                    Descripción detallada *
                  </label>
                  <textarea
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Cuéntanos claramente los detalles de tu petición, queja, reclamo o sugerencia..."
                    required
                    className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#4C1D95] focus:outline-none"
                  />
                </div>

                {errorMsg && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                    {errorMsg}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="tc-btn-3d-secondary px-4 py-2.5 text-xs font-bold"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="tc-btn-3d inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold disabled:opacity-60"
                  >
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    <span>{submitting ? 'Radicando...' : 'Radicar PQRSD'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
