import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calculator,
  CheckCircle2,
  Settings,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  Users,
} from 'lucide-react';
import {
  ProfileType,
  TaxPlanInput,
  TaxYearConfig,
  calculateTaxPlan,
  formatCOP,
  loadTaxPlannerConfig,
} from '../utils/taxPlannerConfig';
import { TaxPlannerAdminPanel } from '../components/TaxPlannerAdminPanel';

const CONCEPTS = [
  { lvl: 'Básico', q: '¿Qué es la declaración de renta?', a: 'Es el resumen anual de tus ingresos, patrimonio, deudas y gastos ante la DIAN. Estar obligado a declarar no siempre implica pagar impuesto.' },
  { lvl: 'Básico', q: '¿Qué es la UVT?', a: 'La Unidad de Valor Tributario es la medida anual de la DIAN para calcular topes, deducciones, umbrales y sanciones en pesos colombianos.' },
  { lvl: 'Intermedio', q: 'Límite global del 40% (Art. 336 ET)', a: 'En la cédula general, la suma de rentas exentas y deducciones imputables no puede superar el 40% de tu ingreso neto ni el techo anual en UVT.' },
  { lvl: 'Avanzado', q: 'Beneficios DENTRO vs. FUERA del 40%', a: 'DENTRO: exenta 25%, intereses vivienda/ICETEX, medicina prepagada, 1.º dependiente laboral (32 UVT/mes), 50% GMF y AFC/FVP. FUERA: dependientes extra (máx. 4 solo asalariados) y 1% de compras con factura electrónica (hasta 240 UVT).' },
  { lvl: 'Avanzado', q: '¿Cuándo detener aportes a AFC/FVP?', a: 'Cuando tu cupo del 40% ya llegó al 100%, aportar más no baja tu impuesto este año. En ese punto enfócate en 1% FE, dependientes extra y descuentos tributarios.' },
];

const PRESETS: Record<ProfileType, Partial<TaxPlanInput>> = {
  asalariado: { profile: 'asalariado', ingresosBrutos: 120000000, incrngo: 9600000, aplicaExenta25: true },
  independiente: { profile: 'independiente', ingresosBrutos: 140000000, incrngo: 15960000, aplicaExenta25: true },
  rentista: { profile: 'rentista', ingresosBrutos: 160000000, incrngo: 12000000, aplicaExenta25: false },
};

interface SliderRowProps {
  label: string;
  hint: string;
  value: number;
  max: number;
  step?: number;
  onChange: (val: number) => void;
}

function SliderRow({ label, hint, value, max, step = 1000000, onChange }: SliderRowProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-slate-800">{label}</span>
        <span className="font-bold text-[#4C1D95]">{formatCOP(value)}</span>
      </div>
      <input
        type="range"
        min={0}
        max={max}
        step={step}
        value={Math.min(value, max)}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[#7C3AED] cursor-pointer"
      />
      <p className="text-[11px] text-slate-500">{hint}</p>
    </div>
  );
}

