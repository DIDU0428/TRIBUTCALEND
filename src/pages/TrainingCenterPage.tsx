import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft, BookOpen, CheckCircle2, ChevronRight, Clock,
  GraduationCap, Lock, PartyPopper, PlayCircle, RotateCcw, ShieldCheck, Sparkles,
} from 'lucide-react';

type ModuleStatus = 'not_started' | 'in_progress' | 'completed' | 'mastered';
type RouteId = 'A' | 'B' | 'C';

interface QuizQuestion { q: string; options: string[]; answer: number; ref: string; }
interface AcademyModule {
  id: string; code: string; route: RouteId; title: string; minutes: number;
  summary: string; bullets: string[]; quiz: QuizQuestion[];
}
interface ModuleProgress { status: ModuleStatus; bestScore: number; attempts: number; updatedAt: string; }
interface AcademyState { version: number; modules: Record<string, ModuleProgress>; }

const STORAGE_KEY = 'tc_training_academy_v3';

const ROUTES: { id: RouteId; label: string; subtitle: string; badge: string }[] = [
  { id: 'A', label: 'Ruta A · Fundamentos', subtitle: 'M1–M7: Bases de la Declaración de Renta PN', badge: 'Base esencial' },
  { id: 'B', label: 'Ruta B · Planeación y Beneficios', subtitle: 'M8–M13: Dentro y fuera del límite del 40%', badge: 'Optimización legal' },
  { id: 'C', label: 'Ruta C · Avanzado y Reforma', subtitle: 'M14–M16: Cierre estratégico y Ley de Rescate Fiscal', badge: 'Especialización' },
];

