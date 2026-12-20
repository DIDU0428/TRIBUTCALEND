export type VerificationStatus =
  | 'confirmed_by_user'
  | 'extracted_from_doc'
  | 'pending_verification'
  | 'not_informed';

export type DeclarationStatus =
  | 'OBLIGADO'
  | 'NO OBLIGADO'
  | 'PENDIENTE DE VERIFICACIÓN';

export type EconomicActivityId =
  | 'asalariado_publico'
  | 'asalariado_privado'
  | 'trabajador_independiente'
  | 'profesional_independiente'
  | 'contratista_servicios'
  | 'profesor_universitario'
  | 'docente_colegio'
  | 'pensionado'
  | 'comerciante'
  | 'empresario'
  | 'socio_accionista'
  | 'arrendador'
  | 'rentista_capital'
  | 'agricultor_ganadero'
  | 'transportador'
  | 'constructor'
  | 'artesano'
  | 'comisionista'
  | 'creador_contenido'
  | 'inversionista'
  | 'estudiante_ingresos'
  | 'ingresos_exterior'
  | 'otra';

export interface IncomeSourceEntry {
  id: string;
  type:
    | 'salarios'
    | 'primas_prestaciones'
    | 'honorarios'
    | 'comisiones'
    | 'servicios_profesionales'
    | 'servicios_personales'
    | 'actividades_comerciales'
    | 'ventas_productos'
    | 'arrendamientos'
    | 'intereses'
    | 'rendimientos_financieros'
    | 'dividendos'
    | 'pensiones'
    | 'ganancias_ocasionales'
    | 'ingresos_exterior'
    | 'otros';
  annualAmount?: number;
  periodicity?: 'mensual' | 'trimestral' | 'semestral' | 'anual' | 'ocasional';
  payerName?: string;
  hasSupports?: boolean;
  withholdingsAmount?: number;
  verification: VerificationStatus;
}

export interface TaxProfileRecord {
  taxYear: number;
  primaryActivities: EconomicActivityId[];
  secondaryActivities: EconomicActivityId[];
  incomeSources: IncomeSourceEntry[];
  employmentDetails: {
    hasLaborContract?: boolean;
    hasServiceContract?: boolean;
    receivesFees?: boolean;
    multipleEmployers?: boolean;
    selfEmployed?: boolean;
    hiresEmployees?: boolean;
    isUniversityProfessor?: boolean;
    teacherPayType?: 'salario' | 'honorarios' | 'ambos' | 'no_aplica';
  };
  responsibilities: {
    taxRegime: 'ordinario' | 'simple' | 'no_sabe';
    isVatResponsible: boolean | null;
    isWithholdingAgent: boolean | null;
    electronicInvoicingRequired: boolean | null;
    rutUploaded?: boolean;
    verification: VerificationStatus;
  };
  personalAndBenefits: {
    dependentsCount: number | null;
    voluntaryPension?: boolean | null;
    afcAccount?: boolean | null;
    prepaidHealth?: boolean | null;
    mortgageInterest?: boolean | null;
    donations?: boolean | null;
    taxResidence: 'colombia' | 'exterior' | 'por_verificar';
    hasForeignIncomeOrAssets: boolean | null;
  };
  patrimony: {
    grossPatrimony?: number;
    debts?: number;
    creditCardSpending?: number;
    totalPurchases?: number;
    bankDepositsAndInvestments?: number;
    hasOwnHome?: boolean | null;
    hasOtherRealEstate?: boolean | null;
    hasVehicles?: boolean | null;
    hasForeignAssets?: boolean | null;
    verification: VerificationStatus;
  };
  obligationsHistory: {
    filedBefore: boolean | null;
    filesVat: boolean | null;
    filesWithholding: boolean | null;
    filesSimple: boolean | null;
    municipalObligations: boolean | null;
    hasDianNotices: boolean | null;
  };
  consentAccepted: boolean;
  updatedAtISO: string;
}

export interface TaxYearThresholds {
  taxYear: number;
  filingYear: number;
  uvtValue: number;
  patrimonyUvt: number;
  incomeUvt: number;
  creditCardUvt: number;
  purchasesUvt: number;
  depositsUvt: number;
  legalBasis: string;
}

