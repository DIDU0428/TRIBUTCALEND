import React, { useMemo, useState } from 'react';
import {
  BadgePercent,
  Calculator,
  CheckCircle2,
  ClipboardCheck,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';

interface QuickTaxSimulatorProps {
  taxYear: number;
  uvt: number;
  ingresos: number;
  retenciones: number;
  facturacionElectronica: number;
  isPremium?: boolean;
  onRequestElaboration?: () => void;
}

const formatCOP = (val: number) =>
  new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(val) ? val : 0);

// Cálculo orientativo según tabla progresiva Art. 241 E.T. (en UVT)
function computeTaxInUvt(baseUvt: number): number {
  if (baseUvt <= 1090) return 0;
  if (baseUvt <= 1700) return (baseUvt - 1090) * 0.19;
  if (baseUvt <= 4100) return (baseUvt - 1700) * 0.28 + 116;
  if (baseUvt <= 8670) return (baseUvt - 4100) * 0.33 + 788;
  if (baseUvt <= 18970) return (baseUvt - 8670) * 0.35 + 2296;
  if (baseUvt <= 31000) return (baseUvt - 18970) * 0.37 + 5901;
  return (baseUvt - 31000) * 0.39 + 10352;
}

export function QuickTaxSimulator({
  taxYear,
  uvt,
  ingresos,
  retenciones,
  facturacionElectronica,
  isPremium = false,
  onRequestElaboration,
}: QuickTaxSimulatorProps) {
  const [aportes, setAportes] = useState<string>('');
  const [dependientes, setDependientes] = useState<number>(0);
  const [viviendaSalud, setViviendaSalud] = useState<string>('');

  const sim = useMemo(() => {
    const aportesNum = Math.max(0, Number(aportes.replace(/[^\d]/g, '')) || 0);
    const vivSaludNum = Math.max(0, Number(viviendaSalud.replace(/[^\d]/g, '')) || 0);

    // Ingreso neto estimado descontando aportes obligatorios (INCRNGO)
    const ingresoNeto = Math.max(0, ingresos - aportesNum);

    // Deducción por dependientes (hasta 10% del ingreso bruto, tope 32 UVT/mes * 12 = 384 UVT,
    // más deducción adicional simplificada 72 UVT por dependiente máx 4 = 288 UVT orientativo)
    const dedDependientes = dependientes > 0 ? Math.min(ingresoNeto * 0.1, 384 * uvt) : 0;
    const dedDependientesExtra = Math.min(4, dependientes) * 72 * uvt;

    // Deducción 1% Facturación Electrónica (tope 240 UVT)
    const dedFE = Math.min(facturacionElectronica * 0.01, 240 * uvt);

    // Renta exenta laboral general 25% (simplificada, tope 790 UVT)
    const baseExenta = Math.max(0, ingresoNeto - dedDependientes - vivSaludNum);
    const exenta25 = Math.min(baseExenta * 0.25, 790 * uvt);

    // Límite general del 40% sobre ingreso neto (tope 1.340 UVT) para beneficios imputables
    const beneficiosSujetos = dedDependientes + vivSaludNum + exenta25;
    const limite40 = Math.min(ingresoNeto * 0.4, 1340 * uvt);
    const beneficiosAceptados = Math.min(beneficiosSujetos, limite40);

    const rentaLiquidaGravable = Math.max(
      0,
      ingresoNeto - beneficiosAceptados - dedFE - dedDependientesExtra
    );
    const baseUvt = uvt > 0 ? rentaLiquidaGravable / uvt : 0;
    const impuestoEstimado = Math.round(computeTaxInUvt(baseUvt) * uvt);
    const saldoNeto = impuestoEstimado - retenciones; // >0 pagar, <0 a favor

    return {
      ingresoNeto,
      dedFE,
      beneficiosAceptados,
      rentaLiquidaGravable,
      impuestoEstimado,
      saldoNeto,
    };
  }, [ingresos, retenciones, facturacionElectronica, uvt, aportes, dependientes, viviendaSalud]);

  const isSaldoAFavor = sim.saldoNeto < 0;

  const checklist = [
    'Certificado de ingresos y retenciones (Formulario 220) o extractos de honorarios.',
    'Certificados bancarios con saldo a 31 de diciembre y movimientos del año.',
    aportes ? 'Planillas PILA / certificado de aportes obligatorios a salud y pensión.' : null,
    dependientes > 0 ? 'Registro civil / certificado de estudios de dependientes económicos.' : null,
    viviendaSalud ? 'Certificado anual de intereses de vivienda y/o medicina prepagada.' : null,
    facturacionElectronica > 0 ? 'Soportes de facturación electrónica pagada por medios electrónicos.' : null,
  ].filter(Boolean) as string[];

  return (
    <section className="tc-fade-up rounded-3xl border border-purple-200 bg-white p-6 shadow-md space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-purple-100 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#5B21B6]">
            <Calculator className="h-3.5 w-3.5" />
            Simulador Rápido · AG {taxYear}
          </div>
          <h3 className="text-lg font-extrabold text-[#0F172A]">
            Estima tu posible saldo a pagar o a favor
          </h3>
          <p className="text-xs text-slate-600">
            Ya cargamos tus <strong>ingresos ({formatCOP(ingresos)})</strong>,{' '}
            <strong>retenciones R132 ({formatCOP(retenciones)})</strong> y{' '}
            <strong>FE 1% ({formatCOP(sim.dedFE)})</strong> desde tu Exógena. Agrega 3
            datos opcionales para ver tu escenario orientativo:
          </p>
        </div>
      </div>

      {/* 3 datos rápidos */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="space-y-1 text-xs font-bold text-slate-700">
          <span>Aportes salud y pensión (COP/año)</span>
          <input
            type="text"
            inputMode="numeric"
            placeholder="Ej. 4500000"
            value={aportes}
            onChange={(e) => setAportes(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold text-[#0F172A] focus:border-[#6D28D9] focus:bg-white focus:outline-none"
          />
        </label>

        <label className="space-y-1 text-xs font-bold text-slate-700">
          <span>Dependientes económicos</span>
          <select
            value={dependientes}
            onChange={(e) => setDependientes(Number(e.target.value))}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold text-[#0F172A] focus:border-[#6D28D9] focus:bg-white focus:outline-none"
          >
            {[0, 1, 2, 3, 4].map((n) => (
              <option key={n} value={n}>
                {n === 0 ? 'Sin dependientes' : `${n} dependiente${n > 1 ? 's' : ''}`}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1 text-xs font-bold text-slate-700">
          <span>Intereses vivienda / prepagada</span>
          <input
            type="text"
            inputMode="numeric"
            placeholder="Ej. 6000000"
            value={viviendaSalud}
            onChange={(e) => setViviendaSalud(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold text-[#0F172A] focus:border-[#6D28D9] focus:bg-white focus:outline-none"
          />
        </label>
      </div>

      {/* Resultado visual con efecto */}
      <div
        className={`rounded-2xl border p-5 flex flex-wrap items-center justify-between gap-4 ${
          isSaldoAFavor
            ? 'border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50/60'
            : 'border-purple-200 tc-shimmer-border'
        }`}
      >
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-600">
            {isSaldoAFavor ? (
              <TrendingUp className="h-4 w-4 text-emerald-600" />
            ) : (
              <TrendingDown className="h-4 w-4 text-[#5B21B6]" />
            )}
            {isSaldoAFavor
              ? 'Posible Saldo a Favor Estimado'
              : 'Posible Saldo a Pagar Estimado'}
          </div>
          <p
            className={`text-2xl sm:text-3xl font-black tracking-tight ${
              isSaldoAFavor ? 'text-emerald-700' : 'text-[#2E1065]'
            }`}
          >
            {formatCOP(Math.abs(sim.saldoNeto))}
          </p>
          <p className="text-[11px] text-slate-600">
            Impuesto estimado: <strong>{formatCOP(sim.impuestoEstimado)}</strong> ·
            Retenciones restadas: <strong>{formatCOP(retenciones)}</strong>
          </p>
        </div>

        {onRequestElaboration && (
          <button
            type="button"
            onClick={onRequestElaboration}
            className="tc-pulse-gold inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-[#2E1065] to-[#6D28D9] px-5 py-3 text-xs font-extrabold text-white shadow-lg transition hover:brightness-110"
          >
            {isPremium ? <BadgePercent className="h-4 w-4 text-[#FDE68A]" /> : <Sparkles className="h-4 w-4 text-[#FDE68A]" />}
            {isPremium
              ? 'Optimizar con 20% OFF Premium'
              : 'Optimizar mi declaración con experto'}
          </button>
        )}
      </div>

      {/* Checklist personalizado */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#2E1065]">
          <ClipboardCheck className="h-4 w-4" />
          Checklist personalizado de soportes recomendados
        </div>
        <ul className="space-y-1.5 text-xs text-slate-700">
          {checklist.map((item) => (
            <li key={item} className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>

      <p className="text-[11px] text-slate-500">
        <strong>Estimación orientativa:</strong> calculada con la tabla progresiva del
        artículo 241 E.T. usando datos preliminares de Exógena. No reemplaza la
        liquidación definitiva elaborada por un Contador Público [VERIFICAR CON DIAN /
        TEXTO OFICIAL].
      </p>
    </section>
  );
}

export default QuickTaxSimulator;