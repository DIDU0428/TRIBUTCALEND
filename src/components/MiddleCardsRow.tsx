import {
  ArrowRight,
  Award,
  Calendar,
  CheckCircle2,
  Lock,
  MessageSquarePlus,
  Newspaper,
  SearchX,
} from 'lucide-react';
import { getNewsLockMap } from '../utils/newsPaywall';
import { formatDeadlineRemainingLabel } from '../utils/taxEngine';
import type {
  DeadlineUrgency,
  MenuSectionId,
  NewsArticle,
  TaxDeadlineItem,
} from '../types';

interface MiddleCardsRowProps {
  deadlines: TaxDeadlineItem[];
  searchQuery: string;
  onClearSearch: () => void;
  onToggleDeadlineCompleted: (id: string) => void;
  news: NewsArticle[];
  isPremium?: boolean;
  onSelectNews: (article: NewsArticle) => void;
  onNavigate: (section: MenuSectionId) => void;
}

function getUrgencyStyle(
  urgency: DeadlineUrgency,
  status: 'pendiente' | 'cumplida'
) {
  if (status === 'cumplida') {
    return {
      textClass: 'text-[#4C1D95]',
      bgClass: 'bg-[#F5F3FF] border border-[#DDD6FE]',
      label: 'Presentada',
    };
  }
  switch (urgency) {
    case 'alta':
      return {
        textClass: 'text-white',
        bgClass: 'bg-[#2E1065]',
        label: 'Prioridad Alta',
      };
    case 'media':
      return {
        textClass: 'text-white',
        bgClass: 'bg-[#6D28D9]',
        label: 'Próximo',
      };
    default:
      return {
        textClass: 'text-[#4C1D95]',
        bgClass: 'bg-[#F5F3FF] border border-[#DDD6FE]',
        label: 'A tiempo',
      };
  }
}

