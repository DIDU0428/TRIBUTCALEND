import React, { useMemo, useState } from 'react';
import {
  Sparkles, ShieldAlert, TrendingDown, CheckCircle2, AlertTriangle,
  BookOpen, ChevronDown, ChevronUp, Settings2, Printer, Layers, ArrowRight,
} from 'lucide-react';
import {
  calculateTaxPlan, formatCOP, loadTaxPlannerConfig,
  ProfileType, TaxPlanInput, TaxYearConfig,
} from '../utils/taxPlannerConfig';
import { TaxPlannerAdminPanel } from '../components/TaxPlannerAdminPanel';

const CONCEPTS = [
  { lvl: 'Básico', q: '¿Qué es la declaración de renta?', a: 'Es el resumen anual de tus ingresos, bienes, deudas y gastos que presentas ante la DIAN. Declarar no siempre significa pagar impuesto.' },
  { lvl: 'Básico', q: '¿Qué es la UVT?', a: 'La Unidad de Valor Tributario es la medida anual de la DIAN para calcular topes, deducciones y sanciones en pesos colombianos.' },
  { lvl: 'Intermedio', q: '¿Qué significa el límite del 40% (Art. 336 E.T.)?', a: 'En la cédula general, la suma de rentas exentas y deducciones imputables no puede superar el 40% de tu ingreso neto ni el techo anual en UVT.' },
  { lvl: 'Avanzado', q: 'Beneficios DENTRO vs. FUERA del 40%', a: 'DENTRO: exenta 25%, intereses de vivienda, medicina prepagada, dependientes laborales (32 UVT/mes), 50% GMF y AFC/FVP. FUERA: dependientes extra (máx. 4) y el 1% de compras con factura electrónica (hasta 240 UVT).' },
  { lvl: 'Avanzado', q: '¿Cuándo dejar de aportar a AFC/FVP?', a: 'Cuando tu cupo del 40% ya llegó al 100%, aportar más no reduce tu renta este año. En ese punto enfócate en beneficios que suman por fuera del límite.' },
];

const PRESETS: Record<ProfileType, Partial<TaxPlanInput>> = {
  asalariado: { profile: 'asalariado', ingresosBrutos: 120000000, incrngo: 9600000, aplicaExenta25: true },
  independiente: { profile: 'independiente', ingresosBrutos: 140000000, incrngo: 15960000, aplicaExenta25: true },
  rentista: { profile: 'rentista', ingresosBrutos: 160000000, incrngo: 12000000, aplicaExenta25: false },
};

