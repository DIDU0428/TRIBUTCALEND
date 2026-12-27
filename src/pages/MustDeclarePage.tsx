import React, { useEffect, useMemo, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  Lock,
  Printer,
  Receipt,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  ToggleLeft,
  ToggleRight,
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

const FREE_MODE_KEY = 'tc_must_declare_free_mode_v1';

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

  // Modo prueba GRATIS configurable por Admin (se guarda en localStorage)
  const [freeTestMode, setFreeTestMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(FREE_MODE_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(FREE_MODE_KEY, String(freeTestMode));
    } catch {
      /* ignore */
    }
  }, [freeTestMode]);

  const effectivePriceCop = freeTestMode ? 0 : isPremium ? 5000 : 10000;
  const playSku = isPremium ? 'exogena_diag_premium_5k' : 'exogena_diag_free_10k';

  const [taxYear, setTaxYear] = useState<number>(2025);
  const [nombre, setNombre] = useState<string>(userName);
  const [nit, setNit] = useState<string>('');
  const [fileName, setFileName] = useState<string>('');
  const [rowCount, setRowCount] = useState<number>(0);
  const [entitiesCount, setEntitiesCount] = useState<number>(0);
  const [facturacionElec, setFacturacionElec] = useState<number>(0);
  const [statusMsg, setStatusMsg] = useState<string>('');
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
    setStatusMsg('Analizando hoja oficial "Reporte" de tu Exógena DIAN...');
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
      const entities = new Set<string>();

      for (let i = 0; i < matrix.length; i++) {
        const row = matrix[i] || [];
        const label = String(row[0] ?? '').toLowerCase();
        const reporter = String(row[1] ?? '').trim();
        const detail = String(row[4] ?? '').toLowerCase().trim();
        const usoSug = String(row[6] ?? '').toLowerCase();
        const val = parseNum(row[5]);

        if (i >= 19 && reporter) entities.add(reporter.toUpperCase());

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

        if (detail.includes('tope 1') && detail.includes('ingreso')) { sumIng = val; matchedTopes++; continue; }
        if (detail.includes('tope 2') && detail.includes('patrimonio')) { sumPat = val; matchedTopes++; continue; }
        if (detail.includes('tope 3') && detail.includes('consumo')) { sumTc = val; matchedTopes++; continue; }
        if (detail.includes('tope 4') && detail.includes('movimiento')) { sumCons = val; matchedTopes++; continue; }
        if (detail.includes('tope 5') && detail.includes('compra')) { sumComp = val; matchedTopes++; continue; }

        if (usoSug.includes('r132') || detail.includes('retención') || detail.includes('retencion')) {
          sumRet += val;
        }
        if (detail.includes('facturación electrónica susceptible') || detail.includes('facturacion electronica susceptible')) {
          sumFe += val;
        }
      }

      if (detectedYear && YEAR_SPECS[detectedYear]) setTaxYear(detectedYear);
      if (detectedName) setNombre(detectedName);
      if (detectedId) setNit(detectedId);
      setEntitiesCount(entities.size);
      setFacturacionElec(Math.round(sumFe));
      if (sumPat > 0) setPatrimonio(Math.round(sumPat));
      if (sumIng > 0) setIngresos(Math.round(sumIng));
      if (sumTc > 0) setConsumosTc(Math.round(sumTc));
      if (sumCons > 0) setConsignaciones(Math.round(sumCons));
      if (sumComp > 0) setComprasTotales(Math.round(sumComp));
      if (sumRet > 0) setSaldoFavor(Math.round(sumRet));

      setStatusMsg(
        `✓ Exógena DIAN procesada con precisión: ${matchedTopes}/5 topes oficiales extraídos, ${entities.size} entidades reportantes${detectedYear ? `, AG ${detectedYear}` : ''}. Ya puedes ver tu Dictamen.`
      );
    } catch {
      setStatusMsg('No fue posible leer ese archivo. Verifica que sea el Excel (.xlsx) oficial descargado de la DIAN.');
    }
  };

  const runAdminScenario = (mode: 'obligado' | 'no_obligado' | 'saldo_favor') => {
    setTaxYear(2025);
    setFileName(`exogena_demo_AG2025_${mode}.xlsx`);
    setRowCount(mode === 'obligado' ? 48 : 19);
    setEntitiesCount(mode === 'obligado' ? 9 : 4);
    setFacturacionElec(mode === 'obligado' ? 42000000 : 18500000);
    setUnlockedYears((p) => ({ ...p, 2025: true }));
    if (mode === 'obligado') {
      setPatrimonio(210000000);
      setIngresos(92000000);
      setConsumosTc(29500000);
      setComprasTotales(44000000);
      setConsignaciones(105000000);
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
    setStatusMsg(`[ADMIN] Escenario AG 2025 (${mode}) cargado sin salir de la app.`);
  };

  const evalResult = useMemo(() => {
    const checks = [
      { key: 'Patrimonio bruto a dic 31', val: patrimonio, limitUvt: spec.patrimonioUvt, limitCop: spec.patrimonioUvt * spec.uvt },
      { key: 'Ingresos brutos totales del año', val: ingresos, limitUvt: spec.ingresosUvt, limitCop: spec.ingresosUvt * spec.uvt },
      { key: 'Consumos con tarjeta de crédito', val: consumosTc, limitUvt: spec.consumosUvt, limitCop: spec.consumosUvt * spec.uvt },
      { key: 'Compras y consumos totales', val: comprasTotales, limitUvt: spec.comprasUvt, limitCop: spec.comprasUvt * spec.uvt },
      { key: 'Consignaciones / depósitos / inversiones', val: consignaciones, limitUvt: spec.consignacionesUvt, limitCop: spec.consignacionesUvt * spec.uvt },
    ].map((c) => {
      const ratio = c.limitCop > 0 ? Math.round((c.val / c.limitCop) * 100) : 0;
      const exceeded = c.val > c.limitCop;
      const risk = exceeded ? 'SUPERA TOPE' : ratio >= 80 ? 'CERCA AL TOPE' : 'BAJO';
      return { ...c, exceeded, ratio, barPct: Math.min(100, ratio), risk };
    });

    const exceededCount = checks.filter((c) => c.exceeded).length;
    const dedFe1Pct = Math.min(facturacionElec * 0.01, 240 * spec.uvt);
    return {
      checks,
      exceededCount,
      mustDeclare: exceededCount > 0,
      hasSaldoFavor: saldoFavor > 0,
      dedFe1Pct,
    };
  }, [spec, patrimonio, ingresos, consumosTc, comprasTotales, consignaciones, saldoFavor, facturacionElec]);

  const handleUnlock = () => {
    if (!spec.exogenaAvailable) return;
    if (freeTestMode) {
      setUnlockedYears((p) => ({ ...p, [taxYear]: true }));
      return;
    }
    if (isAndroid) {
      alert(`Pago en Android vía Google Play Billing (${playSku}) por ${formatCOP(effectivePriceCop)} para AG ${taxYear}.`);
    } else {
      alert(`Pago en Web vía Wompi por ${formatCOP(effectivePriceCop)} para AG ${taxYear}.`);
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
          <td style="text-align:right;">${formatCOP(c.val)}</td>
          <td style="text-align:right;">${c.limitUvt.toLocaleString('es-CO')} UVT<br/><span style="color:#64748B;font-size:10px;">${formatCOP(c.limitCop)}</span></td>
          <td style="text-align:center;font-weight:800;color:${c.exceeded ? '#991B1B' : c.ratio >= 80 ? '#92400E' : '#065F46'};">${c.risk} (${c.ratio}%)</td>
        </tr>`
      )
      .join('');

    const saldoBlock = evalResult.hasSaldoFavor
      ? `<div class="saldo"><strong>III. RECOMENDACIÓN POR SALDO A FAVOR / RETENCIONES (${formatCOP(saldoFavor)}):</strong> Aunque no superes topes obligatorios, te recomendamos <strong>presentar voluntariamente la Declaración de Renta (Form. 210)</strong> para imputar ese saldo a favor o solicitar devolución ante la DIAN (Art. 850 ET).</div>`
      : '';

    const feBlock = evalResult.dedFe1Pct > 0
      ? `<div class="fe"><strong>IV. BENEFICIO ADICIONAL DETECTADO (1% Factura Electrónica):</strong> Tu exógena reporta compras con factura electrónica por ${formatCOP(facturacionElec)}, lo que representa hasta <strong>${formatCOP(evalResult.dedFe1Pct)}</strong> deducibles <strong>por fuera del límite del 40%</strong> (Art. 336 num. 5 ET).</div>`
      : '';

    win.document.write(`
      <!doctype html><html lang="es"><head><meta charset="utf-8" />
      <title>Dictamen Técnico ${refCode} — TRIBUTCALEND</title>
      <style>
        body{font-family:'Segoe UI',Georgia,Arial,sans-serif;color:#0F172A;margin:36px;line-height:1.45;}
        .letterhead{display:flex;justify-content:space-between;align-items:center;border-bottom:4px solid #2E1065;padding-bottom:16px;margin-bottom:20px;}
        .brand{font-size:28px;font-weight:900;color:#2E1065;letter-spacing:0.08em;}
        .firm-sub{font-size:11px;font-weight:700;color:#6D28D9;letter-spacing:0.05em;text-transform:uppercase;}
        .doc-title{text-align:center;background:#F5F3FF;border:1px solid #DDD6FE;border-radius:10px;padding:12px;margin-bottom:16px;}
        .doc-title h1{margin:0;font-size:15px;color:#2E1065;text-transform:uppercase;}
        .meta{display:grid;grid-template-columns:1fr 1fr;gap:8px 18px;font-size:12px;border:1px solid #E2E8F0;border-radius:10px;padding:12px 16px;margin-bottom:16px;}
        .sec-title{font-size:12px;font-weight:900;color:#2E1065;text-transform:uppercase;border-bottom:1px solid #CBD5E1;padding-bottom:4px;margin:16px 0 10px;}
        .verdict{padding:14px 16px;border-radius:10px;font-size:13px;margin-bottom:14px;
          background:${evalResult.mustDeclare ? '#FEF2F2' : '#ECFDF5'};color:${evalResult.mustDeclare ? '#7F1D1D' : '#064E3B'};
          border-left:6px solid ${evalResult.mustDeclare ? '#DC2626' : '#059669'};}
        .saldo{background:#EEF2FF;border-left:5px solid #4F46E5;color:#1E1B4B;padding:12px 14px;border-radius:8px;font-size:12px;margin:12px 0;}
        .fe{background:#ECFDF5;border-left:5px solid #059669;color:#064E3B;padding:12px 14px;border-radius:8px;font-size:12px;margin:12px 0;}
        table{width:100%;border-collapse:collapse;font-size:12px;}
        th{background:#2E1065;color:#FFFFFF;padding:9px 8px;text-align:left;font-size:11px;text-transform:uppercase;}
        td{border-bottom:1px solid #E2E8F0;padding:8px;}
        .foot{margin-top:24px;border-top:1px solid #CBD5E1;padding-top:10px;font-size:10px;color:#64748B;display:flex;justify-content:space-between;}
        @media print{body{margin:18px;}}
      </style></head><body>
      <div class="letterhead">
        <div>
          <div class="brand">TRIBUTCALEND</div>
          <div class="firm-sub">Dictamen Técnico de Obligación Tributaria · Persona Natural</div>
          <div style="font-size:11px;color:#475569;margin-top:4px;"><strong>Radicado:</strong> ${refCode} · <strong>Emisión:</strong> ${today}</div>
        </div>
        <svg width="104" height="104" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
          <circle cx="60" cy="60" r="55" fill="#F5F3FF" stroke="#2E1065" stroke-width="4" />
          <circle cx="60" cy="60" r="46" fill="none" stroke="#D4AF37" stroke-width="2" stroke-dasharray="4 3" />
          <text x="60" y="48" text-anchor="middle" font-size="8.5" font-weight="900" fill="#2E1065">DICTAMEN FORMAL</text>
          <text x="60" y="65" text-anchor="middle" font-size="11" font-weight="900" fill="#6D28D9">TRIBUTCALEND</text>
          <text x="60" y="81" text-anchor="middle" font-size="8" font-weight="700" fill="#B45309">AG ${taxYear} · COL</text>
        </svg>
      </div>
      <div class="doc-title"><h1>Validación de Topes DIAN · Año Gravable ${taxYear}</h1></div>
      <div class="meta">
        <div><strong>Contribuyente:</strong> ${nombre.trim() || 'No especificado'}</div>
        <div><strong>NIT / Cédula:</strong> ${nit.trim() || 'No especificado'}</div>
        <div><strong>UVT AG ${taxYear}:</strong> ${formatCOP(spec.uvt)} COP</div>
        <div><strong>Entidades reportantes:</strong> ${entitiesCount || 'N/A'} · <strong>Archivo:</strong> ${fileName || 'Manual'}</div>
      </div>
      <div class="sec-title">I. Conclusión Ejecutiva</div>
      <div class="verdict">
        ${evalResult.mustDeclare
          ? `<strong>OBLIGADO A DECLARAR RENTA (AG ${taxYear}):</strong> El contribuyente supera <strong>${evalResult.exceededCount}</strong> de los 5 topes legales establecidos por la DIAN.`
          : `<strong>NO OBLIGADO A DECLARAR POR TOPES (AG ${taxYear}):</strong> Con los valores reportados, no se excede ninguno de los 5 topes legales del Estatuto Tributario.`}
      </div>
      <div class="sec-title">II. Comparativo Legal (Arts. 592–594-3 ET)</div>
      <table>
        <thead><tr><th style="width:30px;text-align:center;">#</th><th>Criterio legal</th><th style="text-align:right;">Reportado</th><th style="text-align:right;">Tope AG ${taxYear}</th><th style="text-align:center;">Resultado</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      ${saldoBlock}
      ${feBlock}
      <div class="foot">
        <span>TRIBUTCALEND · Motor de Diagnóstico Fiscal (${spec.norma})</span>
        <span>Integridad: ${refCode} · Imprimir → Guardar como PDF</span>
      </div>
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
              <Sparkles className="w-3.5 h-3.5" />
              {freeTestMode ? 'ACCESO GRATIS DE PRUEBA · PRODUCTO ESTRELLA' : 'PRODUCTO ESTRELLA · 50% OFF PARA PREMIUM'}
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              ¿Debo declarar renta? Tu diagnóstico exacto en segundos
            </h1>
            <p className="text-sm text-violet-100 leading-relaxed">
              Sube tu <strong>Excel oficial de Exógena DIAN</strong> — sin salir de la app y sin entregar tu clave DIAN — y obtén un <strong>Dictamen Técnico formal</strong> comparando los 5 topes oficiales, tu <strong>1% de factura electrónica</strong> y posibles <strong>saldos a favor</strong>.
            </p>
          </div>
          <div className="rounded-2xl bg-white/10 border border-white/25 backdrop-blur px-5 py-4 text-right shrink-0 min-w-[210px]">
            <div className="text-[11px] font-bold uppercase text-[#FDE68A]">
              {freeTestMode ? 'Modo prueba activo' : isPremium ? 'Tu tarifa Premium' : 'Tarifa estándar'}
            </div>
            <div className="text-3xl font-black mt-0.5">
              {freeTestMode ? 'GRATIS' : formatCOP(effectivePriceCop)}
            </div>
            <div className="text-[11px] text-violet-100 mt-1">
              {freeTestMode ? 'Configurado gratis para pruebas' : isPremium ? 'Normal sin Premium: $10.000' : 'Premium paga solo $5.000'}
            </div>
          </div>
        </div>
      </div>

      {/* Panel exclusivo de Admin: interruptor Gratis / De pago */}
      {isAdmin && (
        <div className="rounded-2xl border border-violet-300 bg-violet-50/80 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-[#2E1065]">
            <Settings2 className="w-5 h-5 text-[#6D28D9]" />
            <div>
              <strong>Control Administrador · Modo de cobro:</strong>{' '}
              {freeTestMode
                ? 'Actualmente GRATIS para todos (ideal para pruebas).'
                : 'Actualmente DE PAGO ($5.000 Premium / $10.000 Gratis).'}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setFreeTestMode((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#4C1D95] text-white px-3.5 py-2 text-xs font-bold cursor-pointer"
            >
              {freeTestMode ? <ToggleRight className="w-4 h-4 text-[#FDE68A]" /> : <ToggleLeft className="w-4 h-4" />}
              {freeTestMode ? 'Desactivar modo gratis' : 'Activar gratis para todos'}
            </button>
            <button type="button" onClick={() => runAdminScenario('obligado')} className="px-2.5 py-1.5 rounded-lg bg-rose-100 text-rose-800 text-[11px] font-bold cursor-pointer">Demo Obligado</button>
            <button type="button" onClick={() => runAdminScenario('no_obligado')} className="px-2.5 py-1.5 rounded-lg bg-emerald-100 text-emerald-800 text-[11px] font-bold cursor-pointer">Demo No obligado</button>
            <button type="button" onClick={() => runAdminScenario('saldo_favor')} className="px-2.5 py-1.5 rounded-lg bg-indigo-100 text-indigo-800 text-[11px] font-bold cursor-pointer">Demo Saldo a favor</button>
          </div>
        </div>
      )}

      {/* Guia paso a paso */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2 text-sm font-black text-[#2E1065]">
          <ClipboardCheck className="w-5 h-5 text-[#6D28D9]" /> Guía fácil en 4 pasos
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { n: '1', t: 'Selecciona el año', d: 'AG 2025 ya tiene exógena disponible. AG 2026 te avisa si la DIAN aún no la publica.' },
            { n: '2', t: 'Sube tu Excel DIAN', d: 'Elige tu .xlsx de exógena: leemos los 5 topes oficiales en 1 segundo dentro de la app.' },
            { n: '3', t: 'Revisa tus hallazgos', d: 'Validamos retenciones R132 (saldo a favor) y facturación electrónica del 1%.' },
            { n: '4', t: 'Descarga tu Dictamen PDF', d: 'Informe formal con radicado único, tabla legal Art. 592 ET y sello oficial.' },
          ].map((s) => (
            <div key={s.n} className="rounded-2xl border border-violet-100 bg-violet-50/40 p-4 space-y-1.5">
              <div className="w-7 h-7 rounded-full bg-[#4C1D95] text-white text-xs font-black flex items-center justify-center">{s.n}</div>
              <div className="text-xs font-black text-[#2E1065]">{s.t}</div>
              <p className="text-[11px] text-slate-600 leading-snug">{s.d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Zona interactiva */}
      <section className="rounded-3xl border border-violet-200 bg-white p-5 sm:p-6 shadow-sm space-y-5">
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
              AG {yr} {YEAR_SPECS[yr].exogenaAvailable ? '· Disponible' : '· Sin exógena aún'}
            </button>
          ))}
        </div>

        {!spec.exogenaAvailable && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-black text-amber-900">La DIAN aún no ha subido la exógena del AG {taxYear}</div>
                <p className="text-xs text-amber-800 mt-0.5">Te sugerimos validar el <strong>AG 2025</strong>, cuya exógena oficial ya está disponible.</p>
              </div>
            </div>
            <button type="button" onClick={() => setTaxYear(2025)} className="rounded-xl bg-amber-600 text-white px-4 py-2 text-xs font-black cursor-pointer">
              Ir a AG 2025
            </button>
          </div>
        )}

        <div className="grid lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 grid sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-200 p-3">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Nombre completo (auto-llenado desde Excel)</label>
              <input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej. Tu nombre" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div className="rounded-xl border border-slate-200 p-3">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">NIT / Cédula (auto-llenado desde Excel)</label>
              <input type="text" value={nit} onChange={(e) => setNit(e.target.value)} placeholder="Ej. 1.000.000.000" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>

          <label className="rounded-2xl border-2 border-dashed border-violet-400 bg-gradient-to-br from-violet-50 to-indigo-50 hover:from-violet-100 p-4 flex flex-col justify-center items-center text-center gap-1.5 cursor-pointer transition">
            <FileSpreadsheet className="w-7 h-7 text-[#4C1D95]" />
            <span className="text-xs font-black text-[#2E1065]">
              {fileName ? `✓ ${fileName}` : 'Cargar Excel oficial DIAN (.xlsx)'}
            </span>
            <span className="text-[11px] text-slate-600 flex items-center gap-1">
              <Upload className="w-3 h-3" /> {rowCount > 0 ? `${rowCount} filas · ${entitiesCount} entidades` : '100% privado · Sin salir de la app'}
            </span>
            <input type="file" accept=".xlsx,.xls,.csv,.txt" onChange={handleExcelUpload} className="hidden" />
          </label>
        </div>

        {statusMsg && (
          <div className="rounded-xl border border-violet-200 bg-violet-50 px-4 py-2.5 text-xs font-semibold text-[#2E1065]">
            {statusMsg}
          </div>
        )}

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[
            { label: 'Tope 1 · Ingresos brutos (COP)', val: ingresos, set: setIngresos },
            { label: 'Tope 2 · Patrimonio bruto (COP)', val: patrimonio, set: setPatrimonio },
            { label: 'Tope 3 · Consumos tarjeta (COP)', val: consumosTc, set: setConsumosTc },
            { label: 'Tope 4 · Consignaciones / mov. (COP)', val: consignaciones, set: setConsignaciones },
            { label: 'Tope 5 · Compras y consumos (COP)', val: comprasTotales, set: setComprasTotales },
            { label: 'Retenciones R132 / Saldo a favor (COP)', val: saldoFavor, set: setSaldoFavor },
          ].map((f) => (
            <div key={f.label} className="rounded-xl border border-slate-200 p-3">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">{f.label}</label>
              <input type="number" min={0} step={500000} value={f.val} onChange={(e) => f.set(Number(e.target.value) || 0)} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-semibold" />
            </div>
          ))}
        </div>

        {!isUnlocked ? (
          <div className="rounded-2xl border-2 border-[#D4AF37] bg-gradient-to-br from-amber-50/70 to-violet-50 p-6 text-center space-y-3">
            <Lock className="w-8 h-8 text-[#4C1D95] mx-auto" />
            <h3 className="text-base font-black text-[#2E1065]">
              {freeTestMode ? `Ver mi Dictamen Técnico AG ${taxYear} (GRATIS en modo prueba)` : `Desbloquear Dictamen AG ${taxYear} por ${formatCOP(effectivePriceCop)}`}
            </h3>
            <button
              type="button"
              disabled={!spec.exogenaAvailable}
              onClick={handleUnlock}
              className="inline-flex items-center gap-2 rounded-xl bg-[#4C1D95] hover:bg-[#3B0764] disabled:opacity-40 text-white px-6 py-3 text-xs font-black shadow-md cursor-pointer"
            >
              {freeTestMode ? 'Ver Dictamen Completo GRATIS' : `${isAndroid ? 'Pagar con Google Play' : 'Pagar con Wompi'} · ${formatCOP(effectivePriceCop)}`}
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

            {/* Tarjetas de valor extra: Entidades, FE 1%, Saldo a favor */}
            <div className="grid sm:grid-cols-3 gap-3">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 flex items-center gap-3">
                <Building2 className="w-6 h-6 text-[#4C1D95] shrink-0" />
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-500">Entidades reportantes</div>
                  <div className="text-lg font-black text-[#2E1065]">{entitiesCount || 0}</div>
                </div>
              </div>
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 flex items-center gap-3">
                <Receipt className="w-6 h-6 text-emerald-700 shrink-0" />
                <div>
                  <div className="text-[10px] font-bold uppercase text-emerald-800">Beneficio 1% Fact. Elect.</div>
                  <div className="text-lg font-black text-emerald-900">{formatCOP(evalResult.dedFe1Pct)}</div>
                </div>
              </div>
              <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 flex items-center gap-3">
                <CheckCircle2 className="w-6 h-6 text-indigo-700 shrink-0" />
                <div>
                  <div className="text-[10px] font-bold uppercase text-indigo-800">Retenciones / Saldo a favor</div>
                  <div className="text-lg font-black text-indigo-900">{formatCOP(saldoFavor)}</div>
                </div>
              </div>
            </div>

            {evalResult.hasSaldoFavor && (
              <div className="rounded-2xl border border-indigo-300 bg-indigo-50 p-4 text-xs text-indigo-900">
                <strong>Recomendación inteligente por Saldo a Favor ({formatCOP(saldoFavor)}):</strong> aunque no superes topes obligatorios, te recomendamos <strong>presentar tu declaración</strong> para no perder ese saldo y poder usarlo o solicitar su devolución ante la DIAN.
              </div>
            )}

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {evalResult.checks.map((c) => (
                <div key={c.key} className={`rounded-2xl border p-4 text-xs space-y-2 ${c.exceeded ? 'border-rose-300 bg-rose-50/60' : c.ratio >= 80 ? 'border-amber-300 bg-amber-50/60' : 'border-emerald-200 bg-emerald-50/50'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-[#0F172A]">{c.key}</span>
                    <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${c.exceeded ? 'bg-rose-200 text-rose-900' : c.ratio >= 80 ? 'bg-amber-200 text-amber-900' : 'bg-emerald-200 text-emerald-900'}`}>{c.ratio}%</span>
                  </div>
                  <div>Reportado: <strong>{formatCOP(c.val)}</strong></div>
                  <div className="text-[11px] text-slate-500">Tope: {formatCOP(c.limitCop)} ({c.limitUvt.toLocaleString('es-CO')} UVT)</div>
                  <div className="h-2.5 rounded-full bg-white border border-slate-200 overflow-hidden">
                    <div className={`h-full rounded-full transition-all duration-500 ${c.exceeded ? 'bg-rose-500' : c.ratio >= 80 ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${c.barPct}%` }} />
                  </div>
                  <div className={`font-black ${c.exceeded ? 'text-rose-700' : c.ratio >= 80 ? 'text-amber-800' : 'text-emerald-700'}`}>
                    {c.risk}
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