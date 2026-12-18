import { useEffect, useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { buildWhatsappUrl } from '../utils/taxEngine';
import type { FiscalProfile, TaxDeadlineItem } from '../types';

interface FloatingWhatsappButtonProps {
  whatsappNumber: string;
  userName: string;
  fiscalProfile: FiscalProfile;
  nextDeadline?: TaxDeadlineItem | null;
  isPremium: boolean;
}

export function FloatingWhatsappButton({
  whatsappNumber,
  userName,
  fiscalProfile,
  nextDeadline,
  isPremium,
}: FloatingWhatsappButtonProps) {
  const [visible, setVisible] = useState(true);
  const [hovered, setHovered] = useState(false);

  // Ciclo suave y dinámico de aparición/desaparición para no estorbar la lectura:
  // Visible 14 segundos, oculto 10 segundos (pausado si el usuario pasa el cursor).
  useEffect(() => {
    if (hovered) return;
    const delayMs = visible ? 14000 : 10000;
    const timer = window.setTimeout(() => {
      setVisible((prev) => !prev);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [visible, hovered]);

  const digits = fiscalProfile.lastNitDigits || '00';
  const planLabel = isPremium ? 'Plan Premium' : 'Plan Gratuito';
  const rawDays = nextDeadline
    ? (nextDeadline.daysRemainingRaw ?? nextDeadline.daysRemaining)
    : 0;
  const deadlineSummary = nextDeadline
    ? `${nextDeadline.title} (${nextDeadline.formattedDate}, ${
        rawDays < 0
          ? `vencida hace ${Math.abs(rawDays)} día(s)`
          : rawDays === 0
            ? 'vence hoy'
            : `${rawDays} días restantes`
      })`
    : 'Consulta general de calendario DIAN 2026';

  const message =
    `Hola equipo TRIBUTCALEND, escribo desde la plataforma:\n` +
    `• Contribuyente: ${userName || fiscalProfile.fullName || 'Usuario'}\n` +
    `• Últimos 2 dígitos NIT/CC: ${digits}\n` +
    `• Plan actual: ${planLabel}\n` +
    `• Próximo vencimiento: ${deadlineSummary}\n` +
    `Quisiera orientación de un Contador Público con más de 6 años de experiencia sobre mis obligaciones.`;

  const href =
    buildWhatsappUrl(whatsappNumber || '573004267449', message) ||
    `https://wa.me/573004267449?text=${encodeURIComponent(message)}`;

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="fixed bottom-[126px] lg:bottom-[76px] right-3 sm:right-5 lg:right-[290px] z-30 flex items-center justify-end"
    >
      {visible ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Hablar por WhatsApp con Contador Público de TRIBUTCALEND"
          className="group min-h-[44px] inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#10B981] to-[#059669] px-4 py-2 text-xs font-extrabold text-white shadow-[0_14px_30px_-6px_rgba(16,185,129,0.58)] ring-2 ring-emerald-300/60 hover:scale-[1.04] active:scale-[0.98] transition-all duration-500 animate-tc-step-enter"
        >
          <span className="relative flex h-2.5 w-2.5 shrink-0">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-80" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-white" />
          </span>
          <MessageCircle className="h-4 w-4 shrink-0" />
          <span className="hidden sm:inline whitespace-nowrap">
            WhatsApp Contador
          </span>
        </a>
      ) : (
        <button
          type="button"
          onClick={() => setVisible(true)}
          aria-label="Mostrar botón de WhatsApp Contador"
          title="Mostrar WhatsApp Contador"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-emerald-200 bg-white/90 text-emerald-600 shadow-md backdrop-blur-sm opacity-75 hover:opacity-100 hover:scale-110 transition-all duration-500"
        >
          <MessageCircle className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
