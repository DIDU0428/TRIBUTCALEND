import { Capacitor } from '@capacitor/core';
import { useEffect, useState } from 'react';
import { CheckCircle2, Laptop, Share, Smartphone, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

let cachedDeferredPrompt: BeforeInstallPromptEvent | null = null;
const promptListeners = new Set<(ev: BeforeInstallPromptEvent | null) => void>();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    cachedDeferredPrompt = e as BeforeInstallPromptEvent;
    promptListeners.forEach((cb) => cb(cachedDeferredPrompt));
  });
  window.addEventListener('appinstalled', () => {
    cachedDeferredPrompt = null;
    promptListeners.forEach((cb) => cb(null));
  });
}

function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPad|iPhone|iPod/i.test(navigator.userAgent || '');
}

function Modern3DDownloadIcon() {
  return (
    <span
      className="relative inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#FBF5B7] via-[#D4AF37] to-[#9A701E] shadow-[0_4px_10px_rgba(46,16,101,0.45),inset_0_1.5px_2px_rgba(255,255,255,0.9)] border border-white/50"
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4 drop-shadow-[0_1px_1px_rgba(46,16,101,0.45)]" fill="none">
        <path
          d="M12 4v10m0 0l-4-4m4 4l4-4"
          stroke="#2E1065"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M5 17.5h14"
          stroke="#2E1065"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

interface PwaInstallButtonProps {
  compact?: boolean;
  className?: string;
}

export function PwaInstallButton({ compact = false, className = '' }: PwaInstallButtonProps) {
  if (Capacitor.isNativePlatform()) return null;
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    cachedDeferredPrompt
  );
  const [installed, setInstalled] = useState<boolean>(() => isStandaloneMode());
  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    const onPrompt = (ev: BeforeInstallPromptEvent | null) => {
      setDeferredPrompt(ev);
      if (isStandaloneMode()) setInstalled(true);
    };
    promptListeners.add(onPrompt);
    return () => {
      promptListeners.delete(onPrompt);
    };
  }, []);

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          setInstalled(true);
          cachedDeferredPrompt = null;
          setDeferredPrompt(null);
        }
        return;
      } catch {
        // fallback to guide modal
      }
    }
    setGuideOpen(true);
  };

  if (installed) {
    return null;
  }

  const ios = isIosDevice();

  return (
    <>
      <button
        type="button"
        onClick={() => void handleInstallClick()}
        className={`tc-btn-3d inline-flex items-center justify-center gap-2.5 ${
          compact ? 'px-3.5 py-2 text-xs' : 'px-5 py-2.5 text-xs sm:text-sm'
        } font-extrabold text-white whitespace-nowrap shrink-0 ${className}`}
        aria-label="Descargar App TRIBUTCALEND"
      >
        <Modern3DDownloadIcon />
        <span className="whitespace-nowrap">Descargar App TRIBUTCALEND</span>
      </button>

      {guideOpen && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-[#0F172A]/65 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tc-pwa-install-title"
        >
          <div className="w-full max-w-md rounded-3xl border border-[#DDD6FE] bg-white shadow-[0_30px_70px_-20px_rgba(46,16,101,0.55)] overflow-hidden animate-tc-step-enter">
            <div className="bg-gradient-to-br from-[#2E1065] via-[#4C1D95] to-[#6D28D9] px-5 py-4 text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Modern3DDownloadIcon />
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-widest text-[#FBF5B7]">
                    App Multiplataforma · Android · iOS · PC
                  </p>
                  <h3 id="tc-pwa-install-title" className="text-base font-extrabold text-white">
                    Descargar App TRIBUTCALEND
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label="Cerrar instrucciones de instalación"
                className="rounded-full bg-white/15 p-1.5 text-white hover:bg-white/25 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs text-[#334155]">
              {ios ? (
                <div className="rounded-2xl border border-[#DDD6FE] bg-[#FAF5FF] p-4 space-y-2.5">
                  <div className="flex items-center gap-2 font-extrabold text-[#2E1065]">
                    <Smartphone className="h-4 w-4 text-[#6D28D9]" />
                    <span>Instalar en iPhone / iPad (Safari):</span>
                  </div>
                  <ol className="space-y-1.5 pl-4 list-decimal leading-relaxed">
                    <li>
                      Toca el botón{' '}
                      <strong className="inline-flex items-center gap-1 text-[#2E1065]">
                        Compartir <Share className="h-3.5 w-3.5 inline" />
                      </strong>{' '}
                      en la barra inferior de Safari.
                    </li>
                    <li>
                      Desliza y selecciona <strong>“Añadir a pantalla de inicio”</strong>.
                    </li>
                    <li>
                      Toca <strong>“Añadir”</strong> arriba a la derecha. ¡Listo! Tendrás el ícono oficial de <strong>TRIBUTCALEND</strong> y alertas Push activas.
                    </li>
                  </ol>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="rounded-2xl border border-[#DDD6FE] bg-[#FAF5FF] p-4 space-y-2">
                    <div className="flex items-center gap-2 font-extrabold text-[#2E1065]">
                      <Smartphone className="h-4 w-4 text-[#6D28D9]" />
                      <span>En Android (Chrome / Edge):</span>
                    </div>
                    <ol className="space-y-1 pl-4 list-decimal leading-relaxed">
                      <li>Toca el menú <strong>⋮</strong> en la esquina superior derecha del navegador.</li>
                      <li>Selecciona <strong>“Instalar aplicación”</strong> o <strong>“Añadir a pantalla principal”</strong>.</li>
                    </ol>
                  </div>
                  <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2">
                    <div className="flex items-center gap-2 font-extrabold text-[#0F172A]">
                      <Laptop className="h-4 w-4 text-[#4C1D95]" />
                      <span>En Windows, macOS o Linux:</span>
                    </div>
                    <p className="leading-relaxed">
                      Haz clic en el ícono de <strong>Instalar App</strong> ubicado al final de la barra de direcciones (junto a la estrella de favoritos) y confirma <strong>Instalar</strong>.
                    </p>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-[11px] font-semibold text-emerald-900">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>Acceso instantáneo sin barra del navegador, soporte offline y alertas nativas DIAN.</span>
              </div>

              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="tc-btn-3d w-full py-2.5 text-xs font-extrabold text-white"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
