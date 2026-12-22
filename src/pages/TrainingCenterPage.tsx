import React, { useMemo, useState } from 'react';
import { Award, BookOpen, CheckCircle2, FileCheck2, Calculator, ShieldCheck, RotateCcw } from 'lucide-react';

const KEY = 'tc_training_drpn_v1';
interface Prog { done: string[]; best: number; badge: boolean; }

const readProg = (): Prog => {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { done: [], best: 0, badge: false, ...JSON.parse(raw) };
  } catch {}
  return { done: [], best: 0, badge: false };
};

const MODS = [
  { id: 'm1', icon: BookOpen, title: '1. Obligados a declarar (AG2025)', summary: 'Evalúa topes de patrimonio, ingresos, tarjetas y consignaciones en UVT.', points: ['UVT 2025: $49.799 (Res. 000193).', 'UVT 2026: $52.374 (Res. 000238).', 'Superar un solo tope obliga a declarar.'] },
  { id: 'm2', icon: FileCheck2, title: '2. Soportes y cédula general', summary: 'Prepara certificados, extractos y cruza exógena DIAN antes de liquidar.', points: ['Separa trabajo, capital y no laborales.', 'Conserva factura electrónica bancarizada.', 'Cruza exógena DIAN antes de radicar.'] },
  { id: 'm3', icon: Calculator, title: '3. Depuración y límite del 40%', summary: 'Aplica rentas exentas y deducciones sin exceder el techo del Art. 336 E.T.', points: ['Valida salud y pensión obligatoria.', 'Revisa vivienda y medicina prepagada.', 'Suma aparte dependientes extra y 1% FE.'] },
  { id: 'm4', icon: ShieldCheck, title: '4. Presentación y sanciones', summary: 'Programa alertas por NIT y evita extemporaneidad.', points: ['Sanción mínima 2026: 10 UVT ($524.000).', 'Guarda acuse de recibo y pago.', 'Evalúa corrección voluntaria si aplica.'] },
];

const QUIZ = [
  { id: 'q1', q: '¿Valor de la UVT 2025 (Res. DIAN 000193)?', opts: ['$47.065', '$49.799', '$52.374'], ok: 1 },
  { id: 'q2', q: '¿Si superas SOLO UN tope para declarar?', opts: ['No declaras', 'Presentas DRPN', 'Solo IVA'], ok: 1 },
  { id: 'q3', q: '¿Qué revisar antes de radicar?', opts: ['Exógena DIAN', 'Borrar extractos', 'Omitir dependientes'], ok: 0 },
  { id: 'q4', q: '¿Sanción mínima 2026 (10 UVT)?', opts: ['$498.000', '$524.000', '$733.000'], ok: 1 },
  { id: 'q5', q: '¿Mínimo para desbloquear insignia?', opts: ['60% (3/5)', '80% (4/5)', '100% (5/5)'], ok: 1 },
];

