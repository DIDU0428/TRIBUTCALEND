export type TaxYearPresetId = 'AG2025' | 'AG2026' | 'AG2027_LEY2277' | 'AG2027_REFORMA';

export interface TaxYearConfig {
  id: TaxYearPresetId;
  label: string;
  uvt: number;
  statusNote: string;
  useRescate9Bracket?: boolean;
  topeDeclararIngresosUvt: number;
  topeDeclararPatrimonioUvt: number;
  limiteGlobalPct: number;
  limiteGlobalUvt: number;
  exenta25Uvt: number;
  viviendaUvt: number;
  icetexUvt: number;
  medicinaPrepagadaUvt: number;
  dependienteLaboralMaxUvt: number;
  afcFvpMaxPct: number;
  afcFvpMaxUvt: number;
  dependienteExtraUvt: number;
  facturaElectronicaUvt: number;
  sancionMinimaUvt: number;
  adminNotes: string;
}

const BASE = {
  limiteGlobalPct: 0.4, viviendaUvt: 1200, icetexUvt: 100, medicinaPrepagadaUvt: 192,
  dependienteLaboralMaxUvt: 384, afcFvpMaxPct: 0.3, afcFvpMaxUvt: 3800,
  facturaElectronicaUvt: 240, sancionMinimaUvt: 10, topeDeclararPatrimonioUvt: 4500, adminNotes: '',
};

export const TAX_YEAR_PRESETS: Record<TaxYearPresetId, TaxYearConfig> = {
  AG2025: { ...BASE, id: 'AG2025', label: 'AG 2025 (Res. DIAN 000193)', uvt: 49799, statusNote: 'Ley 2277 vigente AG2025', topeDeclararIngresosUvt: 1400, limiteGlobalUvt: 1340, exenta25Uvt: 790, dependienteExtraUvt: 72 },
  AG2026: { ...BASE, id: 'AG2026', label: 'AG 2026 (Res. DIAN 000238)', uvt: 52374, statusNote: 'Ley 2277 vigente AG2026', topeDeclararIngresosUvt: 1400, limiteGlobalUvt: 1340, exenta25Uvt: 790, dependienteExtraUvt: 72 },
  AG2027_LEY2277: { ...BASE, id: 'AG2027_LEY2277', label: 'AG 2027 (Ley 2277)', uvt: 55673, statusNote: 'UVT proyecto [VERIFICAR CON DIAN / TEXTO OFICIAL]', topeDeclararIngresosUvt: 1400, limiteGlobalUvt: 1340, exenta25Uvt: 790, dependienteExtraUvt: 72 },
  AG2027_REFORMA: { ...BASE, id: 'AG2027_REFORMA', label: 'AG 2027 (Ley de Rescate Fiscal)', uvt: 55673, statusNote: 'Congreso 21 dic 2026 — pendiente sanción [VERIFICAR CON DIAN / TEXTO OFICIAL]', useRescate9Bracket: true, topeDeclararIngresosUvt: 1040, limiteGlobalUvt: 1180, exenta25Uvt: 630, dependienteExtraUvt: 40 },
};

export const PLANNER_CONFIG_KEY = 'tc_tax_planner_config_v2';
export const PLANNER_KB_KEY = 'tc_tax_planner_kb_v1';
export interface PlannerKbDoc { id: string; title: string; content: string; updatedAt: string; }

export function loadTaxPlannerConfig(): TaxYearConfig {
  try {
    const raw = localStorage.getItem(PLANNER_CONFIG_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<TaxYearConfig>;
      const base = TAX_YEAR_PRESETS[p.id || 'AG2027_REFORMA'] || TAX_YEAR_PRESETS.AG2027_REFORMA;
      return { ...base, ...p };
    }
  } catch {}
  return TAX_YEAR_PRESETS.AG2027_REFORMA;
}
export function saveTaxPlannerConfig(cfg: TaxYearConfig) { try { localStorage.setItem(PLANNER_CONFIG_KEY, JSON.stringify(cfg)); } catch {} }
export function loadPlannerKb(): PlannerKbDoc[] { try { return JSON.parse(localStorage.getItem(PLANNER_KB_KEY) || '[]'); } catch { return []; } }
export function savePlannerKb(docs: PlannerKbDoc[]) { try { localStorage.setItem(PLANNER_KB_KEY, JSON.stringify(docs)); } catch {} }

export const round1000 = (n: number) => Math.round(Math.max(0, n) / 1000) * 1000;
export const formatCOP = (n: number) => new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(Math.round(n));

