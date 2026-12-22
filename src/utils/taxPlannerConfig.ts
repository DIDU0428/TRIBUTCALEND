export type TaxYearPresetId = 'AG2025' | 'AG2026' | 'AG2027_LEY2277' | 'AG2027_REFORMA';

export interface TaxYearConfig {
  id: TaxYearPresetId;
  label: string;
  uvt: number;
  statusNote: string;
  topeDeclararIngresosUvt: number;
  topeDeclararPatrimonioUvt: number;
  limiteGlobalPct: number;
  limiteGlobalUvt: number;
  exenta25Uvt: number;
  viviendaUvt: number;
  medicinaPrepagadaUvt: number;
  dependienteLaboralMaxUvt: number;
  afcFvpMaxPct: number;
  afcFvpMaxUvt: number;
  dependienteExtraUvt: number;
  facturaElectronicaUvt: number;
  sancionMinimaUvt: number;
  adminNotes: string;
}

export const TAX_YEAR_PRESETS: Record<TaxYearPresetId, TaxYearConfig> = {
  AG2025: {
    id: 'AG2025',
    label: 'AG 2025 (Res. DIAN 000193)',
    uvt: 49799,
    statusNote: 'Vigente / Guía Contadia AG2025',
    topeDeclararIngresosUvt: 1400,
    topeDeclararPatrimonioUvt: 4500,
    limiteGlobalPct: 0.4,
    limiteGlobalUvt: 1340,
    exenta25Uvt: 790,
    viviendaUvt: 1200,
    medicinaPrepagadaUvt: 192,
    dependienteLaboralMaxUvt: 384,
    afcFvpMaxPct: 0.3,
    afcFvpMaxUvt: 3800,
    dependienteExtraUvt: 72,
    facturaElectronicaUvt: 240,
    sancionMinimaUvt: 10,
    adminNotes: '',
  },
  AG2026: {
    id: 'AG2026',
    label: 'AG 2026 (Res. DIAN 000238)',
    uvt: 52374,
    statusNote: 'Vigente',
    topeDeclararIngresosUvt: 1400,
    topeDeclararPatrimonioUvt: 4500,
    limiteGlobalPct: 0.4,
    limiteGlobalUvt: 1340,
    exenta25Uvt: 790,
    viviendaUvt: 1200,
    medicinaPrepagadaUvt: 192,
    dependienteLaboralMaxUvt: 384,
    afcFvpMaxPct: 0.3,
    afcFvpMaxUvt: 3800,
    dependienteExtraUvt: 72,
    facturaElectronicaUvt: 240,
    sancionMinimaUvt: 10,
    adminNotes: '',
  },
  AG2027_LEY2277: {
    id: 'AG2027_LEY2277',
    label: 'AG 2027 (UVT proyecto + Ley 2277)',
    uvt: 55673,
    statusNote: 'UVT pendiente resolución definitiva',
    topeDeclararIngresosUvt: 1400,
    topeDeclararPatrimonioUvt: 4500,
    limiteGlobalPct: 0.4,
    limiteGlobalUvt: 1340,
    exenta25Uvt: 790,
    viviendaUvt: 1200,
    medicinaPrepagadaUvt: 192,
    dependienteLaboralMaxUvt: 384,
    afcFvpMaxPct: 0.3,
    afcFvpMaxUvt: 3800,
    dependienteExtraUvt: 72,
    facturaElectronicaUvt: 240,
    sancionMinimaUvt: 10,
    adminNotes: '',
  },
  AG2027_REFORMA: {
    id: 'AG2027_REFORMA',
    label: 'AG 2027 (Reforma dic 2026)',
    uvt: 55673,
    statusNote: 'Pendiente sanción presidencial y res. UVT',
    topeDeclararIngresosUvt: 1040,
    topeDeclararPatrimonioUvt: 4500,
    limiteGlobalPct: 0.4,
    limiteGlobalUvt: 1180,
    exenta25Uvt: 630,
    viviendaUvt: 1200,
    medicinaPrepagadaUvt: 192,
    dependienteLaboralMaxUvt: 384,
    afcFvpMaxPct: 0.3,
    afcFvpMaxUvt: 3800,
    dependienteExtraUvt: 40,
    facturaElectronicaUvt: 240,
    sancionMinimaUvt: 10,
    adminNotes: '',
  },
};

