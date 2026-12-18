import { AlertTriangle, Printer, ShieldCheck, Sparkles, X } from 'lucide-react';
import sealImg from '../assets/images/tributcalend_seal_1797183979367.jpg';
import {
  MASTER_DOCUMENT_CATEGORIES,
  getChecklistDocEnrichedFields,
  type MasterChecklistDocItem,
} from '../utils/yearFolders';
import type { FiscalProfile, TaxYear, UserProfile } from '../types';

export interface PersonaNaturalSourceOption {
  id: string;
  label: string;
  description: string;
  docIds: string[];
  commonErrors: string[];
}

export const PERSONA_NATURAL_SOURCE_OPTIONS: PersonaNaturalSourceOption[] = [
  {
    id: 'salarios_f220',
    label: 'Asalariado (Certificado 220)',
    description:
      'Certificado de Ingresos y Retenciones laborales, cesantías, aportes obligatorios y exógena DIAN.',
    docIds: ['chk-01', 'chk-02', 'chk-03', 'chk-04', 'chk-05', 'chk-16', 'chk-24'],
    commonErrors: [
      'Olvidar incluir cesantías consignadas al fondo o retiros parciales del año gravable.',
      'No validar que las retenciones del certificado laboral coincidan con la exógena DIAN.',
    ],
  },
  {
    id: 'honorarios_independiente',
    label: 'Independiente / Servicios Personales',
    description:
      'Cuentas de cobro, certificados Art. 381 E.T., planilla PILA como independiente y gastos procedentes.',
    docIds: ['chk-01', 'chk-02', 'chk-03', 'chk-04', 'chk-06', 'chk-14', 'chk-24'],
    commonErrors: [
      'Deducir gastos personales sin relación de causalidad o sin factura electrónica válida.',
      'No pagar oportunamente la seguridad social (PILA) sobre honorarios recibidos.',
    ],
  },
  {
    id: 'pensiones',
    label: 'Pensionado',
    description:
      'Certificado anual de mesadas pensionales (Colpensiones o fondo privado / exterior) y aportes a salud.',
    docIds: ['chk-01', 'chk-03', 'chk-04', 'chk-07', 'chk-14'],
    commonErrors: [
      'Creer que por estar exenta la pensión hasta 1.000 UVT/mes no existe deber formal de declarar.',
      'Omitir ingresos adicionales por arriendos o CDTs al revisar topes de 1.400 UVT.',
    ],
  },
  {
    id: 'rentista_capital',
    label: 'Rentista de Capital (Arriendos / Intereses)',
    description:
      'Contratos de arrendamiento, rendimientos financieros, intereses, prediales y gastos de mantenimiento deducibles.',
    docIds: ['chk-01', 'chk-02', 'chk-03', 'chk-04', 'chk-08', 'chk-09', 'chk-12', 'chk-13', 'chk-14', 'chk-19'],
    commonErrors: [
      'Olvidar restar el componente inflacionario no gravado en rendimientos financieros bancarios.',
      'No conservar facturas electrónicas de reparaciones o administración para deducirlas de los arriendos.',
    ],
  },
  {
    id: 'comerciante',
    label: 'Comerciante / No Obligado a Contabilidad',
    description:
      'Soporte de ventas, inventarios, compras con factura electrónica, costos procedentes y extractos bancarios.',
    docIds: ['chk-01', 'chk-03', 'chk-04', 'chk-08', 'chk-12', 'chk-13', 'chk-14', 'chk-19', 'chk-20'],
    commonErrors: [
      'Mezclar cuentas personales con ingresos del negocio sin conciliar consignaciones.',
      'Superar el tope de ingresos brutos o consignaciones (1.400 UVT) sin llevar control mensual.',
    ],
  },
  {
    id: 'inversionista_cripto',
    label: 'Inversionista (Acciones, CDTs, Dividendos, Cripto)',
    description:
      'Certificados de CDTs, cuentas bancarias, fiducias, dividendos, acciones, seguros con ahorro y criptoactivos.',
    docIds: ['chk-01', 'chk-04', 'chk-08', 'chk-11', 'chk-14', 'chk-15', 'chk-17', 'chk-18', 'chk-24'],
    commonErrors: [
      'Declarar criptoactivos a valor de mercado en vez de su costo fiscal de adquisición.',
      'Omitir rendimientos financieros pequeños o certificados del 4x1000 (GMF).',
    ],
  },
  {
    id: 'exterior',
    label: 'Colombiano en el Exterior',
    description:
      'Control de días en Colombia (Art. 10 E.T.), movimiento migratorio, activos e impuestos pagados en el exterior.',
    docIds: ['chk-01', 'chk-02', 'chk-03', 'chk-04', 'chk-11', 'chk-14', 'chk-28'],
    commonErrors: [
      'Superar los 183 días continuos o discontinuos en 365 días sin validar residencia fiscal.',
      'Confundir la obligación sobre patrimonio en Colombia con exención por vivir fuera del país.',
    ],
  },
  {
    id: 'inmuebles',
    label: 'Propietario de Inmuebles / Vehículos',
    description:
      'Prediales, escrituras, avalúo catastral, vehículos a costo histórico y mejoras patrimoniales.',
    docIds: ['chk-01', 'chk-03', 'chk-09', 'chk-10', 'chk-19'],
    commonErrors: [
      'Declarar el inmueble por debajo del mayor valor entre avalúo catastral y costo fiscal.',
      'Declarar vehículos por avalúo comercial en lugar del costo histórico de adquisición.',
    ],
  },
  {
    id: 'hipoteca_icetex',
    label: 'Crédito Hipotecario / ICETEX / Deudas',
    description:
      'Certificados de intereses de vivienda (Art. 119 E.T.), ICETEX, créditos bancarios y deudas fecha cierta.',
    docIds: ['chk-01', 'chk-19', 'chk-20', 'chk-21', 'chk-25'],
    commonErrors: [
      'Tomar el valor total de la cuota del crédito en lugar de únicamente los intereses pagados.',
      'Declarar deudas con particulares sin documento de fecha cierta autenticado antes del 31 de diciembre.',
    ],
  },
  {
    id: 'medicina_prepagada',
    label: 'Medicina Prepagada y AFC / FPV',
    description:
      'Certificados anuales de planes complementarios de salud (192 UVT) y ahorro programado AFC / RAIS.',
    docIds: ['chk-01', 'chk-17', 'chk-22'],
    commonErrors: [
      'Incluir recibos de citas particulares o medicamentos en lugar del certificado anual de prepagada.',
    ],
  },
  {
    id: 'dependientes',
    label: 'Dependientes Económicos',
    description:
      'Registro civil, certificados de estudio hasta 25 años (Ley 2388/2025) — beneficio dentro y fuera del 40%.',
    docIds: ['chk-01', 'chk-23'],
    commonErrors: [
      'Aplicar el mismo dependiente en las declaraciones de ambos padres al mismo tiempo.',
      'No conservar el certificado de estudios o de dependencia económica actualizado.',
    ],
  },
  {
    id: 'factura_electronica_1',
    label: 'Factura Electrónica 1% y Donaciones',
    description:
      'Deducción del 1% en compras electrónicas (240 UVT) y descuento del 25% por donaciones ESAL (fuera del 40%).',
    docIds: ['chk-01', 'chk-26', 'chk-27'],
    commonErrors: [
      'Incluir compras pagadas en efectivo (la norma exige pago por tarjeta o transferencia bancaria).',
      'Usar facturas electrónicas a nombre de un tercero o de compras que ya se tomaron como costo.',
    ],
  },
];

