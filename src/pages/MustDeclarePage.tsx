import { QuickTaxSimulator } from '../components/QuickTaxSimulator';
import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  ArrowRight,
  BadgePercent,
  Bug,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Lock,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';

interface MustDeclarePageProps {
  isPremium?: boolean;
  isAdmin?: boolean;
  userName?: string;
}

type TaxYear = 2025 | 2026;

interface ParsedExogena {
  taxYear: number;
  fullName: string;
  identification: string;
  ingresos: number;
  patrimonio: number;
  consumosTC: number;
  consignaciones: number;
  compras: number;
  retenciones: number;
  facturacionElectronica: number;
  entitiesCount: number;
  fileName: string;
}

interface AdminTicket {
  id: string;
  type: 'elaboracion' | 'problema';
  createdAt: string;
  userName: string;
  identification: string;
  taxYear: number;
  status: 'pendiente';
  summary: string;
}

const FREE_MODE_KEY = 'tc_must_declare_free_mode_v1';
const PDF_LOCK_KEY = 'tc_must_declare_pdf_used_v1';
const ADMIN_TICKETS_KEY = 'tc_admin_tickets_v1';

const YEAR_CONFIG: Record<TaxYear, { uvt: number; resolution: string }> = {
  2025: { uvt: 49799, resolution: 'Res. DIAN 000193 de 2024' },
  2026: { uvt: 52374, resolution: 'Res. DIAN 000238 de 2025' },
};

const formatCOP = (val: number) =>
  new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(val) ? val : 0);

