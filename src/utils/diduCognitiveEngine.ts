import { estimateArt641Extemporaneity, formatCOP } from './taxEngine';
import {
  calculateArt241TaxCop,
  TAX_UVT_SANCTION_PARAMS,
  UVT_2025,
  UVT_2026,
  UVT_2027_PROJ,
} from './taxIntelligence2025';
import type {
  AiKnowledgeEntry,
  AiTaxDiagnosisResult,
  FiscalProfile,
  TaxYear,
} from '../types';

export const DIDU_TAXPAYER_PROFILES = [
  'Asalariado',
  'Independiente / Prestador de Servicios',
  'Pensionado',
  'Rentista de Capital',
  'Comerciante',
  'Fuerzas Armadas / Policía',
  'Profesor Universitario',
  'Colombiano en el Exterior',
  'Extranjero en Colombia',
] as const;

export type DiduTaxpayerProfileName = (typeof DIDU_TAXPAYER_PROFILES)[number];

export interface DiduChatOutput {
  reply: string;
  title?: string;
  normRefs?: string[];
  savingsTip?: string;
  supportDoc?: string;
  escalateToAccountant?: boolean;
  escalationSummary?: string;
  followUpSuggestions: string[];
  engineUsed: 'native_contadia' | 'external_api_with_fallback';
}

function getUvtForTaxYear(taxYear: TaxYear, override?: number): number {
  if (override && override > 0) return override;
  if (taxYear >= 2027) return UVT_2027_PROJ;
  if (taxYear === 2026) return UVT_2026;
  return UVT_2025;
}

function detectEscalationNeeded(normalizedQuery: string, profileLabel: string): {
  needed: boolean;
  summary: string;
} {
  const triggers = [
    'emplazamiento',
    'requerimiento',
    'fiscalizacion',
    'auditoria',
    'revisar soporte',
    'revisar documentos',
    'corregir declaracion',
    'correccion',
    'varios anos',
    'descuadre',
    'comparacion patrimonial',
    'cripto',
    'exterior',
    'doble tributacion',
    'sucesion',
    'herencia',
    'contador',
    'cita',
    'urgente',
    'sancion alta',
    'elaborar',
    '220.000',
  ];
  const matched = triggers.some((t) => normalizedQuery.includes(t));
  if (!matched) return { needed: false, summary: '' };

  return {
    needed: true,
    summary: `Caso escalado desde DIDU (${profileLabel}): "${normalizedQuery.slice(0, 140)}". Puedes contratar la Elaboración Completa de tu Declaración de Renta ($220.000 COP con Contador Público Certificado en TRIBUTCALEND y entrega en 24h) o agendar Cita Única.`,
  };
}

