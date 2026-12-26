import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  ShieldCheck,
} from 'lucide-react';

type FilingStatus = 'on_time' | 'not_required' | 'late' | 'pending' | 'upcoming';

interface DeclRecord {
  taxYear: number;
  dueDate: string; // YYYY-MM-DD
  status: FilingStatus;
  isDue: boolean;
}

const KEY = 'tc_last3_decl_status_v2';

function buildDefaults(): DeclRecord[] {
  const now = new Date();
  const currentYear = now.getFullYear();
  const todayIso = now.toISOString().slice(0, 10);

  const years = [currentYear - 3, currentYear - 2, currentYear - 1];
  return years.map((taxYear) => {
    const filingYear = taxYear + 1;
    const dueDate = `${filingYear}-10-24`;
    const isDue = todayIso > dueDate;
    return {
      taxYear,
      dueDate,
      isDue,
      status: isDue ? 'pending' : 'upcoming',
    };
  });
}

function loadRecords(): DeclRecord[] {
  const defaults = buildDefaults();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults;
    const saved = JSON.parse(raw) as Partial<DeclRecord>[];
    const savedMap = new Map(saved.map((item) => [item.taxYear, item.status]));
    return defaults.map((def) => {
      const prev = savedMap.get(def.taxYear);
      if (!def.isDue) return { ...def, status: 'upcoming' };
      if (
        prev === 'on_time' ||
        prev === 'not_required' ||
        prev === 'late' ||
        prev === 'pending'
      ) {
        return { ...def, status: prev };
      }
      return def;
    });
  } catch {
    return defaults;
  }
}

export function LastThreeDeadlinesCard() {
  const [records, setRecords] = useState<DeclRecord[]>(loadRecords);

  const cycleStatus = (taxYear: number) => {
    const order: FilingStatus[] = ['on_time', 'not_required', 'late', 'pending'];
    const next = records.map((r) => {
      if (r.taxYear !== taxYear || !r.isDue) return r;
      const curIdx = order.indexOf(r.status);
      const nextIdx = curIdx >= 0 ? (curIdx + 1) % order.length : 0;
      return { ...r, status: order[nextIdx] };
    });
    setRecords(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  };

  const meta: Record<
    FilingStatus,
    { label: string; cls: string; icon: typeof CheckCircle2 }
  > = {
    on_time: {
      label: 'Presentada',
      cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      icon: CheckCircle2,
    },
    not_required: {
      label: 'No obligado',
      cls: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      icon: ShieldCheck,
    },
    late: {
      label: 'Presentada extemp.',
      cls: 'bg-amber-50 text-amber-800 border-amber-300',
      icon: AlertTriangle,
    },
    pending: {
      label: 'Pendiente',
      cls: 'bg-rose-50 text-rose-700 border-rose-200',
      icon: Clock,
    },
    upcoming: {
      label: 'Próxima a vencer',
      cls: 'bg-violet-50 text-[#5B21B6] border-violet-200',
      icon: Clock,
    },
  };

  const stats = useMemo(() => {
    const dueOnly = records.filter((r) => r.isDue);
    const onTime = dueOnly.filter((r) => r.status === 'on_time').length;
    const notRequired = dueOnly.filter((r) => r.status === 'not_required').length;
    const late = dueOnly.filter((r) => r.status === 'late').length;
    const pending = dueOnly.filter((r) => r.status === 'pending').length;
    const complied = onTime + notRequired + late;
    const pct = dueOnly.length > 0 ? Math.round((complied / dueOnly.length) * 100) : 100;
    return { dueCount: dueOnly.length, onTime, notRequired, late, pending, complied, pct };
  }, [records]);

  const barColor =
    stats.pct >= 100
      ? 'bg-emerald-400'
      : stats.pct >= 67
        ? 'bg-amber-300'
        : 'bg-rose-400';

  return (
    <div className="rounded-3xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div className="bg-gradient-to-r from-[#1E0B4B] via-[#4C1D95] to-[#7C3AED] text-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold flex items-center gap-2">
              <CalendarClock className="w-5 h-5 text-[#FDE68A]" /> Últimas 3 declaraciones y cumplimiento DIAN
            </h3>
            <p className="text-xs text-violet-100 mt-0.5">
              <strong>Presentada</strong> y <strong>No obligado</strong> cuentan como cumplidas. Solo se miden años ya vencidos.
            </p>
          </div>
          <div className="text-right">
            <div className="text-2xl font-black text-[#FDE68A] leading-none">{stats.pct}%</div>
            <div className="text-[11px] text-violet-100 mt-1">
              {stats.complied}/{stats.dueCount} vencidas cumplidas
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <div className="h-2.5 w-full rounded-full bg-white/15 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${barColor}`}
              style={{ width: `${stats.pct}%` }}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-emerald-100">
              Presentadas: {stats.onTime + stats.late}
            </span>
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-indigo-100">
              No obligado: {stats.notRequired}
            </span>
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-rose-100">
              Pendientes: {stats.pending}
            </span>
            {stats.late > 0 && (
              <span className="rounded-full bg-amber-400/25 px-2.5 py-0.5 text-[#FDE68A]">
                Extemp.: {stats.late}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="p-4 grid sm:grid-cols-3 gap-3">
        {records.map((r) => {
          const m = meta[r.status];
          const Icon = m.icon;
          return (
            <button
              key={r.taxYear}
              type="button"
              onClick={() => cycleStatus(r.taxYear)}
              disabled={!r.isDue}
              className={`text-left rounded-2xl border p-4 transition space-y-2 ${
                r.isDue
                  ? 'border-slate-200 hover:border-[#7C3AED] hover:shadow-md cursor-pointer bg-white'
                  : 'border-slate-200/80 opacity-90 bg-slate-50 cursor-default'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-extrabold text-[#2E1065]">AG {r.taxYear}</span>
                <span className="text-[11px] font-semibold text-slate-500">Vence: {r.dueDate}</span>
              </div>
              <span className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full border ${m.cls}`}>
                <Icon className="w-3.5 h-3.5" /> {m.label}
              </span>
              <p className="text-[11px] text-slate-500 leading-snug">
                {r.isDue
                  ? 'Toca para cambiar: Presentada → No obligado → Extemp. → Pendiente.'
                  : 'No entra en el cálculo hasta que venza su plazo DIAN.'}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
}