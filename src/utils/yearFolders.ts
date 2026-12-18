import type {
  ChecklistItemStatus,
  DeclarationEntry,
  DocumentFolderCategory,
  DocumentSubfolderId,
  GlobalTaxYearConfig,
  TaxYear,
  TaxYearFolder,
  ThresholdDiagnosticSaved,
  UserTaxFolderRecord,
  YearDocumentItem,
} from '../types';

const FOLDERS_PREFIX = 'tributcalend_year_folders_';
export const MIN_ARCHIVE_TAX_YEAR = 2023;
export const BASELINE_ARCHIVE_YEARS: TaxYear[] = [2023, 2024, 2025, 2026, 2027];

export const VAULT_SUBFOLDERS: {
  id: DocumentSubfolderId;
  code: string;
  title: string;
  description: string;
}[] = [
  {
    id: '01_rut_identificacion',
    code: '01',
    title: '01. RUT e Identificación',
    description:
      'Copia oficial del RUT actualizado ante la DIAN, cédula o identificación y domicilio fiscal.',
  },
  {
    id: '02_certificados_soportes',
    code: '02',
    title: '02. Certificados y Soportes Tributarios',
    description:
      'Formulario 220, extractos bancarios, créditos de vivienda/ICETEX, medicina prepagada y Factura Electrónica.',
  },
  {
    id: '03_declaraciones_490',
    code: '03',
    title: '03. Declaraciones Presentadas y Recibos 490',
    description:
      'Declaraciones de Renta y obligaciones presentadas, recibos 490 y resúmenes archivados en TRIBUTCALEND.',
  },
];

export function resolveDocumentSubfolder(
  item: Pick<YearDocumentItem, 'category' | 'subfolder'>
): DocumentSubfolderId {
  if (item.subfolder) return item.subfolder;
  if (item.category === 'rut_actualizado') return '01_rut_identificacion';
  return '02_certificados_soportes';
}

export const DOCUMENT_FOLDER_CATEGORIES = [
  {
    id: 'rut_actualizado' as const,
    subfolder: '01_rut_identificacion' as const,
    label: 'RUT actualizado e identificación',
  },
  {
    id: 'ingresos_retenciones' as const,
    subfolder: '02_certificados_soportes' as const,
    label: 'Certificados de ingresos y retenciones (F220)',
  },
  {
    id: 'extractos_bancarios' as const,
    subfolder: '02_certificados_soportes' as const,
    label: 'Extractos bancarios y GMF (4x1000)',
  },
  {
    id: 'credito_medicina' as const,
    subfolder: '02_certificados_soportes' as const,
    label: 'Vivienda, ICETEX y Medicina prepagada',
  },
  {
    id: 'facturas_electronicas' as const,
    subfolder: '02_certificados_soportes' as const,
    label: 'Facturas electrónicas (1% Casilla 140)',
  },
];

export type MasterChecklistCategoryKey =
  | 'datos_personales'
  | 'patrimonio'
  | 'ingresos'
  | 'deducciones_dentro_40'
  | 'deducciones_fuera_40'
  | 'ahorros_prestamos';

export interface MasterChecklistDocItem {
  id: string;
  order: number;
  categoryKey: MasterChecklistCategoryKey;
  categoryLabel: string;
  name: string;
  whatIs: string;
  purpose: string;
  requirements: string;
  guideWhereHow: string;
  declarationImpactLine: string;
  recommendedTiming: string;
  issuer?: string;
  idealTimeline?: string;
  taxOptimizationReason?: string;
  linkedDocCategory: DocumentFolderCategory;
  linkedSubfolder: DocumentSubfolderId;
}

export interface EnrichedChecklistMeta {
  issuer: string;
  idealTimeline: string;
  taxOptimizationReason: string;
}

