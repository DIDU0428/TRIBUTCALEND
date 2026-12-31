import React, { useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  Building2,
  CheckCircle2,
  Download,
  FileCheck2,
  Landmark,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Wallet,
} from 'lucide-react';

interface ChecklistState {
  fullName: string;
  taxYear: number;
  patrimonio: string[];
  ingresos: string[];
  deducciones: string[];
  bancos: string[];
  savedAt?: string;
}

const STORAGE_PREFIX = 'tc_smart_checklist_year_v2_';

const PATRIMONIO_OPTS = [
  { id: 'inmuebles', label: 'Bienes inmuebles (casas, aptos, lotes)', doc: 'Recibo de impuesto predial o escritura pública con valor patrimonial / avalúo catastral.' },
  { id: 'vehiculos', label: 'Vehículos (carros, motos)', doc: 'Tarjeta de propiedad y recibo de impuesto vehicular del año gravable.' },
  { id: 'acciones', label: 'Acciones, cuotas sociales o empresas', doc: 'Certificado de composición accionaria / valor intrínseco o extracto de bolsa.' },
  { id: 'cdt', label: 'CDTs, fondos o inversiones', doc: 'Certificado tributario de saldos a 31 de diciembre y rendimientos financieros.' },
  { id: 'cxc', label: 'Cuentas por cobrar o préstamos a terceros', doc: 'Contrato, pagaré o soporte del saldo adeudado a tu favor a 31 de diciembre.' },
  { id: 'cripto', label: 'Criptoactivos o activos en el exterior', doc: 'Extractos de exchanges / cuentas en el exterior con saldo y costo fiscal a 31 de diciembre.' },
  { id: 'deudas', label: 'Deudas / pasivos (hipoteca, crédito vehículo, tarjetas)', doc: 'Certificado anual de saldo de deuda a 31 de diciembre emitido por cada entidad.' },
];

const INGRESOS_OPTS = [
  { id: 'salario', label: 'Empleado / Asalariado', doc: 'Formulario 220 (Certificado de Ingresos y Retenciones) y certificado de cesantías.' },
  { id: 'independiente', label: 'Independiente / Prestación de servicios', doc: 'Facturas electrónicas emitidas, contratos, certificados de retención y planillas PILA.' },
  { id: 'pension', label: 'Pensionado', doc: 'Certificado anual de mesadas pensionales (Colpensiones o fondo privado).' },
  { id: 'arriendo', label: 'Arrendamientos / Rentas de capital', doc: 'Contratos de arrendamiento, relación de ingresos, expensas y certificados de retención.' },
  { id: 'dividendos', label: 'Dividendos / Participaciones / Rendimientos', doc: 'Certificados de dividendos gravados y no gravados y rendimientos financieros.' },
  { id: 'venta_activos', label: 'Venta de inmuebles, vehículos o inversiones', doc: 'Escritura/contrato de compraventa, costo fiscal de adquisición y retención en notaría.' },
];

const DEDUCCIONES_OPTS = [
  { id: 'dependientes', label: 'Dependientes económicos', doc: 'Registro civil, certificado de estudios o medicina legal (hasta 4 dependientes; Ley 2646/2026 ajusta la adicional a 40 UVT desde AG 2027).' },
  { id: 'vivienda', label: 'Intereses de crédito hipotecario / leasing', doc: 'Certificado anual de intereses pagados por crédito de vivienda.' },
  { id: 'prepagada', label: 'Medicina prepagada / seguros de salud', doc: 'Certificado anual tributario de pagos por medicina prepagada o plan complementario.' },
  { id: 'afc_fvp', label: 'Cuentas AFC y pensiones voluntarias (FVP)', doc: 'Certificado tributario de aportes voluntarios del año gravable.' },
  { id: 'fe_1pct', label: 'Facturación electrónica (beneficio 1%)', doc: 'Relación de facturas electrónicas pagadas por medios electrónicos a tu nombre.' },
  { id: 'donaciones', label: 'Donaciones a entidades sin ánimo de lucro', doc: 'Certificado de donación expedido por entidad del Régimen Tributario Especial.' },
];

