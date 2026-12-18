import { AlertTriangle, Crown, LogOut, Sparkles } from 'lucide-react';
import { ProfileAutomationForm } from './ProfileAutomationForm';
import type { FiscalProfile } from '../types';

interface FiscalOnboardingModalProps {
  initialFullName: string;
  userEmail: string;
  initialNitDigits?: string;
  existingProfile?: Partial<FiscalProfile>;
  completionPercentage?: number;
  onComplete: (profile: FiscalProfile) => void;
  onLogout?: () => void;
}

export function FiscalOnboardingModal({
  initialFullName,
  userEmail,
  initialNitDigits = '',
  existingProfile,
  completionPercentage = 0,
  onComplete,
  onLogout,
}: FiscalOnboardingModalProps) {
  const isIncompleteUpdate = completionPercentage > 0 && completionPercentage < 100;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#0F172A]/45 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-title"
        className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-3xl border border-[#DDD6FE] bg-white p-5 sm:p-8 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 pb-5 mb-5 border-b border-[#E2E8F0]">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl tc-iridescent-surface text-white shadow-sm">
              {isIncompleteUpdate ? (
                <AlertTriangle className="h-5 w-5 text-[#DDD6FE]" />
              ) : (
                <Sparkles className="h-5 w-5" />
              )}
            </div>
            <div>
              <p className="text-xs font-bold text-[#4C1D95]">
                TRIBUTCALEND · Registro Fiscal Obligatorio (100%){' '}
                {isIncompleteUpdate && `· Avance actual ${completionPercentage}%`}
              </p>
              <h2
                id="onboarding-title"
                className="text-lg sm:text-xl font-bold text-[#0F172A] tc-heading-balance"
              >
                {isIncompleteUpdate
                  ? 'Completa tu ficha tributaria al 100% para continuar'
                  : 'Completa tu perfil de Persona Natural y desbloquea 7 días Premium'}
              </h2>
              <p className="mt-1 text-xs text-[#334155] leading-relaxed">
                {isIncompleteUpdate
                  ? 'Necesitamos nombres y apellidos, documento/NIT sin dígito de verificación, ciudad, dirección de residencia, WhatsApp (+57) y autorización para facturación electrónica Alegra.'
                  : 'Adjunta tu RUT en PDF o imagen para autocompletar automáticamente tus casillas o diligencia manualmente. Al registrar Correo + WhatsApp (+57) + Documento activas automáticamente 7 días gratis de acceso total (1 sola vez).'}
              </p>
              <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-1 text-[11px] font-bold text-[#2E1065]">
                <Crown className="h-3.5 w-3.5 text-[#6D28D9]" />
                <span>Recompensa automática: Prueba Gratuita de 7 Días al completar tus datos</span>
              </div>
            </div>
          </div>

          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="tc-btn-3d-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Cerrar sesión</span>
            </button>
          )}
        </div>

        <ProfileAutomationForm
          initialProfile={{
            fullName: initialFullName,
            lastNitDigits: initialNitDigits,
            email: userEmail,
            ...existingProfile,
          }}
          userEmail={userEmail}
          submitLabel="Guardar perfil al 100% y activar acceso"
          onSave={onComplete}
        />
      </div>
    </div>
  );
}

