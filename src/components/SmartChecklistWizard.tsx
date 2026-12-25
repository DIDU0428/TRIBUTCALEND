import React, { useMemo, useState } from 'react';
import {
  Building2, CheckCircle2, Edit3, Landmark, Printer, Save, ShieldCheck,
  Sparkles, Trash2, Wallet,
} from 'lucide-react';

interface SavedChecklist {
  taxYear: number;
  assets: string[];
  profiles: string[];
  extraIncomes: string[];
  banks: string[];
  funds: string[];
  otherSavings: string[];
  locked: boolean;
  savedAt: string;
}

const KEY = 'tc_smart_checklist_v1';

const ASSET_OPTIONS = [
  'Casa o apartamento', 'Lote o terreno', 'Local u oficina comercial',
  'Bienes raíces sobre planos', 'Carro', 'Moto',
  'Maquinaria o equipos de negocio', 'Inventarios', 'Propiedad intelectual / marcas',
  'Joyas, obras de arte u otros bienes',
];

const PROFILE_DOCS: Record<string, string[]> = {
  Empleado: ['Certificado de Ingresos y Retenciones (Formulario 220)', 'Certificado anual de cesantías', 'Desprendibles de primas/vacaciones'],
  Independiente: ['Facturas electrónicas o cuentas de cobro emitidas', 'Planillas PILA pagadas del año', 'Certificados de retención en la fuente', 'Facturas y documentos soporte de costos'],
  'Rentista de capital': ['Contratos de arrendamiento vigentes', 'Certificados anuales de inmobiliarias', 'Recibos de predial, administración y reparaciones', 'Certificados de rendimientos financieros'],
  Comerciante: ['Facturación electrónica emitida y recibida', 'Inventario físico valorizado al 31/12', 'Nómina electrónica y PILA de empleados', 'Documentos soporte de compras a no obligados'],
};

const EXTRA_INCOMES = [
  'Venta de bienes raíces o lotes', 'Venta de vehículo', 'Venta de criptomonedas',
  'Herencia, legado o donación', 'Premios, rifas o loterías',
  'Dividendos y participaciones', 'Pensiones', 'Indemnizaciones o seguros',
];

const BANK_OPTIONS = [
  'Bancolombia y Nequi', 'Nubank', 'Banco de Bogotá', 'Davivienda', 'BBVA',
  'DAVIbank', 'Banco Caja Social', 'Banco Falabella', 'Banco Itaú',
  'Banco AV Villas', 'Tuya', 'Banco de Occidente', 'Rappi', 'Lulo Bank', 'Otros bancos',
];

const FUND_OPTIONS = [
  'Protección', 'Porvenir', 'Skandia', 'Colfondos',
  'Fondo Nacional del Ahorro', 'Otros fondos de pensiones y cesantías',
];

const OTHER_SAVINGS = [
  'Acciones de sociedades privadas', 'Fondos de empleados', 'Criptomonedas',
  'Efectivo', 'Cuentas por cobrar', 'Cuentas por pagar',
  'Ahorros por seguros', 'Compras por anticipado o cuentas por cobrar',
  'Créditos educativos (ICETEX)', 'Comisionistas de bolsa o Fiduciarias',
  'Cooperativas de ahorro y compañías de financiamiento', 'Compras a crédito',
];

function toggleItem(arr: string[], item: string): string[] {
  return arr.includes(item) ? arr.filter((x) => x !== item) : [...arr, item];
}

function loadAll(): Record<number, SavedChecklist> {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as Record<number, SavedChecklist>;
  } catch { /* ignore */ }
  return {};
}