export function TaxPlannerPage({ isAdmin = false }: { isAdmin?: boolean }) {
  const [cfg, setCfg] = useState<TaxYearConfig>(loadTaxPlannerConfig);
  const [showAdmin, setShowAdmin] = useState(false);
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const [inp, setInp] = useState<TaxPlanInput>({
    profile: 'asalariado',
    ingresosBrutos: 120000000,
    incrngo: 9600000,
    numDependientes: 1,
    interesesVivienda: 12000000,
    medicinaPrepagada: 6000000,
    gmfAnual: 1200000,
    afcFvp: 0,
    comprasFacturaElectronica: 36000000,
    patrimonioBruto: 180000000,
    aplicaExenta25: true,
  });

  const res = useMemo(() => calculateTaxPlan(inp, cfg), [inp, cfg]);
  const set = <K extends keyof TaxPlanInput>(k: K, v: TaxPlanInput[K]) => setInp((p) => ({ ...p, [k]: v }));

  const slider = (label: string, key: keyof TaxPlanInput, max: number, step = 1000000, hint?: string) => (
    <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-[#0F172A]">{label}</span>
        <span className="font-bold text-[#6D28D9]">{formatCOP(Number(inp[key]))}</span>
      </div>
      <input
        type="range" min={0} max={max} step={step} value={Number(inp[key])}
        onChange={(e) => set(key, Number(e.target.value) as TaxPlanInput[typeof key])}
        className="mt-2 h-2 w-full cursor-pointer appearance-none rounded-lg bg-[#EDE9FE] accent-[#6D28D9]"
      />
      {hint && <div className="mt-1 text-[11px] text-slate-500">{hint}</div>}
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-6">
      <section className="relative overflow-hidden rounded-3xl border border-[#DDD6FE] bg-gradient-to-br from-[#2E1065] via-[#4C1D95] to-[#6D28D9] p-6 text-white shadow-xl">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-[#FDE68A]">
              <Sparkles className="h-3.5 w-3.5" /> Planeador Tributario Estratégico · {cfg.label}
            </span>
            <h1 className="mt-3 text-2xl font-bold md:text-3xl">Optimiza tus impuestos con estrategia de ley</h1>
            <p className="mt-1 text-sm text-purple-100">
              UVT: <strong>{formatCOP(cfg.uvt)}</strong> · {cfg.statusNote} · Base metodológica: Guía definitiva DRPN AG2025 — Contadia.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 print:hidden">
            <button
              type="button" onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/25"
            >
              <Printer className="h-4 w-4" /> Imprimir / PDF
            </button>
            {isAdmin && (
              <button
                type="button" onClick={() => setShowAdmin((s) => !s)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4AF37] px-3.5 py-2 text-xs font-bold text-[#0F172A] hover:brightness-105"
              >
                <Settings2 className="h-4 w-4" /> Admin Reforma
              </button>
            )}
          </div>
        </div>

        <div className="mt-6 rounded-2xl bg-white/10 p-4 backdrop-blur-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-purple-100">Progreso de aprovechamiento del límite global ({Math.round(cfg.limiteGlobalPct * 100)}% / {cfg.limiteGlobalUvt} UVT)</span>
            <span className="font-bold text-[#FDE68A]">{res.cupoUsadoPct}% usado · {formatCOP(res.beneficiosDentroAplicados)} de {formatCOP(res.cupoGlobal40)}</span>
          </div>
          <div className="relative mt-2.5 h-4 w-full overflow-hidden rounded-full bg-white/20">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#8B5CF6] via-[#C4B5FD] to-[#D4AF37] transition-all duration-700 ease-out"
              style={{ width: `${res.cupoUsadoPct}%`, boxShadow: '0 0 18px rgba(212,175,55,0.65)' }}
            />
          </div>
          <div className="mt-1.5 flex justify-between text-[11px] text-purple-200">
            <span>0%</span>
            <span>{res.excesoPerdidoDentro > 0 ? `Exceso no deducible: ${formatCOP(res.excesoPerdidoDentro)}` : `Espacio libre: ${formatCOP(res.cupoDisponibleDentro)}`}</span>
            <span>100% Tope</span>
          </div>
        </div>
      </section>

      <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <span><strong>Aviso profesional:</strong> Este planeador es una herramienta educativa y de simulación basada en normas vigentes y parámetros configurables. <strong>No reemplaza la asesoría ni la firma de un Contador Público.</strong></span>
      </div>

      {showAdmin && isAdmin && <TaxPlannerAdminPanel config={cfg} onChangeConfig={setCfg} onClose={() => setShowAdmin(false)} />}

      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">Sin planeación estratégica</div>
          <div className="mt-1 text-2xl font-bold text-slate-700">{formatCOP(res.impuestoSinPlaneacion)}</div>
          <div className="mt-1 text-xs text-slate-500">Tasa efectiva: {res.tasaEfectivaAntes}%</div>
        </div>
        <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] p-5 shadow-sm">
          <div className="text-xs font-semibold text-[#6D28D9]">Con planeación optimizada</div>
          <div className="mt-1 text-2xl font-bold text-[#2E1065]">{formatCOP(res.impuestoConPlaneacion)}</div>
          <div className="mt-1 text-xs text-[#6D28D9]">Tasa efectiva: {res.tasaEfectivaDespues}% · {res.obligadoDeclarar ? 'Obligado a declarar' : 'Bajo topes'}</div>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 shadow-sm">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700"><TrendingDown className="h-4 w-4" /> Ahorro fiscal estimado</div>
          <div className="mt-1 text-2xl font-bold text-emerald-800">{formatCOP(res.ahorroCop)}</div>
          <div className="mt-1 text-xs text-emerald-700">Reducción estimada del {res.ahorroPct}% frente al escenario base</div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="space-y-4 rounded-3xl border border-[#E2E8F0] bg-white p-5 shadow-sm lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-[#0F172A]">1. Tu perfil tributario (mínima digitación)</h2>
            <div className="flex gap-1.5">
              {(['asalariado', 'independiente', 'rentista'] as ProfileType[]).map((p) => (
                <button
                  key={p} type="button"
                  onClick={() => setInp((prev) => ({ ...prev, ...PRESETS[p] }))}
                  className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${inp.profile === p ? 'bg-[#6D28D9] text-white' : 'bg-slate-100 text-slate-600 hover:bg-[#F5F3FF]'}`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {slider('Ingresos brutos anuales', 'ingresosBrutos', 600000000, 2000000)}
            {slider('Aportes salud + pensión (INCRNGO)', 'incrngo', 80000000, 500000)}
            {slider('Intereses de vivienda / leasing', 'interesesVivienda', cfg.viviendaUvt * cfg.uvt, 500000, `Tope: ${cfg.viviendaUvt} UVT`)}
            {slider('Medicina prepagada / salud', 'medicinaPrepagada', cfg.medicinaPrepagadaUvt * cfg.uvt, 250000, `Tope: ${cfg.medicinaPrepagadaUvt} UVT`)}
            {slider('Aportes voluntarios AFC / FVP', 'afcFvp', 120000000, 1000000, `Hasta 30% o ${cfg.afcFvpMaxUvt} UVT`)}
            {slider('Compras con factura electrónica', 'comprasFacturaElectronica', 1500000000, 5000000, `El 1% suma FUERA del 40% (máx. ${cfg.facturaElectronicaUvt} UVT)`)}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5">
            <div className="text-xs font-semibold text-[#0F172A]">Dependientes económicos (0–4)</div>
            <div className="flex gap-1.5">
              {[0, 1, 2, 3, 4].map((n) => (
                <button
                  key={n} type="button" onClick={() => set('numDependientes', n)}
                  className={`h-8 w-8 rounded-xl text-xs font-bold ${inp.numDependientes === n ? 'bg-[#6D28D9] text-white' : 'bg-white text-slate-700 border border-slate-200'}`}
                >
                  {n}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input type="checkbox" checked={inp.aplicaExenta25} onChange={(e) => set('aplicaExenta25', e.target.checked)} className="accent-[#6D28D9]" />
              Aplica exenta 25% laboral
            </label>
          </div>
        </section>

        <section className="space-y-4 lg:col-span-5">
          <div className="rounded-3xl border border-[#DDD6FE] bg-white p-5 shadow-sm">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#0F172A]"><Layers className="h-4 w-4 text-[#6D28D9]" /> Dentro vs. Fuera del 40%</h2>
            <div className="mt-3 space-y-2 text-xs">
              <div className="flex justify-between rounded-xl bg-[#F5F3FF] px-3 py-2"><span>Beneficios DENTRO aplicados</span><strong className="text-[#4C1D95]">{formatCOP(res.beneficiosDentroAplicados)}</strong></div>
              <div className="flex justify-between rounded-xl bg-slate-50 px-3 py-2"><span>Exenta 25% calculada</span><strong>{formatCOP(res.exenta25Calculada)}</strong></div>
              {res.excesoPerdidoDentro > 0 && (
                <div className="flex items-center justify-between rounded-xl bg-amber-50 px-3 py-2 text-amber-800">
                  <span className="flex items-center gap-1"><AlertTriangle className="h-3.5 w-3.5" /> Exceso perdido</span><strong>{formatCOP(res.excesoPerdidoDentro)}</strong>
                </div>
              )}
              <div className="flex justify-between rounded-xl bg-emerald-50 px-3 py-2 text-emerald-900"><span>Dependientes extra (FUERA)</span><strong>{formatCOP(res.dependientesExtra)}</strong></div>
              <div className="flex justify-between rounded-xl bg-emerald-50 px-3 py-2 text-emerald-900"><span>1% Factura electrónica (FUERA)</span><strong>{formatCOP(res.facturaElec1Pct)}</strong></div>
              <div className="flex justify-between border-t border-slate-100 pt-2 text-sm font-bold text-[#0F172A]"><span>Base gravable final</span><span>{formatCOP(res.baseConPlaneacion)}</span></div>
            </div>
          </div>

          <div className="rounded-3xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
            <h2 className="text-base font-bold text-[#0F172A]">Estrategia recomendada</h2>
            <div className="mt-3 space-y-2.5">
              {res.actions.map((act, i) => (
                <div key={i} className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3">
                  <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#0F172A]">
                    <span className="flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-[#6D28D9]" /> {act.title}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] ${act.zone === 'fuera_40' ? 'bg-emerald-100 text-emerald-800' : 'bg-[#EDE9FE] text-[#4C1D95]'}`}>
                      {act.zone === 'fuera_40' ? 'Fuera 40%' : 'Dentro 40%'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{act.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      <section className="rounded-3xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
        <h2 className="flex items-center gap-2 text-lg font-bold text-[#0F172A]"><BookOpen className="h-5 w-5 text-[#6D28D9]" /> Guía de conceptos: de básico a avanzado</h2>
        <div className="mt-3 divide-y divide-slate-100">
          {CONCEPTS.map((c, i) => (
            <div key={i} className="py-2.5">
              <button type="button" onClick={() => setOpenIdx(openIdx === i ? null : i)} className="flex w-full items-center justify-between gap-3 text-left">
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-[#F5F3FF] px-2.5 py-0.5 text-[10px] font-bold text-[#6D28D9]">{c.lvl}</span>
                  <span className="text-sm font-semibold text-[#0F172A]">{c.q}</span>
                </div>
                {openIdx === i ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
              </button>
              {openIdx === i && <p className="mt-2 pl-1 text-xs leading-relaxed text-slate-600">{c.a}</p>}
            </div>
          ))}
        </div>
        <div className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-400">
          <ArrowRight className="h-3 w-3" /> Metodología inspirada en la Guía definitiva DRPN AG2025 — Contadia.
        </div>
      </section>
    </div>
  );
}