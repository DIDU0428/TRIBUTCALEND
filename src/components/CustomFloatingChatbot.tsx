import { useState } from 'react';
import { MessageSquare, X } from 'lucide-react';

interface CustomFloatingChatbotProps {
  enabled?: boolean;
  htmlCode?: string;
  title?: string;
}

/**
 * Widget flotante de servicio al cliente administrado 100% mediante código HTML único
 * desde el módulo de Super Administrador. Si no está habilitado o no tiene código HTML,
 * no renderiza ningún botón flotante.
 */
export function CustomFloatingChatbot({
  enabled = false,
  htmlCode = '',
  title = 'Servicio al Cliente TRIBUTCALEND',
}: CustomFloatingChatbotProps) {
  const [open, setOpen] = useState(false);

  const trimmed = (htmlCode || '').trim();
  if (!enabled || !trimmed) return null;

  const isFullHtml = /<html[\s>]|<!doctype/i.test(trimmed);
  const srcDoc = isFullHtml
    ? trimmed
    : `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><style>html,body{margin:0;padding:0;font-family:system-ui,-apple-system,sans-serif;background:#ffffff;color:#0f172a;height:100%;}</style></head><body>${trimmed}</body></html>`;

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3 no-print">
      {open && (
        <div className="w-[340px] sm:w-[390px] h-[520px] max-h-[78dvh] rounded-3xl bg-white tc-elven-gold-border shadow-2xl overflow-hidden flex flex-col animate-tc-step-enter">
          <div className="tc-iridescent-surface px-4 py-3 text-white flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <MessageSquare className="h-4 w-4 text-[#FCF6BA] shrink-0" />
              <span className="text-xs font-bold truncate">{title}</span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Cerrar asistente de servicio al cliente"
              className="rounded-full bg-white/15 p-1 text-white hover:bg-white/25 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <iframe
            title={title}
            srcDoc={srcDoc}
            sandbox="allow-scripts allow-forms allow-popups"
            className="w-full flex-1 border-0 bg-white"
          />
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="tc-btn-3d inline-flex items-center gap-2 px-5 py-3 text-xs font-extrabold shadow-xl"
      >
        {open ? (
          <>
            <X className="h-4 w-4" />
            <span>Cerrar chat</span>
          </>
        ) : (
          <>
            <MessageSquare className="h-4 w-4 text-[#FCF6BA]" />
            <span>{title}</span>
          </>
        )}
      </button>
    </div>
  );
}
