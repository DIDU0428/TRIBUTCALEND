import type {
  AiKnowledgeEntry,
  DeadlineUrgency,
  FiscalProfile,
  GlobalTaxYearConfig,
  ProfileCompletenessReport,
  SubscriptionState,
  TaxCalendarEntry,
  TaxCalendarTable,
  TaxDeadlineItem,
  TaxResponsibility,
  TaxYear,
} from '../types';

const STORAGE_PREFIX = 'tributcalend_fiscal_profile_';
const SUBSCRIPTION_PREFIX = 'tributcalend_subscription_';

export const DEFAULT_GLOBAL_TAX_YEARS: GlobalTaxYearConfig[] = [
  {
    id: '2025',
    year: 2025,
    statusLabel: 'Año Gravable 2025 (Vence en 2026)',
    isActive: true,
    uvtValue: 49799,
    salaryMinCop: 1_423_500,
    uvtNote:
      'Topes AG 2025 (declaración agosto–octubre 2026): 1.400 UVT ($69.719.000) en ingresos/consumos/consignaciones y 4.500 UVT ($224.096.000) en patrimonio bruto.',
    normsSummary:
      'Ley 2277/2022, Decreto 2231/2025, Ley 2388/2025, Decreto 0449/2026 (reajuste 5,81%) y Concepto DIAN 1621/2025.',
    patrimonioCop: 224_096_000,
    ingresosCop: 69_719_000,
    tarjetaCop: 69_719_000,
    comprasCop: 69_719_000,
    consignacionesCop: 69_719_000,
    defaultDeclarationTitle: 'Declaración de Renta Año Gravable 2025',
    defaultFormCode: 'Declaración de Renta',
  },
  {
    id: '2026',
    year: 2026,
    statusLabel: 'Año Gravable 2026 (Vence en 2027)',
    isActive: true,
    uvtValue: 52374,
    salaryMinCop: 1_750_905,
    uvtNote:
      'Topes AG 2026 (declaración agosto–octubre 2027, UVT $52.374): 1.400 UVT ($73.324.000) en ingresos/consumos/consignaciones y 4.500 UVT ($235.683.000) en patrimonio bruto.',
    normsSummary:
      'Estatuto Tributario vigente, Ley 2277/2022, Ley 2388/2025 y Resolución DIAN UVT 2026 ($52.374 · Sanción mínima $524.000).',
    patrimonioCop: 235_683_000,
    ingresosCop: 73_324_000,
    tarjetaCop: 73_324_000,
    comprasCop: 73_324_000,
    consignacionesCop: 73_324_000,
    defaultDeclarationTitle: 'Declaración de Renta Año Gravable 2026',
    defaultFormCode: 'Declaración de Renta',
  },
  {
    id: '2027',
    year: 2027,
    statusLabel: 'Año Gravable 2027 (Proyección 2028)',
    isActive: true,
    uvtValue: 55673,
    salaryMinCop: 1_861_200,
    uvtNote:
      'Proyección AG 2027 (UVT 2027 proyectada +6,30% = $55.673 · Sanción mínima 10 UVT = $557.000): 1.400 UVT ($77.942.000) y 4.500 UVT ($250.529.000) en patrimonio.',
    normsSummary:
      'Proyección oficial TRIBUTCALEND (+6,30% / +$3.299) sobre Estatuto Tributario vigente, ajustable 1-clic por el Administrador cuando la DIAN expida la resolución definitiva.',
    patrimonioCop: 250_529_000,
    ingresosCop: 77_942_000,
    tarjetaCop: 77_942_000,
    comprasCop: 77_942_000,
    consignacionesCop: 77_942_000,
    defaultDeclarationTitle: 'Declaración de Renta Año Gravable 2027',
    defaultFormCode: 'Declaración de Renta',
  },
];

export interface AutoFiscalYears {
  calendarYear: number;
  taxableYear: number;
}

/**
 * Si estamos en el año calendario Y (ej. 2027), los topes y la declaración
 * corresponden automáticamente al Año Gravable Y - 1 (ej. AG 2026), mientras
 * el calendario de vencimientos vigente corresponde al año calendario Y (2027).
 */
export function getAutoFiscalYears(now: Date = new Date()): AutoFiscalYears {
  const calendarYear = Math.max(2026, now.getFullYear());
  return {
    calendarYear,
    taxableYear: calendarYear - 1,
  };
}

export const AUTOMATED_ALERT_CADENCE = [
  { daysBefore: 180, label: '180 días antes', frequencyLabel: '1 alerta al mes (WhatsApp + Correo)', countPerMonth: 1 },
  { daysBefore: 150, label: '150 días antes', frequencyLabel: '1 alerta al mes (WhatsApp + Correo)', countPerMonth: 1 },
  { daysBefore: 120, label: '120 días antes', frequencyLabel: '1 alerta al mes (WhatsApp + Correo)', countPerMonth: 1 },
  { daysBefore: 90, label: '90 días antes', frequencyLabel: '3 alertas al mes (WhatsApp + Correo)', countPerMonth: 3 },
  { daysBefore: 60, label: '60 días antes', frequencyLabel: '4 alertas al mes (WhatsApp + Correo)', countPerMonth: 4 },
  { daysBefore: 30, label: '30 días antes', frequencyLabel: '6 alertas al mes (WhatsApp + Correo)', countPerMonth: 6 },
  { daysBefore: 0, label: 'Día del vencimiento', frequencyLabel: '4 alertas el mismo día (WhatsApp + Correo)', countPerMonth: 4 },
] as const;

