import { Capacitor } from '@capacitor/core';

/**
 * Enlaces oficiales de descarga en tiendas.
 * Déjalos vacíos ('') mientras la app esté en revisión para ocultar el botón.
 * Ejemplo Play Store: 'https://play.google.com/store/apps/details?id=com.tributcalend.app'
 */
export const PLAY_STORE_URL = '';
export const APP_STORE_URL = '';

interface PwaInstallButtonProps {
  compact?: boolean;
  className?: string;
}

export function PwaInstallButton({ compact = false, className = '' }: PwaInstallButtonProps) {
  // Nunca mostrar botón de descarga dentro de la app instalada (Android / iOS)
  if (Capacitor.isNativePlatform()) return null;

  // Ocultar en la web hasta configurar el enlace oficial de Google Play (o App Store)
  const storeUrl = PLAY_STORE_URL.trim() || APP_STORE_URL.trim();
  if (!storeUrl) return null;

  const isPlayStore = Boolean(PLAY_STORE_URL.trim());
  const label = isPlayStore ? 'Disponible en Google Play' : 'Disponible en App Store';

  return (
    <a
      href={storeUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      className={[
        'inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/80',
        'bg-gradient-to-r from-[#2E1065] via-[#4C1D95] to-[#6D28D9]',
        'text-white font-semibold tracking-tight shadow-md transition-transform hover:scale-[1.02]',
        compact ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-sm',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <span
        className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-gradient-to-br from-[#FBF5B7] via-[#D4AF37] to-[#9A701E] text-[#2E1065]"
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor">
          {isPlayStore ? (
            <path d="M3 2.5v19l11.5-9.5L3 2.5zm13 8.2L5.5 3.1 17.7 10l-1.7.7zm0 2.6l1.7.7L5.5 20.9 16 13.3zm2.9-1.9l2.6 1.5c.6.3.6 1 0 1.3l-2.6 1.5-2.1-2.2 2.1-2.1z" />
          ) : (
            <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
          )}
        </svg>
      </span>
      <span>{label}</span>
    </a>
  );
}
