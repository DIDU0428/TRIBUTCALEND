import React, { useMemo, useState } from 'react';
import {
  BatteryCharging,
  Calculator,
  Printer,
  ShieldCheck,
  Sparkles,
  Sun,
  TrendingDown,
} from 'lucide-react';

const UVT_2026 = 52374;

function formatCOP(n: number): string {
  return '$' + Math.round(n).toLocaleString('es-CO');
}

function calcTaxArt241(taxableCop: number, uvt: number): number {
  const u = Math.max(0, taxableCop / uvt);
  let taxUvt = 0;
  if (u <= 1090) taxUvt = 0;
  else if (u <= 1700) taxUvt = (u - 1090) * 0.19;
  else if (u <= 4100) taxUvt = (u - 1700) * 0.28 + 116;
  else if (u <= 8670) taxUvt = (u - 4100) * 0.33 + 788;
  else if (u <= 18970) taxUvt = (u - 8670) * 0.35 + 2296;
  else if (u <= 31000) taxUvt = (u - 18970) * 0.37 + 5901;
  else taxUvt = (u - 31000) * 0.39 + 10352;
  return taxUvt * uvt;
}

export function TaxPlannerProCard() {
  const [nombre, setNombre] = useState('');
  const [perfil, setPerfil] = useState<'asalariado' | 'independiente'>('independiente');
  const [ingresoMensual, setIngresoMensual] = useState(12000000);
  const [prepagadaAnual, setPrepagadaAnual] = useState(0);
  const [hipotecaAnual, setHipotecaAnual] = useState(0);
  const [afcFvpAnual, setAfcFvpAnual] = useState(0);
  const [dependientesExtra, setDependientesExtra] = useState(0);
  const [comprasFeAnual, setComprasFeAnual] = useState(0);
  const [donacionesRte, setDonacionesRte] = useState(0);
  const [inversionVerde, setInversionVerde] = useState(0); // Paneles solares / vehículo eléctrico
  const [aniosAmortVerde, setAniosAmortVerde] = useState(5);

  const calc = useMemo(() => {
    const uvt = UVT_2026;
    const ingresoAnual = Math.max(0, ingresoMensual) * 12;

    // Seguridad social (INCRGO)
    const ibcMensual =
      perfil === 'independiente'
        ? Math.max(1423500, ingresoMensual * 0.4)
        : ingresoMensual;
    const aporteSaludPensionAnual =
      perfil === 'independiente'
        ? ibcMensual * 0.285 * 12 // 12.5% salud + 16% pensión
        : ingresoMensual * 0.08 * 12; // 4% salud + 4% pensión empleado

    const ingresosNetos = Math.max(0, ingresoAnual - aporteSaludPensionAnual);

    // Base SIN estrategia (solo INCRGO + renta exenta laboral base 25%)
    const exentaBase25 = Math.min(ingresosNetos * 0.25, 790 * uvt);
    const rentaLiquidaSin = Math.max(0, ingresosNetos - Math.min(exentaBase25, 1340 * uvt));
    const impuestoSin = calcTaxArt241(rentaLiquidaSin, uvt);

    // Deducciones DENTRO del límite 40% / 1.340 UVT
    const dedPrepagada = Math.min(prepagadaAnual, 16 * 12 * uvt);
    const dedHipoteca = Math.min(hipotecaAnual, 1200 * uvt);
    const dedAfcFvp = Math.min(afcFvpAnual, Math.min(ingresoAnual * 0.3, 3800 * uvt));
    const dedDentroRaw = dedPrepagada + dedHipoteca + dedAfcFvp + exentaBase25;
    const limiteGlobal40 = Math.min(ingresosNetos * 0.4, 1340 * uvt);
    const dedDentroAplicada = Math.min(dedDentroRaw, limiteGlobal40);

    // Deducciones FUERA del límite 40%
    const depExtraCount = perfil === 'asalariado' ? Math.min(4, Math.max(0, dependientesExtra)) : 0;
    const dedDepExtra = depExtraCount * 72 * uvt;
    const dedFe1Pct = Math.min(comprasFeAnual * 0.01, 240 * uvt);

    // Inversión verde (Ley 1715 / 2099: hasta 50% de la inversión amortizado)
    const dedVerdeTotal = Math.max(0, inversionVerde) * 0.5;
    const dedVerdeAnual =
      aniosAmortVerde > 0
        ? Math.min(dedVerdeTotal / aniosAmortVerde, ingresosNetos * 0.5)
        : 0;

    const rentaLiquidaCon = Math.max(
      0,
      ingresosNetos - dedDentroAplicada - dedDepExtra - dedFe1Pct - dedVerdeAnual
    );

    const impuestoAntesDesc = calcTaxArt241(rentaLiquidaCon, uvt);
    const descuentoDonaciones = Math.min(donacionesRte * 0.25, impuestoAntesDesc * 0.25);
    const impuestoCon = Math.max(0, impuestoAntesDesc - descuentoDonaciones);

    const ahorroAnual = Math.max(0, impuestoSin - impuestoCon);
    const ahorroPct = impuestoSin > 0 ? Math.round((ahorroAnual / impuestoSin) * 100) : 0;

    return {
      ingresoAnual,
      ibcMensual,
      aporteSaludPensionAnual,
      rentaLiquidaSin,
      rentaLiquidaCon,
      impuestoSin,
      impuestoCon,
      dedDentroAplicada,
      dedDepExtra,
      dedFe1Pct,
      dedVerdeAnual,
      descuentoDonaciones,
      ahorroAnual,
      ahorroPct,
    };
  }, [
    perfil,
    ingresoMensual,
    prepagadaAnual,
    hipotecaAnual,
    afcFvpAnual,
    dependientesExtra,
    comprasFeAnual,
    donacionesRte,
    inversionVerde,
    aniosAmortVerde,
  ]);

  const maxBar = Math.max(1, calc.impuestoSin, calc.impuestoCon);

  const handlePrintStrategy = () => {
    const win = window.open('', '_blank', 'width=920,height=720');
    if (!win) return;
    const today = new Date().toLocaleDateString('es-CO', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });

    win.document.write(`
      <!doctype html>
      <html lang="es">
      <head>
        <meta charset="utf-8" />
        <title>Estrategia Fiscal PRO — TributCalend</title>
        <style>
          body { font-family: 'Segoe UI', Arial, sans-serif; color: #0F172A; margin: 32px; }
          .head { display:flex; justify-content:space-between; align-items:center; border-bottom:3px solid #4C1D95; padding-bottom:14px; margin-bottom:20px; }
          .brand { font-size:26px; font-weight:900; color:#2E1065; letter-spacing:0.06em; }
          .sub { font-size:12px; color:#6D28D9; font-weight:600; }
          .kpis { display:grid; grid-template-columns:repeat(3,1fr); gap:12px; margin:16px 0 22px; }
          .kpi { border:1px solid #DDD6FE; background:#F5F3FF; border-radius:12px; padding:12px; }
          .kpi .lbl { font-size:11px; color:#5B21B6; font-weight:700; text-transform:uppercase; }
          .kpi .val { font-size:20px; font-weight:900; color:#2E1065; margin-top:4px; }
          table { width:100%; border-collapse:collapse; font-size:12px; margin-bottom:18px; }
          th { background:#2E1065; color:#fff; text-align:left; padding:9px 8px; }
          td { border-bottom:1px solid #E2E8F0; padding:8px; }
          .note { background:#FFFBEB; border:1px solid #FDE68A; color:#78350F; padding:10px 12px; border-radius:10px; font-size:11px; }
          .foot { margin-top:20px; border-top:1px solid #CBD5E1; padding-top:10px; font-size:11px; color:#64748B; display:flex; justify-content:space-between; }
          @media print { body { margin:16px; } }
        </style>
      </head>
      <body>
        <div class="head">
          <div>
            <div class="brand">TRIBUTCALEND</div>
            <div class="sub">Estrategia Fiscal Personalizada PRO · Perfil: ${perfil === 'independiente' ? 'Independiente (PILA 40%)' : 'Empleado (Asalariado)'}</div>
            <div style="font-size:12px;margin-top:4px;"><strong>Contribuyente:</strong> ${nombre.trim() || 'No especificado'} · <strong>Fecha:</strong> ${today}</div>
          </div>
          <svg width="104" height="104" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
            <circle cx="60" cy="60" r="55" fill="#F5F3FF" stroke="#4C1D95" stroke-width="4" />
            <circle cx="60" cy="60" r="46" fill="none" stroke="#D4AF37" stroke-width="2" stroke-dasharray="4 3" />
            <text x="60" y="50" text-anchor="middle" font-size="9" font-weight="900" fill="#2E1065">ESTRATEGIA PRO</text>
            <text x="60" y="66" text-anchor="middle" font-size="11" font-weight="900" fill="#6D28D9">TRIBUTCALEND</text>
            <text x="60" y="81" text-anchor="middle" font-size="8" font-weight="700" fill="#B45309">COLOMBIA · ${UVT_2026.toLocaleString('es-CO')}</text>
          </svg>
        </div>

        <div class="kpis">
          <div class="kpi"><div class="lbl">Impuesto sin estrategia</div><div class="val">${formatCOP(calc.impuestoSin)}</div></div>
          <div class="kpi"><div class="lbl">Impuesto con estrategia</div><div class="val">${formatCOP(calc.impuestoCon)}</div></div>
          <div class="kpi" style="background:#ECFDF5;border-color:#A7F3D0;"><div class="lbl" style="color:#047857;">Ahorro anual estimado</div><div class="val" style="color:#065F46;">${formatCOP(calc.ahorroAnual)} (${calc.ahorroPct}%)</div></div>
        </div>

        <table>
          <thead><tr><th>Qué hacer (beneficio / escenario)</th><th>Monto aplicado estimado</th><th>Cuándo / Por qué hacerlo</th></tr></thead>
          <tbody>
            <tr><td><strong>Seguridad social (INCRGO)</strong></td><td>${formatCOP(calc.aporteSaludPensionAnual)}</td><td>Pago mensual (${perfil === 'independiente' ? 'IBC 40% PILA' : 'nómina'}). Reduce base gravable antes de deducciones.</td></tr>
            <tr><td><strong>Deducciones + exenta 25% (límite 40% / 1.340 UVT)</strong></td><td>${formatCOP(calc.dedDentroAplicada)}</td><td>Prepagada, intereses vivienda y AFC/FVP pagados antes de dic 31.</td></tr>
            <tr><td><strong>Dependientes adicionales (Art. 336 num. 3)</strong></td><td>${formatCOP(calc.dedDepExtra)}</td><td>Solo asalariado (Dto. 2231/2025). Fuera del límite 40%.</td></tr>
            <tr><td><strong>1% Factura electrónica (Art. 336 num. 5)</strong></td><td>${formatCOP(calc.dedFe1Pct)}</td><td>Pagar compras con medio electrónico y exigir FE. Fuera del límite 40%.</td></tr>
            <tr><td><strong>Energía limpia / Vehículo eléctrico (Ley 1715)</strong></td><td>${formatCOP(calc.dedVerdeAnual)}</td><td>Deducción especial hasta 50% en amortización anual. <strong>[VERIFICAR CON DIAN / TEXTO OFICIAL]</strong></td></tr>
            <tr><td><strong>Donaciones RTE (descuento tributario 25%)</strong></td><td>${formatCOP(calc.descuentoDonaciones)}</td><td>Resta directo del impuesto a pagar con certificado RTE firmado.</td></tr>
          </tbody>
        </table>

        <div class="note">
          <strong>Nota técnica:</strong> Estimación referencial basada en UVT 2026 (${formatCOP(UVT_2026)} COP) y Art. 241 ET. No reemplaza la liquidación definitiva de un contador público. Los incentivos de energía limpia / vehículos eléctricos requieren certificación técnica UPME y validación vigente. <strong>[VERIFICAR CON DIAN / TEXTO OFICIAL]</strong>
        </div>

        <div class="foot">
          <span>Generado por TributCalend · Planeador Fiscal Estratégico PRO</span>
          <span>Imprimir → Guardar como PDF</span>
        </div>
        <script>window.onload = function(){ window.print(); };</script>
      </body>
      </html>
    `);
    win.document.close();
  };

  return (
    <section className="rounded-3xl border border-violet-200 bg-white shadow-sm overflow-hidden">
      <div className="bg-gradient-to-r from-[#1E0B4B] via-[#4C1D95] to-[#7C3AED] text-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold text-[#FDE68A] mb-2">
            <Sparkles className="w-3.5 h-3.5" /> Simulador Estratégico PRO
          </div>
          <h2 className="text-lg sm:text-xl font-extrabold flex items-center gap-2">
            <Calculator className="w-5 h-5 text-[#FDE68A]" /> Comparativa Antes vs. Después + Energía Limpia & PILA
          </h2>
          <p className="text-xs text-violet-100 mt-1">
            Modela escenarios reales en COP (independiente/asalariado, paneles solares, vehículo eléctrico, AFC/FVP, 1% FE) y exporta tu estrategia en PDF.
          </p>
        </div>
        <button
          type="button"
          onClick={handlePrintStrategy}
          className="inline-flex items-center gap-2 rounded-xl bg-[#D4AF37] hover:bg-[#eab308] text-[#1E0B4B] px-4 py-2.5 text-xs font-black shadow cursor-pointer"
        >
          <Printer className="w-4 h-4" /> Estrategia PDF con sello
        </button>
      </div>

      <div className="p-5 sm:p-6 space-y-6">
        {/* Perfil & Nombre */}
        <div className="grid sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Nombre para tu PDF</label>
            <input
              type="text"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Ej. Carlos Pérez"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#7C3AED]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Perfil fiscal</label>
            <select
              value={perfil}
              onChange={(e) => setPerfil(e.target.value as 'asalariado' | 'independiente')}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#7C3AED]"
            >
              <option value="independiente">Independiente (PILA IBC 40%)</option>
              <option value="asalariado">Asalariado (nómina + dep. extra)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Ingreso mensual bruto (COP)</label>
            <input
              type="number"
              min={0}
              step={500000}
              value={ingresoMensual}
              onChange={(e) => setIngresoMensual(Number(e.target.value) || 0)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#7C3AED]"
            />
          </div>
        </div>

        {/* Inputs de beneficios */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div className="rounded-2xl border border-slate-200 p-3 space-y-1">
            <label className="text-[11px] font-bold text-slate-600">Medicina prepagada anual (COP)</label>
            <input type="number" min={0} step={500000} value={prepagadaAnual} onChange={(e) => setPrepagadaAnual(Number(e.target.value) || 0)} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm" />
          </div>
          <div className="rounded-2xl border border-slate-200 p-3 space-y-1">
            <label className="text-[11px] font-bold text-slate-600">Intereses vivienda anual (COP)</label>
            <input type="number" min={0} step={500000} value={hipotecaAnual} onChange={(e) => setHipotecaAnual(Number(e.target.value) || 0)} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm" />
          </div>
          <div className="rounded-2xl border border-slate-200 p-3 space-y-1">
            <label className="text-[11px] font-bold text-slate-600">Aportes AFC / FVP anual (COP)</label>
            <input type="number" min={0} step={1000000} value={afcFvpAnual} onChange={(e) => setAfcFvpAnual(Number(e.target.value) || 0)} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm" />
          </div>
          <div className="rounded-2xl border border-slate-200 p-3 space-y-1">
            <label className="text-[11px] font-bold text-slate-600">Compras con factura electrónica (COP)</label>
            <input type="number" min={0} step={1000000} value={comprasFeAnual} onChange={(e) => setComprasFeAnual(Number(e.target.value) || 0)} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm" />
          </div>
          <div className="rounded-2xl border border-slate-200 p-3 space-y-1">
            <label className="text-[11px] font-bold text-slate-600">Donaciones RTE anual (COP)</label>
            <input type="number" min={0} step={500000} value={donacionesRte} onChange={(e) => setDonacionesRte(Number(e.target.value) || 0)} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm" />
          </div>
          <div className="rounded-2xl border border-slate-200 p-3 space-y-1">
            <label className="text-[11px] font-bold text-slate-600">
              Dependientes extra {perfil === 'independiente' ? '(solo asalariado)' : '(0–4)'}
            </label>
            <input
              type="number"
              min={0}
              max={4}
              disabled={perfil !== 'asalariado'}
              value={perfil === 'asalariado' ? dependientesExtra : 0}
              onChange={(e) => setDependientesExtra(Number(e.target.value) || 0)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm disabled:bg-slate-100"
            />
          </div>
        </div>

        {/* Bloque Energía limpia / Vehículo eléctrico */}
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-extrabold text-emerald-900">
              <Sun className="w-4 h-4 text-emerald-600" />
              <BatteryCharging className="w-4 h-4 text-emerald-600" />
              Paneles solares / Vehículo eléctrico (Ley 1715 / 2099)
            </div>
            <span className="text-[10px] font-bold rounded-full bg-amber-100 text-amber-900 px-2.5 py-0.5">
              [VERIFICAR CON DIAN / UPME]
            </span>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-emerald-900 mb-1">Inversión estimada (COP)</label>
              <input
                type="number"
                min={0}
                step={5000000}
                value={inversionVerde}
                onChange={(e) => setInversionVerde(Number(e.target.value) || 0)}
                className="w-full rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-emerald-900 mb-1">Años para amortizar (1–15 años)</label>
              <input
                type="number"
                min={1}
                max={15}
                value={aniosAmortVerde}
                onChange={(e) => setAniosAmortVerde(Math.min(15, Math.max(1, Number(e.target.value) || 1)))}
                className="w-full rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-sm"
              />
            </div>
          </div>
        </div>

        {/* Resultados visuales */}
        <div className="grid md:grid-cols-3 gap-3">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="text-[11px] font-bold uppercase text-slate-500">Impuesto sin estrategia</div>
            <div className="text-xl font-black text-slate-800 mt-1">{formatCOP(calc.impuestoSin)}</div>
            <div className="mt-2 h-2.5 rounded-full bg-slate-200 overflow-hidden">
              <div className="h-full bg-slate-500 rounded-full transition-all duration-500" style={{ width: `${(calc.impuestoSin / maxBar) * 100}%` }} />
            </div>
          </div>
          <div className="rounded-2xl border border-violet-200 bg-violet-50/70 p-4">
            <div className="text-[11px] font-bold uppercase text-[#5B21B6]">Impuesto con estrategia</div>
            <div className="text-xl font-black text-[#2E1065] mt-1">{formatCOP(calc.impuestoCon)}</div>
            <div className="mt-2 h-2.5 rounded-full bg-violet-200 overflow-hidden">
              <div className="h-full bg-[#6D28D9] rounded-full transition-all duration-500" style={{ width: `${(calc.impuestoCon / maxBar) * 100}%` }} />
            </div>
          </div>
          <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4">
            <div className="text-[11px] font-bold uppercase text-emerald-800 flex items-center gap-1">
              <TrendingDown className="w-3.5 h-3.5" /> Ahorro anual estimado
            </div>
            <div className="text-xl font-black text-emerald-900 mt-1">{formatCOP(calc.ahorroAnual)}</div>
            <div className="text-xs font-bold text-emerald-700 mt-1">
              {calc.ahorroPct}% menos · PILA/Seg. Social: {formatCOP(calc.aporteSaludPensionAnual)}/año
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-slate-500">
          <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
          Estimación pedagógica con UVT 2026 ({formatCOP(UVT_2026)} COP). Verifica tu caso exacto con tu contador o resolución DIAN vigente.
        </div>
      </div>
    </section>
  );
}