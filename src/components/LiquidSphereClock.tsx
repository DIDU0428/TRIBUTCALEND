import { useId } from 'react';
import { AlertTriangle, CheckCircle2, Sparkles } from 'lucide-react';

export interface LiquidSphereClockProps {
  /** Días faltantes (puede ser negativo si ya venció). */
  daysRemaining?: number;
  /** Alias compatible para vistas que envían daysRemainingRaw */
  daysRemainingRaw?: number;
  /** Si la declaración ya fue presentada */
  isFiled?: boolean;
  /** Si el usuario pausó alertas manualmente */
  isSilenced?: boolean;
  /** Tamaño nominal o en píxeles */
  size?: 'sm' | 'md' | 'lg' | number;
  /** Etiqueta de fecha límite oficial */
  dueDateLabel?: string;
  /** Alias compatible para fecha límite */
  dueDateText?: string;
  /** Etiqueta personalizada opcional bajo el número */
  label?: string;
  /** Muestra píldora informativa de estado bajo la esfera */
  showStatusPill?: boolean;
}

export interface ChromaticState {
  stage: 'filed' | 'purple' | 'amber' | 'crimson' | 'blood_overdue';
  label: string;
  sublabel: string;
  liquidTop: string;
  liquidMid: string;
  liquidBottom: string;
  waveAccent: string;
  ringPrimary: string;
  ringGold: string;
  glowRgba: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  numberColor: string;
  isUrgentPulse: boolean;
  isOverdue: boolean;
}

/**
 * Escala Cromática Oficial TRIBUTCALEND (Esfera Líquida Avanzada):
 * - Presentada: Esmeralda Luminosa + Filigrana Dorada
 * - > 90 días: Morado Imperial (#4C1D95 / #6D28D9 / #8B5CF6)
 * - 31 a 90 días: Ámbar Dorado (#B45309 / #D97706 / #F59E0B)
 * - 1 a 30 días: Carmesí Crítico (#B91C1C / #DC2626 / #EF4444)
 * - <= 0 días (Hoy o Vencida): Rojo Sangre Profundo (#7F0000 a #DC2626) con oleaje turbulento y pulso radial
 */