const CHECKLIST_ISSUER_MAP: Record<string, EnrichedChecklistMeta> = {
  'chk-01': {
    issuer: 'DIAN (Portal Muisca · Registro Único Tributario)',
    idealTimeline: '60 a 90 días antes de tu fecha límite DIAN',
    taxOptimizationReason:
      'Garantiza actividad económica (CIIU), código de responsabilidad (05) y dirección fiscal correcta para evitar requerimientos o sanciones formales.',
  },
  'chk-02': {
    issuer: 'DIAN / Archivo personal o Contador Público del año anterior',
    idealTimeline: '90 días antes del vencimiento',
    taxOptimizationReason:
      'Permite arrastrar anticipo de renta, saldos a favor, patrimonio líquido base y evitar diferencias patrimoniales injustificadas (renta por comparación patrimonial).',
  },
  'chk-03': {
    issuer: 'DIAN (Portal Muisca · Consulta Información Exógena reportada por terceros)',
    idealTimeline: '45 a 60 días antes del vencimiento (disponible entre junio y julio)',
    taxOptimizationReason:
      'Coteja automáticamente lo que bancos, empleadores y clientes reportaron a la DIAN para evitar omisiones y cruzar retenciones a tu favor.',
  },
  'chk-04': {
    issuer: 'Registraduría Nacional / Migración Colombia (si resides en el exterior)',
    idealTimeline: '60 días antes del vencimiento',
    taxOptimizationReason:
      'Acredita identidad, últimos 2 dígitos exactos de vencimiento y residencia fiscal (regla de 183 días Art. 10 E.T.).',
  },
  'chk-05': {
    issuer: 'Empleador o área de Nómina / Recursos Humanos (Certificado 220)',
    idealTimeline: 'Desde abril (hasta 90 días antes del vencimiento)',
    taxOptimizationReason:
      'Certifica aportes obligatorios a salud y pensión (INCRNGO), cesantías y retenciones en la fuente que descuentan directamente el impuesto a pagar.',
  },
  'chk-06': {
    issuer: 'Clientes / Pagadores (Certificado Art. 381 E.T.) y Operador PILA',
    idealTimeline: '60 a 90 días antes del vencimiento',
    taxOptimizationReason:
      'Soporta retenciones practicadas a tu favor y permite elegir legalmente entre costos y gastos procedentes o rentas exentas laborales.',
  },
  'chk-07': {
    issuer: 'Colpensiones, Fondo Privado de Pensiones o Entidad Pagadora del Exterior',
    idealTimeline: '60 días antes del vencimiento',
    taxOptimizationReason:
      'Aplica la exención legal hasta 1.000 UVT mensuales sobre mesadas pensionales (Art. 206 num. 5 E.T.) reduciendo drásticamente la base gravable.',
  },
  'chk-08': {
    issuer: 'Bancos, Fiduciarias, Cooperativas y Billeteras Digitales (Nequi, Daviplata, Nu, Lulo)',
    idealTimeline: '60 días antes del vencimiento (certificados disponibles desde febrero–marzo)',
    taxOptimizationReason:
      'Permite deducir el 50% del 4x1000 (GMF), descontar el componente inflacionario no gravado de rendimientos y conciliar consignaciones.',
  },
  'chk-09': {
    issuer: 'Secretaría de Hacienda Municipal (Predial) y Notaría (Escritura Pública)',
    idealTimeline: '60 días antes del vencimiento',
    taxOptimizationReason:
      'Fija correctamente el costo fiscal del inmueble (Art. 277 E.T.) evitando pagar ganancia ocasional excesiva en una futura venta.',
  },
  'chk-10': {
    issuer: 'Concesionario / Factura de compra, Tránsito Municipal y Secretaría de Hacienda',
    idealTimeline: '60 días antes del vencimiento',
    taxOptimizationReason:
      'Evita declarar el vehículo por un valor erróneo; se declara al costo histórico de adquisición protegiendo tu patrimonio líquido real.',
  },
  'chk-11': {
    issuer: 'Exchanges, Brókers, Comisionistas de Bolsa o Entidades Financieras del Exterior',
    idealTimeline: '60 días antes del vencimiento',
    taxOptimizationReason:
      'Permite declarar criptoactivos y acciones a su costo fiscal de adquisición (no a burbujas de mercado) y descontar impuestos pagados en el exterior (Art. 254 E.T.).',
  },
  'chk-12': {
    issuer: 'Clientes, Inmobiliarias o Arrendatarios (Contratos, Facturas y Extractos)',
    idealTimeline: '60 días antes del vencimiento',
    taxOptimizationReason:
      'Documenta ingresos de rentas de capital y permite restar gastos necesarios de mantenimiento, administración y predial con relación de causalidad.',
  },
  'chk-13': {
    issuer: 'Proveedores con Factura Electrónica de Venta DIAN y Operador de Nómina',
    idealTimeline: 'Durante todo el año y consolidar 60 días antes del vencimiento',
    taxOptimizationReason:
      'Para comerciantes y rentistas, los costos y gastos debidamente facturados disminuyen directamente la utilidad gravable sin sujetarse al límite del 40%.',
  },
  'chk-14': {
    issuer: 'Operador PILA (MiPlanilla, SOI, Aportes en Línea, Asopagos)',
    idealTimeline: '60 días antes del vencimiento',
    taxOptimizationReason:
      'Los aportes obligatorios a salud y pensión son Ingresos No Constitutivos de Renta (INCRNGO), disminuyendo tu base antes de aplicar topes.',
  },
  'chk-15': {
    issuer: 'Sociedades emisoras, Deceval, Fiduciarias o Comisionistas de Bolsa',
    idealTimeline: '45 a 60 días antes del vencimiento',
    taxOptimizationReason:
      'Separa dividendos no gravados y gravados, aplicando el descuento tributario del 19% (Art. 254-1 E.T.) y evitando doble tributación.',
  },
  'chk-16': {
    issuer: 'Fondo de Cesantías (Porvenir, Protección, Colfondos, Skandia, FNA)',
    idealTimeline: '60 días antes del vencimiento',
    taxOptimizationReason:
      'Acredita el porcentaje exento de cesantías según tu ingreso mensual promedio de los últimos 6 meses (Art. 206 num. 4 E.T.).',
  },
  'chk-17': {
    issuer: 'Bancos (Cuentas AFC) o Fondos de Pensiones Voluntarias (FPV / AVC)',
    idealTimeline: '60 días antes del vencimiento',
    taxOptimizationReason:
      'Son rentas exentas hasta el 30% de tu ingreso tributario (tope 3.800 UVT/año), generando uno de los mayores ahorros legales en renta.',
  },
  'chk-19': {
    issuer: 'Entidad Financiera o Fondo de Empleados (Certificado Tributario de Crédito Hipotecario)',
    idealTimeline: '60 días antes del vencimiento (disponible en marzo)',
    taxOptimizationReason:
      'Permite deducir hasta 1.200 UVT al año únicamente por intereses de vivienda (Art. 119 E.T.) y restar el saldo del crédito de tu patrimonio.',
  },
  'chk-20': {
    issuer: 'Bancos, Cooperativas, Tarjetas de Crédito o Acreedor (Documento Fecha Cierta)',
    idealTimeline: '60 días antes del vencimiento',
    taxOptimizationReason:
      'Acredita pasivos reales al 31 de diciembre para reducir tu patrimonio líquido y respaldar compras de activos ante la DIAN.',
  },
  'chk-21': {
    issuer: 'ICETEX (Portal Web Certificados Tributarios)',
    idealTimeline: '45 a 60 días antes del vencimiento',
    taxOptimizationReason:
      'Deduce hasta 100 UVT al año por intereses efectivamente pagados sobre créditos educativos con el ICETEX (Art. 119 E.T.).',
  },
  'chk-22': {
    issuer: 'Entidad de Medicina Prepagada, Póliza de Salud o Plan Complementario EPS',
    idealTimeline: '60 días antes del vencimiento',
    taxOptimizationReason:
      'Deduce hasta 16 UVT mensuales (192 UVT/año) por pagos de salud adicional para ti, tu cónyuge e hijos (Art. 387 E.T.).',
  },
  'chk-23': {
    issuer: 'Registraduría (Registro Civil), Institución Educativa o Contador/Médico según caso',
    idealTimeline: '45 a 60 días antes del vencimiento',
    taxOptimizationReason:
      'Habilita doble beneficio: deducción tradicional (10% hasta 384 UVT) y deducción adicional fuera del 40% de 72 UVT por cada dependiente (hasta 4).',
  },
  'chk-26': {
    issuer: 'Comercios emisores / Portal DIAN (Consulta de Facturas Electrónicas recibidas)',
    idealTimeline: 'Durante todo el año y consolidar 30 a 45 días antes del vencimiento',
    taxOptimizationReason:
      'Otorga deducción del 1% de compras de bienes/servicios con Factura Electrónica pagadas por medio bancario (hasta 240 UVT, por fuera del tope del 40%).',
  },
  'chk-27': {
    issuer: 'Entidad Sin Ánimo de Lucro (ESAL Régimen Especial) o Fundación receptora',
    idealTimeline: '60 días antes del vencimiento',
    taxOptimizationReason:
      'Genera un descuento tributario directo del 25% del valor donado directamente sobre el impuesto a pagar (Art. 257 E.T.).',
  },
  'chk-28': {
    issuer: 'Autoridad Tributaria del país de residencia y Migración Colombia',
    idealTimeline: '60 a 90 días antes del vencimiento',
    taxOptimizationReason:
      'Previene la doble tributación internacional aplicando convenios vigentes y créditos fiscales por impuestos pagados en el exterior.',
  },
};

export function getChecklistDocEnrichedFields(
  item: MasterChecklistDocItem
): EnrichedChecklistMeta {
  const mapped = CHECKLIST_ISSUER_MAP[item.id];
  if (mapped) return mapped;
  return {
    issuer:
      item.issuer ||
      (item.categoryKey === 'datos_personales'
        ? 'DIAN (Portal Muisca) / Entidad Oficial'
        : item.categoryKey === 'ingresos'
          ? 'Empleador, Cliente, Pagador o Entidad Financiera'
          : item.categoryKey === 'patrimonio'
            ? 'Banco, Secretaría de Hacienda, Notaría o Entidad Emisora'
            : 'Entidad Financiera, Aseguradora o Tercero Certificado'),
    idealTimeline:
      item.idealTimeline ||
      item.recommendedTiming ||
      '45 a 60 días antes de tu fecha límite DIAN',
    taxOptimizationReason:
      item.taxOptimizationReason ||
      item.declarationImpactLine.replace(/Formulario\s*210|F210/gi, 'Declaración de Renta'),
  };
}

export const MASTER_DOCUMENT_CATEGORIES: {
  key: MasterChecklistCategoryKey;
  label: string;
  shortLabel: string;
  rangeLabel: string;
}[] = [
  {
    key: 'datos_personales',
    label: '1. Datos Personales y Perfil DIAN',
    shortLabel: '1. Datos Personales',
    rangeLabel: 'Docs 1–4',
  },
  {
    key: 'patrimonio',
    label: '2. Patrimonio (Inmuebles, Vehículos y Activos)',
    shortLabel: '2. Patrimonio',
    rangeLabel: 'Docs 9–13',
  },
  {
    key: 'ingresos',
    label: '3. Ingresos y Retenciones',
    shortLabel: '3. Ingresos',
    rangeLabel: 'Docs 5–8 y 28',
  },
  {
    key: 'deducciones_dentro_40',
    label: '4. Deducciones dentro del 40% (1.340 UVT)',
    shortLabel: '4. Deducciones (40%)',
    rangeLabel: 'Docs 21–25',
  },
  {
    key: 'deducciones_fuera_40',
    label: '5. Deducciones y Descuentos fuera del 40%',
    shortLabel: '5. Fuera del 40%',
    rangeLabel: 'Docs 23, 26–27',
  },
  {
    key: 'ahorros_prestamos',
    label: '6. Ahorros y Préstamos (Bancos, Pensiones, Cesantías, Créditos)',
    shortLabel: '6. Ahorros y Préstamos',
    rangeLabel: 'Docs 14–20',
  },
];

