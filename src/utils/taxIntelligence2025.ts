export const UVT_2025 = 49799;
export const UVT_2026 = 52374;
export const UVT_2027_PROJ = 55673;

export const TAX_UVT_SANCTION_PARAMS = {
  2026: {
    year: 2026 as const,
    uvtValueCop: UVT_2026,
    exactMinSanctionCop: 523740,
    minSanctionCop: 524000,
    label: 'UVT 2026 Vigente ($52.374 COP)',
  },
  2027: {
    year: 2027 as const,
    uvtValueCop: UVT_2027_PROJ,
    exactMinSanctionCop: 556730,
    minSanctionCop: 557000,
    label: 'Proyección UVT 2027 ($55.673 COP)',
  },
} as const;

export function getSanctionByYearComparison(activeYear?: number): {
  activeParam: (typeof TAX_UVT_SANCTION_PARAMS)[2026 | 2027];
  comparativeLabel: string;
} {
  const activeKey: 2026 | 2027 = activeYear === 2027 ? 2027 : 2026;
  const activeParam = TAX_UVT_SANCTION_PARAMS[activeKey];
  return {
    activeParam,
    comparativeLabel:
      '2026: $523.740 exacto ($524.000 Art. 868 ET) · Proy. 2027: $556.730 exacto ($557.000 Art. 868 ET)',
  };
}

export const DRPN_TOPES_2025 = {
  patrimonioUvt: 4500,
  patrimonioCop: 224096000,
  ingresosUvt: 1400,
  ingresosCop: 69719000,
  tarjetaUvt: 1400,
  tarjetaCop: 69719000,
  comprasUvt: 1400,
  comprasCop: 69719000,
  consignacionesUvt: 1400,
  consignacionesCop: 69719000,
} as const;

export const LIMITS_DRPN_2025 = {
  cedulaGeneralCapPct: 0.4,
  cedulaGeneralCapUvt: 1340,
  cedulaGeneralCapCop: 1340 * UVT_2025, // $66.730.660 (~$66.731.000)
  exenta25Pct: 0.25,
  exenta25CapUvt: 790,
  exenta25CapCop: 790 * UVT_2025, // $39.341.210 (~$39.341.000)
  afcFvpCapPct: 0.3,
  afcFvpCapUvt: 3800,
  raisVoluntaryPct: 0.25,
  raisVoluntaryCapUvt: 2500, // $124.497.500 (~$124.498.000)
  hipotecaCapUvt: 1200, // 100 UVT/mes (~$59.759.000)
  icetexCapUvt: 100, // $4.979.900 (~$4.980.000)
  prepagadaCapUvt: 192, // 16 UVT/mes
  dependientes387Pct: 0.1,
  dependientes387CapUvt: 384, // 32 UVT/mes
  dependientes3365EachUvt: 72,
  dependientes3365MaxCount: 4,
  dependientes3365MaxUvt: 288, // Fuera del 40% / 1.340 UVT - Solo rentas de trabajo (Dec. 2231/2025 & Ley 2388/2025 hasta 25 años)
  facturaElectronicaPct: 0.01,
  facturaElectronicaCapUvt: 240, // Fuera del 40% / 1.340 UVT (~$11.952.000)
  gmfDeductiblePct: 0.5, // Dentro del 40% / 1.340 UVT
  pensionExemptMonthlyUvt: 1000,
  occasionalGainRatePct: 0.15,
  reajusteFiscal2026Pct: 0.0581, // Decreto 0449 de 2026: 5,81%
  minSanctionUvt: 10,
  minSanctionCop: 524000, // Sanción mínima DIAN vigente 2026 (10 UVT x $52.374 redondeado)
} as const;

export interface Art241Result {
  rentaLiquidaUvt: number;
  taxUvt: number;
  taxCop: number;
  effectiveRatePct: number;
  marginalRatePct: number;
  marginalBracketLabel: string;
}

export function calculateArt241TaxCop(
  rentaLiquidaGravableCop: number,
  uvtValue: number = UVT_2025
): Art241Result {
  const safeBase = Math.max(0, rentaLiquidaGravableCop);
  const safeUvt = uvtValue > 0 ? uvtValue : UVT_2025;
  const rlgUvt = safeBase / safeUvt;

  let taxUvt = 0;
  let marginalRatePct = 0;
  let marginalBracketLabel = '0 - 1.090 UVT (Tarifa 0%)';

  if (rlgUvt <= 1090) {
    taxUvt = 0;
    marginalRatePct = 0;
    marginalBracketLabel = '0 - 1.090 UVT (Exento 0%)';
  } else if (rlgUvt <= 1700) {
    taxUvt = (rlgUvt - 1090) * 0.19;
    marginalRatePct = 19;
    marginalBracketLabel = '1.090 - 1.700 UVT (19%)';
  } else if (rlgUvt <= 4100) {
    taxUvt = (rlgUvt - 1700) * 0.28 + 116;
    marginalRatePct = 28;
    marginalBracketLabel = '1.700 - 4.100 UVT (28% + 116 UVT)';
  } else if (rlgUvt <= 8670) {
    taxUvt = (rlgUvt - 4100) * 0.33 + 788;
    marginalRatePct = 33;
    marginalBracketLabel = '4.100 - 8.670 UVT (33% + 788 UVT)';
  } else if (rlgUvt <= 18970) {
    taxUvt = (rlgUvt - 8670) * 0.35 + 2296;
    marginalRatePct = 35;
    marginalBracketLabel = '8.670 - 18.970 UVT (35% + 2.296 UVT)';
  } else if (rlgUvt <= 31000) {
    taxUvt = (rlgUvt - 18970) * 0.37 + 5901;
    marginalRatePct = 37;
    marginalBracketLabel = '18.970 - 31.000 UVT (37% + 5.901 UVT)';
  } else {
    taxUvt = (rlgUvt - 31000) * 0.39 + 10352;
    marginalRatePct = 39;
    marginalBracketLabel = 'Más de 31.000 UVT (39% + 10.352 UVT)';
  }

  const taxCop = Math.round(taxUvt * safeUvt);
  const effectiveRatePct = safeBase > 0 ? Math.min(100, (taxCop / safeBase) * 100) : 0;

  return {
    rentaLiquidaUvt: Math.round(rlgUvt * 100) / 100,
    taxUvt: Math.round(taxUvt * 100) / 100,
    taxCop,
    effectiveRatePct: Math.round(effectiveRatePct * 10) / 10,
    marginalRatePct,
    marginalBracketLabel,
  };
}

