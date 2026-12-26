import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, ArrowLeft, BookOpen, Calculator, CheckCircle2, ChevronRight,
  Clock, Crown, FileText, GraduationCap, Lightbulb, PartyPopper, RotateCcw,
  Scale, Search, ShieldCheck, Sparkles,
} from 'lucide-react';
import { TRAINING_CATEGORIES, TRAINING_TOPICS, TrainingTopic } from '../data/trainingCatalog';

const STORAGE_KEY = 'tc_academy_pro_v5';

function shuffleIndices(len: number): number[] {
  const arr = Array.from({ length: len }, (_, i) => i);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function loadDone(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch { /* ignore */ }
  return [];
}

function ProgressRing({ pct }: { pct: number }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const offset = c - (pct / 100) * c;
  return (
    <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
      <svg className="w-24 h-24 -rotate-90" viewBox="0 0 84 84">
        <circle cx="42" cy="42" r={r} fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="7" />
        <circle
          cx="42" cy="42" r={r} fill="none" stroke="url(#tcRingGrad)" strokeWidth="7"
          strokeLinecap="round" strokeDasharray={c} strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 0.8s ease' }}
        />
        <defs>
          <linearGradient id="tcRingGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#D4AF37" />
            <stop offset="100%" stopColor="#6EE7B7" />
          </linearGradient>
        </defs>
      </svg>
      <span className="absolute text-lg font-extrabold text-white">{pct}%</span>
    </div>
  );
}

export function TrainingCenterPage() {
  const [doneIds, setDoneIds] = useState<string[]>(loadDone);
  const [selectedCat, setSelectedCat] = useState<string>('all');
  const [query, setQuery] = useState<string>('');
  const [activeTopic, setActiveTopic] = useState<TrainingTopic | null>(null);
  const [optionOrder, setOptionOrder] = useState<number[]>([]);
  const [selectedOrig, setSelectedOrig] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<'ok' | 'retry' | null>(null);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(doneIds)); } catch { /* ignore */ }
  }, [doneIds]);

  const catMap = useMemo(() => {
    const m: Record<string, (typeof TRAINING_CATEGORIES)[number]> = {};
    for (const c of TRAINING_CATEGORIES) m[c.id] = c;
    return m;
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TRAINING_TOPICS.filter((t) => {
      if (selectedCat !== 'all' && t.cat !== selectedCat) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.summary.toLowerCase().includes(q) ||
        t.norm.toLowerCase().includes(q) ||
        t.whatIs.toLowerCase().includes(q) ||
        t.example.toLowerCase().includes(q)
      );
    });
  }, [selectedCat, query]);

  const total = TRAINING_TOPICS.length;
  const doneCount = doneIds.length;
  const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;
  const allDone = doneCount >= total;
  const totalMinutes = useMemo(() => TRAINING_TOPICS.reduce((acc, t) => acc + t.readMin, 0), []);

  const openTopic = (topic: TrainingTopic) => {
    setActiveTopic(topic);
    setOptionOrder(shuffleIndices(topic.quiz.options.length));
    setSelectedOrig(null);
    setFeedback(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const markComplete = (id: string) => setDoneIds((prev) => (prev.includes(id) ? prev : [...prev, id]));

  const checkAnswer = () => {
    if (!activeTopic || selectedOrig === null) return;
    if (selectedOrig === activeTopic.quiz.answer) {
      setFeedback('ok');
      markComplete(activeTopic.id);
    } else {
      setFeedback('retry');
      setOptionOrder(shuffleIndices(activeTopic.quiz.options.length));
      setSelectedOrig(null);
    }
  };

  const resetAll = () => {
    setDoneIds([]);
    setActiveTopic(null);
    setFeedback(null);
    setSelectedOrig(null);
  };

  if (activeTopic) {
    const cat = catMap[activeTopic.cat];
    const isCompleted = doneIds.includes(activeTopic.id);
    return (
      <div className="w-full max-w-5xl mx-auto p-4 sm:p-6 space-y-5">
        <button
          onClick={() => setActiveTopic(null)}
          className="inline-flex items-center gap-2 text-sm font-bold text-[#5B21B6] hover:text-[#2E1065] transition"
        >
          <ArrowLeft className="w-4 h-4" /> Volver a la cuadrícula de temas
        </button>

        <article className="rounded-3xl overflow-hidden border border-slate-200 bg-white shadow-2xl">
          <div className={`bg-gradient-to-br ${cat?.color ?? 'from-[#1E0B4B] to-[#7C3AED]'} p-6 sm:p-8 text-white relative overflow-hidden`}>
            <div className="absolute -right-16 -top-16 w-64 h-64 rounded-full bg-[#D4AF37]/20 blur-3xl pointer-events-none" />
            <div className="relative space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-white/20 backdrop-blur-sm">
                  <Crown className="w-3.5 h-3.5 text-[#FDE68A]" /> Exclusivo Premium
                </span>
                <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-white/15">{cat?.title}</span>
                <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#D4AF37]/25 text-[#FEF3C7] border border-[#FDE68A]/40">
                  {activeTopic.norm}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-black/20">
                  <Clock className="w-3.5 h-3.5" /> {activeTopic.readMin} min lectura
                </span>
                {isCompleted && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-400/25 text-emerald-100 border border-emerald-200/40">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Completado
                  </span>
                )}
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold leading-tight">{activeTopic.title}</h1>
              <p className="text-sm text-white/90 max-w-3xl leading-relaxed">{activeTopic.summary}</p>
            </div>
          </div>

          <div className="p-6 sm:p-8 space-y-6">
            <section className="rounded-2xl border border-slate-200 bg-slate-50/80 p-5 sm:p-6 space-y-2.5">
              <h2 className="text-base font-extrabold text-[#2E1065] flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-[#7C3AED]" /> Explicación profunda
              </h2>
              <p className="text-sm text-slate-700 leading-7">{activeTopic.whatIs}</p>
            </section>

            <section className="rounded-2xl border border-violet-200 bg-violet-50/50 p-5 sm:p-6 space-y-3">
              <h2 className="text-base font-extrabold text-[#2E1065] flex items-center gap-2">
                <Scale className="w-5 h-5 text-[#5B21B6]" /> Reglas técnicas, topes y criterios clave
              </h2>
              <ul className="space-y-2.5">
                {activeTopic.details.map((d, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-sm text-slate-800 leading-relaxed">
                    <CheckCircle2 className="w-4 h-4 text-[#7C3AED] mt-1 shrink-0" />
                    <span>{d}</span>
                  </li>
                ))}
              </ul>
            </section>

            <div className="grid md:grid-cols-2 gap-4">
              <section className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-teal-50/60 p-5 space-y-2">
                <h2 className="text-sm font-extrabold text-emerald-900 flex items-center gap-2">
                  <Calculator className="w-4 h-4 text-emerald-700" /> Ejemplo práctico en pesos (COP)
                </h2>
                <p className="text-sm text-emerald-950 leading-relaxed">{activeTopic.example}</p>
              </section>

              <section className="rounded-2xl border border-rose-200 bg-gradient-to-br from-rose-50 to-orange-50/60 p-5 space-y-2">
                <h2 className="text-sm font-extrabold text-rose-900 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600" /> Errores frecuentes que debes evitar
                </h2>
                <ul className="space-y-1.5">
                  {activeTopic.mistakes.map((m, i) => (
                    <li key={i} className="text-xs text-rose-950 leading-relaxed flex items-start gap-2">
                      <span className="font-extrabold text-rose-600">•</span>
                      <span>{m}</span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2.5">
                <h2 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#5B21B6]" /> Soportes que debes conservar
                </h2>
                <ul className="space-y-1.5">
                  {activeTopic.supports.map((s, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-slate-700">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
                <div className="pt-2 border-t border-slate-100 text-xs text-slate-600">
                  <strong className="text-[#2E1065]">Ubicación en formulario:</strong> {activeTopic.whereGoes}
                </div>
              </section>

              <section className="rounded-2xl border border-amber-300 bg-gradient-to-br from-amber-50 via-yellow-50 to-orange-50/70 p-5 space-y-2 flex flex-col justify-between">
                <div className="space-y-2">
                  <h2 className="text-sm font-extrabold text-amber-900 flex items-center gap-2">
                    <Lightbulb className="w-4 h-4 text-amber-600" /> Estrategia profesional de firma
                  </h2>
                  <p className="text-sm text-amber-950 leading-relaxed">{activeTopic.tip}</p>
                </div>
                <div className="text-[11px] font-semibold text-amber-800 pt-2">
                  Referencia: {activeTopic.norm}
                </div>
              </section>
            </div>

            <section className="border-t border-slate-200 pt-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-[#2E1065] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#D4AF37]" /> Comprueba lo aprendido
                </h2>
                <button onClick={() => markComplete(activeTopic.id)} className="text-xs font-semibold text-[#5B21B6] hover:underline">
                  Marcar tema como revisado
                </button>
              </div>
              <p className="text-sm font-semibold text-slate-800">{activeTopic.quiz.q}</p>
              <div className="grid gap-2">
                {optionOrder.map((origIdx) => (
                  <button
                    key={origIdx}
                    onClick={() => setSelectedOrig(origIdx)}
                    className={`text-left px-4 py-3 rounded-xl border text-sm font-medium transition ${
                      selectedOrig === origIdx
                        ? 'border-[#7C3AED] bg-violet-50 text-[#2E1065] shadow-sm ring-1 ring-[#7C3AED]/30'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {activeTopic.quiz.options[origIdx]}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  onClick={checkAnswer}
                  disabled={selectedOrig === null}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#2E1065] to-[#7C3AED] text-white text-sm font-bold hover:opacity-95 disabled:opacity-40 transition shadow-md"
                >
                  Verificar respuesta
                </button>
                {feedback === 'ok' && (
                  <span className="text-sm font-bold text-emerald-700">¡Excelente! Tema dominado y guardado.</span>
                )}
                {feedback === 'retry' && (
                  <span className="text-sm font-semibold text-rose-600">Las opciones cambiaron de lugar. Repasa la ficha e inténtalo de nuevo.</span>
                )}
              </div>
            </section>
          </div>
        </article>
      </div>
    );
  }

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-5 space-y-6">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#160738] via-[#4C1D95] to-[#7C3AED] text-white p-6 sm:p-8 shadow-2xl">
        <div className="absolute -right-24 -top-24 w-80 h-80 rounded-full bg-[#D4AF37]/25 blur-3xl pointer-events-none" />
        <div className="absolute left-1/4 -bottom-28 w-96 h-96 rounded-full bg-fuchsia-400/20 blur-3xl pointer-events-none" />
        <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-3 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-white/15 backdrop-blur-sm text-[#FDE68A] border border-[#FDE68A]/35">
                <Crown className="w-3.5 h-3.5" /> Exclusivo Premium
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-white/10">
                <GraduationCap className="w-3.5 h-3.5" /> {totalMinutes} min de guía técnica
              </span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight">Centro de Entrenamiento Tributario</h1>
            <p className="text-sm text-violet-100 leading-relaxed">
              Guía completa de firma sobre Declaración de Renta de Personas Naturales: cada ficha incluye explicación profunda, reglas técnicas, ejemplo en pesos colombianos, errores frecuentes, soportes y estrategia legal.
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <span className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-white/10 border border-white/15">
                {doneCount} / {total} temas completados
              </span>
              <span className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-white/10 border border-white/15">
                {TRAINING_CATEGORIES.length} categorías completas
              </span>
              <button
                onClick={resetAll}
                className="inline-flex items-center gap-1.5 text-xs font-bold px-3.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 transition"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Volver a iniciar
              </button>
            </div>
          </div>
          <ProgressRing pct={pct} />
        </div>
      </div>

      {allDone && (
        <div className="rounded-2xl border-2 border-[#D4AF37] bg-gradient-to-r from-amber-50 to-yellow-50 p-5 flex flex-wrap items-center justify-between gap-4 shadow-md">
          <div className="flex items-center gap-3">
            <PartyPopper className="w-10 h-10 text-[#B45309] shrink-0" />
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#92400E]">¡Felicitaciones!</div>
              <div className="text-lg font-extrabold text-[#2E1065]">Completaste las {total} secciones avanzadas de Declaración de Renta PN</div>
              <div className="text-xs text-slate-600">Puedes repasar cualquier ficha o volver a iniciar tu recorrido cuando quieras.</div>
            </div>
          </div>
          <button onClick={resetAll} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#4C1D95] text-white text-xs font-bold hover:bg-[#2E1065]">
            <RotateCcw className="w-4 h-4" /> Volver a iniciar
          </button>
        </div>
      )}

      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar tema, norma o ejemplo (ej. cripto, Mesfix, prepagada, ICETEX, exógena, Bancolombia, activos omitidos...)"
          className="w-full pl-11 pr-4 py-3 rounded-2xl border border-slate-200 bg-white text-sm text-slate-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-[#7C3AED]"
        />
      </div>
          <div className="tc-quick-chips flex flex-wrap items-center gap-1.5 mt-2.5">
            {['topes', 'dependientes', 'factura', 'prepagada', 'ICETEX', 'cripto', 'exógena', 'Bancolombia', 'activos omitidos', 'PILA'].map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setQuery(tag)}
                className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-violet-50 text-[#5B21B6] border border-violet-200 hover:bg-[#4C1D95] hover:text-white transition cursor-pointer"
              >
                {tag}
              </button>
            ))}
          </div>

      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setSelectedCat('all')}
          className={`px-3.5 py-2 rounded-full text-xs font-bold border transition ${
            selectedCat === 'all' ? 'bg-[#2E1065] text-white border-[#2E1065] shadow-md' : 'bg-white text-slate-700 border-slate-200 hover:border-[#7C3AED]'
          }`}
        >
          Todos ({total})
        </button>
        {TRAINING_CATEGORIES.map((c) => {
          const count = TRAINING_TOPICS.filter((t) => t.cat === c.id).length;
          return (
            <button
              key={c.id}
              onClick={() => setSelectedCat(c.id)}
              className={`px-3.5 py-2 rounded-full text-xs font-bold border transition ${
                selectedCat === c.id ? 'bg-[#5B21B6] text-white border-[#5B21B6] shadow-md' : 'bg-white text-slate-700 border-slate-200 hover:border-[#7C3AED]'
              }`}
            >
              {c.title} ({count})
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {filtered.map((topic) => {
          const cat = catMap[topic.cat];
          const done = doneIds.includes(topic.id);
          return (
            <button
              key={topic.id}
              onClick={() => openTopic(topic)}
              className="group text-left rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm hover:shadow-2xl hover:-translate-y-1.5 hover:border-[#8B5CF6] transition-all duration-300 flex flex-col justify-between"
            >
              <div>
                <div className={`h-2.5 w-full bg-gradient-to-r ${cat?.color ?? 'from-[#4C1D95] to-[#7C3AED]'}`} />
                <div className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-violet-50 text-[#4C1D95] border border-violet-200">
                      {topic.badge}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500">
                      <Clock className="w-3 h-3" /> {topic.readMin}m
                      {done && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 ml-1" />}
                    </span>
                  </div>
                  <h3 className="text-sm font-extrabold text-[#0F172A] group-hover:text-[#4C1D95] transition line-clamp-2">
                    {topic.title}
                  </h3>
                  <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed">{topic.summary}</p>
                </div>
              </div>
              <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between text-[11px] font-semibold">
                <span className="text-slate-500 truncate max-w-[65%]">{topic.norm}</span>
                <span className="text-[#5B21B6] inline-flex items-center gap-0.5 group-hover:translate-x-1 transition">
                  Leer ficha <ChevronRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div className="text-center py-12 bg-white rounded-2xl border border-slate-200 text-sm text-slate-500">
          No se encontraron temas para "{query}". Prueba con otra palabra clave.
        </div>
      )}

      <div className="rounded-2xl bg-slate-50 border border-slate-200 px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-[#5B21B6] shrink-0" />
          Herramienta educativa exclusiva para usuarios Premium. No reemplaza la asesoría ni la firma de un Contador Público.
        </span>
        <span className="text-slate-500">Elaborado con base en la base de conocimiento de Contadia.</span>
      </div>
    </div>
  );
}