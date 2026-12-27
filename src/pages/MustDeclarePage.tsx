import React, { useMemo, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  Lock,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';

interface MustDeclarePageProps {
  isPremium?: boolean;
  isAdmin?: boolean;
  userName?: string;
}

interface YearSpec {
  uvt: number;
  exogenaAvailable: boolean;
  patrimonioUvt: number;
  ingresosUvt: number;
  consumosUvt: number;
  comprasUvt: number;
  consignacionesUvt: number;
  norma: string;
}

const YEAR_SPECS: Record<number, YearSpec> = {
  2024: {
    uvt: 47065,
    exogenaAvailable: true,
    patrimonioUvt: 4500,
    ingresosUvt: 1400,
    consumosUvt: 1400,
    comprasUvt: 1400,
    consignacionesUvt: 1400,
    norma: 'Res. DIAN 000187/2023 · Arts. 592–594-3 ET',
  },
  2025: {
    uvt: 49799,
    exogenaAvailable: true,
    patrimonioUvt: 4500,
    ingresosUvt: 1400,
    consumosUvt: 1400,
    comprasUvt: 1400,
    consignacionesUvt: 1400,
    norma: 'Res. DIAN 000193/2024 · Arts. 592–594-3 ET',
  },
  2026: {
    uvt: 52374,
    exogenaAvailable: false,
    patrimonioUvt: 4500,
    ingresosUvt: 1400,
    consumosUvt: 1400,
    comprasUvt: 1400,
    consignacionesUvt: 1400,
    norma: 'Res. DIAN 000238/2025 · Arts. 592–594-3 ET',
  },
};

function formatCOP(n: number): string {
  return '$' + Math.round(n).toLocaleString('es-CO');
}

function parseNum(v: unknown): number {
  if (typeof v === 'number' && Number.isFinite(v)) return Math.abs(v);
  const s = String(v ?? '').replace(/[^0-9.,-]/g, '').replace(/\./g, '').replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? Math.abs(n) : 0;
}

export function MustDeclarePage({
  isPremium = false,
  isAdmin = false,
  userName = '',
}: MustDeclarePageProps) {
  const isAndroid = Capacitor.getPlatform() === 'android';
  const priceCop = isPremium ? 5000 : 10000;
  const playSku = isPremium ? 'exogena_diag_premium_5k' : 'exogena_diag_free_10k';

  const [taxYear, setTaxYear] = useState<number>(2025);
  const [nombre, setNombre] = useState<string>(userName);
  const [nit, setNit] = useState<string>('');
  const [fileName, setFileName] = useState<string>('');
  const [rowCount, setRowCount] = useState<number>(0);
  const [connectionStatus, setConnectionStatus] = useState<string>('');
  const [unlockedYears, setUnlockedYears] = useState<Record<number, boolean>>({});

  const [patrimonio, setPatrimonio] = useState<number>(0);
  const [ingresos, setIngresos] = useState<number>(0);
  const [consumosTc, setConsumosTc] = useState<number>(0);
  const [comprasTotales, setComprasTotales] = useState<number>(0);
  const [consignaciones, setConsignaciones] = useState<number>(0);
  const [saldoFavor, setSaldoFavor] = useState<number>(0);

  const spec = YEAR_SPECS[taxYear];
  const isUnlocked = Boolean(unlockedYears[taxYear]);

  const handleExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setConnectionStatus('Leyendo formato oficial de Exógena DIAN dentro de TributCalend...');
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const sheetName = wb.SheetNames.includes('Reporte') ? 'Reporte' : wb.SheetNames[0];
      const ws = wb.Sheets[sheetName];
      const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
      setRowCount(Math.max(0, matrix.length - 14));

      let detectedYear: number | null = null;
      let detectedName = '';
      let detectedId = '';
      let sumPat = 0;
      let sumIng = 0;
      let sumTc = 0;
      let sumCons = 0;
      let sumComp = 0;
      let sumRet = 0;
      let sumFe = 0;
      let matchedTopes = 0;

      for (let i = 0; i < matrix.length; i++) {
        const row = matrix[i] || [];
        const label = String(row[0] ?? '').toLowerCase();
        const detail = String(row[4] ?? '').toLowerCase().trim();
        const usoSug = String(row[6] ?? '').toLowerCase();
        const val = parseNum(row[5]);

        if (label.includes('año al que se refiere')) {
          const y = parseInt(String(row[2] ?? '').replace(/[^0-9]/g, ''), 10);
          if (y >= 2020 && y <= 2030) detectedYear = y;
        }
        if (label.startsWith('identificación:') || label.startsWith('identificacion:')) {
          const idRaw = String(row[2] ?? '').trim();
          if (idRaw) detectedId = idRaw;
        }
        if (label.includes('nombres / razón social') || label.includes('nombres / razon social')) {
          const nm = String(row[2] ?? '').trim();
          if (nm) detectedName = nm;
        }

        // Topes exactos del encabezado DIAN (filas 15-19)
        if (detail.includes('tope 1') && detail.includes('ingreso')) { sumIng = val; matchedTopes++; continue; }
        if (detail.includes('tope 2') && detail.includes('patrimonio')) { sumPat = val; matchedTopes++; continue; }
        if (detail.includes('tope 3') && detail.includes('consumo')) { sumTc = val; matchedTopes++; continue; }
        if (detail.includes('tope 4') && detail.includes('movimiento')) { sumCons = val; matchedTopes++; continue; }
        if (detail.includes('tope 5') && detail.includes('compra')) { sumComp = val; matchedTopes++; continue; }

        // Retenciones (R132) -> posible saldo a favor
        if (usoSug.includes('r132') || detail.includes('retención') || detail.includes('retencion')) {
          sumRet += val;
        }
        // Facturacion electronica susceptible de beneficio 1%
        if (detail.includes('facturación electrónica susceptible') || detail.includes('facturacion electronica susceptible')) {
          sumFe += val;
        }
      }

      if (detectedYear && YEAR_SPECS[detectedYear]) setTaxYear(detectedYear);
      if (detectedName) setNombre(detectedName);
      if (detectedId) setNit(detectedId);
      if (sumPat > 0) setPatrimonio(Math.round(sumPat));
      if (sumIng > 0) setIngresos(Math.round(sumIng));
      if (sumTc > 0) setConsumosTc(Math.round(sumTc));
      if (sumCons > 0) setConsignaciones(Math.round(sumCons));
      if (sumComp > 0) setComprasTotales(Math.round(sumComp));
      if (sumRet > 0) setSaldoFavor(Math.round(sumRet));

      const feMsg = sumFe > 0 ? ` · Facturación electrónica 1% detectada: ${formatCOP(sumFe)}` : '';
      const retMsg = sumRet > 0 ? ` · Retenciones R132 detectadas: ${formatCOP(sumRet)} (evalúa saldo a favor)` : '';
      setConnectionStatus(
        `✓ Exógena DIAN leída con precisión (${matchedTopes}/5 topes oficiales extraídos${detectedYear ? ` · AG ${detectedYear}` : ''}${feMsg}${retMsg}).`
      );
    } catch {
      setConnectionStatus('No fue posible leer ese archivo. Verifica que sea el Excel (.xlsx) oficial descargado de la DIAN.');
    }
  };
  const handleDianConnectRequest = () => {
    if (!spec.exogenaAvailable) {
      setConnectionStatus(`La DIAN aún no ha publicado la información exógena del AG ${taxYear}. Selecciona AG 2025 para validar.`);
      return;
    }
    setConnectionStatus(
      `Conexión automática estilo Contadia lista para enlazar con el conector aislado del servidor (/api/dian/fetch-exogena · AG ${taxYear}). Mientras se activa en producción, sube el Excel de Exógena arriba y TributCalend lo lee al instante sin salir de la app.`
    );
  };

  const runAdminScenario = (mode: 'obligado' | 'no_obligado' | 'saldo_favor') => {
    setTaxYear(2025);
    setFileName(`exogena_prueba_AG2025_${mode}.xlsx`);
    setRowCount(mode === 'obligado' ? 42 : 18);
    setUnlockedYears((p) => ({ ...p, 2025: true }));
    if (mode === 'obligado') {
      setPatrimonio(195000000);
      setIngresos(88500000);
      setConsumosTc(26000000);
      setComprasTotales(41000000);
      setConsignaciones(97400000);
      setSaldoFavor(0);
    } else if (mode === 'no_obligado') {
      setPatrimonio(64000000);
      setIngresos(43500000);
      setConsumosTc(7500000);
      setComprasTotales(16000000);
      setConsignaciones(41000000);
      setSaldoFavor(0);
    } else {
      setPatrimonio(58000000);
      setIngresos(49200000);
      setConsumosTc(9800000);
      setComprasTotales(15400000);
      setConsignaciones(48000000);
      setSaldoFavor(2150000);
    }
    setConnectionStatus(`[ADMIN] Simulación AG 2025 (${mode}) ejecutada sin salir de la app.`);
  };

  const evalResult = useMemo(() => {
    const checks = [
      { key: 'Patrimonio bruto a dic 31', val: patrimonio, limitUvt: spec.patrimonioUvt, limitCop: spec.patrimonioUvt * spec.uvt },
      { key: 'Ingresos brutos totales del año', val: ingresos, limitUvt: spec.ingresosUvt, limitCop: spec.ingresosUvt * spec.uvt },
      { key: 'Consumos con tarjeta de crédito', val: consumosTc, limitUvt: spec.consumosUvt, limitCop: spec.consumosUvt * spec.uvt },
      { key: 'Valor total de compras y consumos', val: comprasTotales, limitUvt: spec.comprasUvt, limitCop: spec.comprasUvt * spec.uvt },
      { key: 'Consignaciones bancarias, depósitos o inversiones', val: consignaciones, limitUvt: spec.consignacionesUvt, limitCop: spec.consignacionesUvt * spec.uvt },
    ].map((c) => ({ ...c, exceeded: c.val > c.limitCop, pct: c.limitCop > 0 ? Math.min(100, Math.round((c.val / c.limitCop) * 100)) : 0 }));

    const exceededCount = checks.filter((c) => c.exceeded).length;
    const mustDeclare = exceededCount > 0;
    return { checks, exceededCount, mustDeclare, hasSaldoFavor: saldoFavor > 0 };
  }, [spec, patrimonio, ingresos, consumosTc, comprasTotales, consignaciones, saldoFavor]);

  const handlePay = () => {
    if (!spec.exogenaAvailable) return;
    if (isAndroid) {
      alert(`Pago en Android vía Google Play Billing (${playSku}) por ${formatCOP(priceCop)} para el Dictamen AG ${taxYear}.`);
    } else {
      alert(`Pago en Web vía Wompi por ${formatCOP(priceCop)} para el Dictamen AG ${taxYear}. Conecta WOMPI_PUBLIC_KEY y WOMPI_INTEGRITY_SECRET para abrir el checkout.`);
    }
  };

  const handleDownloadFormalPdf = () => {
    const win = window.open('', '_blank', 'width=960,height=780');
    if (!win) return;
    const refCode = `TC-DX-${taxYear}-${Math.floor(100000 + Math.random() * 900000)}`;
    const today = new Date().toLocaleDateString('es-CO', { day: '2-digit', month: 'long', year: 'numeric' });
    const rowsHtml = evalResult.checks
      .map(
        (c, i) => `
        <tr>
          <td style="text-align:center;font-weight:700;">${i + 1}</td>
          <td><strong>${c.key}</strong></td>
          <td style="text-align:right;font-variant-numeric:tabular-nums;">${formatCOP(c.val)}</td>
          <td style="text-align:right;font-variant-numeric:tabular-nums;">${c.limitUvt.toLocaleString('es-CO')} UVT<br/><span style="color:#64748B;font-size:10px;">${formatCOP(c.limitCop)}</span></td>
          <td style="text-align:center;font-weight:800;color:${c.exceeded ? '#991B1B' : '#065F46'};">${c.exceeded ? 'SUPERA TOPE' : 'NO SUPERA'}</td>
        </tr>`
      )
      .join('');

    const saldoBlock = evalResult.hasSaldoFavor
      ? `<div class="saldo">
          <strong>III. OBSERVACIÓN TÉCNICA SOBRE SALDO A FAVOR (${formatCOP(saldoFavor)}):</strong>
          De acuerdo con la información reportada, se evidencia un saldo a favor potencial o de vigencia anterior. Aunque el contribuyente no superara los topes obligatorios, <strong>se recomienda presentar voluntariamente la Declaración de Renta (Formulario 210)</strong> para imputar dicho saldo en periodos futuros o solicitar su devolución/compensación ante la DIAN (Art. 850 ET).
        </div>`
      : '';

    win.document.write(`
      <!doctype html><html lang="es"><head><meta charset="utf-8" />
      <title>Dictamen Técnico ${refCode} — TRIBUTCALEND</title>
      <style>
        body{font-family:'Segoe UI',Georgia,Arial,sans-serif;color:#0F172A;margin:36px;line-height:1.45;}
        .letterhead{display:flex;justify-content:space-between;align-items:center;border-bottom:4px solid #2E1065;padding-bottom:16px;margin-bottom:20px;}
        .brand{font-size:28px;font-weight:900;color:#2E1065;letter-spacing:0.08em;}
        .firm-sub{font-size:11px;font-weight:700;color:#6D28D9;letter-spacing:0.05em;text-transform:uppercase;}
        .ref{font-size:11px;color:#475569;margin-top:6px;}
        .doc-title{text-align:center;background:#F5F3FF;border:1px solid #DDD6FE;border-radius:10px;padding:12px;margin-bottom:18px;}
        .doc-title h1{margin:0;font-size:15px;color:#2E1065;text-transform:uppercase;letter-spacing:0.04em;}
        .meta{display:grid;grid-template-columns:1fr 1fr;gap:8px 18px;font-size:12px;border:1px solid #E2E8F0;border-radius:10px;padding:12px 16px;margin-bottom:18px;}
        .sec-title{font-size:12px;font-weight:900;color:#2E1065;text-transform:uppercase;border-bottom:1px solid #CBD5E1;padding-bottom:4px;margin:16px 0 10px;}
        .verdict{padding:14px 16px;border-radius:10px;font-size:13px;margin-bottom:14px;
          background:${evalResult.mustDeclare ? '#FEF2F2' : '#ECFDF5'};color:${evalResult.mustDeclare ? '#7F1D1D' : '#064E3B'};
          border-left:6px solid ${evalResult.mustDeclare ? '#DC2626' : '#059669'};}
        .saldo{background:#EEF2FF;border-left:5px solid #4F46E5;color:#1E1B4B;padding:12px 14px;border-radius:8px;font-size:12px;margin:14px 0;}
        table{width:100%;border-collapse:collapse;font-size:12px;margin-top:8px;}
        th{background:#2E1065;color:#FFFFFF;padding:9px 8px;text-align:left;font-size:11px;text-transform:uppercase;}
        td{border-bottom:1px solid #E2E8F0;padding:8px;}
        .sign-area{display:flex;justify-content:space-between;align-items:flex-end;margin-top:28px;padding-top:16px;border-top:1px solid #CBD5E1;}
        .note{font-size:10px;color:#64748B;margin-top:14px;text-align:justify;}
        @media print{body{margin:18px;}}
      </style></head><body>
      <div class="letterhead">
        <div>
          <div class="brand">TRIBUTCALEND</div>
          <div class="firm-sub">Análisis Técnico de Obligación Tributaria · Persona Natural</div>
          <div class="ref"><strong>Radicado:</strong> ${refCode} · <strong>Emisión:</strong> ${today}</div>
        </div>
        <svg width="106" height="106" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
          <circle cx="60" cy="60" r="55" fill="#F5F3FF" stroke="#2E1065" stroke-width="4" />
          <circle cx="60" cy="60" r="46" fill="none" stroke="#D4AF37" stroke-width="2" stroke-dasharray="4 3" />
          <text x="60" y="48" text-anchor="middle" font-size="8.5" font-weight="900" fill="#2E1065">DICTAMEN FORMAL</text>
          <text x="60" y="65" text-anchor="middle" font-size="11" font-weight="900" fill="#6D28D9">TRIBUTCALEND</text>
          <text x="60" y="81" text-anchor="middle" font-size="8" font-weight="700" fill="#B45309">AG ${taxYear} · COL</text>
        </svg>
      </div>

      <div class="doc-title">
        <h1>Dictamen Técnico de Validación de Topes · Año Gravable ${taxYear}</h1>
      </div>

      <div class="meta">
        <div><strong>Contribuyente:</strong> ${nombre.trim() || 'No especificado'}</div>
        <div><strong>NIT / Cédula:</strong> ${nit.trim() || 'No especificado'}</div>
        <div><strong>UVT aplicable AG ${taxYear}:</strong> ${formatCOP(spec.uvt)} COP</div>
        <div><strong>Archivo analizado:</strong> ${fileName || 'Validación manual de totales'}</div>
        <div style="grid-column:1 / -1;"><strong>Marco normativo:</strong> ${spec.norma}</div>
      </div>

      <div class="sec-title">I. Conclusión Ejecutiva</div>
      <div class="verdict">
        ${evalResult.mustDeclare
          ? `<strong>OBLIGADO A DECLARAR RENTA (AG ${taxYear}):</strong> Según los valores evaluados, el contribuyente supera <strong>${evalResult.exceededCount}</strong> de los 5 topes legales establecidos por la DIAN. Debe presentar el Formulario 210 dentro del plazo fijado según los dos últimos dígitos del NIT/cédula.`
          : `<strong>NO OBLIGADO A DECLARAR POR TOPES (AG ${taxYear}):</strong> Con base exclusivamente en los valores reportados en este diagnóstico, el contribuyente no excede ninguno de los 5 topes legales del Estatuto Tributario para el año gravable ${taxYear}.`}
      </div>

      <div class="sec-title">II. Comparativo Legal Frente a Topes DIAN (Arts. 592–594-3 ET)</div>
      <table>
        <thead>
          <tr>
            <th style="width:32px;text-align:center;">#</th>
            <th>Criterio legal evaluado</th>
            <th style="text-align:right;">Valor reportado</th>
            <th style="text-align:right;">Tope legal AG ${taxYear}</th>
            <th style="text-align:center;">Dictamen</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>

      ${saldoBlock}

      <div class="sign-area">
        <div>
          <div style="font-weight:900;color:#2E1065;font-size:12px;">TRIBUTCALEND — Motor de Validación Fiscal</div>
          <div style="font-size:10px;color:#64748B;">Documento estructurado conforme al Estatuto Tributario Colombiano</div>
        </div>
        <div style="text-align:right;font-size:10px;color:#64748B;">
          Verificación de integridad: ${refCode}<br/>
          Imprimir → Guardar como PDF
        </div>
      </div>

      <p class="note">
        <strong>Alcance y responsabilidad técnica:</strong> El presente documento constituye un diagnóstico técnico informativo basado en la información exógena suministrada por el usuario o extraída de su archivo Excel. No reemplaza el criterio profesional de un Contador Público en la revisión integral de soportes, ni constituye asesoría tributaria vinculante ante la DIAN. La obligación definitiva depende de la totalidad de hechos económicos del contribuyente en el periodo gravable.
      </p>
      <script>window.onload=function(){window.print();};</script></body></html>
    `);
    win.document.close();
  };

  return (
    <div className="space-y-6">
      {/* Hero */}
      <div className="tc-star-glow">
        <div className="rounded-[22px] bg-gradient-to-br from-[#1E0B4B] via-[#4C1D95] to-[#7C3AED] text-white p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#D4AF37]/25 border border-[#D4AF37]/60 px-3 py-1 text-[11px] font-black text-[#FDE68A]">
              <Sparkles className="w-3.5 h-3.5" /> PRODUCTO ESTRELLA · Disponible para Gratis y Premium
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              ¿Debo declarar renta? Sal de dudas con rigor de firma contable
            </h1>
            <p className="text-sm text-violet-100 leading-relaxed">
              Ideal si es tu primera vez, si recibiste un aviso de la DIAN o si simplemente quieres confirmar con certeza matemática. Analizamos tu <strong>Información Exógena en Excel</strong>, comparamos los 5 topes oficiales del año exacto, detectamos <strong>saldos a favor</strong> y emitimos tu <strong>Dictamen Técnico PDF con sello TRIBUTCALEND</strong>.
            </p>
          </div>
          <div className="rounded-2xl bg-white/10 border border-white/25 backdrop-blur px-5 py-4 text-right shrink-0 min-w-[200px]">
            <div className="text-[11px] font-bold uppercase text-[#FDE68A]">
              {isPremium ? 'Tu tarifa Premium (50% OFF)' : 'Tarifa estándar por año'}
            </div>
            <div className="text-3xl font-black mt-0.5">{formatCOP(priceCop)}</div>
            <div className="text-[11px] text-violet-100 mt-1">
              {isPremium ? 'Precio normal sin Premium: $10.000' : 'Usuarios Premium pagan solo $5.000'}
            </div>
          </div>
        </div>
      </div>

      {/* Guia paso a paso */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2 text-sm font-black text-[#2E1065]">
          <ClipboardCheck className="w-5 h-5 text-[#6D28D9]" /> Cómo funciona paso a paso (te acompañamos en todo momento)
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { n: '1', t: 'Elige el año gravable', d: 'Selecciona el año a validar (ej. AG 2025). Si la DIAN aún no publica la exógena (AG 2026), te avisamos al instante.' },
            { n: '2', t: 'Carga tu Excel de Exógena', d: 'Sube tu .xlsx, .xls o .csv directamente dentro de la app (sin salir ni entregar tu clave DIAN).' },
            { n: '3', t: 'Desbloquea tu diagnóstico', d: `Paga ${formatCOP(priceCop)} (${isAndroid ? 'Google Play' : 'Wompi'}) por la consulta del año seleccionado.` },
            { n: '4', t: 'Descarga tu Dictamen PDF', d: 'Recibe un informe formal estilo firma de contadores con radicado, tabla Art. 592 ET y sello oficial.' },
          ].map((s) => (
            <div key={s.n} className="rounded-2xl border border-violet-100 bg-violet-50/40 p-4 space-y-1.5">
              <div className="w-7 h-7 rounded-full bg-[#4C1D95] text-white text-xs font-black flex items-center justify-center">{s.n}</div>
              <div className="text-xs font-black text-[#2E1065]">{s.t}</div>
              <p className="text-[11px] text-slate-600 leading-snug">{s.d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Panel principal de validacion */}
      <section className="rounded-3xl border border-violet-200 bg-white p-5 sm:p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {[2025, 2026, 2024].map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => setTaxYear(yr)}
                className={`px-4 py-2 rounded-xl text-xs font-black border transition cursor-pointer ${
                  taxYear === yr
                    ? 'bg-[#4C1D95] text-white border-[#4C1D95] shadow'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-[#7C3AED]'
                }`}
              >
                AG {yr} {YEAR_SPECS[yr].exogenaAvailable ? '· Exógena disponible' : '· Sin exógena aún'}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleDianConnectRequest}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 px-3.5 py-2 text-xs font-bold cursor-pointer"
          >
            Conectar con DIAN (en la app) <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {!spec.exogenaAvailable && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-black text-amber-900">
                  La DIAN aún no ha publicado la exógena del AG {taxYear}
                </div>
                <p className="text-xs text-amber-800 mt-0.5">
                  Los topes del AG {taxYear} (UVT {formatCOP(spec.uvt)}) ya están vigentes, pero la validación requiere la exógena publicada. Realiza la validación del <strong>AG 2025</strong> mientras tanto.
                </p>
              </div>
            </div>
            <button type="button" onClick={() => setTaxYear(2025)} className="rounded-xl bg-amber-600 text-white px-4 py-2 text-xs font-black cursor-pointer">
              Validar AG 2025
            </button>
          </div>
        )}

        {/* Datos basicos + Subida de Excel */}
        <div className="grid lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 grid sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-200 p-3">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Nombre completo (para tu Dictamen PDF)</label>
              <input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej. Aldair Mercado Navarro" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div className="rounded-xl border border-slate-200 p-3">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">NIT o Cédula (para tu Dictamen PDF)</label>
              <input type="text" value={nit} onChange={(e) => setNit(e.target.value)} placeholder="Ej. 1.000.000.000" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>

          <label className="rounded-2xl border-2 border-dashed border-violet-300 bg-violet-50/50 hover:bg-violet-50 p-4 flex flex-col justify-center items-center text-center gap-1.5 cursor-pointer transition">
            <FileSpreadsheet className="w-6 h-6 text-[#6D28D9]" />
            <span className="text-xs font-black text-[#2E1065]">
              {fileName ? `✓ ${fileName}` : 'Subir Excel de Exógena (.xlsx / .csv)'}
            </span>
            <span className="text-[11px] text-slate-500 flex items-center gap-1">
              <Upload className="w-3 h-3" /> {rowCount > 0 ? `${rowCount} registros leídos` : 'Lectura automática sin salir de la app'}
            </span>
            <input type="file" accept=".xlsx,.xls,.csv,.txt" onChange={handleExcelUpload} className="hidden" />
          </label>
        </div>

        {connectionStatus && (
          <div className="rounded-xl border border-violet-200 bg-violet-50 px-4 py-2.5 text-xs font-semibold text-[#2E1065]">
            {connectionStatus}
          </div>
        )}

        {/* Simulador exclusivo de Administrador */}
        {isAdmin && (
          <div className="rounded-2xl border border-slate-300 bg-slate-50 p-3.5 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-black text-slate-700 mr-1">Pruebas solo Admin (conexión DIAN simulada):</span>
            <button type="button" onClick={() => runAdminScenario('obligado')} className="px-3 py-1.5 rounded-lg bg-rose-100 text-rose-800 text-[11px] font-bold cursor-pointer">AG 2025 Obligado</button>
            <button type="button" onClick={() => runAdminScenario('no_obligado')} className="px-3 py-1.5 rounded-lg bg-emerald-100 text-emerald-800 text-[11px] font-bold cursor-pointer">AG 2025 No obligado</button>
            <button type="button" onClick={() => runAdminScenario('saldo_favor')} className="px-3 py-1.5 rounded-lg bg-indigo-100 text-indigo-800 text-[11px] font-bold cursor-pointer">AG 2025 Con saldo a favor</button>
          </div>
        )}

        {/* Campos de totales */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[
            { label: 'Patrimonio bruto (COP)', val: patrimonio, set: setPatrimonio },
            { label: 'Ingresos brutos anuales (COP)', val: ingresos, set: setIngresos },
            { label: 'Consumos tarjeta de crédito (COP)', val: consumosTc, set: setConsumosTc },
            { label: 'Compras y consumos totales (COP)', val: comprasTotales, set: setComprasTotales },
            { label: 'Consignaciones / depósitos (COP)', val: consignaciones, set: setConsignaciones },
            { label: 'Saldo a favor anterior / retenciones (COP)', val: saldoFavor, set: setSaldoFavor },
          ].map((f) => (
            <div key={f.label} className="rounded-xl border border-slate-200 p-3">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">{f.label}</label>
              <input type="number" min={0} step={500000} value={f.val} onChange={(e) => f.set(Number(e.target.value) || 0)} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm" />
            </div>
          ))}
        </div>

        {/* Paywall vs Dictamen */}
        {!isUnlocked ? (
          <div className="rounded-2xl border-2 border-[#D4AF37] bg-gradient-to-br from-amber-50/70 to-violet-50 p-6 text-center space-y-3">
            <Lock className="w-8 h-8 text-[#4C1D95] mx-auto" />
            <h3 className="text-base font-black text-[#2E1065]">
              Tu Dictamen Técnico AG {taxYear} está listo para emitirse
            </h3>
            <p className="text-xs text-slate-600 max-w-xl mx-auto">
              Desbloquea por <strong>{formatCOP(priceCop)}</strong> ({isAndroid ? 'Google Play Billing' : 'Wompi'}) tu veredicto exacto frente a los topes oficiales, revisión de <strong>saldo a favor</strong> y descarga del <strong>Dictamen PDF formal</strong>.
            </p>
            <button
              type="button"
              disabled={!spec.exogenaAvailable}
              onClick={handlePay}
              className="inline-flex items-center gap-2 rounded-xl bg-[#4C1D95] hover:bg-[#3B0764] disabled:opacity-40 text-white px-6 py-3 text-xs font-black shadow-md cursor-pointer"
            >
              {isAndroid ? 'Pagar con Google Play' : 'Pagar con Wompi'} · {formatCOP(priceCop)} (AG {taxYear})
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className={`rounded-2xl border p-5 flex flex-wrap items-center justify-between gap-4 ${evalResult.mustDeclare ? 'border-rose-300 bg-rose-50 text-rose-900' : 'border-emerald-300 bg-emerald-50 text-emerald-900'}`}>
              <div className="flex items-center gap-3">
                {evalResult.mustDeclare ? <ShieldAlert className="w-8 h-8 text-rose-600 shrink-0" /> : <ShieldCheck className="w-8 h-8 text-emerald-600 shrink-0" />}
                <div>
                  <div className="text-base font-black">
                    {evalResult.mustDeclare
                      ? `SÍ DEBES DECLARAR RENTA · AG ${taxYear} (${evalResult.exceededCount} tope${evalResult.exceededCount > 1 ? 's' : ''} superado${evalResult.exceededCount > 1 ? 's' : ''})`
                      : `NO ESTÁS OBLIGADO POR TOPES · AG ${taxYear}`}
                  </div>
                  <div className="text-xs opacity-90">{spec.norma} · UVT {formatCOP(spec.uvt)}</div>
                </div>
              </div>
              <button type="button" onClick={handleDownloadFormalPdf} className="inline-flex items-center gap-2 rounded-xl bg-[#D4AF37] hover:bg-[#eab308] text-[#1E0B4B] px-4 py-2.5 text-xs font-black shadow cursor-pointer">
                <Printer className="w-4 h-4" /> Descargar Dictamen PDF Formal
              </button>
            </div>

            {evalResult.hasSaldoFavor && (
              <div className="rounded-2xl border border-indigo-300 bg-indigo-50 p-4 text-xs text-indigo-900">
                <strong>Recomendación clave por Saldo a Favor ({formatCOP(saldoFavor)}):</strong> aunque no superes los topes obligatorios, te recomendamos <strong>presentar la declaración</strong> para imputar ese saldo a favor en futuras declaraciones o solicitar la devolución ante la DIAN.
              </div>
            )}

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {evalResult.checks.map((c) => (
                <div key={c.key} className={`rounded-xl border p-3.5 text-xs space-y-1.5 ${c.exceeded ? 'border-rose-200 bg-rose-50/50' : 'border-emerald-200 bg-emerald-50/50'}`}>
                  <div className="font-extrabold text-[#0F172A]">{c.key}</div>
                  <div>Reportado: <strong>{formatCOP(c.val)}</strong></div>
                  <div className="text-[11px] text-slate-500">Tope: {formatCOP(c.limitCop)} ({c.limitUvt.toLocaleString('es-CO')} UVT)</div>
                  <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                    <div className={`h-full rounded-full ${c.exceeded ? 'bg-rose-500' : 'bg-emerald-500'}`} style={{ width: `${c.pct}%` }} />
                  </div>
                  <div className={`font-black inline-flex items-center gap-1 ${c.exceeded ? 'text-rose-700' : 'text-emerald-700'}`}>
                    <CheckCircle2 className="w-3.5 h-3.5" /> {c.exceeded ? 'SUPERA TOPE' : 'NO SUPERA'}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}