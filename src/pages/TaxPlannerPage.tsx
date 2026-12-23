import React, { useMemo, useState } from 'react';
import {
  AlertTriangle, BookOpen, Calculator, CheckCircle2, Leaf, PiggyBank,
  Receipt, ShieldCheck, Sparkles, Stethoscope, Settings, TrendingDown, Users, Zap,
} from 'lucide-react';
import {
  ProfileType, TaxPlanInput, TaxYearConfig,
  calculateTaxPlan, formatCOP, loadTaxPlannerConfig,
} from '../utils/taxPlannerConfig';
import { TaxPlannerAdminPanel } from '../components/TaxPlannerAdminPanel';

const CONCEPTS = [
  { lvl: 'Básico', q: '¿Qué es la declaración de renta?', a: 'Es el reporte anual de ingresos, bienes, deudas y gastos ante la DIAN. Declarar no siempre significa pagar impuesto.' },
  { lvl: 'Básico', q: '¿Qué es la UVT?', a: 'Unidad de Valor Tributario usada anualmente por la DIAN para calcular topes, deducciones y sanciones en COP.' },
  { lvl: 'Intermedio', q: 'Límite global del 40% (Art. 336 ET)', a: 'En la cédula general, rentas exentas y deducciones imputables no pueden superar el 40% del ingreso neto ni el techo anual en UVT.' },
  { lvl: 'Avanzado', q: 'DENTRO vs. FUERA del 40%', a: 'DENTRO: exenta 25%, vivienda/ICETEX, prepagada, 1.º dependiente, 50% GMF y AFC/FVP. FUERA: hasta 4 dependientes extra (asalariados) y 1% factura electrónica.' },
  { lvl: 'Avanzado', q: '¿Cuándo detener aportes a AFC/FVP?', a: 'Cuando el cupo del 40% llega al 100%, aportar más no reduce el impuesto este año. Enfócate en beneficios fuera del 40% y descuentos.' },
  { lvl: 'Estrategia', q: 'Energías renovables y vehículos eléctricos', a: 'Inversiones certificadas UPME (paneles solares, movilidad eléctrica) pueden generar beneficios especiales (Ley 1715/2014). [VERIFICAR CON DIAN / TEXTO OFICIAL].' },
];

const PRESETS: Record<ProfileType, Partial<TaxPlanInput>> = {
  asalariado: { profile: 'asalariado', ingresosBrutos: 140000000, incrngo: 11200000, aplicaExenta25: true },
  independiente: { profile: 'independiente', ingresosBrutos: 160000000, incrngo: 18240000, aplicaExenta25: true },
  rentista: { profile: 'rentista', ingresosBrutos: 180000000, incrngo: 14000000, aplicaExenta25: false },
};

