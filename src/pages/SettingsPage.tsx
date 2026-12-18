import { useState } from 'react';
import { sendEmailVerification } from 'firebase/auth';
import { CheckCircle2, LogOut, MailCheck, ShieldAlert, Sparkles } from 'lucide-react';
import {
  activateTrial7dOnCompleteProfile,
  auth,
  enqueueWelcomeNotifications,
  syncFiscalProfileToFirestore,
} from '../config/firebase';
import { evaluateProfileCompleteness } from '../utils/taxEngine';
import { ProfileAutomationForm } from '../components/ProfileAutomationForm';
import { DevicePushStatusCard } from '../components/DevicePushStatusCard';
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

  const isEmailVerified = auth.currentUser?.emailVerified ?? false;
  const completeness = evaluateProfileCompleteness(fiscalProfile);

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
    </div>
  );
}

