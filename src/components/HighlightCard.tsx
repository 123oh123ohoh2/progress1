import { Flame, Heart, Play, Star, Tv } from 'lucide-react';
import type { CardRadiusPreset, MakerProfile } from '../types/studio';
import type { FeedHighlightItem } from '../utils/feedHighlights';
import { MakerAvatar } from './MakerAvatar';
import { renderBadgeVisual } from './UserBadges';

interface HighlightCardProps {
  item: FeedHighlightItem;
  maker?: MakerProfile;
  radiusPreset: CardRadiusPreset;
  liked: boolean;
  onToggleLike: (id: string) => void;
  onOpenMaker: (makerId: string) => void;
  onJoinStream: () => void;
}

const GRADIENT_BY_KIND: Record<FeedHighlightItem['kind'], string> = {
  stream:
    'linear-gradient(142deg, #2FE0FF 0%, #58B4FF 48%, #9886FF 100%)',
  streak:
    'linear-gradient(142deg, #FFA24A 0%, #FF7A45 55%, #FF584D 100%)',
  badge:
    'linear-gradient(142deg, #C8FA5A 0%, #6CE8A8 54%, #4ADBF6 100%)',
};

function getHighlightRadius(preset: CardRadiusPreset): string {
  switch (preset) {
    case 'sharp':
      return 'rounded-lg';
    case 'round':
      return 'rounded-[28px]';
    case 'soft':
    default:
      return 'rounded-[24px]';
  }
}

export function HighlightCard({
  item,
  maker,
  radiusPreset,
  liked,
  onToggleLike,
  onOpenMaker,
  onJoinStream,
}: HighlightCardProps) {
  const radiusClass = getHighlightRadius(radiusPreset);
  const displayName = maker?.name?.trim().split(/\s+/)[0] || maker?.handle || 'Maker';
  const likeCount = item.baseLikes + (liked ? 1 : 0);

  const handlePrimaryAction = () => {
    if (item.kind === 'stream') {
      onJoinStream();
    } else if (maker) {
      onOpenMaker(maker.id);
    }
  };

  return (
    <article
      className={`group relative overflow-hidden p-4 flex flex-col justify-between studio-smooth hover:-translate-y-0.5 shadow-sm ${radiusClass}`}
      style={{
        backgroundImage: GRADIENT_BY_KIND[item.kind],
        color: '#11131A',
      }}
      data-testid={`highlight-card-${item.kind}`}
    >
      {/* Main Clickable Content Area */}
      <button
        type="button"
        onClick={handlePrimaryAction}
        className="w-full text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#11131A] cursor-pointer rounded-xl"
        aria-label={
          item.kind === 'stream'
            ? `Join live stream: ${item.title}`
            : item.kind === 'streak'
            ? `View ${displayName}'s ${item.title}-day streak profile`
            : `View ${displayName}'s ${item.title} badge`
        }
      >
        {item.kind === 'stream' && (
          <div className="space-y-3.5">
            {/* Dark graphic broadcast stage with TV icon */}
            <div className="relative rounded-2xl bg-[#11131A]/12 p-3 flex items-center justify-center aspect-[16/10] overflow-hidden">
              <div className="w-full h-full rounded-xl bg-[#14161D] text-[#C8FA5A] flex flex-col items-center justify-center gap-2 relative overflow-hidden">
                <div
                  className="pointer-events-none absolute -top-6 -right-6 w-20 h-20 rounded-full opacity-25"
                  style={{
                    background:
                      'radial-gradient(circle, #2FE0FF 0%, transparent 70%)',
                  }}
                  aria-hidden="true"
                />
                <div
                  className="pointer-events-none absolute -bottom-7 -left-5 w-24 h-24 rounded-full opacity-20"
                  style={{
                    background:
                      'radial-gradient(circle, #C8FA5A 0%, transparent 70%)',
                  }}
                  aria-hidden="true"
                />
                <Tv size={36} strokeWidth={2.2} className="relative z-10" />
                <span className="relative z-10 inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-tight text-white/90 font-mono-tabular">
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-[#C8FA5A]"
                    aria-hidden="true"
                  />
                  LIVE · {item.viewerCount ?? 14} watching
                </span>
              </div>
            </div>

            <div>
              <h3 className="font-display text-[19px] font-bold leading-tight tracking-tight text-[#11131A]">
                {item.title}
              </h3>
              <p className="mt-1 text-[13px] font-medium text-[#11131A]/75 leading-snug">
                {item.metaLine}
              </p>
            </div>
          </div>
        )}

        {item.kind === 'streak' && (
          <div className="pt-2 pb-1 space-y-2.5">
            <div className="flex items-center gap-2.5 text-[#141214]">
              <Flame
                size={34}
                strokeWidth={2.4}
                className="fill-[#141214] text-[#141214] shrink-0"
                aria-hidden="true"
              />
              <span className="font-display text-[48px] font-extrabold leading-none tracking-tight tabular-nums">
                {item.title}
              </span>
            </div>
            <p className="text-[13px] font-semibold text-[#141214]/85 leading-snug">
              {item.subtitle}
            </p>
          </div>
        )}

        {item.kind === 'badge' && (
          <div className="py-2 flex flex-col items-center text-center gap-2.5">
            <div className="w-20 h-20 rounded-2xl bg-[#17191E] flex items-center justify-center shadow-sm">
              {item.badgeId ? (
                <div className="flex items-center justify-center">
                  {renderBadgeVisual(item.badgeId, 44) || (
                    <Star
                      size={34}
                      className="fill-[#C8FA5A] text-[#C8FA5A]"
                      aria-hidden="true"
                    />
                  )}
                </div>
              ) : (
                <Star
                  size={34}
                  className="fill-[#C8FA5A] text-[#C8FA5A]"
                  aria-hidden="true"
                />
              )}
            </div>

            <div className="space-y-0.5">
              <h3 className="font-display text-[22px] font-extrabold leading-tight tracking-tight text-[#11131A]">
                {item.title}
              </h3>
              <p className="text-xs font-semibold text-[#11131A]/75">
                {item.subtitle}
              </p>
            </div>

            <p className="pt-1 text-[13px] font-medium text-[#11131A]/85 w-full text-left">
              {item.metaLine}
            </p>
          </div>
        )}
      </button>

      {/* Bottom Bar: Maker on Left + Outlined Action/Heart on Right */}
      <div className="mt-3.5 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => maker && onOpenMaker(maker.id)}
          className="inline-flex items-center gap-2 min-w-0 hover:opacity-80 studio-smooth cursor-pointer"
          aria-label={`View profile for ${maker?.name ?? displayName}`}
        >
          <MakerAvatar maker={maker} size="xs" />
          <span className="truncate text-[13px] font-bold text-[#11131A]">
            {displayName}
          </span>
        </button>

        {item.kind === 'stream' ? (
          <button
            type="button"
            onClick={onJoinStream}
            className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#11131A] text-[#C8FA5A] text-xs font-bold hover:opacity-90 studio-smooth cursor-pointer whitespace-nowrap shrink-0"
          >
            <Play size={11} className="fill-current" />
            <span>Join</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onToggleLike(item.id)}
            aria-label={liked ? `Unlike ${item.title}` : `Like ${item.title}`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#11131A]/25 text-xs font-bold text-[#11131A] hover:bg-[#11131A]/10 studio-smooth cursor-pointer tabular-nums shrink-0"
          >
            <Heart
              size={13}
              className={liked ? 'fill-[#11131A] text-[#11131A]' : ''}
            />
            <span>{likeCount}</span>
          </button>
        )}
      </div>
    </article>
  );
}