export function MiddleCardsRow({
  deadlines,
  searchQuery,
  onClearSearch,
  onToggleDeadlineCompleted,
  news,
  isPremium = true,
  onSelectNews,
  onNavigate,
}: MiddleCardsRowProps) {
  const newsLockMap = getNewsLockMap(news, isPremium);
  return (
    <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
      {/* Tarjeta 1: Próximos vencimientos (Protagonismo Visual Elevado) */}
      <div className="tc-glass-card tc-elven-gold-border rounded-3xl p-6 flex flex-col justify-between bg-gradient-to-b from-white via-[#FAF5FF]/55 to-white shadow-[0_20px_44px_-22px_rgba(76,29,149,0.32)]">
        <div>
          <div className="flex items-start justify-between gap-2 pb-3.5 border-b border-[#DDD6FE]/70">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#4C1D95] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">
                <Calendar className="h-3 w-3 text-[#FCF6BA]" />
                <span>Radar DIAN en Vivo</span>
              </span>
              <h3 className="mt-1.5 text-lg font-extrabold text-[#0F172A]">
                Próximos vencimientos
              </h3>
              <p className="text-[11px] text-[#64748B] mt-0.5">
                Cuenta regresiva dinámica y estado de alertas activas
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('vencimientos')}
              className="tc-btn-3d-secondary px-3 py-1.5 text-[11px] font-bold whitespace-nowrap"
            >
              Ver todos
            </button>
          </div>

          <div className="mt-4 space-y-3">
            {deadlines.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#DDD6FE] bg-[#F5F3FF]/50 p-5 text-center">
                <SearchX className="h-6 w-6 text-[#4C1D95] mx-auto" />
                <p className="mt-2 text-xs font-semibold text-[#0F172A]">
                  Sin resultados para “{searchQuery}”
                </p>
                <button
                  type="button"
                  onClick={onClearSearch}
                  className="mt-2 text-xs font-semibold text-[#4C1D95] hover:underline"
                >
                  Limpiar filtro
                </button>
              </div>
            ) : (
              deadlines.slice(0, 3).map((item) => {
                const badge = getUrgencyStyle(item.urgency, item.status);
                const isDone = item.status === 'cumplida';
                const rawDays = item.daysRemainingRaw ?? item.daysRemaining;
                const isOverdueItem = !isDone && rawDays <= 0;
                const barPct = isDone
                  ? 100
                  : isOverdueItem
                    ? 100
                    : Math.max(8, Math.min(100, Math.round(((180 - rawDays) / 180) * 100)));
                const barColor = isDone
                  ? 'from-[#10B981] to-[#059669]'
                  : isOverdueItem || rawDays <= 30
                    ? 'from-[#DC2626] to-[#7F0000]'
                    : rawDays <= 90
                      ? 'from-[#F59E0B] to-[#D97706]'
                      : 'from-[#6D28D9] to-[#4C1D95]';

                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl border p-4 transition-all ${
                      isDone
                        ? 'border-[#A7F3D0] bg-[#ECFDF5]/60'
                        : isOverdueItem
                          ? 'border-[#DC2626] bg-[#FEF2F2]/85'
                          : 'border-[#DDD6FE] bg-white shadow-xs hover:border-[#6D28D9]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onNavigate('vencimientos')}
                        className={`text-left text-xs font-extrabold leading-snug hover:text-[#4C1D95] ${
                          isDone
                            ? 'text-[#065F46] line-through'
                            : isOverdueItem
                              ? 'text-[#991B1B]'
                              : 'text-[#0F172A]'
                        }`}
                      >
                        {item.title}
                      </button>
                      <span
                        className={`font-tabular text-[10px] font-extrabold px-2.5 py-0.5 rounded-full shrink-0 ${
                          !isPremium && !isDone
                            ? 'bg-[#F5F3FF] text-[#4C1D95]'
                            : isDone
                              ? 'bg-[#059669] text-white'
                              : isOverdueItem
                                ? 'bg-[#991B1B] text-white'
                                : `${badge.bgClass} ${badge.textClass}`
                        }`}
                      >
                        {isDone
                          ? 'Presentada'
                          : !isPremium
                            ? 'Solo Premium'
                            : formatDeadlineRemainingLabel(item)}
                      </span>
                    </div>

                    {isPremium && (
                      <div className="mt-2.5 space-y-1">
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
                          <div
                            className={`h-full rounded-full bg-gradient-to-r ${barColor} transition-all duration-500`}
                            style={{ width: `${barPct}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[10px] font-semibold">
                          <span className={isOverdueItem ? 'text-[#991B1B] font-bold' : 'text-[#4C1D95]'}>
                            {isDone
                              ? 'Alertas silenciadas automáticamente'
                              : isOverdueItem
                                ? 'Alerta crítica vencida activa'
                                : 'Alertas automáticas WhatsApp + Correo activas'}
                          </span>
                          <span className="font-tabular text-[#64748B]">{item.formCode}</span>
                        </div>
                      </div>
                    )}

                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#334155]">
                        {isPremium ? (
                          <Calendar className={`h-3.5 w-3.5 shrink-0 ${isOverdueItem ? 'text-[#DC2626]' : 'text-[#6D28D9]'}`} />
                        ) : (
                          <Lock className="h-3.5 w-3.5 text-[#4C1D95] shrink-0" />
                        )}
                        <span className="font-tabular">
                          {isPremium
                            ? item.formattedDate
                            : 'Disponible en Plan Premium'}
                        </span>
                      </div>

                      {isPremium ? (
                        <button
                          type="button"
                          onClick={() => onToggleDeadlineCompleted(item.id)}
                          className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
                            isDone
                              ? 'bg-[#059669] text-white hover:bg-[#047857]'
                              : 'bg-[#F5F3FF] border border-[#DDD6FE] text-[#4C1D95] hover:bg-[#4C1D95] hover:text-white'
                          }`}
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          <span>{isDone ? 'Presentada' : 'Marcar cumplida'}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onNavigate('suscripcion')}
                          className="inline-flex items-center gap-1 rounded-full border border-[#DDD6FE] bg-white px-3 py-1 text-[11px] font-bold text-[#4C1D95] hover:bg-[#F5F3FF] whitespace-nowrap"
                        >
                          <Lock className="h-3 w-3" />
                          <span>Ver fecha</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('calendario')}
          className="tc-btn-3d mt-5 w-full inline-flex items-center justify-center gap-1.5 py-2.5 text-xs font-bold"
        >
          <span>Explorar calendario completo</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Tarjeta 2: Últimas noticias */}
      <div className="tc-glass-card rounded-2xl p-6 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-[#0F172A]">
                Últimas noticias DIAN
              </h3>
              <p className="text-[11px] text-[#64748B] mt-0.5">
                Guías y análisis normativo actualizado
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('noticias')}
              className="text-xs font-semibold text-[#4C1D95] hover:text-[#2E1065] whitespace-nowrap"
            >
              Ver feed
            </button>
          </div>

          <div className="mt-4 divide-y divide-[#E2E8F0]">
            {news.slice(0, 3).map((article) => {
              const locked = Boolean(newsLockMap[article.id]);
              return (
                <button
                  key={article.id}
                  type="button"
                  onClick={() => onSelectNews(article)}
                  className="w-full text-left py-3 first:pt-0 last:pb-0 group"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#64748B]">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-medium text-[#4C1D95] truncate">
                        {article.category}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="shrink-0">{article.readTime}</span>
                    </div>
                    {locked && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-[#F5F3FF] border border-[#DDD6FE] px-1.5 py-0.5 text-[10px] font-bold text-[#4C1D95] shrink-0">
                        <Lock className="h-2.5 w-2.5" />
                        <span>Premium</span>
                      </span>
                    )}
                  </div>
                  <p
                    className={`mt-1 text-xs font-semibold leading-snug transition-colors ${
                      locked
                        ? 'text-[#334155] group-hover:text-[#4C1D95]'
                        : 'text-[#0F172A] group-hover:text-[#4C1D95]'
                    }`}
                  >
                    {article.title}
                  </p>
                  {locked && (
                    <p className="mt-1 text-[10px] font-semibold text-[#6D28D9]">
                      Exclusivo Premium · Desbloquea desde $5.000/mes
                    </p>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('noticias')}
          className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#4C1D95] hover:text-[#2E1065]"
        >
          <Newspaper className="h-3.5 w-3.5" />
          <span>Ir al centro de noticias</span>
        </button>
      </div>

      {/* Tarjeta 3: Asesoría Tributaria Certificada TRIBUTCALEND */}
      <div className="tc-glass-card rounded-2xl border border-[#DDD6FE] p-6 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#4C1D95]">
              Asesoría Tributaria Certificada
            </span>
            <div className="tc-icon-3d flex h-9 w-9 items-center justify-center rounded-xl bg-[#F5F3FF] text-[#4C1D95] border border-[#DDD6FE]">
              <Award className="h-5 w-5" />
            </div>
          </div>

          <h3 className="mt-3 text-lg font-bold text-[#0F172A]">
            ¿Necesitas ayuda personalizada?
          </h3>
          <p className="mt-1 text-sm font-bold text-[#4C1D95]">
            TRIBUTCALEND · Asesoría Contable Independiente
          </p>
          <p className="text-xs font-medium text-[#64748B]">
            Aldair Didu Mercado Navarro · Contador Público con más de 6 años de experiencia · Colombia
          </p>

          <p className="mt-3 text-xs text-[#334155] leading-relaxed">
            Acompañamiento experto en Declaración de Renta Persona Natural, planeación tributaria, optimización de beneficios legales y respuestas ante la DIAN.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('contacto')}
          className="tc-btn-3d mt-5 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs whitespace-nowrap"
        >
          <MessageSquarePlus className="h-4 w-4" />
          <span>Habla con un contador</span>
        </button>
      </div>
    </section>
  );
}
