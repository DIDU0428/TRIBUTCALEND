import { useEffect, useMemo, useState } from 'react';
import { BellRing, CalendarPlus, ShieldAlert, X } from 'lucide-react';
import type { UserProfile } from '../types';
import { evaluateProfileGate } from '../utils/profileGate';
import {
  checkNotificationsStatus,
  requestAndActivateNotifications,
} from '../utils/notificationGuard';
import { downloadIcsFile, type CalendarDeadlineEvent } from '../utils/calendarExport';

interface AppStatusBannersProps {
  userProfile: UserProfile | null | undefined;
  deadlines?: Array<{
    title?: string;
    name?: string;
    dueDate?: string;
    date?: string;
    description?: string;
    hasFiled?: boolean;
  }>;
  onGoToProfile: () => void;
}

export function AppStatusBanners({
  userProfile,
  deadlines = [],
  onGoToProfile,
}: AppStatusBannersProps) {
  const [notifDenied, setNotifDenied] = useState(false);
  const [dismissedNotif, setDismissedNotif] = useState(false);
  const [busyNotif, setBusyNotif] = useState(false);

  useEffect(() => {
    void checkNotificationsStatus().then((status) => {
      setNotifDenied(!status.granted);
    });
  }, []);

  const gate = useMemo(() => evaluateProfileGate(userProfile), [userProfile]);

  const icsEvents: CalendarDeadlineEvent[] = useMemo(() => {
    const list: CalendarDeadlineEvent[] = [];
    for (const d of deadlines) {
      if (d.hasFiled) continue;
      const rawDate = d.dueDate || d.date || '';
      const match = rawDate.match(/\d{4}-\d{2}-\d{2}/);
      if (!match) continue;
      list.push({
        title: `DIAN: ${d.title || d.name || 'Vencimiento Tributario'}`,
        dueDateIso: match[0],
        description: d.description || 'Recordatorio automático TRIBUTCALEND.',
      });
    }
    return list;
  }, [deadlines]);

  const handleEnableNotif = async () => {
    setBusyNotif(true);
    try {
      const res = await requestAndActivateNotifications();
      if (res.granted) {
        setNotifDenied(false);
      }
    } finally {
      setBusyNotif(false);
    }
  };

  return (
    <div className="space-y-2.5 mb-3">
      {notifDenied && !dismissedNotif && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2 shadow-sm">
          <div className="flex items-start gap-2.5 min-w-0">
            <BellRing className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              <strong>Activa tus notificaciones</strong> para recibir alertas automáticas antes de tus vencimientos DIAN.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={busyNotif}
              onClick={() => void handleEnableNotif()}
              className="rounded-full bg-[#4C1D95] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#3B0764] disabled:opacity-60"
            >
              {busyNotif ? 'Activando...' : 'Activar ahora'}
            </button>
            <button
              type="button"
              aria-label="Cerrar aviso"
              onClick={() => setDismissedNotif(true)}
              className="p-1 text-amber-700 hover:text-amber-950"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {!gate.isComplete && (
        <div className="rounded-2xl border border-purple-200 bg-purple-50/90 px-4 py-3 text-xs text-purple-950 flex flex-wrap items-center justify-between gap-2 shadow-sm">
          <div className="flex items-start gap-2.5 min-w-0">
            <ShieldAlert className="h-4 w-4 text-[#6D28D9] shrink-0 mt-0.5" />
            <span>
              <strong>Perfil incompleto ({gate.completionPct}%).</strong> Completa:{' '}
              {gate.missingFields.join(', ')}.
            </span>
          </div>
          <button
            type="button"
            onClick={onGoToProfile}
            className="rounded-full bg-[#4C1D95] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#3B0764] shrink-0"
          >
            Completar perfil
          </button>
        </div>
      )}

      {icsEvents.length > 0 && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => downloadIcsFile(icsEvents)}
            className="inline-flex items-center gap-1.5 rounded-full border border-purple-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-[#4C1D95] hover:bg-purple-50 shadow-sm"
          >
            <CalendarPlus className="h-3.5 w-3.5" />
            <span>Exportar vencimientos a Google Calendar (.ics)</span>
          </button>
        </div>
      )}
    </div>
  );
}