export const MASTER_DOCUMENT_CHECKLIST: MasterChecklistDocItem[] = [
  // 1. DATOS PERSONALES Y PERFIL DIAN
  {
    id: 'chk-01',
    order: 1,
    categoryKey: 'datos_personales',
    categoryLabel: '1. Datos Personales y Perfil DIAN',
    name: 'RUT Actualizado (Registro Único Tributario — Código 05 Renta)',
    whatIs:
      'Es tu identificación oficial como contribuyente ante la DIAN, donde constan tus datos de ubicación, actividad económica (CIIU) y responsabilidades tributarias.',
    purpose:
      'Define tus obligaciones activas, valida los 2 últimos dígitos de tu NIT/cédula para el calendario oficial DIAN y evita glosas por inconsistencias formales.',
    requirements:
      'PDF oficial generado por el portal MUISCA con marca de agua vigente, código 05 (Renta Régimen Ordinario) o 47 (RST), correo electrónico y dirección fiscal actualizada.',
    guideWhereHow:
      '1) Ingresa a muisca.dian.gov.co -> Usuario Registrado. 2) Entra a "Obtener copia del RUT". 3) Verifica el código 05 y descarga el PDF.',
    declarationImpactLine:
      'Encabezado de tu Declaración de Renta (Casillas 5 a 26: NIT, nombres, dirección seccional y código actividad económica principal CIIU).',
    recommendedTiming: 'Todo el año / Mínimo 3 meses antes del vencimiento',
    linkedDocCategory: 'rut_actualizado',
    linkedSubfolder: '01_rut_identificacion',
  },
  {
    id: 'chk-02',
    order: 2,
    categoryKey: 'datos_personales',
    categoryLabel: '1. Datos Personales y Perfil DIAN',
    name: 'Documento de Identidad y Certificado de Movimiento Migratorio',
    whatIs:
      'Copia de tu cédula/pasaporte acompañada del historial oficial de entradas y salidas de Colombia emitido por Migración Colombia (si viajaste al exterior).',
    purpose:
      'Demuestra si superaste 183 días de permanencia en 365 días (Art. 10 E.T.) para saber si declaras como Residente Fiscal (renta mundial) o No Residente (fuente nacional).',
    requirements:
      'Documento de identidad legible por ambas caras y, en caso de viajes internacionales, Certificado Oficial de Movimientos Migratorios de los últimos 2 años.',
    guideWhereHow:
      'Solicita el certificado en línea en linea.migracioncolombia.gov.co o en cualquier Centro Facilitador de Servicios Migratorios.',
    declarationImpactLine:
      'Define el régimen aplicable en tu Declaración de Renta: Residente Fiscal (renta mundial) vs. No Residente (solo ingresos fuente nacional).',
    recommendedTiming: 'Al iniciar la planeación tributaria',
    linkedDocCategory: 'rut_actualizado',
    linkedSubfolder: '01_rut_identificacion',
  },
  {
    id: 'chk-03',
    order: 3,
    categoryKey: 'datos_personales',
    categoryLabel: '1. Datos Personales y Perfil DIAN',
    name: 'Declaración de Renta del Año Inmediatamente Anterior',
    whatIs:
      'Copia oficial de la declaración de renta presentada por el periodo gravable anterior con su firma electrónica o autoadhesivo de recibido.',
    purpose:
      'Sirve de punto de partida para controlar la variación del patrimonio líquido (comparación patrimonial) y arrastrar anticipos pagados o saldos a favor.',
    requirements:
      'PDF completo de todas las hojas de tu Declaración de Renta del año anterior junto con el recibo oficial 490 de pago si hubo saldo a pagar.',
    guideWhereHow:
      'Descárgala en muisca.dian.gov.co -> "Diligenciar y Presentar" o consúltala en tu bóveda "Mis Declaraciones" dentro de TRIBUTCALEND.',
    declarationImpactLine:
      'Patrimonio líquido anterior (control Art. 236 E.T.), Casilla 132 (Saldo a favor año anterior) y Casilla 133 (Anticipo renta año anterior).',
    recommendedTiming: 'Al inicio de la planeación',
    linkedDocCategory: 'rut_actualizado',
    linkedSubfolder: '03_declaraciones_490',
  },
  {
    id: 'chk-04',
    order: 4,
    categoryKey: 'datos_personales',
    categoryLabel: '1. Datos Personales y Perfil DIAN',
    name: 'Reporte de Información Exógena DIAN (Reportada por Terceros)',
    whatIs:
      'Archivo consolidado con todo lo que bancos, empleadores, fondos y comercios reportaron a la DIAN sobre tus ingresos, cuentas, consumos y retenciones.',
    purpose:
      'Permite cruzar tus soportes personales contra lo que ya conoce la DIAN, evitando omitir ingresos o pasar por alto topes de 1.400 UVT.',
    requirements:
      'Archivo Excel (.xlsx) o PDF descargado directamente desde el portal transaccional MUISCA para el año gravable correspondiente.',
    guideWhereHow:
      'Ingresa a muisca.dian.gov.co con tu contraseña -> menú "Consultar Información Exógena" (disponible entre mayo y julio de cada año).',
    declarationImpactLine:
      'Herramienta de cruce integral sobre Cédula General (Casillas 32–90), Patrimonio (Casilla 29) y Retenciones practicadas (Casilla 131).',
    recommendedTiming: 'Entre junio y julio (1 a 2 meses antes de declarar)',
    linkedDocCategory: 'ingresos_retenciones',
    linkedSubfolder: '02_certificados_soportes',
  },
  {
    id: 'chk-05',
    order: 5,
    categoryKey: 'ingresos',
    categoryLabel: '3. Ingresos y Retenciones',
    name: 'Empleados: Certificado de Ingresos y Retenciones (Formulario 220)',
    whatIs:
      'Certificado oficial emitido por tu empleador que resume todos los salarios, primas, bonificaciones, cesantías, aportes obligatorios y retenciones practicadas en el año.',
    purpose:
      'Respalda tus ingresos laborales, permite restar aportes obligatorios a salud y pensión (INCRNGO) y descuenta peso a peso las retenciones ya pagadas.',
    requirements:
      'Formulario DIAN 220 firmado o expedido digitalmente por cada empresa donde trabajaste entre el 1 de enero y el 31 de diciembre.',
    guideWhereHow:
      'Descárgalo en el portal de nómina de tu empresa o solicítalo a Talento Humano (plazo legal del empleador: último día hábil de marzo).',
    declarationImpactLine:
      'Cédula General — Rentas de Trabajo: Casilla 32 (Ingresos brutos laborales), Casilla 33 (INCRNGO salud/pensión) y Casilla 131 (Retenciones).',
    recommendedTiming: 'Marzo / 4 meses antes de declarar',
    linkedDocCategory: 'ingresos_retenciones',
    linkedSubfolder: '02_certificados_soportes',
  },
  {
    id: 'chk-06',
    order: 6,
    categoryKey: 'ingresos',
    categoryLabel: '1. Ingresos y Perfil Fiscal',
    name: 'Independientes y Honorarios: Certificados Art. 381 E.T. y Planilla PILA',
    whatIs:
      'Conjunto de certificados de retención expedidos por tus clientes, facturas electrónicas/cuentas de cobro emitidas y el resumen anual de tus pagos de seguridad social (PILA).',
    purpose:
      'Soporta ingresos por honorarios/servicios, descuenta salud/pensión obligatoria (INCRNGO), acredita retenciones y define si conviene costos reales o 25% exenta.',
    requirements:
      'Certificados de retención (Art. 381 E.T.), facturas de costos procedentes con soporte bancarizado y certificado anual PILA.',
    guideWhereHow:
      'Solicita certificados a tus pagadores y descarga el Certificado Anual de Aportes en SOI, MiPlanilla, Aportes en Línea o Asopagos.',
    declarationImpactLine:
      'Cédula General — Honorarios / Compensación de Servicios Personales (Casillas 43–57) o Rentas No Laborales (Casillas 74–90) y Casilla 131 (Retenciones).',
    recommendedTiming: 'Entre marzo y mayo',
    linkedDocCategory: 'ingresos_retenciones',
    linkedSubfolder: '02_certificados_soportes',
  },
  {
    id: 'chk-07',
    order: 7,
    categoryKey: 'ingresos',
    categoryLabel: '1. Ingresos y Perfil Fiscal',
    name: 'Pensionados: Certificado Anual de Mesadas Pensionales (Colombia o Exterior)',
    whatIs:
      'Constancia anual expedida por Colpensiones, fondo privado o entidad pagadora del exterior con el valor bruto de mesadas, prima pensional y descuentos de salud.',
    purpose:
      'Aplica la renta exenta legal de hasta 1.000 UVT mensuales (Art. 206 Num. 5 E.T., incluyendo pensiones extranjeras por Ley 2277/2022).',
    requirements:
      'Certificado oficial de ingresos y retenciones pensionales de todo el año gravable especificando aportes obligatorios a EPS.',
    guideWhereHow:
      'Descárgalo en la Sede Electrónica de Colpensiones o sucursal virtual de Porvenir, Protección, Skandia o Colfondos.',
    declarationImpactLine:
      'Cédula de Pensiones de tu Declaración de Renta: Casilla 99 (Ingresos brutos por pensiones), Casilla 100 (INCRNGO salud) y Casilla 102 (Renta exenta pensiones).',
    recommendedTiming: 'Entre febrero y abril',
    linkedDocCategory: 'ingresos_retenciones',
    linkedSubfolder: '02_certificados_soportes',
  },
  {
    id: 'chk-08',
    order: 8,
    categoryKey: 'ingresos',
    categoryLabel: '1. Ingresos y Perfil Fiscal',
    name: 'Comerciantes, Dividendos y Ganancias Ocasionales (Ventas, Inmuebles, Herencias)',
    whatIs:
      'Soportes de ventas brutas de negocios personales, certificados de dividendos (Art. 49 E.T.), escrituras de venta de inmuebles poseídos >2 años o actos sucesorales.',
    purpose:
      'Separa rentas ordinarias de dividendos y ganancias ocasionales (tarifa única del 15%, o 20% en premios), aprovechando exenciones de vivienda hasta 5.000 UVT.',
    requirements:
      'Resumen anual de ventas comerciales, certificados Art. 49 de dividendos, escrituras de compra/venta de activos fijos (>2 años) o sucesiones.',
    guideWhereHow:
      'Consolida ventas en libros/Excel; solicita certificado de dividendos a la sociedad/Deceval y copia de escrituras en Notaría.',
    declarationImpactLine:
      'Rentas No Laborales (Casillas 74–90), Cédula de Dividendos (Casillas 104–111) y Sección Ganancias Ocasionales (Casillas 112–116).',
    recommendedTiming: '2 meses antes de declarar',
    linkedDocCategory: 'ingresos_retenciones',
    linkedSubfolder: '02_certificados_soportes',
  },

  // 2. PATRIMONIO Y BIENES RAÍCES / VEHÍCULOS
  {
    id: 'chk-09',
    order: 9,
    categoryKey: 'patrimonio',
    categoryLabel: '2. Patrimonio (Inmuebles, Vehículos y Activos)',
    name: 'Bienes Inmuebles: Escritura Pública, Impuesto Predial y Certificado de Tradición',
    whatIs:
      'Documentación legal y catastral de casas, apartamentos, lotes, oficinas o fincas de tu propiedad al 31 de diciembre del año gravable.',
    purpose:
      'Permite determinar el valor fiscal obligatorio (el mayor entre avalúo catastral y costo fiscal reajustado por Decreto 0449/2026 +5,81%) y protege tu costo en ventas futuras.',
    requirements:
      'Escritura pública de adquisición (valor de compra + mejoras/valorizaciones), factura/certificado Predial del año gravable y Certificado de Tradición vigente.',
    guideWhereHow:
      'Escritura en tu archivo o Notaría; Predial en la Secretaría de Hacienda de tu municipio; Tradición en certificados.supernotariado.gov.co.',
    declarationImpactLine:
      'Sección Patrimonio — Casilla 29 (Patrimonio bruto: sumatoria de bienes inmuebles por mayor valor entre costo fiscal Art. 73/277 E.T. y avalúo catastral).',
    recommendedTiming: '3 meses antes de declarar',
    linkedDocCategory: 'extractos_bancarios',
    linkedSubfolder: '02_certificados_soportes',
  },
  {
    id: 'chk-10',
    order: 10,
    categoryKey: 'patrimonio',
    categoryLabel: '2. Patrimonio y Bienes Raíces / Vehículos',
    name: 'Vehículos (Carros, Motos): Factura / Compraventa y Tarjeta de Propiedad',
    whatIs:
      'Soporte de compra original (factura de concesionario o contrato de compraventa) y licencia de tránsito de los vehículos a tu nombre.',
    purpose:
      'Acredita el valor fiscal exacto del vehículo: por Art. 267 E.T. las personas naturales declaran SIEMPRE por el costo de adquisición histórico, nunca por avalúo comercial.',
    requirements:
      'Factura de compra o promesa/contrato de compraventa con el valor pagado más la Tarjeta de Propiedad vigente.',
    guideWhereHow:
      'Revisa tu carpeta física del vehículo o consulta los datos de propiedad y placas registradas en runt.gov.co.',
    declarationImpactLine:
      'Sección Patrimonio — Casilla 29 (Patrimonio bruto: costo histórico de adquisición Art. 267 E.T., sin restar depreciación).',
    recommendedTiming: '3 meses antes de declarar',
    linkedDocCategory: 'extractos_bancarios',
    linkedSubfolder: '02_certificados_soportes',
  },
  {
    id: 'chk-11',
    order: 11,
    categoryKey: 'patrimonio',
    categoryLabel: '2. Patrimonio y Bienes Raíces / Vehículos',
    name: 'Criptomonedas y Activos en el Exterior (TRM Histórica + Formulario 160)',
    whatIs:
      'Reporte anual de criptoactivos en exchanges/wallets (Concepto DIAN 1621/2025) y extractos de bienes o cuentas bancarias poseídas fuera de Colombia.',
    purpose:
      'Declara correctamente activos digitales y extranjeros a TRM de adquisición (Art. 288 E.T.) y verifica si superas 2.000 UVT para presentar el Formulario 160.',
    requirements:
      'Historial de compras/saldos a 31 de diciembre en plataformas cripto y extractos de entidades o propiedades en el exterior con tasa de cambio histórica.',
    guideWhereHow:
      'Exporta reportes de saldos en Binance/Buda/Bitso/Coinbase y extractos en bancos del exterior (Wise, Payoneer, Mercury, EEUU/Europa).',
    declarationImpactLine:
      'Sección Patrimonio — Casilla 29 (Patrimonio bruto por costo de adquisición TRM histórica) y obligación informativa Formulario 160 si supera 2.000 UVT.',
    recommendedTiming: '2 meses antes de declarar',
    linkedDocCategory: 'extractos_bancarios',
    linkedSubfolder: '02_certificados_soportes',
  },
  {
    id: 'chk-12',
    order: 12,
    categoryKey: 'patrimonio',
    categoryLabel: '2. Patrimonio y Bienes Raíces / Vehículos',
    name: 'Maquinaria, Equipos e Inventarios de Negocio Personal (A 31 de Diciembre)',
    whatIs:
      'Facturas electrónicas de compra de activos productivos (computadores, maquinaria, muebles) e inventario físico de mercancías al cierre del año.',
    purpose:
      'Sustenta el capital de trabajo de comerciantes o independientes en el patrimonio y habilita eventuales costos fiscales de ventas.',
    requirements:
      'Facturas electrónicas de adquisición y listado valorado al costo de inventarios existentes al 31 de diciembre.',
    guideWhereHow:
      'Consolida las facturas de compra de tu negocio y arma un corte de inventario en Excel a 31 de diciembre.',
    declarationImpactLine:
      'Sección Patrimonio — Casilla 29 (Patrimonio bruto) y Casilla 75 (Costos de ventas en Rentas No Laborales si comercializas bienes).',
    recommendedTiming: 'Cierre de diciembre / 2 meses antes de declarar',
    linkedDocCategory: 'facturas_electronicas',
    linkedSubfolder: '02_certificados_soportes',
  },
  {
    id: 'chk-13',
    order: 13,
    categoryKey: 'patrimonio',
    categoryLabel: '2. Patrimonio y Bienes Raíces / Vehículos',
    name: 'Cuentas por Cobrar a Terceros (Pagarés o Contratos)',
    whatIs:
      'Documentos firmados (pagarés, letras de cambio o contratos de mutuo) que respaldan dinero prestado por ti a terceros pendiente de cobro al 31 de diciembre.',
    purpose:
      'Justifica aumentos o salidas patrimoniales frente a la DIAN y acredita derechos personales dentro de tu patrimonio bruto.',
    requirements:
      'Pagaré, contrato o escritura de hipoteca a tu favor con identificación de deudor, capital adeudado al 31 de diciembre e intereses pactados.',
    guideWhereHow:
      'Reúne los contratos o pagarés originales digitales/físicos firmados por tus deudores a corte de año.',
    declarationImpactLine:
      'Sección Patrimonio — Casilla 29 (Patrimonio bruto por valor nominal del crédito pendiente) y Rentas de Capital Casilla 58 si generó intereses.',
    recommendedTiming: 'Antes de declarar',
    linkedDocCategory: 'extractos_bancarios',
    linkedSubfolder: '02_certificados_soportes',
  },

  // 3. AHORROS E INVERSIONES FINANCIERAS
  {
    id: 'chk-14',
    order: 14,
    categoryKey: 'ahorros_prestamos',
    categoryLabel: '6. Ahorros y Préstamos (Bancos, Pensiones, Cesantías, Créditos)',
    name: 'Cuentas Bancarias y Billeteras Digitales (Extractos / Certificado Anual 31 dic)',
    whatIs:
      'Certificado tributario anual expedido por bancos, cooperativas y billeteras digitales con tu saldo exacto a 31 de diciembre, intereses y consignaciones totales.',
    purpose:
      'Permite reportar con precisión el efectivo bancarizado en patrimonio, evaluar el tope de 1.400 UVT en consignaciones y descontar componente inflacionario no gravado.',
    requirements:
      'Certificados tributarios a corte 31 de diciembre de cuentas de ahorro, corrientes, Nequi, Daviplata, Nu, Lulo Bank, Ualá y cooperativas.',
    guideWhereHow:
      'Descarga cada PDF desde la sucursal virtual o app de tu banco en el menú "Certificados Tributarios" (disponibles entre febrero y marzo).',
    declarationImpactLine:
      'Patrimonio Bruto (Casilla 29) y Rentas de Capital (Casilla 58 Ingresos brutos por rendimientos + Casilla 59 Componente inflacionario INCRNGO).',
    recommendedTiming: 'Entre febrero y abril',
    linkedDocCategory: 'extractos_bancarios',
    linkedSubfolder: '02_certificados_soportes',
  },
  {
    id: 'chk-15',
    order: 15,
    categoryKey: 'ahorros_prestamos',
    categoryLabel: '6. Ahorros y Préstamos (Bancos, Pensiones, Cesantías, Créditos)',
    name: 'CDT, Bonos, Fiducia, FIC y Acciones (Costo Fiscal a 31 de Diciembre)',
    whatIs:
      'Certificados anuales emitidos por bancos, fiduciarias, comisionistas o sociedades que acreditan inversiones en CDT, fondos colectivos (FIC) o acciones.',
    purpose:
      'Registra inversiones por su costo fiscal (evitando tributar sobre valorizaciones no realizadas) y separa rendimientos gravados de ingresos no constitutivos.',
    requirements:
      'Certificado tributario de CDT/FIC/Fiducia a 31 de diciembre y certificado de costo fiscal de acciones emitido por el contador de la sociedad o bróker.',
    guideWhereHow:
      'Solicita los certificados en tu fiduciaria/bróker (Trii, Valores Bancolombia, Skandia, BTG) o al contador si eres socio de una SAS.',
    declarationImpactLine:
      'Sección Patrimonio (Casilla 29), Rentas de Capital (Casillas 58–60) y Cédula de Dividendos (Casillas 104–111) según el instrumento.',
    recommendedTiming: 'Entre febrero y marzo',
    linkedDocCategory: 'extractos_bancarios',
    linkedSubfolder: '02_certificados_soportes',
  },
  {
    id: 'chk-16',
    order: 16,
    categoryKey: 'ahorros_prestamos',
    categoryLabel: '6. Ahorros y Préstamos (Bancos, Pensiones, Cesantías, Créditos)',
    name: 'Cesantías (Reglas Pre-2017 vs. Post-2017 e Intereses)',
    whatIs:
      'Certificado anual de tu fondo de cesantías que discrimina los saldos acumulados hasta el 31-dic-2016 frente a los consignados desde el 01-ene-2017.',
    purpose:
      'Desde la Ley 1819/2016 las cesantías se declaran como ingreso en el año en que el empleador las consigna al fondo (con renta exenta según límite salarial Art. 206 Num. 4) y su saldo integra tu patrimonio.',
    requirements:
      'Certificado tributario oficial emitido por Porvenir, Protección, Colfondos, FNA, Caja Honor o FOMAG con corte a 31 de diciembre.',
    guideWhereHow:
      'Ingresa a la zona de afiliados de tu fondo de cesantías y descarga el "Certificado Tributario / Declaración de Renta".',
    declarationImpactLine:
      'Patrimonio Bruto (Casilla 29: saldo total disponible en fondo) y Rentas de Trabajo (Casilla 32 ingreso + Casilla 35 renta exenta cesantías según UVT).',
    recommendedTiming: 'Entre febrero y abril',
    linkedDocCategory: 'ingresos_retenciones',
    linkedSubfolder: '02_certificados_soportes',
  },
  {
    id: 'chk-17',
    order: 17,
    categoryKey: 'ahorros_prestamos',
    categoryLabel: '6. Ahorros y Préstamos (Bancos, Pensiones, Cesantías, Créditos)',
    name: 'Aportes Voluntarios RAIS, FPV y Cuentas AFC / AVC',
    whatIs:
      'Certificados anuales de ahorro programado para pensión o vivienda depositados en Fondos Voluntarios (FPV), cuentas AFC/AVC o subcuenta voluntaria RAIS.',
    purpose:
      'Crea un escudo tributario dual: aportes voluntarios RAIS restan como INCRNGO antes del límite del 40% (Art. 55 E.T., hasta 2.500 UVT), mientras AFC/FPV operan como renta exenta dentro del 40%.',
    requirements:
      'Certificado tributario anual del fondo/banco detallando monto aportado en el año, saldo final a 31-dic y cumplimiento de requisitos de retiro.',
    guideWhereHow:
      'Descárgalo en el portal de Porvenir, Protección, Colfondos, Skandia o tu banco AFC bajo "Certificados Tributarios Anuales".',
    declarationImpactLine:
      'Casilla 33 (RAIS como INCRNGO sin afectar tope 40%), Casilla 29 (saldo en patrimonio) y Rentas Exentas AFC/FPV en Cédula General (sujetas al 40% / 1.340 UVT).',
    recommendedTiming: 'Entre febrero y abril',
    linkedDocCategory: 'credito_medicina',
    linkedSubfolder: '02_certificados_soportes',
  },
  {
    id: 'chk-18',
    order: 18,
    categoryKey: 'ahorros_prestamos',
    categoryLabel: '6. Ahorros y Préstamos (Bancos, Pensiones, Cesantías, Créditos)',
    name: 'Pólizas de Seguro con Ahorro / Educación (Valor de Rescate)',
    whatIs:
      'Certificado emitido por aseguradoras que detalla el valor de rescate o cesión acumulado al 31 de diciembre en seguros de vida con ahorro o planes educativos.',
    purpose:
      'Evita omisiones patrimoniales ante reportes de exógena de aseguradoras incorporando el valor de rescate real dentro de tus activos.',
    requirements:
      'Certificado anual de póliza emitido por la compañía de seguros con corte al 31 de diciembre del año gravable.',
    guideWhereHow:
      'Descárgalo en el portal de clientes de Sura, Seguros Bolívar, Global Educación o Mapfre.',
    declarationImpactLine:
      'Sección Patrimonio — Casilla 29 (Patrimonio bruto por el valor de rescate o reserva matemática certificada a 31 de diciembre).',
    recommendedTiming: 'Entre febrero y mayo',
    linkedDocCategory: 'extractos_bancarios',
    linkedSubfolder: '02_certificados_soportes',
  },

  // 4. DEUDAS Y PRÉSTAMOS (PASIVOS)
  {
    id: 'chk-19',
    order: 19,
    categoryKey: 'ahorros_prestamos',
    categoryLabel: '6. Ahorros y Préstamos (Bancos, Pensiones, Cesantías, Créditos)',
    name: 'Créditos Bancarios, Leasing Habitacional, Vehículo, ICETEX y Tarjetas de Crédito',
    whatIs:
      'Certificados anuales de entidades vigiladas que muestran el saldo exacto de capital que debías al 31 de diciembre (distinguiendo capital vs. intereses).',
    purpose:
      'Disminuye legalmente tu Patrimonio Líquido (Activos menos Deudas) para controlar la comparación patrimonial y evita pagar renta presunta o glosas sobre deudas.',
    requirements:
      'Certificado tributario de cartera emitido por cada banco, cooperativa, FNA o ICETEX con saldo adeudado a corte 31 de diciembre.',
    guideWhereHow:
      'Descarga el "Certificado Tributario de Obligaciones / Tarjetas" en la sucursal virtual de cada banco o entidad crediticia.',
    declarationImpactLine:
      'Sección Patrimonio — Casilla 30 (Deudas / Pasivos a 31 de diciembre, reduciendo directamente la Casilla 31 Patrimonio Líquido).',
    recommendedTiming: 'Entre febrero y abril',
    linkedDocCategory: 'credito_medicina',
    linkedSubfolder: '02_certificados_soportes',
  },
  {
    id: 'chk-20',
    order: 20,
    categoryKey: 'ahorros_prestamos',
    categoryLabel: '6. Ahorros y Préstamos (Bancos, Pensiones, Cesantías, Créditos)',
    name: 'Deudas con Particulares o Proveedores (Documento de Fecha Cierta Art. 283/770 E.T.)',
    whatIs:
      'Pagaré, letra de cambio o contrato de préstamo suscrito con una persona natural o empresa no vigilada por Superfinanciera, con fecha autenticada ante notario o autoridad.',
    purpose:
      'Requisito indispensable para que la DIAN acepte la deuda en tu patrimonio: si no tiene fecha cierta antes del 31 de diciembre, la DIAN desconoce el pasivo y aplica sanción por inexactitud.',
    requirements:
      'Documento escrito con monto, partes, firma y constancia formal de fecha cierta (autenticación notarial, presentación personal o registro previo al cierre del año).',
    guideWhereHow:
      'Redacta el pagaré o contrato de mutuo y autentica las firmas en Notaría Pública antes del 31 de diciembre del año gravable.',
    declarationImpactLine:
      'Sección Patrimonio — Casilla 30 (Pasivos con terceros distintos a entidades financieras, validado bajo Arts. 283, 767 y 770 E.T.).',
    recommendedTiming: 'Antes del 31 de diciembre del año gravable',
    linkedDocCategory: 'extractos_bancarios',
    linkedSubfolder: '02_certificados_soportes',
  },

  // 4. DEDUCCIONES DENTRO DEL 40% (TOPE 1.340 UVT)
  {
    id: 'chk-21',
    order: 21,
    categoryKey: 'deducciones_dentro_40',
    categoryLabel: '4. Deducciones dentro del 40% (1.340 UVT)',
    name: 'Intereses de Crédito Hipotecario o Leasing Habitacional (Tope 1.200 UVT/año)',
    whatIs:
      'Certificado emitido por el banco o FNA donde consta cuánto dinero pagaste exclusivamente por concepto de intereses de tu crédito de vivienda durante el año.',
    purpose:
      'Reduce la renta líquida de tu Cédula General hasta en 1.200 UVT anuales (100 UVT/mes), dentro del tope global del 40% / 1.340 UVT.',
    requirements:
      'Certificado anual bancario especificando que el préstamo corresponde a adquisición de vivienda del contribuyente y separando intereses de abonos a capital.',
    guideWhereHow:
      'Ingresando a tu sucursal virtual bancaria o portal del Fondo Nacional del Ahorro -> Certificados Tributarios -> Crédito Hipotecario.',
    declarationImpactLine:
      'Cédula General — Deducciones Imputables (Casilla 37 en Rentas de Trabajo / Casilla 63 en Capital, dentro del límite global 40% / 1.340 UVT).',
    recommendedTiming: 'Entre febrero y abril',
    linkedDocCategory: 'credito_medicina',
    linkedSubfolder: '02_certificados_soportes',
  },
  {
    id: 'chk-22',
    order: 22,
    categoryKey: 'deducciones_dentro_40',
    categoryLabel: '4. Deducciones dentro del 40% (1.340 UVT)',
    name: 'Medicina Prepagada y Planes Complementarios de Salud (Tope 192 UVT/año)',
    whatIs:
      'Certificado anual expedido por tu empresa de medicina prepagada o EPS (plan complementario) por los pagos realizados como titular del contrato.',
    purpose:
      'Permite deducir hasta 16 UVT mensuales (192 UVT anuales) por cobertura de salud para ti, tu cónyuge, hijos o dependientes.',
    requirements:
      'Certificado tributario a nombre del contribuyente declarante expedido por entidad vigilada por Supersalud / Superfinanciera.',
    guideWhereHow:
      'Descárgalo en el portal de afiliados de Colsanitas, Sura, Coomeva, MedPlus, Allianz, Seguros Bolívar o tu EPS.',
    declarationImpactLine:
      'Cédula General — Deducciones Imputables (Casilla 37 / 63, dentro del límite del 40% o 1.340 UVT anuales).',
    recommendedTiming: 'Entre febrero y abril',
    linkedDocCategory: 'credito_medicina',
    linkedSubfolder: '02_certificados_soportes',
  },
  {
    id: 'chk-23',
    order: 23,
    categoryKey: 'deducciones_fuera_40',
    categoryLabel: '5. Deducciones y Descuentos fuera del 40%',
    name: 'Dependientes Económicos (Art. 387 y Art. 336-5 · Hijos hasta 25 años Ley 2388/2025)',
    whatIs:
      'Registros civiles, certificados de matrícula universitaria/técnica (hijos 18–25 años) o dictámenes médicos que prueban dependencia económica.',
    purpose:
      'Otorga doble alivio en rentas de trabajo: 10% hasta 384 UVT dentro del 40% (Art. 387) Y 72 UVT por dependiente (máx. 4 = 288 UVT) POR FUERA del límite del 40% (Art. 336-5 / Dec. 2231/2025).',
    requirements:
      'Registro civil (hijos <18 años), certificado de estudios vigente (hijos estudiantes hasta 25 años), dictamen Medicina Legal o certificación de contador (<260 UVT ingresos para padres/cónyuge).',
    guideWhereHow:
      'Reúne registros civiles en notaría/registraduría, solicita certificado de estudio en universidad/colegio y guarda certificación contable si aplica.',
    declarationImpactLine:
      'Cédula General — Deducción Art. 387 (Casilla 37 dentro del 40%) + Deducción especial Art. 336-5 (Casilla 139 fuera del 40% en Rentas de Trabajo).',
    recommendedTiming: '2 a 3 meses antes de declarar',
    linkedDocCategory: 'credito_medicina',
    linkedSubfolder: '02_certificados_soportes',
  },
  {
    id: 'chk-24',
    order: 24,
    categoryKey: 'deducciones_dentro_40',
    categoryLabel: '4. Deducciones dentro del 40% (1.340 UVT)',
    name: 'Certificado Anual de GMF — 4x1.000 Pagado (Deducible 50%)',
    whatIs:
      'Constancia bancaria anual que suma el total del impuesto 4x1.000 descontado de tus cuentas de ahorro, corrientes o billeteras digitales.',
    purpose:
      'Te permite deducir el 50% de todo el 4x1.000 pagado en el año aunque no tenga relación con tu actividad laboral o comercial.',
    requirements:
      'Certificado tributario oficial emitido por cada entidad financiera o fintech donde se causó el Gravamen a los Movimientos Financieros.',
    guideWhereHow:
      'Descárgalo en el menú "Certificados Tributarios" de cada banco, Nequi, Daviplata o cooperativa.',
    declarationImpactLine:
      'Cédula General — Deducciones Imputables (50% del GMF certificado en Casilla 37/63/77 dentro del tope global del 40% / 1.340 UVT).',
    recommendedTiming: 'Entre febrero y abril',
    linkedDocCategory: 'extractos_bancarios',
    linkedSubfolder: '02_certificados_soportes',
  },
  {
    id: 'chk-25',
    order: 25,
    categoryKey: 'deducciones_dentro_40',
    categoryLabel: '4. Deducciones dentro del 40% (1.340 UVT)',
    name: 'Intereses Crédito Educativo ICETEX (Tope 100 UVT/año)',
    whatIs:
      'Certificado oficial emitido por el ICETEX detallando el total de intereses efectivamente pagados durante el año gravable por crédito educativo propio.',
    purpose:
      'Deduce hasta 100 UVT anuales (Art. 119 Par. 2 E.T.) disminuyendo la renta líquida gravable dentro del límite global del 40%.',
    requirements:
      'Certificado anual de intereses pagados emitido por ICETEX a nombre del contribuyente titular del crédito.',
    guideWhereHow:
      'Ingresa a portal.icetex.gov.co -> Autogestión / Certificados Tributarios -> descarga el reporte de intereses pagados del año.',
    declarationImpactLine:
      'Cédula General — Deducciones Imputables (Casilla 37 / 63 hasta 100 UVT anuales dentro del 40% / 1.340 UVT).',
    recommendedTiming: 'Entre febrero y mayo',
    linkedDocCategory: 'credito_medicina',
    linkedSubfolder: '02_certificados_soportes',
  },
  {
    id: 'chk-26',
    order: 26,
    categoryKey: 'deducciones_fuera_40',
    categoryLabel: '5. Deducciones y Descuentos fuera del 40%',
    name: 'Compras Personales con Factura Electrónica (Deducción 1% · Hasta 240 UVT)',
    whatIs:
      'Facturas electrónicas de venta de tus compras personales emitidas a tu cédula/NIT y pagadas con tarjeta débito, crédito o transferencia bancaria.',
    purpose:
      'Deduce el 1% del valor total de tus compras personales hasta 240 UVT POR FUERA del límite global del 40% / 1.340 UVT (Art. 336 Num. 5 E.T.).',
    requirements:
      'Facturas electrónicas validadas ante la DIAN a tu nombre con medio de pago electrónico verificable (no efectivo, ni duplicado como costo).',
    guideWhereHow:
      'Exige siempre factura electrónica con tu cédula al comprar y consulta el listado anual en catalogo-vpfe.dian.gov.co -> Facturando electrónicamente.',
    declarationImpactLine:
      'Casilla 140 de tu Declaración de Renta (Deducción especial 1% compras con factura electrónica — 100% fuera del límite del 40% / 1.340 UVT).',
    recommendedTiming: 'Durante todo el año / corte 31 de diciembre',
    linkedDocCategory: 'facturas_electronicas',
    linkedSubfolder: '02_certificados_soportes',
  },
  {
    id: 'chk-27',
    order: 27,
    categoryKey: 'deducciones_fuera_40',
    categoryLabel: '5. Deducciones y Descuentos fuera del 40%',
    name: 'Donaciones a Entidades ESAL / RTE o Entidades Públicas (Descuento 25% Art. 257 E.T.)',
    whatIs:
      'Certificado formal de donación firmado por revisor fiscal/contador y representante legal de una fundación ESAL del Régimen Tributario Especial o entidad pública.',
    purpose:
      'No solo deduce base gravable: resta el 25% del valor donado DIRECTAMENTE del impuesto a pagar como descuento tributario (por fuera del 40%).',
    requirements:
      'Certificado oficial bajo requisitos del Art. 1.2.1.4.3 DUR 1625/2016 y copia del RUT de la entidad demostrando calificación vigente en el RTE.',
    guideWhereHow:
      'Solicita el certificado tributario anual a la fundación o universidad beneficiaria antes de marzo.',
    declarationImpactLine:
      'Sección Descuentos Tributarios de tu Declaración de Renta — Casilla 122 / 125 (resta directamente del Impuesto Neto de Renta, sujeto a tope combinado Art. 258 E.T.).',
    recommendedTiming: 'Al cierre del año / 3 meses antes de declarar',
    linkedDocCategory: 'credito_medicina',
    linkedSubfolder: '02_certificados_soportes',
  },
  {
    id: 'chk-28',
    order: 28,
    categoryKey: 'ingresos',
    categoryLabel: '3. Ingresos y Retenciones',
    name: 'Certificados de Retención por Otras Rentas / Impuestos Pagados en el Exterior',
    whatIs:
      'Comprobantes de impuestos de renta retenidos o pagados en otros países sobre ingresos incluidos en Colombia, más retenciones por rendimientos, arriendos o ventas.',
    purpose:
      'Evita la doble tributación internacional descontando en Colombia el impuesto pagado en el exterior (Art. 254 E.T.) y acredita retenciones locales.',
    requirements:
      'Certificados fiscales del exterior apostillados o formularios equivalentes (ej. W-2 / 1042-S / 1099 en EE. UU.) y certificados Art. 381 locales.',
    guideWhereHow:
      'Descarga tus certificados fiscales extranjeros en la autoridad/bróker del país correspondiente y pide certificados locales antes de abril.',
    declarationImpactLine:
      'Casilla 121 (Descuento por impuestos pagados en el exterior Art. 254 E.T.) y Casilla 131 (Retenciones en la fuente año gravable).',
    recommendedTiming: 'Entre marzo y junio',
    linkedDocCategory: 'ingresos_retenciones',
    linkedSubfolder: '02_certificados_soportes',
  },
];