// Herramienta: Diagnóstico Art. 10 ET Residencia Fiscal + 5 Topes dinámicos por UVT
export interface ResidenceAndObligationInput {
  daysInColombia365: number;
  familyInColombia: boolean;
  incomeInColombiaPct50: boolean;
  assetsInColombiaPct50: boolean;
  patrimonioBrutoCop: number;
  ingresosBrutosCop: number;
  consumosTarjetaCop: number;
  comprasConsumosCop: number;
  consignacionesCop: number;
  uvtValue?: number;
  taxYear?: number;
}

export interface ResidenceAndObligationResult {
  isFiscalResident: boolean;
  residenceReasons: string[];
  recommendedForm: string;
  obligatedToDeclare: boolean;
  exceededThresholds: string[];
  headlineVerdict: string;
}

export function evaluateTaxResidenceAndObligation(
  input: ResidenceAndObligationInput
): ResidenceAndObligationResult {
  const effectiveUvt = input.uvtValue && input.uvtValue > 0 ? input.uvtValue : UVT_2025;
  const effectiveYear = input.taxYear || 2025;
  const patrimonioLimit =
    effectiveYear === 2025 && effectiveUvt === UVT_2025
      ? DRPN_TOPES_2025.patrimonioCop
      : Math.round((4500 * effectiveUvt) / 1000) * 1000;
  const ingresosLimit =
    effectiveYear === 2025 && effectiveUvt === UVT_2025
      ? DRPN_TOPES_2025.ingresosCop
      : Math.round((1400 * effectiveUvt) / 1000) * 1000;
  const fmt = (n: number) => `$${n.toLocaleString('es-CO')}`;

  const residenceReasons: string[] = [];
  if (input.daysInColombia365 > 183) {
    residenceReasons.push('Permanencia > 183 días continuos o discontinuos en 365 días (Art. 10 Num. 1 E.T.)');
  }
  if (input.familyInColombia) {
    residenceReasons.push('Cónyuge/compañero o hijos dependientes residentes en Colombia (Art. 10 Num. 3a)');
  }
  if (input.incomeInColombiaPct50) {
    residenceReasons.push('≥ 50% de los ingresos brutos de fuente nacional (Art. 10 Num. 3b)');
  }
  if (input.assetsInColombiaPct50) {
    residenceReasons.push('≥ 50% de los bienes administrados o poseídos en Colombia (Art. 10 Num. 3c-d)');
  }

  const isFiscalResident = residenceReasons.length > 0;
  const recommendedForm = isFiscalResident
    ? 'Declaración de Renta Persona Natural (Residente Fiscal)'
    : 'Declaración de Renta Persona Natural (No Residente)';

  const exceededThresholds: string[] = [];
  if (input.patrimonioBrutoCop > patrimonioLimit) {
    exceededThresholds.push(`Patrimonio bruto > 4.500 UVT (${fmt(patrimonioLimit)})`);
  }
  if (input.ingresosBrutosCop >= ingresosLimit) {
    exceededThresholds.push(`Ingresos brutos ≥ 1.400 UVT (${fmt(ingresosLimit)})`);
  }
  if (input.consumosTarjetaCop >= ingresosLimit) {
    exceededThresholds.push(`Consumos con tarjeta de crédito ≥ 1.400 UVT (${fmt(ingresosLimit)})`);
  }
  if (input.comprasConsumosCop >= ingresosLimit) {
    exceededThresholds.push(`Compras y consumos totales ≥ 1.400 UVT (${fmt(ingresosLimit)})`);
  }
  if (input.consignacionesCop >= ingresosLimit) {
    exceededThresholds.push(`Consignaciones o inversiones ≥ 1.400 UVT (${fmt(ingresosLimit)})`);
  }

  const obligatedToDeclare = exceededThresholds.length > 0;
  const headlineVerdict = obligatedToDeclare
    ? `${isFiscalResident ? 'Residente Fiscal' : 'No Residente'} · Obligado a declarar (${recommendedForm})`
    : `${isFiscalResident ? 'Residente Fiscal' : 'No Residente'} · No supera topes AG ${effectiveYear}`;

  return {
    isFiscalResident,
    residenceReasons,
    recommendedForm,
    obligatedToDeclare,
    exceededThresholds,
    headlineVerdict,
  };
}

export interface BenefitOptimizerInput {
  annualLaborIncomeCop: number;
  annualOtherIncomeCop: number;
  incrngoCop: number; // Salud + pensión obligatoria + FSP + RAIS
  raisVoluntaryIncrngoCop?: number;
  afcFvpAnnualCop: number;
  hipotecaInterestCop: number;
  icetexInterestCop?: number;
  medicinaPrepagadaCop: number;
  gmfPaidCop: number; // Total 4x1000 pagado en el año (deducible 50%)
  hasDependantArt387: boolean;
  dependants3365Count: number; // 0 a 4 (solo rentas laborales, 72 UVT c/u)
  electronicInvoicesPurchasesCop: number; // 1% hasta 240 UVT
}

export interface BenefitOptimizerResult {
  netIncomeCop: number;
  raisIncrngoAppliedCop: number;
  generalCapCop: number; // min(40% IN, 1.340 UVT)
  appliedWithin40CapCop: number;
  icetexAppliedCop: number;
  exenta25AppliedCop: number;
  appliedOutside40CapCop: number;
  dependientes3365Cop: number;
  facturaElectronica1PctCop: number;
  totalAppliedBenefitsCop: number;
  maxOptimalBenefitsCop: number;
  utilizationPct: number;
  currentEstimatedTaxCop: number;
  optimalEstimatedTaxCop: number;
  moneyLeftOnTableCop: number;
  actionItems: { title: string; potentialGainCop: number; legalNote: string }[];
}

