import { useId, useState } from 'react';
import type { MakerProfile } from '../types/studio';

interface MakerAvatarProps {
  maker?: Partial<MakerProfile>;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showOnlineDot?: boolean;
  showOfflineDot?: boolean;
  framed?: boolean;
  showListeningRing?: boolean;
  dotBorderColor?: string;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<MakerAvatarProps['size']>, string> = {
  xs: 'w-5 h-5 text-[9px]',
  sm: 'w-7 h-7 text-[10px]',
  md: 'w-8 h-8 text-xs',
  lg: 'w-9 h-9 text-xs',
  xl: 'w-20 h-20 text-xl',
};

const DOT_CLASSES: Record<NonNullable<MakerAvatarProps['size']>, string> = {
  xs: 'w-2 h-2 border-[1.5px] -bottom-0.5 -right-0.5',
  sm: 'w-2.5 h-2.5 border-2 -bottom-0.5 -right-0.5',
  md: 'w-2.5 h-2.5 border-2 -bottom-0.5 -right-0.5',
  lg: 'w-3 h-3 border-2 -bottom-0.5 -right-0.5',
  xl: 'w-4 h-4 border-[3px] bottom-1 right-1',
};

const LISTEN_WAVE_POSITIONS: Record<NonNullable<MakerAvatarProps['size']>, string> = {
  xs: '-bottom-0.5 -right-0.5',
  sm: '-bottom-0.5 -right-0.5',
  md: '-bottom-0.5 -right-0.5',
  lg: '-bottom-0.5 -right-0.5',
  xl: 'bottom-0.5 right-0.5',
};

const LISTEN_ICON_SIZES: Record<NonNullable<MakerAvatarProps['size']>, number> = {
  xs: 0,
  sm: 14,
  md: 15,
  lg: 16,
  xl: 24,
};

function ListeningWaveGlyph({
  size,
  cutoutColor,
}: {
  size: number;
  cutoutColor: string;
}) {
  const gradId = useId();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      className="block overflow-visible"
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#16a34a" />
          <stop offset="42%" stopColor="#22c55e" />
          <stop offset="100%" stopColor="#86efac" />
        </linearGradient>
      </defs>
      <g
        fill={cutoutColor}
        stroke={cutoutColor}
        strokeWidth="3.2"
        strokeLinejoin="round"
      >
        <rect x="3.4" y="6.5" width="3.2" height="7" rx="1.6" />
        <rect x="8.4" y="3.5" width="3.2" height="13" rx="1.6" />
        <rect x="13.4" y="5.5" width="3.2" height="9" rx="1.6" />
      </g>
      <g fill={`url(#${gradId})`}>
        <rect x="3.4" y="6.5" width="3.2" height="7" rx="1.6" />
        <rect x="8.4" y="3.5" width="3.2" height="13" rx="1.6" />
        <rect x="13.4" y="5.5" width="3.2" height="9" rx="1.6" />
      </g>
    </svg>
  );
}

export function MakerAvatar({
  maker,
  size = 'md',
  showOnlineDot = false,
  showOfflineDot = false,
  framed = false,
  showListeningRing: showListeningRingProp = true,
  dotBorderColor = 'var(--studio-surface)',
  className = '',
}: MakerAvatarProps) {
  const [imgError, setImgError] = useState(false);
  const photoUrl = maker?.avatarImageUrl;
  const stickerUrl = maker?.avatarSticker;
  const initials = maker?.avatarInitials ?? 'MK';
  const bg = maker?.avatarColor ?? '#444';
  const isOnline = Boolean(maker?.online);
  const listeningTrack = maker?.listeningActivity?.isPlaying
    ? maker.listeningActivity.trackName
    : null;
  const isListening = Boolean(listeningTrack);
  const showListeningRing = showListeningRingProp && isListening && size !== 'xs';

  const innerAvatar =
    photoUrl && !imgError ? (
      <span
        className={`${SIZE_CLASSES[size]} rounded-full overflow-hidden border flex items-center justify-center`}
        style={{
          backgroundColor: 'var(--studio-surface-muted)',
          borderColor:
            framed || showListeningRing ? 'transparent' : 'var(--studio-border)',
        }}
      >
        <img
          src={photoUrl}
          alt={maker?.name ?? 'Maker avatar'}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover"
        />
      </span>
    ) : stickerUrl && !imgError ? (
      <span
        className={`${SIZE_CLASSES[size]} rounded-full overflow-hidden border flex items-center justify-center p-1`}
        style={{
          backgroundColor: 'var(--studio-sticker-bg)',
          borderColor:
            framed || showListeningRing ? 'transparent' : 'var(--studio-border)',
        }}
      >
        <img
          src={stickerUrl}
          alt={maker?.name ?? 'Maker avatar'}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-contain"
        />
      </span>
    ) : (
      <span
        className={`${SIZE_CLASSES[size]} rounded-full flex items-center justify-center font-semibold text-white`}
        style={{ backgroundColor: bg }}
      >
        {initials}
      </span>
    );

  const shouldRenderDot =
    (showOnlineDot && (isOnline || isListening)) ||
    (showOfflineDot && !isOnline && !isListening);

  const avatarNode = showListeningRing ? (
    <span
      className={`inline-flex rounded-full ${
        size === 'xl' ? 'p-[2.5px]' : 'p-[1.5px]'
      }`}
      style={{
        background:
          'linear-gradient(135deg, #16a34a 0%, #22c55e 35%, #4ade80 70%, #a7f3d0 100%)',
        boxShadow: '0 0 0 1px rgba(34, 197, 94, 0.22)',
      }}
    >
      <span
        className={`inline-flex rounded-full ${
          size === 'xl' ? 'p-[2px]' : 'p-[1.5px]'
        }`}
        style={{ backgroundColor: dotBorderColor }}
      >
        {innerAvatar}
      </span>
    </span>
  ) : framed ? (
    <span
      className="inline-flex rounded-full"
      style={{
        boxShadow: '0 0 0 1px color-mix(in srgb, var(--studio-ink) 12%, transparent)',
      }}
    >
      {innerAvatar}
    </span>
  ) : (
    innerAvatar
  );

  const statusLabel = isListening
    ? `Listening to ${listeningTrack}`
    : isOnline
    ? 'Online'
    : 'Offline';

  return (
    <span className={`relative inline-flex shrink-0 ${className}`}>
      {avatarNode}

      {shouldRenderDot &&
        (isListening && LISTEN_ICON_SIZES[size] > 0 ? (
          <span
            className={`absolute ${LISTEN_WAVE_POSITIONS[size]} inline-flex items-center justify-center pointer-events-auto`}
            title={statusLabel}
            aria-label={statusLabel}
          >
            <ListeningWaveGlyph
              size={LISTEN_ICON_SIZES[size]}
              cutoutColor={dotBorderColor}
            />
          </span>
        ) : (
          <span
            className={`absolute ${DOT_CLASSES[size]} rounded-full shadow-xs`}
            style={{
              backgroundColor: isListening
                ? '#1DB954'
                : isOnline
                ? 'var(--studio-online)'
                : 'color-mix(in srgb, var(--studio-ink-muted) 58%, var(--studio-border))',
              borderColor: dotBorderColor,
            }}
            title={statusLabel}
            aria-label={statusLabel}
          />
        ))}
    </span>
  );
}
