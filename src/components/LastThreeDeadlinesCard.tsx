import React, { useMemo, useState } from 'react';
import { AlertTriangle, CalendarClock, CheckCircle2, Clock } from 'lucide-react';

type FilingStatus = 'on_time' | 'late' | 'pending' | 'upcoming';

interface DeclRecord {
  taxYear: number;
  filingYear: number;
  dueDate: string;
  isDue: boolean;
  status: FilingStatus;
}

const KEY = 'tc_last3_decl_status_v2';

function buildDefaults(): DeclRecord[] {
  const now = new Date();
  const curYear = now.getFullYear();
  const curMonth = now.getMonth() + 1; // 1..12
  return [1, 2, 3].map((offset) => {
    const filingYear = curYear - (offset - 1);
    const taxYear = filingYear - 1;
    // En Colombia renta PN vence aprox. agosto-octubre de filingYear
    const isDue = filingYear < curYear || (filingYear === curYear && curMonth >= 11);
    return {
      taxYear,
      filingYear,
      dueDate: `Ago–Oct ${filingYear}`,
      isDue,
      status: !isDue ? 'upcoming' : offset === 1 ? 'on_time' : 'on_time',
    };
  });
}

function loadRecords(): DeclRecord[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as DeclRecord[];
  } catch { /* ignore */ }
  return buildDefaults();
}

export function LastThreeDeadlinesCard() {
  const [records, setRecords] = useState<DeclRecord[]>(loadRecords);

  const cycleStatus = (taxYear: number) => {
    const order: FilingStatus[] = ['on_time', 'late', 'pending'];
    const next = records.map((r) => {
      if (r.taxYear !== taxYear || !r.isDue) return r;
      const curIdx = order.indexOf(r.status);
      return { ...r, status: order[(curIdx + 1) % order.length] };
    });
    setRecords(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ }
  };

  const meta: Record<FilingStatus, { label: string; cls: string; icon: typeof CheckCircle2 }> = {
    on_time: { label: 'Presentada a tiempo', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', icon: CheckCircle2 },
    late: { label: 'Extemporánea', cls: 'bg-amber-50 text-amber-800 border-amber-300', icon: AlertTriangle },
    pending: { label: 'Pendiente / Vencida', cls: 'bg-rose-50 text-rose-700 border-rose-200', icon: Clock },
    upcoming: { label: 'En proceso / Próxima', cls: 'bg-violet-50 text-[#5B21B6] border-violet-200', icon: Clock },
  };

  const stats = useMemo(() => {
    const dueOnly = records.filter((r) => r.isDue);
    const complied = dueOnly.filter((r) => r.status === 'on_time' || r.status === 'late').length;
    const pct = dueOnly.length > 0 ? Math.round((complied / dueOnly.length) * 100) : 100;
    const late = dueOnly.filter((r) => r.status === 'late').length;
    return { dueCount: dueOnly.length, complied, pct, late };
  }, [records]);

  return (
    <div className="rounded-3xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div className="bg-gradient-to-r from-[#1E0B4B] via-[#4C1D95] to-[#7C3AED] text-white p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-extrabold flex items-center gap-2">
            <CalendarClock className="w-5 h-5 text-[#FDE68A]" /> Últimas 3 declaraciones y cumplimiento DIAN
          </h3>
          <p className="text-xs text-violet-100 mt-0.5">
            El % de cumplimiento se calcula <strong>solo sobre años ya vencidos</strong>. Las próximas a vencer no restan tu puntaje.
          </p>
        </div>
        <div className="text-right">
          <div className="text-lg font-extrabold text-[#FDE68A]">{stats.pct}% cumplimiento</div>
          <div className="text-[11px] text-violet-100">
            {stats.complied}/{stats.dueCount} vencidas al día {stats.late > 0 ? `· ${stats.late} extemp.` : ''}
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
              onClick={() => cycleStatus(r.taxYear)}
              disabled={!r.isDue}
              className={`text-left rounded-2xl border border-slate-200 p-4 transition space-y-2 ${
                r.isDue ? 'hover:border-[#7C3AED] hover:shadow-md cursor-pointer' : 'opacity-90 bg-slate-50 cursor-default'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-extrabold text-[#2E1065]">AG {r.taxYear}</span>
                <span className="text-[11px] font-semibold text-slate-500">Vence: {r.dueDate}</span>
              </div>
              <span className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full border ${m.cls}`}>
                <Icon className="w-3.5 h-3.5" /> {m.label}
              </span>
              <p className="text-[11px] text-slate-500">
                {r.isDue ? 'Toca para cambiar estado. Recuerda subir el PDF en Mis Declaraciones.' : 'No entra en el cálculo hasta que venza su plazo DIAN.'}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
}