export function calculateBenefitOptimizer(
  input: BenefitOptimizerInput,
  uvtValue: number = UVT_2025
): BenefitOptimizerResult {
  const labor = Math.max(0, input.annualLaborIncomeCop);
  const other = Math.max(0, input.annualOtherIncomeCop);
  const gross = labor + other;

  const raisMax = Math.min(
    Math.round(gross * LIMITS_DRPN_2025.raisVoluntaryPct),
    LIMITS_DRPN_2025.raisVoluntaryCapUvt * uvtValue
  );
  const raisIncrngoAppliedCop = Math.min(
    Math.max(0, input.raisVoluntaryIncrngoCop || 0),
    raisMax
  );

  const incrngo = Math.min(gross, Math.max(0, input.incrngoCop) + raisIncrngoAppliedCop);
  const netIncomeCop = Math.max(0, gross - incrngo);

  const generalCapCop = Math.min(
    Math.round(netIncomeCop * LIMITS_DRPN_2025.cedulaGeneralCapPct),
    LIMITS_DRPN_2025.cedulaGeneralCapUvt * uvtValue
  );

  // Deducciones dentro del tope del 40% / 1.340 UVT
  const afcMaxAllowed = Math.min(
    Math.round(gross * LIMITS_DRPN_2025.afcFvpCapPct),
    LIMITS_DRPN_2025.afcFvpCapUvt * uvtValue
  );
  const afcCop = Math.min(Math.max(0, input.afcFvpAnnualCop), afcMaxAllowed);
  const hipotecaCop = Math.min(
    Math.max(0, input.hipotecaInterestCop),
    LIMITS_DRPN_2025.hipotecaCapUvt * uvtValue
  );
  const icetexAppliedCop = Math.min(
    Math.max(0, input.icetexInterestCop || 0),
    LIMITS_DRPN_2025.icetexCapUvt * uvtValue
  );
  const prepagadaCop = Math.min(
    Math.max(0, input.medicinaPrepagadaCop),
    LIMITS_DRPN_2025.prepagadaCapUvt * uvtValue
  );
  const gmfCop = Math.round(Math.max(0, input.gmfPaidCop) * LIMITS_DRPN_2025.gmfDeductiblePct);
  const dep387Cop =
    input.hasDependantArt387 && labor > 0
      ? Math.min(
          Math.round(labor * LIMITS_DRPN_2025.dependientes387Pct),
          LIMITS_DRPN_2025.dependientes387CapUvt * uvtValue
        )
      : 0;

  const subtotalBefore25 =
    afcCop + hipotecaCop + icetexAppliedCop + prepagadaCop + gmfCop + dep387Cop;
  const baseFor25 = Math.max(0, labor - Math.min(labor, incrngo) - Math.min(labor, subtotalBefore25));
  const exenta25Raw = Math.round(baseFor25 * LIMITS_DRPN_2025.exenta25Pct);
  const exenta25AppliedCop = Math.min(exenta25Raw, LIMITS_DRPN_2025.exenta25CapUvt * uvtValue);

  const appliedWithin40CapCop = Math.min(generalCapCop, subtotalBefore25 + exenta25AppliedCop);

  // Beneficios fuera del 40% / 1.340 UVT
  const depCount = Math.min(4, Math.max(0, Math.floor(input.dependants3365Count)));
  // Dec. 2231/2025 + Ley 2388/2025 (hijos estudiantes hasta 25 años)
  const dependientes3365Cop =
    labor > 0 ? depCount * LIMITS_DRPN_2025.dependientes3365EachUvt * uvtValue : 0;

  const facturaElectronica1PctCop = Math.min(
    Math.round(Math.max(0, input.electronicInvoicesPurchasesCop) * LIMITS_DRPN_2025.facturaElectronicaPct),
    LIMITS_DRPN_2025.facturaElectronicaCapUvt * uvtValue
  );

  const appliedOutside40CapCop = dependientes3365Cop + facturaElectronica1PctCop;
  const totalAppliedBenefitsCop = appliedWithin40CapCop + appliedOutside40CapCop;

  const maxOutsideCap =
    (labor > 0 ? Math.max(dependientes3365Cop, 72 * uvtValue * Math.max(depCount, 1)) : 0) +
    LIMITS_DRPN_2025.facturaElectronicaCapUvt * uvtValue;
  const maxOptimalBenefitsCop = Math.min(netIncomeCop, generalCapCop + maxOutsideCap);

  const currentRlg = Math.max(0, netIncomeCop - totalAppliedBenefitsCop);
  const optimalRlg = Math.max(0, netIncomeCop - maxOptimalBenefitsCop);

  const currentTax = calculateArt241TaxCop(currentRlg, uvtValue).taxCop;
  const optimalTax = calculateArt241TaxCop(optimalRlg, uvtValue).taxCop;
  const moneyLeftOnTableCop = Math.max(0, currentTax - optimalTax);

  const utilizationPct =
    maxOptimalBenefitsCop > 0
      ? Math.min(100, Math.round((totalAppliedBenefitsCop / maxOptimalBenefitsCop) * 100))
      : 100;

  const actionItems: { title: string; potentialGainCop: number; legalNote: string }[] = [];
  const unused40Room = Math.max(0, generalCapCop - appliedWithin40CapCop);
  if (unused40Room > 500000) {
    const gain =
      calculateArt241TaxCop(currentRlg, uvtValue).taxCop -
      calculateArt241TaxCop(Math.max(0, currentRlg - unused40Room), uvtValue).taxCop;
    actionItems.push({
      title: `Aprovechar cupo restante del 40% / 1.340 UVT vía AFC o FVP (${Math.round(unused40Room).toLocaleString('es-CO')} COP de espacio)`,
      potentialGainCop: Math.max(0, gain),
      legalNote: 'Art. 126-1, 126-4 y 336 E.T. · Ahorro programado AFC/FVP hasta 30% del ingreso (máx. 3.800 UVT dentro del tope general).',
    });
  }
  const unusedFeRoom = Math.max(
    0,
    LIMITS_DRPN_2025.facturaElectronicaCapUvt * uvtValue - facturaElectronica1PctCop
  );
  if (unusedFeRoom > 200000) {
    const gain =
      calculateArt241TaxCop(currentRlg, uvtValue).taxCop -
      calculateArt241TaxCop(Math.max(0, currentRlg - unusedFeRoom), uvtValue).taxCop;
    actionItems.push({
      title: 'Exigir Factura Electrónica a tu nombre en compras bancarizadas (1% deducible fuera del 40%)',
      potentialGainCop: Math.max(0, gain),
      legalNote: 'Art. 336 Num. 5 E.T. (Ley 2277/2022) · Hasta 240 UVT ($11.952.000) independientes del límite del 40%.',
    });
  }
  if (labor > 0 && depCount === 0) {
    const oneDepCop = 72 * uvtValue;
    const gain =
      calculateArt241TaxCop(currentRlg, uvtValue).taxCop -
      calculateArt241TaxCop(Math.max(0, currentRlg - oneDepCop), uvtValue).taxCop;
    actionItems.push({
      title: 'Registrar dependientes económicos bajo Art. 336-5 (72 UVT c/u, incluye hijos estudiantes hasta 25 años)',
      potentialGainCop: Math.max(0, gain),
      legalNote: 'Decreto 2231/2025 y Ley 2388/2025 · Hasta 4 dependientes sobre rentas de trabajo fuera del 40%.',
    });
  }
  if (icetexAppliedCop === 0 && unused40Room > 300000) {
    actionItems.push({
      title: '¿Pagas crédito educativo ICETEX? Certifica intereses hasta 100 UVT ($4.980.000)',
      potentialGainCop: Math.round(Math.min(unused40Room, 100 * uvtValue) * 0.19),
      legalNote: 'Art. 119 Par. 2 E.T. · Deducción anual por intereses pagados en créditos ICETEX dentro del tope del 40%.',
    });
  }

  return {
    netIncomeCop,
    raisIncrngoAppliedCop,
    generalCapCop,
    appliedWithin40CapCop,
    icetexAppliedCop,
    exenta25AppliedCop,
    appliedOutside40CapCop,
    dependientes3365Cop,
    facturaElectronica1PctCop,
    totalAppliedBenefitsCop,
    maxOptimalBenefitsCop,
    utilizationPct,
    currentEstimatedTaxCop: currentTax,
    optimalEstimatedTaxCop: optimalTax,
    moneyLeftOnTableCop,
    actionItems,
  };
}