function findBestKnowledgeMatches(
  normalizedQuery: string,
  knowledgeBase: Pick<AiKnowledgeEntry, 'title' | 'legalReference' | 'summary'>[]
): Pick<AiKnowledgeEntry, 'title' | 'legalReference' | 'summary'>[] {
  if (!Array.isArray(knowledgeBase) || knowledgeBase.length === 0) return [];
  const words = normalizedQuery
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3);
  if (words.length === 0) return knowledgeBase.slice(0, 2);

  return knowledgeBase
    .map((entry) => {
      const hay = `${entry.title} ${entry.legalReference} ${entry.summary}`
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      const score = words.reduce((acc, w) => (hay.includes(w) ? acc + 1 : acc), 0);
      return { entry, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((x) => x.entry);
}

export function runDiduCognitiveChat(params: {
  message: string;
  profileLabel?: string;
  fiscalProfile: FiscalProfile;
  taxYear: TaxYear;
  uvtValueOverride?: number;
  dueDateStr?: string;
  knowledgeBase?: Pick<AiKnowledgeEntry, 'title' | 'legalReference' | 'summary'>[];
}): DiduChatOutput {
  const {
    message,
    profileLabel = 'Asalariado',
    fiscalProfile,
    taxYear,
    uvtValueOverride,
    dueDateStr,
    knowledgeBase = [],
  } = params;

  const rawNorm = message
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  const uvtYear = getUvtForTaxYear(taxYear, uvtValueOverride);
  const filingYear = taxYear + 1;
  const minSanctionYear =
    filingYear >= 2027
      ? TAX_UVT_SANCTION_PARAMS[2027].minSanctionCop
      : TAX_UVT_SANCTION_PARAMS[2026].minSanctionCop;
  const filingUvt =
    filingYear >= 2027
      ? TAX_UVT_SANCTION_PARAMS[2027].uvtValueCop
      : TAX_UVT_SANCTION_PARAMS[2026].uvtValueCop;

  const topePatrimonio = Math.round(4500 * uvtYear);
  const topeIngresos = Math.round(1400 * uvtYear);
  const cap40UvtCop = Math.round(1340 * uvtYear);
  const exenta25Cop = Math.round(790 * uvtYear);
  const factElec240Cop = Math.round(240 * uvtYear);
  const dep1Cop = Math.round(72 * uvtYear);
  const dep4Cop = Math.round(288 * uvtYear);

  const escalation = detectEscalationNeeded(rawNorm, profileLabel);
  const kbMatches = findBestKnowledgeMatches(rawNorm, knowledgeBase);
  const kbAddon =
    kbMatches.length > 0
      ? `\n\n• **Doctrina verificada en Base de Conocimiento TRIBUTCALEND (incl. normatividad PDF cargada):**\n${kbMatches
          .map((m) => `  - **${m.title}** (${m.legalReference}): ${m.summary}`)
          .join('\n')}`
      : '';

  const firstName =
    (fiscalProfile.fullName || '').trim().split(/\s+/)[0] || 'Contribuyente';

  // 1. Sanciones, extemporaneidad y Art. 640 ET
  if (
    rawNorm.includes('sancion') ||
    rawNorm.includes('640') ||
    rawNorm.includes('641') ||
    rawNorm.includes('extempor') ||
    rawNorm.includes('venci') ||
    rawNorm.includes('mora') ||
    rawNorm.includes('multa')
  ) {
    const sample = estimateArt641Extemporaneity({
      daysLate: 45,
      taxPayableCop: 3_000_000,
      filingYear,
    });
    return {
      title: 'Estrategia para Liquidar y Reducir Sanciones DIAN (Arts. 639, 640 y 641 ET)',
      reply: [
        `${firstName}, si presentas después de tu fecha límite${dueDateStr ? ` (${dueDateStr})` : ''}, la DIAN aplica el Art. 641 del E.T. antes de emplazamiento:`,
        `• Tarifa por mes o fracción de mes de retardo: 5% sobre el impuesto a cargo (sin exceder el 100%). Si tu declaración arroja $0 a pagar, aplica el 0,5% de los ingresos brutos (máximo el menor entre 5% ingresos, 2 veces el saldo a favor o 2.500 UVT).`,
        `• Sanción mínima irreducible (Art. 639 ET): 10 UVT = ${formatCOP(minSanctionYear)} en ${filingYear} (UVT ${formatCOP(filingUvt)}) · Proyección 2027: ${formatCOP(TAX_UVT_SANCTION_PARAMS[2027].minSanctionCop)}.`,
        `• Reducción por Principio de Favorabilidad / Lesividad (Art. 640 ET): Si en los últimos 2 años NO has cometido la misma conducta sancionable y subsanas voluntariamente antes de emplazamiento, puedes reducir la sanción calculada al 50% (o al 75% si fue en el último año). Nunca puede quedar por debajo de la sanción mínima (${formatCOP(minSanctionYear)}).`,
        `• Ejemplo orientativo (45 días / 2 meses con impuesto a cargo de $3.000.000): Sanción base = ${formatCOP(sample.finalSanctionCop)} → con reducción del 50% (Art. 640) queda en ${formatCOP(Math.max(minSanctionYear, Math.round(sample.finalSanctionCop * 0.5 / 1000) * 1000))}, más intereses moratorios diarios sobre el impuesto a cargo (Arts. 634-635 ET).`,
      ].join('\n') + kbAddon,
      normRefs: ['Art. 639 ET (10 UVT)', 'Art. 640 ET (Reducción 50%/75%)', 'Art. 641 ET (5%/mes)', 'Arts. 634-635 ET'],
      savingsTip: `Presentar voluntariamente antes de recibir Emplazamiento para Declarar evita que la tarifa suba del 5% al 10% mensual (Art. 642 ET) y preserva el descuento del 50% del Art. 640 ET.`,
      supportDoc: 'Borrador de Declaración de Renta con cálculo Art. 640 + recibo oficial de pago Formulario 490.',
      escalateToAccountant: true,
      escalationSummary:
        escalation.summary ||
        `Liquidación exacta de extemporaneidad (Art. 641) y verificación de requisitos de favorabilidad Art. 640 ET para reducir multa en ${filingYear}.`,
      followUpSuggestions: [
        '¿Qué pasa si mi declaración da saldo a favor o $0 a pagar?',
        '¿La sanción mínima de 10 UVT también se puede reducir con el Art. 640?',
        'Quiero agendar una Cita Urgente para presentar hoy mismo',
      ],
      engineUsed: 'native_contadia',
    };
  }

  // 2. Topes y obligación de declarar
  if (
    rawNorm.includes('tope') ||
    rawNorm.includes('obligad') ||
    rawNorm.includes('debo declarar') ||
    rawNorm.includes('consignacion') ||
    rawNorm.includes('patrimonio') ||
    rawNorm.includes('tarjeta')
  ) {
    return {
      title: `Topes Oficiales Renta Personas Naturales · AG ${taxYear}`,
      reply: [
        `${firstName}, según el Art. 592 y 594-3 del E.T. (UVT AG ${taxYear} = ${formatCOP(uvtYear)}), estás obligado a presentar tu Declaración de Renta Persona Natural (residente) si al 31 de diciembre de ${taxYear} cumpliste O superaste CUALQUIERA de estos 5 topes:`,
        `1. Patrimonio bruto superior a 4.500 UVT: ${formatCOP(topePatrimonio)}`,
        `2. Ingresos brutos iguales o superiores a 1.400 UVT: ${formatCOP(topeIngresos)}`,
        `3. Consumos con tarjeta de crédito ≥ 1.400 UVT: ${formatCOP(topeIngresos)}`,
        `4. Valor total de compras y consumos ≥ 1.400 UVT: ${formatCOP(topeIngresos)}`,
        `5. Valor total acumulado de consignaciones bancarias, depósitos o inversiones ≥ 1.400 UVT: ${formatCOP(topeIngresos)}`,
        `Importante: Superar un tope obliga a declarar, pero NO significa automáticamente que debas pagar impuesto (depende de tu Renta Líquida Gravable en la Tabla del Art. 241 E.T.: tarifa 0% hasta 1.090 UVT = ${formatCOP(Math.round(1090 * uvtYear))}).`,
        `Además, recuerda aplicar el Reajuste Fiscal (Decreto 0449/2026: 5,81%) o Art. 73 E.T. sobre inmuebles y verificar que tus deudas cuenten con documento de fecha cierta (Arts. 283 y 767 E.T.).`,
      ].join('\n') + kbAddon,
      normRefs: ['Arts. 592 y 594-3 ET', 'Decreto 0449/2026 (5,81%)', 'Arts. 283 y 767 ET'],
      savingsTip: `Declarar aun con $0 a pagar o saldo a favor cuando superaste consignaciones evita la sanción por no declarar del 20% (Art. 643 ET).`,
      supportDoc: 'Certificados bancarios a dic 31, extractos de tarjeta, impuesto predial y pagarés con fecha cierta.',
      escalateToAccountant: escalation.needed,
      escalationSummary: escalation.summary,
      followUpSuggestions: [
        '¿Qué documentos necesito para demostrar deudas con fecha cierta?',
        '¿Cómo me afectan las consignaciones de terceros o Nequi/Daviplata?',
        '¿Cómo bajar mi impuesto con dependientes y factura electrónica?',
      ],
      engineUsed: 'native_contadia',
    };
  }

  // 3. Dependientes, factura electrónica, prepagada, ICETEX, AFC, RAIS
  if (
    rawNorm.includes('dependiente') ||
    rawNorm.includes('factura') ||
    rawNorm.includes('deducc') ||
    rawNorm.includes('exenta') ||
    rawNorm.includes('prepagada') ||
    rawNorm.includes('hipoteca') ||
    rawNorm.includes('icetex') ||
    rawNorm.includes('afc') ||
    rawNorm.includes('fvp') ||
    rawNorm.includes('rais') ||
    rawNorm.includes('bajar') ||
    rawNorm.includes('ahorrar') ||
    rawNorm.includes('estrateg')
  ) {
    return {
      title: `Plan Legal de Optimización Fiscal · ${profileLabel} (AG ${taxYear})`,
      reply: [
        `${firstName}, en el Libro de Renta Personas Naturales (Ley 2277/2022, Decreto 2231/2025 y Ley 2388/2025) los beneficios legales se dividen en 3 niveles para no chocar con el límite del 40% / 1.340 UVT (${formatCOP(cap40UvtCop)}):`,
        `Nivel 1 · INCRNGO (Restan antes del límite): Aportes obligatorios a salud/pensión y aportes voluntarios a RAIS hasta el 25% del ingreso sin exceder 2.500 UVT (${formatCOP(Math.round(2500 * uvtYear))}).`,
        `Nivel 2 · Dentro del límite global 40% / 1.340 UVT (${formatCOP(cap40UvtCop)}):`,
        `• Renta exenta laboral 25% (Art. 206 Num. 10) hasta 790 UVT (${formatCOP(exenta25Cop)}), excluyendo cesantías.`,
        `• Dependiente tradicional Art. 387 (10% del ingreso bruto, máx. 384 UVT).`,
        `• Intereses de vivienda / leasing habitacional (hasta 1.200 UVT = ${formatCOP(Math.round(1200 * uvtYear))}).`,
        `• Medicina prepagada / seguros de salud (hasta 16 UVT/mes = 192 UVT/año = ${formatCOP(Math.round(192 * uvtYear))}).`,
        `• Intereses de crédito educativo ICETEX (hasta 100 UVT = ${formatCOP(Math.round(100 * uvtYear))}).`,
        `• 50% del GMF (4x1000) certificado y ahorros AFC / FVP (hasta 30% / 3.800 UVT).`,
        `Nivel 3 · FUERA del límite 40% / 1.340 UVT (Ahorro extra garantizado!):`,
        `• Dependientes Art. 336-5 E.T.: 72 UVT por cada dependiente (${formatCOP(dep1Cop)} c/u, hasta 4 = ${formatCOP(dep4Cop)}), SOLO sobre rentas de trabajo (Decreto 2231/2025) e incluyendo hijos estudiantes hasta 25 años (Ley 2388/2025).`,
        `• 1% de compras con Factura Electrónica pagadas por medio bancario (débito/crédito/transferencia) hasta 240 UVT (${formatCOP(factElec240Cop)}) — NO requiere relación de causalidad.`,
      ].join('\n') + kbAddon,
      normRefs: [
        'Art. 336 Num. 5 ET (1% FE)',
        'Ley 2388/2025 & Dec. 2231/2025',
        'Art. 119, 126-1, 206, 387 ET',
      ],
      savingsTip: `Solo aprovechar 1 dependiente del Art. 336-5 (${formatCOP(dep1Cop)}) + $30M en compras con Factura Electrónica ($300.000 de deducción directa) reduce tu base gravable fuera del techo del 40%.`,
      supportDoc:
        'Certificado de ingresos y retenciones (F220), certificado de prepagada/hipoteca/ICETEX, registro civil o certificado de estudios dependientes y relación de facturas electrónicas.',
      escalateToAccountant: escalation.needed,
      escalationSummary: escalation.summary,
      followUpSuggestions: [
        'Si soy independiente, ¿me conviene más costos y gastos o el 25% exento?',
        '¿Cómo optimizo mi perfil específico de ' + profileLabel + '?',
        '¿Qué errores con facturas electrónicas rechaza la DIAN?',
      ],
      engineUsed: 'native_contadia',
    };
  }

  // 4. Residencia Fiscal / Exterior / Extranjero / Residente vs No Residente
  if (
    rawNorm.includes('residen') ||
    rawNorm.includes('exterior') ||
    rawNorm.includes('extranjero') ||
    rawNorm.includes('183') ||
    rawNorm.includes('110') ||
    profileLabel.includes('Exterior') ||
    profileLabel.includes('Extranjero')
  ) {
    return {
      title: 'Análisis de Residencia Fiscal Art. 10 E.T. (Residente vs No Residente)',
      reply: [
        `${firstName}, según el Art. 10 del E.T., eres Residente Fiscal en Colombia si permaneces más de 183 días calendario (continuos o discontinuos) dentro de un periodo cualquiera de 365 días, O si siendo colombiano en el exterior cumples vínculos familiares/económicos (cónyuge o hijos dependientes residentes, o ≥50% de tus ingresos o activos están en Colombia y no acreditas residencia fiscal en otro país / jurisdicción no cooperante).`,
        `• Si eres Residente Fiscal: Presentas tu Declaración de Renta Persona Natural sobre renta y patrimonio mundial (con derecho a descuento tributario por impuestos pagados en el exterior Art. 254 E.T. y Convenios para Evitar la Doble Imposición - CDI).`,
        `• Si eres NO Residente Fiscal: Solo declaras ingresos y patrimonio de fuente nacional colombiana (tarifa general 35% si no quedaron cubiertos al 100% por retenciones de los Arts. 407 a 411 E.T.).`,
      ].join('\n') + kbAddon,
      normRefs: ['Art. 10 ET', 'Art. 254 ET', 'Residencia Fiscal PN'],
      savingsTip: `Acreditar el Certificado de Residencia Fiscal del país receptor ante la DIAN evita tributar en Colombia sobre ingresos obtenidos en el exterior.`,
      supportDoc: 'Certificado de movimientos migratorios, certificado de residencia fiscal apostillado y soportes de impuestos pagados en el exterior.',
      escalateToAccountant: true,
      escalationSummary:
        escalation.summary ||
        `Evaluación de permanencia Art. 10 ET, aplicación de CDI / descuento Art. 254 ET y régimen de Declaración de Renta para ${profileLabel}.`,
      followUpSuggestions: [
        '¿Cómo funciona la regla del 50% de patrimonio o ingresos en Colombia?',
        '¿Puedo descontar impuestos pagados en el extranjero (Art. 254 ET)?',
        'Solicitar revisión de mi caso con un Contador Certificado',
      ],
      engineUsed: 'native_contadia',
    };
  }

  // 5. Inversionista / Criptoactivos / Ganancias Ocasionales
  if (
    rawNorm.includes('cripto') ||
    rawNorm.includes('bitcoin') ||
    rawNorm.includes('dividendo') ||
    rawNorm.includes('inversion') ||
    rawNorm.includes('ganancia') ||
    rawNorm.includes('vivienda') ||
    rawNorm.includes('herencia') ||
    profileLabel.includes('Criptoactivos')
  ) {
    return {
      title: 'Criptoactivos, Dividendos y Ganancias Ocasionales (Concepto 1621/2025)',
      reply: [
        `${firstName}, estas son las reglas clave para inversiones y activos patrimoniales:`,
        `• Criptoactivos (Concepto DIAN 1621 de 2025): Se declaran en el patrimonio por su costo de adquisición (valor histórico de compra, no valor de mercado volatil a dic 31). Solo generan renta cuando se enajenan/venden o generan rendimientos (staking/intereses).`,
        `• Ganancias Ocasionales (Tarifa general 15%): Venta de activos fijos poseídos ≥ 2 años, herencias/legados/donaciones y loterías (20%). En venta de casa o apartamento de habitación poseído ≥ 2 años, aplica exención de las primeras 5.000 UVT (Art. 311-1 E.T. modificado por Ley 2277/2022) y porción de herencia/vivienda según rangos vigentes.`,
        `• Dividendos y Participaciones: Integran la base junto con la Cédula General en la Tabla del Art. 241 E.T., con descuento tributario del 19% sobre dividendos gravados que excedan 1.090 UVT (Art. 254-1 E.T.).`,
      ].join('\n') + kbAddon,
      normRefs: ['Concepto DIAN 1621/2025', 'Arts. 300-314 ET (15%)', 'Art. 254-1 ET'],
      savingsTip: `Declarar los criptoactivos y acciones por su costo de adquisición real documentado evita incrementos patrimoniales no justificados ni impuestos anticipados sobre valorizaciones no realizadas.`,
      supportDoc: 'Extractos de exchanges/brókers con fecha y costo de compra en COP, certificados de dividendos y escrituras públicas.',
      escalateToAccountant: true,
      escalationSummary:
        escalation.summary ||
        `Conciliación de portafolio, costo fiscal de criptoactivos (Concepto DIAN 1621/2025) y liquidación de ganancias ocasionales / dividendos.`,
      followUpSuggestions: [
        '¿Qué pasa si mis movimientos en exchanges superan 1.400 UVT?',
        '¿Cómo tributa la venta de un inmueble poseído más de 2 años?',
        'Quiero que un Contador revise mis extractos de inversión',
      ],
      engineUsed: 'native_contadia',
    };
  }

  // 6. Respuesta adaptada al perfil o perfiles combinados seleccionados (9 perfiles exactos)
  const profileStrategies: Record<string, { title: string; body: string; tip: string; doc: string; norm: string[] }> = {
    Asalariado: {
      title: `Estrategia Tributaria Óptima · Asalariado (AG ${taxYear})`,
      body: `Como **Asalariado**, tu base inicia con el Certificado de Ingresos y Retenciones (Formulario 220). Tus cesantías e intereses son renta exenta según los rangos del Art. 206 Num. 4 E.T. sin perder el tope de 790 UVT (${formatCOP(exenta25Cop)}) para el 25% laboral. Además, por ser rentas de trabajo, puedes restar **FUERA del techo del 40%** hasta 4 dependientes (72 UVT c/u = ${formatCOP(dep1Cop)} c/u) y el 1% de compras con Factura Electrónica bancarizada (máx. 240 UVT = ${formatCOP(factElec240Cop)}).`,
      tip: 'Aplica medicina prepagada (hasta 192 UVT/año), intereses de vivienda (1.200 UVT) e ICETEX (100 UVT) para maximizar tu saldo a favor y revisa tu Checklist Documentos (27 soportes) en TRIBUTCALEND.',
      doc: 'Formulario 220, certificado medicina prepagada, intereses hipoteca/ICETEX y soportes de dependientes.',
      norm: ['Art. 206 ET', 'Art. 336-5 ET', 'Ley 2388/2025'],
    },
    'Independiente / Prestador de Servicios': {
      title: `Estrategia Honorarios & Servicios · Independiente (AG ${taxYear})`,
      body: `Como **Independiente / Prestador de Servicios** (sin subcontratar ≥2 trabajadores por ≥90 días), compara en nuestra herramienta **Diagnóstico Integral por Perfil** (menú *Herramientas*) cuál escenario te favorece más: (A) imputar el **25% de renta exenta laboral** (hasta 790 UVT) + deducciones familiares, O (B) descontar **costos y gastos procedentes** (Art. 107 ET) bancarizados (Art. 771-5 ET) con Factura Electrónica o Documento Soporte.`,
      tip: 'Simula siempre ambos escenarios (25% exento vs Costos reales) en la pestaña Herramientas antes de presentar tu Declaración de Renta.',
      doc: 'Planillas PILA pagadas (INCRNGO), facturas electrónicas de costos/gastos y certificados de retención en la fuente.',
      norm: ['Art. 107 ET', 'Art. 336 ET', 'Art. 771-5 ET (Bancarización)'],
    },
    'Rentista de Capital': {
      title: `Optimización · Rentista de Capital (Arrendamientos / Intereses)`,
      body: `En **Rentas de Capital** puedes deducir costos y gastos procedentes vinculados directamente a tus inmuebles o inversiones (impuesto predial pagado, cuotas de administración a cargo del propietario, reparaciones necesarias y comisiones). Tus aportes a seguridad social (PILA sobre el 40% del ingreso neto) restan como INCRNGO, y el 50% del GMF + intereses de vivienda entran al límite del 40%/1.340 UVT.`,
      tip: 'En rendimientos financieros separa el componente inflacionario no gravado (decreto anual) certificado por tu banco.',
      doc: 'Contratos de arrendamiento, recibos de predial/administración, extractos bancarios con componente inflacionario.',
      norm: ['Art. 338-339 ET', 'Art. 38 ET (Componente inflacionario)'],
    },
    Pensionado: {
      title: `Protección Fiscal · Pensionado (AG ${taxYear})`,
      body: `Como **Pensionado**, tus mesadas de jubilación, invalidez, vejez y sobrevivientes están **EXENTAS hasta 1.000 UVT mensuales** (${formatCOP(Math.round(1000 * uvtYear))}/mes). Ojo: si recibiste ingresos adicionales por arrendamientos, honorarios o ventas, esos otros ingresos tributan en la Cédula General si superan 1.090 UVT netos.`,
      tip: 'Verifica en el certificado de tu fondo de pensiones que no te hayan practicado retención indebida si tu mesada es inferior a 1.000 UVT/mes.',
      doc: 'Certificado anual de mesadas pensionales, extractos bancarios a dic 31 y soportes de ingresos complementarios.',
      norm: ['Art. 206 Num. 5 ET (1.000 UVT/mes)', 'Art. 337 ET'],
    },
    Comerciante: {
      title: `Planeación Comercial · Comerciante Persona Natural`,
      body: `Como **Comerciante**, vigila los topes de ingresos y consignaciones del Art. 594-3 ET (1.400 UVT = ${formatCOP(topeIngresos)}). Cada compra de mercancía o gasto requiere Factura Electrónica o Documento Soporte en Adquisiciones con No Obligados (Res. 167/2021) y pago bancarizado (Art. 771-5 ET) para depurar correctamente tu renta en el Régimen Ordinario.`,
      tip: 'No mezcles consignaciones personales o familiares en tu cuenta comercial; la Exógena DIAN suma todos los depósitos bancarios.',
      doc: 'Facturas electrónicas de compra, relación de ingresos, extractos bancarios e inventario valorado a costo a dic 31.',
      norm: ['Art. 771-5 ET', 'Art. 107 ET', 'Art. 594-3 ET'],
    },
    'Fuerzas Armadas / Policía': {
      title: `Régimen Especial · Fuerzas Armadas y Policía Nacional`,
      body: `Para miembros de las **Fuerzas Armadas / Policía**, el Art. 206 del E.T. (Nums. 6 y 8) contempla exenciones específicas sobre seguro/compensaciones por muerte y el exceso del salario básico o prestaciones sociales en actividad y retiro (CREMIL / CASUR), además de la exenta del 25% conforme a la depuración cedular vigente.`,
      tip: 'Desagrega en tu Formulario 220 del Ministerio de Defensa / CASUR / CREMIL las partidas exentas para no tributar de más.',
      doc: 'Formulario 220 detallado por conceptos salariales/prestacionales, certificado CASUR/CREMIL y soportes de dependientes.',
      norm: ['Art. 206 Nums. 6 y 8 ET', 'Art. 336 ET'],
    },
    'Profesor Universitario': {
      title: `Régimen Especial · Profesor Universitario (Art. 206 Num. 7 ET)`,
      body: `Para rectores y **Profesores Universitarios** de instituciones públicas, el Art. 206 Num. 7 del E.T. contempla como renta exenta los gastos de representación (hasta el 50% del salario en el régimen aplicable), sujetos al tope cedular del 40%/1.340 UVT. Si también dictas cátedra por honorarios, compara 25% exento vs costos directos.`,
      tip: 'Consolida salario docente y honorarios de investigación en Cédula General y suma el 1% de Factura Electrónica fuera del 40%.',
      doc: 'Certificados de ingresos y retenciones (F220) de cada universidad y constancia de gastos de representación.',
      norm: ['Art. 206 Num. 7 ET', 'Art. 336 ET'],
    },
    'Colombiano en el Exterior': {
      title: `Colombiano en el Exterior · Residencia Fiscal y Renta Mundial`,
      body: `El criterio clave es el **Art. 10 E.T.**: más de 183 días en Colombia o vínculos familiares/económicos ≥50% en el país (salvo acreditar residencia fiscal en otro país con CDI o jurisdicción no cooperante). Usa nuestro **Radar de Residencia Fiscal** en *Herramientas* para confirmar si presentas tu **Declaración de Renta como Residente Fiscal** (renta mundial con descuento Art. 254 ET) o como **No Residente** (solo fuente nacional).`,
      tip: 'Tramita tu Certificado de Residencia Fiscal en el país donde resides antes del vencimiento para respaldarte ante la DIAN.',
      doc: 'Certificado de residencia fiscal extranjero, movimientos migratorios y declaración pagada en el exterior.',
      norm: ['Art. 10 ET', 'Art. 254 ET', 'Convenios CDI'],
    },
    'Extranjero en Colombia': {
      title: `Extranjero en Colombia · Conteo de 183 Días y Cédula General`,
      body: `Un **Extranjero en Colombia** adquiere residencia fiscal al superar **183 días** de permanencia dentro de cualquier ventana móvil de 365 días (Art. 10 Num. 1 E.T.). Evalúa en nuestro **Radar de Residencia Fiscal** (*Herramientas*) si debes presentar tu Declaración de Renta como Residente o No Residente y aplica Convenios de Doble Imposición (CDI) si tu país tiene tratado vigente.`,
      tip: 'Lleva control exacto de sellos de entrada/salida de Migración Colombia y consulta la regla del 50% patrimonial.',
      doc: 'Pasaporte / Certificado Migración Colombia, RUT actualizado y extractos de cuentas nacionales e internacionales.',
      norm: ['Art. 10 Num. 1 ET', 'Art. 9 ET', 'Convenios CDI'],
    },
  };

  const requestedProfiles = profileLabel
    .split('+')
    .map((p) => p.trim())
    .filter(Boolean);
  const matchedEntries = requestedProfiles
    .map((p) => profileStrategies[p])
    .filter(Boolean);
  const primary = matchedEntries[0] || profileStrategies.Asalariado;
  const multiBody =
    matchedEntries.length > 1
      ? matchedEntries.map((item, i) => `**${i + 1}. ${item.title}:**\n${item.body}`).join('\n\n')
      : primary.body;
  const combinedNorms = Array.from(
    new Set(matchedEntries.flatMap((m) => m.norm).concat(['Art. 241 ET']))
  ).slice(0, 5);

  const sampleTaxable = Math.round(1600 * uvtYear);
  const taxSim = calculateArt241TaxCop(sampleTaxable, uvtYear);

  const navGuide =
    `• **Recomendación práctica TRIBUTCALEND:** Valida tus soportes en la **Enciclopedia Checklist Documentos**, corre tu diagnóstico en **Herramientas** y si deseas revisión definitiva de tu Declaración de Renta, agenda **Cita Única** o contrata la **Elaboración Completa ($220.000 COP · entrega en 24h)**.`.trim();

  return {
    title:
      matchedEntries.length > 1
        ? `Dictamen PhD Combinado · ${requestedProfiles.join(' + ')} (AG ${taxYear})`
        : `Dictamen PhD · ${primary.title}`,
    reply: [
      `${firstName}, desde una lectura doctrinaria integral de tus datos ("${message.trim().slice(0, 120)}") para **Año Gravable ${taxYear}** (UVT **${formatCOP(uvtYear)}**):`,
      multiBody,
      `• **Referencia Tabla Art. 241 E.T.:** Una Renta Líquida Gravable de 0 a 1.090 UVT (${formatCOP(Math.round(1090 * uvtYear))}) tiene tarifa **0%**. Por ejemplo, una base de 1.600 UVT (${formatCOP(sampleTaxable)}) liquidaría aprox. **${formatCOP(taxSim.taxCop)}** (marginal ${taxSim.marginalRatePct}%).`,
      navGuide,
    ].join('\n\n') + kbAddon,
    normRefs: combinedNorms,
    savingsTip: primary.tip,
    supportDoc: primary.doc,
    escalateToAccountant: escalation.needed,
    escalationSummary: escalation.summary,
    followUpSuggestions: [
      '¿Qué topes de patrimonio e ingresos me obligan a declarar?',
      '¿Cómo aplico el 1% de factura electrónica y dependientes fuera del 40%?',
      '¿Cómo contrato la elaboración completa de mi renta ($220.000 COP)?',
    ],
    engineUsed: 'native_contadia',
  };
}

export function runDiduCognitiveDiagnosis(params: {
  fiscalProfile: FiscalProfile;
  taxYear: TaxYear;
  estimatedAnnualIncomeCop: number;
  selectedBenefits: string[];
  uvtValueOverride?: number;
  knowledgeBase?: Pick<AiKnowledgeEntry, 'title' | 'legalReference' | 'summary'>[];
}): AiTaxDiagnosisResult {
  const uvt = getUvtForTaxYear(params.taxYear, params.uvtValueOverride);
  const income = Math.max(0, params.estimatedAnnualIncomeCop || 80_000_000);
  const benefits = params.selectedBenefits || [];
  const subProfiles = params.fiscalProfile.subProfiles || [];
  const subProfileLabel =
    subProfiles.length > 0 ? subProfiles.join(', ') : 'Persona Natural';

  const max25Pct = Math.min(Math.round(income * 0.25), Math.round(790 * uvt));
  const estMarginalRate = income > 220_000_000 ? 0.28 : income > 110_000_000 ? 0.19 : 0.08;
  const estSavingsDep = Math.round(72 * uvt * estMarginalRate);
  const estSavingsFe = Math.round(Math.min(income * 0.4, 24_000_000) * 0.01 * estMarginalRate);
  const matchedKb = findBestKnowledgeMatches(
    `${subProfileLabel} ${benefits.join(' ')}`,
    params.knowledgeBase || []
  );

  const strategies: AiTaxDiagnosisResult['keyStrategies'] = [
    {
      title: 'Blindaje del 25% Exento + Tope 40% / 1.340 UVT (Art. 206 y 336 ET)',
      impact: `Hasta ${formatCOP(max25Pct)} en base exenta acumulada`,
      action: benefits.includes('Aportes Voluntarios AFC / FVP')
        ? 'Mantén tus aportes certificados a AFC o Pensión Voluntaria hasta completar el cupo del 40% / 1.340 UVT sin excederlo.'
        : 'Evalúa canalizar ahorro programado a cuenta AFC o Fondo Voluntario de Pensión antes del 31 de diciembre para bajar tu Renta Líquida.',
    },
    {
      title: 'Beneficios FUERA del techo del 40%: Dependientes (Art. 336-5) + 1% FE',
      impact: `Ahorro tributario estimado de ${formatCOP(Math.max(180_000, estSavingsDep + estSavingsFe))}`,
      action:
        'Declara hasta 4 dependientes (72 UVT c/u, Ley 2388/2025) sobre rentas de trabajo y reclama el 1% de compras personales con Factura Electrónica pagadas con tarjeta/transferencia (máx. 240 UVT).',
    },
    {
      title: 'Aportes Voluntarios RAIS como INCRNGO (hasta 25% / 2.500 UVT)',
      impact: 'Disminución directa antes del tope cedular',
      action:
        'Si cotizas en Fondo Privado (RAIS), los aportes voluntarios pensionales obligatorios/complementarios restan como INCRNGO sin consumir el cupo del 40%/1.340 UVT.',
    },
    {
      title: 'Reajuste Fiscal de Patrimonio y Soportes con Fecha Cierta',
      impact: 'Prevención de Renta por Comparación Patrimonial (Art. 236 ET)',
      action:
        'Aplica el reajuste fiscal oficial (5,81% Decreto 0449/2026) a bienes inmuebles y valida que todas tus deudas a diciembre 31 tengan documento de fecha cierta (Arts. 283 y 767 ET).',
    },
  ];

  if (matchedKb.length > 0) {
    strategies.push({
      title: `Doctrina Base Aplicada: ${matchedKb[0].title}`,
      impact: matchedKb[0].legalReference || 'Criterio DIDU PhD',
      action: matchedKb[0].summary,
    });
  }

  return {
    executiveSummary: `Diagnóstico DIDU IA TRIBUTCALEND: Con ingresos estimados de ${formatCOP(income)} para el AG ${params.taxYear} (${subProfileLabel}) en Régimen Ordinario (Declaración de Renta Persona Natural), puedes reducir legalmente tu carga tributaria combinando exenciones INCRNGO, el cupo del 40% / 1.340 UVT y los beneficios adicionales fuera del límite (dependientes Art. 336-5 y 1% Factura Electrónica).`,
    optimizationScoreLabel:
      benefits.length >= 2
        ? 'Alto potencial de optimización legal activado'
        : 'Oportunidad significativa de ahorro fiscal',
    keyStrategies: strategies,
    complianceAlerts: [
      `Exige siempre pago bancarizado (Art. 771-5 ET) para que tus costos, medicina prepagada y el 1% por Factura Electrónica sean aceptados por la DIAN.`,
      `Cruza tus ingresos y saldos bancarios a diciembre 31 contra la Información Exógena del portal MUISCA antes de firmar la declaración.`,
      `Evita la sanción mínima irreducible de 10 UVT (${formatCOP(TAX_UVT_SANCTION_PARAMS[2026].minSanctionCop)} en 2026 · ${formatCOP(TAX_UVT_SANCTION_PARAMS[2027].minSanctionCop)} proyectada 2027) presentando antes de tu fecha límite.`,
    ],
  };
}
