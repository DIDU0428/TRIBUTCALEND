import { useMemo, useState } from 'react';
import {
  Calculator,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Save,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import {
  formatCOP,
  getAutoFiscalYears,
  resolveMasterTaxParameters,
} from '../../utils/taxEngine';
import type { AppGlobalConfig, GlobalTaxYearConfig } from '../../types';

interface AdminUvtThresholdsMasterCardProps {
  cfgDraft: AppGlobalConfig;
  setCfgDraft: React.Dispatch<React.SetStateAction<AppGlobalConfig>>;
  globalTaxYears: GlobalTaxYearConfig[];
  onSaveMasterTaxConfig: (nextCfg: AppGlobalConfig) => Promise<void>;
}

export function AdminUvtThresholdsMasterCard({
  cfgDraft,
  setCfgDraft,
  globalTaxYears,
  onSaveMasterTaxConfig,
}: AdminUvtThresholdsMasterCardProps) {
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  const auto = useMemo(() => getAutoFiscalYears(), []);
  const master = useMemo(
    () => resolveMasterTaxParameters(cfgDraft, globalTaxYears),
    [cfgDraft, globalTaxYears]
  );

  const autoSyncEnabled = cfgDraft.autoSyncFiscalYear !== false;

  const updateUvtForYear = (year: number, nextUvt: number) => {
    const cleanVal = Math.max(1000, Math.round(nextUvt || 0));
    const minSanc = Math.round(((cfgDraft.minSanctionUvt || 10) * cleanVal) / 1000) * 1000;
    setCfgDraft((prev) => {
      const existing = Array.isArray(prev.uvtHistory) ? [...prev.uvtHistory] : [];
      const baseYears = master.uvtHistory3Years.map((h) => ({
        year: h.year,
        uvtValue: h.uvtValue,
        minSanctionCop: h.minSanctionCop,
        label: h.label,
      }));
      const map = new Map<number, { year: number; uvtValue: number; minSanctionCop: number; label?: string }>();
      for (const b of baseYears) map.set(b.year, b);
      for (const e of existing) map.set(e.year, e);
      map.set(year, {
        year,
        uvtValue: cleanVal,
        minSanctionCop: minSanc,
        label:
          year === master.filingCalendarYear
            ? `UVT Año de Presentación ${year}`
            : year === master.taxableYear
              ? `UVT Año Gravable ${year} (Topes)`
              : `UVT Oficial ${year}`,
      });
      const sorted = Array.from(map.values()).sort((a, b) => a.year - b.year);
      return {
        ...prev,
        uvtHistory: sorted,
        ...(year === master.filingCalendarYear
          ? { uvtCurrYear: year, uvtCurrValue: cleanVal }
          : {}),
        ...(year === master.taxableYear
          ? { uvtPrevYear: year, uvtPrevValue: cleanVal }
          : {}),
      };
    });
  };

  const handleFilingYearChange = (nextFilingYear: number) => {
    const cleanFiling = Math.max(2025, Math.min(2040, Math.round(nextFilingYear || auto.calendarYear)));
    const nextTaxable = cleanFiling - 1;
    setCfgDraft((prev) => ({
      ...prev,
      autoSyncFiscalYear: false,
      activeTaxYear: cleanFiling,
      uvtCurrYear: cleanFiling,
      uvtPrevYear: nextTaxable,
    }));
  };

  const handleTaxableYearChange = (nextTaxableYear: number) => {
    const cleanTaxable = Math.max(2024, Math.min(2039, Math.round(nextTaxableYear || auto.taxableYear)));
    setCfgDraft((prev) => ({
      ...prev,
      autoSyncFiscalYear: false,
      uvtPrevYear: cleanTaxable,
    }));
  };

  const handleRestoreDefaults = () => {
    setCfgDraft((prev) => ({
      ...prev,
      autoSyncFiscalYear: true,
      thresholdPatrimonioUvt: 4500,
      thresholdIngresosUvt: 1400,
      thresholdTarjetasUvt: 1400,
      thresholdComprasUvt: 1400,
      thresholdConsignacionesUvt: 1400,
      minSanctionUvt: 10,
    }));
    setSavedBanner('Valores legales estándar restaurados en el borrador. Haz clic en "Guardar y Aplicar" para publicarlos.');
  };

  const handleSaveNow = async () => {
    setSaving(true);
    setSavedBanner(null);
    try {
      const normalizedHistory = master.uvtHistory3Years.map((row) => ({
        year: row.year,
        uvtValue: row.uvtValue,
        minSanctionCop: Math.round((master.minSanctionUvt * row.uvtValue) / 1000) * 1000,
        label: row.label,
      }));
      const nextCfg: AppGlobalConfig = {
        ...cfgDraft,
        activeTaxYear: master.filingCalendarYear,
        uvtCurrYear: master.filingCalendarYear,
        uvtCurrValue: master.uvtFilingValue,
        uvtPrevYear: master.taxableYear,
        uvtPrevValue: master.uvtTaxableValue,
        uvtHistory: normalizedHistory,
        thresholdPatrimonioUvt: master.thresholds.patrimonio.uvtCount,
        thresholdIngresosUvt: master.thresholds.ingresos.uvtCount,
        thresholdTarjetasUvt: master.thresholds.tarjeta.uvtCount,
        thresholdComprasUvt: master.thresholds.compras.uvtCount,
        thresholdConsignacionesUvt: master.thresholds.consignaciones.uvtCount,
        minSanctionUvt: master.minSanctionUvt,
      };
      setCfgDraft(nextCfg);
      await onSaveMasterTaxConfig(nextCfg);
      setSavedBanner(
        `¡Configuración Anual guardada y propagada al instante! AG ${master.taxableYear} (Presentación ${master.filingCalendarYear}) · Sanción mínima ${formatCOP(master.minSanctionCop)} COP.`
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-3xl border-2 border-[#6D28D9]/25 bg-gradient-to-br from-[#F5F3FF]/80 via-white to-[#ECFDF5]/40 p-5 sm:p-6 space-y-5 shadow-sm">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#DDD6FE] pb-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 rounded-full bg-[#4C1D95] text-white px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider">
            <Calculator className="h-3.5 w-3.5" />
            <span>Configuración Anual de UVT y Topes de Renta</span>
          </div>
          <h3 className="text-lg sm:text-xl font-extrabold text-[#0F172A]">
            Editor Maestro Global: Años, UVT (Últimos 3 Años) y Cantidad de UVT por Tope
          </h3>
          <p className="text-xs text-[#334155]">
            Cualquier cambio guardado aquí recalcula instantáneamente la <strong>Homepage</strong>, gráficos comparativos, <strong>Validador de Topes</strong>, <strong>Liquidador de Sanciones</strong> y las respuestas de <strong>DIDU IA</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRestoreDefaults}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#334155] hover:bg-[#F8FAFC]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Restaurar E.T.</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveNow()}
            className="tc-btn-3d inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-extrabold text-white disabled:opacity-60"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            <span>Guardar y Aplicar en Toda la App</span>
          </button>
        </div>
      </div>

      {savedBanner && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>{savedBanner}</span>
        </div>
      )}

      {/* 1. Control de Año de Presentación y Año Gravable */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-[#DDD6FE] bg-white p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-[#4C1D95]">
              Sincronización Automática Anual
            </span>
            <button
              type="button"
              onClick={() =>
                setCfgDraft((prev) => ({
                  ...prev,
                  autoSyncFiscalYear: prev.autoSyncFiscalYear === false,
                }))
              }
              className={`rounded-full px-3 py-1 text-[11px] font-extrabold transition-colors ${
                autoSyncEnabled
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-200 text-slate-700'
              }`}
            >
              {autoSyncEnabled ? 'Automático (ON)' : 'Manual (Personalizado)'}
            </button>
          </div>
          <p className="text-[11px] text-[#64748B] leading-relaxed">
            Regla colombiana: en año calendario <strong>{auto.calendarYear}</strong> se declaran los topes del <strong>Año Gravable {auto.taxableYear}</strong>. Si necesitas proyectar otro año (ej. 2027 → AG 2026), cambia los años abajo.
          </p>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-1.5">
          <label className="block text-xs font-extrabold text-[#0F172A]">
            Año Calendario de Presentación
          </label>
          <input
            type="number"
            min={2025}
            max={2040}
            value={master.filingCalendarYear}
            onChange={(e) => handleFilingYearChange(Number(e.target.value))}
            className="w-full rounded-xl border border-[#6D28D9]/30 bg-[#FAF5FF] px-3 py-2 font-tabular text-base font-extrabold text-[#2E1065]"
          />
          <p className="text-[11px] text-[#64748B]">
            Define la UVT base de la sanción mínima y el calendario DIAN vigente.
          </p>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-1.5">
          <label className="block text-xs font-extrabold text-[#0F172A]">
            Año Gravable a Declarar (AG)
          </label>
          <input
            type="number"
            min={2024}
            max={2039}
            value={master.taxableYear}
            onChange={(e) => handleTaxableYearChange(Number(e.target.value))}
            className="w-full rounded-xl border border-[#6D28D9]/30 bg-[#FAF5FF] px-3 py-2 font-tabular text-base font-extrabold text-[#2E1065]"
          />
          <p className="text-[11px] text-[#64748B]">
            Define la UVT con la que se multiplican los 5 topes de obligación.
          </p>
        </div>
      </div>

      {/* 2. Valores Oficiales de UVT (Últimos 3 Años Visibles y Editables) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#4C1D95] flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Valores Oficiales de UVT por Año (Últimos 3 Años)</span>
          </p>
          <span className="text-[11px] font-semibold text-[#64748B]">
            Edita el valor en COP de cada año
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {master.uvtHistory3Years.map((row) => (
            <div
              key={row.year}
              className={`rounded-2xl border p-4 space-y-2 ${
                row.isFilingYear
                  ? 'border-[#6D28D9] bg-[#F5F3FF]/60'
                  : row.isTaxableYear
                    ? 'border-emerald-300 bg-emerald-50/40'
                    : 'border-[#E2E8F0] bg-white'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#0F172A]">
                  UVT {row.year}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                    row.isFilingYear
                      ? 'bg-[#4C1D95] text-white'
                      : row.isTaxableYear
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {row.isFilingYear
                    ? 'Año Presentación (Sanción)'
                    : row.isTaxableYear
                      ? 'Año Gravable (Topes)'
                      : 'Comparativo Anterior'}
                </span>
              </div>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-extrabold text-[#64748B]">
                  $
                </span>
                <input
                  type="number"
                  min={10000}
                  step={1}
                  value={row.uvtValue}
                  onChange={(e) => updateUvtForYear(row.year, Number(e.target.value))}
                  className="w-full rounded-xl border border-[#CBD5E1] bg-white pl-7 pr-14 py-2 font-tabular text-sm font-extrabold text-[#0F172A]"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-[#64748B]">
                  COP
                </span>
              </div>
              <p className="text-[11px] font-bold text-red-700 font-tabular">
                Sanción mínima ({master.minSanctionUvt} UVT): {formatCOP(row.minSanctionCop)}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* 3. Cantidad de UVT Editable para los 5 Topes + Sanción Mínima */}
      <div className="space-y-2.5">
        <p className="text-xs font-extrabold uppercase tracking-wider text-[#4C1D95]">
          Cantidad de UVT Editable por Tope (AG {master.taxableYear} · UVT {formatCOP(master.uvtTaxableValue)}) y Sanción Mínima ({master.filingCalendarYear})
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {(
            [
              {
                key: 'thresholdPatrimonioUvt' as const,
                label: 'Patrimonio Bruto',
                value: master.thresholds.patrimonio.uvtCount,
                cop: master.thresholds.patrimonio.copCurrent,
                prevCop: master.thresholds.patrimonio.copPrevCompare,
                note: 'Por defecto 4.500 UVT · Art. 592 E.T.',
              },
              {
                key: 'thresholdIngresosUvt' as const,
                label: 'Ingresos Brutos',
                value: master.thresholds.ingresos.uvtCount,
                cop: master.thresholds.ingresos.copCurrent,
                prevCop: master.thresholds.ingresos.copPrevCompare,
                note: 'Por defecto 1.400 UVT · Art. 592 E.T.',
              },
              {
                key: 'thresholdTarjetasUvt' as const,
                label: 'Consumos Tarjeta de Crédito',
                value: master.thresholds.tarjeta.uvtCount,
                cop: master.thresholds.tarjeta.copCurrent,
                prevCop: master.thresholds.tarjeta.copPrevCompare,
                note: 'Por defecto 1.400 UVT · Art. 594-3 E.T.',
              },
              {
                key: 'thresholdComprasUvt' as const,
                label: 'Compras y Consumos Totales',
                value: master.thresholds.compras.uvtCount,
                cop: master.thresholds.compras.copCurrent,
                prevCop: master.thresholds.compras.copPrevCompare,
                note: 'Por defecto 1.400 UVT · Art. 594-3 E.T.',
              },
              {
                key: 'thresholdConsignacionesUvt' as const,
                label: 'Consignaciones e Inversiones',
                value: master.thresholds.consignaciones.uvtCount,
                cop: master.thresholds.consignaciones.copCurrent,
                prevCop: master.thresholds.consignaciones.copPrevCompare,
                note: 'Por defecto 1.400 UVT · Art. 594-3 E.T.',
              },
            ] as const
          ).map((item) => (
            <div
              key={item.key}
              className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-2"
            >
              <label className="block text-xs font-extrabold text-[#0F172A]">
                {item.label}
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  step={10}
                  value={item.value}
                  onChange={(e) =>
                    setCfgDraft((prev) => ({
                      ...prev,
                      [item.key]: Math.max(1, Number(e.target.value) || 1),
                    }))
                  }
                  className="w-28 rounded-xl border border-[#6D28D9]/30 bg-[#FAF5FF] px-3 py-1.5 font-tabular text-sm font-extrabold text-[#2E1065]"
                />
                <span className="text-xs font-bold text-[#4C1D95]">UVT</span>
                <span className="ml-auto font-tabular text-sm font-black text-emerald-700">
                  {formatCOP(item.cop)}
                </span>
              </div>
              <p className="text-[10px] text-[#64748B] flex items-center justify-between gap-2">
                <span>{item.note}</span>
                <span className="font-tabular font-semibold">
                  AG {master.prevCompareTaxableYear}: {formatCOP(item.prevCop)}
                </span>
              </p>
            </div>
          ))}

          {/* Sanción Mínima Legal */}
          <div className="rounded-2xl border-2 border-red-200 bg-red-50/50 p-4 space-y-2">
            <label className="flex items-center gap-1.5 text-xs font-extrabold text-red-900">
              <ShieldAlert className="h-3.5 w-3.5 text-red-600" />
              <span>Sanción Mínima Legal (Art. 639 E.T.)</span>
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                step={1}
                value={master.minSanctionUvt}
                onChange={(e) =>
                  setCfgDraft((prev) => ({
                    ...prev,
                    minSanctionUvt: Math.max(1, Number(e.target.value) || 10),
                  }))
                }
                className="w-24 rounded-xl border border-red-300 bg-white px-3 py-1.5 font-tabular text-sm font-extrabold text-red-900"
              />
              <span className="text-xs font-bold text-red-800">UVT</span>
              <span className="ml-auto font-tabular text-sm font-black text-red-700">
                {formatCOP(master.minSanctionCop)}
              </span>
            </div>
            <p className="text-[10px] text-red-800">
              Calculada con UVT {master.filingCalendarYear} ({formatCOP(master.uvtFilingValue)}), redondeada al múltiplo de mil.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