export interface Form210SimulationInput {
  grossLaborIncomeCop: number;
  grossCapitalAndNonLaborCop: number;
  honorariosIncomeCop?: number;
  honorariosCostsCop?: number;
  honorariosUseCostsOver25?: boolean;
  pensionIncomeCop?: number;
  occasionalGainsCop?: number;
  incrngoCop: number;
  raisVoluntaryIncrngoCop?: number;
  withholdingTaxPaidCop: number;
  previousYearAdvanceCop: number;
  afcFvpAnnualCop: number;
  hipotecaInterestCop: number;
  icetexInterestCop?: number;
  medicinaPrepagadaCop: number;
  gmfPaidCop: number;
  hasDependantArt387: boolean;
  dependants3365Count: number;
  electronicInvoicesPurchasesCop: number;
}

export interface Form210SimulationResult {
  casillaGrossIncomeCop: number;
  casillaIncrngoCop: number;
  casillaNetIncomeCop: number;
  casillaExemptAndDeductionsCappedCop: number;
  casillaOutsideCapDeductionsCop: number;
  casillaRentaLiquidaGravableCop: number;
  casillaImpuestoRentaCop: number;
  casillaOccasionalGainTaxCop: number;
  casillaTotalTaxCop: number;
  casillaRetencionesYAnticiposCop: number;
  casillaSaldoAPagarCop: number;
  casillaSaldoAFavorCop: number;
  art241: Art241Result;
}

