import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  Briefcase,
  Calculator,
  CalendarPlus,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  CreditCard,
  Crown,
  Download,
  FileText,
  FolderCheck,
  Gauge,
  Gavel,
  Globe,
  HelpCircle,
  History,
  Landmark,
  Layers,
  Loader2,
  Lock,
  Newspaper,
  PartyPopper,
  PhoneCall,
  PiggyBank,
  PlayCircle,
  PlusCircle,
  RotateCcw,
  Scale,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { DiduFlagshipAssistant } from '../components/DiduFlagshipAssistant';
import { PinataConfetti } from '../components/PinataConfetti';
import { requestAiTaxDiagnosis } from '../utils/aiClient';
import { getNewsLockMap } from '../utils/newsPaywall';
import {
  DEFAULT_AI_KNOWLEDGE_BASE,
  DEFAULT_GLOBAL_TAX_YEARS,
  calculateDianDeadlines,
  formatCOP,
  resolveMasterTaxParameters,
} from '../utils/taxEngine';
import {
  calculateBenefitOptimizer,
  calculateDianSanctionInteractive,
  DIAN_SANCTIONS_TABLE,
  evaluateTaxResidenceAndObligation,
  UVT_2025,
  UVT_2026,
  UVT_2027_PROJ,
} from '../utils/taxIntelligence2025';
import type {
  AiKnowledgeEntry,
  AiTaxDiagnosisResult,
  AppGlobalConfig,
  FiscalProfile,
  GlobalTaxYearConfig,
  NewsArticle,
  TaxCalendarTable,
  TaxpayerSubProfile,
  TaxYear,
  ThresholdDiagnosticSaved,
  ToolboxAppId,
} from '../types';

function scrollToTopSmooth() {
  // Vista estática garantizada: evita saltos de pantalla al avanzar entre pasos de las herramientas.
}

/* ============================================================================
   MÓDULO DE NOTICIAS Y GUÍAS TRIBUTARIAS MULTIMEDIA (FONDO BLANCO #FFFFFF)
   ============================================================================ */

interface NewsPageProps {
  articles: NewsArticle[];
  isPremium?: boolean;
  onSelectArticle: (article: NewsArticle) => void;
  onNavigateUpgrade?: () => void;
  onAskDidu?: (query: string) => void;
}