export function taxArt241Cop(baseCop: number, uvt: number, useRescate9 = false): number {
  if (baseCop <= 0 || uvt <= 0) return 0;
  const u = baseCop / uvt;
  let t = 0;
  if (useRescate9) {
    if (u <= 720) t = 0;
    else if (u <= 1090) t = (u - 720) * 0.09;
    else if (u <= 1700) t = (u - 1090) * 0.19 + 33.3;
    else if (u <= 4100) t = (u - 1700) * 0.28 + 149.3;
    else if (u <= 8670) t = (u - 4100) * 0.33 + 821.3;
    else if (u <= 18970) t = (u - 8670) * 0.35 + 2329.4;
    else if (u <= 31000) t = (u - 18970) * 0.37 + 5934.4;
    else t = (u - 31000) * 0.39 + 10385.5;
  } else {
    if (u <= 1090) t = 0;
    else if (u <= 1700) t = (u - 1090) * 0.19;
    else if (u <= 4100) t = (u - 1700) * 0.28 + 116;
    else if (u <= 8670) t = (u - 4100) * 0.33 + 788;
    else if (u <= 18970) t = (u - 8670) * 0.35 + 2296;
    else if (u <= 31000) t = (u - 18970) * 0.37 + 5901;
    else t = (u - 31000) * 0.39 + 10352;
  }
  return round1000(t * uvt);
}

export type ProfileType = 'asalariado' | 'independiente' | 'rentista';

export interface TaxPlanInput {
  profile: ProfileType;
  ingresosBrutos: number;
  incrngo: number;
  numDependientes: number; // hasta 5 (1ro Art. 387 + hasta 4 Art. 336 num. 3)
  interesesVivienda: number;
  interesesIcetex: number;
  medicinaPrepagada: number;
  gmfAnual: number;
  afcFvp: number;
  comprasFacturaElectronica: number;
  donacionesRte: number;
  patrimonioBruto: number;
  aplicaExenta25: boolean;
}

export interface StrategyAction {
  priority: 'alta' | 'media' | 'optima';
  zone: 'dentro_40' | 'fuera_40' | 'descuento';
  art: string;
  title: string;
  detail: string;
  potentialCop: number;
}

export interface TaxPlanResult {
  obligadoDeclarar: boolean;
  rentaLiquidaDepurada: number;
  cupoGlobal40: number;
  exenta25Calculada: number;
  viviendaAceptada: number;
  icetexAceptado: number;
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
  descuentoDonaciones: number;
  impuestoSinPlaneacion: number;
  impuestoConPlaneacion: number;
  baseConPlaneacion: number;
  ahorroCop: number;
  ahorroPct: number;
  tasaEfectivaAntes: number;
  tasaEfectivaDespues: number;
  actions: StrategyAction[];
}