export function simulateForm210Projection(
  input: Form210SimulationInput,
  uvtValue: number = UVT_2025
): Form210SimulationResult {
  const honorarios = Math.max(0, input.honorariosIncomeCop || 0);
  const honorariosCosts = input.honorariosUseCostsOver25
    ? Math.min(honorarios, Math.max(0, input.honorariosCostsCop || 0))
    : 0;
  const honorariosIntoLabor = input.honorariosUseCostsOver25 ? 0 : honorarios;
  const honorariosNetNonLabor = input.honorariosUseCostsOver25 ? honorarios - honorariosCosts : 0;

  const pensionAnnual = Math.max(0, input.pensionIncomeCop || 0);
  const pensionTaxable = Math.max(
    0,
    pensionAnnual - LIMITS_DRPN_2025.pensionExemptMonthlyUvt * 12 * uvtValue
  );

  const laborForOptimizer = Math.max(0, input.grossLaborIncomeCop) + honorariosIntoLabor;
  const otherForOptimizer = Math.max(0, input.grossCapitalAndNonLaborCop) + honorariosNetNonLabor;
  const gross =
    Math.max(0, input.grossLaborIncomeCop) +
    Math.max(0, input.grossCapitalAndNonLaborCop) +
    honorarios +
    pensionAnnual;

  const optimizer = calculateBenefitOptimizer(
    {
      annualLaborIncomeCop: laborForOptimizer,
      annualOtherIncomeCop: otherForOptimizer,
      incrngoCop: Math.max(0, input.incrngoCop),
      raisVoluntaryIncrngoCop: input.raisVoluntaryIncrngoCop || 0,
      afcFvpAnnualCop: input.afcFvpAnnualCop,
      hipotecaInterestCop: input.hipotecaInterestCop,
      icetexInterestCop: input.icetexInterestCop || 0,
      medicinaPrepagadaCop: input.medicinaPrepagadaCop,
      gmfPaidCop: input.gmfPaidCop,
      hasDependantArt387: input.hasDependantArt387,
      dependants3365Count: input.dependants3365Count,
      electronicInvoicesPurchasesCop: input.electronicInvoicesPurchasesCop,
    },
    uvtValue
  );

  const rlgGeneral = Math.max(
    0,
    optimizer.netIncomeCop - optimizer.appliedWithin40CapCop - optimizer.appliedOutside40CapCop
  );
  const rlgTotal = rlgGeneral + pensionTaxable;
  const art241 = calculateArt241TaxCop(rlgTotal, uvtValue);
  const occasionalTax = Math.round(
    Math.max(0, input.occasionalGainsCop || 0) * LIMITS_DRPN_2025.occasionalGainRatePct
  );
  const totalTax = art241.taxCop + occasionalTax;
  const credits =
    Math.max(0, input.withholdingTaxPaidCop) + Math.max(0, input.previousYearAdvanceCop);
  const diff = totalTax - credits;

  return {
    casillaGrossIncomeCop: gross,
    casillaIncrngoCop: Math.max(0, gross - optimizer.netIncomeCop - honorariosCosts - pensionAnnual),
    casillaNetIncomeCop: optimizer.netIncomeCop,
    casillaExemptAndDeductionsCappedCop: optimizer.appliedWithin40CapCop,
    casillaOutsideCapDeductionsCop: optimizer.appliedOutside40CapCop,
    casillaRentaLiquidaGravableCop: rlgTotal,
    casillaImpuestoRentaCop: art241.taxCop,
    casillaOccasionalGainTaxCop: occasionalTax,
    casillaTotalTaxCop: totalTax,
    casillaRetencionesYAnticiposCop: credits,
    casillaSaldoAPagarCop: diff > 0 ? diff : 0,
    casillaSaldoAFavorCop: diff < 0 ? Math.abs(diff) : 0,
    art241,
  };
}

// Herramienta 4: Patrimonio Fiscal y Reajuste de Activos (Decreto 0449/2026 + Concepto 1621/2025)
export interface FiscalEquityInput {
  realEstateBaseCostCop: number;
  realEstateCadastralCop: number;
  applyDecreto0449Reajuste: boolean;
  vehiclesCostCop: number; // Siempre costo de adquisición Art. 267 E.T.
  bankBalancesAndCdtsCop: number;
  cesantiasPost2017Cop: number; // Patrimonio si disponibles en fondo
  cryptoAcquisitionCostCop: number; // Concepto DIAN 1621 de 2025: costo de adquisición
  dateCertainDebtsCop: number; // Arts. 767 y 770 E.T.
}

export interface FiscalEquityResult {
  realEstateFiscalValueCop: number;
  grossPatrimonyCop: number;
  deductibleDebtsCop: number;
  netPatrimonyCop: number;
  exceeds4500UvtTop: boolean;
  notes: string[];
}

export function calculateFiscalEquityAndRevaluation(
  input: FiscalEquityInput
): FiscalEquityResult {
  const reajustedCost = input.applyDecreto0449Reajuste
    ? Math.round(
        Math.max(0, input.realEstateBaseCostCop) *
          (1 + LIMITS_DRPN_2025.reajusteFiscal2026Pct)
      )
    : Math.max(0, input.realEstateBaseCostCop);

  // Art. 277 E.T.: Mayor valor entre avalúo catastral y costo fiscal reajustado
  const realEstateFiscalValueCop = Math.max(
    reajustedCost,
    Math.max(0, input.realEstateCadastralCop)
  );

  const grossPatrimonyCop =
    realEstateFiscalValueCop +
    Math.max(0, input.vehiclesCostCop) +
    Math.max(0, input.bankBalancesAndCdtsCop) +
    Math.max(0, input.cesantiasPost2017Cop) +
    Math.max(0, input.cryptoAcquisitionCostCop);

  const deductibleDebtsCop = Math.min(
    grossPatrimonyCop,
    Math.max(0, input.dateCertainDebtsCop)
  );
  const netPatrimonyCop = Math.max(0, grossPatrimonyCop - deductibleDebtsCop);

  const notes: string[] = [
    `Inmuebles: mayor entre costo reajustado (${input.applyDecreto0449Reajuste ? '+5,81% Decreto 0449/2026' : 'sin reajuste'}) y avalúo catastral (Art. 277 E.T.).`,
    'Vehículos y Criptoactivos (Concepto DIAN 1621 de 2025): se declaran por su costo de adquisición, sin depreciación ni valor de mercado.',
    'Deudas (Arts. 767 y 770 E.T.): solo pasivos con documento de fecha cierta o extracto bancario formal.',
  ];

  return {
    realEstateFiscalValueCop,
    grossPatrimonyCop,
    deductibleDebtsCop,
    netPatrimonyCop,
    exceeds4500UvtTop: grossPatrimonyCop > DRPN_TOPES_2025.patrimonioCop,
    notes,
  };
}

export interface ReformaComparativoItem {
  concept: string;
  beforeLaw2277: string;
  currentRule: string;
  practicalImpact: string;
}

