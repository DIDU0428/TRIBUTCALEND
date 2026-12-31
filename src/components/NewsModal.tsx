import { Crown, Lock, PlayCircle, Sparkles, Wallet, X } from 'lucide-react';
import { DEMO_LABEL } from '../data/demoData';
import type { NewsArticle } from '../types';

interface NewsModalProps {
  article: NewsArticle | null;
  isLocked?: boolean;
  onUpgrade?: () => void;
  onClose: () => void;
}

export function NewsModal({
  article,
  isLocked = false,
  onUpgrade,
  onClose,
}: NewsModalProps) {
  if (!article) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-[#17133F]/45 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        className="relative z-10 w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl border border-[#17133F]/10 bg-white p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#17133F]/8">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#5E5A80]">
              <span className="font-semibold text-[#5b21b6]">
                {article.category}
              </span>
              <span aria-hidden="true">·</span>
              <span>{article.readTime}</span>
              <span aria-hidden="true">·</span>
              <span>{article.dateLabel || DEMO_LABEL}</span>
              {article.videoUrl && (
                <span className="inline-flex items-center gap-1 rounded-md bg-[#F4EEFF] px-2 py-0.5 text-[10px] font-bold text-[#5b21b6]">
                  <PlayCircle className="h-3 w-3" />
                  <span>Video análisis</span>
                </span>
              )}
              {isLocked && (
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                  <Lock className="h-3 w-3" />
                  <span>Exclusivo Premium</span>
                </span>
              )}
            </div>
            <h2 className="mt-1.5 text-lg font-bold text-[#17133F]">
              {article.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar noticia"
            className="rounded-lg p-1.5 text-[#5E5A80] hover:bg-[#FAF9FE] hover:text-[#17133F]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 relative space-y-4">
          {article.videoUrl ? (
            <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]">
              <video
                src={article.videoUrl}
                controls
                playsInline
                className="w-full max-h-72 object-contain"
              />
            </div>
          ) : article.coverImageUrl ? (
            <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#FAF9FE]">
              <img
                src={article.coverImageUrl}
                alt={article.title}
                referrerPolicy="no-referrer"
                className="w-full h-52 object-cover"
              />
            </div>
          ) : null}

          <p className="text-sm font-medium text-[#17133F]/90 leading-relaxed text-justify">
            {article.summary}
          </p>

          {article.pocketImpact && (
            <div
              className={`rounded-2xl border border-[#10B981]/35 bg-gradient-to-r from-[#ECFDF5] to-[#F4EEFF]/50 p-4 space-y-1 ${
                isLocked ? 'blur-[4px] select-none pointer-events-none opacity-65' : ''
              }`}
            >
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#059669] flex items-center gap-1.5">
                <Wallet className="h-3.5 w-3.5" />
                <span>¿Cómo afecta esta noticia a tu bolsillo?</span>
              </p>
              <p className="text-xs font-medium text-[#065F46] leading-relaxed text-justify">
                {article.pocketImpact}
              </p>
            </div>
          )}

          <div
            className={`space-y-3 text-sm text-[#17133F]/85 leading-relaxed text-justify ${
              isLocked ? 'blur-[4px] select-none pointer-events-none opacity-65' : ''
            }`}
          >
            {article.content.map((paragraph, idx) => (
              <p key={idx}>{paragraph}</p>
            ))}
          </div>

          {isLocked && (
            <div className="mt-4 rounded-2xl border-2 border-[#5b21b6]/30 bg-gradient-to-br from-[#F4EEFF] via-white to-[#ECFDF5] p-5 text-center shadow-lg">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#5b21b6] to-[#10B981] text-white shadow-md">
                <Crown className="h-5 w-5" />
              </div>
              <p className="mt-2.5 text-sm font-bold text-[#17133F]">
                Exclusivo Premium · Desbloquea por $5.000/mes
              </p>
              <p className="mt-1 text-xs text-[#5E5A80] leading-relaxed">
                Tu Plan Gratuito incluye 2 noticias tributarias libres. Activa Premium por $5.000 COP/mes o $50.000 COP/año para leer análisis completos sin límite, impacto en tu bolsillo y usar las 5 Herramientas Inteligentes + Asistente Tributario DIDU 24/7.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {onUpgrade && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onUpgrade();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#5b21b6] to-[#321080] px-4 py-2.5 text-xs font-bold text-white hover:opacity-95 transition-opacity"
                  >
                    <Crown className="h-3.5 w-3.5" />
                    <span>Desbloquear por $5.000/mes</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-[#17133F]/15 bg-white px-4 py-2.5 text-xs font-semibold text-[#5E5A80] hover:text-[#17133F]"
                >
                  Cerrar
                </button>
              </div>
            </div>
          )}
        </div>

        {!isLocked && (
          <div className="mt-6 flex items-center justify-between gap-2 pt-3 border-t border-[#17133F]/8">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5E5A80]">
              <Sparkles className="h-3.5 w-3.5 text-[#10B981]" />
              <span>Actualidad tributaria verificada · TRIBUTCALEND</span>
            </span>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-[#F4EEFF] px-4 py-2 text-xs font-bold text-[#5b21b6] hover:bg-[#5b21b6] hover:text-white transition-colors"
            >
              Cerrar lectura
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