export function TaxPlannerPage({ isAdmin = false }: { isAdmin?: boolean }) {
  const [cfg, setCfg] = useState<TaxYearConfig>(loadTaxPlannerConfig);
  const [showAdmin, setShowAdmin] = useState(false);
  const [inp, setInp] = useState<TaxPlanInput>({
    profile: 'asalariado',
    ingresosBrutos: 120000000,
    incrngo: 9600000,
    numDependientes: 0,
    interesesVivienda: 0,
    interesesIcetex: 0,
    medicinaPrepagada: 0,
    gmfAnual: 0,
    afcFvp: 0,
    comprasFacturaElectronica: 0,
    donacionesRte: 0,
    patrimonioBruto: 150000000,
    aplicaExenta25: true,
  });

  const res = useMemo(() => calculateTaxPlan(inp, cfg), [inp, cfg]);
  const uvt = cfg.uvt;

  const setField = <K extends keyof TaxPlanInput>(key: K, value: TaxPlanInput[K]) => {
    setInp((prev) => ({ ...prev, [key]: value }));
  };

  const applyProfile = (profile: ProfileType) => {
    setInp((prev) => ({ ...prev, ...PRESETS[profile], profile }));
  };

  const strategies = useMemo(() => {
    const items: { zone: string; art: string; title: string; detail: string; potential: number }[] = [];
    const maxFe = cfg.facturaElectronicaUvt * uvt;
    if (res.facturaElec1Pct < maxFe) {
      items.push({
        zone: 'FUERA del 40%',
        art: 'Art. 336 num. 5 ET',
        title: 'Exige factura electrónica pagada por medio electrónico (1%)',
        detail: `No compite con el límite del 40%. Te quedan ${formatCOP(maxFe - res.facturaElec1Pct)} de cupo adicional.`,
        potential: maxFe - res.facturaElec1Pct,
      });
    }
    if (inp.profile === 'asalariado' && inp.numDependientes < 5) {
      const val = cfg.dependienteExtraUvt * uvt;
      items.push({
        zone: 'FUERA del 40%',
        art: 'Art. 336 num. 3 ET · Dto. 2231/2025',
        title: 'Certifica dependientes adicionales (hasta 4 extra)',
        detail: `Exclusivo para rentas laborales. Cada dependiente adicional suma ${cfg.dependienteExtraUvt} UVT (${formatCOP(val)}) fuera del 40%.`,
        potential: val,
      });
    }
    if (res.cupoDisponibleDentro > 0) {
      items.push({
        zone: 'DENTRO del 40%',
        art: 'Arts. 119, 126-1, 126-4 y 387 ET',
        title: 'Aún tienes cupo libre dentro del límite global del 40%',
        detail: `Puedes optimizar con vivienda, ICETEX, prepagada o AFC/FVP hasta ${formatCOP(res.cupoDisponibleDentro)}.`,
        potential: res.cupoDisponibleDentro,
      });
    }
    const maxDesc = Math.round(res.impuestoSinPlaneacion * 0.25);
    if (res.impuestoConPlaneacion > 0 && res.descuentoDonaciones < maxDesc) {
      items.push({
        zone: 'DESCUENTO tributario',
        art: 'Arts. 257 y 258 ET',
        title: 'Donaciones a entidades RTE (descuento directo del 25%)',
        detail: 'Reduce directamente el impuesto a cargo (límite conjunto del 25% del impuesto neto).',
        potential: maxDesc - res.descuentoDonaciones,
      });
    }
    if (res.excesoPerdidoDentro > 0) {
      items.push({
        zone: 'ALERTA tope 40%',
        art: 'Art. 336 ET',
        title: 'Exceso no deducible detectado',
        detail: `Tienes ${formatCOP(res.excesoPerdidoDentro)} por encima del 40%. No aumentes aportes limitados; prioriza beneficios por fuera.`,
        potential: 0,
      });
    }
    return items;
  }, [res, inp.profile, inp.numDependientes, cfg, uvt]);

  const barTone =
    res.excesoPerdidoDentro > 0
      ? 'from-amber-400 via-orange-500 to-rose-500'
      : res.cupoUsadoPct >= 85
      ? 'from-[#7C3AED] via-[#A855F7] to-[#D4AF37]'
      : 'from-[#4C1D95] via-[#7C3AED] to-[#A78BFA]';

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="rounded-2xl bg-gradient-to-br from-[#2E1065] via-[#4C1D95] to-[#7C3AED] text-white p-6 shadow-md space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-white/15 text-[#FDE68A]">
                <Calculator className="w-3.5 h-3.5" /> Planeador Fiscal Estratégico
              </span>
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-amber-400/20 text-amber-100 border border-amber-300/30">
                UVT {formatCOP(uvt)}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold">{cfg.label}</h1>
            <p className="text-sm text-violet-100">
              Ajusta tu perfil con controles deslizantes para comparar tu impuesto antes y después de aprovechar todos los beneficios legales.
            </p>
          </div>
          {isAdmin && (
            <button
              onClick={() => setShowAdmin((v) => !v)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-semibold"
            >
              <Settings className="w-4 h-4" /> Configurar año / UVT
            </button>
          )}
        </div>

        {cfg.useRescate9Bracket && (
          <div className="inline-flex items-center gap-2 text-xs font-medium bg-amber-400/15 border border-amber-300/30 text-amber-100 px-3 py-2 rounded-xl">
            <AlertTriangle className="w-4 h-4 shrink-0 text-[#FDE68A]" />
            <span>
              Escenario con Ley de Rescate Fiscal (aprobada en Congreso 21 dic 2026, pendiente sanción presidencial) y UVT proyectada.{' '}
              <strong>[VERIFICAR CON DIAN / TEXTO OFICIAL]</strong>
            </span>
          </div>
        )}

        <div className="space-y-2 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
            <span>Uso del límite global del 40% ({formatCOP(res.cupoGlobal40)})</span>
            <span>{res.cupoUsadoPct}% utilizado</span>
          </div>
          <div className="h-3.5 w-full rounded-full bg-white/20 overflow-hidden">
            <div
              className={`h-full rounded-full bg-gradient-to-r ${barTone} transition-all duration-500`}
              style={{ width: `${Math.min(100, res.cupoUsadoPct)}%` }}
            />
          </div>
        </div>
      </div>

      {isAdmin && showAdmin && (
        <TaxPlannerAdminPanel
          config={cfg}
          onChangeConfig={(next) => setCfg(next)}
          onClose={() => setShowAdmin(false)}
        />
      )}

      <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-900">
        <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
        <span>
          <strong>Aviso importante:</strong> Este planeador es una herramienta de simulación y educación financiera. No reemplaza la asesoría, revisión ni firma de un <strong>Contador Público</strong>.
        </span>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="text-xs text-slate-500">Sin planeación</div>
          <div className="text-xl font-extrabold text-slate-800 mt-0.5">{formatCOP(res.impuestoSinPlaneacion)}</div>
          <div className="text-[11px] text-slate-500">Tasa efectiva: {res.tasaEfectivaAntes}%</div>
        </div>
        <div className="bg-white border border-violet-200 rounded-2xl p-4">
          <div className="text-xs text-[#5B21B6] font-semibold">Con planeación</div>
          <div className="text-xl font-extrabold text-[#2E1065] mt-0.5">{formatCOP(res.impuestoConPlaneacion)}</div>
          <div className="text-[11px] text-slate-500">Tasa efectiva: {res.tasaEfectivaDespues}%</div>
        </div>
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4">
          <div className="text-xs text-emerald-700 font-semibold inline-flex items-center gap-1">
            <TrendingDown className="w-3.5 h-3.5" /> Ahorro estimado
          </div>
          <div className="text-xl font-extrabold text-emerald-800 mt-0.5">{formatCOP(res.ahorroCop)}</div>
          <div className="text-[11px] text-emerald-700">Reducción del {res.ahorroPct}%</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="text-xs text-slate-500">Fuera del 40% + Descuentos</div>
          <div className="text-xl font-extrabold text-[#4C1D95] mt-0.5">
            {formatCOP(res.beneficiosFueraTotal + res.descuentoDonaciones)}
          </div>
          <div className="text-[11px] text-slate-500">No consumen tu tope global</div>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
          <div className="space-y-2">
            <h2 className="text-base font-extrabold text-[#2E1065]">1. Perfil tributario</h2>
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: 'asalariado', label: 'Asalariado' },
                { id: 'independiente', label: 'Independiente' },
                { id: 'rentista', label: 'Rentista' },
              ] as { id: ProfileType; label: string }[]).map((p) => (
                <button
                  key={p.id}
                  onClick={() => applyProfile(p.id)}
                  className={`py-2 px-2 rounded-xl text-xs font-bold border transition ${
                    inp.profile === p.id
                      ? 'bg-[#4C1D95] text-white border-[#4C1D95]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-violet-50'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <SliderRow
            label="Ingresos brutos anuales"
            hint="Total de salarios, honorarios o ingresos ordinarios del año."
            value={inp.ingresosBrutos}
            max={400000000}
            step={2000000}
            onChange={(v) => setField('ingresosBrutos', v)}
          />
          <SliderRow
            label="INCRNGO (salud y pensión obligatoria)"
            hint="Se restan antes del límite global del 40% (Arts. 55 y 56 ET)."
            value={inp.incrngo}
            max={60000000}
            step={500000}
            onChange={(v) => setField('incrngo', v)}
          />

          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800 inline-flex items-center gap-1.5">
                <Users className="w-4 h-4 text-[#7C3AED]" /> Dependientes económicos (0–5)
              </span>
              <span className="font-bold text-[#4C1D95]">{inp.numDependientes}</span>
            </div>
            <div className="grid grid-cols-6 gap-1.5">
              {[0, 1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  onClick={() => setField('numDependientes', n)}
                  className={`py-1.5 rounded-lg text-xs font-bold border ${
                    inp.numDependientes === n
                      ? 'bg-[#7C3AED] text-white border-[#7C3AED]'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-violet-50'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-500">
              1.º en Art. 387 ET (dentro del 40%). Hasta 4 adicionales en Art. 336 num. 3 ET (fuera del 40%, <strong>solo asalariados</strong> según Decreto 2231/2025).
            </p>
          </div>

          <label className="flex items-start gap-2.5 text-xs text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={inp.aplicaExenta25}
              onChange={(e) => setField('aplicaExenta25', e.target.checked)}
              className="mt-0.5 accent-[#7C3AED]"
            />
            <span>
              <strong>Aplicar renta exenta laboral 25% (Art. 206 num. 10 ET):</strong> recuerda restar el 100% de las cesantías antes de calcularla.
            </span>
          </label>
        </div>

        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <h2 className="text-base font-extrabold text-[#2E1065]">2. Deducciones, exentas y descuentos</h2>
          <SliderRow
            label="Intereses vivienda / leasing (Art. 119 ET)"
            hint={`Dentro del 40% · Tope ${cfg.viviendaUvt} UVT (${formatCOP(cfg.viviendaUvt * uvt)}).`}
            value={inp.interesesVivienda}
            max={cfg.viviendaUvt * uvt}
            onChange={(v) => setField('interesesVivienda', v)}
          />
          <SliderRow
            label="Intereses ICETEX (Art. 119 ET)"
            hint={`Dentro del 40% · Tope ${cfg.icetexUvt} UVT (${formatCOP(cfg.icetexUvt * uvt)}).`}
            value={inp.interesesIcetex}
            max={cfg.icetexUvt * uvt}
            step={250000}
            onChange={(v) => setField('interesesIcetex', v)}
          />
          <SliderRow
            label="Salud adicional / prepagada (Art. 387 ET)"
            hint={`Dentro del 40% · Tope ${cfg.medicinaPrepagadaUvt} UVT (${formatCOP(cfg.medicinaPrepagadaUvt * uvt)}).`}
            value={inp.medicinaPrepagada}
            max={cfg.medicinaPrepagadaUvt * uvt}
            step={500000}
            onChange={(v) => setField('medicinaPrepagada', v)}
          />
          <SliderRow
            label="GMF 4×1000 pagado en el año (Art. 115 ET)"
            hint="Se deduce el 50% dentro del límite global del 40%."
            value={inp.gmfAnual}
            max={12000000}
            step={250000}
            onChange={(v) => setField('gmfAnual', v)}
          />
          <SliderRow
            label="Aportes AFC / FVP (Arts. 126-1 y 126-4 ET)"
            hint="Dentro del 40% · Hasta 30% del ingreso bruto / 3.800 UVT."
            value={inp.afcFvp}
            max={80000000}
            step={1000000}
            onChange={(v) => setField('afcFvp', v)}
          />
          <div className="pt-2 border-t border-slate-200 space-y-4">
            <SliderRow
              label="Compras con factura electrónica (1% · Art. 336 num. 5 ET)"
              hint={`FUERA del 40% · Tope ${cfg.facturaElectronicaUvt} UVT (${formatCOP(cfg.facturaElectronicaUvt * uvt)}) pagado por medio electrónico.`}
              value={inp.comprasFacturaElectronica}
              max={cfg.facturaElectronicaUvt * uvt * 100}
              step={2000000}
              onChange={(v) => setField('comprasFacturaElectronica', v)}
            />
            <SliderRow
              label="Donaciones RTE (descuento 25% · Arts. 257 y 258 ET)"
              hint="Descuento directo sobre el impuesto (máx. 25% del impuesto a cargo)."
              value={inp.donacionesRte}
              max={40000000}
              step={500000}
              onChange={(v) => setField('donacionesRte', v)}
            />
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
        <h2 className="text-base font-extrabold text-[#2E1065] flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-[#D4AF37]" /> Plan de acción estratégico recomendado
        </h2>
        <div className="grid sm:grid-cols-2 gap-3">
          {strategies.map((st, idx) => (
            <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-violet-100 text-[#4C1D95]">
                  {st.zone}
                </span>
                <span className="text-[11px] font-semibold text-slate-500">{st.art}</span>
              </div>
              <div className="text-sm font-bold text-[#0F172A]">{st.title}</div>
              <p className="text-xs text-slate-600">{st.detail}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
        <h2 className="text-base font-extrabold text-[#2E1065] flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-[#7C3AED]" /> Guía rápida de conceptos
        </h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {CONCEPTS.map((c, i) => (
            <div key={i} className="rounded-xl border border-slate-200 p-3.5 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#5B21B6]">{c.lvl}</span>
              <div className="text-xs font-bold text-[#0F172A]">{c.q}</div>
              <p className="text-xs text-slate-600">{c.a}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4 text-[#5B21B6] shrink-0" />
          Cálculos en pesos colombianos (COP) basados en el Estatuto Tributario vigente y proyecciones sujetas a norma definitiva.
        </span>
        <span className="text-slate-500">Elaborado con base en la base de conocimiento de Contadia.</span>
      </div>
    </div>
  );
}