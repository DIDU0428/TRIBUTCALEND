import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Circle,
  ClipboardList,
  Printer,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

interface ChecklistDoc {
  id: string;
  label: string;
  category: string;
  where: string;
  required: boolean;
}

const STORAGE_KEY = 'tc_smart_checklist_v2';

const INCOME_OPTIONS = [
  { id: 'empleado', label: 'Empleado (asalariado)', hint: 'Formulario 220, desprendibles y cesantías' },
  { id: 'independiente', label: 'Independiente / Prestación de servicios', hint: 'Contratos, facturas electrónicas, PILA y retenciones' },
  { id: 'pensionado', label: 'Pensionado', hint: 'Certificado de mesadas pensionales' },
  { id: 'arriendos', label: 'Arrendamientos / Rentas de capital', hint: 'Contratos y certificados de rendimientos' },
  { id: 'inversiones', label: 'Inversiones / Dividendos / Cripto', hint: 'Extractos de bróker, dividendos y saldos dic 31' },
];

const EXTRA_OPTIONS = [
  { id: 'hipoteca', label: 'Crédito hipotecario o leasing habitacional', hint: 'Intereses deducibles Art. 119 ET' },
  { id: 'prepagada', label: 'Medicina prepagada / plan complementario', hint: 'Deducción hasta 16 UVT/mes' },
  { id: 'afc_fvp', label: 'Aportes voluntarios AFC o FVP', hint: 'Renta exenta hasta 3.800 UVT/año' },
  { id: 'dependientes', label: 'Dependientes económicos', hint: 'Art. 387 ET y adicionales Art. 336 num. 3' },
  { id: 'fe_1pct', label: 'Compras con factura electrónica (1%)', hint: 'Deducción Art. 336 num. 5 (pago electrónico)' },
  { id: 'patrimonio', label: 'Inmuebles y vehículos', hint: 'Impuesto predial y tarjeta/avalúo vehicular' },
  { id: 'donaciones', label: 'Donaciones a entidades RTE / ESAL', hint: 'Descuento tributario 25%' },
];

const BANK_GROUPS = [
  {
    group: 'Bancos tradicionales',
    items: [
      'Bancolombia',
      'Davivienda',
      'Banco de Bogotá',
      'BBVA Colombia',
      'Banco de Occidente',
      'Banco Popular',
      'AV Villas',
      'Scotiabank Colpatria',
      'Itaú',
      'Banco Caja Social',
      'Banco Agrario',
      'Banco Falabella',
      'Banco Finandina',
      'Banco Pichincha',
    ],
  },
  {
    group: 'Neobancos y billeteras',
    items: ['Nequi', 'Daviplata', 'Nu Colombia', 'Lulo Bank', 'Ualá', 'RappiPay'],
  },
  {
    group: 'Pensiones, cesantías e inversión',
    items: ['Porvenir', 'Protección', 'Colfondos', 'Skandia', 'Colpensiones', 'Fondo Nacional del Ahorro (FNA)', 'Tyba / Trii / Fiducoldex'],
  },
];

interface SavedState {
  step: number;
  taxpayerName: string;
  taxYear: number;
  incomes: string[];
  extras: string[];
  entities: string[];
  checkedIds: string[];
}

function getDefaultState(): SavedState {
  return {
    step: 1,
    taxpayerName: '',
    taxYear: new Date().getFullYear() - 1,
    incomes: ['empleado'],
    extras: [],
    entities: [],
    checkedIds: [],
  };
}

function loadState(): SavedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultState();
    const parsed = JSON.parse(raw) as Partial<SavedState>;
    return { ...getDefaultState(), ...parsed };
  } catch {
    return getDefaultState();
  }
}