export const PLANNER_CONFIG_KEY = 'tc_tax_planner_config_v1';
export const PLANNER_KB_KEY = 'tc_tax_planner_kb_v1';

export interface PlannerKbDoc { id: string; title: string; content: string; updatedAt: string; }

export function loadTaxPlannerConfig(): TaxYearConfig {
  try {
    const raw = localStorage.getItem(PLANNER_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<TaxYearConfig>;
      const base = TAX_YEAR_PRESETS[parsed.id || 'AG2027_LEY2277'] || TAX_YEAR_PRESETS.AG2027_LEY2277;
      return { ...base, ...parsed };
    }
  } catch {}
  return TAX_YEAR_PRESETS.AG2027_LEY2277;
}

export function saveTaxPlannerConfig(cfg: TaxYearConfig): void {
  try { localStorage.setItem(PLANNER_CONFIG_KEY, JSON.stringify(cfg)); } catch {}
}

export function loadPlannerKb(): PlannerKbDoc[] {
  try {
    const raw = localStorage.getItem(PLANNER_KB_KEY);
    if (raw) return JSON.parse(raw) as PlannerKbDoc[];
  } catch {}
  return [];
}

export function savePlannerKb(docs: PlannerKbDoc[]): void {
  try { localStorage.setItem(PLANNER_KB_KEY, JSON.stringify(docs)); } catch {}
}

export const round1000 = (n: number) => Math.round(Math.max(0, n) / 1000) * 1000;
export const formatCOP = (n: number) =>
  new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(Math.round(n));

export function taxArt241Cop(rentaGravableCop: number, uvt: number): number {
  if (rentaGravableCop <= 0 || uvt <= 0) return 0;
  const u = rentaGravableCop / uvt;
  let taxUvt = 0;
  if (u <= 1090) taxUvt = 0;
  else if (u <= 1700) taxUvt = (u - 1090) * 0.19;
  else if (u <= 4100) taxUvt = (u - 1700) * 0.28 + 116;
  else if (u <= 8670) taxUvt = (u - 4100) * 0.33 + 788;
  else if (u <= 18970) taxUvt = (u - 8670) * 0.35 + 2296;
  else if (u <= 31000) taxUvt = (u - 18970) * 0.37 + 5901;
  else taxUvt = (u - 31000) * 0.39 + 10352;
  return round1000(taxUvt * uvt);
}

export type ProfileType = 'asalariado' | 'independiente' | 'rentista';

export interface TaxPlanInput {
  profile: ProfileType;
  ingresosBrutos: number;
  incrngo: number;
  numDependientes: number;
  interesesVivienda: number;
  medicinaPrepagada: number;
  gmfAnual: number;
  afcFvp: number;
  comprasFacturaElectronica: number;
  patrimonioBruto: number;
  aplicaExenta25: boolean;
}

export interface StrategyAction {
  priority: 'alta' | 'media' | 'optima';
  zone: 'dentro_40' | 'fuera_40';
  title: string;
  detail: string;
  potentialCop: number;
}