interface FlagshipChecklistPdfModalProps {
  open: boolean;
  onClose: () => void;
  taxYear: TaxYear;
  userProfile: UserProfile;
  fiscalProfile?: FiscalProfile;
  selectedSourceIds: string[];
  items: MasterChecklistDocItem[];
}

export function FlagshipChecklistPdfModal({
  open,
  onClose,
  taxYear,
  userProfile,
  fiscalProfile,
  selectedSourceIds,
  items,
}: FlagshipChecklistPdfModalProps) {
  if (!open) return null;

  const activeSources = PERSONA_NATURAL_SOURCE_OPTIONS.filter((s) =>
    selectedSourceIds.includes(s.id)
  );
  const fullName =
    fiscalProfile?.fullName || userProfile.displayName || 'Contribuyente';
  const docLabel = fiscalProfile?.documentNumber
    ? `${fiscalProfile.documentType || 'CC'} ${fiscalProfile.documentNumber}`
    : 'Sin documento registrado';
  const nitDigits =
    fiscalProfile?.lastNitDigits || userProfile.lastNitDigits || '00';
  const email = fiscalProfile?.email || userProfile.email || '';

  const aggregatedErrors = Array.from(
    new Set(activeSources.flatMap((src) => src.commonErrors))
  );

  // Agrupar soportes por las 6 secciones oficiales contables
  const groupedSections = MASTER_DOCUMENT_CATEGORIES.map((cat) => ({
    category: cat,
    docs: items.filter((it) => it.categoryKey === cat.key),
  })).filter((g) => g.docs.length > 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#0F172A]/55 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pdf-checklist-title"
        className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-3xl border border-[#DDD6FE] bg-white shadow-2xl"
      >
        {/* Barra superior de acciones (no se imprime) */}
        <div className="no-print sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-md px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="tc-icon-3d flex h-9 w-9 items-center justify-center rounded-xl text-white">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="pdf-checklist-title"
                className="text-sm font-bold text-[#0F172A]"
              >
                Guía Personalizada Lista para Imprimir o Guardar en PDF
              </h2>
              <p className="text-[11px] text-[#334155]">
                {items.length} soporte(s) organizados en {groupedSections.length}{' '}
                bloque(s) contables · Año Gravable {taxYear}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="tc-btn-3d inline-flex items-center gap-2 px-4 py-2 text-xs font-bold"
            >
              <Printer className="h-4 w-4" />
              <span>Imprimir / Descargar PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar vista de impresión"
              className="tc-btn-3d-secondary p-2"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Hoja Imprimible (#checklist-pdf-print-sheet en theme.css @media print) */}
        <div
          id="checklist-pdf-print-sheet"
          className="p-6 sm:p-8 space-y-6 bg-white text-[#0F172A]"
        >
          <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-2 border-[#4C1D95] pb-5">
            <div className="flex items-center gap-3.5">
              <img
                src={sealImg}
                alt="Sello Oficial TRIBUTCALEND"
                className="h-14 w-14 rounded-2xl object-cover border border-[#DDD6FE] shadow-xs"
              />
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#4C1D95]">
                  TRIBUTCALEND · Calendario Tributario Personas Naturales
                </p>
                <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F172A]">
                  Guía de Alistamiento Documental · Declaración de Renta
                </h1>
                <p className="text-xs text-[#334155]">
                  Personas Naturales (Colombia y Exterior) · Año Gravable {taxYear}
                </p>
              </div>
            </div>
            <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-4 py-2.5 text-right shrink-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#4C1D95]">
                Últimos 2 dígitos NIT/CC
              </p>
              <p className="font-tabular text-2xl font-extrabold text-[#2E1065]">
                {nitDigits}
              </p>
            </div>
          </header>

          {/* Ficha del Contribuyente */}
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                Contribuyente
              </p>
              <p className="mt-0.5 font-bold text-[#0F172A]">{fullName}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                Documento / Identificación
              </p>
              <p className="mt-0.5 font-tabular font-bold text-[#0F172A]">
                {docLabel}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                Correo registrado
              </p>
              <p className="mt-0.5 font-semibold text-[#334155] truncate">
                {email}
              </p>
            </div>
          </section>

          {/* Fuentes seleccionadas */}
          <section className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF]/60 p-4 space-y-2">
            <p className="text-xs font-bold text-[#2E1065] flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-[#4C1D95]" />
              <span>Perfiles, fuentes de ingreso y deducciones seleccionados:</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {activeSources.length > 0 ? (
                activeSources.map((src) => (
                  <span
                    key={src.id}
                    className="rounded-lg border border-[#DDD6FE] bg-white px-2.5 py-1 text-[11px] font-bold text-[#4C1D95]"
                  >
                    {src.label}
                  </span>
                ))
              ) : (
                <span className="text-xs text-[#334155]">
                  Guía general completa ({items.length} fichas maestras DIAN).
                </span>
              )}
            </div>
          </section>

          {/* Errores frecuentes a evitar según el perfil */}
          {aggregatedErrors.length > 0 && (
            <section className="rounded-2xl border border-amber-300 bg-amber-50/70 p-4 space-y-2 break-inside-avoid">
              <p className="text-xs font-extrabold text-amber-900 flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
                <span>
                  Errores frecuentes que debes evitar en tu declaración según tu
                  perfil:
                </span>
              </p>
              <ul className="space-y-1 text-xs text-amber-950 list-disc pl-5">
                {aggregatedErrors.map((errText, idx) => (
                  <li key={idx}>{errText}</li>
                ))}
              </ul>
            </section>
          )}

          {/* Listado organizado por las 6 secciones contables */}
          <section className="space-y-5">
            {groupedSections.map(({ category, docs }) => (
              <div key={category.key} className="space-y-3">
                <div className="flex items-center justify-between gap-2 border-b border-[#DDD6FE] pb-1.5">
                  <h2 className="text-sm font-extrabold text-[#4C1D95] uppercase tracking-wide">
                    {category.label}
                  </h2>
                  <span className="text-[11px] font-bold text-[#64748B] font-tabular">
                    {docs.length} soporte(s)
                  </span>
                </div>

                {docs.map((item) => {
                  const enriched = getChecklistDocEnrichedFields(item);
                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-2.5 break-inside-avoid"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-2">
                        <div>
                          <span className="text-[11px] font-bold text-[#4C1D95] font-tabular">
                            Guía #{item.order} · {category.shortLabel}
                          </span>
                          <h3 className="text-sm font-extrabold text-[#0F172A]">
                            {item.name}
                          </h3>
                        </div>
                        <span className="rounded-md border border-[#DDD6FE] bg-[#F5F3FF] px-2.5 py-0.5 text-[10px] font-bold text-[#2E1065] font-tabular">
                          Plazo ideal: {enriched.idealTimeline}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs leading-relaxed">
                        <div>
                          <p className="font-bold text-[#2E1065]">
                            Quién lo expide:
                          </p>
                          <p className="mt-0.5 text-[#334155]">
                            {enriched.issuer}
                          </p>
                        </div>
                        <div>
                          <p className="font-bold text-[#4C1D95]">
                            Cómo solicitarlo / descargarlo:
                          </p>
                          <p className="mt-0.5 text-[#334155]">
                            {item.guideWhereHow}
                          </p>
                        </div>
                        <div className="md:col-span-2">
                          <p className="font-bold text-[#0F172A]">
                            Datos clave a validar:
                          </p>
                          <p className="mt-0.5 text-[#334155]">
                            {item.requirements}
                          </p>
                        </div>
                      </div>
                      <p className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-3 py-2 text-[11px] font-semibold text-[#065F46]">
                        Por qué optimiza tu impuesto:{' '}
                        {enriched.taxOptimizationReason}
                      </p>
                    </div>
                  );
                })}
              </div>
            ))}
          </section>

          <footer className="border-t border-[#E2E8F0] pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-[#64748B]">
            <p>
              Privacidad Cero-Subida: este checklist guía tus soportes personales
              sin almacenar extractos en la nube.
            </p>
            <p className="font-tabular font-semibold text-[#4C1D95]">
              Generado el {new Date().toLocaleDateString('es-CO')} · Sello Oficial
              TRIBUTCALEND
            </p>
          </footer>
        </div>
      </div>
    </div>
  );
}
