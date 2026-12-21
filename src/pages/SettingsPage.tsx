import { PinLockCard } from '../components/PinLockCard';
import { useState } from 'react';
import { sendEmailVerification } from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Loader2,
  LogOut,
  MailCheck,
  ShieldAlert,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  activateTrial7dOnCompleteProfile,
  auth,
  deleteCurrentUserAccountAndData,
  enqueueWelcomeNotifications,
  syncFiscalProfileToFirestore,
} from '../config/firebase';
import { evaluateProfileCompleteness } from '../utils/taxEngine';
import {
  isSoundEnabled,
  playDeadlineHeartbeat,
  playNotificationChime,
  setSoundEnabled,
} from '../utils/soundEngine';
import { ProfileAutomationForm } from '../components/ProfileAutomationForm';
import { DevicePushStatusCard } from '../components/DevicePushStatusCard';
import { DataPolicyModal } from '../components/DataPolicyModal';
import type { FiscalProfile, UserProfile } from '../types';

interface SettingsPageProps {
  userProfile: UserProfile;
  fiscalProfile: FiscalProfile;
  onProfileUpdated: (profile: UserProfile) => void;
  onFiscalProfileUpdated: (fiscal: FiscalProfile) => void;
  onLogout: () => void;
}

export function SettingsPage({
  userProfile,
  fiscalProfile,
  onProfileUpdated,
  onFiscalProfileUpdated,
  onLogout,
}: SettingsPageProps) {
  const [feedback, setFeedback] = useState<string | null>(null);
  const [verificationSent, setVerificationSent] = useState(false);
  const [unsubscribing, setUnsubscribing] = useState(false);
  const [unsubscribeMsg, setUnsubscribeMsg] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState<boolean>(() => isSoundEnabled());
  const [policyOpen, setPolicyOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteStatusMsg, setDeleteStatusMsg] = useState<string | null>(null);

  const isEmailVerified = auth.currentUser?.emailVerified ?? false;
  const completeness = evaluateProfileCompleteness(fiscalProfile);

  const handleToggleSound = (next: boolean) => {
    setSoundEnabled(next);
    setSoundOn(next);
    if (next) {
      playNotificationChime({ force: true });
    }
  };

  const handleDeleteAccountConfirm = async () => {
    if (deleteConfirmText.trim().toUpperCase() !== 'ELIMINAR') return;
    setDeletingAccount(true);
    setDeleteStatusMsg(null);
    try {
      const res = await deleteCurrentUserAccountAndData();
      setDeleteStatusMsg(res.message);
      if (res.ok) {
        setTimeout(() => {
          onLogout();
        }, 1200);
      }
    } finally {
      setDeletingAccount(false);
    }
  };

  const handleOneClickUnsubscribe = async () => {
    setUnsubscribing(true);
    setUnsubscribeMsg(null);
    try {
      const targetEmail = (fiscalProfile.email || userProfile.email || '').trim();
      await fetch('/api/public/unsubscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: targetEmail,
          name: fiscalProfile.fullName || userProfile.displayName,
        }),
      });
      const updatedFiscal: FiscalProfile = {
        ...fiscalProfile,
        newsletterOptIn: false,
        updatedAt: new Date().toISOString(),
      };
      onFiscalProfileUpdated(updatedFiscal);
      const report = evaluateProfileCompleteness(updatedFiscal);
      await syncFiscalProfileToFirestore(
        userProfile.uid,
        updatedFiscal,
        report.percentage
      ).catch(() => {});
      setUnsubscribeMsg(
        `Tu correo (${targetEmail}) fue dado de baja del boletín normativo en 1 clic. Seguirás recibiendo tus alertas críticas de vencimiento DIAN.`
      );
    } finally {
      setUnsubscribing(false);
    }
  };

  const handleSaveProfile = async (nextFiscal: FiscalProfile) => {
    setFeedback(null);
    onFiscalProfileUpdated(nextFiscal);
    const nextReport = evaluateProfileCompleteness(nextFiscal);
    let trialActivated = false;

    try {
      const trialRes = await activateTrial7dOnCompleteProfile({
        userProfile,
        fiscalProfile: nextFiscal,
        profileCompletionPct: nextReport.percentage,
        appUrl: window.location.origin,
      });
      trialActivated = trialRes.activated;
      if (trialRes.updatedProfile) {
        onProfileUpdated(trialRes.updatedProfile);
      } else {
        const updated = await syncFiscalProfileToFirestore(
          userProfile.uid,
          nextFiscal,
          nextReport.percentage
        );
        if (updated) {
          onProfileUpdated(updated);
        }
      }
      if (!trialActivated && (nextFiscal.notifyEmail !== false || nextFiscal.notifyWhatsapp)) {
        void enqueueWelcomeNotifications({
          userProfile: trialRes.updatedProfile || {
            ...userProfile,
            displayName: nextFiscal.fullName,
            whatsapp: nextFiscal.whatsapp,
            notifyEmail: nextFiscal.notifyEmail,
            notifyWhatsapp: nextFiscal.notifyWhatsapp,
          },
          appUrl: window.location.origin,
          whatsappOverride: nextFiscal.whatsapp,
        }).catch(() => {});
      }
    } catch {
      // localStorage fiscal profile already updated
    }

    setFeedback(
      trialActivated
        ? '¡Perfil tributario completo y Prueba Gratuita de 7 Días activada! Todas las herramientas DIAN, tu calendario y DIDU IA quedaron desbloqueados.'
        : 'Perfil tributario y preferencias de notificación guardados al 100%. Tu calendario DIAN quedó sincronizado.'
    );
  };

  const handleResendVerification = async () => {
    if (!auth.currentUser) return;
    await sendEmailVerification(auth.currentUser);
    setVerificationSent(true);
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="tc-glass-card rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-semibold text-[#4C1D95]">
              Automatización y cuenta
            </p>
            <span
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-0.5 font-tabular text-[11px] font-bold border ${
                completeness.isComplete
                  ? 'bg-[#F5F3FF] border-[#DDD6FE] text-[#4C1D95]'
                  : 'bg-[#F8FAFC] border-[#DDD6FE] text-[#2E1065]'
              }`}
            >
              {completeness.isComplete ? (
                <CheckCircle2 className="h-3 w-3 text-[#6D28D9]" />
              ) : (
                <ShieldAlert className="h-3 w-3 text-[#6D28D9]" />
              )}
              Perfil {completeness.percentage}%
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-bold text-[#0F172A] tc-heading-balance">
            Configuración tributaria
          </h1>
          <p className="mt-1 text-sm text-[#334155]">
            Actualiza tu perfil cargando tu RUT con la IA de TRIBUTCALEND o editando tus datos manualmente.
          </p>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="tc-btn-3d-secondary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold whitespace-nowrap"
        >
          <LogOut className="h-4 w-4 text-[#4C1D95]" />
          <span>Cerrar sesión</span>
        </button>
      </div>

      {feedback && (
        <div className="rounded-2xl bg-[#F5F3FF] border border-[#DDD6FE] px-5 py-3.5 text-xs font-bold text-[#2E1065] flex items-center gap-2.5 shadow-xs">
          <Sparkles className="h-4 w-4 text-[#6D28D9] shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Verificador en tiempo real de notificaciones nativas en este dispositivo (celular / tablet / PC) */}
      <DevicePushStatusCard
        uid={userProfile.uid}
        email={userProfile.email}
        fullName={fiscalProfile.fullName || userProfile.displayName}
        isPremiumOrTrial={
          userProfile.plan === 'premium' ||
          userProfile.isPremium ||
          userProfile.subscriptionTier === 'trial_7d' ||
          userProfile.subscriptionTier === 'premium_monthly' ||
          userProfile.subscriptionTier === 'premium_annual'
        }
      />

      {/* Preferencia discreta de Sonido de Latido en Mis Vencimientos y Tono de Alertas */}
      <div className="tc-glass-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F5F3FF] border border-[#DDD6FE] text-[#4C1D95]">
            {soundOn ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5 text-[#64748B]" />}
          </div>
          <div>
            <p className="text-xs font-bold text-[#0F172A]">
              Sonido de Latido en Mis Vencimientos y Alertas
            </p>
            <p className="text-xs text-[#334155] mt-0.5 leading-relaxed">
              Reproduce un latido suave al abrir <strong>Mis Vencimientos</strong> (y más intenso cuando faltan <strong>≤ 2 días</strong>) más un tono cristalino al recibir notificaciones.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {soundOn && (
            <button
              type="button"
              onClick={() => playDeadlineHeartbeat(15, { force: true })}
              className="tc-btn-3d-secondary rounded-xl px-3 py-2 text-[11px] font-bold whitespace-nowrap"
            >
              Probar latido
            </button>
          )}
          <button
            type="button"
            role="switch"
            aria-checked={soundOn}
            onClick={() => handleToggleSound(!soundOn)}
            className={`rounded-full px-4 py-2 text-xs font-extrabold transition-colors whitespace-nowrap ${
              soundOn
                ? 'bg-[#4C1D95] text-white'
                : 'border border-[#CBD5E1] bg-white text-[#475569]'
            }`}
          >
            {soundOn ? 'Sonido Activo' : 'Silenciado'}
          </button>
        </div>
      </div>

      <div className="tc-glass-card rounded-3xl p-6">
        <ProfileAutomationForm
          initialProfile={fiscalProfile}
          userEmail={userProfile.email}
          submitLabel="Guardar perfil y sincronizar calendario"
          onSave={handleSaveProfile}
        />
      </div>

      {!isEmailVerified && (
        <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF]/70 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <MailCheck className="h-5 w-5 text-[#4C1D96] shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-bold text-[#0F172A]">
                Verifica tu correo electrónico
              </p>
              <p className="text-xs text-[#334155] mt-0.5">
                {verificationSent
                  ? 'Te enviamos un enlace de verificación a tu bandeja de entrada.'
                  : 'Confirma tu dirección de correo para mantener segura tu cuenta.'}
              </p>
            </div>
          </div>
          {!verificationSent && (
            <button
              type="button"
              onClick={handleResendVerification}
              className="tc-btn-3d-secondary rounded-xl px-4 py-2 text-xs font-bold whitespace-nowrap"
            >
              Enviar verificación
            </button>
          )}
        </div>
      )}

      {/* Preferencia de cancelación de boletín en 1 clic */}
      <div className="tc-glass-card rounded-2xl p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-[#0F172A]">
              Suscripción al Boletín Normativo TRIBUTCALEND
            </p>
            <p className="text-xs text-[#334155] mt-0.5">
              Estado actual:{' '}
              <strong>
                {fiscalProfile.newsletterOptIn === false
                  ? 'Cancelado (no recibes boletines)'
                  : `Activo · Frecuencia ${fiscalProfile.newsletterFrequency || 'quincenal'}`}
              </strong>
            </p>
          </div>
          {fiscalProfile.newsletterOptIn !== false && (
            <button
              type="button"
              disabled={unsubscribing}
              onClick={() => void handleOneClickUnsubscribe()}
              className="tc-btn-3d-secondary rounded-xl px-4 py-2 text-xs font-bold whitespace-nowrap"
            >
              {unsubscribing
                ? 'Procesando baja...'
                : 'Darse de baja del boletín (1 clic)'}
            </button>
          )}
        </div>
        {unsubscribeMsg && (
          <p className="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-3.5 py-2.5 text-xs font-semibold text-[#2E1065]">
            {unsubscribeMsg}
          </p>
        )}
      </div>

      {/* Cumplimiento Google Play: Política de Privacidad (Ley 1581/2012) + Eliminación de Cuenta y Datos */}
      <div className="tc-glass-card rounded-2xl border border-[#DDD6FE] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-extrabold text-[#2E1065]">
              Privacidad, Habeas Data (Ley 1581 de 2012) y Control de Cuenta
            </p>
            <p className="text-xs text-[#334155] mt-0.5">
              Consulta cómo protegemos tus datos en Colombia o solicita la eliminación permanente de tu cuenta y registros asociados.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPolicyOpen(true)}
            className="tc-btn-3d-secondary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0"
          >
            <FileText className="h-3.5 w-3.5 text-[#4C1D95]" />
            <span>Ver Política de Privacidad</span>
          </button>
        </div>

        <div className="pt-3 border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-rose-900">
              Eliminar cuenta y datos del usuario
            </p>
            <p className="text-[11px] text-[#64748B] mt-0.5">
              Elimina permanentemente tu perfil tributario, tokens de notificación, alertas y cuenta de acceso. Esta acción es irreversible.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setDeleteConfirmText('');
              setDeleteStatusMsg(null);
              setDeleteModalOpen(true);
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-full border border-rose-300 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-800 hover:bg-rose-100 transition-colors whitespace-nowrap shrink-0"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Eliminar mi cuenta</span>
          </button>
        </div>
      </div>

      <DataPolicyModal open={policyOpen} onClose={() => setPolicyOpen(false)} />

      {deleteModalOpen && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-[#0F172A]/65 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tc-delete-account-title"
        >
          <div className="w-full max-w-md rounded-3xl border border-rose-200 bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h2 id="tc-delete-account-title" className="text-base font-extrabold text-[#0F172A]">
                  Eliminar cuenta y todos tus datos
                </h2>
                <p className="mt-1 text-xs text-[#334155] leading-relaxed">
                  Se borrarán permanentemente tu perfil fiscal, carpetas anuales, notificaciones, tokens Push y tu acceso a TRIBUTCALEND. Si tienes una suscripción activa en Google Play, recuerda cancelarla también desde Google Play Store.
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="tc-delete-confirm" className="block text-xs font-bold text-[#0F172A]">
                Escribe <strong>ELIMINAR</strong> para confirmar:
              </label>
              <input
                id="tc-delete-confirm"
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="ELIMINAR"
                className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm font-bold text-[#0F172A] focus:border-rose-500 focus:outline-none"
              />
            </div>

            {deleteStatusMsg && (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-900">
                {deleteStatusMsg}
              </p>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deletingAccount}
                onClick={() => setDeleteModalOpen(false)}
                className="rounded-full border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#334155] hover:bg-[#F8FAFC]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deletingAccount || deleteConfirmText.trim().toUpperCase() !== 'ELIMINAR'}
                onClick={() => void handleDeleteAccountConfirm()}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-rose-700 px-5 py-2 text-xs font-extrabold text-white hover:bg-rose-800 disabled:opacity-50"
              >
                {deletingAccount ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
                <span>Confirmar eliminación permanente</span>
              </button>
            </div>
          </div>
        </div>
      )}
      <PinLockCard />
    </div>
  );
}