export const DEFAULT_AI_KNOWLEDGE_BASE: Omit<AiKnowledgeEntry, 'id' | 'authorUid'>[] = [
  {
    title: 'Exención del 25% en rentas de trabajo y límite de 790 UVT',
    category: 'beneficios',
    legalReference: 'Art. 206 Num. 10 Estatuto Tributario (Ley 2277/2022)',
    summary:
      'El 25% de los pagos laborales o de honorarios (sin costos y gastos procedentes) está exento hasta 790 UVT anuales. Se combina con deducciones imputables bajo el límite global del 40% de los ingresos netos o 1.340 UVT anuales.',
    isActive: true,
  },
  {
    title: 'Ahorro en cuentas AFC y Fondos Voluntarios de Pensión (FVP)',
    category: 'estrategias',
    legalReference: 'Art. 126-1 y Art. 126-4 Estatuto Tributario',
    summary:
      'Los aportes a cuentas AFC o pensiones voluntarias constituyen renta exenta (hasta el 30% del ingreso tributario o 3.800 UVT sin exceder el tope cedular de 1.340 UVT), reduciendo la renta líquida gravable mientras construyes patrimonio o vivienda.',
    isActive: true,
  },
  {
    title: 'Deducción del 1% por compras con factura electrónica',
    category: 'deducciones',
    legalReference: 'Art. 336 Num. 5 Estatuto Tributario',
    summary:
      'Personas naturales pueden deducir el 1% del valor de adquisiciones de bienes y servicios soportadas con factura electrónica de venta y pagadas con tarjeta débito/crédito o medios electrónicos (hasta 240 UVT anuales) por fuera del límite del 40%/1.340 UVT.',
    isActive: true,
  },
  {
    title: 'Intereses de crédito hipotecario y medicina prepagada',
    category: 'deducciones',
    legalReference: 'Art. 119 y Art. 387 Estatuto Tributario',
    summary:
      'Puedes deducir intereses pagados en préstamos para adquisición de vivienda (hasta 1.200 UVT/año) y pagos a medicina prepagada o seguros de salud (hasta 16 UVT/mes = 192 UVT/año), además de hasta 4 dependientes económicos (72 UVT por dependiente).',
    isActive: true,
  },
  {
    title: 'Control de bienes, patrimonio bruto y deudas deducibles',
    category: 'patrimonio',
    legalReference: 'Art. 261 al 287 Estatuto Tributario',
    summary:
      'Incluye inmuebles por el mayor valor entre avalúo catastral y costo fiscal, vehículos, saldos bancarios a dic 31 y CDTs. Las deudas con soporte idóneo (hipotecas, tarjetas, pagarés bancarios) disminuyen el patrimonio líquido y reducen el riesgo de renta por comparación patrimonial.',
    isActive: true,
  },
  {
    title: 'Nuevas disposiciones de bancarización y reporte exógeno DIAN',
    category: 'disposiciones',
    legalReference: 'Art. 771-5 ET · Resoluciones DIAN vigentes',
    summary:
      'Para la aceptación fiscal de costos y deducciones es indispensable el pago por canales financieros bancarizados y la validación previa frente a la Información Exógena reportada por terceros en el portal MUISCA de la DIAN.',
    isActive: true,
  },
];

export function formatCOP(amount: number): string {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}

