import { useEffect, useState } from 'react';
import type { AvatarId } from '../../shared/types.ts';
import { AVATAR_OPTIONS } from '../lib/assets.ts';
import { isCustomAvatarDataUrl } from '../lib/storage.ts';

interface AvatarProps {
  avatar: AvatarId;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  speaking?: boolean;
  audioLevel?: number;
  vip?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'w-7 h-7 text-[11px]',
  sm: 'w-9 h-9 text-xs',
  md: 'w-12 h-12 text-sm',
  lg: 'w-16 h-16 text-lg',
  xl: 'w-20 h-20 text-xl',
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'C';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function Avatar({
  avatar,
  name,
  size = 'md',
  speaking = false,
  audioLevel = 0,
  vip = false,
  className = '',
}: AvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [avatar]);

  const isCustom = isCustomAvatarDataUrl(avatar);
  const preset = AVATAR_OPTIONS.find((a) => a.id === avatar) ?? AVATAR_OPTIONS[2];
  const imgSrc = isCustom ? avatar : preset.src;
  const showImage = Boolean(imgSrc) && !imgFailed;
  const ringScale = speaking ? 1 + Math.min(0.16, audioLevel * 0.18) : 1;

  return (
    <div className={`relative inline-flex items-center justify-center shrink-0 ${className}`}>
      {speaking && (
        <>
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-full border-2 border-[#FFB020]/85 voice-ripple pointer-events-none"
          />
          <span
            aria-hidden="true"
            className="absolute -inset-[3px] rounded-full border-2 border-[#FFB020] pointer-events-none transition-transform duration-100"
            style={{ transform: `scale(${ringScale})` }}
          />
        </>
      )}
      <div
        className={`${SIZE_CLASSES[size]} rounded-full overflow-hidden flex items-center justify-center font-display font-semibold select-none relative ${
          vip ? 'ring-2 ring-[#FFB020] shadow-[0_0_12px_rgba(255,176,32,0.45)]' : 'ring-2 ring-white/15'
        }`}
        style={{ background: isCustom ? '#1E2440' : preset.bg, color: preset.fg }}
      >
        {showImage ? (
          <img
            src={imgSrc}
            alt={name}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <span>{getInitials(name)}</span>
        )}
      </div>
    </div>
  );
}
