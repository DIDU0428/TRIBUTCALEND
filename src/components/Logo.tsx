import { CalendarCheck2 } from 'lucide-react';

interface LogoProps {
  compact?: boolean;
  logoUrl?: string;
}

export function Logo({ compact = false, logoUrl }: LogoProps) {
  return (
    <div className="flex items-center gap-2.5 shrink-0 select-none">
      {logoUrl ? (
        <img
          src={logoUrl}
          alt="TRIBUTCALEND"
          className="h-9 w-9 rounded-xl object-contain border border-[#E2E8F0] bg-white p-0.5 shadow-xs"
        />
      ) : (
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#4F1D96] to-[#6D28D9] text-white shadow-sm">
          <CalendarCheck2 className="h-5 w-5" />
        </div>
      )}
      {!compact && (
        <span className="text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap">
          TRIBUT<span className="text-[#4F1D96]">CALEND</span>
        </span>
      )}
    </div>
  );
}