export function TrainingCenterPage() {
  const [prog, setProg] = useState<Prog>(readProg);
  const [ans, setAns] = useState<Record<string, number>>({});
  const [sent, setSent] = useState(false);

  const save = (n: Prog) => { setProg(n); try { localStorage.setItem(KEY, JSON.stringify(n)); } catch {} };
  const toggle = (id: string) => save({ ...prog, done: prog.done.includes(id) ? prog.done.filter((x) => x !== id) : [...prog.done, id] });
  const score = useMemo(() => QUIZ.reduce((a, q) => a + (ans[q.id] === q.ok ? 1 : 0), 0), [ans]);
  const pct = Math.round((prog.done.length / MODS.length) * 100);

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
      <section className="rounded-3xl border border-[#DDD6FE] bg-gradient-to-br from-[#2E1065] via-[#4C1D95] to-[#6D28D9] p-6 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-[#FDE68A]">
              <Award className="h-3.5 w-3.5" /> Guía definitiva DRPN AG2025 — Contadia
            </span>
            <h1 className="mt-3 text-2xl font-bold md:text-3xl">Centro de Entrenamiento</h1>
            <p className="mt-1 text-sm text-purple-100">Completa los 4 módulos y aprueba el quiz (≥ 4/5) para ganar tu insignia.</p>
          </div>
          <div className="rounded-2xl bg-white/10 px-5 py-3 text-center">
            <div className="text-3xl font-bold">{pct}%</div>
            <div className="text-xs text-purple-100">{prog.done.length}/{MODS.length} módulos</div>
            {prog.badge && <div className="mt-2 rounded-full bg-[#D4AF37] px-2.5 py-0.5 text-[11px] font-bold text-[#0F172A]">Insignia lograda</div>}
          </div>
        </div>
        <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-white/20">
          <div className="h-full rounded-full bg-[#D4AF37] transition-all" style={{ width: `${pct}%` }} />
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {MODS.map((m) => {
          const Icon = m.icon; const done = prog.done.includes(m.id);
          return (
            <article key={m.id} className={`rounded-2xl border bg-white p-5 shadow-sm ${done ? 'border-emerald-300' : 'border-[#E2E8F0]'}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${done ? 'bg-emerald-50 text-emerald-600' : 'bg-[#F5F3FF] text-[#6D28D9]'}`}><Icon className="h-5 w-5" /></div>
                  <h2 className="font-bold text-[#0F172A]">{m.title}</h2>
                </div>
                <button type="button" onClick={() => toggle(m.id)} className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${done ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
                  <CheckCircle2 className="h-3.5 w-3.5" /> {done ? 'Listo' : 'Marcar'}
                </button>
              </div>
              <p className="mt-2 text-sm text-slate-600">{m.summary}</p>
              <ul className="mt-3 space-y-1 text-xs text-slate-700">{m.points.map((p, i) => <li key={i}>• {p}</li>)}</ul>
            </article>
          );
        })}
      </section>

      <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
        <div className="flex justify-between"><h2 className="text-lg font-bold text-[#0F172A]">Quiz rápido (5 preguntas)</h2><span className="text-xs text-slate-500">Mejor: {prog.best}/5</span></div>
        <div className="mt-4 space-y-3">
          {QUIZ.map((q, qi) => (
            <div key={q.id} className="rounded-xl bg-slate-50 p-3.5">
              <p className="text-sm font-semibold text-[#0F172A]">{qi + 1}. {q.q}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {q.opts.map((opt, oi) => {
                  const sel = ans[q.id] === oi;
                  const cls = sent ? (oi === q.ok ? 'border-emerald-400 bg-emerald-50' : sel ? 'border-rose-400 bg-rose-50' : 'border-slate-200 bg-white') : (sel ? 'border-[#6D28D9] bg-[#F5F3FF]' : 'border-slate-200 bg-white');
                  return <button key={oi} type="button" disabled={sent} onClick={() => setAns((p) => ({ ...p, [q.id]: oi }))} className={`rounded-xl border px-3 py-1.5 text-xs font-medium ${cls}`}>{opt}</button>;
                })}
              </div>
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm font-semibold">{sent ? `Resultado: ${score}/5 — ${score >= 4 ? '¡Insignia desbloqueada!' : 'Intenta nuevamente (mín. 4/5)'}` : 'Responde las 5 preguntas.'}</div>
          {sent ? (
            <button type="button" onClick={() => { setAns({}); setSent(false); }} className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"><RotateCcw className="h-3.5 w-3.5" /> Reintentar</button>
          ) : (
            <button type="button" disabled={Object.keys(ans).length < QUIZ.length} onClick={() => { setSent(true); save({ ...prog, best: Math.max(prog.best, score), badge: prog.badge || score >= 4 }); }} className="rounded-xl bg-[#6D28D9] px-5 py-2 text-xs font-semibold text-white disabled:opacity-40">Calificar</button>
          )}
        </div>
      </section>
    </div>
  );
}