export function createDefaultDocumentsForYear(year: TaxYear): YearDocumentItem[] {
  return [
    {
      id: `doc-${year}-rut`,
      category: 'rut_actualizado',
      subfolder: '01_rut_identificacion',
      categoryLabel: 'RUT actualizado e identificación',
      name: `RUT DIAN y Documento de Identidad (${year})`,
      ready: false,
    },
    {
      id: `doc-${year}-ingresos`,
      category: 'ingresos_retenciones',
      subfolder: '02_certificados_soportes',
      categoryLabel: 'Certificados de ingresos y retenciones (F220)',
      name: `Certificados laborales / Formulario 220 (${year})`,
      ready: false,
    },
    {
      id: `doc-${year}-extractos`,
      category: 'extractos_bancarios',
      subfolder: '02_certificados_soportes',
      categoryLabel: 'Extractos bancarios y GMF (4x1000)',
      name: `Extractos bancarios y saldos a 31 de diciembre (${year})`,
      ready: false,
    },
    {
      id: `doc-${year}-deducciones`,
      category: 'credito_medicina',
      subfolder: '02_certificados_soportes',
      categoryLabel: 'Vivienda, ICETEX y Medicina prepagada',
      name: `Certificados de vivienda, ICETEX, prepagada o dependientes (${year})`,
      ready: false,
    },
    {
      id: `doc-${year}-facturas`,
      category: 'facturas_electronicas',
      subfolder: '02_certificados_soportes',
      categoryLabel: 'Facturas electrónicas (1% Casilla 140)',
      name: `Soporte de facturas electrónicas y deducción 1% (${year})`,
      ready: false,
    },
  ];
}