export const TAX_THRESHOLDS_BY_YEAR: Record<number, TaxYearThresholds> = {
  2025: {
    taxYear: 2025,
    filingYear: 2026,
    uvtValue: 49_799,
    patrimonyUvt: 4_500,
    incomeUvt: 1_400,
    creditCardUvt: 1_400,
    purchasesUvt: 1_400,
    depositsUvt: 1_400,
    legalBasis: 'Artículos 592 y 594-3 del Estatuto Tributario; UVT 2025 ($49.799)',
  },
};

export interface FilingEvaluationResult {
  status: DeclarationStatus;
  taxYear: number;
  filingYear: number;
  triggeredReasons: string[];
  missingFields: string[];
  applicableRules: string[];
  legalBasis: string;
}

export function evaluateFilingObligation(profile: TaxProfileRecord): FilingEvaluationResult {
  const th = TAX_THRESHOLDS_BY_YEAR[profile.taxYear];
  if (!th) {
    return {
      status: 'PENDIENTE DE VERIFICACIÓN',
      taxYear: profile.taxYear,
      filingYear: profile.taxYear + 1,
      triggeredReasons: [],
      missingFields: [`No hay umbrales oficiales cargados para AG ${profile.taxYear}`],
      applicableRules: [],
      legalBasis: 'Pendiente parametrizar UVT oficial del año gravable.',
    };
  }

  const patrimonyLimit = th.patrimonyUvt * th.uvtValue;
  const flowLimit = th.incomeUvt * th.uvtValue;
  const totalGrossIncome = profile.incomeSources.reduce(
    (sum, s) => sum + (typeof s.annualAmount === 'number' ? s.annualAmount : 0),
    0
  );
  const hasAnyIncomeValue = profile.incomeSources.some((s) => typeof s.annualAmount === 'number');

  const triggeredReasons: string[] = [];
  const missingFields: string[] = [];

  if (typeof profile.patrimony.grossPatrimony === 'number') {
    if (profile.patrimony.grossPatrimony > patrimonyLimit) {
      triggeredReasons.push(`Patrimonio bruto superior a ${th.patrimonyUvt.toLocaleString('es-CO')} UVT ($${patrimonyLimit.toLocaleString('es-CO')}).`);
    }
  } else {
    missingFields.push('Patrimonio bruto al 31 de diciembre');
  }

  if (hasAnyIncomeValue) {
    if (totalGrossIncome >= flowLimit) {
      triggeredReasons.push(`Ingresos brutos iguales o superiores a ${th.incomeUvt.toLocaleString('es-CO')} UVT ($${flowLimit.toLocaleString('es-CO')}).`);
    }
  } else {
    missingFields.push('Ingresos brutos totales del año');
  }

  if (typeof profile.patrimony.creditCardSpending === 'number') {
    if (profile.patrimony.creditCardSpending > flowLimit) {
      triggeredReasons.push(`Consumos con tarjeta de crédito superiores a ${th.creditCardUvt.toLocaleString('es-CO')} UVT.`);
    }
  } else {
    missingFields.push('Consumos con tarjeta de crédito');
  }

  if (typeof profile.patrimony.totalPurchases === 'number') {
    if (profile.patrimony.totalPurchases > flowLimit) {
      triggeredReasons.push(`Compras y consumos totales superiores a ${th.purchasesUvt.toLocaleString('es-CO')} UVT.`);
    }
  } else {
    missingFields.push('Compras y consumos totales');
  }

  if (typeof profile.patrimony.bankDepositsAndInvestments === 'number') {
    if (profile.patrimony.bankDepositsAndInvestments > flowLimit) {
      triggeredReasons.push(`Consignaciones, depósitos o inversiones superiores a ${th.depositsUvt.toLocaleString('es-CO')} UVT.`);
    }
  } else {
    missingFields.push('Consignaciones, depósitos e inversiones');
  }

  if (profile.responsibilities.isVatResponsible === true) {
    triggeredReasons.push('Responsable del impuesto sobre las ventas (IVA) al cierre del periodo.');
  } else if (profile.responsibilities.isVatResponsible === null) {
    missingFields.push('Responsabilidad de IVA al 31 de diciembre');
  }

  const allActivities = Array.from(new Set([...profile.primaryActivities, ...profile.secondaryActivities]));
  const applicableRules: string[] = [];

  if (allActivities.some((a) => a === 'asalariado_publico' || a === 'asalariado_privado')) {
    applicableRules.push('Salarios: rentas de trabajo (no imputar costos comerciales; evaluar renta exenta 25% y deducciones con sus límites).');
  }
  if (allActivities.some((a) => a === 'trabajador_independiente' || a === 'profesional_independiente' || a === 'contratista_servicios')) {
    applicableRules.push('Independiente/honorarios: evaluar elección excluyente entre costos procedentes o renta exenta num. 10 art. 206 E.T.');
  }
  if (allActivities.some((a) => a === 'profesor_universitario' || a === 'docente_colegio')) {
    applicableRules.push('Docente: separar pagos por contrato laboral vs. honorarios según la naturaleza real del vínculo.');
  }
  if (allActivities.includes('pensionado')) {
    applicableRules.push('Pensionado: separar cédula de pensiones de otras rentas adicionales.');
  }
  if (allActivities.some((a) => a === 'comerciante' || a === 'empresario')) {
    applicableRules.push('Comerciante: revisar costos de ventas, gastos procedentes, responsabilidad de IVA y facturación electrónica.');
  }
  if (allActivities.includes('arrendador')) {
    applicableRules.push('Arrendador: rentas de capital con costos y gastos procedentes soportados sobre el inmueble.');
  }
  if (allActivities.some((a) => a === 'inversionista' || a === 'rentista_capital' || a === 'socio_accionista')) {
    applicableRules.push('Inversiones/dividendos: separar rendimientos financieros y subcédula de dividendos.');
  }
  if (allActivities.includes('ingresos_exterior') || profile.personalAndBenefits.hasForeignIncomeOrAssets) {
    applicableRules.push('Exterior: verificar residencia fiscal (art. 10 E.T.) y rentas/activos de fuente extranjera.');
  }

  let status: DeclarationStatus = 'PENDIENTE DE VERIFICACIÓN';
  if (triggeredReasons.length > 0) status = 'OBLIGADO';
  else if (missingFields.length === 0) status = 'NO OBLIGADO';

  return {
    status,
    taxYear: th.taxYear,
    filingYear: th.filingYear,
    triggeredReasons,
    missingFields,
    applicableRules,
    legalBasis: th.legalBasis,
  };
}

