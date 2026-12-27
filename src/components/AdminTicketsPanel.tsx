import React, { useEffect, useState } from 'react';
import {
  Bug,
  CalendarClock,
  CheckCircle2,
  Clock,
  Cloud,
  Inbox,
  RefreshCw,
  Send,
  Trash2,
} from 'lucide-react';
import {
  deleteDictamenTicketCloud,
  listDictamenTicketsCloud,
  updateDictamenTicketStatusCloud,
  type DictamenTicketRecord,
  type DictamenTicketStatus,
} from '../services/dictamenCloud';

export function AdminTicketsPanel() {
  const [tickets, setTickets] = useState<DictamenTicketRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<'todos' | 'elaboracion' | 'problema' | 'otro_ano'>('todos');

  const refreshTickets = async () => {
    setLoading(true);
    try {
      const data = await listDictamenTicketsCloud();
      setTickets(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refreshTickets();
  }, []);

  const cycleStatus = async (t: DictamenTicketRecord) => {
    const order: DictamenTicketStatus[] = ['pendiente', 'en_proceso', 'finalizado'];
    const idx = order.indexOf(t.status || 'pendiente');
    const nextStatus = order[(idx + 1) % order.length];
    setTickets((prev) => prev.map((x) => (x.id === t.id ? { ...x, status: nextStatus } : x)));
    await updateDictamenTicketStatusCloud(t.id, nextStatus);
  };

  const removeTicket = async (id: string) => {
    setTickets((prev) => prev.filter((x) => x.id !== id));
    await deleteDictamenTicketCloud(id);
  };

  const visible = tickets.filter((t) => (filter === 'todos' ? true : t.type === filter));

  return (
    <section className="rounded-3xl border border-purple-200 bg-white p-5 sm:p-6 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2E1065] to-[#6D28D9] text-white shadow">
            <Inbox className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-[#0F172A] flex items-center gap-1.5">
              Bandeja de Tickets · Dictamen Fiscal IA
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                <Cloud className="h-3 w-3" /> Firestore
              </span>
            </h3>
            <p className="text-xs text-slate-500">
              Solicitudes recibidas en tiempo real desde Web y Android.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['todos', 'elaboracion', 'otro_ano', 'problema'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                filter === f ? 'bg-[#2E1065] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {f === 'todos'
                ? `Todos (${tickets.length})`
                : f === 'elaboracion'
                  ? 'Elaboración'
                  : f === 'otro_ano'
                    ? 'Otros años'
                    : 'Problemas'}
            </button>
          ))}
          <button
            type="button"
            disabled={loading}
            onClick={() => void refreshTickets()}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
          No hay tickets registrados en esta vista todavía.
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((t) => {
            const st = t.status || 'pendiente';
            const badgeClass =
              st === 'finalizado'
                ? 'bg-emerald-100 text-emerald-800'
                : st === 'en_proceso'
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-purple-100 text-[#5B21B6]';
            return (
              <div
                key={t.id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4"
              >
                <div className="space-y-1 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-extrabold text-[#0F172A] border border-slate-200">
                      {t.type === 'elaboracion' ? (
                        <Send className="h-3 w-3 text-[#B45309]" />
                      ) : t.type === 'otro_ano' ? (
                        <CalendarClock className="h-3 w-3 text-[#5B21B6]" />
                      ) : (
                        <Bug className="h-3 w-3 text-rose-600" />
                      )}
                      {t.id}
                    </span>
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badgeClass}`}>
                      {st === 'finalizado' ? 'Finalizado' : st === 'en_proceso' ? 'En proceso' : 'Pendiente'}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      AG {t.taxYear} · {new Date(t.createdAt).toLocaleString('es-CO')}
                    </span>
                  </div>
                  <p className="text-sm font-extrabold text-[#0F172A]">
                    {t.userName} <span className="font-normal text-slate-500">({t.identification})</span>
                  </p>
                  <p className="text-xs text-slate-700">{t.summary}</p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void cycleStatus(t)}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#2E1065] px-3 py-1.5 text-xs font-bold text-white hover:brightness-110"
                  >
                    {st === 'finalizado' ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Clock className="h-3.5 w-3.5" />}
                    Cambiar estado
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeTicket(t.id)}
                    className="rounded-xl border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                    title="Eliminar ticket"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default AdminTicketsPanel;