export function SmartChecklistWizard() {
  const [state, setState] = useState<SavedState>(loadState);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* ignore */
    }
  }, [state]);

  const toggleInList = (field: 'incomes' | 'extras' | 'entities' | 'checkedIds', id: string) => {
    setState((prev) => {
      const list = prev[field];
      const next = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
      return { ...prev, [field]: next };
    });
  };

  const docs = useMemo<ChecklistDoc[]>(() => {
    const out: ChecklistDoc[] = [
      {
        id: 'base-rut',
        label: 'RUT actualizado',
        category: 'Base obligatoria',
        where: 'Portal DIAN (Mi Perfil → Descargar RUT)',
        required: true,
      },
      {
        id: 'base-exogena',
        label: `Información exógena (reporte de terceros) AG ${state.taxYear}`,
        category: 'Base obligatoria',
        where: 'Portal DIAN → Consultar información reportada por terceros',
        required: true,
      },
      {
        id: 'base-decl-ant',
        label: `Declaración de renta del año anterior (AG ${state.taxYear - 1})`,
        category: 'Base obligatoria',
        where: 'Portal DIAN o tu carpeta en TributCalend',
        required: true,
      },
    ];

    if (state.incomes.includes('empleado')) {
      out.push(
        {
          id: 'inc-220',
          label: 'Formulario 220 (Certificado de Ingresos y Retenciones)',
          category: 'Empleado',
          where: 'Área de nómina o recursos humanos de tu empleador',
          required: true,
        },
        {
          id: 'inc-cesantias',
          label: 'Certificado de saldo e intereses de cesantías',
          category: 'Empleado',
          where: 'Fondo de cesantías / empleador',
          required: false,
        }
      );
    }

    if (state.incomes.includes('independiente')) {
      out.push(
        {
          id: 'ind-contratos',
          label: 'Contratos de prestación de servicios o cuentas de cobro',
          category: 'Independiente',
          where: 'Archivo propio / correo con contratantes',
          required: true,
        },
        {
          id: 'ind-facturas',
          label: 'Facturas electrónicas emitidas y resumen de ingresos',
          category: 'Independiente',
          where: 'Software de facturación / Facturador gratuito DIAN',
          required: true,
        },
        {
          id: 'ind-pila',
          label: 'Planillas PILA pagadas del año (salud, pensión, ARL)',
          category: 'Independiente',
          where: 'Operador PILA (SOI, MiPlanilla, Aportes en Línea, etc.)',
          required: true,
        },
        {
          id: 'ind-rete',
          label: 'Certificados de retención en la fuente practicadas',
          category: 'Independiente',
          where: 'Cada cliente o empresa contratante',
          required: true,
        }
      );
    }

    if (state.incomes.includes('pensionado')) {
      out.push({
        id: 'inc-pension',
        label: 'Certificado anual de mesadas pensionales',
        category: 'Pensionado',
        where: 'Colpensiones o tu fondo privado de pensiones',
        required: true,
      });
    }

    if (state.incomes.includes('arriendos')) {
      out.push({
        id: 'inc-arriendos',
        label: 'Contratos de arrendamiento y certificados de ingresos/gastos',
        category: 'Capital',
        where: 'Inmobiliaria administradora o archivo propio',
        required: true,
      });
    }

    if (state.incomes.includes('inversiones')) {
      out.push({
        id: 'inc-inv',
        label: 'Certificados de dividendos, bróker y saldos cripto a dic 31',
        category: 'Inversiones',
        where: 'Comisionista, app de inversión o exchange',
        required: true,
      });
    }

    if (state.extras.includes('hipoteca')) {
      out.push({
        id: 'ext-hipoteca',
        label: 'Certificado de intereses de crédito hipotecario / leasing',
        category: 'Deducción / Ahorro',
        where: 'Entidad financiera donde tienes el crédito',
        required: false,
      });
    }

    if (state.extras.includes('prepagada')) {
      out.push({
        id: 'ext-prepagada',
        label: 'Certificado anual de medicina prepagada / plan complementario',
        category: 'Deducción / Ahorro',
        where: 'Portal de tu EPS o empresa de medicina prepagada',
        required: false,
      });
    }

    if (state.extras.includes('afc_fvp')) {
      out.push({
        id: 'ext-afc',
        label: 'Certificado de aportes voluntarios AFC / FVP',
        category: 'Deducción / Ahorro',
        where: 'Banco (AFC) o fondo voluntario de pensiones (FVP)',
        required: false,
      });
    }

    if (state.extras.includes('dependientes')) {
      out.push({
        id: 'ext-dep',
        label: 'Soportes de dependientes (registro civil, certificado estudio o médico)',
        category: 'Deducción / Ahorro',
        where: 'Registraduría / institución educativa / EPS según el caso',
        required: false,
      });
    }

    if (state.extras.includes('fe_1pct')) {
      out.push({
        id: 'ext-fe',
        label: 'Resumen de compras con factura electrónica pagadas por medio electrónico',
        category: 'Deducción / Ahorro',
        where: 'Exógena DIAN y archivo personal de facturas',
        required: false,
      });
    }

    if (state.extras.includes('patrimonio')) {
      out.push(
        {
          id: 'ext-predial',
          label: 'Recibos de impuesto predial o certificado catastral',
          category: 'Patrimonio',
          where: 'Alcaldía o Secretaría de Hacienda municipal',
          required: true,
        },
        {
          id: 'ext-veh',
          label: 'Tarjeta de propiedad / impuesto vehicular y avalúo',
          category: 'Patrimonio',
          where: 'Gobernación / Secretaría de Movilidad',
          required: true,
        }
      );
    }

    if (state.extras.includes('donaciones')) {
      out.push({
        id: 'ext-don',
        label: 'Certificado de donación firmado por contador/revisor (RTE)',
        category: 'Deducción / Ahorro',
        where: 'Fundación o entidad sin ánimo de lucro beneficiaria',
        required: false,
      });
    }

    state.entities.forEach((entity) => {
      out.push({
        id: `ent-${entity.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        label: `Certificado tributario / extracto a dic 31 — ${entity}`,
        category: 'Banco / Fondo',
        where: `App o sucursal virtual de ${entity} → Certificados tributarios AG ${state.taxYear}`,
        required: true,
      });
    });

    return out;
  }, [state.incomes, state.extras, state.entities, state.taxYear]);

  const checkedCount = docs.filter((d) => state.checkedIds.includes(d.id)).length;
  const pct = docs.length > 0 ? Math.round((checkedCount / docs.length) * 100) : 0;

  const handlePrintPdf = () => {
    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) return;

    const today = new Date().toLocaleDateString('es-CO', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });

    const rowsHtml = docs
      .map((d) => {
        const done = state.checkedIds.includes(d.id);
        return `
          <tr>
            <td style="text-align:center;font-weight:800;color:${done ? '#047857' : '#64748B'};">${done ? '✓' : '☐'}</td>
            <td><strong>${d.label}</strong></td>
            <td><span class="badge">${d.category}</span></td>
            <td style="color:#475569;">${d.where}</td>
          </tr>
        `;
      })
      .join('');

    win.document.write(`
      <!doctype html>
      <html lang="es">
      <head>
        <meta charset="utf-8" />
        <title>Checklist TributCalend AG ${state.taxYear}</title>
        <style>
          body { font-family: 'Segoe UI', Arial, sans-serif; color: #0F172A; margin: 32px; }
          .head { display:flex; justify-content:space-between; align-items:center; border-bottom:3px solid #4C1D95; padding-bottom:16px; margin-bottom:20px; }
          .brand { font-size:26px; font-weight:900; color:#2E1065; letter-spacing:0.06em; }
          .sub { font-size:12px; color:#6D28D9; font-weight:600; margin-top:2px; }
          .seal { width:108px; height:108px; }
          .meta { display:flex; flex-wrap:wrap; gap:16px; background:#F5F3FF; border:1px solid #DDD6FE; border-radius:12px; padding:12px 16px; margin-bottom:18px; font-size:12px; }
          table { width:100%; border-collapse:collapse; font-size:12px; }
          th { background:#2E1065; color:#fff; text-align:left; padding:10px 8px; }
          td { border-bottom:1px solid #E2E8F0; padding:9px 8px; vertical-align:top; }
          .badge { background:#EDE9FE; color:#5B21B6; font-size:10px; font-weight:700; padding:3px 8px; border-radius:999px; white-space:nowrap; }
          .foot { margin-top:24px; padding-top:12px; border-top:1px solid #CBD5E1; font-size:11px; color:#64748B; display:flex; justify-content:space-between; }
          @media print { body { margin: 16px; } }
        </style>
      </head>
      <body>
        <div class="head">
          <div>
            <div class="brand">TRIBUTCALEND</div>
            <div class="sub">Checklist personalizado de soportes · Declaración de Renta AG ${state.taxYear}</div>
          </div>
          <svg class="seal" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
            <circle cx="60" cy="60" r="55" fill="#F5F3FF" stroke="#4C1D95" stroke-width="4" />
            <circle cx="60" cy="60" r="46" fill="none" stroke="#D4AF37" stroke-width="2" stroke-dasharray="4 3" />
            <text x="60" y="50" text-anchor="middle" font-size="10" font-weight="900" fill="#2E1065" letter-spacing="1">SELLO OFICIAL</text>
            <text x="60" y="66" text-anchor="middle" font-size="11" font-weight="900" fill="#6D28D9">TRIBUTCALEND</text>
            <text x="60" y="81" text-anchor="middle" font-size="8" font-weight="700" fill="#B45309">COLOMBIA · AG ${state.taxYear}</text>
          </svg>
        </div>

        <div class="meta">
          <div><strong>Contribuyente:</strong> ${state.taxpayerName.trim() || 'No especificado'}</div>
          <div><strong>Año gravable:</strong> AG ${state.taxYear}</div>
          <div><strong>Progreso:</strong> ${checkedCount} / ${docs.length} listos (${pct}%)</div>
          <div><strong>Fecha:</strong> ${today}</div>
        </div>

        <table>
          <thead>
            <tr>
              <th style="width:44px;text-align:center;">Estado</th>
              <th>Documento requerido</th>
              <th style="width:130px;">Categoría</th>
              <th>Dónde obtenerlo</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>

        <div class="foot">
          <span>Generado por TributCalend · Guía para organización documental en Colombia.</span>
          <span>Imprimir → Guardar como PDF</span>
        </div>
        <script>window.onload = function(){ window.print(); };</script>
      </body>
      </html>
    `);
    win.document.close();
  };

  return (
    <section className="rounded-3xl border border-violet-200 bg-white shadow-sm overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-r from-[#1E0B4B] via-[#4C1D95] to-[#7C3AED] text-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold text-[#FDE68A] mb-2">
            <Sparkles className="w-3.5 h-3.5" /> Checklist guiado paso a paso
          </div>
          <h2 className="text-lg sm:text-xl font-extrabold">
            Arma tu lista exacta de documentos en 3 pasos
          </h2>
          <p className="text-xs text-violet-100 mt-1">
            Responde según tu caso (empleado, independiente, bancos y deducciones) y descarga tu guía en PDF con sello <strong>TRIBUTCALEND</strong>.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setState(getDefaultState())}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 hover:bg-white/20 px-3 py-2 text-xs font-bold transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reiniciar
          </button>
          <button
            type="button"
            onClick={handlePrintPdf}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4AF37] hover:bg-[#eab308] text-[#1E0B4B] px-4 py-2 text-xs font-black shadow transition cursor-pointer"
          >
            <Printer className="w-4 h-4" /> PDF con sello
          </button>
        </div>
      </div>

      {/* Stepper */}
      <div className="px-5 pt-4 pb-3 border-b border-slate-100 flex flex-wrap items-center gap-2">
        {[
          { n: 1, label: '1. Ingresos' },
          { n: 2, label: '2. Bienes y deducciones' },
          { n: 3, label: '3. Bancos y fondos' },
          { n: 4, label: `4. Tu lista (${checkedCount}/${docs.length})` },
        ].map((s) => (
          <button
            key={s.n}
            type="button"
            onClick={() => setState((p) => ({ ...p, step: s.n }))}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
              state.step === s.n
                ? 'bg-[#4C1D95] text-white shadow-sm'
                : 'bg-slate-100 text-slate-600 hover:bg-violet-50 hover:text-[#4C1D95]'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className="p-5 sm:p-6 space-y-5">
        {state.step === 1 && (
          <div className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nombre para tu PDF (opcional)
                </label>
                <input
                  type="text"
                  value={state.taxpayerName}
                  onChange={(e) => setState((p) => ({ ...p, taxpayerName: e.target.value }))}
                  placeholder="Ej. María Gómez"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#7C3AED]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Año gravable
                </label>
                <select
                  value={state.taxYear}
                  onChange={(e) => setState((p) => ({ ...p, taxYear: Number(e.target.value) }))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#7C3AED]"
                >
                  {[new Date().getFullYear() - 3, new Date().getFullYear() - 2, new Date().getFullYear() - 1].map((yr) => (
                    <option key={yr} value={yr}>AG {yr}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-extrabold text-[#2E1065] mb-2">
                ¿Cómo recibiste ingresos en AG {state.taxYear}? (puedes marcar varios)
              </h3>
              <div className="grid sm:grid-cols-2 gap-2.5">
                {INCOME_OPTIONS.map((opt) => {
                  const active = state.incomes.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => toggleInList('incomes', opt.id)}
                      className={`text-left rounded-2xl border p-3.5 transition cursor-pointer ${
                        active
                          ? 'border-[#6D28D9] bg-violet-50/70 ring-1 ring-violet-300'
                          : 'border-slate-200 hover:border-violet-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-[#2E1065]">{opt.label}</span>
                        {active ? (
                          <CheckCircle2 className="w-4 h-4 text-[#6D28D9] shrink-0" />
                        ) : (
                          <Circle className="w-4 h-4 text-slate-300 shrink-0" />
                        )}
                      </div>
                      <p className="text-[11px] text-slate-600 mt-1">{opt.hint}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {state.step === 2 && (
          <div className="space-y-3">
            <h3 className="text-sm font-extrabold text-[#2E1065]">
              ¿Tuviste alguno de estos bienes, créditos o beneficios fiscales?
            </h3>
            <div className="grid sm:grid-cols-2 gap-2.5">
              {EXTRA_OPTIONS.map((opt) => {
                const active = state.extras.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => toggleInList('extras', opt.id)}
                    className={`text-left rounded-2xl border p-3.5 transition cursor-pointer ${
                      active
                        ? 'border-[#6D28D9] bg-violet-50/70 ring-1 ring-violet-300'
                        : 'border-slate-200 hover:border-violet-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#2E1065]">{opt.label}</span>
                      {active ? (
                        <CheckCircle2 className="w-4 h-4 text-[#6D28D9] shrink-0" />
                      ) : (
                        <Circle className="w-4 h-4 text-slate-300 shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-600 mt-1">{opt.hint}</p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {state.step === 3 && (
          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-extrabold text-[#2E1065] flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#6D28D9]" /> Selecciona tus bancos, billeteras y fondos
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Cada entidad marcada agregará su certificado tributario exacto a tu checklist y a tu PDF.
              </p>
            </div>
            {BANK_GROUPS.map((g) => (
              <div key={g.group} className="space-y-2">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  {g.group}
                </div>
                <div className="flex flex-wrap gap-2">
                  {g.items.map((name) => {
                    const active = state.entities.includes(name);
                    return (
                      <button
                        key={name}
                        type="button"
                        onClick={() => toggleInList('entities', name)}
                        className={`px-3 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                          active
                            ? 'bg-[#4C1D95] text-white border-[#4C1D95] shadow-sm'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-[#7C3AED]'
                        }`}
                      >
                        {active ? '✓ ' : ''}{name}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {state.step === 4 && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-violet-50 border border-violet-200 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-extrabold text-[#2E1065] flex items-center gap-2">
                  <ClipboardList className="w-4 h-4 text-[#6D28D9]" /> Tu lista personalizada (AG {state.taxYear})
                </span>
                <span className="text-xs font-black text-[#4C1D95]">{pct}% listo</span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-violet-200/70 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#4C1D95] to-emerald-500 transition-all duration-500"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>

            <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 overflow-hidden">
              {docs.map((doc) => {
                const done = state.checkedIds.includes(doc.id);
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => toggleInList('checkedIds', doc.id)}
                    className={`w-full text-left p-3.5 flex items-start gap-3 transition cursor-pointer ${
                      done ? 'bg-emerald-50/50' : 'bg-white hover:bg-slate-50'
                    }`}
                  >
                    {done ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <Circle className="w-5 h-5 text-slate-300 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`text-xs font-extrabold ${done ? 'line-through text-slate-500' : 'text-[#0F172A]'}`}>
                          {doc.label}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-violet-100 text-[#5B21B6]">
                          {doc.category}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">{doc.where}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 text-[11px] text-slate-500">
              <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
              Puedes pulsar <strong>PDF con sello</strong> arriba para imprimir o guardar esta lista con el sello oficial de <strong>TRIBUTCALEND</strong>.
            </div>
          </div>
        )}

        {/* Navigation */}
        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
          <button
            type="button"
            disabled={state.step <= 1}
            onClick={() => setState((p) => ({ ...p, step: Math.max(1, p.step - 1) }))}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Anterior
          </button>
          {state.step < 4 ? (
            <button
              type="button"
              onClick={() => setState((p) => ({ ...p, step: Math.min(4, p.step + 1) }))}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#4C1D95] hover:bg-[#3B0764] text-white px-4 py-2 text-xs font-bold shadow-sm cursor-pointer"
            >
              Siguiente <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handlePrintPdf}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4AF37] hover:bg-[#eab308] text-[#1E0B4B] px-4 py-2 text-xs font-black shadow-sm cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Imprimir / Guardar PDF
            </button>
          )}
        </div>
      </div>
    </section>
  );
}