const MODULES: AcademyModule[] = [
  {
    id: 'm1', code: 'M1', route: 'A', title: '¿Qué es la declaración de renta?', minutes: 6,
    summary: 'Diferencia entre obligación de declarar y obligación de pagar impuesto.',
    bullets: [
      'Declarar es reportar patrimonio, ingresos, costos y retenciones a la DIAN; no siempre implica pagar.',
      'La residencia fiscal (>183 días en 365 días, Art. 10 ET) define si usas Formulario 210 o 110.',
      'Las retenciones en la fuente y saldos a favor pueden dejar el impuesto a pagar en $0 o generar devolución.',
    ],
    quiz: [{ q: '¿Qué formulario usa una persona natural residente fiscal?', options: ['Formulario 210', 'Formulario 110', 'Formulario 300'], answer: 0, ref: 'Art. 10 ET' }],
  },
  {
    id: 'm2', code: 'M2', route: 'A', title: 'Topes para estar obligado a declarar', minutes: 7,
    summary: 'Parámetros de patrimonio, ingresos, compras, consignaciones y tarjetas.',
    bullets: [
      'AG 2025 (Art. 592 ET): Patrimonio > 4.500 UVT ($224.096.000) o ingresos/compras/consignaciones > 1.400 UVT ($69.719.000).',
      'UVT 2026: $52.374 (Res. DIAN 000238/2025). Proyecto UVT 2027: $55.673 [VERIFICAR CON DIAN / TEXTO OFICIAL].',
      'Con la Ley de Rescate Fiscal (pendiente sanción), el umbral de ingresos brutos bajaría de 1.400 a 1.040 UVT [VERIFICAR CON DIAN / TEXTO OFICIAL].',
    ],
    quiz: [{ q: '¿Cuál es el tope de patrimonio bruto en AG 2025 para declarar?', options: ['1.400 UVT', '4.500 UVT', '3.800 UVT'], answer: 1, ref: 'Art. 592 ET' }],
  },
  {
    id: 'm3', code: 'M3', route: 'A', title: 'Sistema cedular en personas naturales', minutes: 8,
    summary: 'Cédula general, pensiones y dividendos/participaciones.',
    bullets: [
      'Cédula general agrupa rentas de trabajo, de capital y no laborales.',
      'Pensiones y dividendos se depuran aparte y conservan reglas y tarifas propias.',
      'Separar correctamente ingresos evita mezclar deducciones improcedentes.',
    ],
    quiz: [{ q: '¿Qué rentas conforman la cédula general?', options: ['Trabajo, capital y no laborales', 'Solo salarios y pensiones', 'Solo dividendos y rifas'], answer: 0, ref: 'Art. 330 ET' }],
  },
  {
    id: 'm4', code: 'M4', route: 'A', title: 'Ingresos brutos vs. INCRNGO', minutes: 6,
    summary: 'Qué aportes obligatorios se restan desde el inicio de la depuración.',
    bullets: [
      'Aportes obligatorios a salud y pensión se restan como INCRNGO antes del 40%.',
      'Los ingresos recibidos para terceros no constituyen renta propia.',
      'Una depuración limpia empieza separando ingreso real de ingreso no gravado.',
    ],
    quiz: [{ q: '¿Cómo se tratan los aportes obligatorios a salud y pensión?', options: ['Como INCRNGO antes del 40%', 'Como descuento tributario', 'Como ganancia ocasional'], answer: 0, ref: 'Art. 55 y 56 ET' }],
  },
  {
    id: 'm5', code: 'M5', route: 'A', title: 'Renta líquida, exenta y deducciones', minutes: 7,
    summary: 'Orden lógico para calcular la base gravable final.',
    bullets: [
      'Fórmula base: Ingresos brutos − INCRNGO − costos/gastos procedentes = Renta líquida.',
      'Sobre ella se aplican rentas exentas y deducciones imputables (con sus topes).',
      'El resultado gravable se lleva a la tabla progresiva del Art. 241 ET.',
    ],
    quiz: [{ q: '¿Qué se resta antes de aplicar rentas exentas?', options: ['Impuesto neto', 'INCRNGO y costos procedentes', 'Solo retenciones'], answer: 1, ref: 'Art. 336 ET' }],
  },
  {
    id: 'm6', code: 'M6', route: 'A', title: 'Tarifa progresiva Art. 241 ET', minutes: 6,
    summary: 'Cómo operan los tramos marginales en lugar de una tarifa plana.',
    bullets: [
      'Cada tramo grava únicamente la porción de renta líquida que cae dentro de ese rango.',
      'En Ley 2277 la tarifa 0% llega hasta 1.090 UVT; la Ley de Rescate Fiscal propone un nuevo tramo del 9% desde 720 UVT [VERIFICAR CON DIAN / TEXTO OFICIAL].',
      'Superar un umbral por $100.000 no aplica esa tasa a toda tu renta.',
    ],
    quiz: [{ q: 'Bajo Ley 2277, ¿hasta cuántas UVT es 0% la tarifa marginal?', options: ['720 UVT', '1.090 UVT', '1.400 UVT'], answer: 1, ref: 'Art. 241 ET' }],
  },
  {
    id: 'm7', code: 'M7', route: 'A', title: 'Retenciones, anticipo y saldo a favor', minutes: 7,
    summary: 'Cierre de liquidación privada y efecto en caja.',
    bullets: [
      'Las retenciones practicadas durante el año se restan del impuesto neto a cargo.',
      'El anticipo de renta proyecta el pago del año siguiente (25%, 50% o 75% según año).',
      'Si retenciones + anticipos superan el impuesto, surge saldo a favor.',
    ],
    quiz: [{ q: 'Si tus retenciones superan el impuesto neto, ¿qué se genera?', options: ['Sanción mínima', 'Saldo a favor', 'Mayor anticipo obligatorio'], answer: 1, ref: 'Art. 807 ET' }],
  },
  {
    id: 'm8', code: 'M8', route: 'B', title: 'El límite global del 40% y UVT', minutes: 8,
    summary: 'Comprende el techo de beneficios imputables en la cédula general.',
    bullets: [
      'Ley 2277: 40% de ingresos netos sin exceder 1.340 UVT al año.',
      'Ley de Rescate Fiscal (a sanción): reduciría el tope anual a 1.180 UVT [VERIFICAR CON DIAN / TEXTO OFICIAL].',
      'Saber si estás dentro o fuera del 40% define qué herramienta legal te genera ahorro real.',
    ],
    quiz: [{ q: '¿Cuál es el tope en UVT vigente bajo Ley 2277 para el 40%?', options: ['1.180 UVT', '1.340 UVT', '790 UVT'], answer: 1, ref: 'Art. 336 ET' }],
  },
  {
    id: 'm9', code: 'M9', route: 'B', title: 'Dependientes: dentro y fuera del 40%', minutes: 9,
    summary: 'Cómo combinar hasta 5 dependientes cumpliendo Decreto 2231/2025.',
    bullets: [
      '1.º dependiente (Art. 387 ET): 10% del ingreso, máx. 32 UVT/mes (384 UVT/año), DENTRO del 40%.',
      'Hasta 4 dependientes distintos (Art. 336 num. 3 ET): 72 UVT vigente / 40 UVT reforma [VERIFICAR CON DIAN / TEXTO OFICIAL], FUERA del 40%.',
      'Dto. 2231 del 22 dic 2025: el alivio adicional fuera del 40% aplica SOLO a rentas laborales (excluye honorarios con costos).',
    ],
    quiz: [{ q: 'Según Decreto 2231/2025, ¿quién puede aplicar los dependientes adicionales fuera del 40%?', options: ['Solo rentas laborales', 'Todos los no residentes', 'Solo dividendos'], answer: 0, ref: 'Dto. 2231/2025' }],
  },
  {
    id: 'm10', code: 'M10', route: 'B', title: 'Vivienda, ICETEX, salud y GMF', minutes: 8,
    summary: 'Deducciones tradicionales que caben dentro del 40%.',
    bullets: [
      'Intereses de vivienda o leasing habitacional: hasta 1.200 UVT/año (Art. 119 ET).',
      'Intereses ICETEX: hasta 100 UVT/año. Salud adicional/prepagada: hasta 192 UVT/año (16 UVT/mes).',
      'GMF (4×1000): 50% deducible dentro del límite global (Art. 115 ET).',
    ],
    quiz: [{ q: '¿Cuál es el tope anual de deducción por intereses ICETEX?', options: ['100 UVT', '192 UVT', '1.200 UVT'], answer: 0, ref: 'Art. 119 ET' }],
  },
  {
    id: 'm11', code: 'M11', route: 'B', title: 'AFC, FVP y AVC (optimización legal)', minutes: 8,
    summary: 'Ahorro tributario de mediano y largo plazo hasta 3.800 UVT.',
    bullets: [
      'Arts. 126-1 y 126-4 ET: hasta 30% del ingreso bruto sin exceder 3.800 UVT/año (dentro del 40%).',
      'Requiere permanencia de 10 años, compra de vivienda o requisitos de pensión.',
      'Retirar sin cumplir requisitos activa retención contingente del 7%.',
    ],
    quiz: [{ q: '¿Cuál es el tope porcentual sobre el ingreso para AFC/FVP?', options: ['25%', '30%', '40%'], answer: 1, ref: 'Arts. 126-1 y 126-4 ET' }],
  },
  {
    id: 'm12', code: 'M12', route: 'B', title: 'Exenta laboral del 25% y cesantías', minutes: 7,
    summary: 'Cálculo exacto para evitar sobreestimar la renta exenta.',
    bullets: [
      'Art. 206 num. 10 ET: se calcula restando primero el 100% de las cesantías (no solo la parte exenta).',
      'Tope vigente: 790 UVT/año. Proyecto Ley de Rescate Fiscal: bajaría a 630 UVT [VERIFICAR CON DIAN / TEXTO OFICIAL].',
      'Aplica automáticamente sobre pagos laborales y ciertos honorarios sin costos.',
    ],
    quiz: [{ q: 'Para calcular la exenta laboral del 25%, ¿qué debe restarse de las cesantías?', options: ['El 100% de las cesantías', 'Solo el 25%', 'No se restan'], answer: 0, ref: 'Art. 206 num. 10 ET' }],
  },
  {
    id: 'm13', code: 'M13', route: 'B', title: '1% Factura electrónica y donaciones', minutes: 8,
    summary: 'Beneficios que operan FUERA del límite del 40%.',
    bullets: [
      'Art. 336 num. 5 ET: 1% de compras con factura electrónica pagadas por medio electrónico, hasta 240 UVT, FUERA del 40%.',
      'No puede solicitarse simultáneamente como costo, deducción ni IVA descontable.',
      'Descuentos tributarios por donaciones RTE (25%, Art. 257 ET) e I+D+i (30%, Art. 256 ET): tope conjunto 25% del impuesto (Art. 258 ET).',
    ],
    quiz: [{ q: '¿Cuál es el límite máximo de la deducción del 1% en factura electrónica?', options: ['100 UVT', '240 UVT', '384 UVT'], answer: 1, ref: 'Art. 336 num. 5 ET' }],
  },
  {
    id: 'm14', code: 'M14', route: 'C', title: 'Honorarios y tope indicativo 60%', minutes: 7,
    summary: 'Cuándo conviene declarar con costos frente al 25% exento.',
    bullets: [
      'Art. 336-1 ET: la DIAN fija un tope indicativo de costos y gastos del 60% de los ingresos.',
      'Si superas ese 60% debes marcar la Casilla 140 y conservar soportes contables plenos.',
      'Recuerda que pedir costos en honorarios excluye la exenta del 25% y el extra de dependientes (Dto. 2231/2025).',
    ],
    quiz: [{ q: '¿Qué casilla debes marcar si tus costos en honorarios superan el 60% indicativo?', options: ['Casilla 140', 'Casilla 28', 'Ninguna'], answer: 0, ref: 'Art. 336-1 ET' }],
  },
  {
    id: 'm15', code: 'M15', route: 'C', title: 'Ganancias ocasionales clave', minutes: 8,
    summary: 'Venta de casa habitación, herencias y loterías.',
    bullets: [
      'Tarifa general de ganancias ocasionales: 15% (Art. 314 ET); loterías y rifas: 20% (Art. 317 ET).',
      'Venta de casa habitación (≥2 años): exenta hasta 5.000 UVT si el dinero va a AFC o pago de crédito (Art. 311-1 ET).',
      'Herencias: vivienda urbana exenta hasta 13.000 UVT, rural 6.500 UVT y asignaciones 3.250 UVT (Art. 307 ET).',
    ],
    quiz: [{ q: '¿Qué tarifa general aplica a las ganancias ocasionales?', options: ['10%', '15%', '20%'], answer: 1, ref: 'Art. 314 ET' }],
  },
  {
    id: 'm16', code: 'M16', route: 'C', title: 'Ley de Rescate Fiscal AG 2027', minutes: 9,
    summary: 'Mapa de riesgos y ajustes preventivos pendientes de sanción.',
    bullets: [
      'Cambios en trámite (21 dic 2026) [VERIFICAR CON DIAN / TEXTO OFICIAL]: umbral 0%→9% en 720 UVT y tope global 1.180 UVT.',
      'Reducción proyectada en exenta laboral (790→630 UVT) y dependientes extra (72→40 UVT).',
      'Derogatoria del impuesto al patrimonio desde 2027 y ajuste progresivo de aportes salud/PILA contratistas desde abril 2027.',
    ],
    quiz: [{ q: '¿Qué estado normativo tiene la Ley de Rescate Fiscal aprobada en diciembre de 2026?', options: ['Requiere verificación con texto sancionado', 'Vigencia cerrada desde 2024', 'Derogada totalmente'], answer: 0, ref: 'Congreso 21/12/2026' }],
  },
];

