import { useEffect, useId, useRef, useState } from 'react';
import diduOctopusImg from '../assets/images/didu_octopus_avatar_1797479518563.jpg';

export type DiduAvatarMood = 'idle' | 'listening' | 'thinking' | 'speaking';

interface DiduAvatarProps {
  /** Tamaño nominal o en píxeles */
  size?: 'xs' | 'sm' | 'md' | 'lg' | number;
  /** Estado interactivo para animaciones orgánicas */
  mood?: DiduAvatarMood;
  /** Muestra ondas de energía cuando está activo/hablando/pensando */
  showAura?: boolean;
  className?: string;
}

/**
 * DIDU IA Avatar — Carita en primer plano de un pulpo tierno, estilizado y realista
 * en morado real y blanco perla, con ojos grandes y expresivos que siguen suavemente
 * el cursor, parpadean periódicamente y flotan con acabado de alta calidad.
 */
export function DiduAvatar({
  size = 'md',
  mood = 'idle',
  showAura = true,
  className = '',
}: DiduAvatarProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const [isBlinking, setIsBlinking] = useState(false);
  const [gaze, setGaze] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const px =
    typeof size === 'number'
      ? size
      : size === 'xs'
        ? 28
        : size === 'sm'
          ? 40
          : size === 'lg'
            ? 104
            : 56;

  const isListening = mood === 'listening';
  const isThinking = mood === 'thinking';
  const isSpeaking = mood === 'speaking';

  // Parpadeo natural orgánico cada ~3.8s – 5.2s
  useEffect(() => {
    let blinkTimeout: ReturnType<typeof setTimeout> | null = null;
    let nextBlinkTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleBlink = () => {
      const delay = 3400 + Math.random() * 2400;
      nextBlinkTimer = setTimeout(() => {
        setIsBlinking(true);
        blinkTimeout = setTimeout(() => {
          setIsBlinking(false);
          scheduleBlink();
        }, 165);
      }, delay);
    };

    scheduleBlink();
    return () => {
      if (blinkTimeout) clearTimeout(blinkTimeout);
      if (nextBlinkTimer) clearTimeout(nextBlinkTimer);
    };
  }, []);

  // Seguimiento suave hacia el cursor (solo para avatares visibles >= 40px)
  useEffect(() => {
    if (px < 36 || typeof window === 'undefined') return;
    let rafId = 0;

    const handlePointerMove = (e: PointerEvent) => {
      if (!containerRef.current) return;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const rect = containerRef.current?.getBoundingClientRect();
        if (!rect) return;
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = Math.max(-1, Math.min(1, (e.clientX - cx) / 360));
        const dy = Math.max(-1, Math.min(1, (e.clientY - cy) / 360));
        setGaze({ x: dx, y: dy });
      });
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [px]);

  const motionClass = isListening
    ? 'animate-tc-didu-listen'
    : 'animate-tc-didu-float';

  const shiftX = (gaze.x * 3.2).toFixed(2);
  const shiftY = (gaze.y * 2.4).toFixed(2);
  const tiltDeg = (gaze.x * 4.5).toFixed(2);

  return (
    <div
      ref={containerRef}
      className={`relative inline-flex shrink-0 items-center justify-center select-none ${className}`}
      style={{ width: px, height: px }}
      role="img"
      aria-label="DIDU IA · Asistente Tributario Inteligente"
    >
      {/* Ondas de energía orgánica al pensar o hablar */}
      {showAura && (isThinking || isSpeaking) && (
        <>
          <span
            aria-hidden="true"
            className="animate-tc-didu-wave pointer-events-none absolute inset-0 rounded-full border-2 border-[#A78BFA]/75"
          />
          <span
            aria-hidden="true"
            className="animate-tc-didu-wave pointer-events-none absolute inset-0 rounded-full border-2 border-[#C4B5FD]/60"
            style={{ animationDelay: '0.65s' }}
          />
        </>
      )}

      {/* Halo cristalino exterior morado real + blanco perla */}
      <div
        className={`relative flex h-full w-full items-center justify-center overflow-hidden rounded-full p-[2.5px] shadow-[0_14px_30px_-10px_rgba(76,29,149,0.58)] ${motionClass}`}
        style={{
          background:
            isThinking || isSpeaking
              ? 'linear-gradient(135deg, #F8FAFC 0%, #C4B5FD 35%, #7C3AED 70%, #2E1065 100%)'
              : 'linear-gradient(135deg, #FFFFFF 0%, #DDD6FE 42%, #6D28D9 100%)',
        }}
      >
        <div className="relative h-full w-full overflow-hidden rounded-full bg-gradient-to-b from-[#F5F3FF] to-[#DDD6FE]">
          {!imgFailed ? (
            <div
              className="relative h-full w-full transition-transform duration-150 ease-out"
              style={{
                transform: `translate3d(${shiftX}px, ${shiftY}px, 0) rotate(${tiltDeg}deg) scale(${
                  isSpeaking ? 1.13 : isThinking ? 1.1 : 1.08
                })`,
              }}
            >
              <img
                src={diduOctopusImg}
                alt="DIDU IA — Pulpo asistente tributario"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-full w-full object-cover object-[50%_46%] select-none pointer-events-none"
                draggable={false}
              />

              {/* Parpadeo expresivo suave sobre la línea de los ojos */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-[16%] top-[47%] h-[22%] flex items-center justify-between transition-opacity duration-100"
                style={{ opacity: isBlinking ? 0.92 : 0 }}
              >
                <span className="h-full w-[38%] rounded-full bg-gradient-to-b from-[#6D28D9] via-[#7C3AED] to-[#5B21B6] shadow-inner" />
                <span className="h-full w-[38%] rounded-full bg-gradient-to-b from-[#6D28D9] via-[#7C3AED] to-[#5B21B6] shadow-inner" />
              </div>

              {/* Destello dinámico sutil en la mirada cuando habla o escucha */}
              {(isSpeaking || isListening) && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-inset ring-white/50"
                />
              )}
            </div>
          ) : (
            /* Respaldo SVG estilizado de pulpo tierno morado real y blanco perla */
            <svg
              viewBox="0 0 120 120"
              className="h-full w-full rounded-full"
              aria-hidden="true"
            >
              <defs>
                <radialGradient id={`octoBg-${uid}`} cx="35%" cy="25%" r="80%">
                  <stop offset="0%" stopColor="#FFFFFF" />
                  <stop offset="60%" stopColor="#EDE9FE" />
                  <stop offset="100%" stopColor="#C4B5FD" />
                </radialGradient>
                <radialGradient id={`octoSkin-${uid}`} cx="40%" cy="28%" r="72%">
                  <stop offset="0%" stopColor="#A78BFA" />
                  <stop offset="55%" stopColor="#6D28D9" />
                  <stop offset="100%" stopColor="#4C1D95" />
                </radialGradient>
              </defs>
              <circle cx="60" cy="60" r="58" fill={`url(#octoBg-${uid})`} />
              <ellipse cx="60" cy="58" rx="38" ry="35" fill={`url(#octoSkin-${uid})`} />
              <ellipse cx="46" cy="36" rx="14" ry="7" fill="#FFFFFF" opacity="0.35" />
              {/* Ojos grandes expresivos */}
              <g style={{ transformOrigin: '60px 62px', transform: isBlinking ? 'scaleY(0.1)' : 'scaleY(1)' }}>
                <circle cx="44" cy="62" r="11" fill="#FFFFFF" />
                <circle cx="45" cy="62" r="7.5" fill="#2E1065" />
                <circle cx="42" cy="59" r="2.8" fill="#FFFFFF" />
                <circle cx="76" cy="62" r="11" fill="#FFFFFF" />
                <circle cx="75" cy="62" r="7.5" fill="#2E1065" />
                <circle cx="72" cy="59" r="2.8" fill="#FFFFFF" />
              </g>
              {/* Mejillas blanco perla */}
              <ellipse cx="33" cy="74" rx="7" ry="4" fill="#F8FAFC" opacity="0.45" />
              <ellipse cx="87" cy="74" rx="7" ry="4" fill="#F8FAFC" opacity="0.45" />
              {/* Sonrisa tierna */}
              <path
                d="M 52 75 Q 60 82 68 75"
                fill="none"
                stroke="#2E1065"
                strokeWidth="3"
                strokeLinecap="round"
              />
            </svg>
          )}

          {/* Reflejo cristalino superior */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[35%] bg-gradient-to-b from-white/25 to-transparent"
          />
        </div>
      </div>

      {/* Indicador visual discreto cuando está pensando o hablando */}
      {isThinking && px >= 40 && (
        <span
          aria-hidden="true"
          className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#4C1D95] text-[8px] font-bold text-white ring-2 ring-white shadow-sm"
        >
          ···
        </span>
      )}
    </div>
  );
}
