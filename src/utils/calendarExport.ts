export interface CalendarDeadlineEvent {
  title: string;
  description?: string;
  dueDateIso: string; // YYYY-MM-DD
  location?: string;
}

function formatIcsDate(dateIso: string): string {
  return dateIso.replace(/[^0-9]/g, '').slice(0, 8);
}

function nextDayIso(dateIso: string): string {
  const parts = dateIso.split('-').map((n) => Number(n));
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return formatIcsDate(dateIso);
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + 1));
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

export function buildIcsContent(events: CalendarDeadlineEvent[]): string {
  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TRIBUTCALEND//Calendario Tributario Colombia//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:TRIBUTCALEND - Vencimientos DIAN',
  ];

  events.forEach((ev, idx) => {
    const start = formatIcsDate(ev.dueDateIso);
    const end = nextDayIso(ev.dueDateIso);
    const desc = escapeIcsText(
      ev.description || 'Recordatorio automático de vencimiento tributario DIAN.'
    );
    lines.push(
      'BEGIN:VEVENT',
      `UID:tributcalend-${start}-${idx}@tributcalend.app`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART;VALUE=DATE:${start}`,
      `DTEND;VALUE=DATE:${end}`,
      `SUMMARY:${escapeIcsText(ev.title)}`,
      `DESCRIPTION:${desc}`,
      `LOCATION:${escapeIcsText(ev.location || 'Colombia - DIAN')}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcsText(ev.title)}`,
      'TRIGGER:-P7D',
      'END:VALARM',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcsText(ev.title)}`,
      'TRIGGER:-P1D',
      'END:VALARM',
      'END:VEVENT'
    );
  });

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function downloadIcsFile(
  events: CalendarDeadlineEvent[],
  fileName = 'tributcalend-vencimientos.ics'
): void {
  if (typeof window === 'undefined' || events.length === 0) return;
  const ics = buildIcsContent(events);
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}