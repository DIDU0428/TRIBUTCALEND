import { FileCheck2, Lock, ShieldCheck, X } from 'lucide-react';

interface DataPolicyModalProps {
  open: boolean;
  onClose: () => void;
  onAccept?: () => void;
}

export function DataPolicyModal({
  open,
  onClose,
  onAccept,
}: DataPolicyModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[#17133F]/55 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="data-policy-title"
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-3xl border border-[#17133F]/10 bg-white shadow-2xl overflow-hidden"
      >
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-[#17133F]/8 bg-gradient-to-r from-[#F4EEFF] to-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#5b21b6] text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#5b21b6]">
                Ley 1581 de 2012 · Decreto 1377 de 2013
              </p>
              <h2
                id="data-policy-title"
                className="text-lg font-bold text-[#17133F]"
              >
                Política de Tratamiento de Datos Personales
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar política de datos"
            className="rounded-xl p-2 text-[#5E5A80] hover:bg-white hover:text-[#17133F] transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4 text-xs text-[#17133F]/85 leading-relaxed">
          <div className="rounded-2xl border border-[#5b21b6]/15 bg-[#FAF9FE] p-4">
            <p className="font-bold text-[#17133F]">
              1. Responsable del Tratamiento
            </p>
            <p className="mt-1 text-[#5E5A80]">
              <strong>TRIBUTCALEND</strong>, plataforma tecnológica tributaria independiente liderada por{' '}
              <strong>Aldair Didu Mercado Navarro</strong> (Contador Público Certificado, Cartagena de Indias, Colombia, correo de contacto:{' '}
              <span className="font-semibold text-[#4F1D96]">didu0428@gmail.com</span>).
            </p>
          </div>

          <div>
            <p className="font-bold text-[#17133F]">
              2. Finalidad de la recolección de datos
            </p>
            <ul className="mt-1.5 list-disc pl-5 space-y-1 text-[#5E5A80]">
              <li>
                Calcular automáticamente tu calendario personalizado de vencimientos tributarios DIAN con base en tu cédula/NIT, régimen y responsabilidades.
              </li>
              <li>
                Extraer campos fiscales cuando adjuntas voluntariamente tu RUT para agilizar la configuración de tu cuenta.
              </li>
              <li>
                Contactarte por correo electrónico, teléfono o WhatsApp cuando solicites asesoría contable o para enviarte recordatorios de obligaciones y vigencia de tu suscripción.
              </li>
              <li>
                Permitir al administrador autorizado gestionar soporte técnico, carpetas por año gravable y estado de planes dentro de la plataforma.
              </li>
            </ul>
          </div>

          <div>
            <p className="font-bold text-[#17133F]">
              3. Seguridad, confidencialidad y no comercialización
            </p>
            <p className="mt-1 text-[#5E5A80]">
              Tu información se resguarda con autenticación segura y reglas de acceso por propietario. TRIBUTCALEND nunca vende, alquila ni cede bases de datos personales a terceros ajenos a la prestación del servicio contable y tecnológico.
            </p>
          </div>

          <div>
            <p className="font-bold text-[#17133F]">
              4. Derechos del Titular (Habeas Data)
            </p>
            <p className="mt-1 text-[#5E5A80]">
              Como titular de los datos personales tienes derecho en cualquier momento a conocer, actualizar, rectificar tu información desde la sección{' '}
              <strong>Configuración</strong>, o solicitar la revocatoria de autorización y supresión de tu cuenta escribiendo a{' '}
              <span className="font-semibold text-[#17133F]">didu0428@gmail.com</span>.
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-[#10B981]/25 bg-[#ECFDF5]/60 px-4 py-3 text-[#065F46]">
            <Lock className="h-4 w-4 shrink-0 text-[#10B981]" />
            <span>
              Al marcar la casilla de aceptación autorizas el tratamiento de tus datos conforme a estas finalidades legales en Colombia.
            </span>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-[#17133F]/8 bg-[#FAF9FE] flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#17133F]/15 bg-white px-4 py-2 text-xs font-semibold text-[#17133F] hover:bg-[#FAF9FE]"
          >
            Cerrar
          </button>
          {onAccept && (
            <button
              type="button"
              onClick={() => {
                onAccept();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#5b21b6] to-[#321080] px-5 py-2 text-xs font-bold text-white hover:opacity-95"
            >
              <FileCheck2 className="h-4 w-4" />
              <span>Aceptar política y continuar</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