export const REFORMA_COMPARATIVO_ITEMS: ReformaComparativoItem[] = [
  {
    concept: 'Límite global Cédula General (Rentas exentas + Deducciones)',
    beforeLaw2277: 'Hasta 40% del ingreso neto con tope máximo de 5.040 UVT anuales.',
    currentRule: 'Se mantiene el 40%, pero el tope máximo es de 1.340 UVT ($66.731.000 en AG 2025).',
    practicalImpact: 'Exige combinar beneficios por dentro (AFC, vivienda, ICETEX, prepagada) y por fuera del 40%.',
  },
  {
    concept: 'Renta exenta laboral del 25% y RAIS (Art. 206 Num. 10 & Art. 55 E.T.)',
    beforeLaw2277: '240 UVT mensuales (2.880 UVT anuales) sobre pagos laborales.',
    currentRule: '25% laboral limitado a 790 UVT anuales ($39.341.000), excluyendo cesantías. Aportes voluntarios RAIS como INCRNGO hasta 25% / 2.500 UVT ($124.498.000).',
    practicalImpact: 'El RAIS como INCRNGO resta directamente antes de aplicar topes de la Cédula General.',
  },
  {
    concept: 'Dependientes Art. 336-5 y Ley 2388 de 2025 (Edad 25 años)',
    beforeLaw2277: 'Solo existía la deducción del 10% hasta 384 UVT dentro del tope del 40% y hasta 23 años.',
    currentRule: '72 UVT por dependiente (máx. 4 = 288 UVT) POR FUERA del 40% solo en rentas de trabajo (Decreto 2231/2025). Ley 2388/2025 amplió cobertura de hijos estudiantes hasta los 25 años.',
    practicalImpact: 'Familias con hijos universitarios de 23 a 25 años conservan la deducción legal.',
  },
  {
    concept: 'Intereses ICETEX (100 UVT) y 1% Factura Electrónica (240 UVT)',
    beforeLaw2277: 'Sin deducción por 1% FE ni claridad integrada en simuladores PN.',
    currentRule: 'ICETEX deduce intereses hasta 100 UVT ($4.980.000) dentro del 40%, y compras con FE bancaria deducen el 1% hasta 240 UVT ($11.952.000) por fuera del 40%.',
    practicalImpact: 'Dos alivios cotidianos frecuentemente olvidados que reducen la renta líquida gravable.',
  },
  {
    concept: 'Reajuste Fiscal 2026 (Decreto 0449) & Criptoactivos (Concepto 1621/2025)',
    beforeLaw2277: 'Porcentajes de años previos y dudas sobre valoración de criptoactivos.',
    currentRule: 'Decreto 0449/2026 fija el reajuste fiscal de activos fijos en 5,81%. Concepto 1621/2025 aclara valoración de criptoactivos al costo de adquisición.',
    practicalImpact: 'Protege el costo fiscal frente a ventas futuras y evita ganancias ocasionales infladas.',
  },
  {
    concept: 'Dividendos y Ganancias Ocasionales',
    beforeLaw2277: 'Dividendos con tarifa cedular del 10% (>300 UVT) y Ganancia Ocasional al 10%.',
    currentRule: 'Dividendos se suman a renta líquida cedular con tabla Art. 241 (descuento tributario 19% >1.090 UVT); Ganancia Ocasional al 15%.',
    practicalImpact: 'Exige planeación anticipada antes de decretar utilidades o vender inmuebles/acciones.',
  },
];

export interface StrategicTaxAction {
  id: string;
  what: string;
  when: string;
  why: string;
  category: 'antes_31_dic' | 'soporte_documental' | 'patrimonio';
}

export const STRATEGIC_SAVING_ACTIONS: StrategicTaxAction[] = [
  {
    id: 'plan-afc-fvp',
    what: 'Realizar aportes programados a cuentas AFC, FVP o fondos voluntarios RAIS',
    when: 'Antes del 31 de diciembre del año gravable evaluado',
    why: 'Los aportes abonados hasta el 31 de diciembre quedan en certificados anuales y reducen legalmente la renta gravable (RAIS hasta 2.500 UVT como INCRNGO; AFC/FVP dentro del 40%).',
    category: 'antes_31_dic',
  },
  {
    id: 'plan-fe-bancarizada',
    what: 'Pagar gastos personales con tarjeta/PSE y exigir Factura Electrónica con tu cédula',
    when: 'Durante todo el año (corte 31 de diciembre)',
    why: 'Permite descontar el 1% de tus compras hasta 240 UVT ($11.952.000) por fuera del límite global del 40%.',
    category: 'antes_31_dic',
  },
  {
    id: 'plan-prepagada-vivienda',
    what: 'Verificar titularidad en pólizas de Medicina Prepagada, crédito de vivienda e ICETEX',
    when: 'Antes del cierre de diciembre y recopilar certificados entre febrero y marzo',
    why: 'Solo los intereses y primas certificados a nombre del contribuyente titular son aceptados por la DIAN.',
    category: 'soporte_documental',
  },
  {
    id: 'plan-deudas-patrimonio',
    what: 'Documentar pasivos con fecha cierta y calcular reajuste fiscal del 5,81% en inmuebles',
    when: 'Antes de presentar tu Declaración de Renta (agosto - octubre)',
    why: 'Evita renta líquida por comparación patrimonial y optimiza el costo fiscal en futuras ventas (Arts. 73, 767 y 770 E.T.).',
    category: 'patrimonio',
  },
];

export interface TaxDocumentGuideItem {
  id: string;
  title: string;
  whatIsIt: string;
  howToGetIt: string;
  whereToFindIt: string;
  purpose: string;
}