export function calculateTaxPlan(inp: TaxPlanInput, cfg: TaxYearConfig): TaxPlanResult {
  const uvt = cfg.uvt;
  const ing = Math.max(0, inp.ingresosBrutos);
  const incrngo = Math.min(ing, Math.max(0, inp.incrngo));
  const depurada = Math.max(0, ing - incrngo);
  const obligadoDeclarar = ing >= cfg.topeDeclararIngresosUvt * uvt || inp.patrimonioBruto > cfg.topeDeclararPatrimonioUvt * uvt;

  const cupoGlobal40 = Math.min(Math.round(depurada * cfg.limiteGlobalPct), cfg.limiteGlobalUvt * uvt);
  const viviendaAceptada = Math.min(Math.max(0, inp.interesesVivienda), cfg.viviendaUvt * uvt);
  const icetexAceptado = Math.min(Math.max(0, inp.interesesIcetex), cfg.icetexUvt * uvt);
  const saludAceptada = Math.min(Math.max(0, inp.medicinaPrepagada), cfg.medicinaPrepagadaUvt * uvt);
  const depLaboralAceptado = inp.numDependientes >= 1 && inp.profile !== 'rentista'
    ? Math.min(Math.round(ing * 0.1), cfg.dependienteLaboralMaxUvt * uvt) : 0;
  const gmf50Aceptado = Math.round(Math.max(0, inp.gmfAnual) * 0.5);
  const afcFvpAceptado = Math.min(Math.max(0, inp.afcFvp), Math.round(ing * cfg.afcFvpMaxPct), cfg.afcFvpMaxUvt * uvt);

  const otrosDentro = viviendaAceptada + icetexAceptado + saludAceptada + depLaboralAceptado + gmf50Aceptado + afcFvpAceptado;
  const exenta25Calculada = inp.aplicaExenta25 ? Math.min(Math.round(Math.max(0, depurada - otrosDentro) * 0.25), cfg.exenta25Uvt * uvt) : 0;

  const sumaDentroAntesTope = otrosDentro + exenta25Calculada;
  const beneficiosDentroAplicados = Math.min(sumaDentroAntesTope, cupoGlobal40);
  const excesoPerdidoDentro = Math.max(0, sumaDentroAntesTope - cupoGlobal40);
  const cupoDisponibleDentro = Math.max(0, cupoGlobal40 - beneficiosDentroAplicados);
  const cupoUsadoPct = cupoGlobal40 > 0 ? Math.min(100, Math.round((beneficiosDentroAplicados / cupoGlobal40) * 100)) : 0;

  // Regla Decreto 2231/2025 + Concepto DIAN 416/2025: 1ro en Art. 387, hasta 4 adicionales distintos en Art. 336 num. 3 (solo renta laboral)
  const extraCount = inp.profile === 'asalariado' ? Math.min(4, Math.max(0, inp.numDependientes - 1)) : 0;
  const dependientesExtra = extraCount * cfg.dependienteExtraUvt * uvt;
  const facturaElec1Pct = Math.min(Math.round(Math.max(0, inp.comprasFacturaElectronica) * 0.01), cfg.facturaElectronicaUvt * uvt);
  const beneficiosFueraTotal = dependientesExtra + facturaElec1Pct;

  const exenta25Base = inp.aplicaExenta25 ? Math.min(Math.round(depurada * 0.25), cfg.exenta25Uvt * uvt) : 0;
  const baseSin = Math.max(0, depurada - Math.min(exenta25Base, cupoGlobal40));
  const impuestoSinPlaneacion = taxArt241Cop(baseSin, uvt, cfg.useRescate9Bracket);

  const baseConPlaneacion = Math.max(0, depurada - beneficiosDentroAplicados - beneficiosFueraTotal);
  const impAntesDesc = taxArt241Cop(baseConPlaneacion, uvt, cfg.useRescate9Bracket);
  const descuentoDonaciones = Math.min(round1000(Math.max(0, inp.donacionesRte) * 0.25), round1000(impAntesDesc * 0.25));
  const impuestoConPlaneacion = Math.max(0, impAntesDesc - descuentoDonaciones);

  const ahorroCop = Math.max(0, impuestoSinPlaneacion - impuestoConPlaneacion);
  const ahorroPct = impuestoSinPlaneacion > 0 ? Math.round((ahorroCop / impuestoSinPlaneacion) * 100) : 0;

  const actions: StrategyAction[] = [];
  if (facturaElec1Pct < cfg.facturaElectronicaUvt * uvt) {
    const gap = cfg.facturaElectronicaUvt * uvt - facturaElec1Pct;
    actions.push({ priority: 'alta', zone: 'fuera_40', art: 'Art. 336 num. 5 ET', title: 'Exige factura electrónica bancarizada (1%)', detail: 'Suma POR FUERA del 40%. Te quedan ' + formatCOP(gap) + ' de cupo extra.', potentialCop: gap });
  }
  if (inp.profile === 'asalariado' && extraCount < 4) {
    actions.push({ priority: 'alta', zone: 'fuera_40', art: 'Art. 336 num. 3 ET / Dto. 2231', title: 'Certifica dependientes adicionales (máx. 4 extra)', detail: 'Cada dependiente adicional al 1.º resta ' + cfg.dependienteExtraUvt + ' UVT (' + formatCOP(cfg.dependienteExtraUvt * uvt) + ') por fuera del límite.', potentialCop: cfg.dependienteExtraUvt * uvt });
  }
  if (cupoDisponibleDentro > 0) {
    actions.push({ priority: 'media', zone: 'dentro_40', art: 'Art. 119 / 126-1 / 387 ET', title: 'Llena tu cupo disponible dentro del 40%', detail: 'Tienes ' + formatCOP(cupoDisponibleDentro) + ' libres: prioriza salud prepagada, vivienda, ICETEX o AFC/FVP.', potentialCop: cupoDisponibleDentro });
  }
  if (impAntesDesc > 0 && descuentoDonaciones < round1000(impAntesDesc * 0.25)) {
    actions.push({ priority: 'media', zone: 'descuento', art: 'Art. 257 / 258 ET', title: 'Donaciones RTE (descuento directo del impuesto)', detail: 'Resta 25% de lo donado directo del impuesto, hasta el 25% del impuesto a cargo.', potentialCop: round1000(impAntesDesc * 0.25) - descuentoDonaciones });
  }
  if (excesoPerdidoDentro > 0) {
    actions.push({ priority: 'optima', zone: 'dentro_40', art: 'Art. 336 ET', title: 'Tope global superado: detén aportes limitados', detail: 'Exceso no deducible: ' + formatCOP(excesoPerdidoDentro) + '. Enfócate en 1% FE, dependientes extra y descuentos.', potentialCop: 0 });
  }

  return {
    obligadoDeclarar, rentaLiquidaDepurada: depurada, cupoGlobal40, exenta25Calculada,
    viviendaAceptada, icetexAceptado, saludAceptada, depLaboralAceptado, gmf50Aceptado, afcFvpAceptado,
    sumaDentroAntesTope, beneficiosDentroAplicados, excesoPerdidoDentro, cupoDisponibleDentro, cupoUsadoPct,
    dependientesExtra, facturaElec1Pct, beneficiosFueraTotal, descuentoDonaciones,
    impuestoSinPlaneacion, impuestoConPlaneacion, baseConPlaneacion, ahorroCop, ahorroPct,
    tasaEfectivaAntes: ing > 0 ? Number(((impuestoSinPlaneacion / ing) * 100).toFixed(1)) : 0,
    tasaEfectivaDespues: ing > 0 ? Number(((impuestoConPlaneacion / ing) * 100).toFixed(1)) : 0,
    actions,
  };
}