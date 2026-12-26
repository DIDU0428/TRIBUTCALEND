import { useState } from 'react';
import diduIrisImg from '../assets/images/didu_iris_avatar.jpg';

export type DiduAvatarMood = 'idle' | 'listening' | 'thinking' | 'speaking';

interface DiduAvatarProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | number;
  mood?: DiduAvatarMood;
  showAura?: boolean;
  className?: string;
}

/**
 * DIDU IA Avatar — Orbe Iris Ejecutivo (estilo relojería suiza).
 * - En reposo (idle): muestra la imagen fija de alta nitidez (0% consumo de video).
 * - Activo (listening / thinking / speaking): realiza crossfade suave al video
 *   con movimiento natural en todas las direcciones + halo dinámico.
 */
export function DiduAvatar({
  size = 'md',
  mood = 'idle',
  showAura = true,
  className = '',
}: DiduAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);

  const px =
    typeof size === 'number'
      ? size
      : size === 'xs'
        ? 28
        : size === 'sm'
          ? 40
          : size === 'lg'
            ? 64
            : size === 'xl'
              ? 88
              : 48;

  const isIdle = mood === 'idle';
  const isListening = mood === 'listening';
  const isThinking = mood === 'thinking';
  const isSpeaking = mood === 'speaking';
  const useVideo = !isIdle && !videoFailed;

  const motionClass = isListening
    ? 'didu-iris-listening'
    : isThinking
      ? 'didu-iris-thinking'
      : isSpeaking
        ? 'didu-iris-speaking'
        : showAura
          ? 'didu-iris-idle'
          : '';

  return (
    <div data-mood={mood} className={'tc-didu-next-wrap inline-flex items-center justify-center rounded-full ' + className}>
    <div
      className={`relative inline-flex shrink-0 items-center justify-center select-none ${motionClass} ${className}`}
      style={{ width: px, height: px }}
      role="img"
      aria-label="DIDU IA — Asistente tributario"
    >
      {/* Aura ejecutiva suave */}
      {showAura && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-1 rounded-full blur-md transition-opacity duration-500 ${
            isSpeaking
              ? 'bg-[#D4AF37]/35 opacity-100'
              : isListening
                ? 'bg-[#10B981]/30 opacity-100'
                : isThinking
                  ? 'bg-[#8B5CF6]/40 opacity-100'
                  : 'bg-[#8B5CF6]/20 opacity-80'
          }`}
        />
      )}

      {/* Contenedor circular principal */}
      <div
        className={`relative h-full w-full overflow-hidden rounded-full bg-[#2E1065] ring-1 transition-all duration-300 ${
          isSpeaking
            ? 'ring-[#D4AF37]/80 shadow-lg shadow-[#D4AF37]/25'
            : isListening
              ? 'ring-[#10B981]/75 shadow-lg shadow-[#10B981]/20'
              : isThinking
                ? 'ring-[#8B5CF6]/80 shadow-lg shadow-[#6D28D9]/25'
                : 'ring-[#DDD6FE]/40 shadow-md shadow-[#2E1065]/30'
        }`}
      >
        {/* Capa fija: siempre visible en reposo y como respaldo instantáneo */}
        {!imgFailed ? (
          <img
            src={diduIrisImg}
            alt="DIDU IA"
            draggable={false}
            onError={() => setImgFailed(true)}
            className={`h-full w-full object-cover transition-opacity duration-500 ${
              useVideo ? 'opacity-0' : 'opacity-100'
            }`}
          />
        ) : (
          <div
            aria-hidden="true"
            className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_center,#ECFDF5_0%,#8B5CF6_28%,#2E1065_72%)]"
          >
            <div className="h-[46%] w-[46%] rounded-full border border-[#D4AF37]/80 bg-white/10" />
          </div>
        )}

        {/* Capa de video: se activa únicamente cuando DIDU IA está en uso */}
        {useVideo && (
          <video
            src="./didu_iris_active.mp4"
            poster={diduIrisImg}
            autoPlay
            loop
            muted
            playsInline
            preload="auto"
            onError={() => setVideoFailed(true)}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover transition-opacity duration-500 opacity-100"
          />
        )}

        {/* Reflejo cristalino superior */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[32%] bg-gradient-to-b from-white/15 to-transparent"
        />
      </div>

      {/* Indicador discreto cuando está pensando */}
      {isThinking && px >= 40 && (
        <span
          aria-hidden="true"
          className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#4C1D95] text-[8px] font-bold text-white ring-2 ring-white shadow-sm"
        >
          ···
        </span>
      )}
    </div>
    </div>
  );
}