import { Capacitor } from '@capacitor/core';
import { useEffect, useState, type FormEvent } from 'react';
import { signInWithPopup, signOut } from 'firebase/auth';
import {
  AlertCircle,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  ADMIN_EMAIL,
  auth,
  ensureUserProfile,
  googleProvider,
} from '../config/firebase';

interface AdminAuthStatusResponse {
  adminEmail: string;
  configuredViaEnv: boolean;
  claimed: boolean;
}

interface AdminAccessModalProps {
  open: boolean;
  onClose: () => void;
  onAdminTokenSuccess: (token: string, email: string) => void;
  onGoogleAdminSuccess?: () => void;
}

export function AdminAccessModal({
  open,
  onClose,
  onAdminTokenSuccess,
  onGoogleAdminSuccess,
}: AdminAccessModalProps) {
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusData, setStatusData] = useState<AdminAuthStatusResponse>({
    adminEmail: ADMIN_EMAIL,
    configuredViaEnv: false,
    claimed: false,
  });

  const [email, setEmail] = useState(ADMIN_EMAIL);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setPassword('');
    setConfirmPassword('');
    setStatusLoading(true);
    void fetch('/api/admin-auth/status')
      .then(async (res) => {
        if (!res.ok) throw new Error('No se pudo verificar el estado del acceso.');
        return (await res.json()) as AdminAuthStatusResponse;
      })
      .then((data) => {
        setStatusData(data);
        if (data.adminEmail) {
          setEmail(data.adminEmail);
        }
      })
      .catch(() => {
        setErrorMsg(
          'No fue posible consultar el servidor de administración. Intenta con Google o verifica el servidor.'
        );
      })
      .finally(() => setStatusLoading(false));
  }, [open]);

  if (!open) return null;

  const isFirstRunSetup = !statusData.configuredViaEnv && !statusData.claimed;

  const handleSubmitCredentials = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting || googleBusy) return;
    setErrorMsg(null);

    const cleanEmail = email.trim().toLowerCase();
    const cleanPass = password.trim();

    if (cleanEmail !== statusData.adminEmail.toLowerCase()) {
      setErrorMsg(
        `Solo el correo autorizado (${statusData.adminEmail}) tiene acceso administrativo.`
      );
      return;
    }

    if (cleanPass.length < 8) {
      setErrorMsg('La clave maestra debe tener al menos 8 caracteres.');
      return;
    }

    if (isFirstRunSetup && cleanPass !== confirmPassword.trim()) {
      setErrorMsg('Las claves ingresadas no coinciden.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = isFirstRunSetup
        ? '/api/admin-auth/claim'
        : '/api/admin-auth/login';
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, password: cleanPass }),
      });

      const data = (await resp.json().catch(() => ({}))) as {
        token?: string;
        email?: string;
        error?: string;
      };

      if (!resp.ok || !data.token) {
        setErrorMsg(
          data.error || 'No se pudo validar las credenciales de administrador.'
        );
        return;
      }

      onAdminTokenSuccess(data.token, data.email || cleanEmail);
      onClose();
    } catch {
      setErrorMsg('Error de red al autenticar administrador.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleAdminSignIn = async () => {
    if (submitting || googleBusy) return;
    setErrorMsg(null);
    setGoogleBusy(true);
    try {
      if (Capacitor.isNativePlatform()) { throw new Error('En la app Android ingresa como administrador con correo y contraseña.'); }
      const cred = await signInWithPopup(auth, googleProvider);
      const signedEmail = (cred.user.email || '').toLowerCase();
      if (signedEmail !== ADMIN_EMAIL.toLowerCase() || !cred.user.emailVerified) {
        await signOut(auth);
        setErrorMsg(
          `La cuenta ${signedEmail || 'seleccionada'} no corresponde al administrador autorizado (${ADMIN_EMAIL}).`
        );
        return;
      }
      await ensureUserProfile(cred.user);
      onGoogleAdminSuccess?.();
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo iniciar sesión con la cuenta Google de administrador.'
      );
    } finally {
      setGoogleBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#17133F]/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#17133F]/12 bg-white shadow-2xl overflow-hidden">
        <div className="bg-gradient-to-r from-[#17133F] via-[#321080] to-[#5b21b6] px-6 py-5 text-white flex items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#6EE7B7]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#10B981]" />
              <span>Acceso Privado · TRIBUTCALEND</span>
            </div>
            <h2 id="admin-modal-title" className="mt-1 text-lg font-bold">
              {isFirstRunSetup
                ? 'Activar credenciales de Administrador'
                : 'Portal de Administrador'}
            </h2>
            <p className="mt-0.5 text-xs text-white/80">
              Control total de clientes, CRM, tareas, calendarios DIAN y acceso de la plataforma.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="rounded-lg p-1.5 text-white/75 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {statusLoading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-[#5E5A80]">
              <Loader2 className="h-4 w-4 animate-spin text-[#6425D9]" />
              <span>Verificando estado de seguridad del servidor...</span>
            </div>
          ) : (
            <>
              <div className="rounded-xl border border-[#6425D9]/20 bg-[#FAF9FE] px-3.5 py-2.5 text-[11px] text-[#5E5A80]">
                {isFirstRunSetup ? (
                  <>
                    <strong className="text-[#17133F]">
                      Primera activación segura:
                    </strong>{' '}
                    Define tu clave maestra de administrador (mínimo 8 caracteres) para la cuenta autorizada{' '}
                    <strong className="text-[#321080]">{statusData.adminEmail}</strong>.
                  </>
                ) : (
                  <>
                    Cuenta autorizada:{' '}
                    <strong className="text-[#321080]">{statusData.adminEmail}</strong>.
                    {statusData.configuredViaEnv
                      ? ' Clave validada mediante variable segura del servidor.'
                      : ' Ingresa la clave maestra asignada para esta sesión.'}
                  </>
                )}
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <form onSubmit={handleSubmitCredentials} className="space-y-3.5">
                <div>
                  <label
                    htmlFor="admin-email-input"
                    className="block text-xs font-semibold text-[#17133F] mb-1"
                  >
                    Correo de administrador
                  </label>
                  <div className="relative">
                    <Mail className="h-4 w-4 text-[#5E5A80] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="admin-email-input"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-xl border border-[#17133F]/15 bg-white pl-9 pr-3 py-2.5 text-xs text-[#17133F] focus:border-[#6425D9] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="admin-pass-input"
                    className="block text-xs font-semibold text-[#17133F] mb-1"
                  >
                    {isFirstRunSetup
                      ? 'Nueva clave maestra (mín. 8 caracteres)'
                      : 'Clave maestra de administrador'}
                  </label>
                  <div className="relative">
                    <Lock className="h-4 w-4 text-[#5E5A80] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="admin-pass-input"
                      type={showPass ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="w-full rounded-xl border border-[#17133F]/15 bg-white pl-9 pr-9 py-2.5 text-xs text-[#17133F] focus:border-[#6425D9] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((p) => !p)}
                      aria-label={showPass ? 'Ocultar clave' : 'Ver clave'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5E5A80] hover:text-[#17133F]"
                    >
                      {showPass ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                {isFirstRunSetup && (
                  <div>
                    <label
                      htmlFor="admin-pass-confirm-input"
                      className="block text-xs font-semibold text-[#17133F] mb-1"
                    >
                      Confirmar clave maestra
                    </label>
                    <div className="relative">
                      <KeyRound className="h-4 w-4 text-[#5E5A80] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="admin-pass-confirm-input"
                        type={showPass ? 'text' : 'password'}
                        required
                        minLength={8}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Repite la clave maestra"
                        className="w-full rounded-xl border border-[#17133F]/15 bg-white pl-9 pr-3 py-2.5 text-xs text-[#17133F] focus:border-[#6425D9] focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || googleBusy}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#5b21b6] to-[#321080] px-4 py-2.5 text-xs font-bold text-white hover:opacity-95 disabled:opacity-60 whitespace-nowrap"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="h-4 w-4 text-[#10B981]" />
                  )}
                  <span>
                    {submitting
                      ? 'Validando acceso...'
                      : isFirstRunSetup
                        ? 'Activar clave e ingresar al Panel Admin'
                        : 'Ingresar al Panel Administrador'}
                  </span>
                </button>
              </form>

              <div className="flex items-center gap-3">
                <div className="h-px flex-1 bg-[#17133F]/10" />
                <span className="text-[11px] text-[#5E5A80]">
                  o validación directa Firebase
                </span>
                <div className="h-px flex-1 bg-[#17133F]/10" />
              </div>

              <button
                type="button"
                disabled={submitting || googleBusy}
                onClick={handleGoogleAdminSignIn}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#10B981]/35 bg-[#ECFDF5] px-4 py-2.5 text-xs font-bold text-[#065F46] hover:bg-[#10B981] hover:text-white transition-colors disabled:opacity-60 whitespace-nowrap"
              >
                {googleBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
                <span>
                  {googleBusy
                    ? 'Verificando con Google...'
                    : `Entrar con Google (${ADMIN_EMAIL})`}
                </span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
