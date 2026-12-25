import { useId, useState } from 'react';
import type { MakerProfile } from '../types/studio';

interface MakerAvatarProps {
  maker?: Partial<MakerProfile>;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'inbox' | 'story' | 'xl';
  showOnlineDot?: boolean;
  showOfflineDot?: boolean;
  framed?: boolean;
  showListeningRing?: boolean;
  simpleStatusDot?: boolean;
  dotBorderColor?: string;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<MakerAvatarProps['size']>, string> = {
  xs: 'w-5 h-5 aspect-square shrink-0 text-[9px]',
  sm: 'w-7 h-7 aspect-square shrink-0 text-[10px]',
  md: 'w-8 h-8 aspect-square shrink-0 text-xs',
  lg: 'w-9 h-9 aspect-square shrink-0 text-xs',
  inbox: 'w-12 h-12 aspect-square shrink-0 text-sm',
  story: 'w-20 h-20 aspect-square shrink-0 text-xl',
  xl: 'w-20 h-20 aspect-square shrink-0 text-xl',
};

const DOT_CLASSES: Record<NonNullable<MakerAvatarProps['size']>, string> = {
  xs: 'w-2 h-2 border-[1.5px] -bottom-0.5 -right-0.5',
  sm: 'w-2.5 h-2.5 border-2 -bottom-0.5 -right-0.5',
  md: 'w-2.5 h-2.5 border-2 -bottom-0.5 -right-0.5',
  lg: 'w-3 h-3 border-2 -bottom-0.5 -right-0.5',
  inbox: 'w-3.5 h-3.5 border-[2.5px] bottom-0 right-0',
  story: 'w-6 h-6 border-[3px] bottom-0.5 right-0.5',
  xl: 'w-4 h-4 border-[3px] bottom-1 right-1',
};

const LISTEN_WAVE_POSITIONS: Record<NonNullable<MakerAvatarProps['size']>, string> = {
  xs: '-bottom-0.5 -right-0.5',
  sm: '-bottom-0.5 -right-0.5',
  md: '-bottom-0.5 -right-0.5',
  lg: '-bottom-0.5 -right-0.5',
  inbox: 'bottom-0 right-0',
  story: 'bottom-0.5 right-0.5',
  xl: 'bottom-0.5 right-0.5',
};

const LISTEN_ICON_SIZES: Record<NonNullable<MakerAvatarProps['size']>, number> = {
  xs: 0,
  sm: 14,
  md: 15,
  lg: 16,
  inbox: 18,
  story: 24,
  xl: 24,
};

function ListeningSpotifyGlyph({
  size,
  cutoutColor,
}: {
  size: number;
  cutoutColor: string;
}) {
  const gradId = useId();
  const pad = size >= 22 ? 2 : 1.5;
  return (
    <span
      className="inline-flex items-center justify-center rounded-full"
      style={{
        backgroundColor: cutoutColor,
        padding: pad,
      }}
    >
      <svg
        width={size - pad * 2}
        height={size - pad * 2}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className="block"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#16a34a" />
            <stop offset="50%" stopColor="#1DB954" />
            <stop offset="100%" stopColor="#4ade80" />
          </linearGradient>
        </defs>
        <path
          d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141 4.32-1.32 9.719-.66 13.439 1.621.361.181.54.78.302 1.2zm.12-3.36c-3.899-2.34-10.32-2.58-14.037-1.38-.6.181-1.2-.18-1.381-.72-.18-.6.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.72 1.621.539.3.719 1.02.42 1.56-.301.42-1.021.6-1.442.3z"
          fill={`url(#${gradId})`}
        />
      </svg>
    </span>
  );
}

export function MakerAvatar({
  maker,
  size = 'md',
  showOnlineDot = false,
  showOfflineDot = false,
  framed = false,
  showListeningRing: showListeningRingProp = true,
  simpleStatusDot = false,
  dotBorderColor = 'var(--studio-surface)',
  className = '',
}: MakerAvatarProps) {
  const [imgError, setImgError] = useState(false);
  const photoUrl =
    maker?.avatarImageUrl ||
    (!maker?.avatarSticker ? '/assets/aistudio/default_572b07e7.jpg' : undefined);
  const stickerUrl = maker?.avatarSticker;
  const initials = maker?.avatarInitials ?? 'MK';
  const bg = maker?.avatarColor ?? '#444';
  const isOnline = Boolean(maker?.online);
  const statusLower = (maker?.statusText ?? '').toLowerCase();
  const isIdle =
    isOnline &&
    (maker?.presenceState === 'idle' ||
      statusLower === 'idle' ||
      statusLower === 'away');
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
    : isIdle
    ? 'Idle'
    : isOnline
    ? 'Online'
    : 'Offline';

  return (
    <span className={`relative inline-flex items-center justify-center shrink-0 aspect-square leading-none ${className}`}>
      {avatarNode}

      {shouldRenderDot &&
        (!simpleStatusDot && isListening && LISTEN_ICON_SIZES[size] > 0 ? (
          <span
            className={`absolute ${LISTEN_WAVE_POSITIONS[size]} inline-flex items-center justify-center pointer-events-auto`}
            title={statusLabel}
            aria-label={statusLabel}
          >
            <ListeningSpotifyGlyph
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
                : isIdle
                ? '#F59E0B'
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