const normalizeText = (raw: unknown): string =>
  String(raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

const parseNumericValue = (raw: unknown): number | null => {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  const s = String(raw ?? '').trim();
  if (!s) return null;
  const cleaned = s.replace(/\$/g, '').replace(/\s+/g, '');
  if (!cleaned || !/\d/.test(cleaned)) return null;
  // Formato colombiano: 1.234.567,89 o estándar: 1234567.89
  if (/^\-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(cleaned)) {
    const n = Number(cleaned.replace(/\./g, '').replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  }
  if (/^\-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(cleaned)) {
    const n = Number(cleaned.replace(/,/g, ''));
    return Number.isFinite(n) ? n : null;
  }
  const n = Number(cleaned.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

const readUsedPdfKeys = (): string[] => {
  try {
    const raw = localStorage.getItem(PDF_LOCK_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
};

const saveAdminTicket = (ticket: AdminTicket) => {
  try {
    const raw = localStorage.getItem(ADMIN_TICKETS_KEY);
    const list: AdminTicket[] = raw ? (JSON.parse(raw) as AdminTicket[]) : [];
    list.unshift(ticket);
    localStorage.setItem(ADMIN_TICKETS_KEY, JSON.stringify(list));
  } catch {
    // Silencioso en caso de cuota de almacenamiento
  }
};

export function MustDeclarePage({
  isPremium = false,
  isAdmin = false,
  userName = '',
}: MustDeclarePageProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedYear, setSelectedYear] = useState<TaxYear>(2025);
  const [freeTestMode, setFreeTestMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(FREE_MODE_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [step, setStep] = useState<'upload' | 'scanning' | 'result'>('upload');
  const [scanProgress, setScanProgress] = useState(0);
  const [scanLabel, setScanLabel] = useState('Leyendo archivo oficial de la DIAN...');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<ParsedExogena | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [ticketNotice, setTicketNotice] = useState<string | null>(null);
  const [showProblemModal, setShowProblemModal] = useState(false);
  const [problemText, setProblemText] = useState('');
  const [pdfUsedKeys, setPdfUsedKeys] = useState<string[]>(() => readUsedPdfKeys());

  const yearCfg = YEAR_CONFIG[selectedYear];
  const limitPatrimonio = 4500 * yearCfg.uvt;
  const limit1400 = 1400 * yearCfg.uvt;
  const priceLabel = freeTestMode
    ? 'GRATIS (Modo Prueba)'
    : isPremium
      ? '$5.000 COP (Tarifa Premium)'
      : '$10.000 COP (Tarifa Plan Gratuito)';

  const pdfLockKey = result
    ? `${result.taxYear}_${result.identification || 'sin_id'}`
    : '';
  const isPdfAlreadyUsed = Boolean(pdfLockKey && pdfUsedKeys.includes(pdfLockKey));

  const toggleFreeMode = () => {
    const next = !freeTestMode;
    setFreeTestMode(next);
    try {
      localStorage.setItem(FREE_MODE_KEY, String(next));
    } catch {
      // ignore
    }
  };

  const resetPdfLock = () => {
    if (!pdfLockKey) return;
    const next = pdfUsedKeys.filter((k) => k !== pdfLockKey);
    setPdfUsedKeys(next);
    try {
      localStorage.setItem(PDF_LOCK_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    setTicketNotice('Descarga única de PDF restablecida (modo Admin).');
  };

  const parseDianExcel = (buffer: ArrayBuffer, fileName: string): ParsedExogena => {
    const wb = XLSX.read(buffer, { type: 'array' });
    const sheetName =
      wb.SheetNames.find((n) => normalizeText(n).includes('reporte')) ||
      wb.SheetNames[0];
    if (!sheetName) {
      throw new Error('El archivo no contiene hojas de cálculo válidas.');
    }

    const ws = wb.Sheets[sheetName];
    const rows: unknown[][] = XLSX.utils.sheet_to_json(ws, {
      header: 1,
      defval: '',
      raw: true,
    });

    if (!rows.length) {
      throw new Error('La hoja del archivo está vacía.');
    }

    let detectedYear = 0;
    let detectedName = '';
    let detectedId = '';

    let ingresos: number | null = null;
    let patrimonio: number | null = null;
    let consumosTC: number | null = null;
    let consignaciones: number | null = null;
    let compras: number | null = null;
    let retenciones = 0;
    let facturacionElectronica = 0;
    const entities = new Set<string>();

    const findAdjacentValue = (row: unknown[], startIdx: number): string => {
      for (let c = startIdx + 1; c < row.length; c++) {
        const txt = String(row[c] ?? '').trim();
        if (txt) return txt;
      }
      return '';
    };

    const findRowNumeric = (row: unknown[], startIdx: number): number | null => {
      for (let c = startIdx + 1; c < row.length; c++) {
        const val = parseNumericValue(row[c]);
        if (val !== null) return val;
      }
      for (let c = row.length - 1; c >= 0; c--) {
        if (c === startIdx) continue;
        const val = parseNumericValue(row[c]);
        if (val !== null) return val;
      }
      return null;
    };

    for (let r = 0; r < rows.length; r++) {
      const row = rows[r] || [];
      const rowNorm = row.map((cell) => normalizeText(cell));

      for (let c = 0; c < rowNorm.length; c++) {
        const cell = rowNorm[c];
        if (!cell) continue;

        // 1. Año gravable
        if (
          !detectedYear &&
          (cell.includes('ano al que se refiere') ||
            cell.includes('ano gravable') ||
            cell === 'ano')
        ) {
          const rawAdj = findAdjacentValue(row, c);
          const match = rawAdj.match(/20\d{2}/) || cell.match(/20\d{2}/);
          if (match) detectedYear = Number(match[0]);
        }

        // 2. Identificación
        if (
          !detectedId &&
          (cell.includes('identificacion') || cell.includes('numero de documento'))
        ) {
          const adj = findAdjacentValue(row, c);
          if (adj && /\d{5,}/.test(adj.replace(/[^\d]/g, ''))) {
            detectedId = adj;
          }
        }

        // 3. Nombre / Razón social (solo en encabezado, antes de tabla detalle)
        if (
          !detectedName &&
          r < 14 &&
          (cell.includes('nombres / razon social') ||
            cell.includes('nombre / razon social') ||
            cell.includes('apellidos y nombres') ||
            cell.startsWith('nombre'))
        ) {
          const adj = findAdjacentValue(row, c);
          if (adj && adj.length >= 3 && !normalizeText(adj).includes('nit')) {
            detectedName = adj;
          }
        }

        // 4. Los 5 topes oficiales de la DIAN
        if (
          cell.includes('tope 1') ||
          (cell.includes('ingresos') && (cell.includes('tope') || r < 25))
        ) {
          const val = findRowNumeric(row, c);
          if (val !== null && ingresos === null) ingresos = val;
        }
        if (
          cell.includes('tope 2') ||
          (cell.includes('patrimonio') && (cell.includes('tope') || r < 25))
        ) {
          const val = findRowNumeric(row, c);
          if (val !== null && patrimonio === null) patrimonio = val;
        }
        if (
          cell.includes('tope 3') ||
          cell.includes('consumo tc') ||
          cell.includes('consumos mediante tarjeta') ||
          (cell.includes('tarjeta') && cell.includes('tope'))
        ) {
          const val = findRowNumeric(row, c);
          if (val !== null && consumosTC === null) consumosTC = val;
        }
        if (
          cell.includes('tope 4') ||
          (cell.includes('movimiento') && cell.includes('tope')) ||
          cell.includes('consignaciones') ||
          cell.includes('depositos')
        ) {
          const val = findRowNumeric(row, c);
          if (val !== null && consignaciones === null) consignaciones = val;
        }
        if (
          cell.includes('tope 5') ||
          (cell.includes('compras') && (cell.includes('tope') || r < 25))
        ) {
          const val = findRowNumeric(row, c);
          if (val !== null && compras === null) compras = val;
        }

        // 5. Retenciones (R132) y Facturación Electrónica (1%)
        if (cell.includes('r132') || cell.includes('retenciones ano gravable')) {
          const val = findRowNumeric(row, c);
          if (val !== null) retenciones += val;
        }
        if (
          cell.includes('facturacion electronica susceptible de beneficio') ||
          cell.includes('facturacion electronica')
        ) {
          const val = findRowNumeric(row, c);
          if (val !== null && val > facturacionElectronica) {
            facturacionElectronica = val;
          }
        }
      }

      // Contar terceros reportantes únicos (NIT / Nombre en filas de detalle)
      if (r >= 19) {
        const nitCell = String(row[0] ?? '').trim();
        if (nitCell && /\d{5,}/.test(nitCell.replace(/[^\d]/g, ''))) {
          entities.add(nitCell);
        }
      }
    }

    // Fallback secundario para año en el nombre del archivo si no vino en celda
    if (!detectedYear) {
      const m = fileName.match(/20(2[0-9])/);
      if (m) detectedYear = Number(m[0]);
    }

    // Validación estricta de año gravable
    if (!detectedYear) {
      throw new Error(
        'Archivo rechazado: no fue posible identificar el Año Gravable dentro de la Exógena. Asegúrate de subir el archivo oficial descargado de la DIAN sin editar.'
      );
    }

    if (detectedYear !== selectedYear) {
      throw new Error(
        `Archivo rechazado: el documento corresponde al Año Gravable ${detectedYear}, pero seleccionaste AG ${selectedYear}. Por favor selecciona el año correcto o carga el archivo Exógena AG ${selectedYear} sin modificar.`
      );
    }

    // Validación estricta: exigir Nombre + los 5 topes oficiales
    const missing: string[] = [];
    if (!detectedName) missing.push('Nombre o Razón Social');
    if (ingresos === null) missing.push('Tope 1 (Ingresos)');
    if (patrimonio === null) missing.push('Tope 2 (Patrimonio)');
    if (consumosTC === null) missing.push('Tope 3 (Consumos con Tarjeta)');
    if (consignaciones === null) missing.push('Tope 4 (Consignaciones / Movimientos)');
    if (compras === null) missing.push('Tope 5 (Compras)');

    if (missing.length > 0) {
      throw new Error(
        `Archivo rechazado: faltan campos obligatorios de la Exógena oficial (${missing.join(', ')}). Descarga el Excel original desde la DIAN sin eliminar filas ni columnas.`
      );
    }

    return {
      taxYear: detectedYear,
      fullName: detectedName,
      identification: detectedId || 'No informada',
      ingresos: ingresos ?? 0,
      patrimonio: patrimonio ?? 0,
      consumosTC: consumosTC ?? 0,
      consignaciones: consignaciones ?? 0,
      compras: compras ?? 0,
      retenciones,
      facturacionElectronica,
      entitiesCount: entities.size,
      fileName,
    };
  };

  const handleFileProcess = (file: File) => {
    setErrorMsg(null);
    setTicketNotice(null);

    if (!/\.(xlsx|xls|csv)$/i.test(file.name)) {
      setErrorMsg(
        'Formato no permitido. Sube el archivo Excel oficial de Exógena descargado de la DIAN (.xlsx o .xls).'
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = (ev) => {
      const buffer = ev.target?.result;
      if (!(buffer instanceof ArrayBuffer)) {
        setErrorMsg('No se pudo leer el archivo seleccionado.');
        return;
      }

      setStep('scanning');
      setScanProgress(18);
      setScanLabel('Validando estructura oficial DIAN (hoja Reporte)...');

      window.setTimeout(() => {
        setScanProgress(55);
        setScanLabel(`Verificando Año Gravable ${selectedYear} y los 5 topes legales...`);
      }, 350);

      window.setTimeout(() => {
        try {
          const parsed = parseDianExcel(buffer, file.name);
          setScanProgress(100);
          setScanLabel('Diagnóstico completado con éxito.');
          setResult(parsed);
          window.setTimeout(() => setStep('result'), 300);
        } catch (err) {
          setStep('upload');
          setScanProgress(0);
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'No fue posible analizar el archivo de Exógena.'
          );
        }
      }, 850);
    };
    reader.onerror = () => {
      setErrorMsg('Error al abrir el archivo en tu dispositivo.');
    };
    reader.readAsArrayBuffer(file);
  };

  const evaluation = useMemo(() => {
    if (!result) return null;
    const rows = [
      {
        label: 'Ingresos brutos',
        topeName: 'Tope 1',
        value: result.ingresos,
        limit: limit1400,
        uvtCount: '1.400 UVT',
      },
      {
        label: 'Patrimonio bruto',
        topeName: 'Tope 2',
        value: result.patrimonio,
        limit: limitPatrimonio,
        uvtCount: '4.500 UVT',
      },
      {
        label: 'Consumos con tarjeta de crédito',
        topeName: 'Tope 3',
        value: result.consumosTC,
        limit: limit1400,
        uvtCount: '1.400 UVT',
      },
      {
        label: 'Consignaciones / depósitos / inversiones',
        topeName: 'Tope 4',
        value: result.consignaciones,
        limit: limit1400,
        uvtCount: '1.400 UVT',
      },
      {
        label: 'Compras y consumos totales',
        topeName: 'Tope 5',
        value: result.compras,
        limit: limit1400,
        uvtCount: '1.400 UVT',
      },
    ].map((item) => {
      const pct = item.limit > 0 ? Math.min(100, (item.value / item.limit) * 100) : 0;
      const exceeded = item.value >= item.limit;
      return { ...item, pct, exceeded };
    });

    const mustDeclare = rows.some((r) => r.exceeded);
    const exceededCount = rows.filter((r) => r.exceeded).length;
    const feDeduction = result.facturacionElectronica * 0.01;
    return { rows, mustDeclare, exceededCount, feDeduction };
  }, [result, limit1400, limitPatrimonio]);

  const handleDownloadExecutivePdf = () => {
    if (!result || !evaluation) return;
    if (isPdfAlreadyUsed) {
      setErrorMsg(
        'La descarga única del informe PDF para este pago ya fue utilizada.'
      );
      return;
    }

    const emissionDate = new Date().toLocaleDateString('es-CO', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });

    const rowsHtml = evaluation.rows
      .map(
        (r) => `
        <tr>
          <td><strong>${r.topeName}</strong> · ${r.label}</td>
          <td style="text-align:right;">${formatCOP(r.value)}</td>
          <td style="text-align:right;">${formatCOP(r.limit)} (${r.uvtCount})</td>
          <td style="text-align:center;font-weight:700;color:${r.exceeded ? '#991B1B' : '#065F46'};">
            ${r.exceeded ? 'SUPERA TOPE' : 'DENTRO DEL LÍMITE'}
          </td>
        </tr>`
      )
      .join('');

    const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8" />
<title>Informe Técnico de Diagnóstico Fiscal AG ${result.taxYear} - TRIBUTCALEND</title>
<style>
  body { font-family: Georgia, "Times New Roman", serif; color: #0F172A; margin: 40px 48px; line-height: 1.62; font-size: 11pt; }
  .header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 3px solid #2E1065; padding-bottom: 14px; margin-bottom: 24px; }
  .brand { font-family: Arial, sans-serif; font-size: 20pt; font-weight: 800; color: #2E1065; letter-spacing: 0.5px; }
  .sub { font-family: Arial, sans-serif; font-size: 8.5pt; color: #64748B; text-transform: uppercase; letter-spacing: 1.2px; }
  .badge { font-family: Arial, sans-serif; padding: 8px 16px; border-radius: 6px; font-weight: 800; font-size: 10pt; color: #FFFFFF; background: ${evaluation.mustDeclare ? '#991B1B' : '#065F46'}; }
  h1 { font-size: 15pt; color: #2E1065; margin: 0 0 8px 0; }
  h2 { font-family: Arial, sans-serif; font-size: 10.5pt; color: #2E1065; text-transform: uppercase; letter-spacing: 0.8px; border-bottom: 1px solid #CBD5E1; padding-bottom: 4px; margin-top: 22px; }
  p { text-align: justify; margin: 8px 0 12px 0; }
  .meta { width: 100%; border-collapse: collapse; margin: 14px 0 18px 0; font-family: Arial, sans-serif; font-size: 9.5pt; }
  .meta td { padding: 6px 10px; border: 1px solid #E2E8F0; }
  .meta td.k { background: #F8FAFC; font-weight: 700; color: #334155; width: 24%; }
  table.data { width: 100%; border-collapse: collapse; margin: 14px 0; font-family: Arial, sans-serif; font-size: 9pt; }
  table.data th { background: #2E1065; color: #FFFFFF; padding: 8px 10px; text-align: left; }
  table.data td { padding: 8px 10px; border-bottom: 1px solid #CBD5E1; }
  .callout { background: #F5F3FF; border-left: 4px solid #6D28D9; padding: 12px 16px; margin: 16px 0; font-family: Arial, sans-serif; font-size: 9.5pt; text-align: justify; }
  .footer { margin-top: 34px; border-top: 1px solid #CBD5E1; padding-top: 12px; font-family: Arial, sans-serif; font-size: 8pt; color: #64748B; text-align: justify; }
  .seal { margin-top: 28px; text-align: right; font-family: Arial, sans-serif; font-size: 9pt; color: #2E1065; font-weight: 700; }
  @media print { body { margin: 24px 30px; } }
</style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">TRIBUTCALEND</div>
      <div class="sub">Informe Ejecutivo de Revisión Fiscal · Diagnóstico de Exógena</div>
    </div>
    <div class="badge">${evaluation.mustDeclare ? 'OBLIGADO A DECLARAR' : 'NO SUPERA TOPES REPORTADOS'}</div>
  </div>

  <h1>Dictamen Preliminar de Obligación de Declarar Renta — AG ${result.taxYear}</h1>

  <table class="meta">
    <tr><td class="k">Contribuyente</td><td>${result.fullName}</td><td class="k">Identificación</td><td>${result.identification}</td></tr>
    <tr><td class="k">Año Gravable</td><td>AG ${result.taxYear}</td><td class="k">Fecha de Emisión</td><td>${emissionDate}</td></tr>
    <tr><td class="k">UVT Aplicable</td><td>${formatCOP(yearCfg.uvt)} (${yearCfg.resolution})</td><td class="k">Terceros Reportantes</td><td>${result.entitiesCount}</td></tr>
  </table>

  <h2>I. Objeto y Alcance del Análisis</h2>
  <p>El presente informe ejecutivo ha sido emitido con base exclusivamente en el archivo oficial de Información Exógena (hoja <em>Reporte</em>) suministrado por el contribuyente para el Año Gravable ${result.taxYear}. El contraste normativo se realiza frente a los topes legales de patrimonio bruto (4.500 UVT) e ingresos, consumos mediante tarjeta de crédito, consignaciones bancarias y compras totales (1.400 UVT), de conformidad con el Estatuto Tributario colombiano y la resolución de UVT vigente para dicho periodo.</p>

  <h2>II. Evaluación Cuantitativa de los Cinco Topes Legales</h2>
  <table class="data">
    <thead>
      <tr>
        <th>Concepto Evaluado</th>
        <th style="text-align:right;">Valor Reportado</th>
        <th style="text-align:right;">Límite Legal</th>
        <th style="text-align:center;">Estado</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>

  <h2>III. Conclusión Ejecutiva y Hallazgos Adicionales</h2>
  <p>${
    evaluation.mustDeclare
      ? `Con base en la información reportada por terceros a la DIAN, el contribuyente <strong>supera ${evaluation.exceededCount} de los cinco (5) topes legales</strong> evaluados, por lo cual se concluye que <strong>SÍ se encuentra obligado a presentar la Declaración del Impuesto sobre la Renta correspondiente al Año Gravable ${result.taxYear}</strong> dentro del plazo establecido por el calendario tributario.`
      : `Con base en la información reportada por terceros a la DIAN, el contribuyente <strong>no supera ninguno de los cinco (5) topes legales</strong> evaluados en el archivo analizado. No obstante, esta conclusión depende de la integridad de los datos reportados por terceros; si existen ingresos, consignaciones o bienes no incluidos en la Exógena, deberá validarse su inclusión antes del vencimiento.`
  }</p>

  <div class="callout">
    <strong>Retenciones en la Fuente (R132):</strong> ${formatCOP(result.retenciones)}<br/>
    <strong>Facturación Electrónica susceptible de beneficio (1%):</strong> ${formatCOP(result.facturacionElectronica)} (deducción estimada hasta ${formatCOP(evaluation.feDeduction)} sujeto a requisitos del artículo 336 del Estatuto Tributario).<br/>
    <strong>Beneficio Exclusivo Clientes Premium TRIBUTCALEND:</strong> 20% de descuento en la elaboración personalizada de tu declaración de renta.
  </div>

  <div class="seal">Emitido por Motor de Diagnóstico Fiscal · Sello Digital TRIBUTCALEND<br/>Descarga única autorizada — AG ${result.taxYear}</div>

  <div class="footer">
    <strong>Nota Legal y de Alcance:</strong> Este documento constituye un informe técnico de orientación preliminar construido a partir de los datos suministrados por el usuario en su archivo de Información Exógena. No reemplaza la revisión integral de un Contador Público ni la verificación de la totalidad de documentos soporte frente a la DIAN. Los valores normativos de años proyectados están sujetos a confirmación oficial [VERIFICAR CON DIAN / TEXTO OFICIAL].
  </div>
</body>
</html>`;

    const win = window.open('', '_blank', 'width=920,height=780');
    if (!win) {
      setErrorMsg(
        'Tu navegador bloqueó la ventana del PDF. Permite ventanas emergentes e intenta nuevamente.'
      );
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    window.setTimeout(() => {
      win.print();
    }, 350);

    // Registrar bloqueo de descarga única por pago
    const updated = Array.from(new Set([...pdfUsedKeys, pdfLockKey]));
    setPdfUsedKeys(updated);
    try {
      localStorage.setItem(PDF_LOCK_KEY, JSON.stringify(updated));
    } catch {
      // ignore
    }
    setTicketNotice(
      'Informe PDF emitido exitosamente. Esta descarga única quedó registrada.'
    );
  };

  const handleRequestElaboration = () => {
    if (!result) return;
    const ticket: AdminTicket = {
      id: `TC-${Date.now()}`,
      type: 'elaboracion',
      createdAt: new Date().toISOString(),
      userName: result.fullName || userName || 'Cliente',
      identification: result.identification,
      taxYear: result.taxYear,
      status: 'pendiente',
      summary: `Solicitud de elaboración de declaración de renta AG ${result.taxYear} (${
        isPremium ? 'Aplica 20% OFF Premium' : 'Plan Gratuito'
      }).`,
    };
    saveAdminTicket(ticket);
    setTicketNotice(
      `Solicitud enviada a nuestro equipo (Ticket ${ticket.id}). ${
        isPremium ? 'Se aplicará tu 20% de descuento Premium.' : 'Te contactaremos pronto.'
      }`
    );
  };

  const handleSendProblem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!problemText.trim()) return;
    const ticket: AdminTicket = {
      id: `TC-ERR-${Date.now()}`,
      type: 'problema',
      createdAt: new Date().toISOString(),
      userName: result?.fullName || userName || 'Cliente',
      identification: result?.identification || 'No informada',
      taxYear: selectedYear,
      status: 'pendiente',
      summary: problemText.trim(),
    };
    saveAdminTicket(ticket);
    setProblemText('');
    setShowProblemModal(false);
    setTicketNotice(
      `Reporte enviado al Administrador (Ticket ${ticket.id}). Gracias por ayudarnos a mejorar.`
    );
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Encabezado Ejecutivo */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#1E0A3C] via-[#2E1065] to-[#5B21B6] p-6 sm:p-8 text-white shadow-xl">
        <div className="absolute -right-12 -top-12 h-48 w-48 rounded-full bg-[#D4AF37]/20 blur-3xl" />
        <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl space-y-2.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/50 bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#FDE68A]">
              <Sparkles className="h-3.5 w-3.5" />
              Producto Estrella · ¿Debo declarar?
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Diagnóstico Inteligente de Exógena
            </h1>
            <p className="text-sm sm:text-base text-purple-100 leading-relaxed">
              <strong>Solo necesitas tu archivo Excel de Exógena</strong> (sin editar)
              para saber al instante si estás obligado a declarar renta. Disponible
              únicamente desde el <strong>Año Gravable 2025 en adelante</strong>.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
                {priceLabel}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D4AF37]/25 border border-[#D4AF37]/50 px-3 py-1 text-xs font-bold text-[#FEF3C7]">
                <BadgePercent className="h-3.5 w-3.5" />
                Clientes Premium: 20% OFF en tu declaración
              </span>
            </div>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={toggleFreeMode}
              className={`rounded-2xl border px-3.5 py-2 text-xs font-bold transition ${
                freeTestMode
                  ? 'border-emerald-300 bg-emerald-500/20 text-emerald-100'
                  : 'border-amber-300 bg-amber-500/20 text-amber-100'
              }`}
            >
              Admin · Modo Prueba Gratis: {freeTestMode ? 'ACTIVO' : 'INACTIVO'}
            </button>
          )}
        </div>
      </section>

      {/* Avisos de ticket / error */}
      {ticketNotice && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{ticketNotice}</span>
        </div>
      )}
      {errorMsg && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Barra de progreso */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { id: 'upload', label: '1. Subir Exógena' },
          { id: 'scanning', label: '2. Validando Topes' },
          { id: 'result', label: '3. Dictamen PDF' },
        ].map((item, idx) => {
          const active =
            step === item.id ||
            (step === 'scanning' && idx === 0) ||
            step === 'result';
          return (
            <div
              key={item.id}
              className={`rounded-xl px-3 py-2 text-center text-xs font-bold transition ${
                active
                  ? 'bg-[#2E1065] text-white shadow-sm'
                  : 'bg-slate-100 text-slate-500'
              }`}
            >
              {item.label}
            </div>
          );
        })}
      </div>

      {/* PASO 1: Carga de Exógena */}
      {step === 'upload' && (
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-[#0F172A]">
                Selecciona el Año Gravable a consultar
              </h2>
              <p className="text-xs text-slate-500">
                Solo se admiten archivos oficiales DIAN desde AG 2025 en adelante.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {([2025, 2026] as TaxYear[]).map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => {
                    setSelectedYear(yr);
                    setErrorMsg(null);
                  }}
                  className={`rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                    selectedYear === yr
                      ? 'bg-[#2E1065] text-white shadow-md'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  AG {yr}
                </button>
              ))}
            </div>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const f = e.dataTransfer.files?.[0];
              if (f) handleFileProcess(f);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`cursor-pointer rounded-3xl border-2 border-dashed p-8 text-center transition ${
              dragActive
                ? 'border-[#6D28D9] bg-purple-50'
                : 'border-purple-200 bg-gradient-to-b from-purple-50/40 to-white hover:border-[#6D28D9]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFileProcess(f);
                e.target.value = '';
              }}
            />
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2E1065] to-[#7C3AED] text-white shadow-lg">
              <Upload className="h-7 w-7" />
            </div>
            <p className="text-base font-extrabold text-[#0F172A]">
              Arrastra tu Excel de Exógena AG {selectedYear} aquí
            </p>
            <p className="mt-1 text-xs text-slate-500">
              O haz clic para seleccionarlo · Archivo oficial sin editar (.xlsx / .xls)
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-slate-50 p-3.5 text-xs">
            <button
              type="button"
              onClick={() => setShowGuide((v) => !v)}
              className="inline-flex items-center gap-1.5 font-bold text-[#5B21B6] hover:underline"
            >
              <FileText className="h-4 w-4" />
              {showGuide
                ? 'Ocultar guía para descargar Exógena'
                : '¿Cómo descargar mi Exógena de la DIAN paso a paso?'}
            </button>
            <button
              type="button"
              onClick={() => setShowProblemModal(true)}
              className="inline-flex items-center gap-1.5 font-semibold text-slate-600 hover:text-[#2E1065]"
            >
              <Bug className="h-3.5 w-3.5" />
              Reportar un problema
            </button>
          </div>

          {showGuide && (
            <div className="rounded-2xl border border-purple-100 bg-purple-50/50 p-4 text-xs text-slate-700 space-y-2">
              <ol className="list-decimal pl-5 space-y-1.5 leading-relaxed">
                <li>
                  Ingresa al portal oficial de la DIAN en{' '}
                  <a
                    href="https://muisca.dian.gov.co/"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-bold text-[#5B21B6] underline"
                  >
                    muisca.dian.gov.co <ExternalLink className="h-3 w-3" />
                  </a>{' '}
                  con tu documento y contraseña.
                </li>
                <li>
                  En el tablero principal, selecciona{' '}
                  <strong>Consultar Información Exógena (reportada por terceros)</strong>.
                </li>
                <li>
                  Elige el <strong>Año Gravable {selectedYear}</strong> y pulsa{' '}
                  <strong>Consultar / Descargar Excel</strong>.
                </li>
                <li>
                  Sube el archivo exactamente como lo descargaste,{' '}
                  <strong>sin editar filas ni columnas</strong>. Nunca guardamos tu
                  contraseña ni enviamos tus archivos a terceros.
                </li>
              </ol>
            </div>
          )}
        </section>
      )}

      {/* PASO 2: Escáner automático */}
      {step === 'scanning' && (
        <section className="rounded-3xl border border-purple-200 bg-white p-8 text-center shadow-sm space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-purple-100 text-[#5B21B6]">
            <Clock className="h-7 w-7 animate-pulse" />
          </div>
          <h3 className="text-lg font-extrabold text-[#0F172A]">
            Analizando tu Exógena AG {selectedYear}
          </h3>
          <p className="text-sm text-slate-600">{scanLabel}</p>
          <div className="mx-auto h-3 max-w-md overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#2E1065] via-[#6D28D9] to-[#D4AF37] transition-all duration-500"
              style={{ width: `${scanProgress}%` }}
            />
          </div>
          <p className="text-xs font-bold text-[#5B21B6]">{scanProgress}%</p>
        </section>
      )}

      {/* PASO 3: Resultado Ejecutivo */}
      {step === 'result' && result && evaluation && (
        <section className="space-y-5">
          <div
            className={`rounded-3xl border p-6 shadow-md ${
              evaluation.mustDeclare
                ? 'border-rose-200 bg-gradient-to-br from-rose-50 to-white'
                : 'border-emerald-200 bg-gradient-to-br from-emerald-50 to-white'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ${
                    evaluation.mustDeclare
                      ? 'bg-rose-600 text-white'
                      : 'bg-emerald-600 text-white'
                  }`}
                >
                  {evaluation.mustDeclare ? (
                    <AlertTriangle className="h-3.5 w-3.5" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  {evaluation.mustDeclare
                    ? 'OBLIGADO A DECLARAR RENTA'
                    : 'NO SUPERA TOPES EN EXÓGENA'}
                </span>
                <h2 className="text-xl font-extrabold text-[#0F172A]">
                  {result.fullName}
                </h2>
                <p className="text-xs text-slate-600">
                  ID: <strong>{result.identification}</strong> · AG{' '}
                  <strong>{result.taxYear}</strong> · UVT:{' '}
                  <strong>{formatCOP(yearCfg.uvt)}</strong> · Terceros:{' '}
                  <strong>{result.entitiesCount}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setStep('upload');
                  setResult(null);
                  setErrorMsg(null);
                }}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Analizar otro archivo
              </button>
            </div>
          </div>

          {/* 5 Topes con barras animadas */}
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <h3 className="text-sm font-extrabold uppercase tracking-wider text-[#2E1065]">
              Evaluación de los 5 Topes Legales (AG {result.taxYear})
            </h3>
            <div className="space-y-4">
              {evaluation.rows.map((r) => (
                <div key={r.topeName} className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[#0F172A]">
                      {r.topeName} · {r.label}
                    </span>
                    <span
                      className={`font-extrabold ${
                        r.exceeded ? 'text-rose-700' : 'text-emerald-700'
                      }`}
                    >
                      {formatCOP(r.value)} / {formatCOP(r.limit)} ({r.uvtCount})
                    </span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all duration-700 ${
                        r.exceeded
                          ? 'bg-gradient-to-r from-rose-500 to-rose-700'
                          : 'bg-gradient-to-r from-emerald-400 to-emerald-600'
                      }`}
                      style={{ width: `${Math.max(4, r.pct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Hallazgos extra: R132 + FE 1% */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-purple-100 bg-purple-50/50 p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#5B21B6]">
                Retenciones Reportadas (R132)
              </p>
              <p className="mt-1 text-xl font-extrabold text-[#0F172A]">
                {formatCOP(result.retenciones)}
              </p>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                Facturación Electrónica (Beneficio 1%)
              </p>
              <p className="mt-1 text-xl font-extrabold text-[#0F172A]">
                {formatCOP(result.facturacionElectronica)}
              </p>
              <p className="text-[11px] text-amber-900">
                Deducción estimada hasta {formatCOP(evaluation.feDeduction)}.
              </p>
            </div>
          </div>

                    <QuickTaxSimulator
            taxYear={result.taxYear}
            uvt={yearCfg.uvt}
            ingresos={result.ingresos}
            retenciones={result.retenciones}
            facturacionElectronica={result.facturacionElectronica}
            isPremium={isPremium}
            onRequestElaboration={handleRequestElaboration}
          />

          {/* Acciones finales: PDF único + Ticket declaración + Reportar problema */}
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={isPdfAlreadyUsed}
                onClick={handleDownloadExecutivePdf}
                className={`inline-flex items-center gap-2 rounded-2xl px-5 py-3 text-xs font-extrabold text-white shadow-md transition ${
                  isPdfAlreadyUsed
                    ? 'cursor-not-allowed bg-slate-400'
                    : 'bg-gradient-to-r from-[#2E1065] to-[#6D28D9] hover:brightness-110'
                }`}
              >
                {isPdfAlreadyUsed ? (
                  <Lock className="h-4 w-4" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                {isPdfAlreadyUsed
                  ? 'PDF único ya descargado'
                  : 'Descargar Informe PDF Formal (1 descarga)'}
              </button>

              <button
                type="button"
                onClick={handleRequestElaboration}
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-[#B45309] to-[#D4AF37] px-5 py-3 text-xs font-extrabold text-white shadow-md transition hover:brightness-105"
              >
                <Send className="h-4 w-4" />
                Elaborar mi declaración con TributCalend
                <ArrowRight className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setShowProblemModal(true)}
                className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                <Bug className="h-4 w-4" />
                Reportar un problema
              </button>

              {isAdmin && isPdfAlreadyUsed && (
                <button
                  type="button"
                  onClick={resetPdfLock}
                  className="inline-flex items-center gap-1.5 rounded-2xl border border-purple-200 bg-purple-50 px-3.5 py-2.5 text-xs font-bold text-[#5B21B6]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Resetear PDF (Admin)
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-500">
              Clientes <strong>TRIBUTCALEND Premium</strong> obtienen{' '}
              <strong>20% de descuento</strong> en la elaboración de su declaración de
              renta. Cada diagnóstico pagado incluye una (1) descarga oficial en PDF.
            </p>
          </div>
        </section>
      )}

      {/* Modal simple: Reportar un problema */}
      {showProblemModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#0F172A]">
                Reportar un problema
              </h3>
              <button
                type="button"
                onClick={() => setShowProblemModal(false)}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSendProblem} className="space-y-3">
              <textarea
                rows={4}
                required
                value={problemText}
                onChange={(e) => setProblemText(e.target.value)}
                placeholder="Cuéntanos brevemente qué ocurrió con tu archivo o resultado..."
                className="w-full rounded-2xl border border-slate-200 p-3 text-sm focus:border-[#6D28D9] focus:outline-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowProblemModal(false)}
                  className="rounded-xl px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#2E1065] px-4 py-2 text-xs font-extrabold text-white"
                >
                  <Send className="h-3.5 w-3.5" />
                  Enviar al Administrador
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default MustDeclarePage;