export function NewsPage({
  articles,
  isPremium = false,
  onSelectArticle,
  onNavigateUpgrade,
  onAskDidu,
}: NewsPageProps) {
  const [articleFilter, setArticleFilter] = useState<'all' | 'free' | 'premium'>('all');

  const lockMap = useMemo(
    () => getNewsLockMap(articles, isPremium),
    [articles, isPremium]
  );

  const lockedCount = useMemo(
    () => articles.filter((a) => lockMap[a.id]).length,
    [articles, lockMap]
  );

  const filteredArticles = useMemo(() => {
    if (articleFilter === 'all') return articles;
    if (articleFilter === 'free') {
      return articles.filter((a) => !a.isPremiumOnly && !lockMap[a.id]);
    }
    return articles.filter((a) => Boolean(a.isPremiumOnly) || Boolean(lockMap[a.id]));
  }, [articles, articleFilter, lockMap]);

  return (
    <div className="space-y-6">
      <div className="tc-crystal-card rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#4C1D95]">Actualidad fiscal multimedia</p>
          <h1 className="mt-1 text-2xl font-bold text-[#0F172A] tc-heading-balance">
            Noticias y Actualidad Tributaria
          </h1>
          <p className="mt-1 text-sm text-[#334155]">
            Lecturas prácticas sobre cumplimiento DIAN, Ley 2277, Ley 2388/2025, Decreto 0449/2026 y preparación de renta en Colombia.
          </p>
        </div>

        {!isPremium && lockedCount > 0 && (
          <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-4 py-3 flex flex-wrap items-center gap-3 shrink-0">
            <div className="text-xs">
              <p className="font-bold text-[#0F172A]">
                Plan Gratuito · 2 noticias desbloqueadas
              </p>
              <p className="text-[11px] text-[#64748B]">
                Desbloquea las {lockedCount} notas restantes por $5.000/mes
              </p>
            </div>
            {onNavigateUpgrade && (
              <button
                type="button"
                onClick={onNavigateUpgrade}
                className="tc-btn-3d inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white whitespace-nowrap"
              >
                <Crown className="h-3.5 w-3.5" />
                <span>Mejorar a Premium</span>
              </button>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap gap-1.5 rounded-xl border border-[#E2E8F0] bg-white p-1.5">
          {(
            [
              { id: 'all', label: `Todas (${articles.length})` },
              {
                id: 'free',
                label: `Gratuitas (FREE · ${articles.filter((a) => !a.isPremiumOnly && !lockMap[a.id]).length})`,
              },
              {
                id: 'premium',
                label: `Premium (${articles.filter((a) => Boolean(a.isPremiumOnly) || Boolean(lockMap[a.id])).length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setArticleFilter(tab.id)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                articleFilter === tab.id
                  ? 'bg-[#4C1D95] text-white'
                  : 'text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {filteredArticles.map((article) => {
          const lockedForFree = Boolean(lockMap[article.id]);
          const isExclusive = Boolean(article.isPremiumOnly) || lockedForFree;
          return (
            <article
              key={article.id}
              className={`tc-crystal-card rounded-2xl overflow-hidden flex flex-col justify-between transition-colors ${
                lockedForFree
                  ? 'border-[#DDD6FE] hover:border-[#8B5CF6]'
                  : 'border-[#E2E8F0] hover:border-[#6D28D9]/45'
              }`}
            >
              {article.coverImageUrl ? (
                <div className="relative h-40 w-full bg-[#F8FAFC] overflow-hidden border-b border-[#E2E8F0]">
                  <img
                    src={article.coverImageUrl}
                    alt={article.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  {article.videoUrl && (
                    <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white/95 px-2.5 py-1 text-[10px] font-bold text-[#0F172A] shadow-sm">
                      <PlayCircle className="h-3 w-3 text-[#6D28D9]" />
                      <span>Video</span>
                    </span>
                  )}
                </div>
              ) : article.videoUrl ? (
                <div className="relative h-32 w-full bg-[#F8FAFC] flex items-center justify-center text-[#0F172A] border-b border-[#E2E8F0]">
                  <div className="flex items-center gap-2 text-xs font-bold">
                    <PlayCircle className="h-6 w-6 text-[#6D28D9]" />
                    <span>Cápsula Video Tributario</span>
                  </div>
                </div>
              ) : null}

              <div className="p-6 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[#4C1D95]">
                        {article.category}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{article.readTime}</span>
                    </div>
                    {isExclusive && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[#2E1065] px-2 py-0.5 text-[10px] font-bold text-white">
                        {lockedForFree ? (
                          <Lock className="h-3 w-3" />
                        ) : (
                          <Crown className="h-3 w-3" />
                        )}
                        <span>Exclusivo Premium</span>
                      </span>
                    )}
                  </div>
                  <h2 className="mt-2.5 text-base font-bold text-[#0F172A] leading-snug">
                    {article.title}
                  </h2>
                  <div className="relative mt-2 space-y-2.5">
                    <p
                      className={`text-xs text-[#334155] leading-relaxed ${
                        lockedForFree ? 'blur-[3px] select-none opacity-70' : ''
                      }`}
                    >
                      {article.summary}
                    </p>
                    {article.pocketImpact && (
                      <div
                        className={`rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-2 text-[11px] text-[#2E1065] ${
                          lockedForFree ? 'blur-[3px] select-none opacity-65' : ''
                        }`}
                      >
                        <p className="font-bold flex items-center gap-1 text-[#4C1D95]">
                          <Wallet className="h-3 w-3" />
                          <span>¿Cómo afecta tu bolsillo?</span>
                        </p>
                        <p className="mt-0.5 line-clamp-2 leading-relaxed">
                          {article.pocketImpact}
                        </p>
                      </div>
                    )}
                    {lockedForFree && (
                      <div className="mt-2 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-2 text-[11px] font-bold text-[#4C1D95] flex items-center gap-1.5">
                        <Lock className="h-3.5 w-3.5 shrink-0" />
                        <span>Exclusivo Premium · Desbloquea por $5.000/mes</span>
                      </div>
                    )}
                  </div>
                </div>

                {lockedForFree && onNavigateUpgrade ? (
                  <div className="mt-5 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectArticle(article)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#64748B] hover:text-[#0F172A]"
                    >
                      <span>Vista previa</span>
                    </button>
                    <button
                      type="button"
                      onClick={onNavigateUpgrade}
                      className="tc-btn-3d inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold text-white whitespace-nowrap"
                    >
                      <Crown className="h-3.5 w-3.5" />
                      <span>Desbloquear</span>
                    </button>
                  </div>
                ) : (
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectArticle(article)}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[#4C1D95] hover:text-[#2E1065]"
                    >
                      <Newspaper className="h-3.5 w-3.5" />
                      <span>Leer guía completa</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                    {onAskDidu && (
                      <button
                        type="button"
                        onClick={() =>
                          onAskDidu(
                            `Explícame en detalle cómo impacta mi declaración esta novedad tributaria: "${article.title}" (${article.category}).`
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-[#DDD6FE] bg-[#F5F3FF] px-2.5 py-1 text-[11px] font-bold text-[#4C1D95] hover:bg-[#4C1D95] hover:text-white transition-colors whitespace-nowrap"
                      >
                        <Sparkles className="h-3 w-3" />
                        <span>Preguntar a DIDU</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

/* ============================================================================
   PILARES EDUCATIVOS (PERSONA NATURAL COLOMBIA)
   ============================================================================ */

type PillarId =
  | 'bienes'
  | 'ingresos'
  | 'deducciones'
  | 'ahorros_prestamos'
  | 'rentas_liquidas';

const RENTA_PILLARS: {
  id: PillarId;
  title: string;
  subtitle: string;
  icon: typeof Landmark;
  keyPoints: string[];
  howToOptimize: string;
}[] = [
  {
    id: 'bienes',
    title: 'Bienes (Patrimonio)',
    subtitle: 'Lo que posees a 31 de diciembre y su costo fiscal',
    icon: Landmark,
    keyPoints: [
      'Incluye bienes raíces (mayor valor entre avalúo catastral y costo fiscal), vehículos, saldos bancarios, billeteras digitales, inversiones, CDTs y criptoactivos.',
      'El patrimonio no genera impuesto de renta directamente, pero exige coherencia frente a tus ingresos anuales (comparación patrimonial).',
      'Registra mejoras comprobadas y reajuste fiscal (Decreto 0449/2026: +5,81%) para reducir futuras ganancias ocasionales.',
    ],
    howToOptimize:
      'Depura tu patrimonio bruto restando tus deudas con documento de fecha cierta a 31 de diciembre (Arts. 767 y 770 ET).',
  },
  {
    id: 'ingresos',
    title: 'Ingresos (Cédulas)',
    subtitle: 'Clasificación cedular según el origen del dinero',
    icon: Coins,
    keyPoints: [
      'Cédula General: agrupa Rentas de Trabajo (salarios y honorarios), Rentas de Capital (intereses, arriendos) y Rentas No Laborales.',
      'Cédulas separadas: Pensiones (exentas hasta 1.000 UVT mensuales) y Dividendos/Participaciones.',
      'Resta primero los Ingresos No Constitutivos de Renta (INCRNGO), como tus aportes obligatorios a salud, pensión y FSP.',
    ],
    howToOptimize:
      'Si eres trabajador independiente con costos reales de operación, evalúa con un contador certificado si conviene tomar costos (Art. 107 ET) en lugar del 25% exento.',
  },
  {
    id: 'deducciones',
    title: 'Deducciones y Beneficios',
    subtitle: 'Alivios tributarios autorizados por el Estatuto Tributario',
    icon: Scale,
    keyPoints: [
      'Medicina prepagada y seguros complementarios: hasta 16 UVT mensuales (192 UVT al año).',
      'Dependientes económicos: hasta 72 UVT por dependiente (máx. 4 fuera del tope del 40%) más la base del 10%.',
      '50% del 4x1000 (GMF) certificado por tus bancos e intereses ICETEX hasta 100 UVT.',
      '1% de tus compras pagadas por medios electrónicos con factura electrónica (hasta 240 UVT, fuera del 40%).',
    ],
    howToOptimize:
      'Exige factura electrónica a tu número de cédula en todas tus compras y paga por canales electrónicos antes del 31 de diciembre.',
  },
  {
    id: 'ahorros_prestamos',
    title: 'Ahorros y Préstamos',
    subtitle: 'Cómo tus productos financieros reducen impuestos',
    icon: PiggyBank,
    keyPoints: [
      'Cuentas AFC y Fondos Voluntarios de Pensión (FVP): aportes programados exentos dentro del límite cedular de 1.340 UVT.',
      'Préstamos hipotecarios y leasing habitacional: intereses pagados deducibles hasta 1.200 UVT anuales.',
      'Aportes voluntarios RAIS: cuentan como INCRNGO hasta el 25% del ingreso laboral o 2.500 UVT.',
    ],
    howToOptimize:
      'Redirige parte de tu ahorro en cuentas de ahorro tradicionales hacia cuentas AFC o FVP antes del cierre gravable.',
  },
  {
    id: 'rentas_liquidas',
    title: 'Rentas Líquidas',
    subtitle: 'La base final sobre la que se calcula el impuesto',
    icon: Layers,
    keyPoints: [
      'Fórmula de depuración: Ingresos Brutos − INCRNGO − Costos − (Exentas + Deducciones con tope 40%/1.340 UVT) − Beneficios fuera del 40% = Renta Líquida Gravable.',
      'Tabla progresiva Art. 241 ET: si tu Renta Líquida Gravable anual queda hasta 1.090 UVT, la tarifa es del 0% ($0 impuesto).',
    ],
    howToOptimize:
      'Tu meta es combinar legalmente beneficios dentro y fuera del tope del 40% para descender de tramo marginal en la tabla del Art. 241 ET.',
  },
];

/* ============================================================================
   HERRAMIENTAS TRIBUTARIAS · 5 HERRAMIENTAS INTELIGENTES (BLANCO PURO #FFFFFF)
   ============================================================================ */

type DiagRoleProfileId =
  | 'empleado'
  | 'independiente_honorarios'
  | 'comerciante'
  | 'rentista_capital'
  | 'pensionado'
  | 'fuerzas_armadas'
  | 'profesor_universitario'
  | 'residente_exterior';

type DependantCategoryId =
  | 'hijos_menores'
  | 'hijos_estudiantes_25'
  | 'hijos_discapacidad'
  | 'conyuge'
  | 'padres_hermanos';

const DEPENDANT_CATEGORIES: {
  id: DependantCategoryId;
  title: string;
  rule: string;
}[] = [
  {
    id: 'hijos_menores',
    title: 'Hijos menores de 18 años',
    rule: 'Aplica con Registro Civil de Nacimiento.',
  },
  {
    id: 'hijos_estudiantes_25',
    title: 'Hijos entre 18 y 25 años estudiando',
    rule: 'Ley 2388/2025 · Certificado de institución educativa.',
  },
  {
    id: 'hijos_discapacidad',
    title: 'Hijos con discapacidad física o psicológica',
    rule: 'Sin límite de edad con certificación médica oficial.',
  },
  {
    id: 'conyuge',
    title: 'Cónyuge o compañero(a) permanente',
    rule: 'Con ausencia de ingresos o ingresos ≤ 260 UVT anuales.',
  },
  {
    id: 'padres_hermanos',
    title: 'Padres o hermanos dependientes',
    rule: 'Dependencia económica certificada o discapacidad.',
  },
];

interface ToolboxAppCatalogEntry {
  id: ToolboxAppId;
  shortName: string;
  title: string;
  subtitle: string;
  purposeAndHelp: string;
  badge: string;
  totalQuestions: number;
  quickGuideSteps: string[];
  icon: typeof Landmark;
}

const TOOLBOX_APPS_CATALOG: ToolboxAppCatalogEntry[] = [
  {
    id: 'verificador_renta',
    shortName: '¿Debo Declarar?',
    title: 'Dictamen Fiscal IA · Diagnóstico de Renta',
    subtitle:
      'Evalúa paso a paso Patrimonio Bruto (>4.500 UVT), Ingresos, Tarjetas, Compras y Consignaciones (>1.400 UVT) usando la UVT vigente.',
    purposeAndHelp:
      'Te permite confirmar en menos de 2 minutos si superaste alguno de los 5 topes legales de los Arts. 592 y 594-3 del E.T. para el Año Gravable activo, conocer tu fecha límite exacta por tus 2 últimos dígitos y guardar tu veredicto preventivo.',
    badge: 'Herramienta 1 · Topes DIAN',
    totalQuestions: 5,
    icon: CheckCircle2,
    quickGuideSteps: [
      '1. Selecciona el Año Gravable a evaluar (cargado desde el Calendario Vigente).',
      '2. Responde paso a paso los 5 topes en UVT y pesos colombianos ($ COP).',
      '3. Obtén tu veredicto con explicación legal, vencimiento exacto y guardado en Mis Declaraciones.',
    ],
  },
  {
    id: 'residencia',
    shortName: 'Residencia Fiscal',
    title: 'Radar de Residencia Fiscal (Art. 10 E.T.)',
    subtitle:
      'Evalúa permanencia >183 días, vínculo familiar en Colombia, origen de ingresos/bienes (≥50%) y excepciones del parágrafo 2.',
    purposeAndHelp:
      'Ayuda a colombianos en el exterior y extranjeros en Colombia a determinar si son Residentes Fiscales (Declaración de Renta sobre renta mundial) o No Residentes (solo fuente nacional), evitando doble tributación o sanciones por declaración incorrecta.',
    badge: 'Herramienta 2 · Art. 10 E.T.',
    totalQuestions: 4,
    icon: Globe,
    quickGuideSteps: [
      '1. Indica cuántos días acumulaste en Colombia dentro de cualquier ventana de 365 días.',
      '2. Marca tus vínculos familiares, ingresos y patrimonio en territorio colombiano.',
      '3. Revisa el dictamen Art. 10 E.T., tu modalidad de declaración (Residente vs No Residente) y tu fecha límite DIAN.',
    ],
  },
  {
    id: 'optimizador',
    shortName: 'Optimizador Familiar',
    title: 'Optimizador de Dependientes y Alivios Familiares',
    subtitle:
      'Calcula dependientes Ley 2388/2025 (hijos hasta 25 años · 72 UVT c/u hasta 4 fuera del 40%), Prep. 192 UVT, Vivienda 1.200 UVT, ICETEX 100 UVT y 50% GMF.',
    purposeAndHelp:
      'Identifica cuánto impuesto puedes ahorrar legalmente combinando el techo cedular del 40%/1.340 UVT con los beneficios que restan por fuera (dependientes Art. 336-5 y 1% de Factura Electrónica), mostrando exactamente qué dinero estás dejando sobre la mesa.',
    badge: 'Herramienta 3 · Ley 2388/2025',
    totalQuestions: 5,
    icon: Gauge,
    quickGuideSteps: [
      '1. Confirma tus dependientes económicos (1 a 4 · hasta 25 años si estudian).',
      '2. Ingresa tus salarios/rentas de trabajo, salud prepagada, vivienda, ICETEX, GMF y Facturas Electrónicas.',
      '3. Descubre tu porcentaje de aprovechamiento y tu ahorro tributario potencial antes de declarar.',
    ],
  },
  {
    id: 'diagnostico_ia',
    shortName: 'Diagnóstico por Perfil',
    title: 'Diagnóstico Integral por Perfil del Contribuyente',
    subtitle:
      'Analiza Asalariado, Independiente, Comerciante, Rentista, Pensionado, Fuerzas Armadas/Policía y Profesor Universitario (cesantías, 25% vs costos e IBC 40%).',
    purposeAndHelp:
      'Determina tu régimen de cesantías (Ley 50, FOMAG o Caja Honor), compara si te conviene más tomar el 25% de renta exenta o deducir costos reales del Art. 107 E.T., calcula tu IBC mínimo de seguridad social (40%) y te entrega un mapa legal accionable.',
    badge: 'Herramienta 4 · Perfil Exacto',
    totalQuestions: 4,
    icon: Briefcase,
    quickGuideSteps: [
      '1. Selecciona tu perfil tributario principal entre los regímenes especiales en Colombia.',
      '2. Registra ingresos brutos, aportes obligatorios PILA/INCRNGO y costos procedentes.',
      '3. Compara escenarios (25% exento vs costos) y genera tu hoja de ruta tributaria.',
    ],
  },
  {
    id: 'sanciones',
    shortName: 'Sanciones DIAN',
    title: 'Semáforo de Riesgos y Calculadora de Sanciones DIAN',
    subtitle:
      'Liquida extemporaneidad Art. 641 (5%/mes), omisión Art. 643 (20%), Sanción Mínima 10 UVT ($524.000 en 2026 / $557.000 proy. 2027), Art. 640 (50%/75%) e intereses.',
    purposeAndHelp:
      'Te muestra el costo exacto por declarar fuera de plazo o corregir ante la DIAN, verificando si calificas a las reducciones del Art. 640 E.T. (50% o 75%) y entregándote un plan de acción inmediato para frenar intereses moratorios diarios.',
    badge: 'Herramienta 5 · Art. 639-644 E.T.',
    totalQuestions: 4,
    icon: Gavel,
    quickGuideSteps: [
      '1. Elige el año sancionatorio (2026 UVT $52.374 o Proyección 2027 UVT $55.673) y tu situación DIAN.',
      '2. Ingresa los días de retraso y la base de impuesto, ingresos o consignaciones.',
      '3. Evalúa tu reducción Art. 640 (50% o 75%), intereses diarios y semáforo de riesgo.',
    ],
  },
];

const DIAG_ROLE_PROFILES: {
  id: DiagRoleProfileId;
  label: string;
  desc: string;
  legalNote: string;
}[] = [
  {
    id: 'empleado',
    label: 'Asalariado / Laboral',
    desc: 'Contrato laboral con nómina y F220',
    legalNote: 'Aplica renta exenta del 25% (tope 790 UVT) + deducciones familiares dentro del 40%/1.340 UVT.',
  },
  {
    id: 'independiente_honorarios',
    label: 'Independiente / Honorarios',
    desc: 'Prestación de servicios profesionales',
    legalNote: 'Elige entre la exenta del 25% (sin costos) o imputar costos y gastos procedentes (Art. 107 E.T.).',
  },
  {
    id: 'comerciante',
    label: 'Comerciante (No contabilidad)',
    desc: 'Ventas / negocio propio persona natural',
    legalNote: 'Deduce costos directos soportados con Factura Electrónica + Documento Soporte y nómina electrónica.',
  },
  {
    id: 'rentista_capital',
    label: 'Rentista de Capital',
    desc: 'Arriendos, intereses y dividendos',
    legalNote: 'Depura gastos de administración/reparaciones y predial pagado sobre inmuebles arrendados.',
  },
  {
    id: 'pensionado',
    label: 'Pensionado en Colombia',
    desc: 'Cédula de Pensiones (Art. 206 Num. 5)',
    legalNote: 'Exención de hasta 1.000 UVT mensuales de pensión sin sujetarse al límite del 40% general.',
  },
  {
    id: 'fuerzas_armadas',
    label: 'Fuerzas Armadas / Policía',
    desc: 'Militares y Policía Nacional en servicio',
    legalNote: 'Exención especial de gastos de representación y prestaciones sociales (Art. 206 Num. 6 y 8 E.T.).',
  },
  {
    id: 'profesor_universitario',
    label: 'Profesor / Rector Universitario',
    desc: 'Docentes y rectores universidades oficiales',
    legalNote: 'Exención del 50% del salario considerado como gastos de representación (Art. 206 Num. 7 E.T.).',
  },
  {
    id: 'residente_exterior',
    label: 'Colombiano Exterior / Extranjero',
    desc: 'Evaluación Art. 10 E.T. (Residente vs No Residente)',
    legalNote: 'Si es Residente Fiscal tributa sobre renta mundial; si es No Residente solo sobre ingresos y patrimonio de fuente nacional.',
  },
];

interface CopCurrencyInputProps {
  label: string;
  value: number;
  onChange: (nextVal: number) => void;
  helper?: string;
  example?: string;
}

function CopCurrencyInput({
  label,
  value,
  onChange,
  helper,
  example,
}: CopCurrencyInputProps) {
  return (
    <div className="space-y-2">
      <label className="block text-xs font-bold text-[#0F172A]">{label}</label>
      <div className="relative">
        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-[#5b21b6]">
          $
        </span>
        <input
          type="text"
          inputMode="numeric"
          value={value.toLocaleString('es-CO')}
          onChange={(e) => {
            const raw = Number(e.target.value.replace(/[^0-9]/g, ''));
            onChange(Number.isFinite(raw) ? raw : 0);
          }}
          className="font-tabular w-full rounded-xl border border-[#E2E8F0] bg-white pl-8 pr-14 py-3 text-sm font-bold text-[#0F172A] focus:border-[#5b21b6] focus:outline-none"
        />
        <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-[#475569]">
          COP
        </span>
      </div>
      {helper && <p className="text-[11px] text-[#475569] leading-relaxed">{helper}</p>}
      {example && (
        <p className="rounded-lg bg-white border border-[#E2E8F0] px-3 py-1.5 text-[11px] font-medium text-[#5b21b6]">
          Ejemplo Colombia: {example}
        </p>
      )}
    </div>
  );
}

interface TaxIntelligencePageProps {
  fiscalProfile: FiscalProfile;
  selectedTaxYear: TaxYear;
  globalTaxYears: GlobalTaxYearConfig[];
  taxCalendars?: TaxCalendarTable[];
  aiKnowledge: AiKnowledgeEntry[];
  appConfig?: AppGlobalConfig;
  isPremium?: boolean;
  isTrialActive?: boolean;
  onSaveDiagnostic?: (year: TaxYear, diagnostic: ThresholdDiagnosticSaved) => void;
  onAddRentaToCalendar?: () => void;
  onToolOpen?: (toolId: string) => void;
  onUpgrade?: () => void;
  onOpenContact: (prefillTopic?: string) => void;
  onOpenChecklist?: () => void;
}

export function TaxIntelligencePage({
  fiscalProfile,
  selectedTaxYear,
  globalTaxYears,
  taxCalendars = [],
  aiKnowledge,
  appConfig,
  isPremium = true,
  isTrialActive = false,
  onSaveDiagnostic,
  onAddRentaToCalendar,
  onToolOpen,
  onUpgrade,
  onOpenContact,
  onOpenChecklist: _onOpenChecklist,
}: TaxIntelligencePageProps) {
  const [activeApp, setActiveApp] = useState<'gallery' | ToolboxAppId>('gallery');
  const [activePillar, setActivePillar] = useState<PillarId>('bienes');
  const [showQuickGuide, setShowQuickGuide] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);
  const [pinataBurstKey, setPinataBurstKey] = useState(0);
  const [toolWizardStep, setToolWizardStep] = useState<Record<ToolboxAppId, number>>({
    verificador_renta: 0,
    residencia: 0,
    optimizador: 0,
    diagnostico_ia: 0,
    sanciones: 0,
  });

  const rentaPrepPriceCop = appConfig?.rentaPrepPriceCop ?? 220000;
  const singleAppointmentPriceCop = appConfig?.singleAppointmentPriceCop ?? 75000;

  const openToolboxApp = (appId: ToolboxAppId) => {
    setActiveApp(appId);
    setShowQuickGuide(false);
    setCopiedMsg(null);
    setToolWizardStep((prev) => ({ ...prev, [appId]: 0 }));
    scrollToTopSmooth();
    if (isPremium) {
      onToolOpen?.(appId);
    }
  };

  const getCurrentToolStep = (appId: ToolboxAppId) => toolWizardStep[appId] ?? 0;

  const setToolStep = (appId: ToolboxAppId, nextStep: number, totalQ: number) => {
    const clamped = Math.max(0, Math.min(totalQ, nextStep));
    setToolWizardStep((prev) => ({ ...prev, [appId]: clamped }));
    scrollToTopSmooth();
    if (clamped === totalQ) {
      setPinataBurstKey((k) => k + 1);
    }
  };

  // Herramienta 2: Residencia Fiscal Art. 10 E.T.
  const [daysInColombia365, setDaysInColombia365] = useState(365);
  const [familyInColombia, setFamilyInColombia] = useState(true);
  const [incomeInColombiaPct50, setIncomeInColombiaPct50] = useState(true);
  const [assetsInColombiaPct50, setAssetsInColombiaPct50] = useState(true);
  const [resPatrimonioCop, setResPatrimonioCop] = useState(180_000_000);
  const [resIngresosCop, setResIngresosCop] = useState(82_000_000);
  const [resTarjetaCop, setResTarjetaCop] = useState(24_000_000);
  const [resComprasCop, setResComprasCop] = useState(40_000_000);
  const [resConsignacionesCop, setResConsignacionesCop] = useState(75_000_000);
  const [app2SavedMsg, setApp2SavedMsg] = useState<string | null>(null);

  // Herramienta 3: Optimizador de Dependientes y Beneficios
  const [hasEconomicDependants, setHasEconomicDependants] = useState<boolean>(true);
  const [selectedDependantTypes, setSelectedDependantTypes] = useState<
    DependantCategoryId[]
  >(['hijos_menores']);

  const [annualLaborIncomeCop, setAnnualLaborIncomeCop] = useState(110_000_000);
  const [hipotecaInterestCop, setHipotecaInterestCop] = useState(0);
  const [icetexInterestCop, setIcetexInterestCop] = useState(0);
  const [medicinaPrepagadaCop, setMedicinaPrepagadaCop] = useState(3_600_000);
  const [gmfPaidCop, setGmfPaidCop] = useState(800_000);
  const [hasDependantArt387, setHasDependantArt387] = useState(true);
  const [dependants3365Count, setDependants3365Count] = useState(1);
  const [electronicInvoicesPurchasesCop, setElectronicInvoicesPurchasesCop] =
    useState(24_000_000);

  // Herramienta 4: Diagnóstico Tributario Integral por Perfil (Soporte Multi-Perfil)
  const [diagRoleProfile, setDiagRoleProfile] = useState<DiagRoleProfileId>(() => {
    const first = fiscalProfile.subProfiles?.[0];
    if (first === 'independiente') return 'independiente_honorarios';
    if (first === 'comerciante') return 'comerciante';
    if (first === 'pensionado') return 'pensionado';
    if (first === 'rentista_capital') return 'rentista_capital';
    return 'empleado';
  });
  const [diagCombinedProfiles, setDiagCombinedProfiles] = useState<DiagRoleProfileId[]>(() => {
    const mapped = (fiscalProfile.subProfiles || []).map((sp): DiagRoleProfileId => {
      if (sp === 'independiente') return 'independiente_honorarios';
      if (sp === 'comerciante') return 'comerciante';
      if (sp === 'pensionado') return 'pensionado';
      if (sp === 'rentista_capital') return 'rentista_capital';
      return 'empleado';
    });
    return mapped.length > 0 ? Array.from(new Set(mapped)) : ['empleado'];
  });
  const [diagGrossIncomeCop, setDiagGrossIncomeCop] = useState(96_000_000);
  const [diagOperationalCostsCop, setDiagOperationalCostsCop] = useState(28_000_000);
  const [diagIbcPaidCop, setDiagIbcPaidCop] = useState(11_500_000);
  const [diagAiLoading, setDiagAiLoading] = useState(false);
  const [diagAiError, setDiagAiError] = useState<string | null>(null);
  const [diagAiResult, setDiagAiResult] = useState<AiTaxDiagnosisResult | null>(null);

  // Herramienta 5: Semáforo de Riesgos y Sanciones DIAN (2026 vs Proy. 2027)
  const [sanctionYear, setSanctionYear] = useState<2026 | 2027>(2026);
  const [sanctionScenario, setSanctionScenario] = useState<
    | 'extemporaneidad_voluntaria'
    | 'extemporaneidad_emplazamiento'
    | 'omision_no_declarar'
    | 'correccion_voluntaria'
  >('extemporaneidad_voluntaria');
  const [sanctionTaxPayableCop, setSanctionTaxPayableCop] = useState(2_500_000);
  const [sanctionGrossIncomeCop, setSanctionGrossIncomeCop] = useState(85_000_000);
  const [sanctionDepositsCop, setSanctionDepositsCop] = useState(90_000_000);
  const [sanctionDaysLate, setSanctionDaysLate] = useState(15);
  const [sanctionRatePct, setSanctionRatePct] = useState(25.5);
  const [sanctionArt640Factor, setSanctionArt640Factor] = useState<0.5 | 0.75 | 1>(0.5);

  const yearCfg =
    globalTaxYears.find((y) => y.year === selectedTaxYear) ||
    globalTaxYears[0] ||
    DEFAULT_GLOBAL_TAX_YEARS[0];
  const uvtValue = yearCfg.uvtValue || UVT_2025;

  const effectiveKnowledge = useMemo(() => {
    if (aiKnowledge.length > 0) return aiKnowledge;
    return DEFAULT_AI_KNOWLEDGE_BASE.map((item, idx) => ({
      ...item,
      id: `default-kb-${idx}`,
      authorUid: 'admin',
    }));
  }, [aiKnowledge]);

  const userRentaDeadline = useMemo(() => {
    const list = calculateDianDeadlines(
      fiscalProfile,
      selectedTaxYear,
      new Date(),
      taxCalendars
    );
    return list.find((d) => d.category === 'renta') || list[0] || null;
  }, [fiscalProfile, selectedTaxYear, taxCalendars]);

  const effectiveDependantsCount = hasEconomicDependants ? dependants3365Count : 0;
  const effectiveDependantArt387 = hasEconomicDependants && hasDependantArt387;

  const toggleDependantType = (id: DependantCategoryId) => {
    setSelectedDependantTypes((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const residenceResult = useMemo(
    () =>
      evaluateTaxResidenceAndObligation({
        daysInColombia365,
        familyInColombia,
        incomeInColombiaPct50,
        assetsInColombiaPct50,
        patrimonioBrutoCop: resPatrimonioCop,
        ingresosBrutosCop: resIngresosCop,
        consumosTarjetaCop: resTarjetaCop,
        comprasConsumosCop: resComprasCop,
        consignacionesCop: resConsignacionesCop,
        uvtValue,
        taxYear: selectedTaxYear,
      }),
    [
      daysInColombia365,
      familyInColombia,
      incomeInColombiaPct50,
      assetsInColombiaPct50,
      resPatrimonioCop,
      resIngresosCop,
      resTarjetaCop,
      resComprasCop,
      resConsignacionesCop,
      uvtValue,
      selectedTaxYear,
    ]
  );

  const optimizerResult = useMemo(
    () =>
      calculateBenefitOptimizer(
        {
          annualLaborIncomeCop,
          annualOtherIncomeCop: 0,
          incrngoCop: Math.round(annualLaborIncomeCop * 0.08),
          raisVoluntaryIncrngoCop: 0,
          afcFvpAnnualCop: 0,
          hipotecaInterestCop,
          icetexInterestCop,
          medicinaPrepagadaCop,
          gmfPaidCop,
          hasDependantArt387: effectiveDependantArt387,
          dependants3365Count: effectiveDependantsCount,
          electronicInvoicesPurchasesCop,
        },
        uvtValue
      ),
    [
      annualLaborIncomeCop,
      hipotecaInterestCop,
      icetexInterestCop,
      medicinaPrepagadaCop,
      gmfPaidCop,
      effectiveDependantArt387,
      effectiveDependantsCount,
      electronicInvoicesPurchasesCop,
      uvtValue,
    ]
  );

  // Comparativo Diagnóstico por Perfil
  const diagComparison = useMemo(() => {
    const netAfterIncrngo = Math.max(0, diagGrossIncomeCop - diagIbcPaidCop);
    const exempt25Cap = Math.min(Math.round(netAfterIncrngo * 0.25), 790 * uvtValue);
    const global40Cap = Math.min(Math.round(netAfterIncrngo * 0.4), 1340 * uvtValue);
    let appliedSpecialOr25 = Math.min(exempt25Cap, global40Cap);
    let recommendedStrategy = 'Renta Exenta 25% (Art. 206 Num. 10 ET)';
    let recommendedForm = 'Declaración de Renta Persona Natural Residente';
    let cesantiasRegime = 'Régimen Ordinario Ley 50/1990 (Fondo Privado o FNA · Exenta hasta 350 UVT promedio salarial Art. 206 Num. 4)';

    if (diagRoleProfile === 'pensionado') {
      const pensionExemptAnnual = Math.min(netAfterIncrngo, 1000 * 12 * uvtValue);
      appliedSpecialOr25 = pensionExemptAnnual;
      recommendedStrategy = 'Exención Cédula de Pensiones hasta 1.000 UVT/mes (Art. 206 Num. 5 ET)';
      cesantiasRegime = 'No aplica cesantías en mesadas pensionales; las mesadas son exentas hasta 1.000 UVT mensuales.';
    } else if (diagRoleProfile === 'fuerzas_armadas') {
      const ffmmExemption = Math.min(Math.round(netAfterIncrngo * 0.5), global40Cap);
      appliedSpecialOr25 = ffmmExemption;
      recommendedStrategy = 'Exención Gastos de Representación Fuerzas Armadas / Policía (Art. 206 Num. 6/8 ET)';
      cesantiasRegime = 'Régimen Especial Caja Honor / CREMIL / CASUR: verifica partidas exentas certificadas en tu certificado de ingresos.';
    } else if (diagRoleProfile === 'profesor_universitario') {
      const profExemption = Math.min(Math.round(netAfterIncrngo * 0.5), global40Cap);
      appliedSpecialOr25 = profExemption;
      recommendedStrategy = 'Exención 50% Gastos de Representación Docente Universitario (Art. 206 Num. 7 ET)';
      cesantiasRegime = 'FOMAG (Magisterio / Universidades Públicas) o Ley 50 en instituciones privadas.';
    } else if (diagRoleProfile === 'residente_exterior') {
      recommendedStrategy = 'Evaluar Residencia Art. 10 ET (Renta Mundial vs Fuente Nacional)';
      recommendedForm = 'Declaración de Renta Persona Natural (Residente o No Residente)';
    } else if (diagRoleProfile !== 'empleado') {
      recommendedStrategy =
        diagOperationalCostsCop > appliedSpecialOr25
          ? 'Costos y Gastos Procedentes (Art. 107 ET)'
          : 'Renta Exenta 25% dentro del tope 40%';
      cesantiasRegime = 'Aplica aporte voluntario independiente al FNA o ahorro programado AFC/FVP hasta 30% / 3.800 UVT.';
    }

    const baseWith25 = Math.max(0, netAfterIncrngo - appliedSpecialOr25);
    const baseWithCosts = Math.max(0, netAfterIncrngo - diagOperationalCostsCop);
    const minimumIbcAnnual = Math.round(diagGrossIncomeCop * 0.4);

    return {
      netAfterIncrngo,
      applied25Option: appliedSpecialOr25,
      baseWith25,
      baseWithCosts,
      recommendedStrategy,
      recommendedForm,
      cesantiasRegime,
      minimumIbcAnnual,
      taxSavingsWinnerCop: Math.max(0, Math.abs(baseWith25 - baseWithCosts)),
    };
  }, [
    diagGrossIncomeCop,
    diagIbcPaidCop,
    diagOperationalCostsCop,
    diagRoleProfile,
    fiscalProfile.regime,
    uvtValue,
  ]);

  const masterTaxParams = useMemo(
    () => resolveMasterTaxParameters(appConfig, globalTaxYears, taxCalendars),
    [appConfig, globalTaxYears, taxCalendars]
  );

  const dynamicSanctionCopForYear = useMemo(() => {
    const selectedHist = masterTaxParams.uvtHistory3Years.find(
      (h) => h.year === sanctionYear
    );
    const chosenUvt =
      sanctionYear === masterTaxParams.filingCalendarYear
        ? masterTaxParams.uvtFilingValue
        : selectedHist?.uvtValue ?? (sanctionYear === 2027 ? UVT_2027_PROJ : UVT_2026);
    return Math.round((masterTaxParams.minSanctionUvt * chosenUvt) / 1000) * 1000;
  }, [masterTaxParams, sanctionYear]);

  const sanctionCalcResult = useMemo(
    () =>
      calculateDianSanctionInteractive({
        scenario: sanctionScenario,
        taxPayableCop: sanctionTaxPayableCop,
        grossIncomeCop: sanctionGrossIncomeCop,
        bankDepositsCop: sanctionDepositsCop,
        daysLate: sanctionDaysLate,
        annualInterestRatePct: sanctionRatePct,
        art640ReductionEligible: sanctionArt640Factor !== 1,
        art640Factor: sanctionArt640Factor,
        sanctionYear,
        customMinSanctionCop: dynamicSanctionCopForYear,
        customMinSanctionUvt: masterTaxParams.minSanctionUvt,
        customYearLabel: sanctionYear,
      }),
    [
      sanctionScenario,
      sanctionTaxPayableCop,
      sanctionGrossIncomeCop,
      sanctionDepositsCop,
      sanctionDaysLate,
      sanctionRatePct,
      sanctionArt640Factor,
      sanctionYear,
      dynamicSanctionCopForYear,
      masterTaxParams.minSanctionUvt,
    ]
  );

  const selectedPillarObj =
    RENTA_PILLARS.find((p) => p.id === activePillar) || RENTA_PILLARS[0];

  const activeAppMeta = TOOLBOX_APPS_CATALOG.find((a) => a.id === activeApp);
  const isCurrentAppLocked = activeApp !== 'gallery' && !isPremium;

  const base387Cop = effectiveDependantArt387
    ? Math.min(Math.round(annualLaborIncomeCop * 0.1), 384 * uvtValue)
    : 0;
  const extra3365Cop = optimizerResult.dependientes3365Cop;
  const prepagadaCapCop = Math.min(medicinaPrepagadaCop, 192 * uvtValue);

  // Progress meter per standalone app (0% -> 100% basado en pasos secuenciales)
  const activeToolProgressPct = useMemo(() => {
    if (activeApp === 'gallery' || !activeAppMeta) return 0;
    const step = toolWizardStep[activeApp] ?? 0;
    const total = activeAppMeta.totalQuestions || 1;
    return Math.min(100, Math.round((step / total) * 100));
  }, [activeApp, activeAppMeta, toolWizardStep]);

  const handleResetCurrentApp = () => {
    setCopiedMsg(null);
    if (activeApp !== 'gallery') {
      setToolWizardStep((prev) => ({ ...prev, [activeApp]: 0 }));
    }
    if (activeApp === 'residencia') {
      setDaysInColombia365(365);
      setFamilyInColombia(true);
      setIncomeInColombiaPct50(true);
      setAssetsInColombiaPct50(true);
      setResPatrimonioCop(0);
      setResIngresosCop(0);
      setResTarjetaCop(0);
      setResComprasCop(0);
      setResConsignacionesCop(0);
      setApp2SavedMsg(null);
    } else if (activeApp === 'optimizador') {
      setHasEconomicDependants(false);
      setSelectedDependantTypes([]);
      setDependants3365Count(0);
      setHasDependantArt387(false);
      setAnnualLaborIncomeCop(80_000_000);
      setMedicinaPrepagadaCop(0);
      setHipotecaInterestCop(0);
      setIcetexInterestCop(0);
      setGmfPaidCop(0);
      setElectronicInvoicesPurchasesCop(0);
    } else if (activeApp === 'diagnostico_ia') {
      setDiagRoleProfile('empleado');
      setDiagGrossIncomeCop(96_000_000);
      setDiagOperationalCostsCop(0);
      setDiagIbcPaidCop(9_600_000);
      setDiagAiResult(null);
      setDiagAiError(null);
    } else if (activeApp === 'sanciones') {
      setSanctionYear(2026);
      setSanctionScenario('extemporaneidad_voluntaria');
      setSanctionTaxPayableCop(0);
      setSanctionDaysLate(1);
      setSanctionRatePct(25.5);
      setSanctionArt640Factor(0.5);
    }
  };

  const buildCurrentToolSummaryText = (): string => {
    const header = `TRIBUTCALEND · ${activeAppMeta?.title || 'Reporte Tributario'} (Año Gravable ${selectedTaxYear})\nContribuyente: ${fiscalProfile.fullName || 'Persona Natural'} · UVT: ${formatCOP(uvtValue)}\n--------------------------------------------------`;
    if (activeApp === 'residencia') {
      return `${header}\nCondición: ${residenceResult.isFiscalResident ? 'Residente Fiscal' : 'No Residente Fiscal'}\nFormulario: ${residenceResult.recommendedForm}\nVeredicto: ${residenceResult.headlineVerdict}\nDías en Colombia: ${daysInColombia365}`;
    }
    if (activeApp === 'optimizador') {
      return `${header}\nAprovechamiento beneficios: ${optimizerResult.utilizationPct}%\nExenta 25%: ${formatCOP(optimizerResult.exenta25AppliedCop)}\nDependientes Art. 336-5: ${formatCOP(extra3365Cop)}\nTotal Beneficios Aplicados: ${formatCOP(optimizerResult.totalAppliedBenefitsCop)}\nOportunidad de ahorro adicional: ${formatCOP(optimizerResult.moneyLeftOnTableCop)}`;
    }
    if (activeApp === 'diagnostico_ia') {
      return `${header}\nPerfil: ${diagRoleProfile}\nRégimen cesantías ref: ${diagComparison.cesantiasRegime}\nIngresos brutos: ${formatCOP(diagGrossIncomeCop)}\nEstrategia recomendada: ${diagComparison.recommendedStrategy}\nFormulario recomendado: ${diagComparison.recommendedForm}\nIBC mínimo seguridad social (40%): ${formatCOP(diagComparison.minimumIbcAnnual)}`;
    }
    if (activeApp === 'sanciones') {
      return `${header}\nAño sancionatorio: ${sanctionYear} (Mín. ${formatCOP(sanctionCalcResult.minimumSanctionUsedCop)})\nEscenario: ${sanctionScenario}\nMeses/fracción atraso: ${sanctionCalcResult.monthsOrFractionLate}\nSanción liquidada: ${formatCOP(sanctionCalcResult.finalSanctionCop)}\nIntereses moratorios: ${formatCOP(sanctionCalcResult.moratoriumInterestCop)}\nCosto total por atraso: ${formatCOP(sanctionCalcResult.totalEstimatedCostCop)}`;
    }
    return header;
  };

  const handleCopyReport = async () => {
    const text = buildCurrentToolSummaryText();
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsg('Resumen copiado al portapapeles.');
    } catch {
      setCopiedMsg('Usa el botón Descargar TXT para guardar el reporte en tu dispositivo.');
    }
  };

  const handleDownloadToolTxt = () => {
    const text = buildCurrentToolSummaryText();
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tributcalend-${activeApp}-${selectedTaxYear}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRunIntegralDiagIa = async () => {
    if (diagAiLoading) return;
    scrollToTopSmooth();
    setDiagAiLoading(true);
    setDiagAiError(null);
    try {
      const activeIds =
        diagCombinedProfiles.length > 0 ? diagCombinedProfiles : [diagRoleProfile];
      const activeLabels = activeIds.map(
        (id) => DIAG_ROLE_PROFILES.find((p) => p.id === id)?.label || id
      );
      const profileMeta = DIAG_ROLE_PROFILES.find((p) => p.id === diagRoleProfile);
      const selectedBenefitsLabels = [
        `Perfiles combinados: ${activeLabels.join(' + ')}`,
        profileMeta?.legalNote || 'Planeación legal Cédula General',
        activeIds.includes('empleado') && activeIds.length === 1
          ? 'Exención 25% rentas de trabajo y medicina prepagada'
          : 'Costos procedentes (Art. 107 ET) vs Exenta 25% + Dependientes Art. 336-5 + 1% Factura Electrónica',
      ];
      const res = await requestAiTaxDiagnosis({
        fiscalProfile,
        taxYear: selectedTaxYear,
        estimatedAnnualIncomeCop: diagGrossIncomeCop,
        selectedBenefits: selectedBenefitsLabels,
        knowledgeBase: effectiveKnowledge.map((k) => ({
          title: k.title,
          legalReference: k.legalReference,
          summary: k.summary,
        })),
      });
      setDiagAiResult(res);
      setPinataBurstKey((k) => k + 1);
    } catch (err) {
      setDiagAiError(
        err instanceof Error ? err.message : 'No pudimos conectar con la IA tributaria en este momento.'
      );
    } finally {
      setDiagAiLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <PinataConfetti burstKey={pinataBurstKey} />

      {/* Encabezado Principal en Blanco Puro */}
      <div className="tc-crystal-card rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#4C1D95] flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-[#6D28D9]" />
            <span>
              Herramientas Inteligentes · 5 Herramientas · UVT {formatCOP(uvtValue)} · Año {selectedTaxYear}
            </span>
          </p>
          <h1 className="mt-1 text-xl sm:text-2xl font-bold text-[#0F172A] tc-heading-balance">
            {activeApp === 'gallery'
              ? 'Herramientas Inteligentes Tributarias'
              : activeAppMeta?.title || 'Herramienta Tributaria'}
          </h1>
          <p className="mt-1 text-sm text-[#334155] max-w-2xl">
            {activeApp === 'gallery'
              ? 'Elige una de nuestras 5 herramientas inteligentes especializadas para verificar si declaras, evaluar residencia fiscal, optimizar deducciones y GMF, diagnosticar tu perfil o calcular sanciones DIAN.'
              : activeAppMeta?.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {activeApp !== 'gallery' && (
            <button
              type="button"
              onClick={() => {
                setActiveApp('gallery');
                setShowQuickGuide(false);
                setCopiedMsg(null);
              }}
              className="tc-btn-3d-secondary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold whitespace-nowrap min-h-[44px]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Volver a Herramientas</span>
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              onOpenContact(
                `Plan Elaboración Completa Declaración de Renta (${formatCOP(rentaPrepPriceCop)}) · TRIBUTCALEND`
              )
            }
            className="tc-btn-3d inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold text-white whitespace-nowrap min-h-[44px]"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>Elaboración Renta — {formatCOP(rentaPrepPriceCop)}</span>
          </button>
        </div>
      </div>

      {/* VISTA GALERÍA DE LAS 5 HERRAMIENTAS INTELIGENTES */}
      {activeApp === 'gallery' && (
        <div className="space-y-6">
          {isTrialActive && (
            <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs font-semibold text-[#2E1065]">
                <strong>Prueba Gratuita 7 Días activa:</strong> Tienes las 5 Herramientas Inteligentes desbloqueadas. Activa Premium ($5.000/mes) para sumar DIDU 24/7, Mi Calendario Exacto y Mis Declaraciones y Checklist.
              </p>
              {onUpgrade && (
                <button
                  type="button"
                  onClick={onUpgrade}
                  className="tc-btn-3d inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white whitespace-nowrap shrink-0 min-h-[40px]"
                >
                  <Crown className="h-3.5 w-3.5" />
                  <span>Pasar a Premium</span>
                </button>
              )}
            </div>
          )}

          {!isPremium && (
            <div className="tc-crystal-card rounded-3xl border-[#DDD6FE] p-6 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2E1065] via-[#4C1D95] to-[#6D28D9] text-white shadow-sm">
                  <Lock className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#4C1D95]">
                    Disponible en Prueba Gratuita 7 Días y Plan Premium
                  </p>
                  <h2 className="mt-0.5 text-lg font-bold text-[#0F172A]">
                    Desbloquea las 5 Herramientas Inteligentes de TRIBUTCALEND
                  </h2>
                  <p className="mt-1 text-xs sm:text-sm text-[#334155] max-w-2xl">
                    En el Plan Gratuito puedes explorar la ficha de cada herramienta y la Radiografía Educativa de Renta. Activa tu Prueba 7 Días o Premium ($5.000/mes · $50.000/año) para usar las 5 herramientas completas.
                  </p>
                </div>
              </div>
              {onUpgrade && (
                <button
                  type="button"
                  onClick={onUpgrade}
                  className="tc-btn-3d inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-xs font-bold text-white whitespace-nowrap shrink-0 min-h-[44px]"
                >
                  <Crown className="h-4 w-4" />
                  <span>Activar Acceso ($5.000/mes)</span>
                </button>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {TOOLBOX_APPS_CATALOG.map((app) => {
              const Icon = app.icon;
              const locked = !isPremium;
              return (
                <button
                  key={app.id}
                  type="button"
                  onClick={() => openToolboxApp(app.id)}
                  className="tc-crystal-card rounded-2xl group p-5 text-left flex flex-col justify-between gap-4 hover:border-[#6D28D9]/60 transition-all"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F5F3FF] text-[#4C1D95] group-hover:bg-[#4C1D95] group-hover:text-white transition-colors">
                        <Icon className="h-5 w-5" />
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-bold ${
                          locked
                            ? 'bg-[#F8FAFC] text-[#4C1D95] border border-[#DDD6FE]'
                            : 'bg-[#F5F3FF] text-[#2E1065] border border-[#DDD6FE]'
                        }`}
                      >
                        {locked && <Lock className="h-3 w-3" />}
                        <span>{app.badge}</span>
                      </span>
                    </div>

                    <div>
                      <h2 className="mt-0.5 text-sm font-bold text-[#0F172A] leading-snug">
                        {app.title}
                      </h2>
                      <p className="mt-1.5 text-xs text-[#334155] leading-relaxed">
                        {app.subtitle}
                      </p>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[#E2E8F0] flex items-center justify-between text-xs font-bold text-[#4C1D95]">
                    <span>{locked ? 'Desbloquear herramienta' : 'Iniciar asistente paso a paso'}</span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Radiografía Educativa en 5 Pilares */}
          <div className="tc-crystal-card rounded-2xl p-6 space-y-5">
            <div>
              <p className="text-xs font-bold text-[#4C1D95] flex items-center gap-1.5">
                <BookOpenCheck className="h-4 w-4 text-[#6D28D9]" />
                <span>Radiografía completa de tu Declaración de Renta</span>
              </p>
              <h2 className="mt-1 text-lg font-bold text-[#0F172A]">
                ¿Cómo se calcula y qué hacer para pagar menos impuestos legalmente?
              </h2>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {RENTA_PILLARS.map((pillar) => {
                const Icon = pillar.icon;
                const isActive = pillar.id === activePillar;
                return (
                  <button
                    key={pillar.id}
                    type="button"
                    onClick={() => setActivePillar(pillar.id)}
                    className={`rounded-2xl border p-3.5 text-left transition-all flex flex-col gap-2 ${
                      isActive
                        ? 'border-[#4C1D95] bg-gradient-to-br from-[#2E1065] via-[#4C1D95] to-[#6D28D9] text-white shadow-sm'
                        : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:border-[#8B5CF6]/50'
                    }`}
                  >
                    <Icon
                      className={`h-5 w-5 ${isActive ? 'text-[#DDD6FE]' : 'text-[#4C1D95]'}`}
                    />
                    <span className="text-xs font-bold leading-snug">
                      {pillar.title}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6 space-y-4">
              <div>
                <h3 className="text-base font-bold text-[#0F172A]">
                  {selectedPillarObj.title}
                </h3>
                <p className="text-xs text-[#64748B]">{selectedPillarObj.subtitle}</p>
              </div>
              <ul className="space-y-2.5">
                {selectedPillarObj.keyPoints.map((pt, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2.5 text-xs text-[#0F172A] leading-relaxed"
                  >
                    <CheckCircle2 className="h-4 w-4 text-[#4C1D95] shrink-0 mt-0.5" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
              <div className="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#4C1D95]">
                  Qué hacer para optimizar este rubro
                </p>
                <p className="mt-1 text-xs font-medium text-[#2E1065] leading-relaxed">
                  {selectedPillarObj.howToOptimize}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* GUARDIA PAYWALL ESTRICTO PARA PLAN GRATUITO */}
      {isCurrentAppLocked && (
        <div className="tc-crystal-card relative rounded-3xl p-6 sm:p-8 overflow-hidden">
          <div className="rounded-2xl border border-[#DDD6FE] bg-white p-6 sm:p-8 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2E1065] via-[#4C1D95] to-[#6D28D9] text-white shadow-md">
              <Lock className="h-6 w-6" />
            </div>
            <h3 className="text-lg sm:text-xl font-bold text-[#0F172A]">
              Herramientas Inteligentes · Prueba Gratuita 7 Días o Plan Premium
            </h3>
            <p className="text-xs sm:text-sm text-[#334155] max-w-xl mx-auto leading-relaxed">
              Activa tu Prueba de 7 Días o Plan Premium por <strong>$5.000 COP/mes</strong> o <strong>$50.000 COP/año</strong> para desbloquear las 5 Herramientas Inteligentes paso a paso.
            </p>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              {onUpgrade && (
                <button
                  type="button"
                  onClick={onUpgrade}
                  className="tc-btn-3d inline-flex items-center gap-2 rounded-xl px-5 py-3 text-xs font-bold text-white min-h-[44px]"
                >
                  <Crown className="h-4 w-4" />
                  <span>Ir a Suscripción y Planes ($5.000/mes)</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveApp('gallery')}
                className="tc-btn-3d-secondary inline-flex items-center gap-2 rounded-xl px-5 py-3 text-xs font-bold min-h-[44px]"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Volver a Herramientas</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* WORKSPACE INDEPENDIENTE EN MODO ENFOQUE PARA LA HERRAMIENTA ACTIVA */}
      {!isCurrentAppLocked && activeApp !== 'gallery' && (
        <div className="space-y-6">
          {/* Propósito y Nota Profesional obligatoria en todas las herramientas */}
          {activeAppMeta && (
            <div className="tc-crystal-card rounded-2xl p-5 space-y-3">
              <div className="space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#4C1D95]">
                  ¿Para qué sirve esta herramienta y cómo te ayuda?
                </p>
                <p className="text-xs sm:text-[13px] text-[#0F172A] leading-relaxed">
                  {activeAppMeta.purposeAndHelp}
                </p>
              </div>
              <div className="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-4 py-3 text-xs text-[#334155] leading-relaxed">
                <strong className="text-[#2E1065]">Nota Profesional:</strong> Esta herramienta es una guía tributaria inteligente diseñada con rigor normativo para orientarte en tus decisiones, pero{' '}
                <strong className="text-[#4C1D95]">no reemplaza la revisión de un Contador Público Certificado</strong>. Es posible optimizar aún más tu declaración mediante una asesoría personalizada con nuestro equipo.
              </div>
            </div>
          )}

          {/* Barra común de herramienta independiente (excepto Verificador que ya tiene su stepper propio) */}
          {activeApp !== 'verificador_renta' && activeAppMeta && (
            <div className="tc-crystal-card rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg border border-[#DDD6FE] bg-[#F5F3FF] px-2.5 py-1 text-[11px] font-bold text-[#4C1D95]">
                    {activeAppMeta.shortName}
                  </span>
                  <span className="font-tabular text-xs font-bold text-[#4C1D95]">
                    {getCurrentToolStep(activeApp) >= activeAppMeta.totalQuestions
                      ? 'Resultado completado (100%)'
                      : `Pregunta ${getCurrentToolStep(activeApp) + 1} de ${activeAppMeta.totalQuestions} · ${activeToolProgressPct}%`}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowQuickGuide((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:border-[#6D28D9]/50"
                  >
                    <HelpCircle className="h-3.5 w-3.5 text-[#4C1D95]" />
                    <span>{showQuickGuide ? 'Ocultar Guía Rápida' : 'Guía Rápida'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyReport()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:border-[#6D28D9]/50"
                  >
                    <Copy className="h-3.5 w-3.5 text-[#6D28D9]" />
                    <span>Copiar Reporte</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadToolTxt}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:border-[#6D28D9]/50"
                  >
                    <Download className="h-3.5 w-3.5 text-[#4C1D95]" />
                    <span>Descargar TXT</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetCurrentApp}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-bold text-[#64748B] hover:text-[#0F172A]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reiniciar Cálculo</span>
                  </button>
                </div>
              </div>

              <div className="h-2 w-full rounded-lg bg-[#F5F3FF] overflow-hidden">
                <div
                  className="h-full rounded-lg bg-gradient-to-r from-[#2E1065] via-[#6D28D9] to-[#8B5CF6] transition-all duration-500"
                  style={{ width: `${Math.max(10, activeToolProgressPct)}%` }}
                />
              </div>

              {copiedMsg && (
                <p className="text-xs font-semibold text-[#4C1D95]">{copiedMsg}</p>
              )}

              {showQuickGuide && (
                <div className="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] p-4 space-y-1.5 text-xs text-[#0F172A]">
                  <p className="font-bold text-[#4C1D95]">
                    Guía Rápida · ¿Cómo usar {activeAppMeta.title}?
                  </p>
                  {activeAppMeta.quickGuideSteps.map((stepTxt, i) => (
                    <p key={i} className="text-[#334155]">
                      {stepTxt}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Verificador inteligente ¿Debo declarar renta? */}
          {activeApp === 'verificador_renta' && (
            <ShouldIDeclarePage
              selectedTaxYear={selectedTaxYear}
              globalTaxYears={globalTaxYears}
              taxCalendars={taxCalendars}
              fiscalProfile={fiscalProfile}
              appConfig={appConfig}
              onSaveDiagnostic={onSaveDiagnostic || (() => {})}
              onAddRentaToCalendar={onAddRentaToCalendar || (() => {})}
              onOpenContact={onOpenContact}
              embedded
            />
          )}

          {/* HERRAMIENTA 2: RADAR DE RESIDENCIA FISCAL (ART. 10 E.T.) - ASISTENTE 1 PREGUNTA A LA VEZ */}
          {activeApp === 'residencia' && (() => {
            const step = getCurrentToolStep('residencia');
            const totalQ = 4;
            return (
              <div className="rounded-3xl border border-[#E2E8F0] bg-white p-6 sm:p-8 shadow-xs space-y-6">
                {step === 0 && (
                  <div className="space-y-5 max-w-2xl">
                    <span className="inline-block rounded-lg bg-[#F4EEFF] px-3 py-1 text-[11px] font-bold text-[#5b21b6]">
                      Pregunta 1 de {totalQ} · Permanencia física (Art. 10 E.T.)
                    </span>
                    <h2 className="text-xl font-bold text-[#0F172A]">
                      ¿Cuántos días estuviste en Colombia dentro de un periodo de 365 días?
                    </h2>
                    <p className="text-xs text-[#475569] leading-relaxed">
                      Si permaneces más de 183 días calendario (continuos o discontinuos), eres Residente Fiscal en Colombia aunque vivas o trabajes en el exterior.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {[
                        { label: 'Todo el año (365 días)', val: 365 },
                        { label: 'Más de 6 meses (200 días)', val: 200 },
                        { label: 'Menos de 183 días (60 días)', val: 60 },
                      ].map((opt) => (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() => setDaysInColombia365(opt.val)}
                          className={`rounded-xl border p-3.5 text-left text-xs font-bold transition-colors ${
                            daysInColombia365 === opt.val
                              ? 'border-[#5b21b6] bg-[#F4EEFF] text-[#5b21b6]'
                              : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#FAF9FE]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#0F172A] mb-1">
                        O escribe los días exactos (0 a 366):
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={366}
                        value={daysInColombia365}
                        onChange={(e) =>
                          setDaysInColombia365(Math.max(0, Math.min(366, Number(e.target.value) || 0)))
                        }
                        className="font-tabular w-48 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-sm font-bold text-[#0F172A]"
                      />
                    </div>
                  </div>
                )}

                {step === 1 && (
                  <div className="space-y-5 max-w-2xl">
                    <span className="inline-block rounded-lg bg-[#F4EEFF] px-3 py-1 text-[11px] font-bold text-[#5b21b6]">
                      Pregunta 2 de {totalQ} · Vínculos familiares y económicos (Art. 10 E.T.)
                    </span>
                    <h2 className="text-xl font-bold text-[#0F172A]">
                      ¿Cuáles de estos vínculos con Colombia se cumplieron durante el año?
                    </h2>
                    <p className="text-xs text-[#475569] leading-relaxed">
                      Incluso si vives en el exterior, puedes mantener residencia fiscal si tu núcleo familiar o la mayoría de tus ingresos y bienes siguen en Colombia.
                    </p>
                    <div className="space-y-3">
                      {[
                        {
                          checked: familyInColombia,
                          toggle: () => setFamilyInColombia((v) => !v),
                          title: 'Cónyuge o hijos dependientes residentes en Colombia',
                          desc: 'Tu pareja o hijos menores/estudiantes viven en territorio colombiano.',
                        },
                        {
                          checked: incomeInColombiaPct50,
                          toggle: () => setIncomeInColombiaPct50((v) => !v),
                          title: '50% o más de mis ingresos provienen de Colombia',
                          desc: 'Salarios, arriendos, dividendos u honorarios pagados en Colombia.',
                        },
                        {
                          checked: assetsInColombiaPct50,
                          toggle: () => setAssetsInColombiaPct50((v) => !v),
                          title: '50% o más de mi patrimonio está ubicado o administrado en Colombia',
                          desc: 'Inmuebles, cuentas bancarias, CDT o inversiones en el país.',
                        },
                      ].map((item, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={item.toggle}
                          className={`w-full rounded-2xl border p-4 text-left flex items-start gap-3 transition-all ${
                            item.checked
                              ? 'border-[#6D28D9] bg-[#F5F3FF]'
                              : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
                          }`}
                        >
                          <span
                            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                              item.checked
                                ? 'border-[#4C1D95] bg-[#4C1D95] text-white'
                                : 'border-[#CBD5E1] bg-white'
                            }`}
                          >
                            {item.checked && <Check className="h-3.5 w-3.5" />}
                          </span>
                          <div>
                            <p className="text-xs font-bold text-[#0F172A]">{item.title}</p>
                            <p className="text-[11px] text-[#334155] mt-0.5">{item.desc}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {step === 2 && (
                  <div className="space-y-5 max-w-2xl">
                    <span className="inline-block rounded-lg bg-[#F5F3FF] px-3 py-1 text-[11px] font-bold text-[#4C1D95]">
                      Pregunta 3 de {totalQ} · Patrimonio e Ingresos en Colombia
                    </span>
                    <h2 className="text-xl font-bold text-[#0F172A]">
                      ¿Cuál fue tu patrimonio bruto y tus ingresos totales en el año?
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <CopCurrencyInput
                        label="Patrimonio bruto a 31 de diciembre"
                        value={resPatrimonioCop}
                        onChange={setResPatrimonioCop}
                        helper="Suma de inmuebles, vehículos y saldos bancarios sin restar deudas."
                        example="$180.000.000 COP por apartamento y ahorros"
                      />
                      <CopCurrencyInput
                        label="Ingresos brutos totales en el año"
                        value={resIngresosCop}
                        onChange={setResIngresosCop}
                        helper="Total de salarios, honorarios o arriendos percibidos."
                        example="$82.000.000 COP anuales (~$6,8M/mes)"
                      />
                    </div>
                  </div>
                )}

                {step === 3 && (
                  <div className="space-y-5 max-w-2xl">
                    <span className="inline-block rounded-lg bg-[#F5F3FF] px-3 py-1 text-[11px] font-bold text-[#4C1D95]">
                      Pregunta 4 de {totalQ} · Movimientos y consumos bancarios
                    </span>
                    <h2 className="text-xl font-bold text-[#0F172A]">
                      ¿Cuánto sumaron tus tarjetas, compras y consignaciones del año?
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <CopCurrencyInput
                        label="Tarjeta de crédito"
                        value={resTarjetaCop}
                        onChange={setResTarjetaCop}
                        example="$24.000.000 COP"
                      />
                      <CopCurrencyInput
                        label="Compras y consumos"
                        value={resComprasCop}
                        onChange={setResComprasCop}
                        example="$40.000.000 COP"
                      />
                      <CopCurrencyInput
                        label="Consignaciones e inversiones"
                        value={resConsignacionesCop}
                        onChange={setResConsignacionesCop}
                        example="$75.000.000 COP"
                      />
                    </div>
                  </div>
                )}

                {step >= totalQ && (
                  <div className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`rounded-xl px-3.5 py-1.5 text-xs font-bold ${
                          residenceResult.isFiscalResident
                            ? 'bg-[#2E1065] text-white'
                            : 'bg-[#F5F3FF] border border-[#DDD6FE] text-[#4C1D95]'
                        }`}
                      >
                        {residenceResult.isFiscalResident ? 'Residente Fiscal en Colombia' : 'No Residente Fiscal'}
                      </span>
                      <span className="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-3.5 py-1.5 text-xs font-bold text-[#4C1D95]">
                        {residenceResult.recommendedForm}
                      </span>
                    </div>

                    <h3 className="text-xl font-bold text-[#0F172A]">
                      {residenceResult.headlineVerdict}
                    </h3>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-2">
                        <p className="font-bold text-[#4C1D95]">
                          {residenceResult.isFiscalResident
                            ? '¿Por qué SÍ eres Residente Fiscal? (Art. 10 E.T.)'
                            : '¿Por qué NO eres Residente Fiscal? (Art. 10 E.T.)'}
                        </p>
                        {residenceResult.residenceReasons.length === 0 ? (
                          <p className="text-[#334155]">
                            No superaste los 183 días en Colombia ni mantienes vínculos económicos/familiares del Art. 10 E.T. Solo tributas sobre bienes o ingresos de fuente nacional como Persona Natural no residente fiscal en Colombia.
                          </p>
                        ) : (
                          <ul className="space-y-1.5 text-[#0F172A]">
                            {residenceResult.residenceReasons.map((r, i) => (
                              <li key={i} className="flex items-start gap-2">
                                <CheckCircle2 className="h-4 w-4 text-[#6D28D9] shrink-0 mt-0.5" />
                                <span>{r}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                        <p className="text-[11px] text-[#64748B] pt-1 border-t border-[#E2E8F0]">
                          <strong>Parágrafo 2 Art. 10 E.T.:</strong> Si eres nacional colombiano y ≥50% de tus ingresos o activos provienen del país donde vives en el exterior, puedes acreditar no residencia con certificado oficial.
                        </p>
                      </div>

                      <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF]/60 p-4 space-y-2">
                        <p className="font-bold text-[#4C1D95]">
                          Pasos siguientes recomendados · AG {selectedTaxYear} (UVT {formatCOP(uvtValue)})
                        </p>
                        <ul className="space-y-1.5 text-[#0F172A]">
                          <li>1. Verifica si superaste alguno de los 5 topes ({residenceResult.exceededThresholds.length} superados).</li>
                          <li>2. Prepara certificados bancarios, laborales y de retenciones antes del vencimiento DIAN.</li>
                          <li>3. Guarda este diagnóstico en Mis Declaraciones y valida con nuestro Contador Certificado.</li>
                        </ul>
                      </div>
                    </div>

                    {userRentaDeadline && (
                      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-wider text-[#4C1D95]">
                            Tu vencimiento DIAN ({userRentaDeadline.lastDigitsGroup})
                          </p>
                          <p className="mt-0.5 text-sm font-bold text-[#0F172A]">
                            {userRentaDeadline.formattedDate} · {userRentaDeadline.formCode}
                          </p>
                        </div>
                        <span className="font-tabular rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-1.5 text-xs font-extrabold text-[#4C1D95] shrink-0">
                          {(userRentaDeadline.daysRemainingRaw ?? userRentaDeadline.daysRemaining) < 0
                            ? `Vencida hace ${Math.abs(userRentaDeadline.daysRemainingRaw ?? 0)}d`
                            : `Faltan ${userRentaDeadline.daysRemaining} días`}
                        </span>
                      </div>
                    )}

                    {(onSaveDiagnostic || onAddRentaToCalendar) && (
                      <div className="flex flex-wrap gap-2">
                        {onSaveDiagnostic && (
                          <button
                            type="button"
                            onClick={() => {
                              onSaveDiagnostic(selectedTaxYear, {
                                year: selectedTaxYear,
                                evaluatedAt: new Date().toISOString(),
                                obligated: residenceResult.obligatedToDeclare,
                                exceededLabels: residenceResult.exceededThresholds,
                                valuesCop: {
                                  patrimonio: resPatrimonioCop,
                                  ingresos: resIngresosCop,
                                  tarjeta: resTarjetaCop,
                                  compras: resComprasCop,
                                  consignaciones: resConsignacionesCop,
                                },
                              });
                              setApp2SavedMsg(`Diagnóstico guardado en Mis Declaraciones (${selectedTaxYear}).`);
                            }}
                            className="tc-btn-3d inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white"
                          >
                            <FolderCheck className="h-3.5 w-3.5" />
                            <span>Guardar en Mis Declaraciones</span>
                          </button>
                        )}
                        {onAddRentaToCalendar && residenceResult.obligatedToDeclare && (
                          <button
                            type="button"
                            onClick={() => {
                              onAddRentaToCalendar();
                              setApp2SavedMsg('Obligación de Renta agregada a tu calendario.');
                            }}
                            className="tc-btn-3d-secondary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
                          >
                            <CalendarPlus className="h-3.5 w-3.5" />
                            <span>Agregar a Mi Calendario</span>
                          </button>
                        )}
                      </div>
                    )}

                    {app2SavedMsg && (
                      <p className="rounded-xl bg-[#F5F3FF] border border-[#DDD6FE] px-3 py-2 text-xs font-semibold text-[#4C1D95]">
                        {app2SavedMsg}
                      </p>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E2E8F0]">
                  <button
                    type="button"
                    disabled={step === 0}
                    onClick={() => setToolStep('residencia', step - 1, totalQ)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs font-bold text-[#0F172A] disabled:opacity-40"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>{step >= totalQ ? 'Revisar respuestas' : 'Anterior'}</span>
                  </button>
                  {step < totalQ && (
                    <button
                      type="button"
                      onClick={() => setToolStep('residencia', step + 1, totalQ)}
                      className="tc-btn-3d inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-bold text-white"
                    >
                      <span>{step === totalQ - 1 ? 'Ver mi diagnóstico' : 'Siguiente pregunta'}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })()}

          {/* HERRAMIENTA 3: OPTIMIZADOR DE DEPENDIENTES Y DEDUCCIONES (1 PREGUNTA A LA VEZ) */}
          {activeApp === 'optimizador' && (() => {
            const step = getCurrentToolStep('optimizador');
            const totalQ = 5;
            return (
              <div className="tc-crystal-card rounded-3xl p-6 sm:p-8 space-y-6">
                {step === 0 && (
                  <div className="space-y-5 max-w-2xl">
                    <span className="inline-block rounded-lg bg-[#F5F3FF] px-3 py-1 text-[11px] font-bold text-[#4C1D95]">
                      Pregunta 1 de {totalQ} · Ley 2388/2025 & Art. 336-5 / 387 E.T.
                    </span>
                    <h2 className="text-xl font-bold text-[#0F172A]">
                      ¿Tienes hijos, cónyuge o familiares que dependan económicamente de ti?
                    </h2>
                    <p className="text-xs text-[#334155] leading-relaxed">
                      Cada dependiente (hasta 4) deduce 72 UVT ({formatCOP(72 * uvtValue)}) por fuera del límite del 40%, incluyendo hijos estudiantes hasta los 25 años (Ley 2388/2025).
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setHasEconomicDependants(true);
                          if (dependants3365Count === 0) setDependants3365Count(1);
                        }}
                        className={`rounded-2xl border p-4 text-left transition-all flex items-center justify-between ${
                          hasEconomicDependants
                            ? 'border-[#6D28D9] bg-[#F5F3FF]'
                            : 'border-[#E2E8F0] bg-white hover:border-[#8B5CF6]/45'
                        }`}
                      >
                        <div>
                          <p className="text-sm font-bold text-[#0F172A]">Sí, tengo dependientes</p>
                          <p className="text-xs text-[#334155] mt-0.5">Hijos, cónyuge, padres o hermanos.</p>
                        </div>
                        <CheckCircle2 className={`h-5 w-5 ${hasEconomicDependants ? 'text-[#4C1D95]' : 'text-[#CBD5E1]'}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setHasEconomicDependants(false);
                          setHasDependantArt387(false);
                        }}
                        className={`rounded-2xl border p-4 text-left transition-all flex items-center justify-between ${
                          !hasEconomicDependants
                            ? 'border-[#6D28D9] bg-[#F5F3FF]'
                            : 'border-[#E2E8F0] bg-white hover:border-[#8B5CF6]/45'
                        }`}
                      >
                        <div>
                          <p className="text-sm font-bold text-[#0F172A]">No tengo dependientes</p>
                          <p className="text-xs text-[#334155] mt-0.5">Optimiza con prepagada, vivienda y 1% FE.</p>
                        </div>
                        <CheckCircle2 className={`h-5 w-5 ${!hasEconomicDependants ? 'text-[#4C1D95]' : 'text-[#CBD5E1]'}`} />
                      </button>
                    </div>
                  </div>
                )}

                {step === 1 && (
                  <div className="space-y-5 max-w-3xl">
                    <span className="inline-block rounded-lg bg-[#F5F3FF] px-3 py-1 text-[11px] font-bold text-[#4C1D95]">
                      Pregunta 2 de {totalQ} · Detalle de dependientes familiares
                    </span>
                    <h2 className="text-xl font-bold text-[#0F172A]">
                      {hasEconomicDependants
                        ? 'Selecciona cuántos dependientes (1 a 4) y su parentesco'
                        : 'Confirmaste que no tienes dependientes: avanza al siguiente paso o activa uno aquí'}
                    </h2>
                    {hasEconomicDependants && (
                      <div className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                          {DEPENDANT_CATEGORIES.map((cat) => {
                            const checked = selectedDependantTypes.includes(cat.id);
                            return (
                              <button
                                key={cat.id}
                                type="button"
                                onClick={() => toggleDependantType(cat.id)}
                                className={`rounded-xl border p-3.5 text-left flex items-start gap-2.5 ${
                                  checked ? 'border-[#6D28D9] bg-[#F5F3FF]' : 'border-[#E2E8F0] bg-white'
                                }`}
                              >
                                <span
                                  className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                    checked ? 'border-[#4C1D95] bg-[#4C1D95] text-white' : 'border-[#CBD5E1]'
                                  }`}
                                >
                                  {checked && <Check className="h-3 w-3" />}
                                </span>
                                <div>
                                  <p className="text-xs font-bold text-[#0F172A]">{cat.title}</p>
                                  <p className="text-[11px] text-[#334155] mt-0.5">{cat.rule}</p>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                          <span className="text-xs font-bold text-[#0F172A]">Cantidad (Art. 336-5):</span>
                          {[1, 2, 3, 4].map((n) => (
                            <button
                              key={n}
                              type="button"
                              onClick={() => setDependants3365Count(n)}
                              className={`rounded-xl px-3.5 py-2 font-tabular text-xs font-bold border ${
                                dependants3365Count === n
                                  ? 'border-[#4C1D95] bg-[#4C1D95] text-white'
                                  : 'border-[#E2E8F0] bg-white text-[#0F172A]'
                              }`}
                            >
                              {n} {n === 4 ? 'o más' : ''}
                            </button>
                          ))}
                          <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-semibold text-[#0F172A] ml-auto">
                            <input
                              type="checkbox"
                              checked={hasDependantArt387}
                              onChange={(e) => setHasDependantArt387(e.target.checked)}
                              className="h-4 w-4 accent-[#4C1D95]"
                            />
                            <span>Incluir base 10% Art. 387 (máx. 384 UVT)</span>
                          </label>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {step === 2 && (
                  <div className="space-y-5 max-w-xl">
                    <span className="inline-block rounded-lg bg-[#F5F3FF] px-3 py-1 text-[11px] font-bold text-[#4C1D95]">
                      Pregunta 3 de {totalQ} · Ingresos laborales del año
                    </span>
                    <h2 className="text-xl font-bold text-[#0F172A]">
                      ¿Cuánto sumaron tus salarios o rentas de trabajo en el año?
                    </h2>
                    <CopCurrencyInput
                      label="Ingresos anuales por salarios, primas o honorarios"
                      value={annualLaborIncomeCop}
                      onChange={setAnnualLaborIncomeCop}
                      helper="Este monto define tu límite del 40% (máximo 1.340 UVT anuales) y la base del 10% Art. 387."
                      example="Un salario de $8.000.000/mes con primas equivale aprox. a $104.000.000 COP/año."
                    />
                  </div>
                )}

                {step === 3 && (
                  <div className="space-y-5 max-w-4xl">
                    <span className="inline-block rounded-lg border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-1 text-[11px] font-bold text-[#4C1D95]">
                      Pregunta 4 de {totalQ} · Salud, Vivienda, Educación y GMF (4x1000)
                    </span>
                    <h2 className="text-xl font-bold text-[#0F172A]">
                      ¿Pagaste medicina prepagada, intereses de vivienda, ICETEX o 4x1000?
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      <CopCurrencyInput
                        label="Medicina Prepagada / Póliza (máx 192 UVT)"
                        value={medicinaPrepagadaCop}
                        onChange={setMedicinaPrepagadaCop}
                        example="$3.600.000 COP anuales"
                      />
                      <CopCurrencyInput
                        label="Intereses Hipoteca / Leasing (máx 1.200 UVT)"
                        value={hipotecaInterestCop}
                        onChange={setHipotecaInterestCop}
                        example="$8.500.000 COP anuales"
                      />
                      <CopCurrencyInput
                        label="Intereses ICETEX (máx 100 UVT)"
                        value={icetexInterestCop}
                        onChange={setIcetexInterestCop}
                        example="$1.200.000 COP anuales"
                      />
                      <CopCurrencyInput
                        label="GMF / 4x1000 pagado (deducible 50%)"
                        value={gmfPaidCop}
                        onChange={setGmfPaidCop}
                        helper="Deduce el 50% certificado por tu banco (Art. 115 E.T.)."
                        example="$800.000 COP en el año"
                      />
                    </div>
                  </div>
                )}

                {step === 4 && (
                  <div className="space-y-5 max-w-xl">
                    <span className="inline-block rounded-lg border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-1 text-[11px] font-bold text-[#4C1D95]">
                      Pregunta 5 de {totalQ} · Beneficio fuera del límite 40%
                    </span>
                    <h2 className="text-xl font-bold text-[#0F172A]">
                      ¿Cuál fue el valor de tus compras con Factura Electrónica pagadas por banco/tarjeta?
                    </h2>
                    <CopCurrencyInput
                      label="Total compras año con Factura Electrónica a tu cédula"
                      value={electronicInvoicesPurchasesCop}
                      onChange={setElectronicInvoicesPurchasesCop}
                      helper="La DIAN deduce el 1% de estas compras (hasta 240 UVT) por fuera del tope del 40%, incluso si ya copaste tus otras deducciones."
                      example="Si compraste $24.000.000 COP con factura electrónica, deduces $240.000 adicionales."
                    />
                  </div>
                )}

                {step >= totalQ && (
                  <div className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#4C1D95]">
                          Resultado de Aprovechamiento Tributario
                        </p>
                        <h3 className="text-lg font-bold text-[#0F172A]">
                          Estás aprovechando el {optimizerResult.utilizationPct}% de tus cupos legales
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPinataBurstKey((k) => k + 1)}
                        className="tc-btn-3d-secondary inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold"
                      >
                        <PartyPopper className="h-3.5 w-3.5 text-[#6D28D9]" />
                        <span>Celebrar Ahorro</span>
                      </button>
                    </div>

                    <div className="h-3.5 w-full rounded-lg bg-[#E2E8F0] overflow-hidden">
                      <div
                        className="h-full rounded-lg bg-gradient-to-r from-[#2E1065] via-[#6D28D9] to-[#8B5CF6] transition-all duration-500"
                        style={{ width: `${optimizerResult.utilizationPct}%` }}
                      />
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
                      <div className="rounded-xl bg-white border border-[#E2E8F0] p-3">
                        <p className="text-[#64748B]">Exenta 25% (790 UVT)</p>
                        <p className="mt-1 font-tabular text-sm font-bold text-[#4C1D95]">
                          {formatCOP(optimizerResult.exenta25AppliedCop)}
                        </p>
                      </div>
                      <div className="rounded-xl bg-white border border-[#E2E8F0] p-3">
                        <p className="text-[#64748B]">50% GMF (4x1000)</p>
                        <p className="mt-1 font-tabular text-sm font-bold text-[#4C1D95]">
                          {formatCOP(Math.round(gmfPaidCop * 0.5))}
                        </p>
                      </div>
                      <div className="rounded-xl bg-white border border-[#E2E8F0] p-3">
                        <p className="text-[#64748B]">Dependientes Art. 336-5</p>
                        <p className="mt-1 font-tabular text-sm font-bold text-[#4C1D95]">
                          {formatCOP(extra3365Cop)}
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#F5F3FF] border border-[#DDD6FE] p-3">
                        <p className="text-[#4C1D95] font-semibold">Total Beneficios Aplicados</p>
                        <p className="mt-1 font-tabular text-sm font-extrabold text-[#2E1065]">
                          {formatCOP(optimizerResult.totalAppliedBenefitsCop)}
                        </p>
                      </div>
                      <div className="rounded-xl bg-white border border-[#DDD6FE] p-3">
                        <p className="text-[#6D28D9] font-bold">Dinero dejado en mesa</p>
                        <p className="mt-1 font-tabular text-sm font-extrabold text-[#2E1065]">
                          {formatCOP(optimizerResult.moneyLeftOnTableCop)}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-2">
                        <p className="font-bold text-[#4C1D95]">¿Por qué aplica este resultado?</p>
                        <p className="text-[#334155] leading-relaxed">
                          Combinamos la exención del 25% (hasta 790 UVT), tus deducciones dentro del tope del 40% ({formatCOP(prepagadaCapCop)} prepagada + {formatCOP(Math.round(gmfPaidCop * 0.5))} 50% GMF + {formatCOP(base387Cop)} dependiente Art. 387) y los beneficios fuera del 40%: dependientes Art. 336-5 ({formatCOP(extra3365Cop)}) + 1% Factura Electrónica ({formatCOP(optimizerResult.facturaElectronica1PctCop)}).
                        </p>
                      </div>
                      <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF]/60 p-4 space-y-2">
                        <p className="font-bold text-[#4C1D95]">Pasos siguientes antes del 31 de diciembre</p>
                        <ul className="space-y-1 text-[#0F172A]">
                          <li>1. Solicita los certificados de Medicina Prepagada, Hipoteca, ICETEX y GMF (4x1000) con corte a 31 de diciembre.</li>
                          <li>2. Reúne registros civiles o certificados escolares (hasta 25 años) para soportar dependientes.</li>
                          <li>3. Pide siempre Factura Electrónica a tu cédula pagando con tarjeta o transferencia.</li>
                        </ul>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E2E8F0]">
                  <button
                    type="button"
                    disabled={step === 0}
                    onClick={() => setToolStep('optimizador', step - 1, totalQ)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs font-bold text-[#0F172A] disabled:opacity-40"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>{step >= totalQ ? 'Revisar respuestas' : 'Anterior'}</span>
                  </button>
                  {step < totalQ && (
                    <button
                      type="button"
                      onClick={() => setToolStep('optimizador', step + 1, totalQ)}
                      className="tc-btn-3d inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-bold text-white"
                    >
                      <span>{step === totalQ - 1 ? 'Ver optimización y ahorro' : 'Siguiente pregunta'}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })()}

          {/* HERRAMIENTA 4: DIAGNÓSTICO TRIBUTARIO INTEGRAL POR PERFIL (8 PERFILES) */}
          {activeApp === 'diagnostico_ia' && (() => {
            const step = getCurrentToolStep('diagnostico_ia');
            const totalQ = 4;
            const selectedProfileObj =
              DIAG_ROLE_PROFILES.find((p) => p.id === diagRoleProfile) || DIAG_ROLE_PROFILES[0];
            return (
              <div className="tc-crystal-card rounded-3xl p-6 sm:p-8 space-y-6">
                {step === 0 && (
                  <div className="space-y-5">
                    <span className="inline-block rounded-lg bg-[#F5F3FF] px-3 py-1 text-[11px] font-bold text-[#4C1D95]">
                      Pregunta 1 de {totalQ} · Perfiles tributarios combinables en Colombia
                    </span>
                    <h2 className="text-xl font-bold text-[#0F172A]">
                      Selecciona tu perfil principal o combina varios perfiles de ingresos
                    </h2>
                    <p className="text-xs text-[#334155]">
                      Puedes activar más de uno si, por ejemplo, eres Asalariado y además Independiente o Rentista de Capital.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      {DIAG_ROLE_PROFILES.map((roleItem) => {
                        const isChecked = diagCombinedProfiles.includes(roleItem.id);
                        return (
                          <button
                            key={roleItem.id}
                            type="button"
                            onClick={() => {
                              setDiagCombinedProfiles((prev) => {
                                const exists = prev.includes(roleItem.id);
                                const next = exists
                                  ? prev.length > 1
                                    ? prev.filter((x) => x !== roleItem.id)
                                    : prev
                                  : [...prev, roleItem.id];
                                setDiagRoleProfile(next[0]);
                                return next;
                              });
                            }}
                            className={`rounded-2xl border p-4 text-left transition-all ${
                              isChecked
                                ? 'border-[#6D28D9] bg-[#F5F3FF] text-[#2E1065]'
                                : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F8FAFC]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-sm font-bold">{roleItem.label}</p>
                              {isChecked && (
                                <Check className="h-4 w-4 shrink-0 text-[#4C1D95]" />
                              )}
                            </div>
                            <p className="text-[11px] text-[#64748B] mt-1">{roleItem.desc}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {step === 1 && (
                  <div className="space-y-5 max-w-xl">
                    <span className="inline-block rounded-lg bg-[#F5F3FF] px-3 py-1 text-[11px] font-bold text-[#4C1D95]">
                      Pregunta 2 de {totalQ} · Ingresos brutos anuales
                    </span>
                    <h2 className="text-xl font-bold text-[#0F172A]">
                      ¿Cuánto sumaron tus ingresos brutos totales en el año?
                    </h2>
                    <CopCurrencyInput
                      label="Ingresos brutos totales anuales"
                      value={diagGrossIncomeCop}
                      onChange={setDiagGrossIncomeCop}
                      example="$96.000.000 COP ($8.000.000 mensuales)"
                    />
                  </div>
                )}

                {step === 2 && (
                  <div className="space-y-5 max-w-xl">
                    <span className="inline-block rounded-lg bg-[#F5F3FF] px-3 py-1 text-[11px] font-bold text-[#4C1D95]">
                      Pregunta 3 de {totalQ} · Seguridad Social (INCRNGO)
                    </span>
                    <h2 className="text-xl font-bold text-[#0F172A]">
                      ¿Cuánto pagaste por aportes a Salud y Pensión obligatoria en el año?
                    </h2>
                    <CopCurrencyInput
                      label="Aportes anuales a Salud + Pensión"
                      value={diagIbcPaidCop}
                      onChange={setDiagIbcPaidCop}
                      helper="Si eres independiente, la ley exige cotizar mínimo sobre el 40% de tus ingresos netos."
                      example="$11.500.000 COP anuales"
                    />
                  </div>
                )}

                {step === 3 && (
                  <div className="space-y-5 max-w-xl">
                    <span className="inline-block rounded-lg bg-[#F5F3FF] px-3 py-1 text-[11px] font-bold text-[#4C1D95]">
                      Pregunta 4 de {totalQ} · Costos procedentes Art. 107 E.T.
                    </span>
                    <h2 className="text-xl font-bold text-[#0F172A]">
                      ¿Cuánto suman tus costos y gastos reales con Factura Electrónica (si aplica)?
                    </h2>
                    <CopCurrencyInput
                      label="Costos y gastos con causalidad (Art. 107 E.T.)"
                      value={diagOperationalCostsCop}
                      onChange={setDiagOperationalCostsCop}
                      helper="Para independientes/comerciantes compara costos Art. 107 vs 25%. Para Fuerzas Armadas, Profesores Universitarios y Pensionados se aplican las exenciones especiales del Art. 206 E.T."
                      example="$28.000.000 COP en equipos, arriendos y software"
                    />
                  </div>
                )}

                {step >= totalQ && (
                  <div className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-xl bg-[#F5F3FF] border border-[#DDD6FE] px-3 py-1.5 text-xs font-bold text-[#4C1D95]">
                        {diagComparison.recommendedForm}
                      </span>
                      <span className="font-tabular rounded-xl bg-[#F5F3FF] px-3 py-1.5 text-xs font-bold text-[#2E1065]">
                        IBC 40% Ref: {formatCOP(diagComparison.minimumIbcAnnual)}/año
                      </span>
                    </div>

                    <h3 className="text-lg font-bold text-[#0F172A]">
                      Estrategia Óptima ({diagCombinedProfiles.map((id) => DIAG_ROLE_PROFILES.find((p) => p.id === id)?.label || id).join(' + ')}): {diagComparison.recommendedStrategy}
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
                        <p className="text-[#64748B]">Base gravable con Exención Especial / 25%</p>
                        <p className="mt-1 font-tabular text-lg font-bold text-[#4C1D95]">
                          {formatCOP(diagComparison.baseWith25)}
                        </p>
                        <p className="text-[11px] text-[#64748B] mt-0.5">
                          Alivio aplicado: {formatCOP(diagComparison.applied25Option)}
                        </p>
                      </div>
                      <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF]/60 p-4">
                        <p className="text-[#4C1D95] font-semibold">Base gravable con Costos Art. 107</p>
                        <p className="mt-1 font-tabular text-lg font-bold text-[#2E1065]">
                          {formatCOP(diagComparison.baseWithCosts)}
                        </p>
                        <p className="text-[11px] text-[#64748B] mt-0.5">
                          Diferencia base: {formatCOP(diagComparison.taxSavingsWinnerCop)}
                        </p>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-[#DDD6FE] bg-white p-4 space-y-1.5 text-xs">
                      <p className="font-bold text-[#4C1D95]">
                        Régimen de Cesantías aplicable (Ley 50 / FOMAG / Caja Honor / FNA)
                      </p>
                      <p className="text-[#0F172A] leading-relaxed">
                        {diagComparison.cesantiasRegime}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-2 text-xs">
                      <p className="font-bold text-[#4C1D95]">
                        Fundamento legal para {selectedProfileObj.label}
                      </p>
                      <p className="text-[#0F172A] font-medium leading-relaxed">
                        {selectedProfileObj.legalNote}
                      </p>
                      <p className="text-[#334155] leading-relaxed">
                        {diagOperationalCostsCop > diagComparison.applied25Option &&
                        (diagRoleProfile === 'independiente_honorarios' ||
                          diagRoleProfile === 'comerciante' ||
                          diagRoleProfile === 'rentista_capital')
                          ? `Tus costos soportados (${formatCOP(diagOperationalCostsCop)}) superan tu exención/alivio base (${formatCOP(diagComparison.applied25Option)}), reduciendo más tu renta líquida gravable.`
                          : `El esquema de exención (${formatCOP(diagComparison.applied25Option)}) protege tu base gravable con menor carga probatoria que acumular soportes Art. 107 E.T.`}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={diagAiLoading}
                      onClick={() => void handleRunIntegralDiagIa()}
                      className="tc-btn-3d inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-xs font-bold text-white disabled:opacity-60"
                    >
                      {diagAiLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                      <span>Ampliar diagnóstico comparativo con IA</span>
                    </button>

                    {diagAiError && (
                      <p className="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-2 text-xs font-semibold text-[#2E1065]">
                        {diagAiError}
                      </p>
                    )}

                    {diagAiResult && (
                      <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF]/60 p-4 space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#4C1D95]">Análisis IA TRIBUTCALEND</span>
                          <span className="rounded-lg bg-white border border-[#DDD6FE] px-2.5 py-0.5 font-bold text-[#2E1065]">
                            {diagAiResult.optimizationScoreLabel}
                          </span>
                        </div>
                        <p className="text-[#0F172A] leading-relaxed">{diagAiResult.executiveSummary}</p>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E2E8F0]">
                  <button
                    type="button"
                    disabled={step === 0}
                    onClick={() => setToolStep('diagnostico_ia', step - 1, totalQ)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs font-bold text-[#0F172A] disabled:opacity-40"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>{step >= totalQ ? 'Revisar respuestas' : 'Anterior'}</span>
                  </button>
                  {step < totalQ && (
                    <button
                      type="button"
                      onClick={() => setToolStep('diagnostico_ia', step + 1, totalQ)}
                      className="tc-btn-3d inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-bold text-white"
                    >
                      <span>{step === totalQ - 1 ? 'Ver diagnóstico comparativo' : 'Siguiente pregunta'}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })()}

          {/* HERRAMIENTA 5: SEMÁFORO DE RIESGOS Y SANCIONES DIAN (2026 VS PROY. 2027) */}
          {activeApp === 'sanciones' && (() => {
            const step = getCurrentToolStep('sanciones');
            const totalQ = 4;
            const activeMinSanctionCop = dynamicSanctionCopForYear;
            const uvtFor2026 =
              masterTaxParams.uvtHistory3Years.find((h) => h.year === 2026)?.uvtValue ??
              (masterTaxParams.filingCalendarYear === 2026
                ? masterTaxParams.uvtFilingValue
                : UVT_2026);
            const uvtFor2027 =
              masterTaxParams.uvtHistory3Years.find((h) => h.year === 2027)?.uvtValue ??
              (masterTaxParams.filingCalendarYear === 2027
                ? masterTaxParams.uvtFilingValue
                : UVT_2027_PROJ);
            const minSanc2026 =
              Math.round((masterTaxParams.minSanctionUvt * uvtFor2026) / 1000) * 1000;
            const minSanc2027 =
              Math.round((masterTaxParams.minSanctionUvt * uvtFor2027) / 1000) * 1000;
            return (
              <div className="space-y-6">
                <div className="tc-crystal-card rounded-3xl p-6 sm:p-8 space-y-6">
                  {step === 0 && (
                    <div className="space-y-5 max-w-2xl">
                      <span className="inline-block rounded-lg bg-[#F5F3FF] px-3 py-1 text-[11px] font-bold text-[#2E1065]">
                        Pregunta 1 de {totalQ} · Año sancionatorio y escenario DIAN
                      </span>
                      <div className="space-y-2">
                        <p className="text-xs font-bold text-[#0F172A]">
                          Selecciona el año de liquidación de la sanción (Art. 639 E.T. · {masterTaxParams.minSanctionUvt} UVT):
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <button
                            type="button"
                            onClick={() => setSanctionYear(2026)}
                            className={`rounded-2xl border p-3.5 text-left transition-all ${
                              sanctionYear === 2026
                                ? 'border-[#6D28D9] bg-[#F5F3FF] text-[#2E1065]'
                                : 'border-[#E2E8F0] bg-white text-[#0F172A]'
                            }`}
                          >
                            <p className="text-xs font-bold">2026 · UVT {formatCOP(uvtFor2026)}</p>
                            <p className="text-[11px] text-[#64748B] mt-0.5 font-tabular">
                              Sanción mínima {masterTaxParams.minSanctionUvt} UVT: {formatCOP(minSanc2026)} COP
                            </p>
                          </button>
                          <button
                            type="button"
                            onClick={() => setSanctionYear(2027)}
                            className={`rounded-2xl border p-3.5 text-left transition-all ${
                              sanctionYear === 2027
                                ? 'border-[#6D28D9] bg-[#F5F3FF] text-[#2E1065]'
                                : 'border-[#E2E8F0] bg-white text-[#0F172A]'
                            }`}
                          >
                            <p className="text-xs font-bold">2027 · UVT {formatCOP(uvtFor2027)}</p>
                            <p className="text-[11px] text-[#64748B] mt-0.5 font-tabular">
                              Sanción mínima {masterTaxParams.minSanctionUvt} UVT: {formatCOP(minSanc2027)} COP
                            </p>
                          </button>
                        </div>
                      </div>
                      <h2 className="text-xl font-bold text-[#0F172A]">
                        ¿En qué situación se encuentra tu declaración ante la DIAN?
                      </h2>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {(
                          [
                            { id: 'extemporaneidad_voluntaria', label: 'Presentación tardía voluntaria', desc: 'Art. 641 · 5% por mes o fracción de retraso' },
                            { id: 'extemporaneidad_emplazamiento', label: 'Con emplazamiento previo DIAN', desc: 'Art. 642 · 10% por mes o fracción' },
                            { id: 'omision_no_declarar', label: 'Resolución por no declarar', desc: 'Art. 643 · 20% consignaciones o ingresos' },
                            { id: 'correccion_voluntaria', label: 'Corrección aumentando impuesto', desc: 'Art. 644 · 10% sobre el mayor valor' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setSanctionScenario(opt.id)}
                            className={`rounded-2xl border p-4 text-left transition-all ${
                              sanctionScenario === opt.id
                                ? 'border-[#4C1D95] bg-[#F5F3FF]'
                                : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
                            }`}
                          >
                            <p className="text-xs font-bold text-[#0F172A]">{opt.label}</p>
                            <p className="text-[11px] text-[#64748B] mt-0.5">{opt.desc}</p>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {step === 1 && (
                    <div className="space-y-5 max-w-xl">
                      <span className="inline-block rounded-lg bg-[#F5F3FF] px-3 py-1 text-[11px] font-bold text-[#2E1065]">
                        Pregunta 2 de {totalQ} · Días de retraso calendario
                      </span>
                      <h2 className="text-xl font-bold text-[#0F172A]">
                        ¿Cuántos días calendario han pasado desde la fecha límite DIAN?
                      </h2>
                      <input
                        type="number"
                        min={0}
                        max={1800}
                        value={sanctionDaysLate}
                        onChange={(e) => setSanctionDaysLate(Math.max(0, Number(e.target.value) || 0))}
                        className="font-tabular w-48 rounded-xl border border-[#E2E8F0] px-4 py-2.5 text-sm font-bold text-[#0F172A]"
                      />
                      <p className="text-xs text-[#334155]">
                        Ejemplo: 1 día tarde ya cuenta como 1 mes/fracción y activa como mínimo la sanción de 10 UVT ({formatCOP(activeMinSanctionCop)} COP en {sanctionYear}).
                      </p>
                    </div>
                  )}

                  {step === 2 && (
                    <div className="space-y-5 max-w-3xl">
                      <span className="inline-block rounded-lg bg-[#F5F3FF] px-3 py-1 text-[11px] font-bold text-[#2E1065]">
                        Pregunta 3 de {totalQ} · Base de cálculo tributaria
                      </span>
                      <h2 className="text-xl font-bold text-[#0F172A]">
                        Ingresa el impuesto a cargo y tus ingresos o consignaciones del año
                      </h2>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <CopCurrencyInput
                          label="Impuesto a cargo estimado"
                          value={sanctionTaxPayableCop}
                          onChange={setSanctionTaxPayableCop}
                          example="$2.500.000 COP"
                        />
                        <CopCurrencyInput
                          label="Ingresos brutos (si $0 impuesto)"
                          value={sanctionGrossIncomeCop}
                          onChange={setSanctionGrossIncomeCop}
                          example="$85.000.000 COP"
                        />
                        <CopCurrencyInput
                          label="Consignaciones bancarias (Art. 643)"
                          value={sanctionDepositsCop}
                          onChange={setSanctionDepositsCop}
                          example="$90.000.000 COP"
                        />
                      </div>
                    </div>
                  )}

                  {step === 3 && (
                    <div className="space-y-5 max-w-2xl">
                      <span className="inline-block rounded-lg border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-1 text-[11px] font-bold text-[#4C1D95]">
                        Pregunta 4 de {totalQ} · Principio de favorabilidad (Art. 640 E.T.)
                      </span>
                      <h2 className="text-xl font-bold text-[#0F172A]">
                        ¿Cuál escenario de reducción aplica según tu historial ante la DIAN?
                      </h2>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <button
                          type="button"
                          onClick={() => setSanctionArt640Factor(0.5)}
                          className={`rounded-2xl border p-4 text-left text-xs font-bold transition-all ${
                            sanctionArt640Factor === 0.5
                              ? 'border-[#6D28D9] bg-[#F5F3FF] text-[#2E1065]'
                              : 'border-[#E2E8F0] bg-white text-[#0F172A]'
                          }`}
                        >
                          Reducir al 50% (Primera vez en 2 años · Art. 640 Num. 1/3)
                        </button>
                        <button
                          type="button"
                          onClick={() => setSanctionArt640Factor(0.75)}
                          className={`rounded-2xl border p-4 text-left text-xs font-bold transition-all ${
                            sanctionArt640Factor === 0.75
                              ? 'border-[#4C1D95] bg-[#F5F3FF] text-[#4C1D95]'
                              : 'border-[#E2E8F0] bg-white text-[#0F172A]'
                          }`}
                        >
                          Reducir al 75% (Misma falta último año · Art. 640 Num. 2)
                        </button>
                        <button
                          type="button"
                          onClick={() => setSanctionArt640Factor(1)}
                          className={`rounded-2xl border p-4 text-left text-xs font-bold transition-all ${
                            sanctionArt640Factor === 1
                              ? 'border-[#2E1065] bg-[#2E1065] text-white'
                              : 'border-[#E2E8F0] bg-white text-[#0F172A]'
                          }`}
                        >
                          Sin reducción (Tarifa plena 100%)
                        </button>
                      </div>
                      <p className="text-[11px] text-[#64748B]">
                        Nota Art. 639 E.T.: La sanción reducida nunca puede quedar por debajo de 10 UVT (<strong>$523.740 → $524.000 COP en 2026</strong> o <strong>$556.730 → $557.000 COP proyección 2027</strong>).
                      </p>
                      <div>
                        <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                          Tasa interés moratorio EA (%)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={60}
                          step={0.5}
                          value={sanctionRatePct}
                          onChange={(e) => setSanctionRatePct(Math.max(0, Number(e.target.value) || 0))}
                          className="font-tabular w-36 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-bold text-[#0F172A]"
                        />
                      </div>
                    </div>
                  )}

                  {step >= totalQ && (
                    <div className="space-y-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-lg font-bold text-[#0F172A]">
                          Estimación de Sanción + Intereses Moratorios DIAN
                        </h3>
                        <span
                          className={`rounded-lg px-3 py-1 text-xs font-bold uppercase ${
                            sanctionCalcResult.riskLevel === 'rojo'
                              ? 'bg-[#2E1065] text-white'
                              : sanctionCalcResult.riskLevel === 'amarillo'
                                ? 'bg-[#4C1D95] text-white'
                                : 'bg-[#F5F3FF] border border-[#DDD6FE] text-[#4C1D95]'
                          }`}
                        >
                          Nivel de alerta {sanctionCalcResult.riskLevel}
                        </span>
                      </div>

                      <div className="divide-y divide-[#E2E8F0] rounded-2xl bg-white border border-[#E2E8F0] px-4 text-xs">
                        <div className="py-2.5 flex justify-between">
                          <span className="text-[#64748B]">Meses o fracción de retraso</span>
                          <span className="font-tabular font-bold text-[#0F172A]">
                            {sanctionCalcResult.monthsOrFractionLate} mes(es)
                          </span>
                        </div>
                        <div className="py-2.5 flex justify-between">
                          <span className="text-[#64748B]">
                            Factor aplicado (Art. 640 E.T. · Piso 10 UVT {formatCOP(sanctionCalcResult.minimumSanctionUsedCop)})
                          </span>
                          <span className="font-tabular font-bold text-[#4C1D95]">
                            {Math.round(sanctionArt640Factor * 100)}%
                          </span>
                        </div>
                        <div className="py-2.5 flex justify-between">
                          <span className="text-[#64748B]">Sanción liquidada (con piso 10 UVT)</span>
                          <span className="font-tabular font-bold text-[#2E1065]">
                            {formatCOP(sanctionCalcResult.finalSanctionCop)}
                          </span>
                        </div>
                        <div className="py-2.5 flex justify-between">
                          <span className="text-[#64748B]">Intereses moratorios diarios estimados</span>
                          <span className="font-tabular font-bold text-[#4C1D95]">
                            {formatCOP(sanctionCalcResult.moratoriumInterestCop)}
                          </span>
                        </div>
                        <div className="py-3 flex justify-between font-bold text-sm">
                          <span className="text-[#0F172A]">Costo extra total por atraso</span>
                          <span className="font-tabular text-[#2E1065]">
                            {formatCOP(sanctionCalcResult.totalEstimatedCostCop)}
                          </span>
                        </div>
                      </div>

                      <p className="rounded-xl bg-[#F5F3FF] border border-[#DDD6FE] p-4 text-xs text-[#2E1065] leading-relaxed">
                        {sanctionCalcResult.explanation}
                      </p>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {DIAN_SANCTIONS_TABLE.map((sanction) => (
                          <div
                            key={sanction.article}
                            className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="rounded-md bg-[#4C1D95] px-2 py-0.5 text-[10px] font-bold text-white">
                                {sanction.article}
                              </span>
                              <span className="font-tabular text-[11px] font-bold text-[#2E1065]">
                                Mínimo: {sanction.minimumPenalty}
                              </span>
                            </div>
                            <h4 className="text-xs font-bold text-[#0F172A]">{sanction.concept}</h4>
                            <p className="text-[11px] text-[#64748B]">{sanction.rateOrRule}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E2E8F0]">
                    <button
                      type="button"
                      disabled={step === 0}
                      onClick={() => setToolStep('sanciones', step - 1, totalQ)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs font-bold text-[#0F172A] disabled:opacity-40"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>{step >= totalQ ? 'Revisar respuestas' : 'Anterior'}</span>
                    </button>
                    {step < totalQ && (
                      <button
                        type="button"
                        onClick={() => setToolStep('sanciones', step + 1, totalQ)}
                        className="tc-btn-3d inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-bold text-white"
                      >
                        <span>{step === totalQ - 1 ? 'Calcular sanción DIAN' : 'Siguiente pregunta'}</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* CTA de Siguiente Paso con Contador Certificado (Plan Elaboración Completa + Cita Única) */}
          <div className="tc-crystal-card rounded-2xl border-[#DDD6FE] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-wider text-[#4C1D95]">
                Siguiente paso recomendado · Acompañamiento TRIBUTCALEND
              </p>
              <h3 className="text-sm sm:text-base font-bold text-[#0F172A]">
                ¿Quieres que elaboremos tu Declaración de Renta completa en 24h con revisión previa?
              </h3>
              <p className="text-xs text-[#334155] max-w-2xl leading-relaxed">
                El Plan Elaboración Completa ({formatCOP(rentaPrepPriceCop)} COP pago único) incluye entrega en 24h tras recibir soportes, borrador previo para tu aprobación, soporte WhatsApp/Email y Factura Electrónica. También puedes agendar Cita Única ({formatCOP(singleAppointmentPriceCop)} COP).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  onOpenContact(
                    `Plan Elaboración Completa Declaración de Renta (${formatCOP(rentaPrepPriceCop)} COP)`
                  )
                }
                className="tc-btn-3d min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold text-white whitespace-nowrap"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>Elaboración Completa ({formatCOP(rentaPrepPriceCop)})</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenContact(
                    `Cita Única con Contador Certificado (${formatCOP(singleAppointmentPriceCop)} COP)`
                  )
                }
                className="tc-btn-3d-secondary min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold whitespace-nowrap"
              >
                <PhoneCall className="h-4 w-4 text-[#6D28D9]" />
                <span>Cita Única ({formatCOP(singleAppointmentPriceCop)})</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
   MÓDULO INDEPENDIENTE: ASISTENTE TRIBUTARIO DIDU IA FLAGSHIP
   ============================================================================ */

interface AsistenteTributarioIaPageProps {
  fiscalProfile: FiscalProfile;
  selectedTaxYear: TaxYear;
  globalTaxYears: GlobalTaxYearConfig[];
  taxCalendars?: TaxCalendarTable[];
  aiKnowledge: AiKnowledgeEntry[];
  appConfig?: AppGlobalConfig;
  isPremium?: boolean;
  isTrialActive?: boolean;
  prefillQuery?: string;
  onClearPrefillQuery?: () => void;
  onUpgrade?: () => void;
  onOpenContact: (escalationSummary?: string) => void;
}

export function AsistenteTributarioIaPage(props: AsistenteTributarioIaPageProps) {
  return <DiduFlagshipAssistant {...props} />;
}

/* ============================================================================
   HERRAMIENTA PROGRESIVA PASO A PASO "¿DEBO DECLARAR RENTA?"
   ============================================================================ */

type ThresholdKey =
  | 'patrimonio'
  | 'ingresos'
  | 'tarjeta'
  | 'compras'
  | 'consignaciones';

interface ThresholdSpec {
  key: ThresholdKey;
  shortLabel: string;
  questionPrompt: string;
  title: string;
  uvtLabel: string;
  maxSliderMultiplier: number;
  helper: string;
  icon: typeof Landmark;
}

const THRESHOLDS_PN: ThresholdSpec[] = [
  {
    key: 'patrimonio',
    shortLabel: 'Patrimonio',
    questionPrompt:
      '¿Cuál fue tu patrimonio bruto al término del año gravable anterior?',
    title: 'Patrimonio bruto al término del año gravable anterior',
    uvtLabel: '4.500 UVT',
    maxSliderMultiplier: 1.5,
    helper:
      'Incluye bienes inmuebles, vehículos, saldos bancarios, inversiones y CDTs a 31 de diciembre sin descontar deudas.',
    icon: Landmark,
  },
  {
    key: 'ingresos',
    shortLabel: 'Ingresos',
    questionPrompt:
      '¿Cuánto sumaron tus ingresos totales durante el ejercicio gravable?',
    title: 'Ingresos totales del respectivo ejercicio gravable',
    uvtLabel: '1.400 UVT',
    maxSliderMultiplier: 1.8,
    helper:
      'Suma salarios, prestaciones, honorarios, arriendos, rendimientos financieros u otros ingresos ordinarios recibidos.',
    icon: Coins,
  },
  {
    key: 'tarjeta',
    shortLabel: 'Tarjeta',
    questionPrompt:
      '¿Cuál fue el monto de tus consumos mediante tarjeta de crédito?',
    title: 'Consumos mediante tarjeta de crédito',
    uvtLabel: '1.400 UVT',
    maxSliderMultiplier: 1.6,
    helper:
      'Total de compras, suscripciones y avances cargados a tus tarjetas de crédito nacionales o del exterior en el año.',
    icon: CreditCard,
  },
  {
    key: 'compras',
    shortLabel: 'Compras',
    questionPrompt:
      '¿Cuál fue el valor total de tus compras y consumos en el año?',
    title: 'Valor total de compras y consumos',
    uvtLabel: '1.400 UVT',
    maxSliderMultiplier: 1.6,
    helper:
      'Adquisiciones de bienes y servicios facturados a tu nombre (electrónicas o POS) independientemente del medio de pago.',
    icon: ShoppingBag,
  },
  {
    key: 'consignaciones',
    shortLabel: 'Consignaciones',
    questionPrompt:
      '¿Cuánto acumularon tus consignaciones bancarias, depósitos o inversiones?',
    title: 'Consignaciones bancarias, depósitos o inversiones financieras',
    uvtLabel: '1.400 UVT',
    maxSliderMultiplier: 1.8,
    helper:
      'Valor total acumulado que ingresó a tus cuentas de ahorro, corrientes, billeteras digitales o inversiones financieras.',
    icon: Wallet,
  },
];

interface ConsultationRun {
  id: string;
  runNumber: number;
  year: number;
  evaluatedAtISO: string;
  obligated: boolean;
  maxPct: number;
  exceededCount: number;
  values: Record<ThresholdKey, number>;
}

interface ShouldIDeclarePageProps {
  selectedTaxYear: TaxYear;
  globalTaxYears: GlobalTaxYearConfig[];
  taxCalendars?: TaxCalendarTable[];
  fiscalProfile?: FiscalProfile;
  appConfig?: AppGlobalConfig;
  onSaveDiagnostic: (
    year: TaxYear,
    diagnostic: ThresholdDiagnosticSaved
  ) => void;
  onAddRentaToCalendar: () => void;
  onOpenContact: (prefillTopic?: string) => void;
  embedded?: boolean;
}

export function ShouldIDeclarePage({
  selectedTaxYear,
  globalTaxYears,
  taxCalendars = [],
  fiscalProfile,
  appConfig,
  onSaveDiagnostic,
  onAddRentaToCalendar,
  onOpenContact,
  embedded = false,
}: ShouldIDeclarePageProps) {
  const activeConfigs =
    globalTaxYears.length > 0 ? globalTaxYears : DEFAULT_GLOBAL_TAX_YEARS;
  const rentaPrepPriceCop = appConfig?.rentaPrepPriceCop ?? 220000;
  const singleAppointmentPriceCop = appConfig?.singleAppointmentPriceCop ?? 75000;

  const [evalYear, setEvalYear] = useState<number>(() => {
    const found = activeConfigs.find((c) => c.year === selectedTaxYear);
    return found ? found.year : activeConfigs[0].year;
  });

  useEffect(() => {
    if (activeConfigs.some((c) => c.year === selectedTaxYear)) {
      setEvalYear(selectedTaxYear);
    }
  }, [selectedTaxYear, activeConfigs]);

  const currentYearConfig =
    activeConfigs.find((c) => c.year === evalYear) || activeConfigs[0];

  const [values, setValues] = useState<Record<ThresholdKey, number>>({
    patrimonio: 0,
    ingresos: 0,
    tarjeta: 0,
    compras: 0,
    consignaciones: 0,
  });

  const [answeredSteps, setAnsweredSteps] = useState<
    Record<ThresholdKey, boolean>
  >({
    patrimonio: false,
    ingresos: false,
    tarjeta: false,
    compras: false,
    consignaciones: false,
  });

  const [selectedSubProfiles, setSelectedSubProfiles] = useState<TaxpayerSubProfile[]>(() =>
    fiscalProfile?.subProfiles && fiscalProfile.subProfiles.length > 0
      ? fiscalProfile.subProfiles
      : ['asalariado']
  );
  const [currentStepIdx, setCurrentStepIdx] = useState(0);
  const [showVerdict, setShowVerdict] = useState(false);
  const [pinataBurstKey, setPinataBurstKey] = useState(0);
  const [consultationsHistory, setConsultationsHistory] = useState<
    ConsultationRun[]
  >([]);
  const [activeRunNumber, setActiveRunNumber] = useState<number>(1);
  const [savedFeedback, setSavedFeedback] = useState<string | null>(null);
  const [calendarFeedback, setCalendarFeedback] = useState<string | null>(null);

  const SUBPROFILE_OPTIONS: { id: TaxpayerSubProfile; label: string; tip: string }[] = [
    {
      id: 'asalariado',
      label: 'Asalariado',
      tip: 'Optimiza F220 con cesantías exentas Art. 206 Num. 4, 25% laboral y dependientes Art. 336-5.',
    },
    {
      id: 'independiente',
      label: 'Independiente / Servicios',
      tip: 'Compara 25% renta exenta vs costos reales Art. 107 E.T. bancarizados y descuenta PILA como INCRNGO.',
    },
    {
      id: 'comerciante',
      label: 'Comerciante',
      tip: 'Vigila consignaciones 1.400 UVT, exige Factura Electrónica / Documento Soporte y evalúa conveniencia RST.',
    },
    {
      id: 'pensionado',
      label: 'Pensionado',
      tip: 'Mesadas pensionales exentas hasta 1.000 UVT mensuales (Art. 206 Num. 5 E.T.) sin consumir cupo 40%.',
    },
    {
      id: 'rentista_capital',
      label: 'Rentista de Capital',
      tip: 'Descuenta predial, administración, reparaciones de arriendos y componente inflacionario bancario.',
    },
  ];

  const toggleSubProfile = (id: TaxpayerSubProfile) => {
    setSelectedSubProfiles((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((x) => x !== id) : prev;
      }
      return [...prev, id];
    });
  };

  const masterTax = useMemo(
    () => resolveMasterTaxParameters(appConfig, globalTaxYears, taxCalendars),
    [appConfig, globalTaxYears, taxCalendars]
  );

  const dynamicThresholdSpecs = useMemo(
    () =>
      THRESHOLDS_PN.map((spec) => ({
        ...spec,
        uvtLabel: `${masterTax.thresholds[spec.key].uvtCount.toLocaleString('es-CO')} UVT`,
      })),
    [masterTax.thresholds]
  );

  const effectiveEvalUvt = useMemo(() => {
    if (evalYear === masterTax.taxableYear) return masterTax.uvtTaxableValue;
    if (evalYear === masterTax.filingCalendarYear) return masterTax.uvtFilingValue;
    const histMatch = masterTax.uvtHistory3Years.find((h) => h.year === evalYear);
    if (histMatch?.uvtValue) return histMatch.uvtValue;
    return currentYearConfig.uvtValue;
  }, [evalYear, masterTax, currentYearConfig.uvtValue]);

  const limitByKey: Record<ThresholdKey, number> = useMemo(
    () => ({
      patrimonio: Math.round(masterTax.thresholds.patrimonio.uvtCount * effectiveEvalUvt),
      ingresos: Math.round(masterTax.thresholds.ingresos.uvtCount * effectiveEvalUvt),
      tarjeta: Math.round(masterTax.thresholds.tarjeta.uvtCount * effectiveEvalUvt),
      compras: Math.round(masterTax.thresholds.compras.uvtCount * effectiveEvalUvt),
      consignaciones: Math.round(masterTax.thresholds.consignaciones.uvtCount * effectiveEvalUvt),
    }),
    [masterTax.thresholds, effectiveEvalUvt]
  );

  const evaluation = useMemo(() => {
    const items = dynamicThresholdSpecs.map((spec) => {
      const limitCop = limitByKey[spec.key];
      const val = values[spec.key];
      const pct = Math.round((val / limitCop) * 100);
      const exceeded = val >= limitCop;
      return {
        ...spec,
        limitCop,
        valueCop: val,
        pct,
        exceeded,
      };
    });

    const exceededItems = items.filter((i) => i.exceeded);
    const maxPct = Math.max(...items.map((i) => i.pct));
    return {
      items,
      exceededItems,
      obligated: exceededItems.length > 0,
      maxPct,
    };
  }, [values, limitByKey, dynamicThresholdSpecs]);

  const activeSpec = dynamicThresholdSpecs[currentStepIdx];
  const activeLimit = limitByKey[activeSpec.key];
  const activeValue = values[activeSpec.key];
  const activePct = Math.round((activeValue / activeLimit) * 100);
  const activeExceeded = activeValue >= activeLimit;
  const isCurrentAnswered = answeredSteps[activeSpec.key];
  const maxSlider = Math.round(activeLimit * activeSpec.maxSliderMultiplier);
  const StepIcon = activeSpec.icon;

  const totalAnsweredCount = THRESHOLDS_PN.filter(
    (s) => answeredSteps[s.key]
  ).length;
  const wizardProgressPct = showVerdict
    ? 100
    : Math.round((totalAnsweredCount / THRESHOLDS_PN.length) * 100);

  const handleQuickAnswer = (amountCop: number) => {
    setValues((prev) => ({ ...prev, [activeSpec.key]: amountCop }));
    setAnsweredSteps((prev) => ({ ...prev, [activeSpec.key]: true }));
  };

  const handleCustomAmountChange = (amountCop: number) => {
    setValues((prev) => ({ ...prev, [activeSpec.key]: amountCop }));
    setAnsweredSteps((prev) => ({ ...prev, [activeSpec.key]: true }));
  };

  const handleContinueNext = () => {
    if (!isCurrentAnswered) return;
    scrollToTopSmooth();
    if (currentStepIdx < THRESHOLDS_PN.length - 1) {
      setCurrentStepIdx((prev) => prev + 1);
    } else {
      const nextNum = consultationsHistory.length + 1;
      const run: ConsultationRun = {
        id: `run-${Date.now()}`,
        runNumber: nextNum,
        year: currentYearConfig.year,
        evaluatedAtISO: new Date().toISOString(),
        obligated: evaluation.obligated,
        maxPct: evaluation.maxPct,
        exceededCount: evaluation.exceededItems.length,
        values: { ...values },
      };
      setConsultationsHistory((prev) => [run, ...prev].slice(0, 20));
      setActiveRunNumber(nextNum);
      setShowVerdict(true);
      setPinataBurstKey((k) => k + 1);
    }
  };

  const handleStartNewConsultation = () => {
    scrollToTopSmooth();
    setValues({
      patrimonio: 0,
      ingresos: 0,
      tarjeta: 0,
      compras: 0,
      consignaciones: 0,
    });
    setAnsweredSteps({
      patrimonio: false,
      ingresos: false,
      tarjeta: false,
      compras: false,
      consignaciones: false,
    });
    setCurrentStepIdx(0);
    setShowVerdict(false);
    setSavedFeedback(null);
    setCalendarFeedback(null);
  };

  const handleLoadHistoricalRun = (run: ConsultationRun) => {
    scrollToTopSmooth();
    setEvalYear(run.year);
    setValues({ ...run.values });
    setAnsweredSteps({
      patrimonio: true,
      ingresos: true,
      tarjeta: true,
      compras: true,
      consignaciones: true,
    });
    setActiveRunNumber(run.runNumber);
    setShowVerdict(true);
    setSavedFeedback(null);
    setCalendarFeedback(null);
    setPinataBurstKey((k) => k + 1);
  };

  const handleSaveToFolder = () => {
    const payload: ThresholdDiagnosticSaved = {
      year: currentYearConfig.year,
      evaluatedAt: new Date().toISOString(),
      obligated: evaluation.obligated,
      exceededLabels: evaluation.exceededItems.map((i) => i.title),
      valuesCop: { ...values },
    };
    onSaveDiagnostic(currentYearConfig.year, payload);
    setSavedFeedback(
      `Diagnóstico guardado en tu Carpeta Año Gravable ${currentYearConfig.year}.`
    );
  };

  const handleDownloadReport = () => {
    const lines = [
      `TRIBUTCALEND - Diagnóstico Paso a Paso ¿Debo declarar? (Año ${currentYearConfig.year})`,
      `${currentYearConfig.uvtNote}`,
      `Resultado: ${evaluation.obligated ? 'SÍ estás obligado a declarar' : 'NO estás obligado según los valores ingresados'}`,
      '',
      ...evaluation.items.map(
        (i) =>
          `- ${i.title}: ${formatCOP(i.valueCop)} / Tope ${formatCOP(i.limitCop)} (${i.uvtLabel}) -> ${i.pct}% ${i.exceeded ? '[SUPERADO]' : '[OK]'}`
      ),
    ];
    const blob = new Blob([lines.join('\n')], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `diagnostico-renta-${currentYearConfig.year}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const ringRadius = 42;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringFillRatio = Math.min(100, Math.max(0, activePct)) / 100;
  const ringStrokeOffset = ringCircumference * (1 - ringFillRatio);

  const userRentaDeadline = useMemo(() => {
    if (!fiscalProfile) return null;
    const list = calculateDianDeadlines(
      fiscalProfile,
      currentYearConfig.year as TaxYear,
      new Date(),
      taxCalendars
    );
    return list.find((d) => d.category === 'renta') || list[0] || null;
  }, [fiscalProfile, currentYearConfig.year, taxCalendars]);

  return (
    <div className="space-y-6">
      <PinataConfetti burstKey={pinataBurstKey} />

      {!embedded && (
        <div className="space-y-4">
          <div className="relative overflow-hidden rounded-3xl border border-[#7C3AED]/40 bg-gradient-to-br from-[#2E1065] via-[#4C1D95] to-[#1D4ED8] p-6 sm:p-7 text-white shadow-[0_24px_48px_-20px_rgba(46,16,101,0.58)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/25 px-3 py-1 text-[11px] font-extrabold tracking-wide text-white backdrop-blur-xs">
                  <Sparkles className="h-3.5 w-3.5 text-[#6EE7B7]" />
                  <span>Dictamen Fiscal IA · Topes {currentYearConfig.year}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#10B981] px-3 py-1 text-[11px] font-extrabold text-white shadow-xs">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Premium pago: 1ra gratis/año · Gratis/Prueba: $5.000 COP</span>
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black text-white tc-heading-balance tracking-tight">
                ¿Debo declarar renta en {currentYearConfig.year}?
              </h1>
              <p className="text-xs sm:text-sm text-[#EDE9FE] max-w-2xl leading-relaxed">
                {currentYearConfig.uvtNote} Evalúa los 5 topes oficiales paso a paso con gráficas vivas en tiempo real y recibe un veredicto claro en segundos.
              </p>
            </div>

            {activeConfigs.length > 1 && (
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white border border-[#E2E8F0] shrink-0">
                {activeConfigs.map((cfg) => (
                  <button
                    key={cfg.year}
                    type="button"
                    onClick={() => {
                      setEvalYear(cfg.year);
                      setSavedFeedback(null);
                    }}
                    className={`px-3.5 py-2 rounded-lg font-tabular text-xs font-bold transition-colors ${
                      currentYearConfig.year === cfg.year
                        ? 'bg-[#4C1D95] text-white shadow-sm'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    {cfg.year}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="tc-crystal-card rounded-2xl p-5 space-y-2.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#4C1D95]">
              ¿Para qué sirve esta herramienta y cómo te ayuda?
            </p>
            <p className="text-xs text-[#0F172A] leading-relaxed">
              {TOOLBOX_APPS_CATALOG[0]?.purposeAndHelp}
            </p>
            <div className="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-4 py-3 text-xs text-[#334155] leading-relaxed">
              <strong className="text-[#2E1065]">Nota Profesional:</strong> Esta herramienta es una guía tributaria inteligente diseñada con rigor normativo para orientarte en tus decisiones, pero{' '}
              <strong className="text-[#4C1D95]">no reemplaza la revisión de un Contador Público Certificado</strong>. Es posible optimizar aún más tu declaración mediante una asesoría personalizada con nuestro equipo.
            </div>
          </div>
        </div>
      )}

      {/* Stepper de progreso + Perfiles Combinados */}
      <div className="tc-crystal-card rounded-2xl p-5 space-y-4">
        <div className="space-y-2 border-b border-[#E2E8F0] pb-3.5">
          <p className="text-[11px] font-bold text-[#4C1D95]">
            Tus perfiles económicos actuales (selecciona uno o varios para personalizar tu estrategia):
          </p>
          <div className="flex flex-wrap gap-1.5">
            {SUBPROFILE_OPTIONS.map((sp) => {
              const active = selectedSubProfiles.includes(sp.id);
              return (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => toggleSubProfile(sp.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-bold transition-colors min-h-[34px] ${
                    active
                      ? 'border-[#4C1D95] bg-[#4C1D95] text-white'
                      : 'border-[#E2E8F0] bg-white text-[#334155] hover:border-[#6D28D9]/45'
                  }`}
                >
                  {active && <Check className="h-3 w-3 text-[#DDD6FE]" />}
                  <span>{sp.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-bold text-[#0F172A]">
            {showVerdict
              ? 'Evaluación completada (5 de 5 topes respondidos)'
              : `Pregunta ${currentStepIdx + 1} de ${THRESHOLDS_PN.length} · ${activeSpec.shortLabel}`}
          </span>
          <div className="flex items-center gap-3">
            {embedded && activeConfigs.length > 1 && (
              <div className="flex items-center gap-1">
                {activeConfigs.map((cfg) => (
                  <button
                    key={cfg.year}
                    type="button"
                    onClick={() => setEvalYear(cfg.year)}
                    className={`rounded-lg px-2.5 py-1 font-tabular text-[11px] font-bold ${
                      currentYearConfig.year === cfg.year
                        ? 'bg-[#4C1D95] text-white'
                        : 'bg-[#F8FAFC] text-[#64748B]'
                    }`}
                  >
                    {cfg.year}
                  </button>
                ))}
              </div>
            )}
            <span className="font-tabular text-xs font-bold text-[#4C1D95]">
              {wizardProgressPct}% completado
            </span>
          </div>
        </div>

        <div className="h-2.5 w-full rounded-full bg-[#EDE9FE] overflow-hidden shadow-inner">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#4C1D95] via-[#2563EB] to-[#10B981] transition-all duration-500"
            style={{ width: `${Math.max(8, wizardProgressPct)}%` }}
          />
        </div>

        <div className="grid grid-cols-5 gap-2">
          {THRESHOLDS_PN.map((step, idx) => {
            const answered = answeredSteps[step.key];
            const isCurrent = !showVerdict && idx === currentStepIdx;
            const prevAllAnswered =
              idx === 0 ||
              THRESHOLDS_PN.slice(0, idx).every((prev) => answeredSteps[prev.key]);
            const canJump = prevAllAnswered;
            const exceeded = values[step.key] >= limitByKey[step.key];

            return (
              <button
                key={step.key}
                type="button"
                disabled={!canJump}
                onClick={() => {
                  if (!canJump) return;
                  setShowVerdict(false);
                  setCurrentStepIdx(idx);
                }}
                className={`rounded-xl border px-2.5 py-2 text-left transition-all flex items-center gap-2 ${
                  isCurrent
                    ? 'border-[#6D28D9] bg-[#F5F3FF] text-[#2E1065] shadow-sm'
                    : answered
                      ? exceeded
                        ? 'border-[#4C1D95] bg-[#2E1065] text-white'
                        : 'border-[#DDD6FE] bg-[#F5F3FF]/70 text-[#4C1D95]'
                      : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]/70 cursor-not-allowed'
                }`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg font-tabular text-[11px] font-bold ${
                    isCurrent
                      ? 'bg-[#4C1D95] text-white'
                      : answered
                        ? exceeded
                          ? 'bg-white text-[#2E1065]'
                          : 'bg-[#6D28D9] text-white'
                        : 'bg-white border border-[#E2E8F0] text-[#64748B]'
                  }`}
                >
                  {!canJump ? (
                    <Lock className="h-3 w-3" />
                  ) : answered ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    idx + 1
                  )}
                </span>
                <span className="hidden sm:inline text-[11px] font-bold truncate">
                  {step.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {!showVerdict ? (
        <div
          key={activeSpec.key}
          className="animate-tc-step-enter tc-crystal-card rounded-3xl border-[#DDD6FE] p-6 sm:p-8 space-y-6"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-8 space-y-3">
              <div className="inline-flex items-center gap-2 rounded-xl bg-[#F5F3FF] px-3 py-1.5 text-xs font-bold text-[#4C1D95]">
                <StepIcon className="h-4 w-4 text-[#6D28D9]" />
                <span>
                  Paso {currentStepIdx + 1} de {THRESHOLDS_PN.length} · Tope{' '}
                  {activeSpec.uvtLabel}: {formatCOP(activeLimit)}
                </span>
              </div>

              <h2 className="text-xl sm:text-2xl font-bold text-[#0F172A] leading-snug">
                {activeSpec.questionPrompt}
              </h2>

              <p className="text-xs text-[#334155] leading-relaxed max-w-2xl">
                {activeSpec.helper}
              </p>
            </div>

            <div className="lg:col-span-4 flex flex-col items-center justify-center rounded-2xl border border-[#C4B5FD] bg-gradient-to-br from-[#F5F3FF] via-white to-[#EFF6FF] p-5 shadow-xs">
              <div className="relative h-32 w-32 flex items-center justify-center">
                <svg className="h-32 w-32 -rotate-90 drop-shadow-sm" viewBox="0 0 100 100">
                  <defs>
                    <linearGradient id="detRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor={activeExceeded ? '#4C1D95' : '#2563EB'} />
                      <stop offset="100%" stopColor={activeExceeded ? '#DC2626' : '#10B981'} />
                    </linearGradient>
                  </defs>
                  <circle
                    cx="50"
                    cy="50"
                    r={ringRadius}
                    fill="none"
                    stroke="#EDE9FE"
                    strokeWidth="9.5"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r={ringRadius}
                    fill="none"
                    stroke="url(#detRingGrad)"
                    strokeWidth="9.5"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringStrokeOffset}
                    className="transition-all duration-500 ease-out"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span
                    className={`font-tabular text-2xl font-black ${
                      activeExceeded ? 'text-[#991B1B]' : 'text-[#1E3A8A]'
                    }`}
                  >
                    {activePct}%
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#4C1D95]">
                    del tope
                  </span>
                </div>
              </div>
              <span
                className={`mt-2.5 inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-extrabold ${
                  isCurrentAnswered
                    ? activeExceeded
                      ? 'bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]'
                      : 'bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]'
                    : 'bg-[#F5F3FF] text-[#4C1D95] border border-[#DDD6FE]'
                }`}
              >
                {isCurrentAnswered
                  ? activeExceeded
                    ? 'Supera el tope legal'
                    : 'Por debajo del tope'
                  : 'Selecciona o ajusta tu monto'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() =>
                handleQuickAnswer(Math.round((activeLimit * 0.45) / 100_000) * 100_000)
              }
              className={`rounded-2xl border p-4 text-left transition-all ${
                isCurrentAnswered && activeValue < activeLimit * 0.75
                  ? 'border-[#6D28D9] bg-[#F5F3FF] shadow-sm'
                  : 'border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#8B5CF6]/50'
              }`}
            >
              <p className="text-xs font-bold text-[#0F172A]">
                Claramente por debajo
              </p>
              <p className="mt-1 text-[11px] text-[#334155]">
                Estuvo muy lejos de {formatCOP(activeLimit)}
              </p>
            </button>

            <button
              type="button"
              onClick={() =>
                handleQuickAnswer(Math.round((activeLimit * 0.88) / 100_000) * 100_000)
              }
              className={`rounded-2xl border p-4 text-left transition-all ${
                isCurrentAnswered &&
                activeValue >= activeLimit * 0.75 &&
                activeValue < activeLimit
                  ? 'border-[#4C1D95] bg-[#F5F3FF] shadow-sm'
                  : 'border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#8B5CF6]/50'
              }`}
            >
              <p className="text-xs font-bold text-[#0F172A]">
                Cerca del límite (sin superarlo)
              </p>
              <p className="mt-1 text-[11px] text-[#334155]">
                Entre 75% y 99% del tope anual
              </p>
            </button>

            <button
              type="button"
              onClick={() => handleQuickAnswer(activeLimit + 2_000_000)}
              className={`rounded-2xl border p-4 text-left transition-all ${
                isCurrentAnswered && activeExceeded
                  ? 'border-[#2E1065] bg-[#F5F3FF] ring-2 ring-[#4C1D95]/20 shadow-sm'
                  : 'border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#8B5CF6]/50'
              }`}
            >
              <p className="text-xs font-bold text-[#0F172A]">
                Igual o superior al tope
              </p>
              <p className="mt-1 text-[11px] text-[#334155]">
                Alcanzó o superó {formatCOP(activeLimit)}
              </p>
            </button>
          </div>

          <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#0F172A]">
                Ajusta el valor exacto en pesos colombianos ($ COP)
              </span>
              <span className="font-tabular text-xs font-bold text-[#4C1D95]">
                Tope {currentYearConfig.year}: {formatCOP(activeLimit)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              <div className="sm:col-span-8">
                <input
                  type="range"
                  min={0}
                  max={maxSlider}
                  step={500_000}
                  value={Math.min(activeValue, maxSlider)}
                  onChange={(e) =>
                    handleCustomAmountChange(Number(e.target.value))
                  }
                  className="w-full accent-[#4C1D95]"
                />
                <div className="mt-1 flex justify-between font-tabular text-[10px] text-[#64748B]">
                  <span>$0</span>
                  <span>Tope: {formatCOP(activeLimit)}</span>
                  <span>{formatCOP(maxSlider)}</span>
                </div>
              </div>

              <div className="sm:col-span-4 space-y-1.5">
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#64748B]">
                    $
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={activeValue.toLocaleString('es-CO')}
                    onChange={(e) => {
                      const raw = Number(
                        e.target.value.replace(/[^0-9]/g, '')
                      );
                      handleCustomAmountChange(
                        Number.isFinite(raw) ? raw : 0
                      );
                    }}
                    className="w-full rounded-xl border border-[#E2E8F0] bg-white pl-7 pr-3 py-2.5 text-right font-tabular text-sm font-bold text-[#0F172A] focus:border-[#6D28D9] focus:outline-none"
                  />
                </div>
                <p className="text-right font-tabular text-[11px] font-semibold text-[#4C1D95]">
                  {formatCOP(activeValue)} COP · {(activeValue / (currentYearConfig.uvtValue || UVT_2025)).toFixed(0)} UVT
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              disabled={currentStepIdx === 0}
              onClick={() => setCurrentStepIdx((prev) => Math.max(0, prev - 1))}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs font-bold text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-40"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Anterior</span>
            </button>

            <div className="flex items-center gap-3">
              {!isCurrentAnswered && (
                <span className="text-[11px] font-semibold text-[#64748B]">
                  Responde este paso para desbloquear el siguiente
                </span>
              )}
              <button
                type="button"
                disabled={!isCurrentAnswered}
                onClick={handleContinueNext}
                className="tc-btn-3d inline-flex items-center gap-2 rounded-xl px-6 py-3 text-xs font-bold text-white disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <span>
                  {currentStepIdx < THRESHOLDS_PN.length - 1
                    ? 'Confirmar y siguiente pregunta'
                    : 'Confirmar y ver mi veredicto'}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="animate-tc-step-enter space-y-6">
          <section
            aria-label="Resultado oficial de declaración de renta"
            className={`relative overflow-hidden rounded-3xl border-2 p-6 sm:p-8 shadow-[0_24px_54px_-22px_rgba(46,16,101,0.38)] ${
              evaluation.obligated
                ? 'border-[#6D28D9] bg-gradient-to-br from-[#F5F3FF] via-white to-[#EFF6FF]'
                : 'border-[#10B981] bg-gradient-to-br from-[#ECFDF5] via-white to-[#F0F9FF]'
            }`}
          >
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-8 space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-wider shadow-xs ${
                      evaluation.obligated
                        ? 'bg-gradient-to-r from-[#2E1065] to-[#6D28D9] text-white'
                        : 'bg-gradient-to-r from-[#047857] to-[#10B981] text-white'
                    }`}
                  >
                    {evaluation.obligated ? (
                      <ShieldAlert className="h-3.5 w-3.5" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    )}
                    <span>Veredicto DIAN {currentYearConfig.year}</span>
                  </span>

                  <span className="rounded-full border border-[#C4B5FD] bg-white px-3 py-1 font-tabular text-[11px] font-bold text-[#4C1D95]">
                    Consulta #{activeRunNumber} · Ilimitadas en Premium
                  </span>

                  <button
                    type="button"
                    onClick={() => setPinataBurstKey((k) => k + 1)}
                    className="tc-btn-3d-secondary inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold"
                  >
                    <PartyPopper className="h-3.5 w-3.5 text-[#6D28D9]" />
                    <span>Efecto piñata</span>
                  </button>
                </div>

                <h2
                  className={`text-2xl sm:text-3xl font-black leading-tight ${
                    evaluation.obligated ? 'text-[#2E1065]' : 'text-[#065F46]'
                  }`}
                >
                  {evaluation.obligated
                    ? `SÍ estás obligado a declarar Renta en ${currentYearConfig.year}`
                    : `NO estás obligado a declarar Renta en ${currentYearConfig.year}`}
                </h2>

                <p className="text-xs sm:text-sm text-[#334155] leading-relaxed max-w-2xl">
                  {evaluation.obligated
                    ? `Superaste ${evaluation.exceededItems.length} de los 5 topes legales vigentes (${evaluation.exceededItems
                        .map(
                          (e) =>
                            `${e.shortLabel}: +${formatCOP(e.valueCop - e.limitCop)}`
                        )
                        .join(' · ')}). Presentar a tiempo evita sanciones y puedes reducir tu saldo aplicando deducciones legales.`
                    : `Ninguno de los 5 topes legales alcanzó el 100% según los montos evaluados. Conserva este resumen en tu Carpeta Año Gravable ${currentYearConfig.year} como soporte preventivo.`}
                </p>

                <div className="grid grid-cols-3 gap-3 pt-1">
                  <div className="rounded-2xl border border-[#E2E8F0] bg-white p-3.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
                      Topes superados
                    </p>
                    <p className="mt-1 font-tabular text-lg font-bold text-[#0F172A]">
                      {evaluation.exceededItems.length} de 5
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#E2E8F0] bg-white p-3.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
                      Exposición máxima
                    </p>
                    <p
                      className={`mt-1 font-tabular text-lg font-bold ${
                        evaluation.obligated ? 'text-[#2E1065]' : 'text-[#6D28D9]'
                      }`}
                    >
                      {evaluation.maxPct}%
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#E2E8F0] bg-white p-3.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
                      UVT referencia
                    </p>
                    <p className="mt-1 font-tabular text-lg font-bold text-[#0F172A]">
                      {formatCOP(currentYearConfig.uvtValue)}
                    </p>
                  </div>
                </div>

                {userRentaDeadline && (
                  <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#4C1D95]">
                        Vencimiento DIAN estimado (Dígitos {fiscalProfile?.lastNitDigits})
                      </p>
                      <p className="mt-0.5 text-sm font-bold text-[#0F172A]">
                        {userRentaDeadline.formattedDate} · {userRentaDeadline.formCode}
                      </p>
                    </div>
                    <span className="font-tabular rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-1.5 text-xs font-extrabold text-[#4C1D95]">
                      {(userRentaDeadline.daysRemainingRaw ?? userRentaDeadline.daysRemaining) < 0
                        ? `Vencida hace ${Math.abs(userRentaDeadline.daysRemainingRaw ?? 0)}d`
                        : `Faltan ${userRentaDeadline.daysRemaining} días`}
                    </span>
                  </div>
                )}

                {(savedFeedback || calendarFeedback) && (
                  <div className="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-4 py-2.5 text-xs font-bold text-[#4C1D95] flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-[#6D28D9] shrink-0" />
                    <span>{calendarFeedback || savedFeedback}</span>
                  </div>
                )}
              </div>

              <div className="lg:col-span-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                  <div>
                    <p className="text-[11px] font-bold text-[#64748B]">
                      Estado del diagnóstico
                    </p>
                    <p
                      className={`text-sm font-bold ${
                        evaluation.obligated ? 'text-[#2E1065]' : 'text-[#4C1D95]'
                      }`}
                    >
                      {evaluation.obligated
                        ? 'Obligación formal activa'
                        : 'Sin obligación por topes'}
                    </p>
                  </div>
                  <div
                    className={`flex h-11 w-11 items-center justify-center rounded-2xl border font-tabular text-sm font-bold bg-[#F5F3FF] ${
                      evaluation.obligated
                        ? 'border-[#4C1D95]/40 text-[#2E1065]'
                        : 'border-[#DDD6FE] text-[#4C1D95]'
                    }`}
                  >
                    <Gauge className="h-5 w-5" />
                  </div>
                </div>

                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={handleStartNewConsultation}
                    className="tc-btn-3d w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-bold text-white"
                  >
                    <PlusCircle className="h-4 w-4 text-[#DDD6FE]" />
                    <span>Realizar otra consulta</span>
                  </button>

                  {evaluation.obligated && (
                    <button
                      type="button"
                      onClick={() => {
                        onAddRentaToCalendar();
                        setCalendarFeedback(
                          'Obligación de Declaración de Renta activada en tu calendario.'
                        );
                      }}
                      className="tc-btn-3d-secondary w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold"
                    >
                      <CalendarPlus className="h-4 w-4" />
                      <span>Agregar vencimiento al calendario</span>
                    </button>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleSaveToFolder}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-2.5 text-[11px] font-bold text-[#4C1D95] hover:border-[#6D28D9]"
                    >
                      <FolderCheck className="h-3.5 w-3.5" />
                      <span>Guardar carpeta</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadReport}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2.5 text-[11px] font-bold text-[#0F172A] hover:border-[#6D28D9]/50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Descargar TXT</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Mensaje cálido de agradecimiento al finalizar el análisis */}
          <div className="rounded-3xl border border-[#C4B5FD] bg-gradient-to-r from-[#2E1065] via-[#4C1D95] to-[#1D4ED8] p-5 sm:p-6 text-white shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 border border-white/25">
                <Sparkles className="h-6 w-6 text-[#6EE7B7]" />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#C4B5FD]">
                  ¡Gracias por confiar en TRIBUTCALEND!
                </p>
                <p className="text-sm sm:text-base font-extrabold text-white">
                  Has completado tu diagnóstico inteligente de topes DIAN {currentYearConfig.year}
                </p>
                <p className="text-xs text-[#EDE9FE] leading-relaxed">
                  Como usuario con acceso Premium o Prueba Activa puedes realizar <strong>consultas ilimitadas</strong> las veces que desees —para ti o tus familiares— y guardar tus diagnósticos en tu bóveda tributaria.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleStartNewConsultation}
              className="shrink-0 inline-flex items-center justify-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-extrabold text-[#2E1065] shadow-md hover:bg-[#F5F3FF] transition-all"
            >
              <PlusCircle className="h-4 w-4 text-[#6D28D9]" />
              <span>Hacer otra consulta gratis</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div
              className={`rounded-2xl border bg-white p-5 space-y-2.5 ${
                evaluation.obligated
                  ? 'border-[#4C1D95]/35'
                  : 'border-[#A7F3D0]'
              }`}
            >
              <h3 className="text-sm font-bold text-[#0F172A]">
                {evaluation.obligated
                  ? '¿Por qué SÍ debes declarar renta?'
                  : '¿Por qué NO debes declarar renta?'}
              </h3>
              <p className="text-xs text-[#334155] leading-relaxed">
                {evaluation.obligated
                  ? `Según los Arts. 592 y 594-3 del Estatuto Tributario, basta con superar uno de los 5 topes oficiales en UVT para adquirir la obligación formal de presentar tu Declaración de Renta (aunque el impuesto a pagar sea $0). Superaste: ${evaluation.exceededItems
                      .map((e) => `${e.shortLabel} (${e.uvtLabel})`)
                      .join(', ')}.`
                  : `Ninguno de los 5 criterios evaluados alcanzó el 100% de los topes oficiales en UVT para el Año Gravable ${currentYearConfig.year}. Por lo tanto, no tienes obligación formal de presentar declaración de renta ordinaria por este concepto.`}
              </p>
            </div>

            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-2.5">
              <h3 className="text-sm font-bold text-[#0F172A]">
                Pasos siguientes recomendados
              </h3>
              <ol className="space-y-1.5 text-xs text-[#334155] list-decimal pl-4 leading-relaxed">
                {evaluation.obligated ? (
                  <>
                    <li>
                      Activa tu vencimiento DIAN en el calendario con un clic para recibir alertas desde 6 meses antes.
                    </li>
                    <li>
                      Reúne tus soportes clave con nuestra Enciclopedia Checklist Documentos (sin subir certificados bancarios privados).
                    </li>
                    <li>
                      Aplica beneficios legales dentro del 40%/1.340 UVT y descuentos extra por fuera del límite, y agenda Cita Única o Elaboración Completa con Contador Certificado.
                    </li>
                  </>
                ) : (
                  <>
                    <li>
                      Guarda este diagnóstico en tu Carpeta del Año Gravable {currentYearConfig.year} como soporte preventivo.
                    </li>
                    <li>
                      Conserva tus extractos bancarios y certificados de ingresos en caso de requerimiento informativo DIAN.
                    </li>
                    <li>
                      Si tienes dudas sobre ingresos del exterior o retenciones que quieras recuperar voluntariamente, agenda una cita con Contador.
                    </li>
                  </>
                )}
              </ol>
            </div>
          </div>

          {/* Desglose Legal: Beneficios Dentro del 40%/1.340 UVT vs Fuera del Límite + Perfiles Combinados */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-3">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#4C1D95]">
                Cómo optimizar tu Declaración de Renta: Dentro vs. Fuera del 40%
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-1">
                  <p className="font-bold text-[#4C1D95]">Dentro del límite 40% / 1.340 UVT</p>
                  <p className="text-[#334155] leading-relaxed">
                    25% renta exenta laboral (hasta 790 UVT), medicina prepagada (192 UVT), intereses hipoteca (1.200 UVT), ICETEX (100 UVT), 50% del 4x1000 y aportes AFC/FVP.
                  </p>
                </div>
                <div className="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] p-3.5 space-y-1">
                  <p className="font-bold text-[#2E1065]">Fuera del 40% (Ahorro adicional)</p>
                  <p className="text-[#0F172A] leading-relaxed">
                    Dependientes Art. 336-5 (72 UVT c/u hasta 4 en rentas de trabajo), 1% de compras con Factura Electrónica bancaria (hasta 240 UVT) e INCRNGO RAIS (Art. 55 E.T.).
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-2.5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#4C1D95]">
                Estrategia a medida para tus perfiles seleccionados
              </p>
              <div className="space-y-2">
                {SUBPROFILE_OPTIONS.filter((opt) => selectedSubProfiles.includes(opt.id)).map((opt) => (
                  <div
                    key={opt.id}
                    className="rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-xs"
                  >
                    <p className="font-bold text-[#0F172A]">{opt.label}</p>
                    <p className="text-[#334155] mt-0.5 leading-relaxed">{opt.tip}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="tc-crystal-card rounded-3xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E2E8F0] bg-white flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#0F172A]">
                  Comparativo ordenado de los 5 topes legales · Año {currentYearConfig.year}
                </h3>
                <p className="text-[11px] text-[#64748B]">
                  Revisa cada parámetro en orden y haz clic en “Ajustar” si deseas recalcular un monto específico.
                </p>
              </div>
              <button
                type="button"
                onClick={handleStartNewConsultation}
                className="tc-btn-3d-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reiniciar los 5 pasos</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E2E8F0] bg-white text-[#64748B]">
                  <tr>
                    <th className="px-5 py-3">Tope evaluado</th>
                    <th className="px-5 py-3">Límite legal ({currentYearConfig.year})</th>
                    <th className="px-5 py-3">Tu monto ingresado</th>
                    <th className="px-5 py-3">Nivel</th>
                    <th className="px-5 py-3">Estado</th>
                    <th className="px-5 py-3 text-right">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {evaluation.items.map((item, idx) => {
                    const ItemIcon = item.icon;
                    return (
                      <tr
                        key={item.key}
                        className="bg-white"
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2.5">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#DDD6FE] bg-[#F5F3FF] text-[#4C1D95]">
                              <ItemIcon className="h-3.5 w-3.5" />
                            </span>
                            <div>
                              <p className="font-bold text-[#0F172A]">
                                {idx + 1}. {item.shortLabel}
                              </p>
                              <p className="text-[11px] text-[#64748B]">
                                {item.uvtLabel}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-3.5 font-tabular font-semibold text-[#64748B]">
                          {formatCOP(item.limitCop)}
                        </td>
                        <td className="px-5 py-3.5 font-tabular font-bold text-[#0F172A]">
                          {formatCOP(item.valueCop)}
                        </td>
                        <td className="px-5 py-3.5 min-w-[140px]">
                          <div className="flex items-center gap-2">
                            <div className="h-2 flex-1 rounded-lg bg-[#F5F3FF] overflow-hidden">
                              <div
                                className={`h-full rounded-lg ${
                                  item.exceeded ? 'bg-[#2E1065]' : 'bg-[#8B5CF6]'
                                }`}
                                style={{
                                  width: `${Math.min(100, item.pct)}%`,
                                }}
                              />
                            </div>
                            <span className="font-tabular font-bold text-[#0F172A] w-10 text-right">
                              {item.pct}%
                            </span>
                          </div>
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`inline-block rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                              item.exceeded
                                ? 'border-[#2E1065] bg-[#2E1065] text-white'
                                : 'border-[#DDD6FE] bg-[#F5F3FF] text-[#4C1D95]'
                            }`}
                          >
                            {item.exceeded ? 'Superado' : 'Por debajo'}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setShowVerdict(false);
                              setCurrentStepIdx(idx);
                            }}
                            className="text-xs font-bold text-[#4C1D95] hover:underline"
                          >
                            Ajustar
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <History className="h-4 w-4 text-[#4C1D95]" />
                  <h3 className="text-sm font-bold text-[#0F172A]">
                    Historial de consultas en esta sesión ({consultationsHistory.length})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={handleStartNewConsultation}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6FE] bg-white px-3 py-1.5 text-xs font-bold text-[#4C1D95] hover:bg-[#4C1D95] hover:text-white transition-colors"
                >
                  <PlusCircle className="h-3.5 w-3.5" />
                  <span>Nueva consulta</span>
                </button>
              </div>

              <div className="space-y-2.5 max-h-60 overflow-y-auto">
                {consultationsHistory.map((run) => (
                  <div
                    key={run.id}
                    className={`rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 bg-white ${
                      run.runNumber === activeRunNumber
                        ? 'border-[#4C1D95]'
                        : 'border-[#E2E8F0]'
                    }`}
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-tabular text-xs font-bold text-[#0F172A]">
                          Consulta #{run.runNumber} · Año {run.year}
                        </span>
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                            run.obligated
                              ? 'border-[#2E1065] bg-[#2E1065] text-white'
                              : 'border-[#DDD6FE] bg-[#F5F3FF] text-[#4C1D95]'
                          }`}
                        >
                          {run.obligated ? 'Sí declara' : 'No declara'}
                        </span>
                      </div>
                      <p className="font-tabular text-[11px] text-[#64748B]">
                        {new Date(run.evaluatedAtISO).toLocaleTimeString('es-CO', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        · Máximo alcanzado: {run.maxPct}% · Topes superados:{' '}
                        {run.exceededCount}/5
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleLoadHistoricalRun(run)}
                      className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-[11px] font-bold text-[#4C1D95] hover:border-[#6D28D9]"
                    >
                      Cargar resultado
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 tc-crystal-card rounded-2xl border-[#DDD6FE] p-6 flex flex-col justify-between space-y-4">
              <div>
                <p className="text-xs font-bold text-[#4C1D95]">
                  Acompañamiento profesional · TRIBUTCALEND
                </p>
                <h3 className="mt-1 text-base font-bold text-[#0F172A]">
                  ¿Quieres validar o elaborar tu Renta {currentYearConfig.year}?
                </h3>
                <p className="mt-2 text-xs text-[#334155] leading-relaxed">
                  Un Contador Público Certificado elabora tu Declaración completa en 24h con borrador previo para aprobación y Factura Electrónica, o te atiende en Cita Única para reducir tu impuesto legalmente.
                </p>
              </div>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() =>
                    onOpenContact(
                      `Plan Elaboración Completa Declaración de Renta ${currentYearConfig.year} (${formatCOP(rentaPrepPriceCop)} COP)`
                    )
                  }
                  className="tc-btn-3d w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold text-white"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>Elaboración Completa Renta ({formatCOP(rentaPrepPriceCop)})</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onOpenContact(
                      `Cita Única Renta ${currentYearConfig.year} (${formatCOP(singleAppointmentPriceCop)} COP)`
                    )
                  }
                  className="tc-btn-3d-secondary w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold"
                >
                  <PhoneCall className="h-4 w-4 text-[#6D28D9]" />
                  <span>Cita Única con Contador ({formatCOP(singleAppointmentPriceCop)})</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