export function getChromaticProgression(
  daysRemaining: number,
  isFiled = false
): ChromaticState {
  if (isFiled) {
    return {
      stage: 'filed',
      label: 'Declaración Presentada',
      sublabel: 'Cumplimiento DIAN al día',
      liquidTop: '#34D399',
      liquidMid: '#10B981',
      liquidBottom: '#065F46',
      waveAccent: '#A7F3D0',
      ringPrimary: '#059669',
      ringGold: '#D4AF37',
      glowRgba: 'rgba(16, 185, 129, 0.34)',
      badgeBg: '#ECFDF5',
      badgeText: '#065F46',
      badgeBorder: '#6EE7B7',
      numberColor: '#047857',
      isUrgentPulse: false,
      isOverdue: false,
    };
  }

  if (daysRemaining <= 0) {
    return {
      stage: 'blood_overdue',
      label: daysRemaining === 0 ? 'VENCE HOY · URGENCIA MÁXIMA' : 'PLAZO VENCIDO · ACCIÓN INMEDIATA',
      sublabel:
        daysRemaining === 0
          ? 'Último día hábil DIAN'
          : `${Math.abs(daysRemaining)} día(s) de extemporaneidad`,
      liquidTop: '#EF4444',
      liquidMid: '#DC2626',
      liquidBottom: '#7F0000',
      waveAccent: '#FCA5A5',
      ringPrimary: '#991B1B',
      ringGold: '#DC2626',
      glowRgba: 'rgba(185, 28, 28, 0.65)',
      badgeBg: '#FEF2F2',
      badgeText: '#991B1B',
      badgeBorder: '#DC2626',
      numberColor: '#991B1B',
      isUrgentPulse: true,
      isOverdue: true,
    };
  }

  if (daysRemaining <= 30) {
    return {
      stage: 'crimson',
      label: 'Recta Final Crítica',
      sublabel: 'Prepara y presenta ya',
      liquidTop: '#F87171',
      liquidMid: '#DC2626',
      liquidBottom: '#991B1B',
      waveAccent: '#FECACA',
      ringPrimary: '#DC2626',
      ringGold: '#D4AF37',
      glowRgba: 'rgba(220, 38, 38, 0.42)',
      badgeBg: '#FEF2F2',
      badgeText: '#B91C1C',
      badgeBorder: '#FCA5A5',
      numberColor: '#B91C1C',
      isUrgentPulse: daysRemaining <= 15,
      isOverdue: false,
    };
  }

  if (daysRemaining <= 90) {
    return {
      stage: 'amber',
      label: 'Preparación Activa',
      sublabel: 'Reúne soportes y deducciones',
      liquidTop: '#FBBF24',
      liquidMid: '#D97706',
      liquidBottom: '#92400E',
      waveAccent: '#FDE68A',
      ringPrimary: '#B45309',
      ringGold: '#D4AF37',
      glowRgba: 'rgba(217, 119, 6, 0.36)',
      badgeBg: '#FFFBEB',
      badgeText: '#92400E',
      badgeBorder: '#FCD34D',
      numberColor: '#B45309',
      isUrgentPulse: false,
      isOverdue: false,
    };
  }

  return {
    stage: 'purple',
    label: 'Planeación Óptima',
    sublabel: 'Control tributario con tiempo',
    liquidTop: '#A78BFA',
    liquidMid: '#6D28D9',
    liquidBottom: '#2E1065',
    waveAccent: '#DDD6FE',
    ringPrimary: '#6D28D9',
    ringGold: '#D4AF37',
    glowRgba: 'rgba(109, 40, 217, 0.36)',
    badgeBg: '#F5F3FF',
    badgeText: '#4C1D95',
    badgeBorder: '#DDD6FE',
    numberColor: '#2E1065',
    isUrgentPulse: false,
    isOverdue: false,
  };
}