export function createDefaultDeclarationsForYear(
  year: TaxYear,
  config?: GlobalTaxYearConfig
): DeclarationEntry[] {
  return [
    {
      id: `decl-${year}-210`,
      formCode: config?.defaultFormCode || 'Declaración de Renta Persona Natural',
      formNumber: '',
      title:
        config?.defaultDeclarationTitle ||
        `Declaración de Renta Año Gravable ${year}`,
      periodLabel: `Año Gravable ${year}`,
      filingDate: 'Por presentar',
      amountCop: 0,
      balanceType: 'cero',
      status: year === 2025 || year === 2026 ? 'En preparación' : 'Pendiente',
      subfolder: '03_declaraciones_490',
    },
  ];
}

export function createInitialYearFolder(
  year: TaxYear,
  config?: GlobalTaxYearConfig
): TaxYearFolder {
  const statusLabel =
    config?.statusLabel ||
    (year === 2026
      ? 'Año Gravable en Cierre / Vigente'
      : 'Año Gravable Programado');

  const initialChecklistStates: Record<string, ChecklistItemStatus> = {};
  for (const item of MASTER_DOCUMENT_CHECKLIST) {
    initialChecklistStates[item.id] = 'pendiente';
  }

  return {
    year,
    createdAt: new Date().toISOString(),
    statusLabel,
    declarations: createDefaultDeclarationsForYear(year, config),
    documents: createDefaultDocumentsForYear(year),
    checklistStates: initialChecklistStates,
  };
}