export const TAX_DOCUMENTS_GUIDE: TaxDocumentGuideItem[] = [
  {
    id: 'cert-ingresos',
    title: 'Certificado de Ingresos y Retenciones (Formulario 220)',
    whatIsIt: 'Documento anual expedido por tu empleador o pagador con salarios, prestaciones, aportes y retenciones practicadas.',
    howToGetIt: 'Solicítalo al área de Talento Humano o descárgalo en el portal de nómina a partir de marzo de cada año.',
    whereToFindIt: 'Portal laboral de tu empresa o buzón de correo corporativo.',
    purpose: 'Sirve para diligenciar rentas de trabajo, INCRNGO (salud/pensión) y descontar el 100% de la retención ya pagada.',
  },
  {
    id: 'rut-dian',
    title: 'RUT Actualizado (Registro Único Tributario)',
    whatIsIt: 'Identificación fiscal oficial ante la DIAN que define tus responsabilidades (05 Renta, 47 RST, 48 IVA), actividad CIIU y domicilio fiscal.',
    howToGetIt: 'Ingresa al portal Muisca de la DIAN con tu usuario y contraseña y genera la copia PDF actualizada.',
    whereToFindIt: 'muisca.dian.gov.co > Tablero de control > Obtener copia del RUT.',
    purpose: 'Determina las fechas exactas según tus 2 últimos dígitos y respalda tu actividad económica CIIU.',
  },
  {
    id: 'extractos-gmf',
    title: 'Certificados Bancarios y de GMF (4x1000)',
    whatIsIt: 'Resumen tributario emitido por cada banco con saldo a 31 de diciembre, intereses recibidos, compras con tarjeta y 4x1000 pagado.',
    howToGetIt: 'Descárgalo en la app o sucursal virtual de tu banco bajo la sección "Certificados Tributarios" (enero-marzo).',
    whereToFindIt: 'Bancolombia, Davivienda, Banco de Bogotá, Nu, Nequi, Daviplata u otras entidades.',
    purpose: 'Permite declarar correctamente el patrimonio y deducir el 50% del GMF certificado dentro del tope del 40%.',
  },
  {
    id: 'credito-prepagada',
    title: 'Certificados de Crédito de Vivienda, ICETEX y Prepagada',
    whatIsIt: 'Constancias anuales de intereses de vivienda (1.200 UVT), ICETEX (100 UVT) y medicina prepagada (192 UVT).',
    howToGetIt: 'Descárgalo en tu banco financiador, portal ICETEX o aseguradora/EPS.',
    whereToFindIt: 'Sucursal virtual de tu banco, ICETEX y portal de afiliado de la medicina prepagada.',
    purpose: 'Reduce la base gravable en Cédula General con soporte legal verificable ante la DIAN.',
  },
  {
    id: 'fe-compras',
    title: 'Soportes de Factura Electrónica (1% Casilla 140)',
    whatIsIt: 'Facturas electrónicas emitidas a tu número de identificación por compras personales pagadas con medios bancarizados.',
    howToGetIt: 'Verifica tus facturas electrónicas recibidas en tu correo o directamente en el visor de facturación de la DIAN.',
    whereToFindIt: 'catalogo-vpfe.dian.gov.co > Facturando electrónicamente / Correo personal.',
    purpose: 'Permite aplicar la deducción especial del 1% hasta 240 UVT ($11.952.000) por fuera del límite del 40%.',
  },
  {
    id: 'dependientes',
    title: 'Soportes de Dependientes Económicos (Art. 387, 336-5 y Ley 2388/2025)',
    whatIsIt: 'Registros civiles de nacimiento, certificados de estudio (hijos estudiantes hasta 25 años) o dictamen médico.',
    howToGetIt: 'Reúne el registro civil, certificado escolar/universitario vigente o dictamen médico si aplica.',
    whereToFindIt: 'Registraduría, institución educativa o entidad de salud.',
    purpose: 'Desbloquea hasta 72 UVT por dependiente (máx. 4) fuera del 40% en rentas laborales y hasta 384 UVT bajo Art. 387.',
  },
];

export interface DianSanctionItem {
  article: string;
  concept: string;
  rateOrRule: string;
  minimumPenalty: string;
  practicalExample: string;
}

export const DIAN_SANCTIONS_TABLE: DianSanctionItem[] = [
  {
    article: 'Art. 641 E.T.',
    concept: 'Extemporaneidad (presentar después de la fecha límite sin emplazamiento)',
    rateOrRule: '5% del impuesto a cargo por cada mes o fracción de mes de retraso (máx. 100%). Si no hay impuesto a cargo: 0,5% de los ingresos brutos o 1% del patrimonio líquido.',
    minimumPenalty: '10 UVT ($524.000 en 2026 · Proy. 2027: $557.000)',
    practicalExample: 'Un solo día de retraso genera al menos $524.000 más intereses moratorios diarios en 2026.',
  },
  {
    article: 'Art. 642 E.T.',
    concept: 'Extemporaneidad después de emplazamiento previo de la DIAN',
    rateOrRule: 'Se duplica la tarifa al 10% del impuesto a cargo por mes o fracción (máx. 200%).',
    minimumPenalty: '10 UVT ($524.000 en 2026 · Proy. 2027: $557.000)',
    practicalExample: 'Ignorar el aviso persuasivo o emplazamiento de la DIAN duplica el costo de ponerse al día.',
  },
  {
    article: 'Art. 643 E.T.',
    concept: 'Sanción por no declarar (resolución sanción)',
    rateOrRule: '20% de las consignaciones bancarias o ingresos brutos del periodo, o 20% de los ingresos brutos de la última declaración presentada (el mayor).',
    minimumPenalty: '10 UVT ($524.000 en 2026 · Proy. 2027: $557.000)',
    practicalExample: 'Si tuviste $90M en consignaciones y no declaras tras emplazamiento, la sanción puede llegar a $18.000.000.',
  },
  {
    article: 'Art. 644 E.T.',
    concept: 'Sanción por corrección voluntaria de la declaración',
    rateOrRule: '10% del mayor valor a pagar o menor saldo a favor si corriges antes del emplazamiento (20% después).',
    minimumPenalty: '10 UVT ($524.000 en 2026 · Proy. 2027: $557.000)',
    practicalExample: 'Omitir un ingreso o aplicar mal un beneficio te cuesta 10% adicional si debes corregir luego.',
  },
  {
    article: 'Art. 647 - 648 E.T.',
    concept: 'Sanción por inexactitud',
    rateOrRule: '100% de la diferencia entre el saldo determinado por la DIAN y el declarado por el contribuyente (puede subir al 160% o 200%).',
    minimumPenalty: '10 UVT ($524.000 en 2026 · Proy. 2027: $557.000)',
    practicalExample: 'Incluir deducciones sin soporte o inventar dependientes duplica el impuesto omitido.',
  },
  {
    article: 'Art. 639 E.T.',
    concept: 'Sanción mínima tributaria aplicable',
    rateOrRule: 'Ninguna sanción liquidada ante la DIAN puede ser inferior a 10 UVT.',
    minimumPenalty: '$524.000 COP en 2026 (UVT $52.374) · Proy. 2027: $557.000 (UVT $55.673)',
    practicalExample: 'Incluso si tu renta daba $0 a pagar y presentas 1 día tarde en 2026, la multa mínima es $524.000.',
  },
];