function SliderRow({
  label, hint, value, max, step = 1000000, onChange,
}: { label: string; hint: string; value: number; max: number; step?: number; onChange: (v: number) => void }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-slate-800">{label}</span>
        <span className="font-bold text-[#4C1D95]">{formatCOP(value)}</span>
      </div>
      <input
        type="range" min={0} max={max} step={step} value={Math.min(value, max)}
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
    ingresosBrutos: 140000000,
    incrngo: 11200000,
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

  // Simulador de estrategias recomendadas (no modifica inputs hasta que el usuario lo decida)
  const [simSalud, setSimSalud] = useState(true);
  const [simAfc, setSimAfc] = useState(true);
  const [simFe, setSimFe] = useState(true);
  const [simDepExtra, setSimDepExtra] = useState(false);
  const [simDonacion, setSimDonacion] = useState(false);
  const [simVerde, setSimVerde] = useState(false);

  const uvt = cfg.uvt;
  const res = useMemo(() => calculateTaxPlan(inp, cfg), [inp, cfg]);

  const simInput = useMemo<TaxPlanInput>(() => {
    const maxSalud = cfg.medicinaPrepagadaUvt * uvt;
    const maxFeCompras = cfg.facturaElectronicaUvt * uvt * 100;
    return {
      ...inp,
      medicinaPrepagada: simSalud ? Math.max(inp.medicinaPrepagada, maxSalud) : inp.medicinaPrepagada,
      afcFvp: simAfc ? inp.afcFvp + Math.min(res.cupoDisponibleDentro, 25000000) : inp.afcFvp,
      comprasFacturaElectronica: simFe ? Math.max(inp.comprasFacturaElectronica, maxFeCompras) : inp.comprasFacturaElectronica,
      numDependientes: simDepExtra && inp.profile === 'asalariado' ? Math.max(inp.numDependientes, Math.min(5, inp.numDependientes + 1)) : inp.numDependientes,
      donacionesRte: simDonacion ? Math.max(inp.donacionesRte, 8000000) : inp.donacionesRte,
    };
  }, [inp, simSalud, simAfc, simFe, simDepExtra, simDonacion, cfg, uvt, res.cupoDisponibleDentro]);

  const simRes = useMemo(() => calculateTaxPlan(simInput, cfg), [simInput, cfg]);
  const extraSavingsVsCurrent = Math.max(0, res.impuestoConPlaneacion - simRes.impuestoConPlaneacion);
  const totalPotentialSave = Math.max(0, res.impuestoSinPlaneacion - simRes.impuestoConPlaneacion);
  const maxChart = Math.max(res.impuestoSinPlaneacion, res.impuestoConPlaneacion, simRes.impuestoConPlaneacion, 1);

  const setField = <K extends keyof TaxPlanInput>(key: K, value: TaxPlanInput[K]) =>
    setInp((prev) => ({ ...prev, [key]: value }));

  const barTone =
    res.excesoPerdidoDentro > 0
      ? 'from-amber-400 via-orange-500 to-rose-500'
      : res.cupoUsadoPct >= 85
      ? 'from-[#7C3AED] via-[#A855F7] to-[#D4AF37]'
      : 'from-[#4C1D95] via-[#7C3AED] to-[#A78BFA]';

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-5 space-y-6">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#1E0B4B] via-[#4C1D95] to-[#7C3AED] text-white p-6 sm:p-8 shadow-xl space-y-5">
        <div className="absolute -right-24 -top-24 w-72 h-72 rounded-full bg-[#D4AF37]/20 blur-3xl pointer-events-none" />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full bg-white/15 backdrop-blur-sm text-[#FDE68A]">
                <Calculator className="w-3.5 h-3.5" /> Planeador Fiscal Estratégico
              </span>
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-amber-400/20 text-amber-100 border border-amber-300/30">
                UVT {formatCOP(uvt)}
              </span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight">{cfg.label}</h1>
            <p className="text-sm text-violet-100">
              Optimización legal de firma para personas naturales: compara tu impuesto actual y simula qué acciones (salud voluntaria, AFC/FVP, 1% factura electrónica, dependientes, donaciones y energías limpias) generan mayor ahorro real.
            </p>
          </div>
          {isAdmin && (
            <button
              onClick={() => setShowAdmin((v) => !v)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-bold"
            >
              <Settings className="w-4 h-4" /> Configurar año / UVT
            </button>
          )}
        </div>

        {cfg.useRescate9Bracket && (
          <div className="relative inline-flex items-center gap-2 text-xs font-medium bg-amber-400/15 border border-amber-300/30 text-amber-100 px-3.5 py-2 rounded-xl">
            <AlertTriangle className="w-4 h-4 shrink-0 text-[#FDE68A]" />
            <span>
              Escenario proyectado con Ley de Rescate Fiscal (21 dic 2026, pendiente sanción) y UVT proyectada.{' '}
              <strong>[VERIFICAR CON DIAN / TEXTO OFICIAL]</strong>
            </span>
          </div>
        )}

        <div className="relative space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
            <span>Uso del límite global del 40% ({formatCOP(res.cupoGlobal40)})</span>
            <span>{res.cupoUsadoPct}% utilizado</span>
          </div>
          <div className="h-3.5 w-full rounded-full bg-white/20 overflow-hidden">
            <div className={`h-full rounded-full bg-gradient-to-r ${barTone} transition-all duration-700`} style={{ width: `${Math.min(100, res.cupoUsadoPct)}%` }} />
          </div>
        </div>
      </div>

      {isAdmin && showAdmin && (
        <TaxPlannerAdminPanel config={cfg} onChangeConfig={(next) => setCfg(next)} onClose={() => setShowAdmin(false)} />
      )}

      <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-900">
        <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
        <span>
          <strong>Aviso importante:</strong> Esta herramienta estratégica y educativa no reemplaza la asesoría, revisión ni firma de un <strong>Contador Público</strong>.
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-extrabold text-[#2E1065] flex items-center gap-2">
              <Zap className="w-5 h-5 text-[#D4AF37]" /> Comparativa visual de tu impuesto (COP)
            </h2>
            <span className="text-xs font-bold px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              Potencial de ahorro: {formatCOP(totalPotentialSave)}
            </span>
          </div>

          <div className="space-y-4 pt-1">
            {[
              { label: 'Sin planeación', value: res.impuestoSinPlaneacion, sub: `Tasa efectiva ${res.tasaEfectivaAntes}%`, color: 'from-slate-500 to-slate-400' },
              { label: 'Con tus datos actuales', value: res.impuestoConPlaneacion, sub: `Ahorro actual: ${formatCOP(res.ahorroCop)} (${res.ahorroPct}%)`, color: 'from-[#4C1D95] to-[#7C3AED]' },
              { label: 'Con estrategias activadas', value: simRes.impuestoConPlaneacion, sub: `Ahorro adicional: ${formatCOP(extraSavingsVsCurrent)}`, color: 'from-emerald-600 to-teal-500' },
            ].map((row, idx) => (
              <div key={idx} className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-800">{row.label}</span>
                  <span className="font-extrabold text-[#0F172A]">{formatCOP(row.value)}</span>
                </div>
                <div className="h-5 w-full rounded-xl bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-xl bg-gradient-to-r ${row.color} transition-all duration-700`}
                    style={{ width: `${Math.max(4, Math.round((row.value / maxChart) * 100))}%` }}
                  />
                </div>
                <p className="text-[11px] text-slate-500">{row.sub}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm">
            <div className="text-xs text-slate-500">Dentro del 40% usado</div>
            <div className="text-xl font-extrabold text-[#2E1065] mt-1">{formatCOP(res.beneficiosDentroAplicados)}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">Libre: {formatCOP(res.cupoDisponibleDentro)}</div>
          </div>
          <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm">
            <div className="text-xs text-slate-500">Fuera del 40%</div>
            <div className="text-xl font-extrabold text-[#5B21B6] mt-1">{formatCOP(res.beneficiosFueraTotal)}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">1% FE + dependientes extra</div>
          </div>
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 shadow-sm">
            <div className="text-xs text-emerald-700 font-semibold inline-flex items-center gap-1">
              <TrendingDown className="w-3.5 h-3.5" /> Ahorro simulado
            </div>
            <div className="text-xl font-extrabold text-emerald-800 mt-1">{formatCOP(totalPotentialSave)}</div>
            <div className="text-[11px] text-emerald-700 mt-0.5">Vs. escenario sin planeación</div>
          </div>
          <div className="rounded-2xl bg-violet-50 border border-violet-200 p-4 shadow-sm">
            <div className="text-xs text-[#5B21B6] font-semibold">Descuentos directos</div>
            <div className="text-xl font-extrabold text-[#2E1065] mt-1">{formatCOP(simRes.descuentoDonaciones)}</div>
            <div className="text-[11px] text-slate-600 mt-0.5">Arts. 257 y 258 ET</div>
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-sm space-y-4">
        <div className="space-y-1">
          <h2 className="text-lg font-extrabold text-[#2E1065] flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#D4AF37]" /> Simulador de Estrategias Recomendadas
          </h2>
          <p className="text-xs text-slate-600">
            Activa o desactiva cada recomendación legal para proyectar su impacto inmediato en tu impuesto.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[
            { active: simSalud, toggle: () => setSimSalud((v) => !v), icon: Stethoscope, tag: 'DENTRO 40%', title: 'Plan de salud voluntario / prepagada', desc: `Deducir hasta ${cfg.medicinaPrepagadaUvt} UVT (${formatCOP(cfg.medicinaPrepagadaUvt * uvt)}) al año (Art. 387 ET).` },
            { active: simAfc, toggle: () => setSimAfc((v) => !v), icon: PiggyBank, tag: 'DENTRO 40%', title: 'Ahorro en Cuenta AFC o FVP', desc: res.cupoDisponibleDentro > 0 ? `Aprovecha hasta ${formatCOP(Math.min(res.cupoDisponibleDentro, 25000000))} de cupo libre (Arts. 126-1 / 126-4 ET).` : 'Tu 40% ya está lleno; prioriza beneficios por fuera.' },
            { active: simFe, toggle: () => setSimFe((v) => !v), icon: Receipt, tag: 'FUERA 40%', title: 'Factura electrónica bancarizada (1%)', desc: `Suma hasta ${cfg.facturaElectronicaUvt} UVT (${formatCOP(cfg.facturaElectronicaUvt * uvt)}) fuera del límite (Art. 336 num. 5 ET).` },
            { active: simDepExtra, toggle: () => setSimDepExtra((v) => !v), icon: Users, tag: 'FUERA 40%', title: 'Certificar +1 dependiente adicional', desc: inp.profile === 'asalariado' ? `Resta ${cfg.dependienteExtraUvt} UVT fuera del 40% (Dto. 2231/2025).` : 'Aplica exclusivamente para perfil asalariado.' },
            { active: simDonacion, toggle: () => setSimDonacion((v) => !v), icon: CheckCircle2, tag: 'DESCUENTO', title: 'Donación RTE (descuento 25%)', desc: 'Resta 25% de lo donado directo del impuesto, tope 25% del impuesto neto (Arts. 257/258 ET).' },
            { active: simVerde, toggle: () => setSimVerde((v) => !v), icon: Leaf, tag: 'TRANSICIÓN', title: 'Vehículo eléctrico / paneles solares', desc: 'Incentivos Ley 1715/2014 y 2099/2021 (requiere certificación UPME). [VERIFICAR CON DIAN / TEXTO OFICIAL].' },
          ].map((card, i) => {
            const Icon = card.icon;
            return (
              <button
                key={i}
                onClick={card.toggle}
                className={`text-left rounded-2xl border p-4 transition-all duration-200 flex flex-col gap-2 ${
                  card.active
                    ? 'border-[#7C3AED] bg-violet-50/70 shadow-md ring-1 ring-[#7C3AED]/30'
                    : 'border-slate-200 bg-slate-50 hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white text-[#4C1D95] border border-violet-200">
                    <Icon className="w-3.5 h-3.5" /> {card.tag}
                  </span>
                  <span className={`text-[11px] font-extrabold ${card.active ? 'text-emerald-700' : 'text-slate-400'}`}>
                    {card.active ? 'ACTIVA' : 'ACTIVAR'}
                  </span>
                </div>
                <div className="text-sm font-bold text-[#0F172A]">{card.title}</div>
                <p className="text-xs text-slate-600 leading-relaxed">{card.desc}</p>
              </button>
            );
          })}
        </div>

        {simVerde && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 text-xs text-emerald-900">
            <strong>Nota sobre energías renovables / movilidad eléctrica:</strong> Las inversiones en generación solar y proyectos certificados por la UPME pueden otorgar deducción especial hasta del 50% en renta (diferida en hasta 15 años) y exclusiones de IVA según el caso. Valida siempre con tu Contador Público antes de ejecutar la inversión. <strong>[VERIFICAR CON DIAN / TEXTO OFICIAL]</strong>
          </div>
        )}
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-sm space-y-5">
          <div className="space-y-2">
            <h2 className="text-base font-extrabold text-[#2E1065]">1. Tu perfil tributario</h2>
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: 'asalariado', label: 'Asalariado' },
                { id: 'independiente', label: 'Independiente' },
                { id: 'rentista', label: 'Rentista' },
              ] as { id: ProfileType; label: string }[]).map((p) => (
                <button
                  key={p.id}
                  onClick={() => setInp((prev) => ({ ...prev, ...PRESETS[p.id], profile: p.id }))}
                  className={`py-2.5 px-2 rounded-xl text-xs font-bold border transition ${
                    inp.profile === p.id ? 'bg-[#4C1D95] text-white border-[#4C1D95] shadow-sm' : 'bg-white text-slate-700 border-slate-200 hover:bg-violet-50'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <SliderRow label="Ingresos brutos anuales" hint="Total salarios, honorarios o ingresos ordinarios." value={inp.ingresosBrutos} max={450000000} step={2000000} onChange={(v) => setField('ingresosBrutos', v)} />
          <SliderRow label="INCRNGO (salud y pensión obligatoria)" hint="Se restan antes del 40% (Arts. 55 y 56 ET)." value={inp.incrngo} max={70000000} step={500000} onChange={(v) => setField('incrngo', v)} />

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800 inline-flex items-center gap-1.5"><Users className="w-4 h-4 text-[#7C3AED]" /> Dependientes económicos (0–5)</span>
              <span className="font-bold text-[#4C1D95]">{inp.numDependientes}</span>
            </div>
            <div className="grid grid-cols-6 gap-1.5">
              {[0, 1, 2, 3, 4, 5].map((n) => (
                <button key={n} onClick={() => setField('numDependientes', n)} className={`py-1.5 rounded-lg text-xs font-bold border ${inp.numDependientes === n ? 'bg-[#7C3AED] text-white border-[#7C3AED]' : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-violet-50'}`}>{n}</button>
              ))}
            </div>
            <p className="text-[11px] text-slate-500">1.º Art. 387 ET (dentro del 40%). Hasta 4 extra Art. 336 num. 3 ET (fuera del 40%, <strong>solo asalariados</strong> según Dto. 2231/2025).</p>
          </div>

          <label className="flex items-start gap-2.5 text-xs text-slate-700 bg-slate-50 p-3.5 rounded-xl border border-slate-200 cursor-pointer">
            <input type="checkbox" checked={inp.aplicaExenta25} onChange={(e) => setField('aplicaExenta25', e.target.checked)} className="mt-0.5 accent-[#7C3AED]" />
            <span><strong>Aplicar renta exenta laboral 25% (Art. 206 num. 10 ET):</strong> recuerda restar el 100% de las cesantías antes de calcularla.</span>
          </label>
        </div>

        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-sm space-y-4">
          <h2 className="text-base font-extrabold text-[#2E1065]">2. Tus deducciones y descuentos actuales</h2>
          <SliderRow label="Intereses vivienda / leasing (Art. 119 ET)" hint={`Dentro del 40% · Tope ${cfg.viviendaUvt} UVT (${formatCOP(cfg.viviendaUvt * uvt)}).`} value={inp.interesesVivienda} max={cfg.viviendaUvt * uvt} onChange={(v) => setField('interesesVivienda', v)} />
          <SliderRow label="Intereses ICETEX (Art. 119 ET)" hint={`Dentro del 40% · Tope ${cfg.icetexUvt} UVT (${formatCOP(cfg.icetexUvt * uvt)}).`} value={inp.interesesIcetex} max={cfg.icetexUvt * uvt} step={250000} onChange={(v) => setField('interesesIcetex', v)} />
          <SliderRow label="Medicina prepagada / póliza de salud (Art. 387 ET)" hint={`Dentro del 40% · Tope ${cfg.medicinaPrepagadaUvt} UVT (${formatCOP(cfg.medicinaPrepagadaUvt * uvt)}).`} value={inp.medicinaPrepagada} max={cfg.medicinaPrepagadaUvt * uvt} step={500000} onChange={(v) => setField('medicinaPrepagada', v)} />
          <SliderRow label="GMF 4×1000 pagado (Art. 115 ET)" hint="50% deducible dentro del límite global del 40%." value={inp.gmfAnual} max={12000000} step={250000} onChange={(v) => setField('gmfAnual', v)} />
          <SliderRow label="Aportes AFC / FVP (Arts. 126-1 y 126-4 ET)" hint="Dentro del 40% · Hasta 30% ingreso bruto / 3.800 UVT." value={inp.afcFvp} max={80000000} step={1000000} onChange={(v) => setField('afcFvp', v)} />
          <div className="pt-2 border-t border-slate-200 space-y-4">
            <SliderRow label="Compras con factura electrónica (1% · Art. 336 num. 5 ET)" hint={`FUERA del 40% · Tope ${cfg.facturaElectronicaUvt} UVT (${formatCOP(cfg.facturaElectronicaUvt * uvt)}).`} value={inp.comprasFacturaElectronica} max={cfg.facturaElectronicaUvt * uvt * 100} step={2000000} onChange={(v) => setField('comprasFacturaElectronica', v)} />
            <SliderRow label="Donaciones RTE (descuento 25% · Arts. 257/258 ET)" hint="Descuento directo del impuesto (máx. 25% del impuesto neto)." value={inp.donacionesRte} max={40000000} step={500000} onChange={(v) => setField('donacionesRte', v)} />
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-sm space-y-3">
        <h2 className="text-base font-extrabold text-[#2E1065] flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-[#7C3AED]" /> Guía de conceptos clave
        </h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {CONCEPTS.map((c, i) => (
            <div key={i} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#5B21B6]">{c.lvl}</span>
              <div className="text-xs font-bold text-[#0F172A]">{c.q}</div>
              <p className="text-xs text-slate-600 leading-relaxed">{c.a}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-2xl bg-slate-50 border border-slate-200 px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4 text-[#5B21B6] shrink-0" />
          Cálculos en pesos colombianos (COP) basados en el Estatuto Tributario vigente y proyecciones sujetas a norma definitiva.
        </span>
        <span className="text-slate-500">Elaborado con base en la base de conocimiento de Contadia.</span>
      </div>
    </div>
  );
}