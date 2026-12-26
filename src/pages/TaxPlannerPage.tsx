import React, { useMemo, useState } from 'react';
import {
  AlertTriangle, ArrowLeft, ArrowRight, Calculator, CheckCircle2,
  Crown, RotateCcw, Settings, ShieldCheck, Sparkles, TrendingDown,
} from 'lucide-react';
import {
  ProfileType, TaxPlanInput, TaxYearConfig,
  calculateTaxPlan, formatCOP, loadTaxPlannerConfig,
} from '../utils/taxPlannerConfig';
import { TaxPlannerAdminPanel } from '../components/TaxPlannerAdminPanel';

interface Answers {
  profile: ProfileType | '';
  dependientes: string; // '0'|'1'|'2'|'3'|'4'|'5+'
  pagaSegSocial: 'si' | 'no' | '';
  tienePrepagada: 'si' | 'no' | '';
  tieneViviendaIcetex: 'vivienda' | 'icetex' | 'ambos' | 'ninguno' | '';
  tieneAfcFvp: 'si' | 'no' | '';
  pideFacturaElec: 'si' | 'no' | '';
  haceDonaciones: 'si' | 'no' | '';
}

const EMPTY_ANS: Answers = {
  profile: '', dependientes: '', pagaSegSocial: '', tienePrepagada: '',
  tieneViviendaIcetex: '', tieneAfcFvp: '', pideFacturaElec: '', haceDonaciones: '',
};

const STEPS: { key: keyof Answers; title: string; subtitle: string; options: { value: string; label: string; desc?: string }[] }[] = [
  {
    key: 'profile', title: '¿Cuál es tu fuente principal de ingresos?',
    subtitle: 'Esto define qué beneficios por ley puedes aplicar dentro y fuera del 40%.',
    options: [
      { value: 'asalariado', label: 'Empleado / Asalariado', desc: 'Acceso a exenta 25% y hasta 4 dependientes extra fuera del 40%.' },
      { value: 'independiente', label: 'Independiente / Honorarios', desc: 'Permite comparar exenta 25% vs. costos reales soportados.' },
      { value: 'rentista', label: 'Rentista de capital / Comerciante', desc: 'Deducción de gastos asociados a ingresos y costos reales.' },
    ],
  },
  {
    key: 'dependientes', title: '¿Cuántos hijos o familiares dependen económicamente de ti?',
    subtitle: 'Hijos <18, estudiantes 18–25 años, cónyuge o padres/hermanos sin ingresos (<260 UVT).',
    options: [
      { value: '0', label: 'Ninguno (0)' },
      { value: '1', label: '1 dependiente' },
      { value: '2', label: '2 dependientes' },
      { value: '3', label: '3 dependientes' },
      { value: '4', label: '4 dependientes' },
      { value: '5+', label: '5 o más dependientes (máximo beneficio legal)' },
    ],
  },
  {
    key: 'pagaSegSocial', title: '¿Pagas aportes obligatorios a salud y pensión (nómina o PILA)?',
    subtitle: 'Se restan como INCRNGO antes de calcular el límite global del 40%.',
    options: [
      { value: 'si', label: 'Sí, realizo aportes obligatorios' },
      { value: 'no', label: 'No realizo aportes actualmente' },
    ],
  },
  {
    key: 'tienePrepagada', title: '¿Tienes medicina prepagada, póliza de salud o plan complementario?',
    subtitle: 'Deducción de hasta 16 UVT/mes (192 UVT/año) dentro del límite del 40%.',
    options: [
      { value: 'si', label: 'Sí, ya cuento con plan voluntario de salud' },
      { value: 'no', label: 'No, aún no tengo plan de salud voluntario' },
    ],
  },
  {
    key: 'tieneViviendaIcetex', title: '¿Pagas intereses de crédito hipotecario / leasing o crédito ICETEX?',
    subtitle: 'Vivienda hasta 1.200 UVT/año; ICETEX hasta 100 UVT/año (Art. 119 ET).',
    options: [
      { value: 'vivienda', label: 'Sí, crédito hipotecario o leasing habitacional' },
      { value: 'icetex', label: 'Sí, crédito educativo ICETEX' },
      { value: 'ambos', label: 'Sí, ambos créditos' },
      { value: 'ninguno', label: 'No pago ninguno actualmente' },
    ],
  },
  {
    key: 'tieneAfcFvp', title: '¿Aportas actualmente a Cuenta AFC o Pensión Voluntaria (FVP)?',
    subtitle: 'Hasta 30% de tu ingreso bruto / 3.800 UVT al año (dentro del 40%).',
    options: [
      { value: 'si', label: 'Sí, ya ahorro en AFC o FVP' },
      { value: 'no', label: 'No, todavía no utilizo AFC ni FVP' },
    ],
  },
  {
    key: 'pideFacturaElec', title: '¿Pides siempre factura electrónica pagando con tarjeta o transferencia?',
    subtitle: 'Deducción del 1% hasta 240 UVT POR FUERA del límite del 40% (Art. 336 num. 5 ET).',
    options: [
      { value: 'si', label: 'Sí, casi siempre la pido bancarizada' },
      { value: 'no', label: 'No, suelo pagar en efectivo o no la pido' },
    ],
  },
  {
    key: 'haceDonaciones', title: '¿Realizas donaciones a entidades RTE o universidades públicas?',
    subtitle: 'Descuento tributario DIRECTO del 25% sobre lo donado (Arts. 257 y 258 ET).',
    options: [
      { value: 'si', label: 'Sí, dono y pido certificado Art. 125-3 ET' },
      { value: 'no', label: 'No realizo donaciones certificadas' },
    ],
  },
];