const STATUS_META: Record<ModuleStatus, { label: string; cls: string }> = {
  not_started: { label: 'No iniciado', cls: 'bg-slate-100 text-slate-600' },
  in_progress: { label: 'En curso', cls: 'bg-amber-50 text-amber-700 border border-amber-200' },
  completed: { label: 'Completado (≥80%)', cls: 'bg-violet-50 text-violet-700 border border-violet-200' },
  mastered: { label: 'Dominado (≥90%)', cls: 'bg-emerald-50 text-emerald-700 border border-emerald-200' },
};

function shuffleIndices(len: number): number[] {
  const arr = Array.from({ length: len }, (_, i) => i);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function loadState(): AcademyState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as AcademyState;
  } catch { /* ignore */ }
  return { version: 3, modules: {} };
}

export function TrainingCenterPage() {
  const [state, setState] = useState<AcademyState>(loadState);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [optionOrder, setOptionOrder] = useState<number[]>([]);
  const [selectedOrigIdx, setSelectedOrigIdx] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; score: number; ref: string } | null>(null);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* ignore */ }
  }, [state]);

  const isDone = (id: string) => ['completed', 'mastered'].includes(state.modules[id]?.status ?? '');
  const isUnlocked = (mod: AcademyModule) => {
    const idx = MODULES.findIndex((m) => m.id === mod.id);
    return idx === 0 || isDone(MODULES[idx - 1].id);
  };

  const stats = useMemo(() => {
    const done = MODULES.filter((m) => isDone(m.id)).length;
    const mastered = MODULES.filter((m) => state.modules[m.id]?.status === 'mastered').length;
    const ab = MODULES.filter((m) => m.route === 'A' || m.route === 'B');
    const abDone = ab.filter((m) => isDone(m.id)).length;
    return { done, mastered, total: MODULES.length, abDone, abTotal: ab.length, pct: Math.round((done / MODULES.length) * 100) };
  }, [state]);

  const allCompleted = stats.done === stats.total;
  const abCompleted = stats.abDone === stats.abTotal;
  const activeMod = activeId ? MODULES.find((m) => m.id === activeId) ?? null : null;

  const openModule = (mod: AcademyModule) => {
    if (!isUnlocked(mod)) return;
    setActiveId(mod.id);
    setOptionOrder(shuffleIndices(mod.quiz[0].options.length));
    setSelectedOrigIdx(null);
    setFeedback(null);
    setState((prev) => {
      const cur = prev.modules[mod.id];
      if (cur && ['completed', 'mastered'].includes(cur.status)) return prev;
      return { ...prev, modules: { ...prev.modules, [mod.id]: { status: 'in_progress', bestScore: cur?.bestScore ?? 0, attempts: cur?.attempts ?? 0, updatedAt: new Date().toISOString() } } };
    });
  };

  const restartAll = () => {
    setState({ version: 3, modules: {} });
    setActiveId(null);
    setSelectedOrigIdx(null);
    setFeedback(null);
  };

  const submitQuiz = (mod: AcademyModule) => {
    if (selectedOrigIdx === null) return;
    const q = mod.quiz[0];
    const ok = selectedOrigIdx === q.answer;
    const score = ok ? 100 : 40;
    setFeedback({ ok, score, ref: q.ref });
    if (!ok) {
      setOptionOrder(shuffleIndices(q.options.length));
      setSelectedOrigIdx(null);
    }
    setState((prev) => {
      const cur = prev.modules[mod.id];
      const bestScore = Math.max(cur?.bestScore ?? 0, score);
      const status: ModuleStatus = bestScore >= 90 ? 'mastered' : bestScore >= 80 ? 'completed' : 'in_progress';
      return {
        ...prev,
        modules: { ...prev.modules, [mod.id]: { status, bestScore, attempts: (cur?.attempts ?? 0) + 1, updatedAt: new Date().toISOString() } },
      };
    });
  };

  if (activeMod) {
    const q = activeMod.quiz[0];
    return (
      <div className="max-w-4xl mx-auto p-4 sm:p-6 space-y-5">
        <button onClick={() => setActiveId(null)} className="inline-flex items-center gap-2 text-sm font-semibold text-[#5B21B6] hover:text-[#2E1065]">
          <ArrowLeft className="w-4 h-4" /> Volver a TributCalend Academy
        </button>
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-violet-100 text-[#4C1D95]">Ruta {activeMod.route} · {activeMod.code}</span>
            <span className="inline-flex items-center gap-1 text-xs text-slate-500"><Clock className="w-3.5 h-3.5" /> {activeMod.minutes} min</span>
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-[#2E1065]">{activeMod.title}</h1>
            <p className="text-slate-600 mt-1">{activeMod.summary}</p>
          </div>
          <ul className="space-y-2.5 bg-slate-50 border border-slate-200 rounded-xl p-4">
            {activeMod.bullets.map((b, i) => (
              <li key={i} className="flex items-start gap-2.5 text-sm text-slate-700">
                <CheckCircle2 className="w-4 h-4 text-[#7C3AED] mt-0.5 shrink-0" /><span>{b}</span>
              </li>
            ))}
          </ul>
          <div className="border-t border-slate-200 pt-5 space-y-3">
            <h2 className="text-base font-bold text-[#0F172A] flex items-center gap-2"><Sparkles className="w-4 h-4 text-[#D4AF37]" /> Validación rápida ({q.ref})</h2>
            <p className="text-sm font-medium text-slate-800">{q.q}</p>
            <div className="grid gap-2">
              {optionOrder.map((origIdx) => (
                <button
                  key={origIdx}
                  onClick={() => setSelectedOrigIdx(origIdx)}
                  className={`text-left px-4 py-3 rounded-xl border text-sm font-medium transition ${
                    selectedOrigIdx === origIdx
                      ? 'border-[#7C3AED] bg-violet-50 text-[#2E1065]'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {q.options[origIdx]}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button onClick={() => submitQuiz(activeMod)} disabled={selectedOrigIdx === null} className="px-5 py-2.5 rounded-xl bg-[#4C1D95] text-white text-sm font-semibold hover:bg-[#2E1065] disabled:opacity-40">Calificar módulo</button>
              {feedback && <span className={`text-sm font-semibold ${feedback.ok ? 'text-emerald-700' : 'text-rose-600'}`}>{feedback.ok ? `¡Excelente! Puntaje ${feedback.score}% — Dominado (${feedback.ref}).` : `Puntaje ${feedback.score}%. Las opciones cambiaron de lugar, inténtalo de nuevo.`}</span>}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="rounded-2xl bg-gradient-to-br from-[#2E1065] via-[#4C1D95] to-[#7C3AED] text-white p-6 shadow-md">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider px-3 py-1 rounded-full bg-white/15 text-[#FDE68A]"><GraduationCap className="w-3.5 h-3.5" /> TributCalend Academy</span>
            <h1 className="text-2xl sm:text-3xl font-extrabold">Centro de Entrenamiento Tributario</h1>
            <p className="text-sm text-violet-100">Domina tu declaración de renta de personas naturales paso a paso: desde lo básico hasta la planeación fiscal bajo la Ley de Rescate Fiscal.</p>
          </div>
          <button onClick={restartAll} className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20"><RotateCcw className="w-3.5 h-3.5" /> Volver a iniciar</button>
        </div>
        <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl bg-white/10 p-3"><div className="text-xs text-violet-200">Progreso global</div><div className="text-xl font-bold">{stats.pct}%</div></div>
          <div className="rounded-xl bg-white/10 p-3"><div className="text-xs text-violet-200">Módulos aprobados</div><div className="text-xl font-bold">{stats.done}/{stats.total}</div></div>
          <div className="rounded-xl bg-white/10 p-3"><div className="text-xs text-violet-200">Dominados (≥90%)</div><div className="text-xl font-bold">{stats.mastered}</div></div>
          <div className="rounded-xl bg-white/10 p-3"><div className="text-xs text-violet-200">Rutas A + B</div><div className="text-xl font-bold">{stats.abDone}/{stats.abTotal}</div></div>
        </div>
        <div className="mt-4 h-2.5 w-full rounded-full bg-white/20 overflow-hidden"><div className="h-full rounded-full bg-gradient-to-r from-[#D4AF37] to-[#FDE68A] transition-all duration-500" style={{ width: `${stats.pct}%` }} /></div>
      </div>

      {(abCompleted || allCompleted) && (
        <div className="rounded-2xl border-2 border-[#D4AF37] bg-amber-50/80 p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <PartyPopper className="w-10 h-10 text-[#B45309] shrink-0" />
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#92400E]">
                {allCompleted ? '¡Entrenamiento Completado al 100%!' : '¡Felicitaciones! Rutas A y B Completadas'}
              </div>
              <div className="text-lg font-extrabold text-[#2E1065]">
                {allCompleted ? 'Dominaste las 3 rutas de TributCalend Academy' : 'Ya tienes una base sólida en Declaración de Renta PN'}
              </div>
              <div className="text-xs text-slate-600">
                {allCompleted
                  ? 'Puedes volver a iniciar el recorrido completo cuando quieras para repasar.'
                  : 'Continúa con la Ruta C (especialización y reforma) o vuelve a iniciar cuando quieras.'}
              </div>
            </div>
          </div>
          <button
            onClick={restartAll}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#4C1D95] text-white text-xs font-bold hover:bg-[#2E1065]"
          >
            <RotateCcw className="w-4 h-4" /> Volver a iniciar
          </button>
        </div>
      )}

      <div className="space-y-6">
        {ROUTES.map((route) => (
          <section key={route.id} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-extrabold text-[#2E1065] flex items-center gap-2"><BookOpen className="w-5 h-5 text-[#7C3AED]" /> {route.label}</h2>
                <p className="text-xs text-slate-500">{route.subtitle}</p>
              </div>
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-violet-50 text-[#5B21B6] border border-violet-200">{route.badge}</span>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {MODULES.filter((m) => m.route === route.id).map((mod) => {
                const unlocked = isUnlocked(mod);
                const meta = STATUS_META[state.modules[mod.id]?.status ?? 'not_started'];
                return (
                  <button key={mod.id} onClick={() => openModule(mod)} disabled={!unlocked} className={`text-left rounded-2xl border p-4 transition flex flex-col justify-between gap-3 ${unlocked ? 'bg-white border-slate-200 hover:border-[#8B5CF6] hover:shadow-sm' : 'bg-slate-50 border-slate-200 opacity-65 cursor-not-allowed'}`}>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-[#4C1D95]">{mod.code}</span>
                        <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${meta.cls}`}>{meta.label}</span>
                      </div>
                      <div className="text-sm font-bold text-[#0F172A]">{mod.title}</div>
                      <p className="text-xs text-slate-600 line-clamp-2">{mod.summary}</p>
                    </div>
                    <div className="flex items-center justify-between text-xs font-semibold pt-1">
                      <span className="text-slate-500 inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {mod.minutes} min</span>
                      {unlocked ? <span className="text-[#5B21B6] inline-flex items-center gap-1"><PlayCircle className="w-4 h-4" /> Abrir <ChevronRight className="w-3.5 h-3.5" /></span> : <span className="text-slate-400 inline-flex items-center gap-1"><Lock className="w-3.5 h-3.5" /> Completa anterior</span>}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5"><ShieldCheck className="w-4 h-4 text-[#5B21B6] shrink-0" /> Herramienta educativa. No reemplaza la asesoría ni la firma de un Contador Público.</span>
        <span className="text-slate-500">Elaborado con base en la base de conocimiento de Contadia.</span>
      </div>
    </div>
  );
}