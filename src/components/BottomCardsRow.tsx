import { ArrowRight, CheckCircle2, Circle } from 'lucide-react';
import type { MenuSectionId, RecommendationItem } from '../types';

interface BottomCardsRowProps {
  recommendations: RecommendationItem[];
  onToggleRecommendation: (id: string) => void;
  progressPercentage: number;
  completedCount: number;
  totalCount: number;
  onNavigate: (section: MenuSectionId) => void;
}

export function BottomCardsRow({
  recommendations,
  onToggleRecommendation,
  progressPercentage,
  completedCount,
  totalCount,
  onNavigate,
}: BottomCardsRowProps) {
  const clampedPct = Math.max(0, Math.min(100, progressPercentage));
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset =
    circumference - (clampedPct / 100) * circumference;

  return (
    <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
      <div className="tc-glass-card rounded-2xl p-6 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-[#0F172A]">
              Recomendaciones para ti
            </h3>
            <span className="text-[11px] font-medium text-[#64748B]">
              Acciones sugeridas DIAN
            </span>
          </div>

          <div className="mt-4 space-y-2.5">
            {recommendations.map((rec) => (
              <div
                key={rec.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-3.5 hover:bg-white transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onToggleRecommendation(rec.id)}
                  aria-label={`Marcar recomendación ${rec.title}`}
                  className="mt-0.5 shrink-0 text-[#4C1D95] hover:scale-105 transition-transform"
                >
                  {rec.completed ? (
                    <CheckCircle2 className="h-5 w-5 text-[#4C1D95]" />
                  ) : (
                    <Circle className="h-5 w-5 text-[#8B5CF6]" />
                  )}
                </button>
                <div className="flex-1 min-w-0">
                  <p
                    className={`text-xs font-semibold ${
                      rec.completed
                        ? 'text-[#64748B] line-through'
                        : 'text-[#0F172A]'
                    }`}
                  >
                    {rec.title}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#64748B]">
                    {rec.detail}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate(rec.targetSection)}
                  className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-[#4C1D95] hover:text-[#2E1065] whitespace-nowrap"
                >
                  <span>Abrir</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="tc-glass-card rounded-2xl p-6 flex flex-col sm:flex-row items-center justify-between gap-6">
        <div className="flex-1">
          <span className="text-[11px] font-semibold text-[#6D28D9]">
            Seguimiento en tiempo real
          </span>
          <h3 className="mt-1 text-base font-bold text-[#0F172A]">
            Estado de preparación tributaria
          </h3>
          <p className="mt-2 text-xs text-[#334155] leading-relaxed">
            Llevas <strong className="font-tabular text-[#0F172A]">{completedCount} de {totalCount}</strong> vencimientos gestionados en tu calendario actual. Marca tu declaración presentada para silenciar alertas automáticas.
          </p>

          <div className="mt-4 flex flex-wrap gap-3 text-xs">
            <button
              type="button"
              onClick={() => onNavigate('calendario')}
              className="tc-btn-3d-secondary inline-flex items-center gap-1.5 px-3.5 py-2 whitespace-nowrap"
            >
              <span>Ver mi calendario</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="relative flex h-36 w-36 shrink-0 items-center justify-center">
          <svg viewBox="0 0 128 128" className="h-full w-full -rotate-90">
            <defs>
              <linearGradient
                id="tcProgressRing"
                x1="0%"
                y1="0%"
                x2="100%"
                y2="100%"
              >
                <stop offset="0%" stopColor="#8B5CF6" />
                <stop offset="50%" stopColor="#6D28D9" />
                <stop offset="100%" stopColor="#2E1065" />
              </linearGradient>
            </defs>
            <circle
              cx="64"
              cy="64"
              r={radius}
              fill="none"
              stroke="#F5F3FF"
              strokeWidth="12"
            />
            <circle
              cx="64"
              cy="64"
              r={radius}
              fill="none"
              stroke="url(#tcProgressRing)"
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-tabular text-2xl font-bold text-[#0F172A]">
              {clampedPct}%
            </span>
            <span className="text-[11px] font-semibold text-[#6D28D9] font-tabular">
              {completedCount}/{totalCount}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
