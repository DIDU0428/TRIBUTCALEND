import { isAndroidNativeApp, startDictamenPayment } from '../services/dictamenPayments';
import { QuickTaxSimulator } from '../components/QuickTaxSimulator';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createDictamenTicketCloud, getDictamenUsageCloud, markPdfDownloadUsedCloud, markPremiumFreeYearUsedCloud, resetDictamenUsageAdminCloud } from '../services/dictamenCloud';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  ArrowRight,
  BadgePercent,
  Bug,
  CalendarClock,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Keyboard,
  Lock,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react';

interface MustDeclarePageProps {
  isPremium?: boolean;
  isTrial?: boolean;
  isAdmin?: boolean;
  userName?: string;
  userDocumentId?: string;
}

type TaxYear = 2025 | 2026;

interface EntitySummary {
  name: string;
  count: number;
  total: number;
}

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
  saldoAFavorExogena: number;
  facturacionElectronica: number;
  entitiesCount: number;
  topEntities: EntitySummary[];
  fileName: string;
  source: 'excel' | 'manual';
  isThirdParty: boolean;
}

interface AdminTicket {
  id: string;
  type: 'elaboracion' | 'problema' | 'otro_ano';
  createdAt: string;
  userName: string;
  identification: string;
  taxYear: number;
  status: 'pendiente' | 'en_proceso' | 'finalizado';
  summary: string;
}

const FREE_MODE_KEY = 'tc_must_declare_free_mode_v1';
const PDF_LOCK_KEY = 'tc_must_declare_pdf_used_v1';
const PREMIUM_FREE_USED_KEY = 'tc_dictamen_premium_free_used_v1';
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

const onlyDigits = (raw: unknown): string => String(raw ?? '').replace(/[^\d]/g, '');

const parseNumericValue = (raw: unknown): number | null => {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  if (!s) return null;
  const cleaned = s.replace(/\$/g, '').replace(/\s+/g, '');
  if (!cleaned || !/\d/.test(cleaned)) return null;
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

const readJsonList = (key: string): string[] => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
};

