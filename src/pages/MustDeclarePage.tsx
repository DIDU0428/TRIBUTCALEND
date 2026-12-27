import React, { useEffect, useMemo, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  FileSpreadsheet,
  Lock,
  Printer,
  Receipt,
  RotateCcw,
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

  const [phase, setPhase] = useState<'upload' | 'scanning' | 'result'>('upload');
  const [scanPct, setScanPct] = useState<number>(0);
  const [scanLabel, setScanLabel] = useState<string>('');
  const [dragActive, setDragActive] = useState<boolean>(false);

  const [taxYear, setTaxYear] = useState<number>(2025);
  const [nombre, setNombre] = useState<string>(userName);
  const [nit, setNit] = useState<string>('');
  const [fileName, setFileName] = useState<string>('');
  const [rowCount, setRowCount] = useState<number>(0);
  const [entitiesCount, setEntitiesCount] = useState<number>(0);
  const [facturacionElec, setFacturacionElec] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [unlockedYears, setUnlockedYears] = useState<Record<number, boolean>>({});

  const [patrimonio, setPatrimonio] = useState<number>(0);
  const [ingresos, setIngresos] = useState<number>(0);
  const [consumosTc, setConsumosTc] = useState<number>(0);
  const [comprasTotales, setComprasTotales] = useState<number>(0);
  const [consignaciones, setConsignaciones] = useState<number>(0);
  const [saldoFavor, setSaldoFavor] = useState<number>(0);

  const spec = YEAR_SPECS[taxYear];
  const isUnlocked = Boolean(unlockedYears[taxYear]);

  const runScanSequence = (targetYear: number, autoUnlock: boolean) => {
    setPhase('scanning');
    setScanPct(22);
    setScanLabel('Leyendo hoja oficial "Reporte" del archivo DIAN...');
    window.setTimeout(() => {
      setScanPct(52);
      setScanLabel('Extrayendo los 5 topes oficiales (Tope 1 al Tope 5)...');
    }, 320);
    window.setTimeout(() => {
      setScanPct(78);
      setScanLabel('Verificando retenciones R132 y posible saldo a favor...');
    }, 640);
    window.setTimeout(() => {
      setScanPct(100);
      setScanLabel('Calculando beneficio del 1% en facturación electrónica...');
    }, 940);
    window.setTimeout(() => {
      if (autoUnlock) {
        setUnlockedYears((p) => ({ ...p, [targetYear]: true }));
      }
      setPhase('result');
    }, 1250);
  };

  const processExcelFile = async (file: File) => {
    setErrorMsg('');
    setFileName(file.name);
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

        if (detail.includes('tope 1') && detail.includes('ingreso')) { sumIng = val; continue; }
        if (detail.includes('tope 2') && detail.includes('patrimonio')) { sumPat = val; continue; }
        if (detail.includes('tope 3') && detail.includes('consumo')) { sumTc = val; continue; }
        if (detail.includes('tope 4') && detail.includes('movimiento')) { sumCons = val; continue; }
        if (detail.includes('tope 5') && detail.includes('compra')) { sumComp = val; continue; }

        if (usoSug.includes('r132') || detail.includes('retención') || detail.includes('retencion')) sumRet += val;
        if (detail.includes('facturación electrónica susceptible') || detail.includes('facturacion electronica susceptible')) sumFe += val;
      }

      const targetYear = detectedYear && YEAR_SPECS[detectedYear] ? detectedYear : taxYear;
      setTaxYear(targetYear);
      if (detectedName) setNombre(detectedName);
      if (detectedId) setNit(detectedId);
      setEntitiesCount(entities.size);
      setFacturacionElec(Math.round(sumFe));
      setPatrimonio(Math.round(sumPat));
      setIngresos(Math.round(sumIng));
      setConsumosTc(Math.round(sumTc));
      setConsignaciones(Math.round(sumCons));
      setComprasTotales(Math.round(sumComp));
      setSaldoFavor(Math.round(sumRet));

      runScanSequence(targetYear, freeTestMode);
    } catch {
      setErrorMsg('No fue posible leer ese archivo. Verifica que sea el Excel (.xlsx, .xls o .csv) oficial descargado de la DIAN.');
      setPhase('upload');
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void processExcelFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void processExcelFile(file);
  };

  const runAdminScenario = (mode: 'obligado' | 'no_obligado' | 'saldo_favor') => {
    setFileName(`exogena_oficial_demo_AG2025_${mode}.xlsx`);
    setRowCount(mode === 'obligado' ? 48 : 21);
    setEntitiesCount(mode === 'obligado' ? 9 : 5);
    setFacturacionElec(mode === 'obligado' ? 46500000 : 19200000);
    setTaxYear(2025);
    if (!nombre.trim()) setNombre('Contribuyente Demostración');
    if (!nit.trim()) setNit('1.000.000.000');
    if (mode === 'obligado') {
      setPatrimonio(210000000); setIngresos(92000000); setConsumosTc(29500000); setComprasTotales(44000000); setConsignaciones(105000000); setSaldoFavor(0);
    } else if (mode === 'no_obligado') {
      setPatrimonio(64000000); setIngresos(43500000); setConsumosTc(7500000); setComprasTotales(16000000); setConsignaciones(41000000); setSaldoFavor(0);
    } else {
      setPatrimonio(58000000); setIngresos(49200000); setConsumosTc(9800000); setComprasTotales(15400000); setConsignaciones(48000000); setSaldoFavor(2150000);
    }
    runScanSequence(2025, true);
  };

  const evalResult = useMemo(() => {
    const checks = [
      { key: 'Patrimonio bruto a diciembre 31', val: patrimonio, limitUvt: spec.patrimonioUvt, limitCop: spec.patrimonioUvt * spec.uvt },
      { key: 'Ingresos brutos totales del año', val: ingresos, limitUvt: spec.ingresosUvt, limitCop: spec.ingresosUvt * spec.uvt },
      { key: 'Consumos con tarjeta de crédito', val: consumosTc, limitUvt: spec.consumosUvt, limitCop: spec.consumosUvt * spec.uvt },
      { key: 'Valor total de compras y consumos', val: comprasTotales, limitUvt: spec.comprasUvt, limitCop: spec.comprasUvt * spec.uvt },
      { key: 'Consignaciones, depósitos e inversiones', val: consignaciones, limitUvt: spec.consignacionesUvt, limitCop: spec.consignacionesUvt * spec.uvt },
    ].map((c) => {
      const ratio = c.limitCop > 0 ? Math.round((c.val / c.limitCop) * 100) : 0;
      const exceeded = c.val > c.limitCop;
      const risk = exceeded ? 'SUPERA TOPE' : ratio >= 80 ? 'CERCA AL TOPE' : 'BAJO';
      return { ...c, exceeded, ratio, barPct: Math.min(100, ratio), risk };
    });

    const exceededCount = checks.filter((c) => c.exceeded).length;
    const dedFe1Pct = Math.min(facturacionElec * 0.01, 240 * spec.uvt);
    return { checks, exceededCount, mustDeclare: exceededCount > 0, hasSaldoFavor: saldoFavor > 0, dedFe1Pct };
  }, [spec, patrimonio, ingresos, consumosTc, comprasTotales, consignaciones, saldoFavor, facturacionElec]);

  const handleUnlock = () => {
    if (!spec.exogenaAvailable) return;
    if (freeTestMode) {
      setUnlockedYears((p) => ({ ...p, [taxYear]: true }));
      return;
    }
    if (isAndroid) alert(`Pago en Android vía Google Play Billing (${playSku}) por ${formatCOP(effectivePriceCop)} para AG ${taxYear}.`);
    else alert(`Pago en Web vía Wompi por ${formatCOP(effectivePriceCop)} para AG ${taxYear}.`);
  };

  const handleDownloadFormalPdf = () => {
    const win = window.open('', '_blank', 'width=980,height=800');
    if (!win) return;
    const refCode = `TC-RF-${taxYear}-${Math.floor(100000 + Math.random() * 900000)}`;
    const today = new Date().toLocaleDateString('es-CO', { day: '2-digit', month: 'long', year: 'numeric' });
    const rowsHtml = evalResult.checks
      .map(
        (c, i) => `
        <tr>
          <td style="text-align:center;font-weight:700;">${i + 1}</td>
          <td><strong>${c.key}</strong></td>
          <td style="text-align:right;font-variant-numeric:tabular-nums;">${formatCOP(c.val)}</td>
          <td style="text-align:right;font-variant-numeric:tabular-nums;">${c.limitUvt.toLocaleString('es-CO')} UVT<br/><span style="color:#64748B;font-size:9.5px;">${formatCOP(c.limitCop)}</span></td>
          <td style="text-align:center;font-weight:800;color:${c.exceeded ? '#991B1B' : c.ratio >= 80 ? '#92400E' : '#065F46'};">${c.ratio}%</td>
          <td style="text-align:center;font-weight:800;color:${c.exceeded ? '#991B1B' : c.ratio >= 80 ? '#92400E' : '#065F46'};">${c.risk}</td>
        </tr>`
      )
      .join('');

    const saldoSection = evalResult.hasSaldoFavor
      ? `<div class="sec">IV. Análisis de Retenciones en la Fuente (R132) y Saldo a Favor</div>
         <p class="body-p">La revisión de la información reportada evidencia retenciones practicadas y/o saldo a favor acumulado por un valor total de <strong>${formatCOP(saldoFavor)}</strong>. Desde una perspectiva de planeación fiscal y preservación patrimonial, incluso en el escenario en que el contribuyente no exceda los topes obligatorios del artículo 592 y siguientes del Estatuto Tributario, <strong>se recomienda formalmente presentar la Declaración de Renta (Formulario 210)</strong> con el fin de consolidar dicho saldo a favor, evitando su pérdida y habilitando su imputación a periodos posteriores o la solicitud de devolución/compensación ante la DIAN conforme al artículo 850 del Estatuto Tributario.</p>`
      : '';

    const feSection = evalResult.dedFe1Pct > 0
      ? `<div class="sec">${evalResult.hasSaldoFavor ? 'V' : 'IV'}. Beneficio Adicional Identificado (1% Facturación Electrónica)</div>
         <p class="body-p">El reporte de la DIAN identifica adquisiciones soportadas con factura electrónica susceptible de beneficio tributario por <strong>${formatCOP(facturacionElec)}</strong>. De acreditarse su pago por medios electrónicos y cumplimiento de requisitos del artículo 336 numeral 5 del Estatuto Tributario, el contribuyente podría acceder a una deducción adicional estimada de hasta <strong>${formatCOP(evalResult.dedFe1Pct)}</strong>, aplicable <strong>por fuera del límite general del 40%</strong> de la cédula general.</p>`
      : '';

    const nextNum = evalResult.hasSaldoFavor && evalResult.dedFe1Pct > 0 ? 'VI' : evalResult.hasSaldoFavor || evalResult.dedFe1Pct > 0 ? 'V' : 'IV';
    const legalNum = nextNum === 'VI' ? 'VII' : nextNum === 'V' ? 'VI' : 'V';

    win.document.write(`
      <!doctype html><html lang="es"><head><meta charset="utf-8" />
      <title>Dictamen Técnico ${refCode} — TRIBUTCALEND</title>
      <style>
        body{font-family:Georgia,'Times New Roman','Segoe UI',serif;color:#0F172A;margin:40px 44px;line-height:1.55;}
        .lh{display:flex;justify-content:space-between;align-items:center;border-bottom:4px solid #2E1065;padding-bottom:14px;margin-bottom:18px;}
        .brand{font-family:'Segoe UI',Arial,sans-serif;font-size:28px;font-weight:900;color:#2E1065;letter-spacing:0.09em;}
        .sub{font-family:'Segoe UI',Arial,sans-serif;font-size:10.5px;font-weight:700;color:#6D28D9;text-transform:uppercase;letter-spacing:0.06em;}
        .gold-line{height:2px;background:linear-gradient(90deg,#D4AF37,#FDE68A,#D4AF37);margin-top:4px;margin-bottom:16px;}
        .ref{font-family:'Segoe UI',Arial,sans-serif;font-size:10.5px;color:#475569;margin-top:4px;}
        .title-box{text-align:center;background:#F5F3FF;border:1px solid #DDD6FE;border-radius:6px;padding:10px 14px;margin-bottom:16px;font-family:'Segoe UI',Arial,sans-serif;}
        .title-box h1{margin:0;font-size:13.5px;font-weight:900;color:#2E1065;text-transform:uppercase;letter-spacing:0.05em;}
        .meta{font-family:'Segoe UI',Arial,sans-serif;display:grid;grid-template-columns:1fr 1fr;gap:6px 18px;font-size:11px;border:1px solid #CBD5E1;border-radius:6px;padding:10px 14px;margin-bottom:16px;background:#F8FAFC;}
        .sec{font-family:'Segoe UI',Arial,sans-serif;font-size:11.5px;font-weight:900;color:#2E1065;text-transform:uppercase;border-bottom:1.5px solid #4C1D95;padding-bottom:3px;margin:16px 0 8px;letter-spacing:0.03em;}
        .body-p{font-size:11.5px;text-align:justify;margin:0 0 8px;}
        .verdict{font-family:'Segoe UI',Arial,sans-serif;padding:12px 15px;border-radius:6px;font-size:12px;text-align:justify;margin:8px 0 12px;
          background:${evalResult.mustDeclare ? '#FEF2F2' : '#ECFDF5'};color:${evalResult.mustDeclare ? '#7F1D1D' : '#064E3B'};
          border-left:5px solid ${evalResult.mustDeclare ? '#DC2626' : '#059669'};}
        table{font-family:'Segoe UI',Arial,sans-serif;width:100%;border-collapse:collapse;font-size:11px;margin:8px 0 12px;}
        th{background:#2E1065;color:#FFFFFF;padding:8px 6px;font-size:10px;text-transform:uppercase;letter-spacing:0.03em;}
        td{border-bottom:1px solid #CBD5E1;padding:7px 6px;}
        ol{font-size:11.5px;text-align:justify;padding-left:20px;margin:6px 0;}
        li{margin-bottom:4px;}
        .sign-grid{font-family:'Segoe UI',Arial,sans-serif;display:flex;justify-content:space-between;align-items:flex-end;margin-top:28px;padding-top:14px;border-top:1.5px solid #CBD5E1;}
        .sig-line{width:230px;border-top:1px solid #0F172A;padding-top:4px;font-size:10.5px;font-weight:700;color:#2E1065;}
        .disclaimer{font-size:9.5px;color:#475569;text-align:justify;margin-top:10px;border-top:1px dashed #CBD5E1;padding-top:8px;}
        @media print{body{margin:20px 24px;}}
      </style></head><body>
      <div class="lh">
        <div>
          <div class="brand">TRIBUTCALEND</div>
          <div class="sub">Práctica de Diagnóstico Fiscal y Cumplimiento Tributario</div>
          <div class="ref"><strong>Radicado Técnico:</strong> ${refCode} &nbsp;|&nbsp; <strong>Fecha de emisión:</strong> ${today}</div>
        </div>
        <svg width="102" height="102" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
          <circle cx="60" cy="60" r="55" fill="#F5F3FF" stroke="#2E1065" stroke-width="4" />
          <circle cx="60" cy="60" r="46" fill="none" stroke="#D4AF37" stroke-width="2" stroke-dasharray="4 3" />
          <text x="60" y="48" text-anchor="middle" font-size="8" font-weight="900" fill="#2E1065" font-family="Arial">DICTAMEN FORMAL</text>
          <text x="60" y="65" text-anchor="middle" font-size="11" font-weight="900" fill="#6D28D9" font-family="Arial">TRIBUTCALEND</text>
          <text x="60" y="81" text-anchor="middle" font-size="7.5" font-weight="700" fill="#B45309" font-family="Arial">AG ${taxYear} · COLOMBIA</text>
        </svg>
      </div>
      <div class="gold-line"></div>

      <div class="title-box">
        <h1>Concepto Técnico de Obligación de Declarar Renta · Año Gravable ${taxYear}</h1>
      </div>

      <div class="meta">
        <div><strong>Contribuyente:</strong> ${nombre.trim() || 'No especificado'}</div>
        <div><strong>Identificación / NIT:</strong> ${nit.trim() || 'No especificado'}</div>
        <div><strong>UVT vigente AG ${taxYear}:</strong> ${formatCOP(spec.uvt)} COP</div>
        <div><strong>Fuente analizada:</strong> ${fileName || 'Validación manual'} (${entitiesCount || 0} entidades)</div>
        <div style="grid-column:1 / -1;"><strong>Marco normativo de referencia:</strong> ${spec.norma}</div>
      </div>

      <div class="sec">I. Antecedentes y Alcance de la Revisión</div>
      <p class="body-p">A solicitud del titular, se efectuó la revisión analítica de la información exógena reportada por terceros ante la Dirección de Impuestos y Aduanas Nacionales (DIAN) correspondiente al año gravable <strong>${taxYear}</strong>, con el propósito de determinar de manera objetiva si se configuran o no los presupuestos legales de obligatoriedad para presentar la Declaración del Impuesto sobre la Renta y Complementarios (Formulario 210), conforme a lo dispuesto en los artículos 592, 593, 594-1 y 594-3 del Estatuto Tributario.</p>

      <div class="sec">II. Veredicto Técnico</div>
      <div class="verdict">
        ${evalResult.mustDeclare
          ? `<strong>CONCLUSIÓN — OBLIGADO A DECLARAR (AG ${taxYear}):</strong> Efectuado el contraste cuantitativo, se determina que el contribuyente supera <strong>${evalResult.exceededCount}</strong> de los cinco (5) topes legales fijados para el año gravable ${taxYear}. En consecuencia, existe el deber formal de presentar la declaración dentro de los plazos establecidos en el calendario tributario según los dos últimos dígitos del NIT o cédula, evitando la sanción por extemporaneidad (Art. 641 ET).`
          : `<strong>CONCLUSIÓN — NO OBLIGADO POR TOPES (AG ${taxYear}):</strong> Con base exclusivamente en la información suministrada y analizada, ninguno de los cinco (5) parámetros legales establecidos para el año gravable ${taxYear} supera el umbral cuantitativo fijado por la DIAN. Por consiguiente, no se evidencia obligación formal por razón de topes, sin perjuicio de la verificación de hechos económicos no reportados por terceros.`}
      </div>

      <div class="sec">III. Matriz Legal de Comparación Frente a Topes DIAN</div>
      <table>
        <thead><tr><th style="width:28px;text-align:center;">#</th><th>Criterio legal evaluado</th><th style="text-align:right;">Valor reportado</th><th style="text-align:right;">Tope legal AG ${taxYear}</th><th style="text-align:center;">Uso</th><th style="text-align:center;">Concepto</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>

      ${saldoSection}
      ${feSection}

      <div class="sec">${nextNum}. Próximos Pasos Recomendados</div>
      <ol>
        <li>Reunir los soportes documentales originales (Formulario 220, extractos bancarios y certificados tributarios a diciembre 31) mediante la herramienta de Checklist en TributCalend.</li>
        <li>Validar que no existan activos, ingresos o consignaciones adicionales por fuera de la información exógena reportada por terceros.</li>
        <li>${evalResult.mustDeclare ? 'Agendar con anticipación la elaboración y presentación del Formulario 210 para evitar sanciones e intereses moratorios.' : 'Conservar este dictamen y los soportes del periodo como respaldo preventivo durante al menos tres (3) años (Art. 714 ET).'}</li>
      </ol>

      <div class="sec">${legalNum}. Salvedad Técnica y Limitación de Responsabilidad</div>
      <p class="body-p">El presente concepto técnico tiene carácter informativo y preventivo, y se sustenta en los valores contenidos en el archivo suministrado por el usuario. La Información Exógena reportada por terceros no sustituye la realidad económica integral del contribuyente ni constituye certificación de firma de Revisoría Fiscal o Contador Público independiente ante la DIAN.</p>

      <div class="sign-grid">
        <div class="sig-line">TRIBUTCALEND · Dirección de Diagnóstico Fiscal<br/><span style="font-weight:400;color:#64748B;">Generación automática certificada</span></div>
        <div style="text-align:right;font-size:10px;color:#475569;">Radicado: <strong>${refCode}</strong><br/>Imprimir → Guardar como PDF</div>
      </div>
      <div class="disclaimer">Este documento fue generado electrónicamente dentro de la plataforma TRIBUTCALEND. Prohibida su alteración parcial.</div>
      <script>window.onload=function(){window.print();};</script></body></html>
    `);
    win.document.close();
  };

  const stepNum = phase === 'upload' ? 1 : 2;

  return (
    <div className="space-y-6">
      {/* Hero */}
      <div className="tc-star-glow">
        <div className="rounded-[22px] bg-gradient-to-br from-[#1E0B4B] via-[#4C1D95] to-[#7C3AED] text-white p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#D4AF37]/25 border border-[#D4AF37]/60 px-3 py-1 text-[11px] font-black text-[#FDE68A]">
              <Sparkles className="w-3.5 h-3.5" />
              {freeTestMode ? 'MODO PRUEBA GRATIS · PRODUCTO ESTRELLA' : 'PRODUCTO ESTRELLA · 50% OFF PARA PREMIUM'}
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              ¿Debo declarar renta? Sal de dudas en 2 pasos
            </h1>
            <p className="text-sm text-violet-100 leading-relaxed">
              Sube tu <strong>Excel oficial de Exógena DIAN</strong> y en segundos obtén un <strong>Concepto Técnico formal estilo firma de Revisores Fiscales</strong> con validación exacta de topes, retenciones y saldo a favor.
            </p>
          </div>
          <div className="rounded-2xl bg-white/10 border border-white/25 backdrop-blur px-5 py-4 text-right shrink-0 min-w-[200px]">
            <div className="text-[11px] font-bold uppercase text-[#FDE68A]">
              {freeTestMode ? 'Tarifa actual de prueba' : isPremium ? 'Tu tarifa Premium' : 'Tarifa estándar'}
            </div>
            <div className="text-3xl font-black mt-0.5">{freeTestMode ? 'GRATIS' : formatCOP(effectivePriceCop)}</div>
            <div className="text-[11px] text-violet-100 mt-1">
              {freeTestMode ? 'Abierto para pruebas' : isPremium ? 'Ahorras 50% vs $10.000' : 'Premium paga $5.000'}
            </div>
          </div>
        </div>
      </div>

      {/* Control exclusivo Admin */}
      {isAdmin && (
        <div className="rounded-2xl border border-violet-300 bg-violet-50/85 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-[#2E1065]">
            <Settings2 className="w-5 h-5 text-[#6D28D9]" />
            <div><strong>Admin · Modo de cobro:</strong> {freeTestMode ? 'GRATIS para todos (pruebas)' : 'DE PAGO ($5.000 Premium / $10.000 Gratis)'}</div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setFreeTestMode((v) => !v)} className="inline-flex items-center gap-1.5 rounded-xl bg-[#4C1D95] text-white px-3.5 py-2 text-xs font-bold cursor-pointer">
              {freeTestMode ? <ToggleRight className="w-4 h-4 text-[#FDE68A]" /> : <ToggleLeft className="w-4 h-4" />}
              {freeTestMode ? 'Pasar a modo pago' : 'Activar gratis'}
            </button>
            <button type="button" onClick={() => runAdminScenario('obligado')} className="px-2.5 py-1.5 rounded-lg bg-rose-100 text-rose-800 text-[11px] font-bold cursor-pointer">Demo Obligado</button>
            <button type="button" onClick={() => runAdminScenario('no_obligado')} className="px-2.5 py-1.5 rounded-lg bg-emerald-100 text-emerald-800 text-[11px] font-bold cursor-pointer">Demo No obligado</button>
            <button type="button" onClick={() => runAdminScenario('saldo_favor')} className="px-2.5 py-1.5 rounded-lg bg-indigo-100 text-indigo-800 text-[11px] font-bold cursor-pointer">Demo Saldo a favor</button>
          </div>
        </div>
      )}

      {/* Barra de progreso automatica (2 pasos) */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between text-xs font-extrabold text-[#2E1065]">
          <span className="inline-flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-[#4C1D95] text-white flex items-center justify-center text-[11px]">1</span>
            Sube tu Exógena DIAN
          </span>
          <span className="inline-flex items-center gap-2">
            <span className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] ${stepNum === 2 ? 'bg-[#4C1D95] text-white' : 'bg-slate-200 text-slate-500'}`}>2</span>
            Tu Dictamen Ejecutivo
          </span>
        </div>
        <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#4C1D95] via-[#7C3AED] to-[#D4AF37] transition-all duration-500"
            style={{ width: phase === 'upload' ? '20%' : phase === 'scanning' ? `${scanPct}%` : '100%' }}
          />
        </div>
      </div>

      {/* PASO 1: Zona Drag & Drop */}
      {phase === 'upload' && (
        <section className="tc-card-enter rounded-3xl border border-violet-200 bg-white p-6 sm:p-8 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-center gap-2">
            {[2025, 2026, 2024].map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => setTaxYear(yr)}
                className={`px-4 py-2 rounded-xl text-xs font-black border transition cursor-pointer ${
                  taxYear === yr ? 'bg-[#4C1D95] text-white border-[#4C1D95] shadow' : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-[#7C3AED]'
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
                <div className="text-xs text-amber-900">
                  <strong>La DIAN aún no ha subido la exógena del AG {taxYear}.</strong> Selecciona <strong>AG 2025</strong> para hacer tu diagnóstico hoy.
                </div>
              </div>
              <button type="button" onClick={() => setTaxYear(2025)} className="rounded-xl bg-amber-600 text-white px-4 py-2 text-xs font-black cursor-pointer">
                Cambiar a AG 2025
              </button>
            </div>
          )}

          <label
            onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            className={`tc-drop-glow rounded-3xl border-2 border-dashed p-10 sm:p-14 flex flex-col items-center justify-center text-center gap-3 cursor-pointer transition ${
              dragActive ? 'bg-violet-100 scale-[1.01]' : 'bg-gradient-to-br from-violet-50/70 via-white to-indigo-50/60 hover:bg-violet-50'
            }`}
          >
            <div className="w-16 h-16 rounded-2xl bg-[#4C1D95] text-[#FDE68A] flex items-center justify-center shadow-lg">
              <FileSpreadsheet className="w-8 h-8" />
            </div>
            <h2 className="text-lg sm:text-xl font-black text-[#2E1065]">
              Arrastra o toca aquí para subir tu Excel de Exógena DIAN
            </h2>
            <p className="text-xs text-slate-600 max-w-md">
              Acepta <strong>.xlsx, .xls y .csv</strong> oficial de la DIAN. Se analiza <strong>100% dentro de la app</strong>, sin pedir tu clave DIAN y con resultado automático en segundos.
            </p>
            <span className="mt-1 inline-flex items-center gap-2 rounded-xl bg-[#4C1D95] text-white px-5 py-2.5 text-xs font-black shadow">
              <Upload className="w-4 h-4" /> Seleccionar archivo ahora
            </span>
            <input type="file" accept=".xlsx,.xls,.csv,.txt" onChange={handleFileInput} className="hidden" />
          </label>

          {errorMsg && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800">
              {errorMsg}
            </div>
          )}
        </section>
      )}

      {/* PANTALLA INTERMEDIA: ESCANEO AUTOMATICO */}
      {phase === 'scanning' && (
        <section className="tc-card-enter rounded-3xl border border-violet-300 bg-gradient-to-br from-[#1E0B4B] via-[#3B0764] to-[#5B21B6] text-white p-10 text-center space-y-5 shadow-xl">
          <div className="w-16 h-16 mx-auto rounded-full bg-white/10 border border-[#D4AF37]/60 flex items-center justify-center">
            <Sparkles className="w-8 h-8 text-[#FDE68A] animate-pulse" />
          </div>
          <h2 className="text-xl font-black">Analizando tu información exógena ({scanPct}%)</h2>
          <p className="text-sm text-violet-100">{scanLabel}</p>
          <div className="max-w-md mx-auto h-3 rounded-full bg-white/15 overflow-hidden">
            <div className="h-full rounded-full bg-gradient-to-r from-[#D4AF37] to-[#FDE68A] transition-all duration-300" style={{ width: `${scanPct}%` }} />
          </div>
        </section>
      )}

      {/* PASO 2: RESULTADO EJECUTIVO */}
      {phase === 'result' && (
        <section className="tc-card-enter space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-bold text-slate-600">
              Archivo: <strong className="text-[#2E1065]">{fileName || 'Validación manual'}</strong> · AG <strong>{taxYear}</strong> · {rowCount} filas procesadas
            </div>
            <button
              type="button"
              onClick={() => setPhase('upload')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Analizar otro archivo
            </button>
          </div>

          {!isUnlocked ? (
            <div className="rounded-3xl border-2 border-[#D4AF37] bg-gradient-to-br from-amber-50/70 to-violet-50 p-8 text-center space-y-4 shadow-md">
              <Lock className="w-10 h-10 text-[#4C1D95] mx-auto" />
              <h3 className="text-lg font-black text-[#2E1065]">
                {freeTestMode ? `¡Análisis completo! Desbloquea tu Dictamen AG ${taxYear} gratis` : `¡Análisis listo! Desbloquea tu Dictamen AG ${taxYear}`}
              </h3>
              <p className="text-xs text-slate-600 max-w-xl mx-auto">
                Detectamos tus 5 topes oficiales en <strong>{entitiesCount}</strong> entidades reportantes. {freeTestMode ? 'Pulsa el botón para ver tu Dictamen completo en modo prueba.' : `Paga ${formatCOP(effectivePriceCop)} (${isAndroid ? 'Google Play' : 'Wompi'}) para ver tu veredicto y descargar el PDF formal.`}
              </p>
              <button
                type="button"
                disabled={!spec.exogenaAvailable}
                onClick={handleUnlock}
                className="inline-flex items-center gap-2 rounded-xl bg-[#4C1D95] hover:bg-[#3B0764] disabled:opacity-40 text-white px-7 py-3 text-sm font-black shadow-lg cursor-pointer"
              >
                {freeTestMode ? 'Ver mi Dictamen Técnico GRATIS' : `${isAndroid ? 'Pagar con Google Play' : 'Pagar con Wompi'} · ${formatCOP(effectivePriceCop)}`}
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Veredicto principal */}
              <div className={`rounded-3xl border-2 p-6 flex flex-wrap items-center justify-between gap-4 shadow-sm ${evalResult.mustDeclare ? 'border-rose-300 bg-rose-50 text-rose-900' : 'border-emerald-300 bg-emerald-50 text-emerald-900'}`}>
                <div className="flex items-center gap-4">
                  {evalResult.mustDeclare ? <ShieldAlert className="w-10 h-10 text-rose-600 shrink-0" /> : <ShieldCheck className="w-10 h-10 text-emerald-600 shrink-0" />}
                  <div>
                    <div className="text-lg sm:text-xl font-black">
                      {evalResult.mustDeclare
                        ? `SÍ DEBES DECLARAR RENTA · AG ${taxYear}`
                        : `NO ESTÁS OBLIGADO POR TOPES · AG ${taxYear}`}
                    </div>
                    <div className="text-xs opacity-90 mt-0.5">
                      {evalResult.mustDeclare
                        ? `Superas ${evalResult.exceededCount} de los 5 topes oficiales (${spec.norma}).`
                        : `Ninguno de los 5 topes fue superado (${spec.norma}).`}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadFormalPdf}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#D4AF37] hover:bg-[#eab308] text-[#1E0B4B] px-5 py-3 text-xs font-black shadow-md cursor-pointer"
                >
                  <Printer className="w-4 h-4" /> Descargar Dictamen PDF Formal
                </button>
              </div>

              {/* 4 KPIs ejecutivos */}
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Topes superados</div>
                  <div className="text-2xl font-black text-[#2E1065] mt-1">{evalResult.exceededCount} / 5</div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm flex items-center gap-3">
                  <Building2 className="w-6 h-6 text-[#4C1D95]" />
                  <div>
                    <div className="text-[10px] font-bold uppercase text-slate-500">Entidades reportantes</div>
                    <div className="text-2xl font-black text-[#2E1065]">{entitiesCount}</div>
                  </div>
                </div>
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-sm flex items-center gap-3">
                  <Receipt className="w-6 h-6 text-emerald-700" />
                  <div>
                    <div className="text-[10px] font-bold uppercase text-emerald-800">Beneficio 1% FE</div>
                    <div className="text-xl font-black text-emerald-900">{formatCOP(evalResult.dedFe1Pct)}</div>
                  </div>
                </div>
                <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 shadow-sm flex items-center gap-3">
                  <CheckCircle2 className="w-6 h-6 text-indigo-700" />
                  <div>
                    <div className="text-[10px] font-bold uppercase text-indigo-800">Retenciones / Saldo</div>
                    <div className="text-xl font-black text-indigo-900">{formatCOP(saldoFavor)}</div>
                  </div>
                </div>
              </div>

              {evalResult.hasSaldoFavor && (
                <div className="rounded-2xl border border-indigo-300 bg-indigo-50 p-4 text-xs text-indigo-900">
                  <strong>Recomendación estratégica por Saldo a Favor ({formatCOP(saldoFavor)}):</strong> aunque no superes los topes obligatorios, te recomendamos <strong>presentar tu declaración</strong> para no perder ese saldo y poder imputarlo o solicitar devolución ante la DIAN.
                </div>
              )}

              {/* 5 tarjetas con barras de progreso */}
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {evalResult.checks.map((c) => (
                  <div key={c.key} className={`rounded-2xl border p-4 text-xs space-y-2 shadow-sm ${c.exceeded ? 'border-rose-300 bg-rose-50/60' : c.ratio >= 80 ? 'border-amber-300 bg-amber-50/60' : 'border-emerald-200 bg-emerald-50/50'}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-[#0F172A]">{c.key}</span>
                      <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${c.exceeded ? 'bg-rose-200 text-rose-900' : c.ratio >= 80 ? 'bg-amber-200 text-amber-900' : 'bg-emerald-200 text-emerald-900'}`}>{c.ratio}%</span>
                    </div>
                    <div>Reportado: <strong>{formatCOP(c.val)}</strong></div>
                    <div className="text-[11px] text-slate-500">Tope: {formatCOP(c.limitCop)} ({c.limitUvt.toLocaleString('es-CO')} UVT)</div>
                    <div className="h-2.5 rounded-full bg-white border border-slate-200 overflow-hidden">
                      <div className={`h-full rounded-full transition-all duration-700 ${c.exceeded ? 'bg-rose-500' : c.ratio >= 80 ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${c.barPct}%` }} />
                    </div>
                    <div className={`font-black ${c.exceeded ? 'text-rose-700' : c.ratio >= 80 ? 'text-amber-800' : 'text-emerald-700'}`}>{c.risk}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}