export function SmartChecklistWizard() {
  const maxTaxYear = new Date().getFullYear() - 1;
  const availableYears = [maxTaxYear, maxTaxYear - 1, maxTaxYear - 2];

  const [store, setStore] = useState<Record<number, SavedChecklist>>(loadAll);
  const [taxYear, setTaxYear] = useState<number>(maxTaxYear);

  const cur = store[taxYear] ?? {
    taxYear, assets: [], profiles: ['Empleado'], extraIncomes: [],
    banks: [], funds: [], otherSavings: [], locked: false, savedAt: '',
  };

  const updateCur = (patch: Partial<SavedChecklist>) => {
    const next = { ...store, [taxYear]: { ...cur, ...patch, taxYear } };
    setStore(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ }
  };

  const docs = useMemo(() => {
    const list: { section: string; item: string }[] = [
      { section: 'Datos personales', item: 'RUT actualizado en PDF' },
      { section: 'Datos personales', item: `Información Exógena DIAN AG ${taxYear}` },
      { section: 'Datos personales', item: 'Últimas 2 declaraciones de renta presentadas' },
      { section: 'Deducciones clave', item: 'Facturas electrónicas pagadas por medio electrónico (1%)' },
      { section: 'Deducciones clave', item: 'Certificados de dependientes económicos (si aplica)' },
    ];
    cur.assets.forEach((a) => list.push({ section: 'Patrimonio', item: `Soporte fiscal / escritura / factura de: ${a}` }));
    cur.profiles.forEach((p) => (PROFILE_DOCS[p] ?? []).forEach((d) => list.push({ section: `Ingresos (${p})`, item: d })));
    cur.extraIncomes.forEach((e) => list.push({ section: 'Otros ingresos', item: `Contrato, escritura o certificado de: ${e}` }));
    cur.banks.forEach((b) => list.push({ section: 'Bancos y billeteras', item: `${b}: Certificado tributario anual (retención en la fuente, saldos al 31/12, CDTs, créditos y GMF)` }));
    cur.funds.forEach((f) => list.push({ section: 'Pensiones y cesantías', item: `${f}: Certificado anual de aportes voluntarios, obligatorios y/o cesantías` }));
    cur.otherSavings.forEach((o) => list.push({ section: 'Otros ahorros y préstamos', item: `${o}: Certificado tributario, extracto o pagaré al 31/12` }));
    return list;
  }, [cur, taxYear]);

  const chip = (active: boolean) =>
    `px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
      active
        ? 'bg-[#4C1D95] text-white border-[#4C1D95] shadow-sm'
        : 'bg-white text-slate-700 border-slate-200 hover:border-[#7C3AED]'
    }`;

  return (
    <div className="rounded-3xl border border-slate-200 bg-white shadow-sm overflow-hidden space-y-0">
      <div className="bg-gradient-to-br from-[#1E0B4B] via-[#4C1D95] to-[#7C3AED] text-white p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-white/15 text-[#FDE68A]">
            <Sparkles className="w-3.5 h-3.5" /> Checklist Inteligente Personalizado
          </span>
          <h2 className="text-xl sm:text-2xl font-extrabold">Lista guiada de documentos · AG {taxYear}</h2>
          <p className="text-xs text-violet-100">
            Selecciona tus bienes, perfil de ingresos, bancos y fondos. Arma tu borrador, edítalo y cuando estés seguro guárdalo con el sello oficial TRIBUTCALEND.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {availableYears.map((y) => (
            <button
              key={y}
              onClick={() => setTaxYear(y)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
                taxYear === y ? 'bg-[#D4AF37] text-[#1E0B4B] border-[#FDE68A]' : 'bg-white/10 text-white border-white/25 hover:bg-white/20'
              }`}
            >
              AG {y}
            </button>
          ))}
        </div>
      </div>

      {!cur.locked && (
        <div className="p-5 sm:p-6 space-y-6">
          <div className="space-y-2">
            <h3 className="text-sm font-extrabold text-[#2E1065] flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#7C3AED]" /> 1. Patrimonio (selecciona lo que posees)
            </h3>
            <div className="flex flex-wrap gap-2">
              {ASSET_OPTIONS.map((a) => (
                <button key={a} onClick={() => updateCur({ assets: toggleItem(cur.assets, a) })} className={chip(cur.assets.includes(a))}>{a}</button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-extrabold text-[#2E1065] flex items-center gap-2">
              <Wallet className="w-4 h-4 text-[#7C3AED]" /> 2. Ingresos (puedes marcar varios perfiles)
            </h3>
            <div className="flex flex-wrap gap-2">
              {Object.keys(PROFILE_DOCS).map((p) => (
                <button key={p} onClick={() => updateCur({ profiles: toggleItem(cur.profiles, p) })} className={chip(cur.profiles.includes(p))}>{p}</button>
              ))}
            </div>
            <p className="text-xs font-semibold text-slate-600 pt-1">Otros ingresos y ganancias ocasionales:</p>
            <div className="flex flex-wrap gap-2">
              {EXTRA_INCOMES.map((e) => (
                <button key={e} onClick={() => updateCur({ extraIncomes: toggleItem(cur.extraIncomes, e) })} className={chip(cur.extraIncomes.includes(e))}>{e}</button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-extrabold text-[#2E1065] flex items-center gap-2">
              <Landmark className="w-4 h-4 text-[#7C3AED]" /> 3. Ahorros y préstamos (bancos, fondos y deudas)
            </h3>
            <p className="text-xs text-slate-600">Bancos y billeteras donde tuviste cuentas, CDTs o tarjetas (si no aparece, marca <strong>Otros bancos</strong>):</p>
            <div className="flex flex-wrap gap-2">
              {BANK_OPTIONS.map((b) => (
                <button key={b} onClick={() => updateCur({ banks: toggleItem(cur.banks, b) })} className={chip(cur.banks.includes(b))}>{b}</button>
              ))}
            </div>
            <p className="text-xs text-slate-600 pt-1">Pensiones voluntarias y cesantías:</p>
            <div className="flex flex-wrap gap-2">
              {FUND_OPTIONS.map((f) => (
                <button key={f} onClick={() => updateCur({ funds: toggleItem(cur.funds, f) })} className={chip(cur.funds.includes(f))}>{f}</button>
              ))}
            </div>
            <p className="text-xs text-slate-600 pt-1">Otros ahorros y préstamos:</p>
            <div className="flex flex-wrap gap-2">
              {OTHER_SAVINGS.map((o) => (
                <button key={o} onClick={() => updateCur({ otherSavings: toggleItem(cur.otherSavings, o) })} className={chip(cur.otherSavings.includes(o))}>{o}</button>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="p-5 sm:p-6 bg-slate-50 border-t border-slate-200 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#5B21B6]">
              {cur.locked ? 'Lista Final Guardada · Sello Oficial' : 'Vista Previa de Borrador'}
            </div>
            <h3 className="text-base font-extrabold text-[#0F172A]">
              {docs.length} documentos requeridos · AG {taxYear}
            </h3>
          </div>
          <div className="flex flex-wrap gap-2">
            {!cur.locked ? (
              <button
                onClick={() => updateCur({ locked: true, savedAt: new Date().toLocaleDateString('es-CO') })}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700"
              >
                <Save className="w-4 h-4" /> Guardar lista final
              </button>
            ) : (
              <button
                onClick={() => updateCur({ locked: false })}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-violet-100 text-[#4C1D95] text-xs font-bold hover:bg-violet-200"
              >
                <Edit3 className="w-4 h-4" /> Editar borrador
              </button>
            )}
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2E1065] text-white text-xs font-bold hover:opacity-95"
            >
              <Printer className="w-4 h-4" /> Imprimir / PDF
            </button>
            <button
              onClick={() => {
                const next = { ...store };
                delete next[taxYear];
                setStore(next);
                try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold hover:bg-rose-100"
            >
              <Trash2 className="w-4 h-4" /> Eliminar
            </button>
          </div>
        </div>

        <ul className="grid md:grid-cols-2 gap-2">
          {docs.map((d, i) => (
            <li key={i} className="flex items-start gap-2 rounded-xl bg-white border border-slate-200 px-3.5 py-2.5 text-xs text-slate-700">
              <CheckCircle2 className="w-4 h-4 text-[#7C3AED] mt-0.5 shrink-0" />
              <span><strong className="text-[#2E1065]">{d.section}:</strong> {d.item}</span>
            </li>
          ))}
        </ul>

        <div className="rounded-xl border border-[#D4AF37]/60 bg-amber-50/70 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
          <span className="inline-flex items-center gap-1.5 font-bold">
            <ShieldCheck className="w-4 h-4 text-[#B45309]" /> Sello de verificación: TRIBUTCALEND · Año Gravable {taxYear}
          </span>
          <span>{cur.savedAt ? `Guardado el ${cur.savedAt}` : 'Modo borrador — confirma cuando estés listo'}</span>
        </div>
      </div>
    </div>
  );
}