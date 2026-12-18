import {
  ArrowUpRight,
  BellRing,
  CalendarClock,
  FileCheck2,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import type { MenuSectionId } from '../types';

interface KpiItem {
  id: string;
  title: string;
  value: string;
  subtitle: string;
  targetSection: MenuSectionId;
  icon: LucideIcon;
  bubbleClass: string;
}

interface KpiRowProps {
  activeObligationsCount: number;
  earlyAlertsCount: number;
  filedDeclarationsCount: number;
  totalDeclarationsCount: number;
  onNavigate: (section: MenuSectionId) => void;
}

export function KpiRow({
  activeObligationsCount,
  earlyAlertsCount,
  filedDeclarationsCount,
  totalDeclarationsCount,
  onNavigate,
}: KpiRowProps) {
  const kpis: KpiItem[] = [
    {
      id: 'kpi-active',
      title: 'Obligación de Renta activa',
      value: `${activeObligationsCount}`,
      subtitle: 'Pendientes en tu calendario DIAN',
      targetSection: 'calendario',
      icon: CalendarClock,
      bubbleClass:
        'bg-gradient-to-br from-[#F5F3FF] to-white text-[#4C1D95] border-[#DDD6FE]',
    },
    {
      id: 'kpi-alerts-180',
      title: 'Radar preventivo (<180d)',
      value: `${earlyAlertsCount}`,
      subtitle: 'Alertas escalonadas desde 6 meses',
      targetSection: 'calendario',
      icon: BellRing,
      bubbleClass:
        earlyAlertsCount > 0
          ? 'bg-gradient-to-br from-[#2E1065] to-[#6D28D9] text-white border-[#4C1D95]'
          : 'bg-gradient-to-br from-[#F5F3FF] to-white text-[#6D28D9] border-[#DDD6FE]',
    },
    {
      id: 'kpi-declarations',
      title: 'Mis Declaraciones',
      value: `${filedDeclarationsCount}/${totalDeclarationsCount}`,
      subtitle: 'Bóveda anual PDF/XML y Checklist PDF',
      targetSection: 'declaraciones',
      icon: FileCheck2,
      bubbleClass:
        'bg-gradient-to-br from-[#F5F3FF] to-white text-[#4C1D95] border-[#DDD6FE]',
    },
    {
      id: 'kpi-tools',
      title: 'Herramientas Inteligentes',
      value: '5 Herramientas',
      subtitle: 'Diagnóstico guiado y planeación de Renta',
      targetSection: 'inteligencia',
      icon: Wrench,
      bubbleClass:
        'bg-gradient-to-br from-[#F5F3FF] to-white text-[#6D28D9] border-[#DDD6FE]',
    },
  ];

  return (
    <section
      aria-label="Indicadores clave"
      className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
    >
      {kpis.map((item) => {
        const Icon = item.icon;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavigate(item.targetSection)}
            className="tc-glass-card group text-left rounded-2xl p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div
                className={`flex h-11 w-11 items-center justify-center rounded-2xl border shadow-[inset_0_2px_0_rgba(255,255,255,0.6),0_8px_16px_-8px_rgba(46,16,101,0.2)] ${item.bubbleClass}`}
              >
                <Icon className="h-5 w-5" />
              </div>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg text-[#64748B] group-hover:bg-[#F5F3FF] group-hover:text-[#4C1D95] transition-colors">
                <ArrowUpRight className="h-4 w-4" />
              </span>
            </div>

            <p className="mt-4 font-tabular text-2xl font-bold text-[#0F172A]">
              {item.value}
            </p>
            <p className="mt-1 text-sm font-semibold text-[#0F172A]">
              {item.title}
            </p>
            <p className="mt-0.5 text-xs text-[#64748B]">{item.subtitle}</p>
          </button>
        );
      })}
    </section>
  );
}