// Herramienta 5: Semáforo de Riesgos y Calculadora Interactiva de Sanciones DIAN
export interface SanctionCalculatorInput {
  scenario: 'extemporaneidad_voluntaria' | 'extemporaneidad_emplazamiento' | 'omision_no_declarar' | 'correccion_voluntaria';
  taxPayableCop: number;
  grossIncomeCop: number;
  bankDepositsCop: number;
  daysLate: number;
  annualInterestRatePct: number; // Ej. 26% EA ref usura menos 2 puntos Art. 635 E.T.
  art640ReductionEligible: boolean; // Reducción al 50% si no hubo reincidencia en 2 años
  art640Factor?: 0.5 | 0.75 | 1; // 50% (2 años), 75% (1 año), 100% sin reducción
  sanctionYear?: 2026 | 2027;
  customMinSanctionCop?: number;
  customMinSanctionUvt?: number;
  customYearLabel?: number;
}

export interface SanctionCalculatorResult {
  monthsOrFractionLate: number;
  baseSanctionCop: number;
  minimumSanctionApplied: boolean;
  minimumSanctionUsedCop: number;
  finalSanctionCop: number;
  moratoriumInterestCop: number;
  totalEstimatedCostCop: number;
  riskLevel: 'verde' | 'amarillo' | 'rojo';
  explanation: string;
}

export function calculateDianSanctionInteractive(
  input: SanctionCalculatorInput
): SanctionCalculatorResult {
  const yearKey: 2026 | 2027 = input.sanctionYear === 2027 ? 2027 : 2026;
  const displayYear = input.customYearLabel || yearKey;
  const minSanctionUvtLabel = input.customMinSanctionUvt || 10;
  const minSanctionCop =
    input.customMinSanctionCop && input.customMinSanctionCop > 0
      ? Math.round(input.customMinSanctionCop)
      : TAX_UVT_SANCTION_PARAMS[yearKey].minSanctionCop;
  const days = Math.max(0, Math.round(input.daysLate));
  const monthsOrFractionLate = days === 0 ? 0 : Math.ceil(days / 30);
  const taxPayable = Math.max(0, input.taxPayableCop);
  const grossIncome = Math.max(0, input.grossIncomeCop);
  const deposits = Math.max(0, input.bankDepositsCop);

  let rawSanction = 0;
  let explanation = '';

  if (days === 0 && input.scenario !== 'correccion_voluntaria') {
    return {
      monthsOrFractionLate: 0,
      baseSanctionCop: 0,
      minimumSanctionApplied: false,
      minimumSanctionUsedCop: minSanctionCop,
      finalSanctionCop: 0,
      moratoriumInterestCop: 0,
      totalEstimatedCostCop: 0,
      riskLevel: 'verde',
      explanation: 'Estás al día (0 días de retraso). No se generan sanciones ni intereses moratorios.',
    };
  }

  if (input.scenario === 'extemporaneidad_voluntaria') {
    if (taxPayable > 0) {
      rawSanction = Math.min(taxPayable, Math.round(taxPayable * 0.05 * monthsOrFractionLate));
      explanation = `Art. 641 E.T.: 5% del impuesto a cargo por ${monthsOrFractionLate} mes(es) o fracción.`;
    } else {
      rawSanction = Math.round(grossIncome * 0.005 * monthsOrFractionLate);
      explanation = `Art. 641 E.T. sin impuesto a cargo: 0,5% de los ingresos brutos por ${monthsOrFractionLate} mes(es) o fracción.`;
    }
  } else if (input.scenario === 'extemporaneidad_emplazamiento') {
    if (taxPayable > 0) {
      rawSanction = Math.min(taxPayable * 2, Math.round(taxPayable * 0.1 * monthsOrFractionLate));
      explanation = `Art. 642 E.T.: 10% por mes/fracción tras emplazamiento para declarar.`;
    } else {
      rawSanction = Math.round(grossIncome * 0.01 * monthsOrFractionLate);
      explanation = `Art. 642 E.T. sin impuesto a cargo tras emplazamiento: 1% mensual de ingresos brutos.`;
    }
  } else if (input.scenario === 'omision_no_declarar') {
    const base = Math.max(grossIncome, deposits);
    rawSanction = Math.round(base * 0.2);
    explanation = 'Art. 643 E.T.: 20% sobre el mayor valor entre consignaciones bancarias o ingresos brutos.';
  } else {
    rawSanction = Math.round(taxPayable * 0.1);
    explanation = 'Art. 644 E.T.: 10% sobre el mayor impuesto liquidado en corrección voluntaria.';
  }

  const effectiveFactor =
    input.scenario === 'omision_no_declarar'
      ? 1
      : input.art640Factor ?? (input.art640ReductionEligible ? 0.5 : 1);
  const reduced = Math.round(rawSanction * effectiveFactor);

  const finalSanctionCop = Math.max(minSanctionCop, reduced);
  const minimumSanctionApplied =
    finalSanctionCop === minSanctionCop && reduced < minSanctionCop;

  const dailyRate = Math.max(0, input.annualInterestRatePct) / 100 / 365;
  const moratoriumInterestCop =
    taxPayable > 0 && days > 0 ? Math.round(taxPayable * dailyRate * days) : 0;

  return {
    monthsOrFractionLate,
    baseSanctionCop: rawSanction,
    minimumSanctionApplied,
    minimumSanctionUsedCop: minSanctionCop,
    finalSanctionCop,
    moratoriumInterestCop,
    totalEstimatedCostCop: finalSanctionCop + moratoriumInterestCop,
    riskLevel:
      input.scenario === 'omision_no_declarar' || days > 30 ? 'rojo' : 'amarillo',
    explanation:
      explanation +
      (minimumSanctionApplied
        ? ` Se aplica Sanción Mínima Art. 639 E.T. de ${minSanctionUvtLabel} UVT ($${minSanctionCop.toLocaleString('es-CO')} COP — año ${displayYear}).`
        : ''),
  };
}