const BANCOS_OPTS = [
  { id: 'bancolombia', label: 'Bancolombia', how: 'Sucursal Virtual Personas → Documentos → Certificados Tributarios → Renta.' },
  { id: 'davivienda', label: 'Davivienda', how: 'App / Portal Davivienda → Certificaciones → Certificado Tributario Anual.' },
  { id: 'bogota', label: 'Banco de Bogotá', how: 'Banca Virtual → Productos → Descargar Certificado Tributario.' },
  { id: 'bbva', label: 'BBVA Colombia', how: 'BBVA Net → Perfil → Certificados → Tributario de Renta.' },
  { id: 'occidente', label: 'Banco de Occidente', how: 'Portal Transaccional → Solicitudes → Certificados Tributarios.' },
  { id: 'colpatria', label: 'Scotiabank Colpatria', how: 'Banca Virtual → Documentos y Certificados → Declaración de Renta.' },
  { id: 'itau', label: 'Itaú', how: 'Portal Clientes → Certificados → Certificado Tributario.' },
  { id: 'cajasocial', label: 'Banco Caja Social', how: 'Portal Web → Certificaciones → Tributaria Anual.' },
  { id: 'agrario', label: 'Banco Agrario', how: 'Banca Virtual → Certificados → Certificado de Renta.' },
  { id: 'avvillas', label: 'AV Villas', how: 'Banca Virtual → Consultas → Certificados Tributarios.' },
  { id: 'nequi', label: 'Nequi', how: 'Web Nequi → Entra a tu cuenta → Certificados → Declaración de Renta.' },
  { id: 'daviplata', label: 'Daviplata', how: 'App Daviplata → Más → Extractos y Certificaciones.' },
  { id: 'nu', label: 'Nu Colombia', how: 'App Nu → Perfil → Documentos → Certificado Tributario.' },
  { id: 'lulo', label: 'Lulo Bank', how: 'App Lulo → Perfil → Extractos y Certificados.' },
  { id: 'uala', label: 'Ualá / Billeteras / Fondos', how: 'App / Portal → Sección Documentos o Tributarios del año.' },
];

const STEPS = [
  { id: 1, title: 'Datos Personales', icon: UserCheck },
  { id: 2, title: 'Patrimonio', icon: Building2 },
  { id: 3, title: 'Ingresos', icon: Wallet },
  { id: 4, title: 'Deducciones', icon: BadgeCheck },
  { id: 5, title: 'Bancos y Préstamos', icon: Landmark },
];

