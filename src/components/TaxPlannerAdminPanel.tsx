import React, { useState } from 'react';
import { Settings2, Upload, Trash2, RotateCcw, Save, FileText } from 'lucide-react';
import {
  TAX_YEAR_PRESETS,
  TaxYearConfig,
  TaxYearPresetId,
  PlannerKbDoc,
  saveTaxPlannerConfig,
  loadPlannerKb,
  savePlannerKb,
} from '../utils/taxPlannerConfig';

interface Props {
  config: TaxYearConfig;
  onChangeConfig: (cfg: TaxYearConfig) => void;
  onClose?: () => void;
}

export function TaxPlannerAdminPanel({ config, onChangeConfig, onClose }: Props) {
  const [draft, setDraft] = useState<TaxYearConfig>(config);
  const [kb, setKb] = useState<PlannerKbDoc[]>(loadPlannerKb);
  const [savedMsg, setSavedMsg] = useState('');

  const applyPreset = (id: TaxYearPresetId) => {
    setDraft({ ...TAX_YEAR_PRESETS[id] });
    setSavedMsg('');
  };

  const handleSave = () => {
    saveTaxPlannerConfig(draft);
    onChangeConfig(draft);
    setSavedMsg('Parámetros guardados y aplicados al planeador.');
  };

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '').slice(0, 25000);
      const next: PlannerKbDoc[] = [
        {
          id: String(Date.now()),
          title: file.name,
          content: text,
          updatedAt: new Date().toLocaleDateString('es-CO'),
        },
        ...kb,
      ];
      setKb(next);
      savePlannerKb(next);
      setSavedMsg(`Documento "${file.name}" cargado al contexto.`);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const removeDoc = (id: string) => {
    const next = kb.filter((d) => d.id !== id);
    setKb(next);
    savePlannerKb(next);
  };

  const numField = (label: string, key: keyof TaxYearConfig) => (
    <label className="block text-xs font-medium text-slate-600">
      <span>{label}</span>
      <input
        type="number"
        value={Number(draft[key])}
        onChange={(e) => setDraft({ ...draft, [key]: Number(e.target.value) || 0 })}
        className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-[#0F172A] focus:border-[#6D28D9] focus:outline-none"
      />
    </label>
  );

  return (
    <section className="rounded-3xl border border-[#DDD6FE] bg-[#FAF8FF] p-5 shadow-md md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#2E1065] text-[#FDE68A]">
            <Settings2 className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[#0F172A]">Configuración Administrador — Reforma & Año Gravable</h3>
            <p className="text-xs text-slate-500">Cambia UVT, topes y carga circulares o notas tributarias sin tocar código.</p>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            Cerrar panel
          </button>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {(Object.keys(TAX_YEAR_PRESETS) as TaxYearPresetId[]).map((pid) => {
          const active = draft.id === pid;
          return (
            <button
              key={pid}
              type="button"
              onClick={() => applyPreset(pid)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                active ? 'bg-[#6D28D9] text-white' : 'border border-[#DDD6FE] bg-white text-[#4C1D95] hover:bg-[#F5F3FF]'
              }`}
            >
              {TAX_YEAR_PRESETS[pid].label}
            </button>
          );
        })}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        {numField('UVT (COP)', 'uvt')}
        {numField('Tope global (UVT)', 'limiteGlobalUvt')}
        {numField('Exenta 25% (UVT)', 'exenta25Uvt')}
        {numField('Dep. fuera 40% (UVT)', 'dependienteExtraUvt')}
        {numField('1% Fact. Elect. (UVT)', 'facturaElectronicaUvt')}
        {numField('Tope ingresos decl. (UVT)', 'topeDeclararIngresosUvt')}
        {numField('Tope patrimonio (UVT)', 'topeDeclararPatrimonioUvt')}
        {numField('Sanción mín. (UVT)', 'sancionMinimaUvt')}
      </div>

      <label className="mt-4 block text-xs font-medium text-slate-600">
        <span>Nota normativa visible para el cliente</span>
        <input
          type="text"
          value={draft.statusNote}
          onChange={(e) => setDraft({ ...draft, statusNote: e.target.value })}
          className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#6D28D9] focus:outline-none"
        />
      </label>

      <div className="mt-4 rounded-2xl border border-dashed border-[#C4B5FD] bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-[#4C1D95]">Base de conocimiento tributaria (reforma, circulares, conceptos)</div>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#F5F3FF] px-3 py-1.5 text-xs font-semibold text-[#6D28D9] hover:bg-[#EDE9FE]">
            <Upload className="h-3.5 w-3.5" /> Subir .txt / .md / .json
            <input type="file" accept=".txt,.md,.json" onChange={handleUpload} className="hidden" />
          </label>
        </div>
        {kb.length === 0 ? (
          <p className="mt-2 text-xs text-slate-400">Aún no has cargado documentos adicionales.</p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {kb.map((doc) => (
              <li key={doc.id} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs">
                <span className="flex items-center gap-2 font-medium text-slate-700">
                  <FileText className="h-3.5 w-3.5 text-[#6D28D9]" /> {doc.title} <span className="text-slate-400">({doc.updatedAt})</span>
                </span>
                <button type="button" onClick={() => removeDoc(doc.id)} className="text-rose-500 hover:text-rose-700">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-emerald-700">{savedMsg}</span>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => applyPreset('AG2027_LEY2277')}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Restaurar AG2027
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#6D28D9] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5B21B6]"
          >
            <Save className="h-3.5 w-3.5" /> Guardar y aplicar
          </button>
        </div>
      </div>
    </section>
  );
}