export function buildTaxProfilePromptContext(profile: TaxProfileRecord): string {
  const evalResult = evaluateFilingObligation(profile);
  const acts = [...profile.primaryActivities, ...profile.secondaryActivities].join(', ') || 'No informadas';
  const srcs = profile.incomeSources.map((s) => `${s.type}${s.annualAmount ? ` ($${s.annualAmount.toLocaleString('es-CO')})` : ''}`).join(', ') || 'No informadas';
  return [
    `PERFIL TRIBUTARIO DEL USUARIO (AG ${profile.taxYear}):`,
    `- Estado preliminar: ${evalResult.status}`,
    `- Actividades: ${acts}`,
    `- Fuentes de ingresos: ${srcs}`,
    `- Régimen renta: ${profile.responsibilities.taxRegime} | IVA: ${profile.responsibilities.isVatResponsible === null ? 'Pendiente' : profile.responsibilities.isVatResponsible ? 'Responsable' : 'No responsable'}`,
    `- Residencia fiscal: ${profile.personalAndBenefits.taxResidence} | Dependientes: ${profile.personalAndBenefits.dependentsCount ?? 'No informado'}`,
    evalResult.triggeredReasons.length ? `- Causales activas: ${evalResult.triggeredReasons.join(' ')}` : '',
    evalResult.missingFields.length ? `- Datos faltantes por verificar: ${evalResult.missingFields.join(', ')}` : '',
    evalResult.applicableRules.length ? `- Reglas del motor: ${evalResult.applicableRules.join(' | ')}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}
