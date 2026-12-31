import React from 'react';

export type DiduAvatarSize = number | 'xs' | 'sm' | 'md' | 'lg' | 'xl';
export type DiduAvatarMood = 'idle' | 'thinking' | 'speaking' | 'happy' | 'alert' | string;

interface DiduAvatarProps {
  size?: DiduAvatarSize;
  mood?: DiduAvatarMood;
  showAura?: boolean;
  showBadge?: boolean;
  className?: string;
}

const SIZE_MAP: Record<string, number> = {
  xs: 28,
  sm: 36,
  md: 48,
  lg: 68,
  xl: 88,
};

export function DiduAvatar({
  size = 56,
  mood = 'idle',
  showAura = true,
  showBadge = false,
  className = '',
}: DiduAvatarProps) {
  const px = typeof size === 'number' ? size : SIZE_MAP[size] || 56;
  const speed = mood === 'thinking' || mood === 'speaking' ? '1.6s' : '4.5s';

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center ${className}`}
      style={{ width: px, height: px }}
      aria-label="DIDU IA"
    >
      <div
        className="tc-god-orb h-full w-full"
        style={{
          boxShadow: showAura
            ? '0 0 24px rgba(139, 92, 246, 0.55), 0 0 42px rgba(212, 175, 55, 0.25)'
            : undefined,
        }}
      >
        <span className="tc-god-ring" style={{ animationDuration: speed }} />
        <span className="tc-god-ring-2" style={{ animationDuration: speed }} />
        <span className="tc-god-core" />
        <span className="tc-god-spark" />
        <span className="tc-god-spark-2" />
      </div>
      {showBadge && (
        <span className="absolute -bottom-1.5 rounded-full border border-[#FDE68A]/60 bg-[#1E0A3C] px-2 py-0.5 text-[9px] font-extrabold tracking-wider text-[#FEF3C7] shadow-md whitespace-nowrap">
          DIDU IA · 24/7
        </span>
      )}
    </div>
  );
}

export default DiduAvatar;