const saveAdminTicket = (ticket: AdminTicket) => {
  void createDictamenTicketCloud(ticket);
  try {
    const raw = localStorage.getItem(ADMIN_TICKETS_KEY);
    const list: AdminTicket[] = raw ? (JSON.parse(raw) as AdminTicket[]) : [];
    list.unshift(ticket);
    localStorage.setItem(ADMIN_TICKETS_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
};

function checkIfDifferentTaxpayer(
  detectedName: string,
  detectedId: string,
  userName: string,
  userDocId: string
): boolean {
  const docA = onlyDigits(detectedId);
  const docB = onlyDigits(userDocId);
  if (docA && docB && docA.length >= 5 && docB.length >= 5) {
    return docA !== docB;
  }
  const nameA = normalizeText(detectedName);
  const nameB = normalizeText(userName);
  if (nameA.length >= 6 && nameB.length >= 6) {
    const tokensB = nameB.split(' ').filter((t) => t.length >= 3);
    const matches = tokensB.filter((t) => nameA.includes(t));
    if (tokensB.length >= 2 && matches.length === 0) return true;
  }
  return false;
}

export function MustDeclarePage({
  isPremium = false,
  isTrial = false,
  isAdmin = false,
  userName = '',
  userDocumentId = '',
}: MustDeclarePageProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedYear, setSelectedYear] = useState<TaxYear>(2025);
  const [freeTestMode, setFreeTestMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(FREE_MODE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [step, setStep] = useState<'upload' | 'scanning' | 'confirm' | 'result'>('upload');
  const [scanProgress, setScanProgress] = useState(0);
  const [scanLabel, setScanLabel] = useState('Escaneando conceptos oficiales DIAN...');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [uploadFailed, setUploadFailed] = useState(false);
  const [showManualForm, setShowManualForm] = useState(false);
  const [result, setResult] = useState<ParsedExogena | null>(null);
  const [thirdPartyAuthorized, setThirdPartyAuthorized] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [ticketNotice, setTicketNotice] = useState<string | null>(null);
  const [showProblemModal, setShowProblemModal] = useState(false);
  const [problemText, setProblemText] = useState('');
  const [pdfUsedKeys, setPdfUsedKeys] = useState<string[]>(() => readJsonList(PDF_LOCK_KEY));
  const [premiumUsedYears, setPremiumUsedYears] = useState<string[]>(() =>
    readJsonList(PREMIUM_FREE_USED_KEY)
  );

  useEffect(() => {
    void getDictamenUsageCloud().then((state) => {
      setPremiumUsedYears(state.premiumFreeYears);
      setPdfUsedKeys(state.usedPdfKeys);
    });
  }, []);

  // Estado del formulario manual (solo visible si falla la carga)
  const [manualForm, setManualForm] = useState({
    fullName: userName || '',
    identification: userDocumentId || '',
    ingresos: '',
    patrimonio: '',
    consumosTC: '',
    consignaciones: '',
    compras: '',
    retenciones: '',
    saldoAFavor: '',
  });

  // Regla exacta de precios:
  // - Premium PAGO (!isTrial): 1 consulta GRATIS por cada Año Gravable (si no es tercero).
  // - Segunda consulta del mismo año, tercero, Plan Gratuito o Prueba (isTrial): $5.000 COP.
  const isPaidPremium = Boolean(isPremium && !isTrial);
  const premiumYearKey = `${normalizeText(userName || 'user')}_${selectedYear}`;
  const hasUsedFreeThisYear = premiumUsedYears.includes(premiumYearKey);
  const isEligibleFreeThisQuery =
    freeTestMode || (isPaidPremium && !hasUsedFreeThisYear && !result?.isThirdParty);
  const priceCOP = 5000;
  const [paymentPaid, setPaymentPaid] = useState(false);
  const [paymentBusy, setPaymentBusy] = useState(false);
  const requiresPayment = !isEligibleFreeThisQuery && !paymentPaid;

  const yearCfg = YEAR_CONFIG[selectedYear];
  const limitPatrimonio = 4500 * yearCfg.uvt;
  const limit1400 = 1400 * yearCfg.uvt;

  const pdfLockKey = result ? `${result.taxYear}_${result.identification || 'sin_id'}_${result.source}` : '';
  const isPdfAlreadyUsed = Boolean(pdfLockKey && pdfUsedKeys.includes(pdfLockKey));

  const priceBadge = freeTestMode
    ? 'Admin · Modo Prueba: $0 COP'
    : isPaidPremium && !hasUsedFreeThisYear
      ? `GRATIS · 1ra consulta AG ${selectedYear} (Plan Premium)`
      : isPaidPremium && hasUsedFreeThisYear
        ? `${formatCOP(priceCOP)} COP · Ya usaste tu consulta gratis AG ${selectedYear}`
        : isTrial
          ? `${formatCOP(priceCOP)} COP · Usuarios en prueba deben pagar`
          : `${formatCOP(priceCOP)} COP · Tarifa por consulta`;

  const toggleFreeMode = () => {
    const next = !freeTestMode;
    setFreeTestMode(next);
    try {
      localStorage.setItem(FREE_MODE_KEY, String(next));
    } catch {
      // ignore
    }
  };

  const resetTestLocks = () => {
    setPdfUsedKeys([]);
    setPremiumUsedYears([]);
    try {
      localStorage.removeItem(PDF_LOCK_KEY);
      localStorage.removeItem(PREMIUM_FREE_USED_KEY); void resetDictamenUsageAdminCloud();
    } catch {
      // ignore
    }
    setTicketNotice('Bloqueos de PDF y consulta gratis restablecidos (modo Admin).');
  };

  const parseDianExcel = (buffer: ArrayBuffer, fileName: string): ParsedExogena => {
    const wb = XLSX.read(buffer, { type: 'array', cellText: true, cellDates: false });
    const sheetName =
      wb.SheetNames.find((n) => normalizeText(n).includes('reporte')) || wb.SheetNames[0];
    if (!sheetName) {
      throw new Error('El archivo no contiene hojas de cálculo válidas.');
    }

    const ws = wb.Sheets[sheetName];
    const rowMap = new Map<number, Map<number, unknown>>();
    for (const addr of Object.keys(ws)) {
      if (addr.startsWith('!')) continue;
      const cellObj = ws[addr] as XLSX.CellObject | undefined;
      if (!cellObj || (cellObj.v === undefined && cellObj.w === undefined)) continue;
      const pos = XLSX.utils.decode_cell(addr);
      let cols = rowMap.get(pos.r);
      if (!cols) {
        cols = new Map<number, unknown>();
        rowMap.set(pos.r, cols);
      }
      cols.set(pos.c, cellObj.v !== undefined ? cellObj.v : cellObj.w);
    }

    if (rowMap.size === 0) {
      throw new Error(`La hoja "${sheetName}" está vacía.`);
    }

    const sortedRowNums = Array.from(rowMap.keys()).sort((a, b) => a - b);

    let detectedYear = 0;
    let detectedName = '';
    let detectedId = '';

    let ingresos: number | null = null;
    let patrimonio: number | null = null;
    let consumosTC: number | null = null;
    let consignaciones: number | null = null;
    let compras: number | null = null;
    let retenciones = 0;
    let saldoAFavorExogena = 0;
    let facturacionElectronica = 0;
    const entityMap = new Map<string, EntitySummary>();

    const firstTextAfter = (cols: Map<number, unknown>, afterCol: number): string => {
      const keys = Array.from(cols.keys()).sort((a, b) => a - b);
      for (const k of keys) {
        if (k <= afterCol) continue;
        const txt = String(cols.get(k) ?? '').trim();
        if (txt) return txt;
      }
      return '';
    };

    const rowNumeric = (cols: Map<number, unknown>, labelCol: number): number | null => {
      const directF = parseNumericValue(cols.get(5));
      if (directF !== null) return directF;
      const keys = Array.from(cols.keys()).sort((a, b) => a - b);
      for (const k of keys) {
        if (k <= labelCol) continue;
        const n = parseNumericValue(cols.get(k));
        if (n !== null) return n;
      }
      return null;
    };

    for (const r of sortedRowNums) {
      const cols = rowMap.get(r)!;
      const colKeys = Array.from(cols.keys()).sort((a, b) => a - b);

      if (r < 14) {
        for (const c of colKeys) {
          const norm = normalizeText(cols.get(c));
          if (!norm) continue;
          if (!detectedYear && (norm.includes('refiere la consulta') || norm.includes('ano gravable'))) {
            const adj = firstTextAfter(cols, c);
            const m = adj.match(/20\d{2}/) || norm.match(/20\d{2}/);
            if (m) detectedYear = Number(m[0]);
          }
          if (!detectedId && norm.startsWith('identificacion')) {
            const adj = firstTextAfter(cols, c);
            if (adj && onlyDigits(adj).length >= 5) detectedId = adj;
          }
          if (!detectedName && (norm.includes('nombres') || norm.includes('razon social'))) {
            const adj = firstTextAfter(cols, c);
            if (adj && adj.length >= 3 && !normalizeText(adj).includes('nit')) detectedName = adj;
          }
        }
      }

      let matchedLabel = '';
      let matchedCol = 4;
      const colENorm = normalizeText(cols.get(4));
      if (colENorm) {
        matchedLabel = colENorm;
        matchedCol = 4;
      } else {
        for (const c of colKeys) {
          const norm = normalizeText(cols.get(c));
          if (norm.includes('tope ') || norm.includes('saldo a favor') || norm.includes('facturacion electronica')) {
            matchedLabel = norm;
            matchedCol = c;
            break;
          }
        }
      }

      const usoNorm = normalizeText(cols.get(6));
      const val = rowNumeric(cols, matchedCol);

      if (val !== null) {
        if (matchedLabel.includes('tope 1') && ingresos === null) { ingresos = val; continue; }
        if (matchedLabel.includes('tope 2') && patrimonio === null) { patrimonio = val; continue; }
        if (matchedLabel.includes('tope 3') && consumosTC === null) { consumosTC = val; continue; }
        if (matchedLabel.includes('tope 4') && consignaciones === null) { consignaciones = val; continue; }
        if (matchedLabel.includes('tope 5') && compras === null) { compras = val; continue; }

        if (matchedLabel.includes('total saldo a favor') || matchedLabel.includes('saldo a favor') || usoNorm.includes('r131') || usoNorm.includes('r133')) {
          saldoAFavorExogena += val;
        } else if (usoNorm.includes('r132') || matchedLabel.includes('retencion')) {
          retenciones += val;
        } else if (matchedLabel.includes('facturacion electronica susceptible de beneficio')) {
          facturacionElectronica = Math.max(facturacionElectronica, val);
        }
      }

      const nitDigits = onlyDigits(cols.get(0));
      const entName = String(cols.get(1) ?? '').trim();
      if (nitDigits.length >= 5 && entName.length >= 2 && !normalizeText(entName).includes('nombre / razon social')) {
        const key = normalizeText(entName);
        const prev = entityMap.get(key) || { name: entName, count: 0, total: 0 };
        prev.count += 1;
        prev.total += Math.abs(parseNumericValue(cols.get(5)) ?? 0);
        entityMap.set(key, prev);
      }
    }

    if (!detectedYear) {
      const m = fileName.match(/20(2[0-9])/);
      if (m) detectedYear = Number(m[0]);
    }

    if (!detectedYear) {
      throw new Error(`No fue posible detectar el Año Gravable en "${sheetName}". Puedes digitar los 5 topes manualmente.`);
    }
    if (detectedYear !== selectedYear) {
      throw new Error(`El archivo corresponde a AG ${detectedYear}, pero seleccionaste AG ${selectedYear}. Cambia el año o sube el archivo correcto.`);
    }

    const missing: string[] = [];
    if (!detectedName) missing.push('Nombre o Razón Social');
    if (ingresos === null) missing.push('Tope 1 - Ingresos');
    if (patrimonio === null) missing.push('Tope 2 - Patrimonio');
    if (consumosTC === null) missing.push('Tope 3 - Consumo TC');
    if (consignaciones === null) missing.push('Tope 4 - Movimiento');
    if (compras === null) missing.push('Tope 5 - Compras');

    if (missing.length > 0) {
      throw new Error(
        `Faltaron conceptos en "${sheetName}" (${rowMap.size} filas leídas): ${missing.join(', ')}. Puedes digitar los valores manualmente.`
      );
    }

    const isThirdParty = checkIfDifferentTaxpayer(detectedName, detectedId, userName, userDocumentId);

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
      saldoAFavorExogena,
      facturacionElectronica,
      entitiesCount: entityMap.size,
      topEntities: Array.from(entityMap.values()).sort((a, b) => b.total - a.total).slice(0, 6),
      fileName,
      source: 'excel',
      isThirdParty,
    };
  };
  const handleFileProcess = async (file: File) => {
    setErrorMsg(null);
    setTicketNotice(null);
    setUploadFailed(false);
    setShowManualForm(false);
    setThirdPartyAuthorized(false);

    if (!/\.(xlsx|xls|csv)$/i.test(file.name)) {
      setUploadFailed(true);
      setErrorMsg('Formato no válido. Sube el Excel oficial (.xlsx / .xls) o digita tus topes manualmente.');
      return;
    }

    setStep('scanning');
    setScanProgress(22);
    setScanLabel('Escaneando conceptos oficiales DIAN en todas las filas...');

    try {
      const buffer = await file.arrayBuffer();
      setScanProgress(64);
      setScanLabel(`Validando titular, AG ${selectedYear}, 5 topes y saldo a favor DIAN...`);

      window.setTimeout(() => {
        try {
          const parsed = parseDianExcel(buffer, file.name);
          setScanProgress(100);
          setResult(parsed);
          setStep('confirm');
        } catch (err) {
          setStep('upload');
          setScanProgress(0);
          setUploadFailed(true);
          setErrorMsg(err instanceof Error ? err.message : 'No fue posible leer el archivo de Exógena.');
        }
      }, 450);
    } catch {
      setStep('upload');
      setScanProgress(0);
      setUploadFailed(true);
      setErrorMsg('No se pudo abrir el archivo en tu dispositivo. Puedes digitar los valores manualmente.');
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const fullName = manualForm.fullName.trim();
    const identification = manualForm.identification.trim();
    if (!fullName || !identification) {
      setErrorMsg('Ingresa el Nombre completo y el Número de Identificación.');
      return;
    }
    const isThirdParty = checkIfDifferentTaxpayer(fullName, identification, userName, userDocumentId);
    setResult({
      taxYear: selectedYear,
      fullName,
      identification,
      ingresos: parseNumericValue(manualForm.ingresos) ?? 0,
      patrimonio: parseNumericValue(manualForm.patrimonio) ?? 0,
      consumosTC: parseNumericValue(manualForm.consumosTC) ?? 0,
      consignaciones: parseNumericValue(manualForm.consignaciones) ?? 0,
      compras: parseNumericValue(manualForm.compras) ?? 0,
      retenciones: parseNumericValue(manualForm.retenciones) ?? 0,
      saldoAFavorExogena: parseNumericValue(manualForm.saldoAFavor) ?? 0,
      facturacionElectronica: 0,
      entitiesCount: 0,
      topEntities: [],
      fileName: 'Carga manual',
      source: 'manual',
      isThirdParty,
    });
    setThirdPartyAuthorized(false);
    setShowManualForm(false);
    setErrorMsg(null);
    setStep('confirm');
  };

  const confirmAndViewResult = () => {
    if (!result) return;
    if (result.isThirdParty && !thirdPartyAuthorized) {
      setErrorMsg('Debes autorizar expresamente continuar con la Exógena de otra persona.');
      return;
    }
    if (isPaidPremium && !hasUsedFreeThisYear && !result.isThirdParty && !freeTestMode) {
      const updated = Array.from(new Set([...premiumUsedYears, premiumYearKey]));
      setPremiumUsedYears(updated);
      try {
        localStorage.setItem(PREMIUM_FREE_USED_KEY, JSON.stringify(updated)); void markPremiumFreeYearUsedCloud(premiumYearKey);
      } catch {
        // ignore
      }
    }
    setErrorMsg(null);
    setStep('result');
  };

  const evaluation = useMemo(() => {
    if (!result) return null;
    const rows = [
      { label: 'Ingresos brutos', topeName: 'Tope 1', value: result.ingresos, limit: limit1400, uvtCount: '1.400 UVT' },
      { label: 'Patrimonio bruto', topeName: 'Tope 2', value: result.patrimonio, limit: limitPatrimonio, uvtCount: '4.500 UVT' },
      { label: 'Consumos con tarjeta', topeName: 'Tope 3', value: result.consumosTC, limit: limit1400, uvtCount: '1.400 UVT' },
      { label: 'Consignaciones / movimientos', topeName: 'Tope 4', value: result.consignaciones, limit: limit1400, uvtCount: '1.400 UVT' },
      { label: 'Compras y consumos totales', topeName: 'Tope 5', value: result.compras, limit: limit1400, uvtCount: '1.400 UVT' },
    ].map((item) => ({
      ...item,
      pct: item.limit > 0 ? Math.min(100, (item.value / item.limit) * 100) : 0,
      exceeded: item.value >= item.limit,
    }));
    const mustDeclare = rows.some((r) => r.exceeded);
    const exceededCount = rows.filter((r) => r.exceeded).length;
    const hasPotentialSaldoFavor = result.saldoAFavorExogena > 0 || (result.retenciones > 0 && !mustDeclare);
    return { rows, mustDeclare, exceededCount, hasPotentialSaldoFavor };
  }, [result, limit1400, limitPatrimonio]);

  const handleRequestOtherYearTicket = () => {
    const ticket: AdminTicket = {
      id: `TC-YR-${Date.now()}`,
      type: 'otro_ano',
      createdAt: new Date().toISOString(),
      userName: userName || 'Cliente',
      identification: userDocumentId || 'Por confirmar',
      taxYear: 2024,
      status: 'pendiente',
      summary: 'Solicitud de consulta de Información Exógena de años anteriores a AG 2025 o no publicados por la DIAN.',
    };
    saveAdminTicket(ticket);
    setTicketNotice(`Ticket ${ticket.id} enviado al Contador. Desde el módulo Administrador daremos solución.`);
  };

  const handleRequestElaboration = () => {
    if (!result) return;
    const ticket: AdminTicket = {
      id: `TC-${Date.now()}`,
      type: 'elaboracion',
      createdAt: new Date().toISOString(),
      userName: result.fullName,
      identification: result.identification,
      taxYear: result.taxYear,
      status: 'pendiente',
      summary: `Solicitud de elaboración de declaración AG ${result.taxYear} (${result.isThirdParty ? 'Tercero autorizado' : 'Titular'}).`,
    };
    saveAdminTicket(ticket);
    setTicketNotice(`Solicitud enviada (Ticket ${ticket.id}). Nuestro equipo te contactará pronto.`);
  };

  const handleSendProblem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!problemText.trim()) return;
    const ticket: AdminTicket = {
      id: `TC-ERR-${Date.now()}`,
      type: 'problema',
      createdAt: new Date().toISOString(),
      userName: result?.fullName || userName || 'Cliente',
      identification: result?.identification || userDocumentId || 'No informada',
      taxYear: selectedYear,
      status: 'pendiente',
      summary: problemText.trim(),
    };
    saveAdminTicket(ticket);
    setProblemText('');
    setShowProblemModal(false);
    setTicketNotice(`Reporte enviado al Administrador (Ticket ${ticket.id}).`);
  };


  const handlePayNow = async () => {
    if (!result) return;
    setPaymentBusy(true);
    setErrorMsg(null);
    try {
      const res = await startDictamenPayment({
        taxYear: result.taxYear,
        identification: result.identification,
        userName: result.fullName,
      });
      if (res.ok) {
        if (res.channel === 'google_play') setPaymentPaid(true);
        setTicketNotice(res.message);
      } else {
        setErrorMsg(res.message);
      }
    } finally {
      setPaymentBusy(false);
    }
  };

  const handleDownloadExecutivePdf = () => {
    if (!result || !evaluation) return;
    if (requiresPayment) {
      setErrorMsg(`Esta consulta requiere pago de ${formatCOP(priceCOP)} COP (solo 1ra consulta por año en Premium pago es gratis).`);
      return;
    }
    if (isPdfAlreadyUsed) {
      setErrorMsg('La descarga única de este informe PDF ya fue utilizada.');
      return;
    }

    const emissionDate = new Date().toLocaleDateString('es-CO', { year: 'numeric', month: 'long', day: 'numeric' });
    const rowsHtml = evaluation.rows
      .map(
        (r) => `<tr><td><strong>${r.topeName}</strong> · ${r.label}</td><td style="text-align:right;">${formatCOP(r.value)}</td><td style="text-align:right;">${formatCOP(r.limit)} (${r.uvtCount})</td><td style="text-align:center;font-weight:700;color:${r.exceeded ? '#991B1B' : '#065F46'};">${r.exceeded ? 'SUPERA TOPE' : 'DENTRO DEL LÍMITE'}</td></tr>`
      )
      .join('');

    const html = `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8" /><title>Dictamen Fiscal IA AG ${result.taxYear}</title><style>
      body { font-family: Georgia, serif; color: #0F172A; margin: 40px 48px; line-height: 1.62; font-size: 11pt; }
      .header { display:flex; justify-content:space-between; align-items:flex-end; border-bottom:3px solid #2E1065; padding-bottom:14px; margin-bottom:24px; }
      .brand { font-family:Arial,sans-serif; font-size:19pt; font-weight:800; color:#2E1065; }
      .badge { font-family:Arial,sans-serif; padding:8px 14px; border-radius:6px; font-weight:800; font-size:9.5pt; color:#fff; background:${evaluation.mustDeclare ? '#991B1B' : '#065F46'}; }
      p { text-align:justify; } table { width:100%; border-collapse:collapse; margin:14px 0; font-family:Arial,sans-serif; font-size:9pt; }
      th { background:#2E1065; color:#fff; padding:8px; text-align:left; } td { padding:8px; border-bottom:1px solid #CBD5E1; }
      .callout { background:#F5F3FF; border-left:4px solid #6D28D9; padding:12px 16px; font-family:Arial,sans-serif; font-size:9.5pt; }
      .footer { margin-top:30px; border-top:1px solid #CBD5E1; padding-top:10px; font-family:Arial,sans-serif; font-size:8pt; color:#64748B; text-align:justify; }
    </style></head><body>
      <div class="header"><div><div class="brand">TRIBUTCALEND · Dictamen Fiscal IA</div><div>Informe Ejecutivo de Diagnóstico Tributario</div></div><div class="badge">${evaluation.mustDeclare ? 'OBLIGADO A DECLARAR' : 'NO SUPERA TOPES'}</div></div>
      <p><strong>Contribuyente:</strong> ${result.fullName} · <strong>Identificación:</strong> ${result.identification} · <strong>AG ${result.taxYear}</strong> · <strong>Emisión:</strong> ${emissionDate} · <strong>Fuente:</strong> ${result.source === 'manual' ? 'Carga manual' : 'Exógena DIAN'}.</p>
      <table><thead><tr><th>Tope Evaluado</th><th style="text-align:right;">Reportado</th><th style="text-align:right;">Límite Legal</th><th style="text-align:center;">Estado</th></tr></thead><tbody>${rowsHtml}</tbody></table>
      <div class="callout"><strong>Retenciones (R132):</strong> ${formatCOP(result.retenciones)}<br/><strong>Saldo a favor DIAN detectado:</strong> ${formatCOP(result.saldoAFavorExogena)}<br/><strong>Facturación Electrónica (1%):</strong> ${formatCOP(result.facturacionElectronica)}</div>
      <div class="footer">Informe preliminar basado en la Información Exógena suministrada. No sustituye la revisión integral de un Contador Público ante la DIAN [VERIFICAR CON DIAN / TEXTO OFICIAL].</div>
    </body></html>`;

    const win = window.open('', '_blank', 'width=920,height=780');
    if (!win) {
      setErrorMsg('Permite ventanas emergentes para descargar el PDF.');
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    window.setTimeout(() => win.print(), 350);

    const updated = Array.from(new Set([...pdfUsedKeys, pdfLockKey]));
    setPdfUsedKeys(updated);
    try {
      localStorage.setItem(PDF_LOCK_KEY, JSON.stringify(updated)); void markPdfDownloadUsedCloud(pdfLockKey);
    } catch {
      // ignore
    }
    setTicketNotice('Dictamen PDF emitido (descarga única registrada).');
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Hero con Aurora animada */}
      <section className="tc-aurora-bg relative overflow-hidden rounded-3xl p-6 sm:p-8 text-white shadow-2xl">
        <div className="absolute -right-12 -top-12 h-52 w-52 rounded-full bg-[#D4AF37]/25 blur-3xl" />
        <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl space-y-2.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/60 bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#FDE68A]">
              <Sparkles className="h-3.5 w-3.5" />
              Dictamen Fiscal IA · Diagnóstico Inteligente DIAN
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Diagnóstico de Declaración de Renta
            </h1>
            <p className="text-sm sm:text-base text-purple-100 leading-relaxed">
              Lee automáticamente los <strong>5 topes legales</strong>,{' '}
              <strong>Saldo a favor DIAN</strong> y <strong>retenciones R132</strong> sin
              importar en qué fila vengan. Disponible desde <strong>AG 2025</strong>.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
                {isEligibleFreeThisQuery ? (
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
                ) : (
                  <CreditCard className="h-3.5 w-3.5 text-amber-300" />
                )}
                {priceBadge}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D4AF37]/25 border border-[#D4AF37]/50 px-3 py-1 text-xs font-bold text-[#FEF3C7]">
                <BadgePercent className="h-3.5 w-3.5" />
                Premium: 20% OFF en elaboración de renta
              </span>
            </div>
          </div>

          {isAdmin && (
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={toggleFreeMode}
                className={`rounded-2xl border px-3.5 py-2 text-xs font-bold ${
                  freeTestMode ? 'border-emerald-300 bg-emerald-500/20 text-emerald-100' : 'border-amber-300 bg-amber-500/20 text-amber-100'
                }`}
              >
                Admin · Modo Prueba: {freeTestMode ? 'GRATIS' : 'COBRO REAL'}
              </button>
              <button
                type="button"
                onClick={resetTestLocks}
                className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-white/25 bg-white/10 px-3 py-1.5 text-[11px] font-bold text-white"
              >
                <RotateCcw className="h-3 w-3" />
                Resetear bloqueos Admin
              </button>
            </div>
          )}
        </div>
      </section>

      {ticketNotice && (
        <div className="tc-fade-up flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{ticketNotice}</span>
        </div>
      )}
      {errorMsg && (
        <div className="tc-fade-up flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Paso 1: Subir Exógena */}
      {step === 'upload' && (
        <section className="tc-card-float rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-[#0F172A]">
                Selecciona el Año Gravable (desde AG 2025)
              </h2>
              <p className="text-xs text-slate-500">
                Para otros años aún no publicados o anteriores a 2025, crea un ticket con el contador.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {([2025, 2026] as TaxYear[]).map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => {
                    setSelectedYear(yr);
                    setErrorMsg(null);
                  }}
                  className={`rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                    selectedYear === yr ? 'bg-[#2E1065] text-white shadow-md' : 'border border-slate-200 bg-slate-50 text-slate-700'
                  }`}
                >
                  AG {yr}
                </button>
              ))}
              <button
                type="button"
                onClick={handleRequestOtherYearTicket}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100"
              >
                <CalendarClock className="h-3.5 w-3.5" />
                Otros años (Ticket)
              </button>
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
              if (f) void handleFileProcess(f);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`cursor-pointer rounded-3xl border-2 border-dashed p-8 text-center transition ${
              dragActive ? 'border-[#6D28D9] bg-purple-50' : 'border-purple-200 bg-gradient-to-b from-purple-50/40 to-white hover:border-[#6D28D9]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFileProcess(f);
                e.target.value = '';
              }}
            />
            <div className="tc-pulse-gold mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2E1065] to-[#7C3AED] text-white shadow-lg">
              <Upload className="h-7 w-7" />
            </div>
            <p className="text-base font-extrabold text-[#0F172A]">
              Sube tu Exógena DIAN AG {selectedYear}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Lectura automática por conceptos oficiales (.xlsx / .xls)
            </p>
          </div>

          {/* Botón de carga manual: SOLO visible si falló la lectura del archivo */}
          {uploadFailed && !showManualForm && (
            <div className="tc-fade-up flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
              <p className="text-xs font-semibold text-amber-900">
                ¿Problemas cargando el Excel? Puedes digitar manualmente los 5 topes de tu Exógena.
              </p>
              <button
                type="button"
                onClick={() => setShowManualForm(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2E1065] px-4 py-2 text-xs font-extrabold text-white"
              >
                <Keyboard className="h-3.5 w-3.5" />
                Digitar topes manualmente
              </button>
            </div>
          )}

          {showManualForm && (
            <form onSubmit={handleManualSubmit} className="tc-fade-up rounded-2xl border border-purple-200 bg-purple-50/40 p-5 space-y-4">
              <h3 className="text-sm font-extrabold text-[#2E1065]">
                Ingreso manual de topes Exógena AG {selectedYear}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <input required placeholder="Nombre completo *" value={manualForm.fullName} onChange={(e) => setManualForm({ ...manualForm, fullName: e.target.value })} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5" />
                <input required placeholder="Número de cédula / NIT *" value={manualForm.identification} onChange={(e) => setManualForm({ ...manualForm, identification: e.target.value })} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5" />
                <input placeholder="Tope 1 - Ingresos" value={manualForm.ingresos} onChange={(e) => setManualForm({ ...manualForm, ingresos: e.target.value })} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5" />
                <input placeholder="Tope 2 - Patrimonio" value={manualForm.patrimonio} onChange={(e) => setManualForm({ ...manualForm, patrimonio: e.target.value })} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5" />
                <input placeholder="Tope 3 - Consumo TC" value={manualForm.consumosTC} onChange={(e) => setManualForm({ ...manualForm, consumosTC: e.target.value })} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5" />
                <input placeholder="Tope 4 - Movimiento / Consignaciones" value={manualForm.consignaciones} onChange={(e) => setManualForm({ ...manualForm, consignaciones: e.target.value })} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5" />
                <input placeholder="Tope 5 - Compras" value={manualForm.compras} onChange={(e) => setManualForm({ ...manualForm, compras: e.target.value })} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5" />
                <input placeholder="Retenciones R132 (opcional)" value={manualForm.retenciones} onChange={(e) => setManualForm({ ...manualForm, retenciones: e.target.value })} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5" />
                <input placeholder="Saldo a favor DIAN (opcional)" value={manualForm.saldoAFavor} onChange={(e) => setManualForm({ ...manualForm, saldoAFavor: e.target.value })} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 sm:col-span-2" />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowManualForm(false)} className="rounded-xl px-4 py-2 text-xs font-bold text-slate-600">
                  Cancelar
                </button>
                <button type="submit" className="tc-glow-cta rounded-xl bg-[#2E1065] px-5 py-2 text-xs font-extrabold text-white">
                  Continuar con estos valores
                </button>
              </div>
            </form>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-slate-50 p-3.5 text-xs">
            <button type="button" onClick={() => setShowGuide((v) => !v)} className="inline-flex items-center gap-1.5 font-bold text-[#5B21B6] hover:underline">
              <FileText className="h-4 w-4" />
              {showGuide ? 'Ocultar guía DIAN' : '¿Cómo descargar mi Exógena de la DIAN?'}
            </button>
            <button type="button" onClick={() => setShowProblemModal(true)} className="inline-flex items-center gap-1.5 font-semibold text-slate-600">
              <Bug className="h-3.5 w-3.5" />
              Reportar un problema
            </button>
          </div>

          {showGuide && (
            <div className="rounded-2xl border border-purple-100 bg-purple-50/50 p-4 text-xs text-slate-700">
              <ol className="list-decimal pl-5 space-y-1.5">
                <li>
                  Ingresa a{' '}
                  <a href="https://muisca.dian.gov.co/" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-bold text-[#5B21B6] underline">
                    muisca.dian.gov.co <ExternalLink className="h-3 w-3" />
                  </a>
                </li>
                <li>Abre <strong>Consultar Información Exógena (reportada por terceros)</strong>.</li>
                <li>Elige <strong>AG {selectedYear}</strong> y descarga el Excel oficial sin modificar.</li>
              </ol>
            </div>
          )}
        </section>
      )}

      {/* Paso 2: Escaneo */}
      {step === 'scanning' && (
        <section className="rounded-3xl border border-purple-200 bg-white p-8 text-center shadow-sm space-y-4">
          <Clock className="mx-auto h-10 w-10 animate-pulse text-[#5B21B6]" />
          <h3 className="text-lg font-extrabold text-[#0F172A]">Analizando tu Exógena AG {selectedYear}</h3>
          <p className="text-sm text-slate-600">{scanLabel}</p>
          <div className="mx-auto h-3 max-w-md overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-gradient-to-r from-[#2E1065] via-[#6D28D9] to-[#D4AF37] transition-all duration-500" style={{ width: `${scanProgress}%` }} />
          </div>
        </section>
      )}

      {/* Paso 3: Confirmación de lectura + Seguridad de tercero */}
      {step === 'confirm' && result && (
        <section className="tc-fade-up rounded-3xl border border-purple-200 bg-white p-6 shadow-md space-y-4">
          <div className="flex items-center gap-2.5 text-emerald-700">
            <CheckCircle2 className="h-6 w-6" />
            <h2 className="text-lg font-extrabold text-[#0F172A]">
              Lectura confirmada — Verifica los datos antes de continuar
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-2xl bg-slate-50 p-3.5"><span className="text-slate-500">Titular detectado</span><p className="font-extrabold text-[#0F172A] mt-0.5">{result.fullName}</p></div>
            <div className="rounded-2xl bg-slate-50 p-3.5"><span className="text-slate-500">Identificación</span><p className="font-extrabold text-[#0F172A] mt-0.5">{result.identification}</p></div>
            <div className="rounded-2xl bg-slate-50 p-3.5"><span className="text-slate-500">Año / Fuente</span><p className="font-extrabold text-[#0F172A] mt-0.5">AG {result.taxYear} · {result.source === 'manual' ? 'Manual' : `${result.entitiesCount} entidades`}</p></div>
          </div>

          {result.isThirdParty && (
            <div className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 space-y-2.5">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                <div className="text-xs text-amber-950 space-y-1">
                  <p className="font-extrabold">Alerta de Seguridad: Exógena de otra persona detectada</p>
                  <p>Los datos del archivo no coinciden con tu perfil. Para continuar debes autorizarlo y tener en cuenta que <strong>esta consulta tiene costo de {formatCOP(priceCOP)} COP</strong>.</p>
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs font-bold text-amber-950 cursor-pointer">
                <input type="checkbox" checked={thirdPartyAuthorized} onChange={(e) => setThirdPartyAuthorized(e.target.checked)} className="h-4 w-4 accent-[#2E1065]" />
                Autorizo expresamente analizar esta Exógena de otra persona y acepto la tarifa de {formatCOP(priceCOP)} COP.
              </label>
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-3 pt-2">
            <button type="button" onClick={() => { setStep('upload'); setResult(null); }} className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700">
              Cancelar y volver
            </button>
            <button type="button" onClick={confirmAndViewResult} className="tc-glow-cta inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#2E1065] to-[#6D28D9] px-5 py-2.5 text-xs font-extrabold text-white shadow-md">
              Aceptar y ver mi Dictamen Fiscal
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {/* Paso 4: Resultado completo */}
      {step === 'result' && result && evaluation && (
        <section className="tc-fade-up space-y-5">
          <div className={`rounded-3xl border p-6 shadow-md ${evaluation.mustDeclare ? 'border-rose-200 bg-gradient-to-br from-rose-50 to-white' : 'border-emerald-200 bg-gradient-to-br from-emerald-50 to-white'}`}>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5">
                <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ${evaluation.mustDeclare ? 'bg-rose-600 text-white' : 'bg-emerald-600 text-white'}`}>
                  {evaluation.mustDeclare ? <AlertTriangle className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                  {evaluation.mustDeclare ? 'OBLIGADO A DECLARAR RENTA' : 'NO SUPERA TOPES EN EXÓGENA'}
                </span>
                <h2 className="text-xl font-extrabold text-[#0F172A]">{result.fullName}</h2>
                <p className="text-xs text-slate-600">ID: <strong>{result.identification}</strong> · AG <strong>{result.taxYear}</strong> · UVT: <strong>{formatCOP(yearCfg.uvt)}</strong></p>
              </div>
              <button type="button" onClick={() => { setStep('upload'); setResult(null); setErrorMsg(null); setUploadFailed(false); }} className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700">
                Nueva consulta
              </button>
            </div>
          </div>

          {evaluation.hasPotentialSaldoFavor && (
            <div className="flex items-start gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-xs text-emerald-900">
              <TrendingUp className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
              <div>
                <p className="font-extrabold">{evaluation.mustDeclare ? 'Saldo a Favor DIAN / Retenciones detectadas' : 'Recomendación: ¡Presenta tu declaración para recuperar tu Saldo a Favor!'}</p>
                <p>Saldo a favor reportado: <strong>{formatCOP(result.saldoAFavorExogena)}</strong> · Retenciones R132: <strong>{formatCOP(result.retenciones)}</strong>.</p>
              </div>
            </div>
          )}

          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <h3 className="text-sm font-extrabold uppercase tracking-wider text-[#2E1065]">Los 5 Topes Legales — AG {result.taxYear}</h3>
            {evaluation.rows.map((r) => (
              <div key={r.topeName} className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-[#0F172A]">{r.topeName} · {r.label}</span>
                  <span className={`font-extrabold ${r.exceeded ? 'text-rose-700' : 'text-emerald-700'}`}>
                    {formatCOP(r.value)} / {formatCOP(r.limit)} ({r.uvtCount})
                  </span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                  <div className={`h-full rounded-full transition-all duration-700 ${r.exceeded ? 'bg-gradient-to-r from-rose-500 to-rose-700' : 'bg-gradient-to-r from-emerald-400 to-emerald-600'}`} style={{ width: `${Math.max(r.value > 0 ? 4 : 0, r.pct)}%` }} />
                </div>
              </div>
            ))}
          </div>

          {result.topEntities.length > 0 && (
            <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#2E1065]">
                <FileSpreadsheet className="h-4 w-4" />
                Principales entidades reportantes
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {result.topEntities.map((ent) => (
                  <div key={ent.name} className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2">
                    <span className="truncate font-semibold">{ent.name} ({ent.count})</span>
                    <span className="shrink-0 font-extrabold text-[#5B21B6]">{formatCOP(ent.total)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <QuickTaxSimulator
            taxYear={result.taxYear}
            uvt={yearCfg.uvt}
            ingresos={result.ingresos}
            retenciones={result.retenciones}
            facturacionElectronica={result.facturacionElectronica}
            isPremium={isPaidPremium}
            onRequestElaboration={handleRequestElaboration}
          />

          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm flex flex-wrap items-center gap-3">
            <button type="button" disabled={isPdfAlreadyUsed || paymentBusy} onClick={() => (requiresPayment ? void handlePayNow() : handleDownloadExecutivePdf())} className={`inline-flex items-center gap-2 rounded-2xl px-5 py-3 text-xs font-extrabold text-white shadow-md ${isPdfAlreadyUsed ? 'bg-slate-400 cursor-not-allowed' : requiresPayment ? 'tc-glow-cta bg-gradient-to-r from-[#047857] to-[#10B981]' : 'tc-glow-cta bg-gradient-to-r from-[#2E1065] to-[#6D28D9]'}`}>
              {isPdfAlreadyUsed || requiresPayment ? <Lock className="h-4 w-4" /> : <Download className="h-4 w-4" />}
              {requiresPayment ? paymentBusy ? 'Procesando pago...' : (isAndroidNativeApp() ? `Pagar ${formatCOP(priceCOP)} con Google Play` : `Pagar ${formatCOP(priceCOP)} con Wompi`) : isPdfAlreadyUsed ? 'PDF ya descargado' : 'Descargar Dictamen PDF (1 descarga)'}
            </button>
            <button type="button" onClick={handleRequestElaboration} className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-[#B45309] to-[#D4AF37] px-5 py-3 text-xs font-extrabold text-white shadow-md">
              <Send className="h-4 w-4" />
              Elaborar mi declaración con TributCalend
            </button>
            <button type="button" onClick={() => setShowProblemModal(true)} className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-bold text-slate-700">
              <Bug className="h-4 w-4" />
              Reportar problema
            </button>
          </div>
        </section>
      )}

      {showProblemModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold">Reportar un problema</h3>
              <button type="button" onClick={() => setShowProblemModal(false)}><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleSendProblem} className="space-y-3">
              <textarea rows={4} required value={problemText} onChange={(e) => setProblemText(e.target.value)} placeholder="Describe brevemente lo ocurrido..." className="w-full rounded-2xl border border-slate-200 p-3 text-sm" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowProblemModal(false)} className="rounded-xl px-4 py-2 text-xs font-bold text-slate-600">Cancelar</button>
                <button type="submit" className="rounded-xl bg-[#2E1065] px-4 py-2 text-xs font-extrabold text-white">Enviar Ticket</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default MustDeclarePage;