interface StrategyItem {
  badge: string;
  title: string;
  what: string;
  when: string;
  why: string;
  art: string;
}

export function TaxPlannerPage({ isAdmin = false }: { isAdmin?: boolean }) {
  const [cfg, setCfg] = useState<TaxYearConfig>(loadTaxPlannerConfig);
  const [showAdmin, setShowAdmin] = useState(false);
  const [nombreContribuyente, setNombreContribuyente] = useState('');
  const [mode, setMode] = useState<'wizard' | 'simulator'>('wizard');
  const [step, setStep] = useState(0);
  const [ans, setAns] = useState<Answers>(EMPTY_ANS);
  const [finished, setFinished] = useState(false);

  const [simInp, setSimInp] = useState<TaxPlanInput>({
    profile: 'asalariado', ingresosBrutos: 140000000, incrngo: 11200000,
    numDependientes: 0, interesesVivienda: 0, interesesIcetex: 0,
    medicinaPrepagada: 0, gmfAnual: 0, afcFvp: 0,
    comprasFacturaElectronica: 0, donacionesRte: 0,
    patrimonioBruto: 150000000, aplicaExenta25: true,
  });

  const simRes = useMemo(() => calculateTaxPlan(simInp, cfg), [simInp, cfg]);
  const curStep = STEPS[step];
  const canProceed = ans[curStep.key] !== '';

  const roadmap = useMemo<StrategyItem[]>(() => {
    const items: StrategyItem[] = [];
    const deps = ans.dependientes === '5+' ? 5 : Number(ans.dependientes || 0);
    if (deps >= 2 && ans.profile === 'asalariado') {
      const extra = Math.min(4, deps - 1);
      items.push({
        badge: 'APROVECHABLE YA · FUERA 40%',
        title: `Certifica ${extra} dependiente(s) adicional(es) fuera del límite del 40%`,
        what: 'Reúne registros civiles y certificados de estudio (hijos 18–25 años) o dependencia económica de tus familiares.',
        when: 'Antes de presentar tu próxima declaración de renta.',
        why: `Resta ${extra} × ${cfg.dependienteExtraUvt} UVT (${formatCOP(extra * cfg.dependienteExtraUvt * cfg.uvt)}) adicionales por fuera del límite global del 40%.`,
        art: 'Art. 336 num. 3 ET · Dto. 2231/2025',
      });
    }
    if (ans.tienePrepagada === 'no') {
      items.push({
        badge: 'ESPACIO DISPONIBLE · DENTRO 40%',
        title: 'Adquiere un plan de medicina prepagada o póliza de salud voluntaria',
        what: 'Contrata medicina prepagada, póliza de salud o plan complementario para ti y tu núcleo familiar.',
        when: 'Durante este año (antes del 31 de diciembre) para aplicarlo en tu próxima declaración.',
        why: `Protege tu salud y la de tu familia con acceso rápido a especialistas y hospitalización, y al mismo tiempo reduce tu base gravable hasta ${cfg.medicinaPrepagadaUvt} UVT/año (${formatCOP(cfg.medicinaPrepagadaUvt * cfg.uvt)}) dentro del límite del 40%. Ejemplo práctico: si pagas $450.000/mes ($5.400.000/año) y tu tarifa marginal en el Art. 241 ET es del 28% o 33%, te ahorras entre $1.512.000 y $1.782.000 en impuesto de renta: es como si el Estado te financiara entre 3 y 4 meses del plan cada año. Conserva el certificado tributario anual que emite tu EPS o prepagada.`,
        art: 'Art. 387 ET',
      });
    }
    if (ans.tieneAfcFvp === 'no') {
      items.push({
        badge: 'ESPACIO DISPONIBLE · DENTRO 40%',
        title: 'Abre y aporta a una Cuenta AFC o Pensión Voluntaria (FVP)',
        what: 'Programa aportes automáticos únicamente hasta completar tu cupo libre del 40%.',
        when: 'Antes del 31 de diciembre del año gravable en curso.',
        why: 'Hasta el 30% de tu ingreso bruto (máx. 3.800 UVT/año) disminuye tu base gravable y el dinero sigue siendo tuyo (vivienda, pensión o 10 años).',
        art: 'Arts. 126-1 y 126-4 ET',
      });
    }
    if (ans.pideFacturaElec === 'no') {
      items.push({
        badge: 'ESPACIO DISPONIBLE · FUERA 40%',
        title: 'Exige siempre factura electrónica pagando por medio electrónico (1%)',
        what: 'En mercado, gasolina, ropa y restaurantes da tu cédula y paga con tarjeta o transferencia.',
        when: 'Todo el año, en cada compra personal.',
        why: `Suma hasta ${cfg.facturaElectronicaUvt} UVT/año (${formatCOP(cfg.facturaElectronicaUvt * cfg.uvt)}) completamente por fuera del límite del 40%.`,
        art: 'Art. 336 num. 5 ET',
      });
    }
    if (ans.haceDonaciones === 'no') {
      items.push({
        badge: 'DESCUENTO DIRECTO',
        title: 'Evalúa donaciones a entidades RTE o universidades públicas',
        what: 'Dona únicamente a entidades calificadas en Régimen Tributario Especial y pide certificado Art. 125-3 ET.',
        when: 'Antes del 31 de diciembre del año gravable.',
        why: 'Descuenta el 25% de lo donado DIRECTAMENTE del impuesto a pagar (tope conjunto 25% del impuesto neto).',
        art: 'Arts. 257 y 258 ET',
      });
    }
    if (ans.pagaSegSocial === 'no') {
      items.push({
        badge: 'BASE OBLIGATORIA',
        title: 'Verifica tu obligación de aportes a seguridad social (PILA)',
        what: 'Si recibes ingresos como independiente o rentista ≥ 1 SMMLV neto, liquida aportes sobre el 40%.',
        when: 'Mensualmente según tu último dígito de cédula.',
        why: 'Además de protegerte legalmente, los aportes obligatorios se restan como INCRNGO antes del límite del 40%.',
        art: 'Arts. 55 y 56 ET',
      });
    }
    items.push({
      badge: 'ENERGÍA LIMPIA / EV',
      title: 'Evalúa inversión en vehículo eléctrico o paneles solares',
      what: 'Si planeas comprar paneles solares o un vehículo eléctrico/híbrido elegible, gestiona previamente la certificación UPME y conserva factura electrónica a tu nombre.',
      when: 'Antes del cierre del año gravable en que realices la inversión.',
      why: 'La Ley 1715 / 2099 contempla una deducción especial de hasta el 50% del valor invertido amortizable en hasta 15 años (ejemplo: en una inversión de $40.000.000, podrías deducir hasta $20.000.000 acumulados si cumples requisitos técnicos). [VERIFICAR CON DIAN / TEXTO OFICIAL — certificado UPME].',
      art: 'Ley 1715 / Ley 2099',
    });
    return items;
  }, [ans, cfg]);

  const printStrategyPdf = () => {
    const win = window.open('', '_blank', 'width=920,height=720');
    if (!win) return;
    const displayName = nombreContribuyente.trim() || 'Contribuyente';
    const today = new Date().toLocaleDateString('es-CO', { day: '2-digit', month: 'long', year: 'numeric' });
    const rowsHtml = roadmap
      .map(
        (r, i) => `
        <div class="card">
          <div class="badge">${i + 1}. ${r.badge} · ${r.art}</div>
          <div class="title">${r.title}</div>
          <p><strong>Qué hacer:</strong> ${r.what}</p>
          <p><strong>Cuándo hacerlo:</strong> ${r.when}</p>
          <p><strong>Por qué hacerlo y ejemplo:</strong> ${r.why}</p>
        </div>`
      )
      .join('');
    win.document.write(`
      <!doctype html><html lang="es"><head><meta charset="utf-8" />
      <title>Estrategia Fiscal — ${displayName} · TRIBUTCALEND</title>
      <style>
        body{font-family:'Segoe UI',Arial,sans-serif;margin:32px;color:#0F172A;}
        .head{display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #4C1D95;padding-bottom:14px;margin-bottom:18px;}
        .brand{font-size:26px;font-weight:900;color:#2E1065;letter-spacing:0.06em;}
        .greet{background:#F5F3FF;border:1px solid #DDD6FE;border-radius:14px;padding:14px 16px;margin-bottom:18px;font-size:13px;color:#2E1065;}
        .card{border:1px solid #E2E8F0;border-left:4px solid #6D28D9;border-radius:10px;padding:12px 14px;margin-bottom:12px;page-break-inside:avoid;}
        .badge{font-size:10px;font-weight:800;color:#6D28D9;text-transform:uppercase;letter-spacing:0.04em;}
        .title{font-size:15px;font-weight:900;color:#0F172A;margin:4px 0 6px;}
        p{margin:4px 0;font-size:12px;line-height:1.45;}
        .foot{margin-top:18px;border-top:1px solid #CBD5E1;padding-top:10px;font-size:11px;color:#64748B;display:flex;justify-content:space-between;}
        @media print{body{margin:16px;}}
      </style></head><body>
      <div class="head">
        <div>
          <div class="brand">TRIBUTCALEND</div>
          <div style="font-size:12px;color:#6D28D9;font-weight:700;">Estrategia Fiscal Inteligente · ${today}</div>
        </div>
        <svg width="104" height="104" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
          <circle cx="60" cy="60" r="55" fill="#F5F3FF" stroke="#4C1D95" stroke-width="4" />
          <circle cx="60" cy="60" r="46" fill="none" stroke="#D4AF37" stroke-width="2" stroke-dasharray="4 3" />
          <text x="60" y="50" text-anchor="middle" font-size="9" font-weight="900" fill="#2E1065">ESTRATEGIA</text>
          <text x="60" y="66" text-anchor="middle" font-size="11" font-weight="900" fill="#6D28D9">TRIBUTCALEND</text>
          <text x="60" y="81" text-anchor="middle" font-size="8" font-weight="700" fill="#B45309">COLOMBIA</text>
        </svg>
      </div>
      <div class="greet">
        <strong>Estimado ${displayName}:</strong> vemos que aún tienes beneficios fiscales que no has aprovechado al 100%. Detectamos una oportunidad real para bajar tu impuesto en la próxima declaración aplicando estas ${roadmap.length} acciones antes del cierre del año gravable.
      </div>
      ${rowsHtml}
      <div class="foot">
        <span>Generado por TributCalend · Documento estratégico informativo.</span>
        <span>Imprimir → Guardar como PDF</span>
      </div>
      <script>window.onload=function(){window.print();};</script></body></html>
    `);
    win.document.close();
  };

  const answeredProgress = finished ? 100 : Math.round(((step + (canProceed ? 1 : 0)) / STEPS.length) * 100);

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-5 space-y-6">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#160738] via-[#4C1D95] to-[#7C3AED] text-white p-6 sm:p-8 shadow-2xl space-y-4">
        <div className="absolute -right-24 -top-24 w-80 h-80 rounded-full bg-[#D4AF37]/25 blur-3xl pointer-events-none" />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-white/15 text-[#FDE68A]">
                <Crown className="w-3.5 h-3.5" /> Exclusivo Premium · Planeador Estratégico
              </span>
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-amber-400/20 text-amber-100 border border-amber-300/30">
                UVT {formatCOP(cfg.uvt)}
              </span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-extrabold">{cfg.label}</h1>
            <p className="text-sm text-violet-100">
              Responde nuestro diagnóstico guiado para descubrir exactamente qué beneficios legales estás dejando perder — <strong>qué hacer, cuándo hacerlo y por qué hacerlo</strong>.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setMode(mode === 'wizard' ? 'simulator' : 'wizard')} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-bold">
              <Calculator className="w-4 h-4" /> {mode === 'wizard' ? 'Ir a simulador COP' : 'Volver a diagnóstico'}
            </button>
            {isAdmin && (
              <button onClick={() => setShowAdmin((v) => !v)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-bold">
                <Settings className="w-4 h-4" /> Config. Admin
              </button>
            )}
          </div>
        </div>
        {cfg.useRescate9Bracket && (
          <div className="relative inline-flex items-center gap-2 text-xs bg-amber-400/15 border border-amber-300/30 text-amber-100 px-3 py-2 rounded-xl">
            <AlertTriangle className="w-4 h-4 shrink-0 text-[#FDE68A]" />
            <span>Escenario Ley de Rescate Fiscal (21 dic 2026, pendiente sanción). <strong>[VERIFICAR CON DIAN / TEXTO OFICIAL]</strong></span>
          </div>
        )}
      </div>

      {isAdmin && showAdmin && <TaxPlannerAdminPanel config={cfg} onChangeConfig={(n) => setCfg(n)} onClose={() => setShowAdmin(false)} />}
      <div className="rounded-3xl border border-violet-200 bg-gradient-to-r from-[#F5F3FF] via-white to-[#FEFCE8] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="space-y-1 max-w-2xl">
          <div className="text-sm font-black text-[#2E1065]">
            Estimado {nombreContribuyente.trim() || 'Contribuyente'}, vemos que aún tienes beneficios que no has aprovechado al 100%
          </div>
          <p className="text-xs text-slate-600">
            Detectamos una oportunidad real para bajar tu impuesto en la próxima declaración. Escribe tu nombre y descarga tu estrategia completa con el sello oficial <strong>TRIBUTCALEND</strong>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={nombreContribuyente}
            onChange={(e) => setNombreContribuyente(e.target.value)}
            placeholder="Tu nombre (ej. ALDAIR)"
            className="rounded-xl border border-violet-300 bg-white px-3 py-2 text-xs font-bold text-[#2E1065] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]"
          />
          <button
            type="button"
            onClick={printStrategyPdf}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4AF37] hover:bg-[#eab308] text-[#1E0B4B] px-4 py-2 text-xs font-black shadow cursor-pointer"
          >
            Imprimir Estrategia PDF (Sello TRIBUTCALEND)
          </button>
        </div>
      </div>
      {mode === 'wizard' ? (
        !finished ? (
          <div className="max-w-3xl mx-auto rounded-3xl border border-slate-200 bg-white shadow-lg p-6 sm:p-8 space-y-6">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-[#5B21B6]">
                <span>Pregunta {step + 1} de {STEPS.length}</span>
                <span>{answeredProgress}% completado</span>
              </div>
              <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full rounded-full bg-gradient-to-r from-[#4C1D95] via-[#7C3AED] to-[#D4AF37] transition-all duration-500" style={{ width: `${answeredProgress}%` }} />
              </div>
            </div>

            <div className="space-y-1">
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#2E1065]">{curStep.title}</h2>
              <p className="text-sm text-slate-600">{curStep.subtitle}</p>
            </div>

            <div className="grid gap-2.5">
              {curStep.options.map((opt) => {
                const selected = ans[curStep.key] === opt.value;
                return (
                  <button
                    key={opt.value}
                    onClick={() => setAns((prev) => ({ ...prev, [curStep.key]: opt.value }))}
                    className={`text-left px-4 py-3.5 rounded-2xl border transition ${
                      selected
                        ? 'border-[#7C3AED] bg-violet-50 text-[#2E1065] shadow-md ring-1 ring-[#7C3AED]/30'
                        : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-sm font-bold">{opt.label}</div>
                    {opt.desc && <div className="text-xs text-slate-500 mt-0.5">{opt.desc}</div>}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                onClick={() => setStep((s) => Math.max(0, s - 1))}
                disabled={step === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-30"
              >
                <ArrowLeft className="w-4 h-4" /> Anterior
              </button>
              <button
                onClick={() => {
                  if (!canProceed) return;
                  if (step === STEPS.length - 1) setFinished(true);
                  else setStep((s) => s + 1);
                }}
                disabled={!canProceed}
                className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#2E1065] to-[#7C3AED] text-white text-xs font-bold shadow-md hover:opacity-95 disabled:opacity-40"
              >
                {step === STEPS.length - 1 ? 'Ver mi estrategia fiscal' : 'Siguiente pregunta'} <ArrowRight className="w-4 h-4" />
              </button>
            </div>
            {!canProceed && <p className="text-[11px] text-amber-700 font-semibold text-center">Selecciona una respuesta para poder continuar.</p>}
          </div>
        ) : (
          <div className="space-y-5">
            <div className="rounded-3xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-white p-6 flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700">
                  <Sparkles className="w-4 h-4" /> Diagnóstico Completado
                </span>
                <h2 className="text-2xl font-extrabold text-[#2E1065] mt-1">
                  {roadmap.length > 0 ? `Tienes ${roadmap.length} oportunidad(es) legal(es) para bajar tu impuesto` : '¡Excelente! Ya aprovechas los beneficios tributarios clave'}
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  Aplica estas acciones antes del cierre fiscal para optimizar tu próxima declaración de renta.
                </p>
              </div>
              <button onClick={() => { setAns(EMPTY_ANS); setStep(0); setFinished(false); }} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#4C1D95] text-white text-xs font-bold hover:bg-[#2E1065]">
                <RotateCcw className="w-4 h-4" /> Repetir diagnóstico
              </button>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              {roadmap.map((it, i) => (
                <div key={i} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-2.5 hover:border-[#7C3AED] transition">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-violet-100 text-[#4C1D95]">{it.badge}</span>
                    <span className="text-[11px] font-semibold text-slate-500">{it.art}</span>
                  </div>
                  <h3 className="text-base font-extrabold text-[#0F172A]">{it.title}</h3>
                  <div className="space-y-1.5 text-xs text-slate-700">
                    <p><strong className="text-[#2E1065]">Qué hacer:</strong> {it.what}</p>
                    <p><strong className="text-[#5B21B6]">Cuándo hacerlo:</strong> {it.when}</p>
                    <p><strong className="text-emerald-700">Por qué hacerlo:</strong> {it.why}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )
      ) : (
        <div className="bg-white border border-slate-200 rounded-3xl p-6 space-y-5 shadow-sm">
          <div className="grid sm:grid-cols-3 gap-3">
            <div className="rounded-2xl bg-slate-50 p-4 border border-slate-200">
              <div className="text-xs text-slate-500">Sin planeación</div>
              <div className="text-xl font-extrabold text-slate-800">{formatCOP(simRes.impuestoSinPlaneacion)}</div>
            </div>
            <div className="rounded-2xl bg-violet-50 p-4 border border-violet-200">
              <div className="text-xs text-[#5B21B6] font-semibold">Con planeación</div>
              <div className="text-xl font-extrabold text-[#2E1065]">{formatCOP(simRes.impuestoConPlaneacion)}</div>
            </div>
            <div className="rounded-2xl bg-emerald-50 p-4 border border-emerald-200">
              <div className="text-xs text-emerald-700 font-semibold inline-flex items-center gap-1"><TrendingDown className="w-3.5 h-3.5" /> Ahorro estimado</div>
              <div className="text-xl font-extrabold text-emerald-800">{formatCOP(simRes.ahorroCop)} ({simRes.ahorroPct}%)</div>
            </div>
          </div>
          <div className="grid md:grid-cols-2 gap-4 text-xs">
            <label className="space-y-1"><span className="font-bold">Ingresos brutos: {formatCOP(simInp.ingresosBrutos)}</span><input type="range" min={0} max={450000000} step={2000000} value={simInp.ingresosBrutos} onChange={(e) => setSimInp({ ...simInp, ingresosBrutos: Number(e.target.value) })} className="w-full accent-[#7C3AED]" /></label>
            <label className="space-y-1"><span className="font-bold">Medicina prepagada: {formatCOP(simInp.medicinaPrepagada)}</span><input type="range" min={0} max={cfg.medicinaPrepagadaUvt * cfg.uvt} step={500000} value={simInp.medicinaPrepagada} onChange={(e) => setSimInp({ ...simInp, medicinaPrepagada: Number(e.target.value) })} className="w-full accent-[#7C3AED]" /></label>
            <label className="space-y-1"><span className="font-bold">AFC / FVP: {formatCOP(simInp.afcFvp)}</span><input type="range" min={0} max={80000000} step={1000000} value={simInp.afcFvp} onChange={(e) => setSimInp({ ...simInp, afcFvp: Number(e.target.value) })} className="w-full accent-[#7C3AED]" /></label>
            <label className="space-y-1"><span className="font-bold">Compras FE (1% fuera 40%): {formatCOP(simInp.comprasFacturaElectronica)}</span><input type="range" min={0} max={cfg.facturaElectronicaUvt * cfg.uvt * 100} step={2000000} value={simInp.comprasFacturaElectronica} onChange={(e) => setSimInp({ ...simInp, comprasFacturaElectronica: Number(e.target.value) })} className="w-full accent-[#7C3AED]" /></label>
            <label className="space-y-1"><span className="font-bold">Donaciones RTE (25% desc.): {formatCOP(simInp.donacionesRte)}</span><input type="range" min={0} max={40000000} step={500000} value={simInp.donacionesRte} onChange={(e) => setSimInp({ ...simInp, donacionesRte: Number(e.target.value) })} className="w-full accent-[#7C3AED]" /></label>
            <label className="space-y-1"><span className="font-bold">Dependientes (0–5): {simInp.numDependientes}</span><input type="range" min={0} max={5} step={1} value={simInp.numDependientes} onChange={(e) => setSimInp({ ...simInp, numDependientes: Number(e.target.value) })} className="w-full accent-[#7C3AED]" /></label>
          </div>
        </div>
      )}

      <div className="rounded-2xl bg-slate-50 border border-slate-200 px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-[#5B21B6] shrink-0" />
          Herramienta educativa y estratégica. No reemplaza la asesoría ni la firma de un Contador Público.
        </span>
        <span className="text-slate-500">Elaborado con base en la base de conocimiento de Contadia.</span>
      </div>
    </div>
  );
}