export function loadAllYearFolders(
  uid: string,
  globalConfigs: GlobalTaxYearConfig[],
  userAssignedFolders: UserTaxFolderRecord[] = []
): Record<TaxYear, TaxYearFolder> {
  let savedMap: Partial<Record<TaxYear, TaxYearFolder>> = {};
  try {
    const raw = localStorage.getItem(`${FOLDERS_PREFIX}${uid}`);
    if (raw) {
      savedMap = JSON.parse(raw) as Partial<Record<TaxYear, TaxYearFolder>>;
    }
  } catch {
    savedMap = {};
  }

  const allYears = Array.from(
    new Set<number>([
      ...BASELINE_ARCHIVE_YEARS,
      ...globalConfigs.map((g) => g.year),
      ...userAssignedFolders.map((u) => u.year),
    ])
  )
    .filter((yr) => yr >= MIN_ARCHIVE_TAX_YEAR)
    .sort((a, b) => a - b);

  const nextFolders: Record<TaxYear, TaxYearFolder> = {};
  for (const yr of allYears) {
    const cfg = globalConfigs.find((g) => g.year === yr);
    const assigned = userAssignedFolders.find((u) => u.year === yr);
    const localExisting = savedMap[yr];
    const baseFolder = localExisting
      ? {
          ...localExisting,
          statusLabel: assigned?.statusLabel || cfg?.statusLabel || localExisting.statusLabel,
        }
      : createInitialYearFolder(yr, cfg);

    // Merge remote declarations and documents stored in users/{uid}/folders/{year}
    const mergedDeclarationsMap = new Map<string, DeclarationEntry>();
    for (const d of baseFolder.declarations) {
      mergedDeclarationsMap.set(d.id, d);
    }
    for (const remoteDecl of assigned?.declarations || []) {
      const localVersion = mergedDeclarationsMap.get(remoteDecl.id);
      mergedDeclarationsMap.set(remoteDecl.id, {
        ...(localVersion || {}),
        ...remoteDecl,
        receiptPdfDataUrl:
          remoteDecl.receiptPdfDataUrl || localVersion?.receiptPdfDataUrl,
      });
    }

    const mergedDocsMap = new Map<string, YearDocumentItem>();
    for (const docItem of baseFolder.documents) {
      mergedDocsMap.set(docItem.id, docItem);
    }
    for (const remoteDoc of assigned?.documents || []) {
      const localVersion = mergedDocsMap.get(remoteDoc.id);
      mergedDocsMap.set(remoteDoc.id, {
        ...(localVersion || {}),
        ...remoteDoc,
        fileDataUrl: remoteDoc.fileDataUrl || localVersion?.fileDataUrl,
      });
    }

    const mergedChecklist: Record<string, ChecklistItemStatus> = {};
    for (const chk of MASTER_DOCUMENT_CHECKLIST) {
      mergedChecklist[chk.id] =
        assigned?.checklistStates?.[chk.id] ||
        baseFolder.checklistStates?.[chk.id] ||
        'pendiente';
    }

    nextFolders[yr] = {
      ...baseFolder,
      statusLabel: assigned?.statusLabel || baseFolder.statusLabel,
      declarations: Array.from(mergedDeclarationsMap.values()),
      documents: Array.from(mergedDocsMap.values()),
      checklistStates: mergedChecklist,
    };
  }

  saveAllYearFolders(uid, nextFolders);
  return nextFolders;
}

export function saveAllYearFolders(
  uid: string,
  folders: Record<TaxYear, TaxYearFolder>
): void {
  try {
    localStorage.setItem(`${FOLDERS_PREFIX}${uid}`, JSON.stringify(folders));
  } catch (err) {
    console.error('No se pudieron guardar las carpetas por Año Gravable:', err);
  }
}

export function saveDiagnosticToYearFolder(
  uid: string,
  folders: Record<TaxYear, TaxYearFolder>,
  year: TaxYear,
  diagnostic: ThresholdDiagnosticSaved
): Record<TaxYear, TaxYearFolder> {
  const currentFolder = folders[year] ?? createInitialYearFolder(year);
  const updated: Record<TaxYear, TaxYearFolder> = {
    ...folders,
    [year]: {
      ...currentFolder,
      savedDiagnostic: diagnostic,
    },
  };
  saveAllYearFolders(uid, updated);
  return updated;
}
