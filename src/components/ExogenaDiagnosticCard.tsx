import React, { useMemo, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  CheckCircle2,
  FileSpreadsheet,
  Lock,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';

interface ExogenaDiagnosticCardProps {
  isPremium?: boolean;
  userName?: string;
  onPayWompi?: (amountCop: number, description: string) => void;
  onPayGooglePlay?: (productId: string, amountCop: number) => void;
  /** Solo para pruebas internas de Admin */
  allowAdminUnlock?: boolean;
}

const TOPES_BY_YEAR: Record<number, {
  uvt: number;
  patrimonioUvt: number;
  ingresosUvt: number;
  consumosUvt: number;
  comprasUvt: number;
  consignacionesUvt: number;
}> = {
  2025: { uvt: 49799, patrimonioUvt: 4500, ingresosUvt: 1400, consumosUvt: 1400, comprasUvt: 1400, consignacionesUvt: 1400 },
  2026: { uvt: 52374, patrimonioUvt: 4500, ingresosUvt: 1400, consumosUvt: 1400, comprasUvt: 1400, consignacionesUvt: 1400 },
};

function formatCOP(n: number): string {
  return '$' + Math.round(n).toLocaleString('es-CO');
}

export function ExogenaDiagnosticCard({
  isPremium = false,
  userName = '',
  onPayWompi,
  onPayGooglePlay,
  allowAdminUnlock = false,
}: ExogenaDiagnosticCardProps) {
  const isAndroid = Capacitor.getPlatform() === 'android';
  const priceCop = isPremium ? 5000 : 10000;
  const playProductId = isPremium ? 'exogena_diag_premium_5k' : 'exogena_diag_free_10k';

  const [taxYear, setTaxYear] = useState<number>(2025);
  const [fileName, setFileName] = useState<string>('');
  const [rowCount, setRowCount] = useState<number>(0);
  const [patrimonio, setPatrimonio] = useState<number>(0);
  const [ingresos, setIngresos] = useState<number>(0);
  const [consumosTc, setConsumosTc] = useState<number>(0);
  const [comprasTotales, setComprasTotales] = useState<number>(0);
  const [consignaciones, setConsignaciones] = useState<number>(0);
  const [unlocked, setUnlocked] = useState<boolean>(false);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    try {
      const text = await file.text();
      const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
      setRowCount(Math.max(0, lines.length - 1));
    } catch {
      setRowCount(0);
    }
  };

  const evalResult = useMemo(() => {
    const cfg = TOPES_BY_YEAR[taxYear] || TOPES_BY_YEAR[2025];
    const checks = [
      { key: 'Patrimonio bruto', val: patrimonio, limitUvt: cfg.patrimonioUvt, limitCop: cfg.patrimonioUvt * cfg.uvt },
      { key: 'Ingresos brutos', val: ingresos, limitUvt: cfg.ingresosUvt, limitCop: cfg.ingresosUvt * cfg.uvt },
      { key: 'Consumos tarjeta de crédito', val: consumosTc, limitUvt: cfg.consumosUvt, limitCop: cfg.consumosUvt * cfg.uvt },
      { key: 'Compras y consumos totales', val: comprasTotales, limitUvt: cfg.comprasUvt, limitCop: cfg.comprasUvt * cfg.uvt },
      { key: 'Consignaciones / depósitos', val: consignaciones, limitUvt: cfg.consignacionesUvt, limitCop: cfg.consignacionesUvt * cfg.uvt },
    ].map((c) => ({ ...c, exceeded: c.val > c.limitCop }));

    const exceededCount = checks.filter((c) => c.exceeded).length;
    return {
      uvt: cfg.uvt,
      checks,
      exceededCount,
      mustDeclare: exceededCount > 0,
    };
  }, [taxYear, patrimonio, ingresos, consumosTc, comprasTotales, consignaciones]);

  const handlePayClick = () => {
    const desc = `Diagnóstico Exógena DIAN AG ${taxYear} (${isPremium ? 'Tarifa Premium' : 'Tarifa Estándar'})`;
    if (isAndroid) {
      if (onPayGooglePlay) onPayGooglePlay(playProductId, priceCop);
      else alert(`Pago en Android vía Google Play Billing (${playProductId}) por ${formatCOP(priceCop)}. Configura el SKU en Play Console.`);
    } else {
      if (onPayWompi) onPayWompi(priceCop, desc);
      else alert(`Pago en Web vía Wompi por ${formatCOP(priceCop)}. Conecta WOMPI_PUBLIC_KEY y WOMPI_INTEGRITY_SECRET para abrir el checkout.`);
    }
  };

  const handlePrintReport = () => {
    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) return;
    const rows = evalResult.checks
      .map(
        (c) => `<tr>
          <td><strong>${c.key}</strong></td>
          <td>${formatCOP(c.val)}</td>
          <td>${c.limitUvt.toLocaleString('es-CO')} UVT (${formatCOP(c.limitCop)})</td>
          <td style="font-weight:800;color:${c.exceeded ? '#B91C1C' : '#047857'};">${c.exceeded ? 'SUPERA TOPE' : 'NO SUPERA'}</td>
        </tr>`
      )
      .join('');

    win.document.write(`
      <!doctype html><html lang="es"><head><meta charset="utf-8" />
      <title>Diagnóstico Exógena AG ${taxYear} — TRIBUTCALEND</title>
      <style>
        body{font-family:'Segoe UI',Arial,sans-serif;margin:32px;color:#0F172A;}
        .head{display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #4C1D95;padding-bottom:14px;margin-bottom:20px;}
        .brand{font-size:26px;font-weight:900;color:#2E1065;letter-spacing:0.06em;}
        .banner{padding:14px 18px;border-radius:12px;margin-bottom:18px;font-weight:800;font-size:16px;
          background:${evalResult.mustDeclare ? '#FEF2F2' : '#ECFDF5'};color:${evalResult.mustDeclare ? '#991B1B' : '#065F46'};
          border:1px solid ${evalResult.mustDeclare ? '#FECACA' : '#A7F3D0'};}
        table{width:100%;border-collapse:collapse;font-size:12px;}
        th{background:#2E1065;color:#fff;text-align:left;padding:9px 8px;}
        td{border-bottom:1px solid #E2E8F0;padding:8px;}
      </style></head><body>
      <div class="head">
        <div>
          <div class="brand">TRIBUTCALEND</div>
          <div style="font-size:12px;color:#6D28D9;font-weight:700;">Diagnóstico Inteligente de Exógena · AG ${taxYear}</div>
          <div style="font-size:12px;margin-top:4px;"><strong>Contribuyente:</strong> ${userName || 'No especificado'} · UVT ${formatCOP(evalResult.uvt)}</div>
        </div>
        <svg width="100" height="100" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
          <circle cx="60" cy="60" r="55" fill="#F5F3FF" stroke="#4C1D95" stroke-width="4" />
          <circle cx="60" cy="60" r="46" fill="none" stroke="#D4AF37" stroke-width="2" stroke-dasharray="4 3" />
          <text x="60" y="50" text-anchor="middle" font-size="9" font-weight="900" fill="#2E1065">DIAGNÓSTICO</text>
          <text x="60" y="66" text-anchor="middle" font-size="11" font-weight="900" fill="#6D28D9">TRIBUTCALEND</text>
          <text x="60" y="81" text-anchor="middle" font-size="8" font-weight="700" fill="#B45309">AG ${taxYear}</text>
        </svg>
      </div>
      <div class="banner">
        ${evalResult.mustDeclare ? `RESULTADO: SÍ ESTÁS OBLIGADO A DECLARAR RENTA (superas ${evalResult.exceededCount} tope${evalResult.exceededCount > 1 ? 's' : ''}).` : 'RESULTADO: CON LOS DATOS REPORTADOS, NO SUPERAS TOPES PARA DECLARAR RENTA.'}
      </div>
      <table>
        <thead><tr><th>Concepto evaluado</th><th>Tu valor</th><th>Tope legal AG ${taxYear}</th><th>Estado</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <p style="font-size:11px;color:#64748B;margin-top:20px;">Documento guía informativo basado en los valores ingresados y UVT oficial AG ${taxYear}. Verifica tu obligación final ante la DIAN o con un contador público certificado.</p>
      <script>window.onload=function(){window.print();};</script></body></html>
    `);
    win.document.close();
  };

  return (
    <section className="rounded-3xl border-2 border-violet-300 bg-white shadow-lg overflow-hidden">
      <div className="bg-gradient-to-r from-[#1E0B4B] via-[#4C1D95] to-[#7C3AED] text-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/50 px-3 py-1 text-[11px] font-black text-[#FDE68A] mb-2">
            <Sparkles className="w-3.5 h-3.5" /> PRODUCTO ESTRELLA · ¿Debo declarar renta?
          </div>
          <h2 className="text-lg sm:text-xl font-black">
            Diagnóstico Inteligente de Exógena DIAN
          </h2>
          <p className="text-xs text-violet-100 mt-1 max-w-2xl">
            Sube tu archivo de exógena (CSV/TXT) o ingresa tus totales reportados por la DIAN — <strong>sin entregar tu clave DIAN</strong> — y obtén tu dictamen profesional con sello <strong>TRIBUTCALEND</strong>.
          </p>
        </div>
        <div className="rounded-2xl bg-white/10 border border-white/25 px-4 py-2.5 text-right">
          <div className="text-[10px] uppercase font-bold text-[#FDE68A]">
            {isPremium ? 'Tu tarifa Premium' : 'Tarifa estándar'}
          </div>
          <div className="text-2xl font-black">{formatCOP(priceCop)}</div>
          <div className="text-[10px] text-violet-200">
            {isPremium ? 'Ahorras 50% por ser Premium' : 'Premium paga solo $5.000'}
          </div>
        </div>
      </div>

      <div className="p-5 sm:p-6 space-y-5">
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-dashed border-violet-300 bg-violet-50/50 p-4 flex flex-col items-start gap-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-[#2E1065]">
              <FileSpreadsheet className="w-4 h-4 text-[#6D28D9]" /> Carga tu Exógena (opcional)
            </div>
            <label className="inline-flex items-center gap-2 rounded-xl bg-[#4C1D95] hover:bg-[#3B0764] text-white px-3.5 py-2 text-xs font-bold cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> Seleccionar archivo CSV/TXT
              <input type="file" accept=".csv,.txt,.tsv" onChange={handleFileUpload} className="hidden" />
            </label>
            {fileName ? (
              <p className="text-[11px] font-semibold text-emerald-700">
                Archivo cargado: {fileName} ({rowCount} registros detectados)
              </p>
            ) : (
              <p className="text-[11px] text-slate-500">
                Descárgalo tú mismo en muisca.dian.gov.co (tu clave DIAN nunca se pide).
              </p>
            )}
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700">Año gravable a evaluar</label>
            <select
              value={taxYear}
              onChange={(e) => setTaxYear(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value={2025}>AG 2025 (UVT $49.799)</option>
              <option value={2026}>AG 2026 (UVT $52.374)</option>
            </select>
            <p className="text-[11px] text-slate-500">
              Si prefieres, digita abajo los 5 totales de tu exógena para evaluar con precisión exacta.
            </p>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[
            { label: 'Patrimonio bruto (COP)', val: patrimonio, set: setPatrimonio },
            { label: 'Ingresos brutos anuales (COP)', val: ingresos, set: setIngresos },
            { label: 'Consumos tarjeta de crédito (COP)', val: consumosTc, set: setConsumosTc },
            { label: 'Compras y consumos totales (COP)', val: comprasTotales, set: setComprasTotales },
            { label: 'Consignaciones / depósitos (COP)', val: consignaciones, set: setConsignaciones },
          ].map((f) => (
            <div key={f.label} className="rounded-xl border border-slate-200 p-3">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">{f.label}</label>
              <input
                type="number"
                min={0}
                step={1000000}
                value={f.val}
                onChange={(e) => f.set(Number(e.target.value) || 0)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </div>
          ))}
        </div>

        {/* Paywall vs Resultado */}
        {!unlocked ? (
          <div className="rounded-2xl border-2 border-amber-300 bg-gradient-to-br from-amber-50 to-violet-50 p-5 text-center space-y-3">
            <Lock className="w-8 h-8 text-[#4C1D95] mx-auto" />
            <h3 className="text-base font-black text-[#2E1065]">
              Tu diagnóstico está listo para desbloquear
            </h3>
            <p className="text-xs text-slate-600 max-w-xl mx-auto">
              Realiza el pago único de <strong>{formatCOP(priceCop)}</strong> ({isAndroid ? 'Google Play Billing' : 'Wompi'}) para ver si <strong>estás obligado o no a declarar renta</strong>, qué topes superaste y descargar tu <strong>reporte PDF con sello TRIBUTCALEND</strong>.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={handlePayClick}
                className="inline-flex items-center gap-2 rounded-xl bg-[#4C1D95] hover:bg-[#3B0764] text-white px-5 py-2.5 text-xs font-black shadow cursor-pointer"
              >
                {isAndroid ? 'Pagar con Google Play' : 'Pagar con Wompi'} · {formatCOP(priceCop)}
              </button>
              {allowAdminUnlock && (
                <button
                  type="button"
                  onClick={() => setUnlocked(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-violet-300 bg-white px-3.5 py-2.5 text-xs font-bold text-[#4C1D95] cursor-pointer"
                >
                  Vista previa Admin
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div
              className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
                evalResult.mustDeclare
                  ? 'border-rose-300 bg-rose-50 text-rose-900'
                  : 'border-emerald-300 bg-emerald-50 text-emerald-900'
              }`}
            >
              <div className="flex items-center gap-3">
                {evalResult.mustDeclare ? (
                  <ShieldAlert className="w-7 h-7 text-rose-600 shrink-0" />
                ) : (
                  <ShieldCheck className="w-7 h-7 text-emerald-600 shrink-0" />
                )}
                <div>
                  <div className="text-sm font-black">
                    {evalResult.mustDeclare
                      ? `Sí estás obligado a declarar renta (superas ${evalResult.exceededCount} tope${evalResult.exceededCount > 1 ? 's' : ''})`
                      : 'Con estos datos, NO estás obligado a declarar renta'}
                  </div>
                  <div className="text-xs opacity-90">
                    Evaluación AG {taxYear} · UVT {formatCOP(evalResult.uvt)}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handlePrintReport}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4AF37] text-[#1E0B4B] px-4 py-2 text-xs font-black cursor-pointer"
              >
                <Printer className="w-4 h-4" /> Reporte PDF con sello
              </button>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {evalResult.checks.map((c) => (
                <div
                  key={c.key}
                  className={`rounded-xl border p-3 text-xs ${
                    c.exceeded ? 'border-rose-200 bg-rose-50/50' : 'border-emerald-200 bg-emerald-50/50'
                  }`}
                >
                  <div className="font-extrabold text-[#0F172A]">{c.key}</div>
                  <div className="mt-1">Tu valor: <strong>{formatCOP(c.val)}</strong></div>
                  <div className="text-[11px] text-slate-500">Tope: {formatCOP(c.limitCop)}</div>
                  <div className={`mt-1 font-black inline-flex items-center gap-1 ${c.exceeded ? 'text-rose-700' : 'text-emerald-700'}`}>
                    <CheckCircle2 className="w-3.5 h-3.5" /> {c.exceeded ? 'SUPERA TOPE' : 'NO SUPERA'}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}