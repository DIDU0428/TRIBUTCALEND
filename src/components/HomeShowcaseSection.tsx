import React from 'react';
import { AlertTriangle, HeartHandshake, Scale, ShieldCheck, Sparkles, TrendingUp } from 'lucide-react';

const TOPES = [
  {
    year: 'AG 2025', uvt: '$49.799', patrimonio: '$224.096.000 (4.500 UVT)',
    ingresos: '$69.719.000 (1.400 UVT)', badge: 'Vigente / Referencia',
    cls: 'from-[#2E1065] to-[#5B21B6]',
  },
  {
    year: 'AG 2026', uvt: '$52.374', patrimonio: '$235.683.000 (4.500 UVT)',
    ingresos: '$73.323.600 (1.400 UVT)', badge: 'Año en curso',
    cls: 'from-[#4C1D95] to-[#7C3AED]',
  },
  {
    year: 'AG 2027', uvt: '$55.673 (Res. 000045/2026)', patrimonio: '$250.528.500 (4.500 UVT)',
    ingresos: '$57.900.000* (1.040 UVT*)', badge: 'Proyectado · Verificar',
    cls: 'from-[#78350F] to-[#B45309]',
  },
];

const ART241_ROWS = [
  { range: '0 a 1.090 UVT', rate: '0%', formula: '$0', tone: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  { range: '1.090 a 1.700 UVT', rate: '19%', formula: '(Base − 1.090 UVT) × 19%', tone: 'bg-violet-50 text-[#4C1D95] border-violet-200' },
  { range: '1.700 a 4.100 UVT', rate: '28%', formula: '(Base − 1.700 UVT) × 28% + 116 UVT', tone: 'bg-violet-100 text-[#3B0764] border-violet-300' },
  { range: '4.100 a 8.670 UVT', rate: '33%', formula: '(Base − 4.100 UVT) × 33% + 788 UVT', tone: 'bg-purple-100 text-purple-900 border-purple-300' },
  { range: '8.670 a 18.970 UVT', rate: '35%', formula: '(Base − 8.670 UVT) × 35% + 2.296 UVT', tone: 'bg-amber-50 text-amber-900 border-amber-200' },
  { range: '18.970 a 31.000 UVT', rate: '37%', formula: '(Base − 18.970 UVT) × 37% + 5.901 UVT', tone: 'bg-orange-50 text-orange-900 border-orange-200' },
  { range: 'Más de 31.000 UVT', rate: '39%', formula: '(Base − 31.000 UVT) × 39% + 10.352 UVT', tone: 'bg-rose-50 text-rose-900 border-rose-200' },
];

export function HomeShowcaseSection() {
  return (
    <div className="space-y-6">
      {/* 1. Marca protagonista TRIBUTCALEND con luz reflectiva tornazol */}
      <div className="relative overflow-hidden rounded-3xl border border-violet-200/80 bg-gradient-to-br from-white via-violet-50/60 to-purple-100/40 p-6 sm:p-8 shadow-lg text-center space-y-3">
        <div className="absolute -left-20 -top-20 w-56 h-56 rounded-full bg-[#7C3AED]/15 blur-3xl pointer-events-none" />
        <div className="absolute -right-20 -bottom-20 w-56 h-56 rounded-full bg-[#D4AF37]/15 blur-3xl pointer-events-none" />
        <span className="relative inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest px-3 py-1 rounded-full bg-violet-100 text-[#4C1D95] border border-violet-200">
          <Sparkles className="w-3.5 h-3.5 text-[#7C3AED]" /> Plataforma Tributaria Inteligente
        </span>
        <h2 className="relative text-4xl sm:text-5xl font-black tracking-tight tc-tornazol-text select-none">
          TRIBUTCALEND
        </h2>
        <p className="relative text-sm text-slate-600 max-w-2xl mx-auto">
          Clara, moderna y hecha para que cualquier persona cumpla con la DIAN a tiempo, sin enredos ni sanciones.
        </p>
      </div>

      {/* 2. Historia: Cómo nació TributCalend */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm flex flex-col sm:flex-row items-start gap-4">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#2E1065] to-[#7C3AED] text-[#FDE68A] flex items-center justify-center shrink-0 shadow-md">
          <HeartHandshake className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <h3 className="text-base font-extrabold text-[#2E1065]">¿Cómo nació TributCalend?</h3>
          <p className="text-sm text-slate-700 leading-relaxed">
            <strong>TributCalend</strong> nació de una idea sencilla pero poderosa: que <strong>cualquier persona común</strong> pueda entender, organizar y cumplir sus obligaciones tributarias a tiempo, <strong>sin pagar una sola sanción y ahorrando mucho dinero</strong>. Es fácil de usar, clara de entender y acompaña cada paso de tus declaraciones en Colombia.
          </p>
        </div>
      </div>

      {/* 3. Topes Tributarios Vigentes (resaltados con glow) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-extrabold text-[#2E1065] flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-[#7C3AED]" /> Topes Tributarios Vigentes (Art. 592 ET)
          </h3>
          <span className="text-xs font-semibold text-slate-500">Superar uno solo obliga a declarar</span>
        </div>
        <div className="grid sm:grid-cols-3 gap-4">
          {TOPES.map((t) => (
            <div
              key={t.year}
              className="group rounded-3xl overflow-hidden border border-slate-200 bg-white shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300"
            >
              <div className={`bg-gradient-to-r ${t.cls} text-white p-4 flex items-center justify-between`}>
                <div>
                  <div className="text-xs text-white/80 font-semibold">UVT {t.uvt}</div>
                  <div className="text-xl font-black">{t.year}</div>
                </div>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-white/20 backdrop-blur-sm">
                  {t.badge}
                </span>
              </div>
              <div className="p-4 space-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 font-semibold">Patrimonio bruto:</span>
                  <span className="font-extrabold text-[#0F172A] text-right">{t.patrimonio}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 font-semibold">Ingresos / TC / Consig.:</span>
                  <span className="font-extrabold text-[#4C1D95] text-right">{t.ingresos}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-amber-800 flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>*UVT 2027 y ajuste de umbral en AG 2027 sujetos a resolución definitiva / sanción presidencial. <strong>[VERIFICAR CON DIAN / TEXTO OFICIAL]</strong></span>
        </p>
      </section>

      {/* 4. Tarifas progresivas Art. 241 ET */}
      <section className="rounded-3xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="bg-gradient-to-r from-[#1E0B4B] via-[#4C1D95] to-[#7C3AED] text-white p-5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold flex items-center gap-2">
              <Scale className="w-5 h-5 text-[#FDE68A]" /> Tabla de Tarifas Progresivas · Art. 241 E.T.
            </h3>
            <p className="text-xs text-violet-100 mt-0.5">
              Aplica sobre tu renta líquida gravable (cada tramo solo grava la porción dentro de ese rango).
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-3 py-1 rounded-full bg-white/15">
            <ShieldCheck className="w-3.5 h-3.5 text-[#FDE68A]" /> Ley 2277 vigente
          </span>
        </div>

        <div className="p-4 grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {ART241_ROWS.map((r) => (
            <div key={r.range} className={`rounded-2xl border p-3.5 space-y-1.5 ${r.tone}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold">{r.range}</span>
                <span className="text-lg font-black">{r.rate}</span>
              </div>
              <div className="text-[11px] opacity-90">{r.formula}</div>
            </div>
          ))}
        </div>

        <div className="px-5 py-3 bg-amber-50/70 border-t border-amber-200 text-[11px] text-amber-900">
          <strong>Nota AG 2027:</strong> La Ley de Rescate Fiscal (pendiente sanción) propone un nuevo tramo del <strong>9% desde 720 UVT</strong>. <strong>[VERIFICAR CON DIAN / TEXTO OFICIAL]</strong>
        </div>
      </section>
    </div>
  );
}