export function LiquidSphereClock({
  daysRemaining,
  daysRemainingRaw,
  isFiled = false,
  isSilenced = false,
  size = 'md',
  dueDateLabel,
  dueDateText,
  label,
  showStatusPill = true,
}: LiquidSphereClockProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const resolvedDays =
    typeof daysRemainingRaw === 'number'
      ? daysRemainingRaw
      : typeof daysRemaining === 'number'
        ? daysRemaining
        : 0;
  const effectiveDueDate = dueDateLabel || dueDateText;
  const chromatic = getChromaticProgression(resolvedDays, isFiled);

  const pxSize =
    typeof size === 'number'
      ? Math.max(76, Math.min(320, size))
      : size === 'sm'
        ? 112
        : size === 'lg'
          ? 248
          : 196;

  const isCompact = pxSize <= 125;

  // Nivel de llenado líquido: 180 días = 84%, 0 días = 18%, vencida = 72% turbulento rojo sangre, presentada = 92% esmeralda
  const fillPct = isFiled
    ? 90
    : chromatic.isOverdue
      ? 72
      : Math.max(18, Math.min(86, Math.round((resolvedDays / 180) * 70 + 16)));
  const waveTopY = 200 - (fillPct / 100) * 164;

  const numberText = isFiled
    ? 'OK'
    : resolvedDays < 0
      ? `+${Math.abs(resolvedDays)}`
      : `${resolvedDays}`;

  const centerSubLabel =
    label ||
    (isFiled
      ? 'PRESENTADA'
      : resolvedDays < 0
        ? 'DÍAS VENCIDA'
        : resolvedDays === 0
          ? 'VENCE HOY'
          : resolvedDays === 1
            ? 'DÍA RESTANTE'
            : 'DÍAS RESTANTES');

  return (
    <div className="inline-flex flex-col items-center gap-2.5 select-none">
      <div
        className={`relative flex items-center justify-center rounded-full ${
          chromatic.isOverdue
            ? 'animate-tc-blood-emergency'
            : chromatic.isUrgentPulse
              ? 'animate-tc-blood-pulse'
              : ''
        }`}
        style={{
          width: pxSize,
          height: pxSize,
          boxShadow: chromatic.isOverdue
            ? `0 0 42px ${chromatic.glowRgba}, 0 22px 46px -18px rgba(127, 0, 0, 0.72)`
            : `0 20px 44px -18px ${chromatic.glowRgba}`,
        }}
        role="img"
        aria-label={
          isFiled
            ? 'Esfera Líquida TRIBUTCALEND: Declaración presentada a tiempo'
            : resolvedDays < 0
              ? `Esfera Líquida TRIBUTCALEND: Vencida hace ${Math.abs(resolvedDays)} días`
              : `Esfera Líquida TRIBUTCALEND: Faltan ${resolvedDays} días`
        }
      >
        {/* Anillo Orbital Externo en Oro Fino */}
        <svg
          viewBox="0 0 220 220"
          className="absolute inset-0 h-full w-full pointer-events-none animate-tc-orbit-slow"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={`goldOrbit-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={chromatic.isOverdue ? '#FCA5A5' : '#FCF6BA'} />
              <stop offset="45%" stopColor={chromatic.isOverdue ? '#DC2626' : '#D4AF37'} />
              <stop offset="100%" stopColor={chromatic.isOverdue ? '#7F0000' : '#9A701E'} />
            </linearGradient>
          </defs>
          <circle
            cx="110"
            cy="110"
            r="105"
            fill="none"
            stroke={`url(#goldOrbit-${uid})`}
            strokeWidth={chromatic.isOverdue ? '3.5' : '2.4'}
            strokeDasharray={chromatic.isOverdue ? '22 8 6 8' : '46 10 10 10'}
            strokeLinecap="round"
            opacity="0.95"
          />
          {/* Satélite dorado */}
          <circle
            cx="110"
            cy="5"
            r={chromatic.isOverdue ? '4.5' : '3.8'}
            fill={chromatic.isOverdue ? '#EF4444' : '#FCF6BA'}
            stroke={chromatic.isOverdue ? '#7F0000' : '#B38728'}
            strokeWidth="1.2"
          />
          <circle
            cx="110"
            cy="215"
            r="2.6"
            fill={chromatic.isOverdue ? '#DC2626' : '#D4AF37'}
          />
        </svg>

        {/* Segundo Anillo Orbital Interno en Morado Imperial (o Rojo Sangre al vencer) */}
        <svg
          viewBox="0 0 220 220"
          className="absolute inset-0 h-full w-full pointer-events-none animate-tc-orbit-reverse"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={`royalOrbit-${uid}`} x1="100%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={chromatic.ringPrimary} />
              <stop offset="50%" stopColor={chromatic.waveAccent} />
              <stop offset="100%" stopColor={chromatic.ringPrimary} />
            </linearGradient>
          </defs>
          <circle
            cx="110"
            cy="110"
            r="97"
            fill="none"
            stroke={`url(#royalOrbit-${uid})`}
            strokeWidth={chromatic.isOverdue ? '3' : '2.2'}
            strokeDasharray="34 14 8 14"
            strokeLinecap="round"
            opacity="0.88"
          />
          <circle
            cx="207"
            cy="110"
            r="3.2"
            fill={chromatic.ringPrimary}
          />
        </svg>

        {/* Partículas flotantes alrededor de la esfera */}
        {!isCompact && (
          <div className="pointer-events-none absolute inset-0" aria-hidden="true">
            <span
              className="animate-tc-particle absolute left-2 top-6 h-2 w-2 rounded-full"
              style={{
                backgroundColor: chromatic.isOverdue ? '#EF4444' : '#D4AF37',
                animationDelay: '0s',
              }}
            />
            <span
              className="animate-tc-particle absolute right-3 top-10 h-1.5 w-1.5 rounded-full"
              style={{
                backgroundColor: chromatic.isOverdue ? '#DC2626' : '#8B5CF6',
                animationDelay: '1.1s',
              }}
            />
            <span
              className="animate-tc-particle absolute bottom-8 left-4 h-1.5 w-1.5 rounded-full"
              style={{
                backgroundColor: chromatic.isOverdue ? '#991B1B' : '#6D28D9',
                animationDelay: '2.1s',
              }}
            />
            <span
              className="animate-tc-particle absolute bottom-6 right-5 h-2 w-2 rounded-full"
              style={{
                backgroundColor: chromatic.isOverdue ? '#FCA5A5' : '#F59E0B',
                animationDelay: '0.6s',
              }}
            />
          </div>
        )}

        {/* Esfera Cristalina Principal con Ondas Líquidas Multicapa */}
        <div
          className="relative overflow-hidden rounded-full border-2 bg-white"
          style={{
            width: Math.round(pxSize * 0.83),
            height: Math.round(pxSize * 0.83),
            borderColor: chromatic.isOverdue ? '#DC2626' : 'rgba(212, 175, 55, 0.72)',
            boxShadow: chromatic.isOverdue
              ? 'inset 0 0 28px rgba(127, 0, 0, 0.45), 0 0 18px rgba(220, 38, 38, 0.45)'
              : 'inset 0 10px 24px rgba(255, 255, 255, 0.9), inset 0 -10px 20px rgba(76, 29, 149, 0.14)',
          }}
        >
          <svg
            viewBox="0 0 200 200"
            className="absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            <defs>
              <clipPath id={`sphereClip-${uid}`}>
                <circle cx="100" cy="100" r="98" />
              </clipPath>
              <linearGradient id={`bgGlass-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop
                  offset="0%"
                  stopColor={chromatic.isOverdue ? '#FEF2F2' : '#FFFFFF'}
                />
                <stop
                  offset="100%"
                  stopColor={chromatic.isOverdue ? '#FEE2E2' : '#F5F3FF'}
                />
              </linearGradient>
              <linearGradient id={`liqBack-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={chromatic.waveAccent} stopOpacity="0.88" />
                <stop offset="100%" stopColor={chromatic.liquidMid} stopOpacity="0.82" />
              </linearGradient>
              <linearGradient id={`liqFront-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={chromatic.liquidTop} stopOpacity="0.94" />
                <stop offset="55%" stopColor={chromatic.liquidMid} stopOpacity="0.96" />
                <stop offset="100%" stopColor={chromatic.liquidBottom} stopOpacity="1" />
              </linearGradient>
              <radialGradient id={`specular-${uid}`} cx="30%" cy="24%" r="60%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.82" />
                <stop offset="45%" stopColor="#FFFFFF" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              </radialGradient>
            </defs>

            <g clipPath={`url(#sphereClip-${uid})`}>
              {/* Fondo cristalino interior */}
              <rect x="0" y="0" width="200" height="200" fill={`url(#bgGlass-${uid})`} />

              {/* Capa de onda líquida trasera */}
              <g className={chromatic.isOverdue ? 'animate-tc-turbulent' : 'animate-tc-liquid-wave'}>
                <path
                  d={`M -40 ${waveTopY + 5} Q 20 ${waveTopY - (chromatic.isOverdue ? 14 : 9)}, 80 ${waveTopY + 5} T 200 ${waveTopY + 5} T 320 ${waveTopY + 5} T 440 ${waveTopY + 5} L 440 220 L -40 220 Z`}
                  fill={`url(#liqBack-${uid})`}
                />
              </g>

              {/* Capa de onda líquida delantera */}
              <g
                className={chromatic.isOverdue ? 'animate-tc-turbulent' : 'animate-tc-liquid-wave-slow'}
                style={{ animationDelay: '-1.2s' }}
              >
                <path
                  d={`M -60 ${waveTopY + 12} Q 0 ${waveTopY + (chromatic.isOverdue ? 26 : 20)}, 60 ${waveTopY + 12} T 180 ${waveTopY + 12} T 300 ${waveTopY + 12} T 420 ${waveTopY + 12} L 420 220 L -60 220 Z`}
                  fill={`url(#liqFront-${uid})`}
                />
              </g>

              {/* Burbujas cristalinas internas */}
              <circle cx="52" cy={Math.min(176, waveTopY + 42)} r="4" fill="#FFFFFF" opacity="0.34" />
              <circle cx="144" cy={Math.min(180, waveTopY + 54)} r="3" fill="#FFFFFF" opacity="0.28" />
              <circle cx="96" cy={Math.min(170, waveTopY + 62)} r="2.2" fill="#FFFFFF" opacity="0.32" />

              {/* Reflejo cristalino superior */}
              <ellipse cx="72" cy="48" rx="52" ry="30" fill={`url(#specular-${uid})`} />
              <path
                d="M 38 78 Q 52 44 92 34"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="4"
                strokeLinecap="round"
                opacity="0.65"
              />
            </g>
          </svg>

          {/* Número central con tipografía monumental y contraste impecable */}
          <div className="relative z-10 flex h-full w-full flex-col items-center justify-center px-2 text-center">
            <div
              className={`flex flex-col items-center justify-center rounded-2xl px-2.5 py-1.5 backdrop-blur-[3px] ${
                chromatic.isOverdue
                  ? 'bg-white/92 border border-[#DC2626]/65 shadow-[0_6px_18px_-6px_rgba(127,0,0,0.45)]'
                  : 'bg-white/80 border border-white/80 shadow-[0_4px_14px_-6px_rgba(46,16,101,0.22)]'
              }`}
            >
              {isFiled ? (
                <CheckCircle2
                  className={isCompact ? 'h-6 w-6 text-[#059669]' : 'h-9 w-9 text-[#059669]'}
                />
              ) : (
                <span
                  className={`font-tabular font-black leading-none tracking-tight ${
                    isCompact
                      ? 'text-2xl'
                      : pxSize >= 230
                        ? 'text-5xl'
                        : 'text-4xl'
                  }`}
                  style={{ color: chromatic.numberColor }}
                >
                  {numberText}
                </span>
              )}
              <span
                className={`mt-1 font-extrabold uppercase tracking-wider leading-tight ${
                  isCompact ? 'text-[8px]' : 'text-[10px]'
                }`}
                style={{
                  color: chromatic.isOverdue ? '#991B1B' : chromatic.badgeText,
                }}
              >
                {centerSubLabel}
              </span>
            </div>

            {effectiveDueDate && !isCompact && (
              <span
                className="mt-1.5 rounded-full px-2.5 py-0.5 font-tabular text-[10px] font-extrabold shadow-xs"
                style={{
                  backgroundColor: chromatic.isOverdue
                    ? '#7F0000'
                    : 'rgba(255, 255, 255, 0.92)',
                  color: chromatic.isOverdue ? '#FFFFFF' : '#2E1065',
                  border: chromatic.isOverdue
                    ? '1px solid #FCA5A5'
                    : '1px solid rgba(212, 175, 55, 0.45)',
                }}
              >
                {effectiveDueDate}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Píldora de estado cromático */}
      {showStatusPill && !isCompact && (
        <div
          className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1 text-[11px] font-extrabold tracking-wide shadow-xs"
          style={{
            backgroundColor: chromatic.badgeBg,
            color: chromatic.badgeText,
            borderColor: chromatic.badgeBorder,
          }}
        >
          {chromatic.isOverdue ? (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#DC2626]" />
          ) : isFiled ? (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#059669]" />
          ) : (
            <Sparkles
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: chromatic.ringPrimary }}
            />
          )}
          <span>
            {isSilenced && !isFiled ? 'Alertas pausadas · ' : ''}
            {chromatic.label}
          </span>
        </div>
      )}
    </div>
  );
}