export interface TaxPlanResult {
  obligadoDeclarar: boolean;
  rentaLiquidaDepurada: number;
  cupoGlobal40: number;
  cupoGlobal40Pct: number;
  cupoGlobalTopeUvtCop: number;
  exenta25Calculada: number;
  viviendaAceptada: number;
  saludAceptada: number;
  depLaboralAceptado: number;
  gmf50Aceptado: number;
  afcFvpAceptado: number;
  sumaDentroAntesTope: number;
  beneficiosDentroAplicados: number;
  excesoPerdidoDentro: number;
  cupoDisponibleDentro: number;
  cupoUsadoPct: number;
  dependientesExtra: number;
  facturaElec1Pct: number;
  beneficiosFueraTotal: number;
  baseSinPlaneacion: number;
  impuestoSinPlaneacion: number;
  baseConPlaneacion: number;
  impuestoConPlaneacion: number;
  ahorroCop: number;
  ahorroPct: number;
  tasaEfectivaAntes: number;
  tasaEfectivaDespues: number;
  actions: StrategyAction[];
}

export function calculateTaxPlan(inp: TaxPlanInput, cfg: TaxYearConfig): TaxPlanResult {
  const uvt = cfg.uvt;
  const ingresos = Math.max(0, inp.ingresosBrutos);
  const incrngo = Math.min(ingresos, Math.max(0, inp.incrngo));
  const depurada = Math.max(0, ingresos - incrngo);

  const obligadoDeclarar =
    ingresos >= cfg.topeDeclararIngresosUvt * uvt ||
    inp.patrimonioBruto > cfg.topeDeclararPatrimonioUvt * uvt;

  const cupoGlobal40Pct = Math.round(depurada * cfg.limiteGlobalPct);
  const cupoGlobalTopeUvtCop = cfg.limiteGlobalUvt * uvt;
  const cupoGlobal40 = Math.min(cupoGlobal40Pct, cupoGlobalTopeUvtCop);

  const viviendaAceptada = Math.min(Math.max(0, inp.interesesVivienda), cfg.viviendaUvt * uvt);
  const saludAceptada = Math.min(Math.max(0, inp.medicinaPrepagada), cfg.medicinaPrepagadaUvt * uvt);
  const depLaboralAceptado =
    inp.numDependientes > 0
      ? Math.min(Math.round(ingresos * 0.1), cfg.dependienteLaboralMaxUvt * uvt)
      : 0;
  const gmf50Aceptado = Math.round(Math.max(0, inp.gmfAnual) * 0.5);
  const afcFvpAceptado = Math.min(
    Math.max(0, inp.afcFvp),
    Math.round(ingresos * cfg.afcFvpMaxPct),
    cfg.afcFvpMaxUvt * uvt
  );

  const otrosDentro = viviendaAceptada + saludAceptada + depLaboralAceptado + gmf50Aceptado + afcFvpAceptado;
  const base25 = Math.max(0, depurada - otrosDentro);
  const exenta25Calculada = inp.aplicaExenta25
    ? Math.min(Math.round(base25 * 0.25), cfg.exenta25Uvt * uvt)
    : 0;

  const sumaDentroAntesTope = otrosDentro + exenta25Calculada;
  const beneficiosDentroAplicados = Math.min(sumaDentroAntesTope, cupoGlobal40);
  const excesoPerdidoDentro = Math.max(0, sumaDentroAntesTope - cupoGlobal40);
  const cupoDisponibleDentro = Math.max(0, cupoGlobal40 - beneficiosDentroAplicados);
  const cupoUsadoPct = cupoGlobal40 > 0 ? Math.min(100, Math.round((beneficiosDentroAplicados / cupoGlobal40) * 100)) : 0;

  const nDep = Math.min(4, Math.max(0, Math.floor(inp.numDependientes)));
  const dependientesExtra = nDep * cfg.dependienteExtraUvt * uvt;
  const facturaElec1Pct = Math.min(
    Math.round(Math.max(0, inp.comprasFacturaElectronica) * 0.01),
    cfg.facturaElectronicaUvt * uvt
  );
  const beneficiosFueraTotal = dependientesExtra + facturaElec1Pct;

  const exenta25SinPlan = inp.aplicaExenta25
    ? Math.min(Math.round(depurada * 0.25), cfg.exenta25Uvt * uvt)
    : 0;
  const baseSinPlaneacion = Math.max(0, depurada - Math.min(exenta25SinPlan, cupoGlobal40));
  const impuestoSinPlaneacion = taxArt241Cop(baseSinPlaneacion, uvt);

  const baseConPlaneacion = Math.max(0, depurada - beneficiosDentroAplicados - beneficiosFueraTotal);
  const impuestoConPlaneacion = taxArt241Cop(baseConPlaneacion, uvt);

  const ahorroCop = Math.max(0, impuestoSinPlaneacion - impuestoConPlaneacion);
  const ahorroPct = impuestoSinPlaneacion > 0 ? Math.round((ahorroCop / impuestoSinPlaneacion) * 100) : 0;
  const tasaEfectivaAntes = ingresos > 0 ? Number(((impuestoSinPlaneacion / ingresos) * 100).toFixed(1)) : 0;
  const tasaEfectivaDespues = ingresos > 0 ? Number(((impuestoConPlaneacion / ingresos) * 100).toFixed(1)) : 0;

  const actions: StrategyAction[] = [];
  if (facturaElec1Pct < cfg.facturaElectronicaUvt * uvt) {
    const gap = cfg.facturaElectronicaUvt * uvt - facturaElec1Pct;
    actions.push({
      priority: 'alta',
      zone: 'fuera_40',
      title: 'Exige factura electrónica con pago bancarizado',
      detail: 'El 1% suma POR FUERA del 40%. Te quedan ' + formatCOP(gap) + ' de cupo fiscal adicional.',
      potentialCop: gap,
    });
  }
  if (nDep < 4 && inp.numDependientes >= 0) {
    actions.push({
      priority: 'alta',
      zone: 'fuera_40',
      title: 'Documenta dependientes económicos (Art. 336 num. 3)',
      detail: 'Cada dependiente certificado (máx. 4) resta ' + cfg.dependienteExtraUvt + ' UVT (' + formatCOP(cfg.dependienteExtraUvt * uvt) + ') por fuera del límite.',
      potentialCop: cfg.dependienteExtraUvt * uvt,
    });
  }
  if (cupoDisponibleDentro > 0) {
    actions.push({
      priority: 'media',
      zone: 'dentro_40',
      title: 'Aprovecha tu cupo disponible dentro del 40%',
      detail: 'Aún tienes ' + formatCOP(cupoDisponibleDentro) + ' de espacio. Prioriza medicina prepagada, intereses de vivienda o aportes AFC/FVP.',
      potentialCop: cupoDisponibleDentro,
    });
  }
  if (excesoPerdidoDentro > 0) {
    actions.push({
      priority: 'optima',
      zone: 'dentro_40',
      title: '¡Tope del 40% superado! No compres más beneficios limitados',
      detail: 'Tienes ' + formatCOP(excesoPerdidoDentro) + ' en exceso no deducible. Concentra tus aportes en el 1% de factura electrónica y dependientes adicionales.',
      potentialCop: 0,
    });
  }

  return {
    obligadoDeclarar,
    rentaLiquidaDepurada: depurada,
    cupoGlobal40,
    cupoGlobal40Pct,
    cupoGlobalTopeUvtCop,
    exenta25Calculada,
    viviendaAceptada,
    saludAceptada,
    depLaboralAceptado,
    gmf50Aceptado,
    afcFvpAceptado,
    sumaDentroAntesTope,
    beneficiosDentroAplicados,
    excesoPerdidoDentro,
    cupoDisponibleDentro,
    cupoUsadoPct,
    dependientesExtra,
    facturaElec1Pct,
    beneficiosFueraTotal,
    baseSinPlaneacion,
    impuestoSinPlaneacion,
    baseConPlaneacion,
    impuestoConPlaneacion,
    ahorroCop,
    ahorroPct,
    tasaEfectivaAntes,
    tasaEfectivaDespues,
    actions,
  };
}