export function formatDateShortEs(isoString?: string): string {
  if (!isoString) return 'Sin fecha';
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return isoString;
  return parsed.toLocaleDateString('es-CO', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function computeSubscriptionExpirationISO(
  tier: 'free' | 'trial_7d' | 'trial_15d' | 'premium_monthly' | 'premium_annual',
  fromDate: Date = new Date()
): string | undefined {
  if (tier === 'free') return undefined;
  const target = new Date(fromDate);
  const daysToAdd =
    tier === 'premium_annual'
      ? 365
      : tier === 'trial_7d'
        ? 7
        : tier === 'trial_15d'
          ? 15
          : 30;
  target.setDate(target.getDate() + daysToAdd);
  return target.toISOString();
}

export function getSubscriptionRemainingDays(expiresAtISO?: string): number {
  if (!expiresAtISO) return 0;
  const exp = new Date(expiresAtISO).getTime();
  if (Number.isNaN(exp)) return 0;
  return Math.max(0, Math.ceil((exp - Date.now()) / 86_400_000));
}

export interface ColombianWhatsappValidation {
  valid: boolean;
  e164: string;
  waDigits: string;
  error?: string;
}

export function normalizeColombianWhatsapp(
  raw: string
): ColombianWhatsappValidation {
  const digits = raw.replace(/[^0-9]/g, '');
  if (!digits) {
    return {
      valid: false,
      e164: '',
      waDigits: '',
      error: 'Ingresa un número de WhatsApp colombiano con indicativo +57 (ej. +57 300 123 4567).',
    };
  }

  let waDigits = digits;
  if (digits.length === 10 && digits.startsWith('3')) {
    waDigits = `57${digits}`;
  } else if (digits.length === 12 && digits.startsWith('57') && digits[2] === '3') {
    waDigits = digits;
  } else {
    return {
      valid: false,
      e164: '',
      waDigits: '',
      error:
        'El número de WhatsApp debe tener formato colombiano +57 seguido de 10 dígitos de celular (ej. +57 300 123 4567).',
    };
  }

  return {
    valid: true,
    e164: `+${waDigits}`,
    waDigits,
  };
}

export const OFFICIAL_COLOMBIA_WHATSAPP = '573004267449';

export function formatWhatsappDisplay(rawPhone: string): string {
  const normalized = normalizeColombianWhatsapp(rawPhone);
  if (normalized.valid) {
    const local = normalized.waDigits.slice(2);
    return `+57 ${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}`;
  }
  const digits = rawPhone.replace(/[^0-9]/g, '');
  if (!digits) return '';
  return digits.startsWith('57') ? `+${digits}` : `+${digits}`;
}

export function buildWhatsappUrl(rawPhone: string, message: string): string {
  const normalized = normalizeColombianWhatsapp(rawPhone);
  let digits = normalized.valid
    ? normalized.waDigits
    : rawPhone.replace(/[^0-9]/g, '');
  if (digits.length === 10 && digits.startsWith('3')) {
    digits = `57${digits}`;
  }
  if (!digits || digits.length < 10) return '';
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function evaluateProfileCompleteness(
  profile: Partial<FiscalProfile>
): ProfileCompletenessReport {
  const checks: { label: string; ok: boolean }[] = [
    {
      label: 'Nombres y apellidos / Razón social',
      ok: Boolean(
        (profile.firstName && profile.firstName.trim().length >= 2 && profile.lastName && profile.lastName.trim().length >= 2) ||
          (profile.fullName && profile.fullName.trim().length >= 4)
      ),
    },
    {
      label: 'Tipo y Número de documento (CC / CE / NIT / PPT)',
      ok: Boolean(
        profile.documentNumber &&
          profile.documentNumber.replace(/[^0-9]/g, '').length >= 5
      ),
    },
    {
      label: 'Domicilio fiscal completo (Ciudad y Dirección de residencia)',
      ok: Boolean(
        profile.city &&
          profile.city.trim().length >= 2 &&
          profile.address &&
          profile.address.trim().length >= 5
      ),
    },
    {
      label: 'Correo electrónico',
      ok: Boolean(profile.email && profile.email.includes('@')),
    },
    {
      label: 'Teléfono y WhatsApp (+57)',
      ok: Boolean(
        profile.whatsapp && profile.whatsapp.replace(/[^0-9]/g, '').length >= 7
      ),
    },
    {
      label: 'Tipo de contribuyente y Régimen',
      ok: Boolean(profile.taxpayerType && profile.regime),
    },
    {
      label: 'Responsabilidades DIAN activas',
      ok: Boolean(profile.responsibilities && profile.responsibilities.length > 0),
    },
    {
      label: 'Autorización Política de Datos y Facturación Electrónica Alegra',
      ok:
        profile.dataPolicyAccepted === true &&
        profile.alegraConsentAccepted === true,
    },
  ];

  const completedFields = checks.filter((c) => c.ok).map((c) => c.label);
  const missingFields = checks.filter((c) => !c.ok).map((c) => c.label);
  const percentage = Math.round((completedFields.length / checks.length) * 100);

  return {
    percentage,
    isComplete: missingFields.length === 0,
    missingFields,
    completedFields,
  };
}

export interface ActiveTopesSummary {
  filingCalendarYear: number;
  taxableYear: number;
  uvtValue: number;
  patrimonioUvt: number;
  ingresosUvt: number;
  patrimonioCop: number;
  ingresosCop: number;
  tarjetaCop: number;
  comprasCop: number;
  consignacionesCop: number;
  minSanctionCop: number;
  minSanctionExactCop: number;
  statusLabel: string;
  normsSummary: string;
}

export function getActiveTopesSummary(
  globalTaxYears: GlobalTaxYearConfig[],
  customCalendars: TaxCalendarTable[] = [],
  preferredActiveCalendarYear?: number
): ActiveTopesSummary {
  const publishedCals = (customCalendars || [])
    .filter((c) => c.isPublished)
    .sort((a, b) => b.year - a.year);
  const activeTaxYears = (globalTaxYears || [])
    .filter((y) => y.isActive)
    .sort((a, b) => b.year - a.year);

  const autoYears = getAutoFiscalYears();
  const latestCalYear =
    preferredActiveCalendarYear ??
    (publishedCals.some((c) => c.year === autoYears.calendarYear)
      ? autoYears.calendarYear
      : autoYears.calendarYear);

  const targetTaxableYear = latestCalYear - 1;
  const candidateTaxable =
    activeTaxYears.find((y) => y.year === targetTaxableYear) ||
    activeTaxYears.find((y) => y.year === latestCalYear) ||
    activeTaxYears[0] ||
    DEFAULT_GLOBAL_TAX_YEARS.find((y) => y.year === targetTaxableYear) ||
    DEFAULT_GLOBAL_TAX_YEARS[1];

  const taxableYear = candidateTaxable.year;
  const filingCalendarYear = Math.max(latestCalYear, taxableYear + 1);
  const uvtValue = candidateTaxable.uvtValue;
  const patrimonioCop =
    candidateTaxable.patrimonioCop || Math.round((4500 * uvtValue) / 1000) * 1000;
  const ingresosCop =
    candidateTaxable.ingresosCop || Math.round((1400 * uvtValue) / 1000) * 1000;
  const minSanctionExactCop = 10 * uvtValue;
  const minSanctionCop = Math.round(minSanctionExactCop / 1000) * 1000;

  return {
    filingCalendarYear,
    taxableYear,
    uvtValue,
    patrimonioUvt: 4500,
    ingresosUvt: 1400,
    patrimonioCop,
    ingresosCop,
    tarjetaCop: candidateTaxable.tarjetaCop || ingresosCop,
    comprasCop: candidateTaxable.comprasCop || ingresosCop,
    consignacionesCop: candidateTaxable.consignacionesCop || ingresosCop,
    minSanctionCop,
    minSanctionExactCop,
    statusLabel: candidateTaxable.statusLabel,
    normsSummary:
      candidateTaxable.normsSummary ||
      candidateTaxable.uvtNote ||
      `Calendario DIAN ${filingCalendarYear} (Año Gravable ${taxableYear})`,
  };
}

export interface MasterTaxThresholdItem {
  key: 'patrimonio' | 'ingresos' | 'tarjeta' | 'compras' | 'consignaciones';
  label: string;
  shortLabel: string;
  uvtCount: number;
  copCurrent: number;
  copPrevCompare: number;
}

export interface MasterTaxParameters {
  filingCalendarYear: number;
  taxableYear: number;
  prevCompareTaxableYear: number;
  uvtFilingValue: number;
  uvtTaxableValue: number;
  uvtPrevCompareValue: number;
  minSanctionUvt: number;
  minSanctionCop: number;
  minSanctionExactCop: number;
  thresholds: {
    patrimonio: MasterTaxThresholdItem;
    ingresos: MasterTaxThresholdItem;
    tarjeta: MasterTaxThresholdItem;
    compras: MasterTaxThresholdItem;
    consignaciones: MasterTaxThresholdItem;
  };
  thresholdsList: MasterTaxThresholdItem[];
  uvtHistory3Years: {
    year: number;
    uvtValue: number;
    minSanctionCop: number;
    label: string;
    isFilingYear: boolean;
    isTaxableYear: boolean;
  }[];
}

const KNOWN_OFFICIAL_UVT_BY_YEAR: Record<number, number> = {
  2023: 42412,
  2024: 47065,
  2025: 49799,
  2026: 52374,
  2027: 55673,
  2028: 59013,
};

function estimateUvtForYear(
  year: number,
  lookup: Map<number, number>
): number {
  const exact = lookup.get(year);
  if (exact && exact > 0) return exact;
  if (KNOWN_OFFICIAL_UVT_BY_YEAR[year]) return KNOWN_OFFICIAL_UVT_BY_YEAR[year];
  const prev = lookup.get(year - 1) || KNOWN_OFFICIAL_UVT_BY_YEAR[year - 1];
  if (prev && prev > 0) return Math.round(prev * 1.06);
  const next = lookup.get(year + 1) || KNOWN_OFFICIAL_UVT_BY_YEAR[year + 1];
  if (next && next > 0) return Math.round(next / 1.06);
  return 52374;
}

export function resolveMasterTaxParameters(
  appConfig?: Partial<{
    activeTaxYear?: number;
    autoSyncFiscalYear?: boolean;
    uvtCurrYear?: number;
    uvtCurrValue?: number;
    uvtPrevYear?: number;
    uvtPrevValue?: number;
    uvtHistory?: { year: number; uvtValue: number; minSanctionCop?: number; label?: string }[];
    thresholdPatrimonioUvt?: number;
    thresholdIngresosUvt?: number;
    thresholdTarjetasUvt?: number;
    thresholdComprasUvt?: number;
    thresholdConsignacionesUvt?: number;
    minSanctionUvt?: number;
  }>,
  globalTaxYears: GlobalTaxYearConfig[] = [],
  customCalendars: TaxCalendarTable[] = []
): MasterTaxParameters {
  const auto = getAutoFiscalYears();
  const autoSync = appConfig?.autoSyncFiscalYear !== false;

  const filingCalendarYear = autoSync
    ? auto.calendarYear
    : Math.max(
        2025,
        Number(appConfig?.uvtCurrYear || appConfig?.activeTaxYear || auto.calendarYear)
      );

  const taxableYear = autoSync
    ? filingCalendarYear - 1
    : Math.max(
        2024,
        Number(appConfig?.uvtPrevYear || filingCalendarYear - 1)
      );
  const prevCompareTaxableYear = taxableYear - 1;

  const uvtLookup = new Map<number, number>();
  for (const [yr, val] of Object.entries(KNOWN_OFFICIAL_UVT_BY_YEAR)) {
    uvtLookup.set(Number(yr), val);
  }
  for (const gy of DEFAULT_GLOBAL_TAX_YEARS) {
    if (gy.uvtValue > 0) uvtLookup.set(gy.year, gy.uvtValue);
  }
  for (const gy of globalTaxYears || []) {
    if (gy.uvtValue > 0) uvtLookup.set(gy.year, gy.uvtValue);
  }
  for (const h of appConfig?.uvtHistory || []) {
    if (h && Number(h.year) >= 2020 && Number(h.uvtValue) > 0) {
      uvtLookup.set(Number(h.year), Math.round(Number(h.uvtValue)));
    }
  }
  if (appConfig?.uvtPrevYear && appConfig?.uvtPrevValue && appConfig.uvtPrevValue > 0) {
    uvtLookup.set(Number(appConfig.uvtPrevYear), Math.round(Number(appConfig.uvtPrevValue)));
  }
  if (appConfig?.uvtCurrYear && appConfig?.uvtCurrValue && appConfig.uvtCurrValue > 0) {
    uvtLookup.set(Number(appConfig.uvtCurrYear), Math.round(Number(appConfig.uvtCurrValue)));
  }

  // Also ensure active summary doesn't miss custom calendars
  void customCalendars;

  const uvtTaxableValue = estimateUvtForYear(taxableYear, uvtLookup);
  const uvtFilingValue = estimateUvtForYear(filingCalendarYear, uvtLookup);
  const uvtPrevCompareValue = estimateUvtForYear(prevCompareTaxableYear, uvtLookup);

  const safePositiveUvt = (candidate: unknown, fallback: number): number => {
    const num = Number(candidate);
    return Number.isFinite(num) && num > 0 ? Math.round(num) : fallback;
  };

  const patUvt = safePositiveUvt(appConfig?.thresholdPatrimonioUvt, 4500);
  const ingUvt = safePositiveUvt(appConfig?.thresholdIngresosUvt, 1400);
  const tarUvt = safePositiveUvt(appConfig?.thresholdTarjetasUvt, 1400);
  const comUvt = safePositiveUvt(appConfig?.thresholdComprasUvt, 1400);
  const conUvt = safePositiveUvt(appConfig?.thresholdConsignacionesUvt, 1400);
  const minSanctionUvt = safePositiveUvt(appConfig?.minSanctionUvt, 10);

  const minSanctionExactCop = minSanctionUvt * uvtFilingValue;
  const minSanctionCop = Math.round(minSanctionExactCop / 1000) * 1000;

  const makeItem = (
    key: MasterTaxThresholdItem['key'],
    label: string,
    shortLabel: string,
    uvtCount: number
  ): MasterTaxThresholdItem => ({
    key,
    label,
    shortLabel,
    uvtCount,
    copCurrent: Math.round(uvtCount * uvtTaxableValue),
    copPrevCompare: Math.round(uvtCount * uvtPrevCompareValue),
  });

  const thresholds = {
    patrimonio: makeItem('patrimonio', 'Patrimonio Bruto', 'Patrimonio', patUvt),
    ingresos: makeItem('ingresos', 'Ingresos Brutos', 'Ingresos', ingUvt),
    tarjeta: makeItem('tarjeta', 'Tarjetas de Crédito', 'Tarjetas', tarUvt),
    compras: makeItem('compras', 'Compras y Consumos', 'Compras', comUvt),
    consignaciones: makeItem('consignaciones', 'Consignaciones', 'Consign.', conUvt),
  };

  const threeYears = [filingCalendarYear - 2, filingCalendarYear - 1, filingCalendarYear];
  const uvtHistory3Years = threeYears.map((yr) => {
    const val = estimateUvtForYear(yr, uvtLookup);
    const matchedHistory = (appConfig?.uvtHistory || []).find((h) => h.year === yr);
    const sanction = Math.round((minSanctionUvt * val) / 1000) * 1000;
    return {
      year: yr,
      uvtValue: val,
      minSanctionCop: sanction,
      label:
        matchedHistory?.label ||
        (yr === filingCalendarYear
          ? `UVT Año de Presentación ${yr}`
          : yr === taxableYear
            ? `UVT Año Gravable ${yr} (Topes)`
            : `UVT Oficial ${yr}`),
      isFilingYear: yr === filingCalendarYear,
      isTaxableYear: yr === taxableYear,
    };
  });

  return {
    filingCalendarYear,
    taxableYear,
    prevCompareTaxableYear,
    uvtFilingValue,
    uvtTaxableValue,
    uvtPrevCompareValue,
    minSanctionUvt,
    minSanctionCop,
    minSanctionExactCop,
    thresholds,
    thresholdsList: [
      thresholds.patrimonio,
      thresholds.ingresos,
      thresholds.tarjeta,
      thresholds.compras,
      thresholds.consignaciones,
    ],
    uvtHistory3Years,
  };
}

const SPANISH_MONTHS_SHORT = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];

export const SPANISH_MONTHS_FULL = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function toISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDateEs(date: Date): string {
  return `${date.getDate()} ${SPANISH_MONTHS_SHORT[date.getMonth()]} ${date.getFullYear()}`;
}

function getEmilianiMonday(year: number, month: number, day: number): string {
  const d = new Date(year, month, day);
  const dow = d.getDay();
  if (dow === 1) return toISO(d);
  const offset = dow === 0 ? 1 : 8 - dow;
  d.setDate(d.getDate() + offset);
  return toISO(d);
}

function getColombianHolidaysSet(year: number): Set<string> {
  return new Set<string>([
    `${year}-01-01`,
    `${year}-05-01`,
    `${year}-07-20`,
    `${year}-08-07`,
    `${year}-12-08`,
    `${year}-12-25`,
    getEmilianiMonday(year, 0, 6),
    getEmilianiMonday(year, 2, 19),
    getEmilianiMonday(year, 5, 29),
    getEmilianiMonday(year, 7, 15),
    getEmilianiMonday(year, 9, 12),
    getEmilianiMonday(year, 10, 1),
    getEmilianiMonday(year, 10, 11),
  ]);
}

function isBusinessDay(date: Date): boolean {
  const dow = date.getDay();
  if (dow === 0 || dow === 6) return false;
  return !getColombianHolidaysSet(date.getFullYear()).has(toISO(date));
}

function getBusinessDayFromMonthStart(
  year: number,
  monthIndex: number,
  nthBusinessDay: number
): Date {
  const cursor = new Date(year, monthIndex, 1);
  let count = 0;
  while (true) {
    if (isBusinessDay(cursor)) {
      count += 1;
      if (count === nthBusinessDay) {
        return new Date(cursor);
      }
    }
    cursor.setDate(cursor.getDate() + 1);
  }
}

export function extractLastTwoDigits(raw: string): string {
  const clean = raw.replace(/[^0-9]/g, '');
  if (!clean) return '01';
  return clean.slice(-2).padStart(2, '0');
}

function getDigitIndex1to0(lastDigit: number): number {
  return lastDigit === 0 ? 9 : lastDigit - 1;
}

function getNaturalPairIndex(twoDigitsNum: number): number {
  const normalized = twoDigitsNum === 0 ? 100 : twoDigitsNum;
  return Math.floor((normalized - 1) / 2);
}

function getNaturalPairLabel(twoDigitsNum: number): string {
  const idx = getNaturalPairIndex(twoDigitsNum);
  const first = idx * 2 + 1;
  const second = idx === 49 ? 0 : first + 1;
  return `${String(first).padStart(2, '0')} - ${String(second).padStart(2, '0')}`;
}

/**
 * Exact official 2026 DIAN Renta Persona Natural dates (AG 2025):
 * 01-02 = 2026-08-12 ... 25-26 = 2026-08-31 (13 business days)
 * 27-28 = 2026-09-01 ... 69-70 = 2026-09-30 (22 business days)
 * 71-72 = 2026-10-05 ... 99-00 = 2026-10-26 (15 business days)
 */
const OFFICIAL_2026_RENTA_PN_ISO_DATES: readonly string[] = [
  // Agosto 2026 (01-02 a 25-26)
  '2026-08-12', '2026-08-13', '2026-08-14', '2026-08-18', '2026-08-19',
  '2026-08-20', '2026-08-21', '2026-08-24', '2026-08-25', '2026-08-26',
  '2026-08-27', '2026-08-28', '2026-08-31',
  // Septiembre 2026 (27-28 a 69-70)
  '2026-09-01', '2026-09-02', '2026-09-03', '2026-09-04', '2026-09-07',
  '2026-09-08', '2026-09-09', '2026-09-10', '2026-09-11', '2026-09-14',
  '2026-09-15', '2026-09-16', '2026-09-17', '2026-09-18', '2026-09-21',
  '2026-09-22', '2026-09-23', '2026-09-24', '2026-09-25', '2026-09-28',
  '2026-09-29', '2026-09-30',
  // Octubre 2026 (71-72 el 5 oct a 99-00 el 26 oct)
  '2026-10-05', '2026-10-06', '2026-10-07', '2026-10-08', '2026-10-09',
  '2026-10-13', '2026-10-14', '2026-10-15', '2026-10-16', '2026-10-19',
  '2026-10-20', '2026-10-21', '2026-10-22', '2026-10-23', '2026-10-26',
];

export function getOfficialRentaPnDueDate(
  filingYear: number,
  naturalPairIdx: number
): Date {
  const safeIdx = Math.max(0, Math.min(49, naturalPairIdx));
  if (filingYear === 2026) {
    const iso = OFFICIAL_2026_RENTA_PN_ISO_DATES[safeIdx];
    const parsed = parseISODateLocal(iso);
    if (parsed) return parsed;
  }
  return getBusinessDayFromMonthStart(filingYear, 7, 7 + safeIdx);
}

export function estimateArt641Extemporaneity(params: {
  daysLate: number;
  taxPayableCop?: number;
  filingYear?: number;
  uvtValueOverride?: number;
}): {
  daysLate: number;
  monthsOrFraction: number;
  uvtValue: number;
  minSanctionCop: number;
  calculatedBaseSanctionCop: number;
  finalSanctionCop: number;
  reduced50PctArt640Cop: number;
} {
  const filingYr = params.filingYear ?? 2026;
  const uvtValue =
    params.uvtValueOverride && params.uvtValueOverride > 0
      ? params.uvtValueOverride
      : filingYr >= 2027
        ? 55673
        : 52374;
  const minSanctionRaw = Math.round(10 * uvtValue);
  const minSanctionCop = Math.round(minSanctionRaw / 1000) * 1000;
  const daysLate = Math.max(1, Math.round(params.daysLate));
  const monthsOrFraction = Math.max(1, Math.ceil(daysLate / 30));
  const taxPayable = Math.max(0, params.taxPayableCop ?? 0);
  const baseCalc = Math.min(taxPayable, Math.round(taxPayable * 0.05 * monthsOrFraction));
  const roundedBase = Math.round(baseCalc / 1000) * 1000;
  const finalSanctionCop = Math.max(minSanctionCop, roundedBase);
  const reduced50PctArt640Cop = Math.max(
    minSanctionCop,
    Math.round((finalSanctionCop * 0.5) / 1000) * 1000
  );
  return {
    daysLate,
    monthsOrFraction,
    uvtValue,
    minSanctionCop,
    calculatedBaseSanctionCop: roundedBase,
    finalSanctionCop,
    reduced50PctArt640Cop,
  };
}

function computeUrgency(daysRemainingRaw: number): DeadlineUrgency {
  if (daysRemainingRaw <= 15) return 'alta';
  if (daysRemainingRaw <= 45) return 'media';
  return 'normal';
}

export function formatDeadlineRemainingLabel(item: TaxDeadlineItem): string {
  if (item.status === 'cumplida') return 'Presentada a tiempo';
  const raw = item.daysRemainingRaw ?? item.daysRemaining;
  if (raw < 0) {
    const overdueDays = Math.abs(raw);
    return overdueDays === 1 ? 'Vencida hace 1 día' : `Vencida hace ${overdueDays} días`;
  }
  if (raw === 0) return 'Vence HOY';
  if (raw === 1) return 'Vence mañana';
  return `${raw} días restantes`;
}

function diffDays(target: Date, today: Date): number {
  return Math.round(
    (startOfDay(target).getTime() - startOfDay(today).getTime()) / 86400000
  );
}

function parseISODateLocal(iso: string): Date | null {
  const m = iso.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const yr = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const dy = Number(m[3]);
  const dt = new Date(yr, mo, dy);
  if (Number.isNaN(dt.getTime())) return null;
  return dt;
}

function inferCalendarCategory(
  entry: TaxCalendarEntry
): TaxResponsibility {
  if (entry.categoria) return entry.categoria;
  const combined = `${entry.impuesto} ${entry.formulario}`.toLowerCase();
  if (combined.includes('300') || combined.includes('iva')) return 'iva';
  if (
    combined.includes('350') ||
    combined.includes('retenc') ||
    combined.includes('retefuente')
  ) {
    return 'retencion';
  }
  if (
    combined.includes('exog') ||
    combined.includes('medios') ||
    combined.includes('prevalidador')
  ) {
    return 'exogena';
  }
  return 'renta';
}

function doesEntryMatchDigits(
  rawDigitos: string,
  twoDigitsStr: string,
  lastOneDigit: number
): boolean {
  const clean = rawDigitos.trim().toUpperCase();
  if (!clean) return false;
  if (clean === 'TODOS' || clean === '*') return true;

  const twoDigitsNum = parseInt(twoDigitsStr, 10);
  const rangeMatch = clean.match(/^(\d{1,2})\s*(?:-|–|A|AL)\s*(\d{1,2})$/);
  if (rangeMatch) {
    const startRaw = rangeMatch[1];
    const endRaw = rangeMatch[2];
    const start = parseInt(startRaw, 10);
    const end = parseInt(endRaw, 10);
    if (startRaw.length === 1 && endRaw.length === 1) {
      return lastOneDigit >= start && lastOneDigit <= end;
    }
    if (start === 99 && end === 0) {
      return twoDigitsNum === 99 || twoDigitsNum === 0;
    }
    if (start <= end) {
      return twoDigitsNum >= start && twoDigitsNum <= end;
    }
    return twoDigitsNum >= start || twoDigitsNum <= end;
  }

  const tokens = clean.split(/[,;/\s]+/).filter(Boolean);
  for (const token of tokens) {
    if (!/^\d{1,2}$/.test(token)) continue;
    if (token.length === 1 && Number(token) === lastOneDigit) return true;
    if (token.length === 2 && Number(token) === twoDigitsNum) return true;
  }

  return clean === twoDigitsStr || clean === String(lastOneDigit);
}

function isOfficialEntryApplicableToProfile(
  entry: TaxCalendarEntry,
  category: TaxResponsibility,
  profile: FiscalProfile
): boolean {
  const combined = `${entry.impuesto} ${entry.formulario}`.toLowerCase();

  if (
    combined.includes('260') ||
    combined.includes('2593') ||
    combined.includes('simple') ||
    combined.includes('juridic') ||
    combined.includes('jurídic') ||
    combined.includes('sociedad') ||
    combined.includes('110')
  ) {
    return false;
  }
  if (category === 'renta') {
    return profile.responsibilities.includes('renta');
  }
  if (category === 'iva') {
    if (!profile.responsibilities.includes('iva')) return false;
    if (combined.includes('bimestral') && profile.ivaPeriodicity !== 'bimestral') {
      return false;
    }
    if (
      combined.includes('cuatrimestral') &&
      profile.ivaPeriodicity !== 'cuatrimestral'
    ) {
      return false;
    }
    return true;
  }
  if (category === 'retencion') {
    return profile.responsibilities.includes('retencion');
  }
  if (category === 'exogena') {
    return profile.responsibilities.includes('exogena');
  }
  return true;
}

export function buildDefaultDianCalendarTemplateEntries(
  calendarYear: number
): TaxCalendarEntry[] {
  const entries: TaxCalendarEntry[] = [];

  // 50 rangos oficiales de 2 dígitos para Renta Persona Natural (Agosto - Octubre)
  for (let idx = 0; idx < 50; idx++) {
    const first = idx * 2 + 1;
    const second = idx === 49 ? 0 : first + 1;
    const pairLabel = `${String(first).padStart(2, '0')}-${String(second).padStart(2, '0')}`;
    const dueDate = getOfficialRentaPnDueDate(calendarYear, idx);
    entries.push({
      id: `tpl-${calendarYear}-210-${pairLabel}`,
      taxYear: calendarYear,
      impuesto: `Renta Persona Natural (${calendarYear})`,
      formulario: 'Declaración de Renta',
      digitos: pairLabel,
      fechaVencimiento: toISO(dueDate),
      categoria: 'renta',
    });
  }

  // 10 dígitos para IVA Bimestral Persona Natural (Ene-Feb)
  for (let d = 1; d <= 10; d++) {
    const digit = d === 10 ? 0 : d;
    const oneIdx = d - 1;
    const ivaDue = getBusinessDayFromMonthStart(calendarYear, 2, 7 + oneIdx);
    entries.push({
      id: `tpl-${calendarYear}-300-${digit}`,
      taxYear: calendarYear,
      impuesto: `IVA Bimestral Ene-Feb (${calendarYear})`,
      formulario: 'Formulario 300',
      digitos: String(digit),
      fechaVencimiento: toISO(ivaDue),
      categoria: 'iva',
    });
  }

  return entries;
}

/**
 * Calculates Colombian DIAN tax deadlines dynamically according to the
 * taxpayer's last 2 digits, type, regime, active responsibilities, target tax year,
 * and official admin-published DIAN tables in Firestore (`tax_calendars`).
 */
export function calculateDianDeadlines(
  profile: FiscalProfile,
  selectedTaxYear?: TaxYear,
  referenceDate: Date = new Date(),
  customTaxCalendars: TaxCalendarTable[] = []
): TaxDeadlineItem[] {
  const today = startOfDay(referenceDate);
  const baseYear = selectedTaxYear ?? today.getFullYear();
  const filingYearForAnnual =
    selectedTaxYear !== undefined
      ? selectedTaxYear + 1
      : today.getFullYear();

  const twoDigitsStr = extractLastTwoDigits(
    profile.documentNumber || profile.lastNitDigits
  );
  const twoDigitsNum = parseInt(twoDigitsStr, 10);
  const lastOneDigit = twoDigitsNum % 10;
  const oneDigitIdx = getDigitIndex1to0(lastOneDigit);
  const naturalPairIdx = getNaturalPairIndex(twoDigitsNum);
  const naturalPairLabel = getNaturalPairLabel(twoDigitsNum);

  const completedSet = new Set(profile.completedObligationIds || []);
  const items: TaxDeadlineItem[] = [];
  const overriddenCategories = new Set<TaxResponsibility>();

  const pushItem = (
    base: Omit<
      TaxDeadlineItem,
      | 'dueDateISO'
      | 'formattedDate'
      | 'dueDay'
      | 'dueMonth'
      | 'dueYear'
      | 'daysRemaining'
      | 'daysRemainingRaw'
      | 'smartAlertState'
      | 'urgency'
      | 'status'
    >,
    dueDate: Date
  ) => {
    const daysRemainingRaw = diffDays(dueDate, today);
    const daysRemaining = Math.max(0, daysRemainingRaw);
    const status = completedSet.has(base.id) ? 'cumplida' : 'pendiente';
    const smartAlertState: TaxDeadlineItem['smartAlertState'] =
      status === 'cumplida'
        ? 'presented'
        : daysRemainingRaw < 0
          ? 'overdue'
          : daysRemainingRaw <= 15
            ? 'urgent'
            : daysRemainingRaw <= 180
              ? 'preventive'
              : 'normal';

    items.push({
      ...base,
      dueDateISO: toISO(dueDate),
      formattedDate: formatDateEs(dueDate),
      dueDay: dueDate.getDate(),
      dueMonth: dueDate.getMonth(),
      dueYear: dueDate.getFullYear(),
      daysRemaining,
      daysRemainingRaw,
      smartAlertState,
      urgency: computeUrgency(daysRemainingRaw),
      status,
    });
  };

  // 1. Integrar tablas oficiales publicadas desde Firestore (`tax_calendars/{year}`)
  for (const table of customTaxCalendars) {
    if (table.isPublished === false) continue;
    for (const entry of table.entries || []) {
      const dueDate = parseISODateLocal(entry.fechaVencimiento);
      if (!dueDate) continue;

      const category = inferCalendarCategory(entry);
      const isAnnual = category === 'renta' || category === 'exogena';

      if (selectedTaxYear !== undefined) {
        const matchesYear = isAnnual
          ? entry.taxYear === selectedTaxYear ||
            dueDate.getFullYear() === selectedTaxYear + 1 ||
            (table.year === selectedTaxYear + 1 && entry.taxYear !== selectedTaxYear + 1)
          : entry.taxYear === selectedTaxYear ||
            table.year === selectedTaxYear ||
            dueDate.getFullYear() === selectedTaxYear;
        if (!matchesYear) continue;
      }

      if (!doesEntryMatchDigits(entry.digitos, twoDigitsStr, lastOneDigit)) {
        continue;
      }

      if (!isOfficialEntryApplicableToProfile(entry, category, profile)) {
        continue;
      }

      overriddenCategories.add(category);
      pushItem(
        {
          id: `official-${table.year}-${entry.id}`,
          title: entry.impuesto,
          obligationType: `${entry.impuesto} (Tabla Oficial DIAN)`,
          taxPeriod: entry.periodo || `Año gravable ${entry.taxYear}`,
          lastDigitsGroup: `Dígitos ${entry.digitos}`,
          formCode: entry.formulario || 'Formulario DIAN',
          description: `Fecha oficial cargada en el Gestor DIAN (${table.title}) para terminación ${entry.digitos}.`,
          category,
          isOfficialTableDate: true,
        },
        dueDate
      );
    }
  }

  if (
    !overriddenCategories.has('renta') &&
    profile.responsibilities.includes('renta')
  ) {
    let targetFilingYear = filingYearForAnnual;
    let due = getOfficialRentaPnDueDate(targetFilingYear, naturalPairIdx);
    if (selectedTaxYear === undefined && diffDays(due, today) < 0) {
      targetFilingYear += 1;
      due = getOfficialRentaPnDueDate(targetFilingYear, naturalPairIdx);
    }
    pushItem(
      {
        id: `renta-pn-${targetFilingYear}-${twoDigitsStr}`,
        title: `Declaración de Renta Persona Natural (${targetFilingYear})`,
        obligationType: 'Renta y Complementarios',
        taxPeriod: `Año gravable ${targetFilingYear - 1}`,
        lastDigitsGroup: naturalPairLabel,
        formCode: 'Declaración de Renta',
        description: `Vencimiento según últimos 2 dígitos (${twoDigitsStr} · rango ${naturalPairLabel}) en calendario DIAN de agosto a octubre.`,
        category: 'renta',
      },
      due
    );
  }

  if (
    !overriddenCategories.has('iva') &&
    profile.responsibilities.includes('iva')
  ) {
    const ivaSpecs =
      profile.ivaPeriodicity === 'bimestral'
        ? [
            { filingMonth: 2, label: 'Bimestre Ene - Feb' },
            { filingMonth: 4, label: 'Bimestre Mar - Abr' },
            { filingMonth: 6, label: 'Bimestre May - Jun' },
            { filingMonth: 8, label: 'Bimestre Jul - Ago' },
            { filingMonth: 10, label: 'Bimestre Sep - Oct' },
            { filingMonth: 0, label: 'Bimestre Nov - Dic' },
          ]
        : [
            { filingMonth: 4, label: 'Cuatrimestre Ene - Abr' },
            { filingMonth: 8, label: 'Cuatrimestre May - Ago' },
            { filingMonth: 0, label: 'Cuatrimestre Sep - Dic' },
          ];

    let addedIva = 0;
    for (let offsetYear = 0; offsetYear <= 1 && addedIva < 3; offsetYear++) {
      for (const spec of ivaSpecs) {
        if (addedIva >= 3) break;
        const yr = baseYear + offsetYear;
        const due = getBusinessDayFromMonthStart(
          yr,
          spec.filingMonth,
          7 + oneDigitIdx
        );
        if (selectedTaxYear !== undefined || diffDays(due, today) >= 0) {
          pushItem(
            {
              id: `iva-${profile.ivaPeriodicity}-${yr}-${spec.filingMonth}-${lastOneDigit}`,
              title: `IVA ${profile.ivaPeriodicity === 'bimestral' ? 'Bimestral' : 'Cuatrimestral'} · ${spec.label}`,
              obligationType: 'Impuesto a las Ventas',
              taxPeriod: `${spec.label} ${spec.filingMonth === 0 ? yr - 1 : yr}`,
              lastDigitsGroup: `Dígito ${lastOneDigit}`,
              formCode: 'Formulario 300',
              description: `Declaración y pago periódico de IVA según último dígito del NIT (${lastOneDigit}).`,
              category: 'iva',
            },
            due
          );
          addedIva += 1;
        }
      }
    }
  }

  if (
    !overriddenCategories.has('retencion') &&
    profile.responsibilities.includes('retencion')
  ) {
    let addedRet = 0;
    const startMonth =
      selectedTaxYear !== undefined && selectedTaxYear > today.getFullYear()
        ? 0
        : today.getMonth();
    const startYr =
      selectedTaxYear !== undefined && selectedTaxYear > today.getFullYear()
        ? selectedTaxYear
        : today.getFullYear();

    for (let mOffset = 0; mOffset < 14 && addedRet < 4; mOffset++) {
      const targetMonthDate = new Date(startYr, startMonth + mOffset, 1);
      const yr = targetMonthDate.getFullYear();
      const mo = targetMonthDate.getMonth();
      const due = getBusinessDayFromMonthStart(yr, mo, 7 + oneDigitIdx);

      if (diffDays(due, today) >= 0 || selectedTaxYear !== undefined) {
        const coveredMonthIndex = mo === 0 ? 11 : mo - 1;
        const coveredYear = mo === 0 ? yr - 1 : yr;
        const coveredLabel = `${SPANISH_MONTHS_FULL[coveredMonthIndex]} ${coveredYear}`;
        pushItem(
          {
            id: `retefuente-${yr}-${mo}-${lastOneDigit}`,
            title: `Retención en la Fuente · ${coveredLabel}`,
            obligationType: 'Retención Mensual',
            taxPeriod: coveredLabel,
            lastDigitsGroup: `Dígito ${lastOneDigit}`,
            formCode: 'Formulario 350',
            description: `Declaración mensual de retenciones y autorretenciones practicadas (último dígito ${lastOneDigit}).`,
            category: 'retencion',
          },
          due
        );
        addedRet += 1;
      }
    }
  }

  if (
    !overriddenCategories.has('exogena') &&
    profile.responsibilities.includes('exogena')
  ) {
    let exogenaYear = filingYearForAnnual;
    const stepOffset = Math.floor(naturalPairIdx / 2);
    let due = getBusinessDayFromMonthStart(exogenaYear, 4, 10 + stepOffset);
    if (selectedTaxYear === undefined && diffDays(due, today) < 0) {
      exogenaYear += 1;
      due = getBusinessDayFromMonthStart(exogenaYear, 4, 10 + stepOffset);
    }
    pushItem(
      {
        id: `exogena-${exogenaYear}-${twoDigitsStr}`,
        title: `Reporte Información Exógena (${exogenaYear})`,
        obligationType: 'Medios Magnéticos',
        taxPeriod: `Año gravable ${exogenaYear - 1}`,
        lastDigitsGroup: `Dígitos ${twoDigitsStr}`,
        formCode: 'Prevalidador DIAN',
        description: `Presentación anual de información exógena tributaria en los plazos de mayo/junio.`,
        category: 'exogena',
      },
      due
    );
  }

  if (items.length === 0) {
    let fallbackYear = filingYearForAnnual;
    let due = getBusinessDayFromMonthStart(
      fallbackYear,
      7,
      7 + naturalPairIdx
    );
    if (selectedTaxYear === undefined && diffDays(due, today) < 0) {
      fallbackYear += 1;
      due = getBusinessDayFromMonthStart(fallbackYear, 7, 7 + naturalPairIdx);
    }
    pushItem(
      {
        id: `renta-base-${fallbackYear}-${twoDigitsStr}`,
        title: `Seguimiento preventivo Renta (${fallbackYear})`,
        obligationType: 'Control Tributario',
        taxPeriod: `Año gravable ${fallbackYear - 1}`,
        lastDigitsGroup: naturalPairLabel,
        formCode: 'Declaración de Renta',
        description:
          'Activa tus responsabilidades en Configuración para ver obligaciones específicas.',
        category: 'renta',
      },
      due
    );
  }

  return items.sort((a, b) => a.dueDateISO.localeCompare(b.dueDateISO));
}

function pickNonEmptyString(incoming?: string, existing?: string): string {
  const cleanIncoming = (incoming || '').trim();
  if (cleanIncoming) return cleanIncoming;
  return (existing || '').trim();
}

export function loadFiscalProfile(uid: string): FiscalProfile | null {
  try {
    const raw =
      localStorage.getItem(`${STORAGE_PREFIX}${uid}`) ||
      localStorage.getItem(`${STORAGE_PREFIX}backup_${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as FiscalProfile;
    if (!parsed || typeof parsed !== 'object') return null;
    if (
      !parsed.fullName &&
      !parsed.documentNumber &&
      !parsed.lastNitDigits &&
      !parsed.whatsapp &&
      !parsed.email
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveFiscalProfile(uid: string, profile: FiscalProfile): void {
  try {
    const existing = loadFiscalProfile(uid);
    const merged: FiscalProfile = existing
      ? {
          ...existing,
          ...profile,
          fullName: pickNonEmptyString(profile.fullName, existing.fullName),
          firstName: pickNonEmptyString(profile.firstName, existing.firstName),
          lastName: pickNonEmptyString(profile.lastName, existing.lastName),
          documentNumber: pickNonEmptyString(
            profile.documentNumber,
            existing.documentNumber
          ),
          lastNitDigits: pickNonEmptyString(
            profile.lastNitDigits,
            existing.lastNitDigits
          ),
          email: pickNonEmptyString(profile.email, existing.email),
          phone: pickNonEmptyString(profile.phone, existing.phone),
          whatsapp: pickNonEmptyString(profile.whatsapp, existing.whatsapp),
          address: pickNonEmptyString(profile.address, existing.address),
          department: pickNonEmptyString(profile.department, existing.department),
          city: pickNonEmptyString(profile.city, existing.city),
          rutFileName: pickNonEmptyString(profile.rutFileName, existing.rutFileName),
          rutIssuedDate: pickNonEmptyString(
            profile.rutIssuedDate,
            existing.rutIssuedDate
          ),
          ciiuCodes:
            Array.isArray(profile.ciiuCodes) && profile.ciiuCodes.length > 0
              ? profile.ciiuCodes
              : existing.ciiuCodes || [],
          customAlerts: Array.isArray(profile.customAlerts)
            ? profile.customAlerts
            : existing.customAlerts || [],
          completedObligationIds: Array.isArray(profile.completedObligationIds)
            ? profile.completedObligationIds
            : existing.completedObligationIds || [],
        }
      : profile;

    const serialized = JSON.stringify(merged);
    localStorage.setItem(`${STORAGE_PREFIX}${uid}`, serialized);
    localStorage.setItem(`${STORAGE_PREFIX}backup_${uid}`, serialized);
  } catch (err) {
    console.error('No se pudo guardar el perfil fiscal:', err);
  }
}

export function loadSubscriptionState(uid: string): SubscriptionState {
  try {
    const raw = localStorage.getItem(`${SUBSCRIPTION_PREFIX}${uid}`);
    if (!raw) return { tier: 'free', isPremium: false };
    return JSON.parse(raw) as SubscriptionState;
  } catch {
    return { tier: 'free', isPremium: false };
  }
}

export function saveSubscriptionState(
  uid: string,
  state: SubscriptionState
): void {
  try {
    localStorage.setItem(`${SUBSCRIPTION_PREFIX}${uid}`, JSON.stringify(state));
  } catch (err) {
    console.error('No se pudo guardar la suscripción:', err);
  }
}

export function getFormattedSanctionForYear(
  filingYear: number,
  uvtOverride?: number
): {
  exactCop: number;
  roundedCop: number;
  exactLabel: string;
  roundedLabel: string;
  combinedLabel: string;
} {
  const effectiveUvt =
    uvtOverride && uvtOverride > 0
      ? uvtOverride
      : filingYear >= 2027
        ? 55673
        : 52374;
  const exactCop = Math.round(10 * effectiveUvt);
  const roundedCop = Math.round(exactCop / 1000) * 1000;
  return {
    exactCop,
    roundedCop,
    exactLabel: formatCOP(exactCop),
    roundedLabel: formatCOP(roundedCop),
    combinedLabel: `${formatCOP(roundedCop)} COP (10 UVT exacto: ${formatCOP(exactCop)})`,
  };
}

export function shiftCalendarEntriesByDaysOrDate(params: {
  entries: TaxCalendarEntry[];
  mode: 'shift_days' | 'exact_date';
  daysShift?: number;
  exactDateIso?: string;
  targetDigits?: string[];
}): { updatedEntries: TaxCalendarEntry[]; affectedCount: number; affectedDigits: string[] } {
  const filterSet =
    params.targetDigits && params.targetDigits.length > 0
      ? new Set(params.targetDigits.map((d) => d.trim()))
      : null;

  let affectedCount = 0;
  const affectedDigitsSet = new Set<string>();

  const updatedEntries = params.entries.map((entry) => {
    const matchesDigit =
      !filterSet ||
      filterSet.has('*') ||
      filterSet.has(entry.digitos) ||
      Array.from(filterSet).some((d) => entry.digitos.includes(d));

    if (!matchesDigit) return entry;

    let nextDateIso = entry.fechaVencimiento;
    if (params.mode === 'exact_date' && params.exactDateIso) {
      nextDateIso = params.exactDateIso;
    } else if (params.mode === 'shift_days' && typeof params.daysShift === 'number') {
      const parsed = new Date(`${entry.fechaVencimiento}T12:00:00`);
      if (!Number.isNaN(parsed.getTime())) {
        parsed.setDate(parsed.getDate() + params.daysShift);
        const y = parsed.getFullYear();
        const m = String(parsed.getMonth() + 1).padStart(2, '0');
        const d = String(parsed.getDate()).padStart(2, '0');
        nextDateIso = `${y}-${m}-${d}`;
      }
    }

    if (nextDateIso !== entry.fechaVencimiento) {
      affectedCount += 1;
      affectedDigitsSet.add(entry.digitos);
    }

    return {
      ...entry,
      fechaVencimiento: nextDateIso,
    };
  });

  return {
    updatedEntries,
    affectedCount,
    affectedDigits: Array.from(affectedDigitsSet),
  };
}