const loadYearState = (year: number): ChecklistState => {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${year}`);
    if (raw) return JSON.parse(raw) as ChecklistState;
  } catch {
    // ignore
  }
  return { fullName: '', taxYear: year, patrimonio: [], ingresos: [], deducciones: [], bancos: [] };
};

export function SmartChecklistWizard() {
  const currentYear = new Date().getFullYear();
  const yearOptions = [currentYear - 2, currentYear - 1, currentYear, currentYear + 1].filter((y) => y >= 2023);
  const [selectedYear, setSelectedYear] = useState<number>(currentYear - 1);
  const [step, setStep] = useState<number>(1);
  const [state, setState] = useState<ChecklistState>(() => loadYearState(currentYear - 1));
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    setState(loadYearState(selectedYear));
  }, [selectedYear]);

  const toggleItem = (field: 'patrimonio' | 'ingresos' | 'deducciones' | 'bancos', id: string) => {
    setState((prev) => {
      const exists = prev[field].includes(id);
      return {
        ...prev,
        [field]: exists ? prev[field].filter((x) => x !== id) : [...prev[field], id],
      };
    });
  };

  const progressPct = useMemo(() => Math.round((step / STEPS.length) * 100), [step]);

  const totalDocs =
    3 +
    state.patrimonio.length +
    state.ingresos.length +
    state.deducciones.length +
    state.bancos.length;

  const saveForYear = () => {
    const payload: ChecklistState = { ...state, taxYear: selectedYear, savedAt: new Date().toISOString() };
    try {
      localStorage.setItem(`${STORAGE_PREFIX}${selectedYear}`, JSON.stringify(payload));
      setState(payload);
      setSavedNotice(`Checklist AG ${selectedYear} guardada correctamente.`);
      window.setTimeout(() => setSavedNotice(null), 3500);
    } catch {
      // ignore
    }
  };

  const resetCurrentYear = () => {
    const fresh: ChecklistState = { fullName: state.fullName, taxYear: selectedYear, patrimonio: [], ingresos: [], deducciones: [], bancos: [] };
    setState(fresh);
    setStep(1);
    try {
      localStorage.removeItem(`${STORAGE_PREFIX}${selectedYear}`);
    } catch {
      // ignore
    }
  };

  const exportPdf = () => {
    saveForYear();
    const listSection = (title: string, items: { title: string; detail: string }[]) =>
      items.length === 0
        ? ''
        : `<h2>${title}</h2><ul>${items.map((i) => `<li><strong>☐ ${i.title}:</strong> ${i.detail}</li>`).join('')}</ul>`;

    const personal = [
      { title: 'RUT actualizado', detail: 'Copia PDF vigente descargada desde muisca.dian.gov.co.' },
      { title: 'Usuario y clave DIAN', detail: 'Tenlos listos para la presentación (nunca los compartas en apps de terceros).' },
      { title: 'Información Exógena DIAN', detail: `Archivo Excel oficial AG ${selectedYear} sin editar.` },
    ];
    const pat = PATRIMONIO_OPTS.filter((o) => state.patrimonio.includes(o.id)).map((o) => ({ title: o.label, detail: o.doc }));
    const ing = INGRESOS_OPTS.filter((o) => state.ingresos.includes(o.id)).map((o) => ({ title: o.label, detail: o.doc }));
    const ded = DEDUCCIONES_OPTS.filter((o) => state.deducciones.includes(o.id)).map((o) => ({ title: o.label, detail: o.doc }));
    const ban = BANCOS_OPTS.filter((o) => state.bancos.includes(o.id)).map((o) => ({ title: o.label, detail: o.how }));

    const html = `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"/><title>Checklist Renta AG ${selectedYear} - TRIBUTCALEND</title><style>
      body{font-family:Georgia,serif;color:#0F172A;margin:38px 46px;line-height:1.58;font-size:10.5pt;}
      .hdr{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #047857;padding-bottom:12px;margin-bottom:20px;}
      .brand{font-family:Arial,sans-serif;font-size:19pt;font-weight:900;color:#2E1065;}
      .seal{font-family:Arial,sans-serif;background:#047857;color:#fff;padding:7px 14px;border-radius:6px;font-weight:800;font-size:9pt;}
      h2{font-family:Arial,sans-serif;font-size:10.5pt;color:#2E1065;text-transform:uppercase;border-bottom:1px solid #CBD5E1;padding-bottom:4px;margin-top:20px;}
      ul{padding-left:18px;} li{margin-bottom:7px;text-align:justify;}
      .ft{margin-top:32px;border-top:1px solid #CBD5E1;padding-top:10px;font-family:Arial,sans-serif;font-size:8pt;color:#64748B;text-align:justify;}
    </style></head><body>
      <div class="hdr"><div><div class="brand">TRIBUTCALEND</div><div>Guía Personalizada de Documentos — Renta AG ${selectedYear}</div></div><div class="seal">SELLO TRIBUTCALEND</div></div>
      <p><strong>Contribuyente:</strong> ${state.fullName || 'Persona Natural'} &nbsp;|&nbsp; <strong>Año Gravable:</strong> AG ${selectedYear} &nbsp;|&nbsp; <strong>Total soportes requeridos:</strong> ${totalDocs} &nbsp;|&nbsp; <strong>Emitido:</strong> ${new Date().toLocaleDateString('es-CO')}</p>
      ${listSection('1. Datos Personales y Acceso DIAN', personal)}
      ${listSection('2. Patrimonio y Deudas', pat)}
      ${listSection('3. Ingresos del Año Gravable', ing)}
      ${listSection('4. Deducciones y Beneficios Tributarios', ded)}
      ${listSection('5. Bancos, Ahorros y Préstamos (Cómo descargar cada certificado)', ban)}
      <div class="ft">Checklist personalizada generada por TRIBUTCALEND. Puedes descargarla y actualizarla cuantas veces necesites para cada Año Gravable.</div>
    </body></html>`;

    const win = window.open('', '_blank', 'width=920,height=780');
    if (win) {
      win.document.open();
      win.document.write(html);
      win.document.close();
      win.focus();
      window.setTimeout(() => win.print(), 300);
    }
  };

  return (
    <section className="rounded-3xl border border-emerald-200 bg-white shadow-xl overflow-hidden">
      {/* Encabezado */}
      <div className="tc-aurora-bg p-6 text-white space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/20 border border-emerald-300/50 px-3 py-1 text-[11px] font-extrabold text-emerald-100">
              <Sparkles className="h-3.5 w-3.5" />
              Checklist Inteligente · Sello TRIBUTCALEND
            </span>
            <h2 className="mt-2 text-xl sm:text-2xl font-extrabold">
              Generador Personalizado de Documentos de Renta
            </h2>
            <p className="text-xs text-purple-100">
              Responde las 5 secciones, guarda tu última checklist por año y descarga tu guía PDF cuantas veces quieras.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="rounded-xl border border-white/30 bg-white/15 px-3 py-2 text-xs font-extrabold text-white backdrop-blur focus:outline-none"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y} className="text-slate-900">
                  AG {y}
                </option>
              ))}
            </select>
            <button type="button" onClick={saveForYear} className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-bold text-white hover:bg-white/25">
              <Save className="h-3.5 w-3.5" /> Guardar
            </button>
            <button type="button" onClick={exportPdf} className="tc-pulse-gold inline-flex items-center gap-1.5 rounded-xl bg-[#D4AF37] px-4 py-2 text-xs font-extrabold text-[#1E0A3C] shadow-lg">
              <Download className="h-3.5 w-3.5" /> PDF con sello
            </button>
          </div>
        </div>

        {/* Barra de progreso Esmeralda Líquida */}
        <div className="space-y-1.5">
          <div className="flex justify-between text-[11px] font-bold text-emerald-100">
            <span>Progreso: Paso {step} de {STEPS.length}</span>
            <span>{progressPct}% · {totalDocs} documentos en tu lista</span>
          </div>
          <div className="h-3.5 w-full overflow-hidden rounded-full bg-white/15 p-0.5">
            <div className="tc-emerald-liquid h-full rounded-full transition-all duration-500" style={{ width: `${progressPct}%` }} />
          </div>
        </div>
      </div>

      {/* Navegación 5 pasos */}
      <div className="flex flex-wrap gap-2 border-b border-slate-100 bg-slate-50 p-4">
        {STEPS.map((s) => {
          const Icon = s.icon;
          const active = step === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setStep(s.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                active ? 'bg-gradient-to-r from-[#047857] to-[#10B981] text-white shadow-md' : 'bg-white text-slate-600 border border-slate-200 hover:border-emerald-400'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {s.id}. {s.title}
            </button>
          );
        })}
      </div>

      <div className="p-6 space-y-5">
        {savedNotice && (
          <div className="tc-fade-up flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800">
            <CheckCircle2 className="h-4 w-4" /> {savedNotice}
          </div>
        )}

        {step === 1 && (
          <div className="tc-fade-up space-y-4">
            <label className="block space-y-1 text-xs font-bold text-slate-700">
              <span>Nombre completo para el encabezado del PDF</span>
              <input
                type="text"
                value={state.fullName}
                onChange={(e) => setState({ ...state, fullName: e.target.value })}
                placeholder="Ej. María Gómez Pérez"
                className="w-full max-w-md rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold focus:border-emerald-500 focus:bg-white focus:outline-none"
              />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { title: 'RUT actualizado', desc: 'Descarga el PDF vigente desde muisca.dian.gov.co.' },
                { title: 'Usuario y clave DIAN', desc: 'Requeridos para presentar tu declaración (no los compartas en apps externas).' },
                { title: 'Exógena DIAN', desc: `Excel oficial AG ${selectedYear} sin modificar filas ni columnas.` },
              ].map((it) => (
                <div key={it.title} className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-900">
                    <ShieldCheck className="h-4 w-4 text-emerald-600" /> {it.title}
                  </div>
                  <p className="text-[11px] text-slate-600">{it.desc}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="tc-fade-up grid grid-cols-1 sm:grid-cols-2 gap-3">
            {PATRIMONIO_OPTS.map((o) => {
              const checked = state.patrimonio.includes(o.id);
              return (
                <button key={o.id} type="button" onClick={() => toggleItem('patrimonio', o.id)} className={`text-left rounded-2xl border p-4 transition ${checked ? 'border-emerald-500 bg-emerald-50 shadow-sm' : 'border-slate-200 bg-white hover:border-emerald-300'}`}>
                  <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-[#0F172A]">
                    <span>{o.label}</span>
                    {checked && <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />}
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600">{o.doc}</p>
                </button>
              );
            })}
          </div>
        )}

        {step === 3 && (
          <div className="tc-fade-up grid grid-cols-1 sm:grid-cols-2 gap-3">
            {INGRESOS_OPTS.map((o) => {
              const checked = state.ingresos.includes(o.id);
              return (
                <button key={o.id} type="button" onClick={() => toggleItem('ingresos', o.id)} className={`text-left rounded-2xl border p-4 transition ${checked ? 'border-emerald-500 bg-emerald-50 shadow-sm' : 'border-slate-200 bg-white hover:border-emerald-300'}`}>
                  <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-[#0F172A]">
                    <span>{o.label}</span>
                    {checked && <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />}
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600">{o.doc}</p>
                </button>
              );
            })}
          </div>
        )}

        {step === 4 && (
          <div className="tc-fade-up grid grid-cols-1 sm:grid-cols-2 gap-3">
            {DEDUCCIONES_OPTS.map((o) => {
              const checked = state.deducciones.includes(o.id);
              return (
                <button key={o.id} type="button" onClick={() => toggleItem('deducciones', o.id)} className={`text-left rounded-2xl border p-4 transition ${checked ? 'border-emerald-500 bg-emerald-50 shadow-sm' : 'border-slate-200 bg-white hover:border-emerald-300'}`}>
                  <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-[#0F172A]">
                    <span>{o.label}</span>
                    {checked && <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />}
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600">{o.doc}</p>
                </button>
              );
            })}
          </div>
        )}

        {step === 5 && (
          <div className="tc-fade-up grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {BANCOS_OPTS.map((o) => {
              const checked = state.bancos.includes(o.id);
              return (
                <button key={o.id} type="button" onClick={() => toggleItem('bancos', o.id)} className={`text-left rounded-2xl border p-3.5 transition ${checked ? 'border-emerald-500 bg-emerald-50 shadow-sm' : 'border-slate-200 bg-white hover:border-emerald-300'}`}>
                  <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-[#0F172A]">
                    <span>{o.label}</span>
                    {checked && <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />}
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600">{o.how}</p>
                </button>
              );
            })}
          </div>
        )}

        {/* Footer de navegación */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <div className="flex items-center gap-2">
            <button type="button" onClick={resetCurrentYear} className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50">
              <RotateCcw className="h-3.5 w-3.5" /> Reiniciar AG {selectedYear}
            </button>
            {state.savedAt && (
              <span className="text-[11px] text-slate-500">
                Guardado: {new Date(state.savedAt).toLocaleDateString('es-CO')}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {step > 1 && (
              <button type="button" onClick={() => setStep(step - 1)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700">
                Anterior
              </button>
            )}
            {step < STEPS.length ? (
              <button type="button" onClick={() => setStep(step + 1)} className="tc-glow-cta rounded-xl bg-gradient-to-r from-[#047857] to-[#10B981] px-5 py-2 text-xs font-extrabold text-white shadow-md">
                Siguiente paso →
              </button>
            ) : (
              <button type="button" onClick={exportPdf} className="tc-pulse-gold inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#2E1065] to-[#6D28D9] px-5 py-2.5 text-xs font-extrabold text-white shadow-lg">
                <FileCheck2 className="h-4 w-4 text-[#FDE68A]" /> Generar y Descargar PDF AG {selectedYear}
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

export default SmartChecklistWizard;